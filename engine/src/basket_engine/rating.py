"""Rate the players of a league (method: Méthode page of the site, web/src/pages/method/) from the game logs (lnb_stats.py), write a
"rating" field into its roster file (elite2_2026.json...).

Run after fetch/roster.py and fetch/stats.py.
"""

from collections import defaultdict
from dataclasses import dataclass
from typing import Any, NamedTuple, TypedDict

from . import export, lnb_stats
from .boxscore import STATS, Stats, game_score, per40, totals
from .ids import CompetitionId, LeagueCode, PlayerId
from .league import League
from .paths import LNB_STATS
from .season import SEASON
from .store import read_json, write_json

WEIGHTS = (3, 2, 1)  # of the last season, the one before, and the one before that
K = 250  # minutes, prior weight; a rating under K minutes (kept + season) is "provisoire"
RATED_MIN = 100  # minutes (kept + season) for a GS40 and a rating (rotation.py still fills with `fill`)
AGE_YOUNG, AGE_OLD, AGE_UP, AGE_DOWN = 25, 31, 1.05, 0.95
CALIB_MIN, CALIB_PAIRS = 300, 15
LNB_LEAGUES = {  # LNB API codes (PROB = Élite 2, ex-Pro B) -> names on the Méthode page
    "PROB": "France Élite 2",
    "PROA": "France Betclic Elite",
    "ESPA": "France Espoirs Betclic Elite",
    "ESPB": "France Espoirs Élite 2",
}
# Provisional coefficients, relative to Élite 2 (estimated from public league rankings), replaced by calibration
# when enough players move between the league and the rated one
PROVISIONAL = {"PROB": 1.0, "PROA": 1.3, "ESPA": 0.6, "ESPB": 0.4}
ESPOIRS = ("ESPA", "ESPB")


def past_weights(season):
    """Past season -> weight, for the ratings of `season`."""
    return {season - 1 - i: w for i, w in enumerate(WEIGHTS)}


PAST = past_weights(SEASON)


type GameLog = dict[str, Any]


class Competition(TypedDict):
    abbrev: LeagueCode
    name: str
    year: int


class Coefficient(NamedTuple):
    value: float
    calibrated: bool


@dataclass(frozen=True)
class Context:
    """Everything the ratings need, read once for every journée (prepare)."""

    ref: LeagueCode  # the rated league, coefficient 1
    season: int  # the rated season
    comps: dict[CompetitionId, Competition]
    seasons: dict[PlayerId, dict[CompetitionId, Stats]]
    coefs: dict[LeagueCode, Coefficient]  # with every game played so far
    pos40: dict[str, Stats]  # by position, last season of the rated league
    all40: Stats  # the same for a player of unknown position
    cur_games: dict[PlayerId, list[GameLog]]  # the season in the rated league
    season_games: dict[PlayerId, dict[CompetitionId, list[GameLog]]]  # the season in every league


def sub_scores(s):
    shots = 2 * (s["fga"] + 0.44 * s["fta"])
    return {
        "global": game_score(s),
        # no division by the league TS%, a constant that doesn't change ranks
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


def calibrate(seasons_by_player, comps, ref, report=print):
    """League -> (coef, calibrated?) from players moving between a league and the rated league `ref` in consecutive
    seasons. A league with too few transfers keeps its PROVISIONAL coefficient (relative to Élite 2), brought to the
    scale of `ref` by the Élite 2 coefficient: for Élite 1, ESPA = 0.60 (vs Élite 2) × measured coefficient of Élite 2 (vs Élite 1)."""
    pairs = defaultdict(list)  # league -> [(gs40 in league, gs40 in ref, weight)]
    for seasons in seasons_by_player.values():
        by_year = defaultdict(dict)
        for cid, t in seasons.items():
            if t["min"] >= CALIB_MIN:
                by_year[comps[cid]["year"]][comps[cid]["abbrev"]] = (game_score(per40(t)), t["min"])
        for y, leagues in by_year.items():
            for a, (gs_a, min_a) in leagues.items():
                if a == ref:
                    continue
                in_ref_next_year = by_year.get(y + 1, {}).get(ref)
                in_ref_last_year = by_year.get(y - 1, {}).get(ref)
                for in_ref in (in_ref_next_year, in_ref_last_year):
                    if in_ref is not None:
                        pairs[a].append((gs_a, in_ref[0], min(min_a, in_ref[1])))  # weight: the smaller sample of the two
    measured, n = {}, {}
    for league in PROVISIONAL:
        p = pairs.get(league, [])
        den = sum(w * a for a, _, w in p)
        n[league] = len(p)
        if league != ref and len(p) >= CALIB_PAIRS and den > 0:
            measured[league] = sum(w * e for _, e, w in p) / den
    # Élite 2 on the scale of the rated league (1 when it is Élite 2)
    scale = 1.0 if ref == "PROB" else measured.get("PROB", PROVISIONAL["PROB"] / PROVISIONAL[ref])
    coefs = {ref: Coefficient(1.0, True)}
    for league, prov in PROVISIONAL.items():
        if league != ref:
            ok = league in measured
            coefs[league] = Coefficient(measured[league], True) if ok else Coefficient(prov * scale, False)
            report(f"coef {league}: {coefs[league].value:.2f} ({n[league]} transfers{'' if ok else ', provisional'})")
    return coefs


def age_factor(birth_date, year, season=SEASON):
    """Progression from the season `year` to `season`: ×1.05 per year under 25, ×0.95 per year over 31."""
    if not birth_date:
        return 1.0
    f = 1.0
    for y in range(year, season):
        age = y - int(birth_date[:4])
        f *= AGE_UP if age < AGE_YOUNG else AGE_DOWN if age > AGE_OLD else 1.0
    return f


def position(p):
    return (p or "")[:1] if (p or "")[:1].isdigit() else "?"


def prepare(lnb, ref, season=SEASON, report=print):
    """The Context of the ratings of the league `ref` (LNB code) for `season`."""
    comps = {int(k): v for k, v in lnb["competitions"].items()}
    seasons = {pid: {s["competition"]: totals(s["games"]) for s in p["seasons"]} for pid, p in lnb["players"].items()}
    coefs = calibrate(seasons, comps, ref, report)

    # Position means: last season of the rated league, minutes-weighted
    pos_tot = defaultdict(lambda: defaultdict(float))
    for pid, p in lnb["players"].items():
        for s in p["seasons"]:
            c = comps[s["competition"]]
            if c["abbrev"] == ref and c["year"] == season - 1:
                t = seasons[pid][s["competition"]]
                for k in [*STATS, "min"]:
                    pos_tot[position(s["position"])][k] += t[k]
    cur_games = {
        pid: [
            g
            for s in p["seasons"]
            if comps[s["competition"]]["year"] == season and comps[s["competition"]]["abbrev"] == ref
            for g in s["games"]
        ]
        for pid, p in lnb["players"].items()
    }
    return Context(
        ref=ref,
        season=season,
        comps=comps,
        seasons=seasons,
        coefs=coefs,
        pos40={pos: per40(t) for pos, t in pos_tot.items() if t["min"]},
        all40=per40({k: sum(t[k] for t in pos_tot.values()) for k in [*STATS, "min"]}),
        cur_games=cur_games,
        season_games={
            pid: {s["competition"]: s["games"] for s in p["seasons"] if comps[s["competition"]]["year"] == season}
            for pid, p in lnb["players"].items()
        },
    )


def coefs_at(ctx, cutoff):
    """The league coefficients as of `cutoff` (same values as rate_players): the games of the season played later, in
    any league, are left out of the calibration."""
    if cutoff is None:
        return ctx.coefs
    seasons = {
        pid: by_comp | {cid: totals([g for g in games if g["match_time_utc"] <= cutoff]) for cid, games in ctx.season_games[pid].items()}
        for pid, by_comp in ctx.seasons.items()
    }
    return calibrate(seasons, ctx.comps, ctx.ref, report=lambda _: None)


def rate_players(ctx, roster, cutoff=None):
    """-> {player id (str): {"rating", "gs40", "fill", "data"}} using the current-season games played up to `cutoff`
    (a match_time_utc string, "" = before the season, None = all games), for the stats and the league coefficients."""
    comps, seasons, coefs, pos40 = ctx.comps, ctx.seasons, coefs_at(ctx, cutoff), ctx.pos40
    past = past_weights(ctx.season)
    rated, out = [], {}
    for team in roster["teams"]:
        for pl in team["players"]:
            pid = str(pl["id"])
            hist = defaultdict(float)
            w_min = min_eff = 0.0
            cur = totals([g for g in ctx.cur_games.get(pid, []) if cutoff is None or g["match_time_utc"] <= cutoff])
            src = {"lnb": defaultdict(float), "esp": defaultdict(float)}  # raw minutes by source and season, for the data page
            for cid, t in seasons.get(pid, {}).items():
                c = comps[cid]
                if c["year"] == ctx.season or c["year"] in past:  # display only: raw minutes, Espoirs apart from the pro leagues
                    src["esp" if c["abbrev"] in ESPOIRS else "lnb"][c["year"]] += t["min"]
                if c["year"] in past and t["min"] > 0:
                    coef, calibrated = coefs[c["abbrev"]]
                    w = past[c["year"]]
                    f = coef * age_factor(pl["birth_date"], c["year"], ctx.season)
                    for k in STATS:
                        hist[k] += w * t[k] * 40 * f
                    w_min += w * t["min"]
                    min_eff += w / WEIGHTS[0] * t["min"] * (1 if calibrated else 0.5)
            ref = pos40.get(position(pl["position"])) or ctx.all40
            prior = {k: ((hist[k] / w_min) * min_eff + ref[k] * K) / (min_eff + K) if w_min else ref[k] for k in STATS}
            final = {k: (cur[k] * 40 + prior[k] * K) / (cur["min"] + K) for k in STATS}
            out[pid] = {
                "rating": None,
                "data": {k: {y: round(m) for y, m in v.items() if round(m)} for k, v in src.items()}
                | {"eff": round(min_eff), "cur": round(cur["min"])},
                # projected Game Score per 40 (unrated = mostly position mean); None under RATED_MIN minutes,
                # `fill` always has it so rotation.py can still complete a rotation
                "gs40": round(game_score(final), 2) if min_eff + cur["min"] >= RATED_MIN else None,
                "fill": round(game_score(final), 2),
            }
            if min_eff + cur["min"] >= RATED_MIN:
                rated.append((out[pid], sub_scores(final), cur["min"], min_eff))

    for key in ["global", "tir", "creation", "rebond", "defense"]:
        for (o, *_), n in zip(rated, notes([s[key] for _, s, _, _ in rated]), strict=True):
            o["rating"] = o["rating"] or {}
            o["rating"][key] = n
    for o, _, m, eff in rated:
        o["rating"]["minutes_season"] = round(m)  # minutes of the season; the key is part of the front's schema
        # share of the player's own data (history + season) in the final stats, the rest is the position mean
        o["rating"]["fiabilite"] = round(1 - K * K / ((m + K) * (eff + K)), 2)
        o["rating"]["provisoire"] = m + eff < K  # rated, but still mostly the position mean
    return out


def rate(lnb, roster, ref, season=SEASON):
    """Adds the ratings (rate_players) to the players of `roster`, and the thresholds the data page reads."""
    info = rate_players(prepare(lnb, ref, season), roster)
    for team in roster["teams"]:
        for pl in team["players"]:
            pl.update(info[str(pl["id"])])
    roster["min_threshold"] = RATED_MIN
    roster["provisional_threshold"] = K
    return roster


def main(league: League):
    roster = rate(lnb_stats.read(LNB_STATS), read_json(league.roster), league.abbrev)
    write_json(league.roster, roster, indent=2)
    players = [p for t in roster["teams"] for p in t["players"]]
    print(f"{sum(1 for p in players if p['rating'])}/{len(players)} players rated")
    for pl in sorted((p for p in players if p["rating"]), key=lambda p: -p["rating"]["global"])[:15]:
        r = pl["rating"]
        print(
            f"{r['global']:3} {pl['first_name']} {pl['last_name']} "
            f"(tir {r['tir']}, créa {r['creation']}, reb {r['rebond']}, déf {r['defense']})"
        )
    export.league(league)
