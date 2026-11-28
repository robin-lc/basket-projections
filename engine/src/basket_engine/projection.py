"""Team strength + season simulation for a league -> its teams file (teams_2026.json...).

Run after the fetch commands (fetch/). The players are rated here again, as of each journée.

Team power: rotation.py. Calibration on the league's past seasons (from lnb_stats.json game logs):
  win% ≈ 0.5 + b × (power − season mean)   ->  game model P(A beats B) = logistic(4b × (pA − pB) ± h)
  h = home advantage, logit of the home win rate.
Season simulation and LNB tie-breaks: simulation.py.
"""

import datetime
import math
from collections import Counter, defaultdict
from collections.abc import Callable
from dataclasses import asdict, dataclass
from typing import TypedDict

from . import export, rating
from .boxscore import game_score
from .league import League
from .matches import Match, played_matches, team_records
from .paths import LNB_STATS
from .rating import Context, prepare, rate_players
from .rotation import OPEN, ROTATION, GameIndex, absences, build_teams, full_name, game_index, licensed_games
from .season import SEASON
from .simulation import SIMS, simulate, win_probability
from .simulation_cache import SimulationCache
from .store import read_json, write_json

DECISIVE = 5  # most decisive remaining matches kept per team
MIN_GAMES = 10  # games of a past team-season to count in the calibration


class Calibration(TypedDict):
    k: float
    h: float
    s: float
    home_win: float
    r2: float
    team_seasons: int


def calibrate(lnb, ref, season=SEASON) -> Calibration:
    """Game model of the league `ref` (LNB code) from its past seasons: k, h, s (module docstring) and how they fit."""
    past = [int(cid) for cid, c in lnb["competitions"].items() if c["abbrev"] == ref and c["year"] < season]
    records = {cid: team_records(cid, lnb) for cid in past}
    xs, ys, home_n, home_w = [], [], 0, 0
    for rec in records.values():
        mean = sum(r.power for r in rec.values()) / len(rec)
        for r in rec.values():
            if r.games >= MIN_GAMES:
                xs.append(r.power - mean)
                ys.append(r.wins / r.games - 0.5)
                home_n += r.home_games
                home_w += r.home_wins
    b = sum(x * y for x, y in zip(xs, ys, strict=True)) / sum(x * x for x in xs)
    ss_res = sum((y - b * x) ** 2 for x, y in zip(xs, ys, strict=True))
    r2 = 1 - ss_res / sum(y * y for y in ys)
    home = home_w / home_n
    k, h = 4 * b, math.log(home / (1 - home))
    # margin scale: home margin ≈ s × logit(P(home win)) over the same past games (regression through 0)
    xm = []
    for cid, rec in records.items():
        xm += [
            (k * (rec[m.home].power - rec[m.away].power) + h, m.margin) for m in played_matches(cid, lnb) if m.home in rec and m.away in rec
        ]
    s = sum(x * m for x, m in xm) / sum(x * x for x, _ in xm)
    return {"k": k, "h": h, "s": s, "home_win": home, "r2": r2, "team_seasons": len(xs)}


def official_journees(matches, schedule):
    """The matches with the journée of the calendar: a game brought forward or postponed keeps its journée."""
    official = {(m["home"], m["away"]): m["journee"] for m in schedule}
    return [m._replace(journee=official.get((m.home, m.away), m.journee)) for m in matches]


def last_journee(matches, schedule):
    """The last journée mostly played: the one of the latest snapshot. Games brought forward from later journées count
    in it only."""
    scheduled = Counter(m["journee"] for m in schedule)
    played = Counter(m.journee for m in matches)
    return max([j for j in played if played[j] * 2 >= scheduled[j]], default=0)


def cutoffs(matches, schedule, last):
    """Time each journée 0..last is seen as of ("" = before the season): its last game played on time, before the next
    journée starts (the median of its dates). A postponed game counts from the journée when it is played, and its data
    are not used before; a game played early counts from its own journée. The latest journée sees every game played."""
    by_j = defaultdict(list)
    for m in schedule:
        if m.get("time"):
            by_j[m["journee"]].append(m["time"][:19])  # same format as the game logs
    start = {j: sorted(ts)[len(ts) // 2] for j, ts in by_j.items()}
    out, cutoff = [], ""
    for j in range(last + 1):
        if j == last:
            cutoff = max((m.time for m in matches), default="")
        elif j:
            cutoff = max([cutoff] + [m.time for m in matches if m.journee == j and (j + 1 not in start or m.time < start[j + 1])])
        out.append(cutoff)
    return out


@dataclass(frozen=True)
class Season:
    """What every snapshot of a projection shares."""

    league: League
    roster: dict
    schedule: list  # the calendar's matches
    matches: list[Match]  # played, with their official journée
    index: GameIndex
    ctx: Context
    cal: Calibration
    today: str
    sims: int
    simulate: Callable  # simulation.simulate, or the same through a SimulationCache

    @property
    def results(self):
        """(home, away) -> did the home team win, for every game played so far."""
        return {(m.home, m.away): m.margin > 0 for m in self.matches}

    @property
    def start(self):
        """Date of the first game of the season, "" before it."""
        return min((d for dates in self.index.team_games.values() for d in dates), default="")


def main_stake(stakes, match, team):
    """The zone whose probability this game (calendar entry) moves the most for `team`."""
    by_zone = stakes.get((match["home"], match["away"]), {}).get(team, {})
    zone, (win, loss) = max(by_zone.items(), key=lambda x: abs(x[1][0] - x[1][1]), default=(None, (0, 0)))
    return {"zone": zone, "win": round(win, 3), "loss": round(loss, 3)} if zone else None


def snapshot(season: Season, journee, cutoff, latest):
    """The projection as of a journée (0 = before the season): the real results up to it are kept, the rest is
    simulated, and the players are rated with the games played up to `cutoff` (cutoffs). `latest`: the current one,
    which sees everything played, today's licences, and gets the stakes of every remaining game."""
    lg, cal, schedule, matches = season.league, season.cal, season.schedule, season.matches
    done = [m for m in matches if latest or (m.journee <= journee and m.time <= cutoff)]
    # licences as of the snapshot: last match played (journée 0: first match of the season), the latest one is today
    day = cutoff[:10] or min((m.time[:10] for m in matches), default=season.today)
    started = {team for m in done for team in (m.home, m.away)}
    # an absent player stays out for every remaining game (no return date: he is back when he plays again)
    teams = build_teams(
        season.roster,
        # the latest one is rated like the roster file (rating.rate): with every game played, in every league
        rate_players(season.ctx, season.roster, None if latest else cutoff),
        max(day, season.today) if latest else day,
        started,
        absences(season.roster, season.index, cutoff),
        season.start,
    )
    played = {(m.home, m.away): m.margin for m in done}
    real = Counter(m.home if m.margin > 0 else m.away for m in done)
    powers = {t["id"]: t["power"] for t in teams}
    mean = sum(powers.values()) / len(powers)
    games = 2 * (len(teams) - 1)
    remaining = [m for m in schedule if (m["home"], m["away"]) not in played]
    upcoming = [m for m in schedule if m["journee"] == journee + 1]
    # stakes of every remaining game for the latest snapshot (team sheet), of the next journée only before (too slow)
    track = [(m["home"], m["away"]) for m in (remaining if latest else upcoming)]
    ranks, wins, stakes = season.simulate(powers, cal["k"], cal["h"], cal["s"], lg.zones, sims=season.sims, played=played, track=track)
    p_home = lambda m: win_probability(cal["k"] * (powers[m["home"]] - powers[m["away"]]) + cal["h"])
    nxt = [
        {
            "home": m["home"],
            "away": m["away"],
            "time": m["time"],
            "p_home": round(p_home(m), 3),
            # the result once played, even after this journée's cutoff: None for the games still to come today
            "home_won": season.results.get((m["home"], m["away"])),
            "stakes": {str(t): main_stake(stakes, m, t) for t in (m["home"], m["away"])},
        }
        for m in upcoming
    ]
    for t in teams:
        tid = t["id"]
        r = ranks[tid]
        mine = [m for m in remaining if tid in (m["home"], m["away"])]
        opp = lambda m, tid=tid: m["away"] if m["home"] == tid else m["home"]
        outlook = {
            # schedule difficulty: mean power of the remaining opponents, relative to the league mean
            "sos": round(sum(powers[opp(m)] for m in mine) / len(mine) - mean, 2) if mine else None,
            "left": len(mine),
            "left_home": sum(m["home"] == tid for m in mine),
        }
        if latest:
            decisive = [
                {
                    "journee": m["journee"],
                    "opp": opp(m),
                    "home": m["home"] == tid,
                    "p_win": round(p_home(m) if m["home"] == tid else 1 - p_home(m), 3),
                    **(main_stake(stakes, m, tid) or {}),
                }
                for m in mine
            ]
            outlook["decisive"] = sorted(decisive, key=lambda d: -abs(d.get("win", 0) - d.get("loss", 0)))[:DECISIVE]
        t.update(
            outlook
            | {
                "real_wins": real[tid],
                "real_losses": sum(tid in (m.home, m.away) for m in done) - real[tid],
                "wins": round(wins[tid], 1),
                "losses": round(games - wins[tid], 1),
                "p_promotion": round(sum(r[: lg.zones.promotion]), 4),
                "p_playoffs": round(sum(r[: lg.zones.playoffs]), 4),
                "p_playin": round(sum(r[: lg.zones.playin]), 4),
                "p_relegation": round(sum(r[-lg.zones.relegation :]), 4),
            }
        )
    return {"journee": journee, "matches": len(done), "next": nxt, "teams": {t["id"]: t for t in teams}}


def absence_history(roster, index, history, today):
    """Every absence that changed the projection of a journée (absent, and in the rotation otherwise), as one episode:
    "since" = when he became absent (3rd game missed, as in the calculation), "back" = first game played again (None:
    still absent), "missed" = games missed in a row, "gone" = his licence ended during the absence."""
    team_games, played = index
    players = {(t["id"], p["id"]): (p, t) for t in roster["teams"] for p in t["players"]}
    episodes = {}
    for snap in history:
        for tid, team in snap["teams"].items():
            for p in team["players"]:
                if p["absent"] and p["would_play"]:
                    episodes[(tid, p["id"], p["absent_since"])] = p  # the latest journée wins (rating)
    out = []
    for (tid, pid, since), p in episodes.items():
        player, team = players[(tid, pid)]
        dates = licensed_games(player, sorted(team_games[tid]))
        mine = played[str(pid)]
        back = next((d for d in dates if d > since and d in mine), None)
        last_played = max((d for d in mine if d < since), default="")
        out.append(
            {
                "name": full_name(player),
                "team": team["name"],
                "position": p["position"],
                "rating": p["rating"]["global"] if p["rating"] else None,
                "since": since,
                "back": back,
                "missed": sum(1 for d in dates if last_played < d and (back is None or d < back)),
                "gone": back is None and player.get("until", OPEN) < today,
            }
        )
    return sorted(out, key=lambda a: (a["back"] is not None or a["gone"], a["team"], a["name"]))


def method(ctx: Context, matches):
    """Parameters and coefficients actually used, shown on the Méthode page."""
    return {
        "K": rating.K,
        "rated_min": rating.RATED_MIN,
        "weights": {str(y): w for y, w in rating.PAST.items()},
        "season": SEASON,
        "age": {"young": rating.AGE_YOUNG, "old": rating.AGE_OLD, "up": rating.AGE_UP, "down": rating.AGE_DOWN},
        "calib": {"min": rating.CALIB_MIN, "pairs": rating.CALIB_PAIRS},
        "ref": ctx.ref,
        "lnb_coefs": [
            {"abbrev": a, "name": rating.LNB_LEAGUES[a], "coef": round(c, 2), "calibrated": ok, "estimate": rating.PROVISIONAL[a]}
            for a, (c, ok) in ctx.coefs.items()
        ],
        "pos_gs40": {p: round(game_score(s), 1) for p, s in sorted(ctx.pos40.items()) if p != "?"},
        "rotation": ROTATION,
        "decisive": DECISIVE,
        "matches_played": len(matches),
    }


def project(lnb, roster, schedule, league: League, today, sims=SIMS, simulate=simulate):
    """The teams file of the league: one snapshot per journée played (history, journée 0 = before the season), the
    latest being the current projection. `schedule` = the calendar's matches, `today` = ISO date."""
    cal = calibrate(lnb, league.abbrev)
    print(
        f"calibration: k={cal['k']:.3f}, s={cal['s']:.2f} pts, home win {cal['home_win']:.1%}, R²={cal['r2']:.2f} "
        f"on {cal['team_seasons']} team-seasons"
    )
    matches = official_journees(played_matches(league.competition, lnb), schedule)
    season = Season(
        league=league,
        roster=roster,
        schedule=schedule,
        matches=matches,
        index=game_index(league.competition, lnb, matches),
        ctx=prepare(lnb, league.abbrev),
        cal=cal,
        today=today,
        sims=sims,
        simulate=simulate,
    )
    last = last_journee(matches, schedule)
    history = []
    for journee, cutoff in enumerate(cutoffs(matches, schedule, last)):
        history.append(snapshot(season, journee, cutoff, latest=journee == last))
        print(f"journée {journee}: {history[-1]['matches']} matchs joués", flush=True)

    absents = absence_history(roster, season.index, history, today)
    latest = history[-1]["teams"]
    order = sorted(roster["teams"], key=lambda t: -latest[t["id"]]["wins"])
    for snap in history:  # engine-only ids: teams are keyed by theirs, players are published without
        for t in snap["teams"].values():
            del t["id"]
            for p in t["players"]:
                del p["id"]
    return {
        "season": roster["season"],
        "competition": roster["competition"],
        "games": 2 * (len(roster["teams"]) - 1),
        "sims": sims,
        "zones": asdict(league.zones),
        "calibration": cal,
        "teams": [{"id": t["id"], "name": t["name"], "code": t["code"]} for t in order],
        "history": history,
        "method": method(season.ctx, matches),
        # every absence of the season that changed a projection: current ones first, then the past ones
        "absents": absents,
    }


def main(league: League):
    cache = SimulationCache(league.simulations)
    out = project(
        read_json(LNB_STATS),
        read_json(league.roster),
        read_json(league.calendar)["matches"],
        league,
        datetime.date.today().isoformat(),
        simulate=cache.simulate,
    )
    cache.save()
    write_json(league.teams, out, indent=2)
    latest = out["history"][-1]["teams"]
    for i, t in enumerate(out["teams"], 1):
        h = latest[t["id"]]
        print(
            f"{i:2} {t['name']:<36} {h['wins']:4.1f}-{h['losses']:4.1f}  power {h['power_rel']:+.2f}  "
            f"1er {h['p_promotion']:5.1%}  PO {h['p_playoffs']:5.1%}  PI {h['p_playin']:5.1%}  releg {h['p_relegation']:5.1%}"
        )
    export.league(league)
