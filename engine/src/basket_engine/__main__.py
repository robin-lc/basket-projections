"""Command line of the engine: `python -m basket_engine <command> [--league e1|e2]` (or `uv run basket-engine ...`)."""

import argparse
from collections.abc import Sequence

from . import export, fetch_calendar, fetch_lnb_stats, fetch_roster, projection, rating, unrated
from .league import LEAGUES

# command -> (what it runs with the league, help)
COMMANDS = {
    "fetch-stats": (lambda _: fetch_lnb_stats.main(), "stats LNB match par match de toutes les ligues (commun aux deux ligues)"),
    "fetch-roster": (fetch_roster.main, "effectifs de la ligue"),
    "fetch-calendar": (fetch_calendar.main, "calendrier de la ligue"),
    "rate": (rating.main, "notes des joueurs, puis export"),
    "project": (projection.main, "projections des équipes, puis export"),
    "unrated": (unrated.main, "liste des joueurs sans note (data/*joueurs_sans_stats.txt)"),
    "export": (lambda _: export.main(), "republie les JSON du front pour toutes les ligues"),
}
COMPUTE = ("rate", "project", "unrated")  # `compute`: the whole computation of a league, without fetching


def main(argv: Sequence[str] | None = None) -> None:
    parser = argparse.ArgumentParser(prog="basket-engine", description=__doc__)
    parser.add_argument(
        "command",
        choices=[*COMMANDS, "compute"],
        help="; ".join(f"{c}: {h}" for c, (_, h) in COMMANDS.items()) + f"; compute: {' + '.join(COMPUTE)}",
    )
    parser.add_argument("--league", choices=LEAGUES, default="e2", help="e2 = Élite 2 (défaut), e1 = Betclic Élite")
    args = parser.parse_args(argv)
    for command in COMPUTE if args.command == "compute" else (args.command,):
        COMMANDS[command][0](LEAGUES[args.league])


if __name__ == "__main__":
    main()
