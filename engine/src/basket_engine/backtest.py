"""Replay of a league's past seasons, journée by journée, to fit the game model on what the engine would have projected
before each game (not on what the teams did afterwards), and to measure how good those forecasts were.

A past season is seen through `as_of`: nothing played after it exists. Its rosters are rebuilt from the game logs
(`past_roster`): the players who appeared on a team's sheets that season, a hindsight the real projections do not have.

Game model, in points: home margin ≈ beta × (power home − power away) + (correction home − correction away) + home
advantage, where the corrections are what the results of the season say the players' ratings miss (`corrections`).
"""

import math
from collections import defaultdict
from typing import NamedTuple

from .ids import TeamId
from .matches import game_teams, played_matches
from .rating import prepare, rate_players
from .rotation import absences, build_teams, game_index

MARGIN_CAP = 25  # points: a larger win says no more about the teams
PRIOR_GAMES = (0, 2, 4, 6, 8, 10, 12, 15, 20, 25, 30, 40, 60)  # candidates for the weight of the players' ratings, in games


class Game(NamedTuple):
    """A played game and the players' powers of its teams as projected just before it."""

    season: int
    time: str
    home: TeamId
    away: TeamId
    power_home: float
    power_away: float
    margin: int  # home points − away points

    @property
    def diff(self):
        return self.power_home - self.power_away


def capped(margin):
    return max(-MARGIN_CAP, min(MARGIN_CAP, margin))


def as_of(lnb, season):
    """`lnb` without anything played after `season`."""
    comps = {cid: c for cid, c in lnb["competitions"].items() if c["year"] <= season}
    players = {pid: p | {"seasons": [s for s in p["seasons"] if str(s["competition"]) in comps]} for pid, p in lnb["players"].items()}
    return {"competitions": comps, "players": players}


def past_roster(comp_id, lnb, matches):
    """The roster of a past competition from its game logs. A player belongs to each team he has a log with: from the
    season's start for the team's first sheets, from his first log otherwise (signed or traded during the season), and
    until his last log with a team he left for another one."""
    dates = defaultdict(lambda: defaultdict(list))  # player -> team -> dates of his logs
    first_game = {}
    for pid, team, g in game_teams(comp_id, lnb, matches):
        day = g["match_time_utc"][:10]
        dates[pid][team].append(day)
        first_game[team] = min(day, first_game.get(team, day))
    positions = {pid: s["position"] for pid, p in lnb["players"].items() for s in p["seasons"] if s["competition"] == comp_id}
    teams = defaultdict(list)
    for pid, by_team in dates.items():
        stints = sorted(by_team.items(), key=lambda x: min(x[1]))
        for i, (team, days) in enumerate(stints):
            person = lnb["players"][pid]
            player = {
                "id": int(pid),
                "first_name": person["first_name"],
                "last_name": person["last_name"],
                "position": positions.get(pid),
                "birth_date": person["birth_date"],
            }
            if min(days) > first_game[team]:
                player["since"] = min(days)
            if i < len(stints) - 1:
                player["until"] = max(days)
            teams[team].append(player)
    return {"teams": [{"id": t, "players": players} for t, players in sorted(teams.items())]}


def replay(lnb, ref, season) -> list[Game]:
    """Every game of the league `ref` in the past `season`, with the powers projected before its journée: the players
    are rated with the games played before the journée's first one, and the absences are those known then."""
    view = as_of(lnb, season)
    comp_id = next(int(cid) for cid, c in view["competitions"].items() if c["abbrev"] == ref and c["year"] == season)
    matches = played_matches(comp_id, view)
    roster = past_roster(comp_id, view, matches)
    index = game_index(comp_id, view, matches)
    ctx = prepare(view, ref, season, report=lambda _: None)
    season_start = min(m.time for m in matches)[:10]
    out = []
    for journee in sorted({m.journee for m in matches}):
        games = [m for m in matches if m.journee == journee]
        start = min(m.time for m in games)
        done = [m for m in matches if m.time < start]
        cutoff = max((m.time for m in done), default="")
        teams = build_teams(
            roster,
            rate_players(ctx, roster, cutoff),
            start[:10],
            {t for m in done for t in (m.home, m.away)},
            absences(roster, index, cutoff),
            season_start,
            season,
        )
        power = {t["id"]: t["power"] for t in teams}
        out += [Game(season, m.time, m.home, m.away, power[m.home], power[m.away], m.margin) for m in games]
    return out


def backtestable(lnb, ref, before):
    """The past seasons of `ref` that can be replayed: the one before is needed, for the position means."""
    years = {c["year"] for c in lnb["competitions"].values() if c["abbrev"] == ref}
    return sorted(y for y in years if y < before and y - 1 in years)


def solve(a, b):
    """x of a·x = b (Gaussian elimination, a is positive definite)."""
    n = len(b)
    a = [[*row, v] for row, v in zip(a, b, strict=True)]
    for i in range(n):
        for j in range(i + 1, n):
            f = a[j][i] / a[i][i]
            for c in range(i, n + 1):
                a[j][c] -= f * a[i][c]
    x = [0.0] * n
    for i in reversed(range(n)):
        x[i] = (a[i][n] - sum(a[i][c] * x[c] for c in range(i + 1, n))) / a[i][i]
    return x


def corrections(surprises, prior_games):
    """Team -> correction in points, from the `surprises` [(home, away, real margin − expected margin)] of the games
    played: the values that explain them best, each pulled towards 0 as if the team had also played `prior_games`
    games without any surprise. A team's correction is about its mean surprise × n ÷ (n + prior_games), opponents
    accounted for."""
    teams = sorted({t for home, away, _ in surprises for t in (home, away)})
    if not prior_games or not teams:
        return dict.fromkeys(teams, 0.0)
    at = {t: i for i, t in enumerate(teams)}
    a = [[float(prior_games) * (i == j) for j in range(len(teams))] for i in range(len(teams))]
    b = [0.0] * len(teams)
    for home, away, surprise in surprises:
        h, w = at[home], at[away]
        a[h][h] += 1
        a[w][w] += 1
        a[h][w] -= 1
        a[w][h] -= 1
        b[h] += surprise
        b[w] -= surprise
    return dict(zip(teams, solve(a, b), strict=True))


def expected_margins(games, beta, home, prior_games):
    """The margin expected before each game of a season (by time), the corrections coming from the games played
    before it only."""
    out, surprises = [], []
    by_time = defaultdict(list)
    for g in games:
        by_time[g.time[:10]].append(g)
    for day in sorted(by_time):
        c = corrections(surprises, prior_games)
        for g in by_time[day]:
            out.append((g, beta * g.diff + home + c.get(g.home, 0.0) - c.get(g.away, 0.0)))
        surprises += [(g.home, g.away, capped(g.margin) - beta * g.diff - home) for g in by_time[day]]
    return out


def margin_fit(games):
    """(beta, home advantage) in points: least squares of the capped margin on the power difference."""
    n = len(games)
    mx = sum(g.diff for g in games) / n
    my = sum(capped(g.margin) for g in games) / n
    beta = sum((g.diff - mx) * (capped(g.margin) - my) for g in games) / sum((g.diff - mx) ** 2 for g in games)
    return beta, my - beta * mx


def scale_fit(expected):
    """s of P(home wins) = logistic(expected margin ÷ s), by maximum likelihood over [(Game, expected margin)]."""
    w = 0.1  # 1 / s
    for _ in range(50):
        grad = hess = 0.0
        for g, e in expected:
            p = 1 / (1 + math.exp(-w * e))
            grad += ((g.margin > 0) - p) * e
            hess += p * (1 - p) * e * e
        w += grad / hess
    return 1 / w


def brier(forecasts):
    """Mean squared error of [(P(home wins), home won)]."""
    return sum((p - won) ** 2 for p, won in forecasts) / len(forecasts)


def forecasts(expected, s):
    return [(1 / (1 + math.exp(-e / s)), g.margin > 0) for g, e in expected]


class Model(NamedTuple):
    beta: float  # points of margin per point of power
    home: float  # home advantage, points
    s: float  # points per logit
    prior_games: int


type Seasons = dict[int, list[Game]]  # replayed season -> its games


def fit(seasons: Seasons, prior_games) -> Model:
    """The game model of a league from its replayed `seasons`, the players' ratings being worth `prior_games` games."""
    beta, home = margin_fit([g for season in seasons.values() for g in season])
    expected = [x for season in seasons.values() for x in expected_margins(season, beta, home, prior_games)]
    return Model(beta, home, scale_fit(expected), prior_games)


def squared_error(model: Model, seasons: Seasons):
    return sum((p - won) ** 2 for games in seasons.values() for p, won in score(model, games))


def shared_prior_games(leagues: dict[str, Seasons]) -> int:
    """The weight of the players' ratings that forecasts the replayed seasons of all the `leagues` together best (Brier
    score), each game seen before it is played and each league keeping the rest of its model to itself. One value for
    all: a league's own seasons are too few to tell its optimum from its neighbours."""
    return min(PRIOR_GAMES, key=lambda n: sum(squared_error(fit(seasons, n), seasons) for seasons in leagues.values()))


def home_rate(games):
    return sum(g.margin > 0 for g in games) / len(games)


class Evaluation(NamedTuple):
    """How the fitted model forecasts the replayed seasons, next to always giving the home team its usual win rate."""

    brier: float
    brier_home: float
    held_out: bool  # each season forecast by a model fitted on the others (needs two seasons), not on itself


def evaluate(leagues: dict[str, Seasons], ref) -> Evaluation:
    """The forecasts of the league `ref`. Held out: a season is forecast by a model that has not seen that year, in
    any of the `leagues`."""
    seasons = leagues[ref]
    held_out = len(seasons) > 1
    model_forecasts, home_forecasts = [], []
    for year, games in seasons.items():
        known = leagues
        if held_out:
            others = {league: {y: g for y, g in played.items() if y != year} for league, played in leagues.items()}
            known = {league: played for league, played in others.items() if played}
        model_forecasts += score(fit(known[ref], shared_prior_games(known)), games)
        rate = home_rate([g for season in known[ref].values() for g in season])
        home_forecasts += [(rate, g.margin > 0) for g in games]
    return Evaluation(brier(model_forecasts), brier(home_forecasts), held_out)


def residual_sd(model: Model, seasons):
    """Points a game's capped margin is off the expected one, root mean square over the replayed seasons."""
    errors = [
        (capped(g.margin) - e) ** 2
        for games in seasons.values()
        for g, e in expected_margins(games, model.beta, model.home, model.prior_games)
    ]
    return math.sqrt(sum(errors) / len(errors))


def score(model: Model, games):
    """The forecasts [(P(home wins), home won)] of `model` on a season it may not have seen."""
    return forecasts(expected_margins(games, model.beta, model.home, model.prior_games), model.s)
