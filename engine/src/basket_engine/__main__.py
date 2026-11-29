"""Command line of the engine: `python -m basket_engine <command> [--league e1|e2]` (or `uv run basket-engine ...`)."""

import argparse
from collections.abc import Sequence

from . import elo, export, projection, rating, unrated
from .fetch import calendar, roster, stats
from .league import LEAGUES

# command -> (what it runs with the league, help)
COMMANDS = {
    "fetch-stats": (stats.main, "stats LNB match par match : toutes les ligues, ou la seule ligue donnée par --league"),
    "fetch-roster": (roster.main, "effectifs de la ligue"),
    "fetch-calendar": (calendar.main, "calendrier de la ligue"),
    "rate": (rating.main, "notes des joueurs, puis export"),
    "project": (projection.main, "projections des équipes, puis export"),
    "elo": (elo.main, "classement Elo des équipes (résultats seuls), puis export"),
    "unrated": (unrated.main, "liste des joueurs sans note (data/*joueurs_sans_stats.txt)"),
    "export": (lambda _: export.main(), "republie les JSON du front pour toutes les ligues"),
}
COMPUTE = ("rate", "project", "elo", "unrated")  # `compute`: the whole computation of a league, without fetching
DEFAULT_LEAGUE = "e2"
EVERY_LEAGUE_BY_DEFAULT = ("fetch-stats", "export")  # commands that take no league to mean all of them


def main(argv: Sequence[str] | None = None) -> None:
    parser = argparse.ArgumentParser(prog="basket-engine", description=__doc__)
    parser.add_argument(
        "command",
        choices=[*COMMANDS, "compute"],
        help="; ".join(f"{c}: {h}" for c, (_, h) in COMMANDS.items()) + f"; compute: {' + '.join(COMPUTE)}",
    )
    parser.add_argument("--league", choices=LEAGUES, help="e2 = Élite 2 (défaut), e1 = Betclic Élite")
    args = parser.parse_args(argv)
    for command in COMPUTE if args.command == "compute" else (args.command,):
        key = args.league or (None if command in EVERY_LEAGUE_BY_DEFAULT else DEFAULT_LEAGUE)
        COMMANDS[command][0](LEAGUES[key] if key else None)


if __name__ == "__main__":
    main()
