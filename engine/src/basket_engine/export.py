"""Publish the front's data: the JSON files it reads, and nothing else (the 46 MB lnb_stats.json stays here).

    web/public/data/leagues.json         the leagues and their display fields (league.PUBLIC)
    web/public/data/<key>/roster.json    players + ratings  (rating.py)
    web/public/data/<key>/teams.json     projections        (projection.py)

The front validates these files against its schemas (web/src/data/schema.ts): change both together.
"""

from .league import LEAGUES, PUBLIC, League
from .paths import EXPORT
from .store import read_json, write_json

FILES = {"roster": "roster.json", "teams": "teams.json"}  # league config key -> published file


def leagues() -> None:
    write_json(EXPORT / "leagues.json", [{k: lg[k] for k in PUBLIC} for lg in LEAGUES.values()])


def league(lg: League) -> None:
    leagues()
    for key, name in FILES.items():
        if lg[key].exists():
            write_json(EXPORT / lg["key"] / name, read_json(lg[key]))
            print(f"{(EXPORT / lg['key'] / name).relative_to(EXPORT.parents[2])} written")


def main() -> None:
    for lg in LEAGUES.values():
        league(lg)
