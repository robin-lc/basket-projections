"""Elo ratings of a league's teams, from its results alone -> its Elo file (elo_2026.json...).

A benchmark for the projections (projection.py): no player, no absence, no transfer, only who beat whom. After each
game the winner takes points from the loser, the more so as the result was unexpected:

    P(home wins) = 1 / (1 + 10^−((home rating + home advantage − away rating) / 400))
    rating += K × (result − P)        result: 1 for a win, 0 for a loss

The ratings run through every season of the league in the game logs. Between two seasons a club keeps a share of its
gap to the league mean; a club that was not in the league starts above the mean when it comes down from the league
above, below it otherwise. The parameters are those that forecast the league's past seasons best (Brier score), the
same seasons the game model of the projections is fitted on (backtest.backtestable).
"""

import itertools
import math
from collections import defaultdict
from typing import NamedTuple

from . import backtest, export, lnb_stats
from .ids import TeamId
from .league import League
from .matches import Match, played_matches
from .paths import LNB_STATS
from .projection import cutoffs, last_journee, official_journees
from .season import SEASON
from .store import read_json, write_json

START = 1500  # mean rating of a league
SCALE = 400  # rating gap that multiplies the odds of a win by 10
TIERS = ("PROA", "PROB")  # LNB codes of the leagues a club moves between, the highest first
USUAL_MARGIN = 10  # points: the win that moves the ratings by K when the margin counts

STAYED, PROMOTED, RELEGATED = "stayed", "promoted", "relegated"


class Params(NamedTuple):
    k: float  # points a game moves a rating by, at most
    home: float  # home advantage, in rating points
    carry: float  # share of its gap to the league mean a club keeps from a season to the next
    promoted: float  # points below the mean a club new to the league starts at
    relegated: float  # points above the mean a club coming down from the league above starts at
    margin: bool  # a larger win moves the ratings more


GRID = [
    Params(*values)
    for values in itertools.product(
        (10, 15, 20, 25, 30, 40),
        (40, 60, 80, 100, 120),
        (0.3, 0.5, 0.7, 0.9, 1.0),
        (0, 50, 100, 150, 200, 250),
        (0, 50, 100, 150, 200),
        (False, True),
    )
]


class Season(NamedTuple):
    """A season of the league: its games, and where each of its teams was the season before."""

    year: int
    matches: list[Match]
    club: dict[TeamId, int]  # the LNB gives a club a new team id every season
    origin: dict[TeamId, str]  # STAYED, PROMOTED or RELEGATED


class Clubs:
    """Club numbers across the seasons: two teams are the same club when they share their LNB code or their name (a
    club changes one or the other now and then, not both at once)."""

    def __init__(self):
        self._known: dict[object, int] = {}

    def number(self, team, labels):
        """`labels`: the team's (code, name), the ones the game logs give."""
        keys = [("code", labels[0]), ("name", labels[1])] if any(labels) else [("id", team)]
        keys = [key for key in keys if key[1]]
        club = next((self._known[key] for key in keys if key in self._known), len(set(self._known.values())))
        self._known.update(dict.fromkeys(keys, club))
        return club


def team_labels(comp_id, lnb):
    """Team id -> (LNB code, name) of the teams of a competition, as the game logs name them (as an opponent)."""
    out = {}
    for p in lnb["players"].values():
        for s in p["seasons"]:
            if s["competition"] == comp_id:
                for g in s["games"]:
                    team = g["away_team"]
                    out[team["external_id"]] = (team.get("team_code"), team.get("team_name"))
    return out


def seasons(lnb, ref, last=SEASON, current=None, teams=None) -> list[Season]:
    """The seasons of the league `ref` up to `last`, in order. For the season `last`: `current` = its matches, when
    they are not the ones of the game logs as they are (official journées), and `teams` = {team id: (code, name)} of
    its teams, when some may not have played yet."""
    comps = sorted(
        (c["year"], c["abbrev"], int(cid)) for cid, c in lnb["competitions"].items() if c["abbrev"] in TIERS or c["abbrev"] == ref
    )
    clubs, league_of, out = Clubs(), defaultdict(dict), []
    for year, abbrev, comp_id in comps:
        if year > last:
            continue
        latest = (year, abbrev) == (last, ref)
        matches = current if latest and current is not None else played_matches(comp_id, lnb)
        labels = teams if latest and teams is not None else team_labels(comp_id, lnb)
        ids = sorted({*(labels if latest else ()), *(t for m in matches for t in (m.home, m.away))})
        club = {t: clubs.number(t, labels.get(t, (None, None))) for t in ids}
        if len(set(club.values())) < len(ids):
            raise ValueError(f"{abbrev} {year}: two teams look like the same club, by their code or their name")
        for number in club.values():
            league_of[year][number] = abbrev
        if abbrev == ref:
            before = league_of.get(year - 1, {})
            out.append(Season(year, matches, club, {t: origin(ref, before.get(c)) for t, c in club.items()}))
    return out


def origin(ref, before):
    """Where a club of the league `ref` comes from, `before` being the league it played in the season before."""
    if before == ref:
        return STAYED
    return RELEGATED if before in leagues_above(ref) else PROMOTED


def leagues_above(ref):
    return TIERS[: TIERS.index(ref)] if ref in TIERS else ()


def season_start(season: Season, last, p: Params):
    """Team id -> rating before the first game of a season, `last` being the ratings of the clubs at the end of the
    season before. The mean of the league is brought back to START."""
    raw = {}
    for team, club in season.club.items():
        if season.origin[team] == STAYED and club in last:
            raw[team] = START + p.carry * (last[club] - START)
        else:
            raw[team] = START + (p.relegated if season.origin[team] == RELEGATED else -p.promoted)
    shift = START - sum(raw.values()) / len(raw)
    return {team: rating + shift for team, rating in raw.items()}


def win_probability(home, away, p: Params):
    return 1 / (1 + 10 ** (-(home + p.home - away) / SCALE))


def play(ratings, matches, p: Params):
    """Plays `matches` (by time) on `ratings`, updated in place -> the forecasts [(P(home wins), home won)] made
    before each game."""
    out = []
    for m in matches:
        expected = win_probability(ratings[m.home], ratings[m.away], p)
        won = m.margin > 0
        weight = math.log1p(abs(backtest.capped(m.margin))) / math.log1p(USUAL_MARGIN) if p.margin else 1
        move = p.k * weight * (won - expected)
        ratings[m.home] += move
        ratings[m.away] -= move
        out.append((expected, won))
    return out


def run(played: list[Season], p: Params):
    """Every season in a row -> per season, (the ratings before its first game, the forecasts of its games)."""
    last, out = {}, []
    for season in played:
        ratings = season_start(season, last, p)
        start = dict(ratings)
        out.append((start, play(ratings, season.matches, p)))
        last = {season.club[team]: rating for team, rating in ratings.items()}
    return out


class Fit(NamedTuple):
    params: Params  # the ones that suit every scored season
    brier: float  # of the forecasts of the scored seasons
    games: int
    held_out: bool  # each season forecast with the parameters that suit the others (needs two seasons)


def fit(played: list[Season], scored, without=None) -> Fit:
    """The parameters of GRID that forecast the seasons `scored` (years) best. The earlier seasons only bring the
    ratings to where they stand when the scored ones start. `without`: a scored season the parameters must not be
    chosen on (unless it is the only one); the Brier score is the one of all the scored seasons either way."""
    past = [s for s in played if s.year <= max(scored)]
    errors = {
        p: {s.year: sum((f - won) ** 2 for f, won in forecasts) for s, (_, forecasts) in zip(past, run(past, p), strict=True)} for p in GRID
    }
    best = lambda years: min(GRID, key=lambda p: sum(errors[p][y] for y in years))
    held_out = len(scored) > 1
    error = sum(errors[best([y for y in scored if y != year]) if held_out else best(scored)][year] for year in scored)
    games = sum(len(s.matches) for s in past if s.year in scored)
    return Fit(best([y for y in scored if y != without] or scored), error / games, games, held_out)


def snapshots(season: Season, start, schedule, p: Params):
    """The ratings as of each journée played of the current season, as the snapshots of the projections see it (same
    games, same cutoffs), with the forecasts of the next journée -> (history, the forecasts that can be checked:
    [(P(home wins), home won)] of the games played after the cutoff they were forecast at)."""
    matches = season.matches
    result = {(m.home, m.away): m for m in matches}
    last = last_journee(matches, schedule)
    history, checked = [], []
    for journee, cutoff in enumerate(cutoffs(matches, schedule, last)):
        latest = journee == last
        done = [m for m in matches if latest or (m.journee <= journee and m.time <= cutoff)]
        ratings = dict(start)
        play(ratings, done, p)
        upcoming = [(m["home"], m["away"]) for m in schedule if m["journee"] == journee + 1]
        forecasts = {pair: win_probability(ratings[pair[0]], ratings[pair[1]], p) for pair in upcoming}
        if not latest:
            checked += [(f, result[pair].margin > 0) for pair, f in forecasts.items() if pair in result and result[pair].time > cutoff]
        history.append(
            {
                "journee": journee,
                "matches": len(done),
                "ratings": {team: round(rating, 1) for team, rating in ratings.items()},
                "next": [{"home": home, "away": away, "p_home": round(f, 3)} for (home, away), f in forecasts.items()],
            }
        )
    return history, checked


def game_changes(season: Season, start, p: Params):
    """Every game played this season, by time, with what it moved: `change` = points won by the home team, and lost by
    the away one. Added to the ratings before the season, they lead to the latest ones."""
    ratings, out = dict(start), []
    for m in season.matches:
        before = ratings[m.home]
        [(expected, _)] = play(ratings, [m], p)
        out.append(
            {
                "journee": m.journee,
                "time": m.time,
                "home": m.home,
                "away": m.away,
                "margin": m.margin,
                "p_home": round(expected, 3),
                "change": round(ratings[m.home] - before, 1),
            }
        )
    return out


def ratings_file(lnb, roster, schedule, league: League):
    """The Elo file of a season of the league: the parameters, how they forecast the finished seasons and this one,
    the ratings as of each journée played (history, journée 0 = before the season) and the games behind them. The
    teams of the season are those of the `roster`: all of them are rated from journée 0, whoever has played. A
    finished season is rated with the parameters that suit the others."""
    season = league.season
    scored = backtest.backtestable(lnb, league.abbrev, SEASON)
    if not scored:
        raise ValueError(f"{league.abbrev}: no past season to replay, the Elo parameters cannot be fitted")
    fitted = fit(seasons(lnb, league.abbrev, max(scored)), scored, without=season)
    current = official_journees(played_matches(league.competition, lnb), schedule)
    played = seasons(lnb, league.abbrev, season, current, {t["id"]: (t["code"], t["name"]) for t in roster["teams"]})
    start, _ = run(played, fitted.params)[-1]
    history, checked = snapshots(played[-1], start, schedule, fitted.params)
    return {
        "start": START,
        "scale": SCALE,
        # no league above: no club comes down into this one, the value fitted is arbitrary
        "params": fitted.params._asdict() | ({} if leagues_above(league.abbrev) else {"relegated": None}),
        "usual_margin": USUAL_MARGIN,
        "first_season": played[0].year,
        "backtest": {"seasons": scored, "games": fitted.games, "brier": fitted.brier, "held_out": fitted.held_out},
        "accuracy": {"games": len(checked), "brier": round(backtest.brier(checked), 4) if checked else None},
        "newcomers": {team: o for team, o in played[-1].origin.items() if o != STAYED},
        "history": history,
        "games": game_changes(played[-1], start, fitted.params),
    }


def main(league: League):
    out = ratings_file(lnb_stats.read(LNB_STATS), read_json(league.roster), read_json(league.calendar)["matches"], league)
    write_json(league.elo, out, indent=2)
    p, test = out["params"], out["backtest"]
    print(
        f"Elo: K={p['k']}, home {p['home']}, carry {p['carry']}, promoted −{p['promoted']}, relegated +{p['relegated'] or 0}, "
        f"margin {'on' if p['margin'] else 'off'}: Brier {test['brier']:.3f} on {test['games']} games"
    )
    export.league(league)
