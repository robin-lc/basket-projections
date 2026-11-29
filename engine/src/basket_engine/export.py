"""Publish the front's data: the JSON files it reads, and nothing else (the 46 MB lnb_stats.json stays here).

    web/public/data/leagues.json         the leagues and their display fields (League.public)
    web/public/data/<key>/roster.json    players + ratings  (rating.py)
    web/public/data/<key>/teams.json     projections        (projection.py)
    web/public/data/<key>/elo.json       Elo ratings        (elo.py)

The front validates these files against its schemas (web/src/data/schema.ts): change both together.
"""

from pathlib import Path

from .league import LEAGUES, League
from .paths import EXPORT, REPO
from .store import read_json, write_json


def leagues(dest: Path | None = None) -> None:
    write_json((dest or EXPORT) / "leagues.json", [lg.public() for lg in LEAGUES.values()])


def league(lg: League, dest: Path | None = None) -> None:
    """`dest`: the published directory, web/public/data (EXPORT) by default."""
    dest = dest or EXPORT
    leagues(dest)
    for source, name in ((lg.roster, "roster.json"), (lg.teams, "teams.json"), (lg.elo, "elo.json")):
        if source.exists():
            path = dest / lg.key / name
            write_json(path, read_json(source))
            print(f"{path.relative_to(REPO) if path.is_relative_to(REPO) else path} written")


def main(dest: Path | None = None) -> None:
    for lg in LEAGUES.values():
        league(lg, dest)
