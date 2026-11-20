"""Rate the players of a league (--league e1|e2; method: Méthode page, templates/methode.html) from lnb_stats.json,
write a "rating" field into its roster file (elite2_2026.json...).

Run after fetch_roster.py and fetch_lnb_stats.py.  `python3 scripts/rating.py --selftest` checks the math offline.
"""

from collections import Counter, defaultdict

from . import export
from .league import selected
from .paths import DATA
from .store import read_json, write_json

L = selected()

SEASON = 2026  # current season (2026/2027)
PAST = {2025: 3, 2024: 2, 2023: 1}  # season -> weight
K = 250  # minutes, prior weight; a rating under K minutes (kept + season) is "provisoire"
RATED_MIN = 100  # minutes (kept + season) for a GS40 and a rating (projection.py still fills with `fill`)
AGE_YOUNG, AGE_OLD, AGE_UP, AGE_DOWN = 25, 31, 1.05, 0.95
CALIB_MIN, CALIB_PAIRS = 300, 15
REF = L["abbrev"]  # the rated league, coefficient 1
# Provisional coefficients from leagues.json (relative to Élite 2), replaced by calibration when enough transfers exist
LNB_LEAGUES = {  # LNB API codes (PROB = Élite 2, ex-Pro B) -> leagues.json names
    "PROB": "France Élite 2",
    "PROA": "France Betclic Elite",
    "ESPA": "France Espoirs Betclic Elite",
    "ESPB": "France Espoirs Élite 2",
}
LEAGUES = read_json(DATA / "leagues.json")
_coefs = {lg["name"]: lg["coef"] for lg in LEAGUES["leagues"]}
PROVISIONAL = {abbrev: _coefs[name] for abbrev, name in LNB_LEAGUES.items()}
STATS = ["pts", "fgm", "fga", "ftm", "fta", "orb", "drb", "ast", "stl", "blk", "tov", "pf"]


def totals(games):
    """Season totals from LNB game logs."""
    t = defaultdict(float)
    for g in games:
        v = lambda k, g=g: g.get(k) or 0
        t["gp"] += 1
        t["min"] += v("min")
        t["pts"] += v("pts")
        t["fgm"] += v("two_r") + v("three_r")
        t["fga"] += v("two_t") + v("three_t")
        t["ftm"] += v("lr")
        t["fta"] += v("lt")
        t["orb"] += v("rd")  # the LNB API swaps them: "ro" is the defensive count (ORB share 70% otherwise; lnb.fr box score agrees)
        t["drb"] += v("ro")
        t["ast"] += v("pd")
        t["stl"] += v("in")
        t["blk"] += v("ct")
        t["tov"] += v("bp")
        t["pf"] += v("fte")
    return t


def game_score(s):
    return (
        s["pts"]
        + 0.4 * s["fgm"]
        - 0.7 * s["fga"]
        - 0.4 * (s["fta"] - s["ftm"])
        + 0.7 * s["orb"]
        + 0.3 * s["drb"]
        + s["stl"]
        + 0.7 * s["ast"]
        + 0.7 * s["blk"]
        - 0.4 * s["pf"]
        - s["tov"]
    )


def per40(t):
    return {k: t[k] * 40 / t["min"] for k in STATS}


def sub_scores(s):
    shots = 2 * (s["fga"] + 0.44 * s["fta"])
    return {
        "global": game_score(s),
        # ponytail: no division by the league TS%, a constant that doesn't change ranks
        "tir": s["pts"] * (s["pts"] / shots if shots else 0),
        "creation": s["ast"] - 0.5 * s["tov"],
        "rebond": 0.7 * s["orb"] + 0.3 * s["drb"],
        "defense": s["stl"] + 0.7 * s["blk"],
    }


def notes(values):
    """Percentile rank (ties averaged) -> 0..100."""
    order = sorted(values)
    n = len(order)
    first = {}
    for i, v in enumerate(order):
        first.setdefault(v, i)
    last = {v: i for i, v in enumerate(order)}
    return [round(100 * (first[v] + last[v]) / 2 / (n - 1)) if n > 1 else 50 for v in values]


def calibrate(seasons_by_player, comps):
    """League -> (coef, calibrated?) from players moving between a league and the rated league (REF) in consecutive seasons.
    A league with too few transfers keeps its leagues.json coefficient (relative to Élite 2), brought to the REF scale by the
    Élite 2 coefficient: for Élite 1, ESPA = 0.60 (vs Élite 2) × measured coefficient of Élite 2 (vs Élite 1)."""
    pairs = defaultdict(list)  # league -> [(gs40 in league, gs40 in REF, weight)]
    for seasons in seasons_by_player.values():
        by_year = defaultdict(dict)
        for cid, t in seasons.items():
            if t["min"] >= CALIB_MIN:
                by_year[comps[cid]["year"]][comps[cid]["abbrev"]] = (game_score(per40(t)), t["min"])
        for y, leagues in by_year.items():
            for a, (gs_a, min_a) in leagues.items():
                if a == REF:
                    continue
                e2_next = by_year.get(y + 1, {}).get(REF)  # league A then REF
                e2_prev = by_year.get(y - 1, {}).get(REF)  # REF then league A
                for e2 in (e2_next, e2_prev):
                    if e2 is not None:
                        pairs[a].append((gs_a, e2[0], min(min_a, e2[1])))  # weight: the smaller sample of the two
    measured, n = {}, {}
    for league in PROVISIONAL:
        p = pairs.get(league, [])
        den = sum(w * a for a, _, w in p)
        n[league] = len(p)
        if league != REF and len(p) >= CALIB_PAIRS and den > 0:
            measured[league] = sum(w * e for _, e, w in p) / den
    # Élite 2 on the REF scale (1 when REF is Élite 2)
    scale = 1.0 if REF == "PROB" else measured.get("PROB", PROVISIONAL["PROB"] / PROVISIONAL[REF])
    coefs = {REF: (1.0, True)}
    for league, prov in PROVISIONAL.items():
        if league != REF:
            ok = league in measured
            coefs[league] = (measured[league], True) if ok else (prov * scale, False)
            print(f"coef {league}: {coefs[league][0]:.2f} ({n[league]} transfers{'' if ok else ', provisional'})")
    return coefs


def age_factor(birth_date, season):
    """Progression from `season` to SEASON: ×1.05 per year under 25, ×0.95 per year over 31."""
    if not birth_date:
        return 1.0
    f = 1.0
    for y in range(season, SEASON):
        age = y - int(birth_date[:4])
        f *= AGE_UP if age < AGE_YOUNG else AGE_DOWN if age > AGE_OLD else 1.0
    return f


def proballers_history():
    """LNB id -> [(year, coef, calibrated, totals)] from proballers_stats.json (parse_proballers.py).

    Leagues already in lnb_stats.json are skipped. Coefficients come from leagues.json, never calibrated.
    """
    if not L["proballers"] or not (DATA / "proballers_stats.json").exists():
        return {}
    by_code = {c: lg for lg in LEAGUES["leagues"] for c in lg["codes"]}
    fallback = LEAGUES["unknown_code_fallback"]
    out, unknown = defaultdict(list), Counter()
    for pid, p in read_json(DATA / "proballers_stats.json")["players"].items():
        for s in p["seasons"]:
            if s["year"] not in PAST or not s["min"] or s.get("suspect_minutes"):
                continue
            league = by_code.get(s["league"]) or by_code.get(s["league"].split()[0])
            if league and (league["name"] in LNB_LEAGUES.values() or league["coef"] is None):
                continue
            if league:
                coef = league["coef"]
            else:  # unknown code: default by level, "GER-2" -> "2"
                coef = fallback.get(s["league"].rsplit("-", 1)[-1][:1], fallback["other"])
                unknown[s["league"]] += 1
            out[pid].append((s["year"], coef, False, {k: s[k] for k in [*STATS, "min"]}))
    if unknown:
        print("codes de ligue inconnus, coefficient par défaut (à ajouter à leagues.json) :", dict(unknown))
    return out


def position(p):
    return (p or "")[:1] if (p or "")[:1].isdigit() else "?"


def played_matches(comp_id, lnb):
    """[(journée, home id, away id, home margin in points, time)] of a competition, from the players' game logs.
    Journée of a match = max over both teams of "n-th game of the season" (robust to postponed games)."""
    votes = Counter()
    for p in lnb["players"].values():
        for s in p["seasons"]:
            if s["competition"] != comp_id:
                continue
            for g in s["games"]:
                opp = g["away_team"]["external_id"]
                home, away = (s["team"], opp) if g["is_home_game"] else (opp, s["team"])
                hp, ap = map(int, g["score"].split(" - "))
                votes[(g["match_time_utc"], home, away, hp - ap)] += 1
    # ponytail: >= 3 logs per match drops the bogus pairs a traded player creates (he is filed under his first team)
    count, out = Counter(), []
    for time, home, away, margin in sorted(m for m, n in votes.items() if n >= 3):
        count[home] += 1
        count[away] += 1
        out.append((max(count[home], count[away]), home, away, margin, time))
    return out


def prepare(lnb):
    """Everything the ratings need that does not depend on the journée."""
    comps = {int(k): v for k, v in lnb["competitions"].items()}
    seasons = {pid: {s["competition"]: totals(s["games"]) for s in p["seasons"]} for pid, p in lnb["players"].items()}
    # ponytail: league coefficients are calibrated once on all data, not re-calibrated as of each journée
    coefs = calibrate(seasons, comps)
    pb_pages = (
        set(read_json(DATA / "proballers_stats.json")["players"])
        if L["proballers"] and (DATA / "proballers_stats.json").exists()
        else set()
    )

    # Position means: last season of the rated league, minutes-weighted
    pos_tot = defaultdict(lambda: defaultdict(float))
    for pid, p in lnb["players"].items():
        for s in p["seasons"]:
            c = comps[s["competition"]]
            if c["abbrev"] == REF and c["year"] == SEASON - 1:
                t = seasons[pid][s["competition"]]
                for k in [*STATS, "min"]:
                    pos_tot[position(s["position"])][k] += t[k]
    cur_games = {
        pid: [
            g
            for s in p["seasons"]
            if comps[s["competition"]]["year"] == SEASON and comps[s["competition"]]["abbrev"] == REF
            for g in s["games"]
        ]
        for pid, p in lnb["players"].items()
    }
    return {
        "comps": comps,
        "seasons": seasons,
        "coefs": coefs,
        "pb": proballers_history(),
        "pb_pages": pb_pages,
        "pos40": {pos: per40(t) for pos, t in pos_tot.items() if t["min"]},
        "all40": per40({k: sum(t[k] for t in pos_tot.values()) for k in [*STATS, "min"]}),  # unknown position
        "cur_games": cur_games,
    }


def rate_players(ctx, roster, cutoff=None):
    """-> {player id (str): {"rating", "gs40", "fill", "data"}} using the current-season games played up to `cutoff`
    (a match_time_utc string, "" = before the season, None = all games)."""
    comps, seasons, coefs, pb, pos40 = ctx["comps"], ctx["seasons"], ctx["coefs"], ctx["pb"], ctx["pos40"]
    rated, out = [], {}
    for team in roster["teams"]:
        for pl in team["players"]:
            pid = str(pl["id"])
            hist = defaultdict(float)
            w_min = min_eff = 0.0
            cur = totals([g for g in ctx["cur_games"].get(pid, []) if cutoff is None or g["match_time_utc"] <= cutoff])
            past = list(pb.get(pid, []))  # (year, coef, calibrated, totals), LNB + Proballers
            n_pb = len(past)
            src = {
                "lnb": defaultdict(float),
                "esp": defaultdict(float),
                "ext": defaultdict(float),
            }  # raw minutes by source and season, for the data page
            for cid, t in seasons.get(pid, {}).items():
                c = comps[cid]
                if c["year"] == SEASON or c["year"] in PAST:  # display only: raw minutes, Espoirs apart from the pro leagues
                    src["esp" if c["abbrev"] in ("ESPA", "ESPB") else "lnb"][c["year"]] += t["min"]
                if c["year"] in PAST:
                    past.append((c["year"], *coefs[c["abbrev"]], t))
            for i, (year, coef, calibrated, t) in enumerate(past):
                if t["min"] <= 0:
                    continue
                if i < n_pb:
                    src["ext"][year] += t["min"]
                w = PAST[year]
                f = coef * age_factor(pl["birth_date"], year)
                for k in STATS:
                    hist[k] += w * t[k] * 40 * f
                w_min += w * t["min"]
                min_eff += w / 3 * t["min"] * (1 if calibrated else 0.5)
            ref = pos40.get(position(pl["position"])) or ctx["all40"]
            prior = {k: ((hist[k] / w_min) * min_eff + ref[k] * K) / (min_eff + K) if w_min else ref[k] for k in STATS}
            final = {k: (cur[k] * 40 + prior[k] * K) / (cur["min"] + K) for k in STATS}
            out[pid] = {
                "rating": None,
                "data": {k: {y: round(m) for y, m in v.items() if round(m)} for k, v in src.items()}
                | {"page": pid in ctx["pb_pages"], "eff": round(min_eff), "cur": round(cur["min"])},
                # projected Game Score per 40 (unrated = mostly position mean); None under RATED_MIN minutes,
                # `fill` always has it so projection.py can still complete a rotation
                "gs40": round(game_score(final), 2) if min_eff + cur["min"] >= RATED_MIN else None,
                "fill": round(game_score(final), 2),
            }
            if min_eff + cur["min"] >= RATED_MIN:
                rated.append((out[pid], sub_scores(final), cur["min"], min_eff))

    for key in ["global", "tir", "creation", "rebond", "defense"]:
        for (o, *_), n in zip(rated, notes([s[key] for _, s, _, _ in rated]), strict=False):
            o["rating"] = o["rating"] or {}
            o["rating"][key] = n
    for o, _, m, eff in rated:
        o["rating"]["minutes_2026"] = round(m)
        # share of the player's own data (history + season) in the final stats, the rest is the position mean
        o["rating"]["fiabilite"] = round(1 - K * K / ((m + K) * (eff + K)), 2)
        o["rating"]["provisoire"] = m + eff < K  # rated, but still mostly the position mean
    return out


def main():
    lnb = read_json(DATA / "lnb_stats.json")
    roster = read_json(L["roster"])
    info = rate_players(prepare(lnb), roster)
    for team in roster["teams"]:
        for pl in team["players"]:
            pl.update(info[str(pl["id"])])

    roster["min_threshold"] = RATED_MIN  # read by the data page
    roster["provisional_threshold"] = K
    write_json(L["roster"], roster, indent=2)
    players = [p for t in roster["teams"] for p in t["players"]]
    print(f"{sum(1 for p in players if p['rating'])}/{len(players)} players rated")
    for pl in sorted((p for p in players if p["rating"]), key=lambda p: -p["rating"]["global"])[:15]:
        r = pl["rating"]
        print(
            f"{r['global']:3} {pl['first_name']} {pl['last_name']} "
            f"(tir {r['tir']}, créa {r['creation']}, reb {r['rebond']}, déf {r['defense']})"
        )
    export.league(L)


def selftest():
    assert notes([3, 1, 2]) == [100, 0, 50]
    assert notes([1, 1, 2]) == [25, 25, 100]
    g = {
        "gp": 1,
        "min": 40,
        "two_r": 5,
        "two_t": 10,
        "three_r": 2,
        "three_t": 4,
        "lr": 4,
        "lt": 5,
        "pts": 20,
        "ro": 2,
        "rd": 6,
        "pd": 5,
        "in": 2,
        "ct": 1,
        "bp": 3,
        "fte": 2,
    }
    t = totals([g])
    assert (t["fgm"], t["fga"], t["orb"], t["drb"]) == (7, 14, 6, 2)  # API "ro"/"rd" are swapped
    # 20 + 2.8 - 9.8 - 0.4 + 4.2 + 0.6 + 2 + 3.5 + 0.7 - 0.8 - 3
    assert abs(game_score(per40(t)) - 19.8) < 1e-9
    assert age_factor("2004-01-01", 2023) == AGE_UP**3 and age_factor(None, 2023) == 1.0
    print("selftest ok")
