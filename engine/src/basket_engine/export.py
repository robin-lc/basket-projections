"""Publish the front's data: the JSON files it reads, and nothing else (the 47 MB of game logs, data/lnb/, stay here).

    web/public/data/leagues.json         the leagues, their display fields and their seasons (League.public)
    web/public/data/<key>/roster.json    players + ratings  (rating.py)
    web/public/data/<key>/teams.json     projections        (projection.py)
    web/public/data/<key>/elo.json       Elo ratings        (elo.py)
    web/public/data/<key>/<year>/        the same three files for a finished season (past.py)

The front validates these files against its schemas (web/src/data/schema.ts): change both together.
"""

from pathlib import Path

from .league import LEAGUES, League
from .paths import EXPORT, REPO
from .season import SEASON
from .store import read_json, write_json

OLDEST = 10  # seasons back a published one is looked for


def directory(lg: League, dest: Path) -> Path:
    """Where the files of a league's season are published: the current season at the root of the league."""
    return dest / lg.key if lg.season == SEASON else dest / lg.key / str(lg.season)


def published_seasons(lg: League, dest: Path) -> list[int]:
    """The seasons of the league the front can open, the current one first: the finished ones with projections."""
    past = [y for y in range(lg.season - 1, lg.season - OLDEST, -1) if (dest / lg.key / str(y) / "teams.json").exists()]
    return [lg.season, *past]


def leagues(dest: Path | None = None) -> None:
    dest = dest or EXPORT
    write_json(dest / "leagues.json", [lg.public(published_seasons(lg, dest)) for lg in LEAGUES.values()])


def league(lg: League, dest: Path | None = None) -> None:
    """Publishes a season of a league. `dest`: the published directory, web/public/data (EXPORT) by default."""
    dest = dest or EXPORT
    for source, name in ((lg.roster, "roster.json"), (lg.teams, "teams.json"), (lg.elo, "elo.json")):
        if source.exists():
            path = directory(lg, dest) / name
            write_json(path, read_json(source))
            print(f"{path.relative_to(REPO) if path.is_relative_to(REPO) else path} written")
    leagues(dest)


def main(dest: Path | None = None) -> None:
    for lg in LEAGUES.values():
        league(lg, dest)
