"""Team strength + season simulation for a league (--league e1|e2) in 2026/2027 -> its teams file (teams_2026.json...).

Run after rating.py (needs the "gs40" and "rating" fields of the roster file) and fetch_lnb_stats.py.

Team power = team Game Score per game = Σ projected minutes × GS40 / 40 over a 10-man rotation: rated players first
(by GS40), unrated ones (GS40 ≈ position mean) fill the remaining slots; absent players (absences) get no minutes.
Calibration on the league's past seasons (from lnb_stats.json game logs):
  win% ≈ 0.5 + b × (power − season mean)   ->  game model P(A beats B) = logistic(4b × (pA − pB) ± h)
  h = home advantage, logit of the home win rate.
Simulated games also get a point margin, logistic around s × (k × Δpower + h), so that ties in the standings can be broken
with the LNB rules (rank_tied).
"""

import datetime
import math
import random
from collections import Counter, defaultdict

from . import export, rating
from .league import selected
from .paths import DATA
from .rating import REF, SEASON, game_score, played_matches, prepare, rate_players, totals
from .store import read_json, write_json

L = selected()

ROTATION = [33, 31, 29, 27, 25, 20, 15, 10, 6, 4]  # minutes by rank in the team, sums to 200 = 5 × 40
SIMS = 10_000
# zones of the league (league.py), probabilities are cumulative: top 6, top 10
PROMOTION, PLAYOFFS, PLAYIN, RELEGATION = (L["zones"][z] for z in ("promotion", "playoffs", "playin", "relegation"))
ZONES = ["promotion", "playoffs", "playin", "relegation"]
DECISIVE = 5  # most decisive remaining matches kept per team
ABSENT_AFTER = 3  # team games in a row without a minute: absent (injury, left out...) until he plays again


def zone_mask(rank, n):
    """Bit i set = rank (0 = 1st) is in ZONES[i]."""
    return (rank < PROMOTION) | (rank < PLAYOFFS) << 1 | (rank < PLAYIN) << 2 | (rank >= n - RELEGATION) << 3


def team_records(comp_id, lnb):
    """Past season: team id -> (name, power, games, wins, home games, home wins)."""
    games = defaultdict(lambda: defaultdict(list))  # team -> match time -> [(is_win, is_home, game score)] from its players
    names = {}
    for p in lnb["players"].values():
        for s in p["seasons"]:
            if s["competition"] != comp_id or not s["games"]:
                continue
            t = s["team"]
            names[t] = s["team_name"]
            for g in s["games"]:
                games[t][g["match_time_utc"]].append((g.get("is_win") == "yes", bool(g.get("is_home_game")), game_score(totals([g]))))
    out = {}
    for t, by_match in games.items():
        # a traded player's games are all filed under his first team: >= 3 logs per match drops the matches he played
        # alone for his other team (same rule as rating.played_matches), majority vote the rest
        kept = [v for v in by_match.values() if len(v) >= 3]
        results = [Counter((w, h) for w, h, _ in v).most_common(1)[0][0] for v in kept]
        n = len(results)
        gs = sum(x for v in kept for *_, x in v)
        out[t] = (names[t], gs / n, n, sum(w for w, _ in results), sum(h for _, h in results), sum(w and h for w, h in results))
    return out


def calibrate(lnb):
    comps = {int(k): v for k, v in lnb["competitions"].items()}
    xs, ys, home_n, home_w = [], [], 0, 0
    for cid, c in comps.items():
        if c["abbrev"] != REF or c["year"] >= SEASON:
            continue
        rec = team_records(cid, lnb)
        mean = sum(r[1] for r in rec.values()) / len(rec)
        for _name, power, n, w, hn, hw in rec.values():
            if n >= 10:
                xs.append(power - mean)
                ys.append(w / n - 0.5)
                home_n += hn
                home_w += hw
    b = sum(x * y for x, y in zip(xs, ys, strict=False)) / sum(x * x for x in xs)
    ss_res = sum((y - b * x) ** 2 for x, y in zip(xs, ys, strict=False))
    r2 = 1 - ss_res / sum(y * y for y in ys)
    home = home_w / home_n
    k, h = 4 * b, math.log(home / (1 - home))
    # margin scale: home margin ≈ s × logit(P(home win)) over the same past games (regression through 0)
    xm = []
    for cid, c in comps.items():
        if c["abbrev"] == REF and c["year"] < SEASON:
            power = {t: r[1] for t, r in team_records(cid, lnb).items()}
            xm += [(k * (power[a] - power[b]) + h, m) for _, a, b, m, _ in played_matches(cid, lnb) if a in power and b in power]
    s = sum(x * m for x, m in xm) / sum(x * x for x, _ in xm)
    return {"k": k, "h": h, "s": s, "home_win": home, "r2": r2, "team_seasons": len(xs)}


def rank_tied(group, margin, rng, overall=None):
    """LNB rules (règlement, art. 205.2) for teams with the same record. `margin` = {(home, away): home margin}.
    Criteria in order: wins between them, point difference between them, overall point difference, draw. As soon as a
    criterion splits the group, each subgroup still tied is ranked again from the first criterion."""
    if len(group) < 2:
        return list(group)
    if overall is None:  # overall point difference, same for every subgroup
        overall = Counter()
        for (a, b), m in margin.items():
            overall[a] += m
            overall[b] -= m
    wins, diff = Counter(), Counter()
    for a in group:
        for b in group:
            m = margin.get((a, b))
            if m is not None and a != b:
                wins[a if m > 0 else b] += 1
                diff[a] += m
                diff[b] -= m
    # ponytail: skips "points scored" (between them, then overall) after each point difference: margins only, rare
    # ponytail: teams that have not all met yet (before the last journées) still go through the head-to-head criteria
    for crit in (wins, diff, overall):
        values = sorted({crit[t] for t in group}, reverse=True)
        if len(values) > 1:
            return [t for v in values for t in rank_tied([t for t in group if crit[t] == v], margin, rng, overall)]
    return rng.sample(list(group), len(group))


def simulate(powers, k, h, s, sims=SIMS, seed=2026, played=None, track=()):
    """Double round robin. -> {team: [P(rank 1), ..., P(rank n)]}, {team: expected wins}, stakes.
    `played` = {(home, away): home margin} of the games already played: only the other games are simulated.
    stakes = {(home, away): {team: {zone: (P(zone | team wins it), P(zone | team loses it))}}} for the `track`ed games."""
    rng = random.Random(seed)
    teams = list(powers)
    n = len(teams)
    played = played or {}
    base = Counter(a if m > 0 else b for (a, b), m in played.items())
    logit_home = {(a, b): k * (powers[a] - powers[b]) + h for a in teams for b in teams if a != b and (a, b) not in played}
    track = [m for m in track if m in logit_home]
    tracked = set(track)
    ranks = {t: [0] * n for t in teams}
    wins_total = Counter()
    hits = defaultdict(Counter)  # (game, team, won it) -> zone mask -> sims
    for _ in range(sims):
        wins = Counter(base)
        margin = dict(played)
        winner = {}
        for m, x in logit_home.items():
            # margin ~ logistic(s·x, s): the home team wins with probability logistic(x), as in the game model
            u = rng.random() or 0.5
            margin[m] = s * (x - math.log(u / (1 - u)))
            w = m[0] if margin[m] > 0 else m[1]
            wins[w] += 1
            if m in tracked:
                winner[m] = w
        order, overall = [], Counter()
        for (a, b), mg in margin.items():
            overall[a] += mg
            overall[b] -= mg
        for v in sorted(set(wins[t] for t in teams), reverse=True):
            order += rank_tied([t for t in teams if wins[t] == v], margin, rng, overall)
        for i, t in enumerate(order):
            ranks[t][i] += 1
        wins_total.update(wins)
        if track:
            mask = {t: zone_mask(i, n) for i, t in enumerate(order)}
            for m, w in winner.items():
                for t in m:
                    hits[m, t, t == w][mask[t]] += 1
    share = lambda c, i: sum(v for mk, v in c.items() if mk >> i & 1) / (sum(c.values()) or 1)
    stakes = {m: {t: {z: (share(hits[m, t, True], i), share(hits[m, t, False], i)) for i, z in enumerate(ZONES)} for t in m} for m in track}
    return {t: [c / sims for c in r] for t, r in ranks.items()}, {t: wins_total[t] / sims for t in teams}, stakes


def game_index(lnb):
    """Dates of the league's games this season: by team (id) and, with minutes played, by player (id str)."""
    team_games, played = defaultdict(set), defaultdict(set)
    for pid, team, g in rating.game_teams(L["competition"], lnb):  # the team he played for (transfers)
        team_games[team].add(g["match_time_utc"][:10])
        if g.get("min"):
            played[pid].add(g["match_time_utc"][:10])
    return team_games, played


def absences(roster, index, cutoff):
    """Players absent as of `cutoff` (the games played up to then only, nothing retroactive): no minute in their team's
    last ABSENT_AFTER games or more, counted during their licence. Player id -> {"since": date of the ABSENT_AFTER-th
    game missed, when he became absent; "missed": games missed in a row}. He is back as soon as he plays again."""
    team_games, played = index
    out = {}
    for t in roster["teams"]:
        dates = sorted(d for d in team_games[t["id"]] if d <= cutoff[:10])
        for p in t["players"]:
            games = [d for d in dates if p.get("since", "") <= d and (not p.get("until") or d <= p["until"])]
            missed = 0
            for d in reversed(games):
                if d in played[str(p["id"])]:
                    break
                missed += 1
            if missed >= ABSENT_AFTER:
                out[p["id"]] = {"since": games[len(games) - missed + ABSENT_AFTER - 1], "missed": missed}
    return out


def absence_history(roster, index, history, today):
    """Every absence that changed the projection of a journée (absent, and in the rotation otherwise), as one episode:
    "since" = when he became absent (3rd game missed, as in the calculation), "back" = first game played again (None:
    still absent), "missed" = games missed in a row, "gone" = his licence ended during the absence."""
    team_games, played = index
    players = {(t["id"], f"{p['first_name']} {p['last_name']}"): (p, t) for t in roster["teams"] for p in t["players"]}
    episodes = {}
    for snap in history:
        for tid, team in snap["teams"].items():
            for p in team["players"]:
                if p["absent"] and p["would_play"]:
                    episodes[(tid, p["name"], p["absent_since"])] = p  # the latest journée wins (rating)
    out = []
    for (tid, name, since), p in episodes.items():
        player, team = players[(tid, name)]
        dates = sorted(d for d in team_games[tid] if player.get("since", "") <= d and (not player.get("until") or d <= player["until"]))
        mine = played[str(player["id"])]
        back = next((d for d in dates if d > since and d in mine), None)
        last_played = max((d for d in mine if d < since), default="")
        out.append(
            {
                "name": name,
                "team": team["name"],
                "position": p["position"],
                "rating": p["rating"]["global"] if p["rating"] else None,
                "since": since,
                "back": back,
                "missed": sum(1 for d in dates if last_played < d and (back is None or d < back)),
                "gone": back is None and player.get("until", "9999") < today,
            }
        )
    return sorted(out, key=lambda a: (a["back"] is not None or a["gone"], a["team"], a["name"]))


def build_teams(roster, info, day="9999", started=None, absent=None, season_start=""):
    """Team strength from the players' ratings `info` (rating.rate_players). Rated players take the rotation minutes
    first (by GS40); unrated players, whose GS40 is mostly their position mean, only fill the remaining slots, the
    likely Espoirs last. Exception: a player who arrived after `season_start` and has already played in the league
    (medical joker, mid-season signing) is ranked by his estimated GS40 among the rated players: he was signed to play.
    Players `absent` (absences) play no minutes. Once a team has played (`started`: ids of the teams with a game, None = all),
    its unrated players without a minute in the league this season are "inactive" and play no minutes either: before its
    first game nobody has any, so they all stay in the rotation.
    Licence dates (fetch_roster.py): players who arrive after `day` ("since") are left out; a licence shorter than the
    season ("until": medical joker, short contract, departure) counts until its end, then the player is listed as gone."""
    teams = []
    absent = absent or {}
    for t in roster["teams"]:
        ps = [(p, info[str(p["id"])]) for p in t["players"] if p.get("since", "") <= day]
        gone = lambda p: p.get("until", "9999") < day  # licence over: gone, not absent
        is_out = lambda p, gone=gone: p["id"] in absent and not gone(p)
        played = started is None or t["id"] in started
        # unrated with 0 minutes in the league this season while the team has played = probably just Espoirs: listed,
        # but not part of the rotation
        idle = lambda x, played=played: played and not x[1]["rating"] and not x[1]["data"]["cur"]
        # before the team's first game: an unrated player who played Espoirs, and no pro minutes, last season or this one
        youth = lambda x: (
            not x[1]["rating"]
            and not x[1]["data"]["cur"]
            and any(x[1]["data"]["esp"].get(y) for y in (rating.SEASON - 1, rating.SEASON))
            and not x[1]["data"]["lnb"].get(rating.SEASON - 1)
        )
        off = lambda x, is_out=is_out, idle=idle, gone=gone: is_out(x[0]) or idle(x) or gone(x[0])
        # rated, or signed during the season and already playing: ranked together by (estimated) GS40
        first = lambda x: bool(x[1]["rating"]) or (x[0].get("since", "") > season_start and x[1]["data"]["cur"] > 0)
        key = lambda x, off, youth=youth, first=first: (off(x), not first(x), youth(x), -x[1]["fill"])
        order = sorted(ps, key=lambda x: key(x, off))
        # the players in the rotation, and the absent ones who would be in it if they came back alone (the other
        # absent players staying out): the absences that change the projection (Absences page)
        playing = [x for x in order if not off(x)]
        rank = lambda x, key=key: key(x, lambda _: False)[1:]
        would_play = {
            x[0]["id"] for x in ps if not (idle(x) or gone(x[0])) and sum(rank(y) < rank(x) for y in playing if y is not x) < len(ROTATION)
        }
        rotation = [
            {
                "name": f"{p['first_name']} {p['last_name']}",
                "position": p["position"],
                "gs40": i["gs40"],
                "fill": i["fill"],
                "minutes": 0 if off((p, i)) else m,
                "rating": i["rating"],
                "absent": is_out(p),
                "absent_since": absent[p["id"]]["since"] if is_out(p) else None,
                "missed": absent[p["id"]]["missed"] if is_out(p) else 0,
                "would_play": p["id"] in would_play,  # in the rotation if he were not absent
                "inactive": idle((p, i)),
                "until": p.get("until"),  # end of a licence shorter than the season
                "gone": gone(p),
                "joker": bool(p.get("joker")),
                "espoir": bool(i["data"]["esp"].get(rating.SEASON)),  # played Espoirs this season
            }
            for (p, i), m in zip(order, ROTATION + [0] * len(order), strict=False)
        ]
        mins = sum(p["minutes"] for p in rotation)  # < 200 only when the roster has fewer than 10 players
        power = sum(p["minutes"] * p["fill"] for p in rotation if p["minutes"]) / (mins or 1) * 5  # 5 = 200 min / 40
        # data gap = players of the rotation (minutes > 0) without a rating, estimated at their position mean
        playing = [p for p in rotation if p["minutes"]]
        rated = [p for p in playing if p["rating"]]
        rated_mins = sum(p["minutes"] for p in rated)
        avg = lambda *keys, rated=rated, rated_mins=rated_mins: (
            round(sum(p["minutes"] * sum(p["rating"][k] for k in keys) / len(keys) for p in rated) / rated_mins) if rated_mins else None
        )
        unrated_rotation = len(playing) - len(rated)
        teams.append(
            {
                "id": t["id"],
                "power": power,
                "players": rotation,
                "unrated_rotation": unrated_rotation,
                "rotation_size": len(playing),
                "complete": unrated_rotation == 0,  # every player of the rotation has a rating
                "profile": {
                    "global": avg("global"),
                    "tir": avg("tir"),
                    "creation": avg("creation"),
                    "rebond": avg("rebond"),
                    "defense": avg("defense"),
                    "attaque": avg("tir", "creation"),
                    "defense_reb": avg("rebond", "defense"),
                },
            }
        )
    mean = sum(t["power"] for t in teams) / len(teams)
    for t in teams:
        t.update({"power_rel": round(t["power"] - mean, 2), "power": round(t["power"], 2)})
    return teams


def method(ctx, matches):
    """Parameters and coefficients actually used, shown on the Méthode page."""
    return {
        "K": rating.K,
        "rated_min": rating.RATED_MIN,
        "weights": {str(y): w for y, w in rating.PAST.items()},
        "season": SEASON,
        "age": {"young": rating.AGE_YOUNG, "old": rating.AGE_OLD, "up": rating.AGE_UP, "down": rating.AGE_DOWN},
        "calib": {"min": rating.CALIB_MIN, "pairs": rating.CALIB_PAIRS},
        "ref": REF,
        "lnb_coefs": [
            {"abbrev": a, "name": rating.LNB_LEAGUES[a], "coef": round(c, 2), "calibrated": ok, "estimate": rating.PROVISIONAL[a]}
            for a, (c, ok) in ctx["coefs"].items()
        ],
        "pos_gs40": {p: round(game_score(s), 1) for p, s in sorted(ctx["pos40"].items()) if p != "?"},
        "rotation": ROTATION,
        "decisive": DECISIVE,
        "matches_played": len(matches),
    }


def main():
    lnb = read_json(DATA / "lnb_stats.json")
    roster = read_json(L["roster"])
    index = game_index(lnb)
    season_start = min((d for dates in index[0].values() for d in dates), default="")  # first game of the season
    cal = calibrate(lnb)
    print(
        f"calibration: k={cal['k']:.3f}, s={cal['s']:.2f} pts, home win {cal['home_win']:.1%}, R²={cal['r2']:.2f} "
        f"on {cal['team_seasons']} team-seasons"
    )

    ctx = prepare(lnb)
    games = 2 * (len(roster["teams"]) - 1)
    comp = max(int(c) for c, v in lnb["competitions"].items() if v["abbrev"] == REF and v["year"] == SEASON)
    matches = played_matches(comp, lnb)
    results = {(home, away): margin > 0 for _, home, away, margin, _ in matches}
    # schedule (fetch_calendar.py): next journée and remaining games
    schedule = read_json(L["calendar"])["matches"]
    # official journée of the calendar (a game brought forward or postponed keeps its journée)
    official = {(m["home"], m["away"]): m["journee"] for m in schedule}
    matches = [(official.get((h, a), jn), h, a, mg, t) for jn, h, a, mg, t in matches]
    per_j = Counter(m["journee"] for m in schedule)
    played_j = Counter(m[0] for m in matches)
    # last snapshot = last journée mostly played; games brought forward from later journées count in it only
    last_j = max([j for j in played_j if played_j[j] * 2 >= per_j[j]], default=0)
    # History: one snapshot per journée, J0 = before the season. Real results up to journée j are kept, the rest is
    # simulated, and players are re-rated with the games played up to then (rating.rate_players).
    # a past journée is seen as of its last game played on time, before the next journée starts (the median of its
    # dates): a postponed game counts from the journée when it is played, and its data are not used before; a game
    # played early counts from its own journée
    by_j = defaultdict(list)
    for m in schedule:
        if m.get("time"):
            by_j[m["journee"]].append(m["time"][:19])  # same format as the game logs
    start = {j: sorted(ts)[len(ts) // 2] for j, ts in by_j.items()}
    history = []
    today = datetime.date.today().isoformat()
    cutoff = ""
    for j in range(last_j + 1):
        if j == last_j:
            cutoff = max((m[4] for m in matches), default="")
        elif j:
            cutoff = max([cutoff] + [m[4] for m in matches if m[0] == j and (j + 1 not in start or m[4] < start[j + 1])])
        done = [m for m in matches if j == last_j or (m[0] <= j and m[4] <= cutoff)]
        # licences as of the snapshot: last match played (J0: first match of the season), the latest one is today
        day = cutoff[:10] or min((m[4][:10] for m in matches), default=today)
        # ponytail: an absent player stays out for every remaining game (no return date: he is back when he plays again)
        teams = build_teams(
            roster,
            rate_players(ctx, roster, cutoff),
            max(day, today) if j == last_j else day,
            {team for _, home, away, _, _ in done for team in (home, away)},  # teams that have played
            absences(roster, index, cutoff),
            season_start,
        )
        real = Counter()
        for _, home, away, margin, _ in done:
            real[home if margin > 0 else away] += 1
        played = {(home, away): margin for _, home, away, margin, _ in done}
        powers = {t["id"]: t["power"] for t in teams}
        played_set = set(played)
        remaining = [m for m in schedule if (m["home"], m["away"]) not in played_set]
        upcoming = [m for m in schedule if m["journee"] == j + 1]
        # stakes of every remaining game for the latest snapshot (team sheet), of the next journée only before (too slow)
        track = [(m["home"], m["away"]) for m in (remaining if j == last_j else upcoming)]
        ranks, wins, stakes = simulate(powers, cal["k"], cal["h"], cal["s"], played=played, track=track)
        p_home = lambda m, powers=powers: 1 / (1 + math.exp(-(cal["k"] * (powers[m["home"]] - powers[m["away"]]) + cal["h"])))
        mean = sum(powers.values()) / len(powers)

        def stake(m, team, stakes=stakes):
            """The zone whose probability this game moves the most for `team`."""
            z, (w, lo) = max(
                stakes.get((m["home"], m["away"]), {}).get(team, {}).items(), key=lambda x: abs(x[1][0] - x[1][1]), default=(None, (0, 0))
            )
            return {"zone": z, "win": round(w, 3), "loss": round(lo, 3)} if z else None

        nxt = [
            {
                "home": m["home"],
                "away": m["away"],
                "time": m["time"],
                "p_home": round(p_home(m), 3),
                # the result once played; at the latest journée, those of its games already played
                "home_won": results.get((m["home"], m["away"])) if j < last_j or (m["home"], m["away"]) in played else None,
                "stakes": {str(t): stake(m, t) for t in (m["home"], m["away"])},
            }
            for m in upcoming
        ]
        for t in teams:
            r = ranks[t["id"]]
            mine = [m for m in remaining if t["id"] in (m["home"], m["away"])]
            opp = lambda m, tid=t["id"]: m["away"] if m["home"] == tid else m["home"]
            decisive = sorted(
                (
                    {
                        "journee": m["journee"],
                        "opp": opp(m),
                        "home": m["home"] == t["id"],
                        "p_win": round(p_home(m) if m["home"] == t["id"] else 1 - p_home(m), 3),
                        **(stake(m, t["id"]) or {}),
                    }
                    for m in mine
                    if j == last_j
                ),
                key=lambda d: -abs(d.get("win", 0) - d.get("loss", 0)),
            )[:DECISIVE]
            t.update(
                {
                    # schedule difficulty: mean power of the remaining opponents, relative to the league mean
                    "sos": round(sum(powers[opp(m)] for m in mine) / len(mine) - mean, 2) if mine else None,
                    "left": len(mine),
                    "left_home": sum(m["home"] == t["id"] for m in mine),
                    **({"decisive": decisive} if j == last_j else {}),
                    "real_wins": real[t["id"]],
                    "real_losses": sum(t["id"] in (m[1], m[2]) for m in done) - real[t["id"]],
                    "wins": round(wins[t["id"]], 1),
                    "losses": round(games - wins[t["id"]], 1),
                    "p_promotion": round(sum(r[:PROMOTION]), 4),
                    "p_playoffs": round(sum(r[:PLAYOFFS]), 4),
                    "p_playin": round(sum(r[:PLAYIN]), 4),
                    "p_relegation": round(sum(r[-RELEGATION:]), 4),
                }
            )
        history.append({"journee": j, "matches": len(done), "next": nxt, "teams": {t["id"]: t for t in teams}})
        print(f"journée {j}: {len(done)} matchs joués", flush=True)

    last = history[-1]["teams"]
    for h in history:
        for t in h["teams"].values():
            del t["id"]
    teams = sorted(({"id": t["id"], "name": t["name"], "code": t["code"]} for t in roster["teams"]), key=lambda t: -last[t["id"]]["wins"])
    out = {
        "season": roster["season"],
        "competition": roster["competition"],
        "games": games,
        "sims": SIMS,
        "zones": {"promotion": PROMOTION, "playoffs": PLAYOFFS, "playin": PLAYIN, "relegation": RELEGATION},
        "calibration": cal,
        "teams": teams,
        "history": history,
        "method": method(ctx, matches),
        # every absence of the season that changed a projection: current ones first, then the past ones
        "absents": absence_history(roster, index, history, today),
    }
    write_json(L["teams"], out, indent=2)
    for i, t in enumerate(teams, 1):
        h = last[t["id"]]
        print(
            f"{i:2} {t['name']:<36} {h['wins']:4.1f}-{h['losses']:4.1f}  power {h['power_rel']:+.2f}  "
            f"1er {h['p_promotion']:5.1%}  PO {h['p_playoffs']:5.1%}  PI {h['p_playin']:5.1%}  releg {h['p_relegation']:5.1%}"
        )
    export.league(L)


def selftest():
    ranks, wins, _ = simulate({"A": 10, "B": 0}, k=1, h=0, s=6, sims=2000)
    assert ranks["A"][0] > 0.99 and abs(sum(ranks["A"]) - 1) < 1e-9
    assert abs(wins["A"] + wins["B"] - 2) < 1e-9  # 2 games per season
    ranks, _, stakes = simulate({"A": 0, "B": 0}, k=1, h=0, s=6, sims=4000, track=[("A", "B")])
    assert 0.45 < ranks["A"][0] < 0.55  # equal teams ~ coin flip
    win, loss = stakes[("A", "B")]["A"]["promotion"]
    assert 0.7 < win < 0.8 and 0.2 < loss < 0.3  # winning A-B: 1st unless B wins B-A, then a 1-1 coin flip
    ranks, wins, _ = simulate({"A": 0, "B": 0}, k=1, h=0, s=6, sims=100, played={("A", "B"): 5, ("B", "A"): -3})
    assert ranks["A"][0] == 1 and wins["A"] == 2  # played games are kept, not re-simulated
    # LNB tiebreak: A, B, C 2-2 between them -> point difference between them: A +10-4-1+5 = 10, B -7, C -3
    m = {("A", "B"): 10, ("B", "A"): 4, ("B", "C"): 2, ("C", "B"): 3, ("C", "A"): 1, ("A", "C"): 5}
    assert rank_tied(["C", "B", "A"], m, random.Random(0)) == ["A", "C", "B"]
    # A wins all 4, then the rule restarts on B, C: B-C point difference (C +19) decides, not the 3-team one (B -21, C -41)
    m = {("A", "B"): 1, ("B", "A"): -1, ("A", "C"): 30, ("C", "A"): -30, ("B", "C"): 1, ("C", "B"): 20}
    assert rank_tied(["B", "C", "A"], m, random.Random(0)) == ["A", "C", "B"]
    print("selftest ok")
