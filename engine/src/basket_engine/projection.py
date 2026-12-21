"""Team strength + season simulation for a league -> its teams file (teams_2026.json...).

Run after the fetch commands (fetch/). The players are rated here again, as of each journée.

Team power = the players' power (rotation.py) + a correction from the results of the season (backtest.corrections).
Game model P(A beats B) = logistic(k × (pA − pB) ± h), fitted on the league's past seasons replayed journée by journée
(backtest.py). Season simulation and LNB tie-breaks: simulation.py.
"""

import datetime
import math
from collections import Counter, defaultdict
from collections.abc import Callable
from dataclasses import asdict, dataclass
from typing import TypedDict

from . import backtest, export, lnb_stats, rating
from .boxscore import game_score
from .league import LEAGUES, League
from .matches import Match, played_matches
from .paths import LNB_STATS
from .rating import Context, prepare, rate_players
from .rotation import OPEN, ROTATION, GameIndex, absences, build_teams, full_name, game_index, licensed_games
from .season import SEASON
from .simulation import SIMS, simulate, win_probability
from .simulation_cache import SimulationCache
from .store import read_json, write_json

DECISIVE = 5  # most decisive remaining matches kept per team


class Calibration(TypedDict):
    k: float  # logit per point of power
    h: float  # home advantage, logit
    s: float  # points of margin per logit
    beta: float  # points of margin per point of power (k × s)
    prior_games: int  # games without surprise the players' power is worth, against the results of the season
    sigma: float  # points a game's margin is off the expected one (standard deviation)
    home_win: float
    seasons: list[int]  # the replayed seasons
    games: int
    brier: float  # of the forecasts of those games
    brier_home: float  # of always giving the home team its usual win rate
    held_out: bool  # each season forecast by a model fitted on the others


def calibrate(lnb, ref, season=SEASON) -> Calibration:
    """Game model of the league `ref` (LNB code) for `season`, fitted on the league's finished seasons as the engine
    would have projected them. The weight of the players' ratings against the results is the one that suits every
    league of the site. A finished season is not fitted on itself: its model comes from the others (unless it is the
    only one), in every league. The Brier scores are those of all the finished seasons, whatever `season`."""
    replayed = {
        code: {year: backtest.replay(lnb, code, year) for year in backtest.backtestable(lnb, code, SEASON)}
        for code in sorted({ref, *(lg.abbrev for lg in LEAGUES.values())})
    }
    leagues = {code: seasons for code, seasons in replayed.items() if seasons}
    if ref not in leagues:
        raise ValueError(f"{ref}: no past season to replay, the game model cannot be fitted")
    others = {code: {y: g for y, g in seasons.items() if y != season} for code, seasons in leagues.items()}
    known = {code: seasons for code, seasons in others.items() if seasons}
    if ref not in known:
        known = leagues
    seasons = known[ref]
    model = backtest.fit(seasons, backtest.shared_prior_games(known))
    evaluation = backtest.evaluate(leagues, ref)
    games = [g for played in seasons.values() for g in played]
    return {
        "k": model.beta / model.s,
        "h": model.home / model.s,
        "s": model.s,
        "beta": model.beta,
        "prior_games": model.prior_games,
        "sigma": backtest.residual_sd(model, seasons),
        "home_win": backtest.home_rate(games),
        "seasons": list(leagues[ref]),
        "games": sum(len(played) for played in leagues[ref].values()),
        "brier": evaluation.brier,
        "brier_home": evaluation.brier_home,
        "held_out": evaluation.held_out,
    }


def results_corrections(cal: Calibration, done, powers, earlier):
    """Team -> (correction in points of power, games played) from the games `done`: what their margins say the
    players' powers miss. A game is compared with the powers projected before it: those of the last of the `earlier`
    snapshots [(cutoff, powers)] seen before the game, the current `powers` when there is none."""

    def before(m):
        return next((p for cutoff, p in reversed(earlier) if cutoff < m.time), powers)

    surprises = [
        (m.home, m.away, backtest.capped(m.margin) - cal["beta"] * (before(m)[m.home] - before(m)[m.away]) - cal["h"] * cal["s"])
        for m in done
    ]
    points = backtest.corrections(surprises, cal["prior_games"])
    played = Counter(t for m in done for t in (m.home, m.away))
    return {t: (points.get(t, 0.0) / cal["beta"], played[t]) for t in powers}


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


def snapshot(season: Season, journee, cutoff, latest, earlier):
    """The projection as of a journée (0 = before the season): the real results up to it are kept, the rest is
    simulated, and the players are rated with the games played up to `cutoff` (cutoffs). `latest`: the current one,
    which sees everything played, today's licences, and gets the stakes of every remaining game. `earlier`: the
    (cutoff, players' powers) of the snapshots before this one. -> the snapshot, its players' powers."""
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
        lg.season,
    )
    played = {(m.home, m.away): m.margin for m in done}
    real = Counter(m.home if m.margin > 0 else m.away for m in done)
    players_powers = {t["id"]: t["power"] for t in teams}
    corrected = results_corrections(cal, done, players_powers, earlier)
    powers = {tid: power + corrected[tid][0] for tid, power in players_powers.items()}
    mean = sum(powers.values()) / len(powers)
    for t in teams:
        t.update(
            {
                "power": round(powers[t["id"]], 2),
                "power_rel": round(powers[t["id"]] - mean, 2),
                "correction": round(corrected[t["id"]][0], 2) + 0.0,  # no -0.0
            }
        )
    # how far the real power may be from the estimate: less as the results come in
    spread = cal["prior_games"] and {
        tid: cal["sigma"] / cal["beta"] / math.sqrt(n + cal["prior_games"]) for tid, (_, n) in corrected.items()
    }
    games = 2 * (len(teams) - 1)
    remaining = [m for m in schedule if (m["home"], m["away"]) not in played]
    upcoming = [m for m in schedule if m["journee"] == journee + 1]
    # stakes of every remaining game for the latest snapshot (team sheet), of the next journée only before (too slow)
    track = [(m["home"], m["away"]) for m in (remaining if latest else upcoming)]
    ranks, wins, stakes = season.simulate(
        powers, cal["k"], cal["h"], cal["s"], lg.zones, sims=season.sims, played=played, track=track, spread=spread or None
    )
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
    return {"journee": journee, "matches": len(done), "next": nxt, "teams": {t["id"]: t for t in teams}}, players_powers


def accuracy(history, seen, matches, home_win):
    """How the forecasts of the season did so far: the Brier score of the next-journée forecasts of every past
    snapshot against the real results, and the one of always giving the home team `home_win`. `seen` = the cutoff of
    each snapshot: a game already played when the forecast was made does not count."""
    time = {(m.home, m.away): m.time for m in matches}
    forecasts = [
        (m["p_home"], m["home_won"])
        for snap, cutoff in zip(history[:-1], seen, strict=False)
        for m in snap["next"]
        if m["home_won"] is not None and time[m["home"], m["away"]] > cutoff
    ]
    if not forecasts:
        return {"games": 0, "brier": None, "brier_home": None}
    return {
        "games": len(forecasts),
        "brier": round(backtest.brier(forecasts), 4),
        "brier_home": round(backtest.brier([(home_win, won) for _, won in forecasts]), 4),
    }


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
        mine = played.get((str(pid), tid), set())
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
        "weights": {str(y): w for y, w in rating.past_weights(ctx.season).items()},
        "season": ctx.season,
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
        "margin_cap": backtest.MARGIN_CAP,
        "matches_played": len(matches),
    }


def project(lnb, roster, schedule, league: League, today, sims=SIMS, simulate=simulate, cal: Calibration | None = None):
    """The teams file of the league: one snapshot per journée played (history, journée 0 = before the season), the
    latest being the current projection. `schedule` = the calendar's matches, `today` = ISO date. `cal`: the game
    model, when `lnb` cannot give it (a finished season is fitted on the others, that its own `lnb` does not hold)."""
    cal = cal or calibrate(lnb, league.abbrev, league.season)
    print(
        f"calibration: k={cal['k']:.3f}, s={cal['s']:.2f} pts, players' power worth {cal['prior_games']} games, "
        f"Brier {cal['brier']:.3f} (home team alone {cal['brier_home']:.3f}) on {cal['games']} games"
    )
    matches = official_journees(played_matches(league.competition, lnb), schedule)
    season = Season(
        league=league,
        roster=roster,
        schedule=schedule,
        matches=matches,
        index=game_index(league.competition, lnb, matches),
        ctx=prepare(lnb, league.abbrev, league.season),
        cal=cal,
        today=today,
        sims=sims,
        simulate=simulate,
    )
    last = last_journee(matches, schedule)
    history, earlier = [], []
    for journee, cutoff in enumerate(cutoffs(matches, schedule, last)):
        snap, players_powers = snapshot(season, journee, cutoff, journee == last, earlier)
        history.append(snap)
        earlier.append((cutoff, players_powers))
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
        "accuracy": accuracy(history, [cutoff for cutoff, _ in earlier], matches, cal["home_win"]),
        "teams": [{"id": t["id"], "name": t["name"], "code": t["code"]} for t in order],
        "history": history,
        "method": method(season.ctx, matches),
        # every absence of the season that changed a projection: current ones first, then the past ones
        "absents": absents,
    }


def main(league: League):
    cache = SimulationCache(league.simulations)
    out = project(
        lnb_stats.read(LNB_STATS),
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
