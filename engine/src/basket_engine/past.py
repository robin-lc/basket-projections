"""A finished season of a league, replayed: the same files as the current one (ratings, projections, Elo ratings),
published next to it (export.directory).

Nothing played after the season exists (backtest.as_of): the ratings are those of its last day, the projections those
of each of its journées. Two things come from hindsight all the same. Its roster is rebuilt from the game logs
(backtest.past_roster): the players who appeared on a team's sheets, not the licences of the time. And its game model
and Elo parameters are fitted on the other finished seasons, later ones included (projection.calibrate, elo.fit).

Its calendar is fetched like the current one: `fetch-calendar --season`.
"""

from . import backtest, elo, export, lnb_stats, projection, rating
from .league import League
from .matches import played_matches
from .paths import LNB_STATS, REPO
from .season import SEASON
from .simulation import simulate
from .simulation_cache import SimulationCache
from .store import read_json, write_json


def league_at(league: League, lnb, season) -> League:
    """`league` in the finished `season`. Only the seasons the game model is fitted on can be replayed: the players
    of an earlier one cannot be rated (no season before it for the position means)."""
    if season not in backtest.backtestable(lnb, league.abbrev, SEASON):
        raise ValueError(f"{league.abbrev} {season}: not a finished season that can be replayed")
    return league.at(
        season, next(int(cid) for cid, c in lnb["competitions"].items() if (c["abbrev"], c["year"]) == (league.abbrev, season))
    )


def roster(lnb, league: League):
    """The roster file of the season, not rated: backtest.past_roster with what the fetched rosters also hold."""
    view = backtest.as_of(lnb, league.season)
    labels = elo.team_labels(league.competition, view)
    teams = []
    for team in backtest.past_roster(league.competition, view, played_matches(league.competition, view))["teams"]:
        code, name = labels.get(team["id"], (None, None))
        name = name or f"Équipe {team['id']}"
        players = []
        for p in team["players"]:
            person = view["players"][str(p["id"])]
            identity = {"number": None, "height_cm": person.get("height_cm"), "nationality": person.get("nationality") or ""}
            players.append(p | identity | {"position": p["position"] or ""})
        teams.append({"id": team["id"], "name": name, "code": code or name[:3].upper(), "players": players})
    return {
        "season": f"{league.season}/{league.season + 1}",
        "competition": view["competitions"][str(league.competition)]["name"],
        "teams": teams,
    }


def rated_roster(lnb, league: League):
    """The roster of the season with the ratings of its last day."""
    return rating.rate(backtest.as_of(lnb, league.season), roster(lnb, league), league.abbrev, league.season)


def teams_file(lnb, schedule, league: League, simulate=simulate):
    """The projections of the season, journée by journée, as of its last game."""
    view = backtest.as_of(lnb, league.season)
    last_day = max(m.time for m in played_matches(league.competition, view))[:10]
    model = projection.calibrate(lnb, league.abbrev, league.season)
    return projection.project(view, roster(lnb, league), schedule, league, last_day, simulate=simulate, cal=model)


def elo_file(lnb, schedule, league: League):
    return elo.ratings_file(lnb, roster(lnb, league), schedule, league)


def publish(league: League, name, content):
    """A finished season has no working file: nothing reads it back, and its projections weigh several MB."""
    path = export.directory(league, export.EXPORT) / name
    write_json(path, content)
    export.leagues()
    print(f"{path.relative_to(REPO) if path.is_relative_to(REPO) else path} written")


def ratings(league: League):
    out = rated_roster(lnb_stats.read(LNB_STATS), league)
    players = [p for t in out["teams"] for p in t["players"]]
    print(f"{league.season}: {sum(1 for p in players if p['rating'])}/{len(players)} players rated")
    publish(league, "roster.json", out)


def projections(league: League):
    cache = SimulationCache(league.simulations)
    out = teams_file(lnb_stats.read(LNB_STATS), read_json(league.calendar)["matches"], league, cache.simulate)
    cache.save()
    publish(league, "teams.json", out)


def elo_ratings(league: League):
    publish(league, "elo.json", elo_file(lnb_stats.read(LNB_STATS), read_json(league.calendar)["matches"], league))
