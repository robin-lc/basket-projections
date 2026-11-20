"""The leagues the engine handles. The CLI selects one (`--league e1|e2`) before importing the command modules,
which read it once at import: `L = selected()`.

Élite 2 keeps its historical file names (data/elite2_2026.json...).
"""

from typing import Any

from .paths import DATA

League = dict[str, Any]

# in this order on the site: the first one is its home page
LEAGUES = {
    "e1": {
        "key": "e1",
        "name": "Betclic Élite",
        "de": "de Betclic Élite",
        "le": "la Betclic Élite",
        "competition_name": "Betclic ÉLITE",
        "competition": 317,  # Betclic ÉLITE 2026/2027
        "abbrev": "PROA",
        "roster": DATA / "elite1_2026.json",
        "calendar": DATA / "elite1_calendar_2026.json",
        "teams": DATA / "elite1_teams_2026.json",
        "absents": DATA / "elite1_absents.txt",
        "sans_stats": DATA / "elite1_joueurs_sans_stats.txt",
        # "(Betclic ELITE)", "(BETCLIC Elite)", "(-Betclic ELITE)" but not "(Espoirs ELITE)"
        "career_tag": r"(?i)\(-?betclic elite\)",
        "career_skip": set(),
        # no absents entered by hand: a player without a minute in his team's last 3 games is out (injury, left out...)
        "inactive_after": 3,
        "proballers": False,  # LNB data only
        # 2025/26 format (LNB press release, 26/09/2025), carried over to 2026/27: 1-6 play-offs, 7-10 play-in,
        # 15th plays the Élite 2 promotion play-offs to keep its place, 16th relegated
        "zones": {"promotion": 1, "playoffs": 6, "playin": 10, "relegation": 2},
        "labels": {
            "promotion": "1er",
            "promotion_long": "1re place",
            "relegation": "Barrage/relég.",
            "relegation_zone": "barrage ou relégation",
            "promotion_note": "1er de la saison régulière",
            "relegation_note": "le 15e joue les play-offs d'accession contre des clubs d'Élite 2, le 16e descend",
        },
    },
    "e2": {
        "key": "e2",
        "name": "Élite 2",
        "de": "d'Élite 2",
        "le": "l'Élite 2",
        "competition_name": "ÉLITE 2",
        "competition": 318,  # ÉLITE 2 2026/2027, from competition/getMainCompetition
        "abbrev": "PROB",  # LNB API code of the league (PROB = Élite 2, ex-Pro B)
        "roster": DATA / "elite2_2026.json",
        "calendar": DATA / "calendar_2026.json",
        "teams": DATA / "teams_2026.json",
        "absents": DATA / "absents.txt",
        "sans_stats": DATA / "joueurs_sans_stats.txt",
        # LNB career line of a player signed this season, e.g. "2026-27 | Caen (ELITE 2)"
        "career_tag": r"\(ELITE 2\)",
        # careers saying Élite 2 2026-27 although the web finds no such signing: Quinn, Boyer, I. Diallo
        "career_skip": {10073, 8383, 9697},
        "inactive_after": None,  # out of the rotation after N team games without playing (None: absents.txt only)
        "proballers": True,  # stats of the other leagues from the Proballers pages saved by hand (data/proballers/)
        # 1st promoted, 2-6 play-offs, 7-10 play-in, last 2 relegated. Probabilities are cumulative: top 6, top 10
        "zones": {"promotion": 1, "playoffs": 6, "playin": 10, "relegation": 2},
        "labels": {
            "promotion": "1er",
            "promotion_long": "1re place",
            "relegation": "Relégation",
            "relegation_zone": "relégation",
            "promotion_note": "montée directe en Betclic Élite",
            "relegation_note": "relégués en NM1",
        },
    },
}

# league fields the front reads (exported to leagues.json)
PUBLIC = ("key", "name", "de", "le", "proballers", "inactive_after", "labels")

_selected: League | None = None


def select(key: str) -> League:
    global _selected
    _selected = LEAGUES[key]
    return _selected


def selected() -> League:
    if _selected is None:
        raise RuntimeError("no league selected: run the engine through its CLI (python -m basket_engine ... --league e1|e2)")
    return _selected
