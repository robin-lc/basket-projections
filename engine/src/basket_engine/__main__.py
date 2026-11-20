"""Command line of the engine: `python -m basket_engine <command> [--league e1|e2]` (or `uv run basket-engine ...`)."""
import argparse
import importlib

from .league import LEAGUES, select

# command -> (module, help). Modules are imported after the league is selected: they read it at import.
COMMANDS = {
    "fetch-stats": ("fetch_lnb_stats", "stats LNB match par match de toutes les ligues (commun aux deux ligues)"),
    "fetch-roster": ("fetch_roster", "effectifs de la ligue"),
    "fetch-calendar": ("fetch_calendar", "calendrier de la ligue"),
    "parse-proballers": ("parse_proballers", "pages Proballers enregistrées dans data/proballers/ (Élite 2)"),
    "rate": ("rating", "notes des joueurs, puis export"),
    "project": ("projection", "projections des équipes, puis export"),
    "unrated": ("unrated", "liste des joueurs sans note (data/*joueurs_sans_stats.txt)"),
    "export": ("export", "republie les JSON du front pour toutes les ligues"),
}
COMPUTE = ("rate", "project", "unrated")  # `compute`: the whole computation of a league, without fetching
SELFTESTS = ("rating", "projection", "parse_proballers")


def main() -> None:
    parser = argparse.ArgumentParser(prog="basket-engine", description=__doc__)
    parser.add_argument("command", choices=[*COMMANDS, "compute", "selftest"],
                        help="; ".join(f"{c}: {h}" for c, (_, h) in COMMANDS.items())
                        + f"; compute: {' + '.join(COMPUTE)}; selftest: tests intégrés")
    parser.add_argument("--league", choices=LEAGUES, default="e2", help="e2 = Élite 2 (défaut), e1 = Betclic Élite")
    args = parser.parse_args()
    select(args.league)

    if args.command == "selftest":
        for module in SELFTESTS:
            importlib.import_module(f".{module}", __package__).selftest()
        return
    for command in COMPUTE if args.command == "compute" else (args.command,):
        importlib.import_module(f".{COMMANDS[command][0]}", __package__).main()


if __name__ == "__main__":
    main()
