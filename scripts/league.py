"""The leagues the scripts handle. Every script takes `--league e1|e2` (default e2 = Élite 2) and reads `L` from here.

Élite 2 keeps its historical file names (data/elite2_2026.json..., site/ at the root, the published URLs).
"""
import sys

LEAGUES = {
    "e2": {
        "key": "e2", "name": "Élite 2", "de": "d'Élite 2", "le": "l'Élite 2", "competition_name": "ÉLITE 2",
        "competition": 318,  # ÉLITE 2 2026/2027, from competition/getMainCompetition
        "abbrev": "PROB",    # LNB API code of the league (PROB = Élite 2, ex-Pro B)
        "roster": "data/elite2_2026.json", "calendar": "data/calendar_2026.json", "teams": "data/teams_2026.json",
        "absents": "data/absents.txt", "sans_stats": "data/joueurs_sans_stats.txt", "site": "site",
        # LNB career line of a player signed this season, e.g. "2026-27 | Caen (ELITE 2)"
        "career_tag": r"\(ELITE 2\)",
        # careers saying Élite 2 2026-27 although the web finds no such signing: Quinn, Boyer, I. Diallo
        "career_skip": {10073, 8383, 9697},
        "rotation_first": "rating",  # who takes the rotation minutes first (projection.build_teams)
        "inactive_after": None,  # out of the rotation after N team games without playing (None: absents.txt only)
        "proballers": True,  # stats of the other leagues from the Proballers pages saved by hand (data/proballers/)
        # 1st promoted, 2-6 play-offs, 7-10 play-in, last 2 relegated. Probabilities are cumulative: top 6, top 10
        "zones": {"promotion": 1, "playoffs": 6, "playin": 10, "relegation": 2},
        "labels": {"promotion": "1er", "promotion_long": "1re place", "relegation": "Relégation", "relegation_zone": "relégation",
                   "promotion_note": "montée directe en Betclic Élite", "relegation_note": "relégués en NM1"},
    },
    "e1": {
        "key": "e1", "name": "Betclic Élite", "de": "de Betclic Élite", "le": "la Betclic Élite", "competition_name": "Betclic ÉLITE",
        "competition": 317,  # Betclic ÉLITE 2026/2027
        "abbrev": "PROA",
        "roster": "data/elite1_2026.json", "calendar": "data/elite1_calendar_2026.json",
        "teams": "data/elite1_teams_2026.json", "absents": "data/elite1_absents.txt",
        "sans_stats": "data/elite1_joueurs_sans_stats.txt", "site": "site/elite1",
        # "(Betclic ELITE)", "(BETCLIC Elite)", "(-Betclic ELITE)" but not "(Espoirs ELITE)"
        "career_tag": r"(?i)\(-?betclic elite\)",
        "career_skip": set(),
        "rotation_first": "gs40",
        # no absents entered by hand: a player without a minute in his team's last 3 games is out (injury, left out...)
        "inactive_after": 3,
        "proballers": False,  # LNB data only
        # 2025/26 format (LNB press release, 26/09/2025), carried over to 2026/27: 1-6 play-offs, 7-10 play-in,
        # 15th plays the Élite 2 promotion play-offs to keep its place, 16th relegated
        "zones": {"promotion": 1, "playoffs": 6, "playin": 10, "relegation": 2},
        "labels": {"promotion": "1er", "promotion_long": "1re place", "relegation": "Barrage/relég.", "relegation_zone": "barrage ou relégation",
                   "promotion_note": "1er de la saison régulière",
                   "relegation_note": "le 15e joue les play-offs d'accession contre des clubs d'Élite 2, le 16e descend"},
    },
}


def current():
    args = sys.argv
    key = args[args.index("--league") + 1] if "--league" in args else "e2"
    if key not in LEAGUES:
        sys.exit(f"--league : {key} inconnue ({', '.join(LEAGUES)})")
    return LEAGUES[key]


L = current()
