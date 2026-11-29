"""Command line of the engine: `python -m basket_engine <command> [--league e1|e2] [--season 2025]` (or `uv run
basket-engine ...`). `--season`: a finished season to replay (past.py), instead of the current one."""

import argparse
from collections.abc import Sequence

from . import elo, export, past, projection, rating, unrated
from .fetch import calendar, roster, stats
from .league import LEAGUES
from .paths import LNB_STATS
from .season import SEASON
from .store import read_json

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
# the commands of a finished season (--season): its roster comes from the game logs, so `rate` needs no fetch-roster
PAST_COMMANDS = {
    "fetch-calendar": calendar.main,
    "rate": past.ratings,
    "project": past.projections,
    "elo": past.elo_ratings,
}
PAST_COMPUTE = ("rate", "project", "elo")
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
    parser.add_argument("--season", type=int, help=f"saison terminée à rejouer, ex. {SEASON - 1} pour {SEASON - 1}/{SEASON}")
    args = parser.parse_args(argv)
    if args.season not in (None, SEASON):
        commands = PAST_COMPUTE if args.command == "compute" else (args.command,)
        if unknown := [c for c in commands if c not in PAST_COMMANDS]:
            parser.error(f"{unknown[0]} ne s'applique pas à une saison terminée (--season) : {', '.join(PAST_COMMANDS)}, compute")
        league = past.league_at(LEAGUES[args.league or DEFAULT_LEAGUE], read_json(LNB_STATS), args.season)
        for command in commands:
            PAST_COMMANDS[command](league)
        return
    for command in COMPUTE if args.command == "compute" else (args.command,):
        key = args.league or (None if command in EVERY_LEAGUE_BY_DEFAULT else DEFAULT_LEAGUE)
        COMMANDS[command][0](LEAGUES[key] if key else None)


if __name__ == "__main__":
    main()
