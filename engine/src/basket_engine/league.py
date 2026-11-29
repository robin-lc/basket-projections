"""The leagues the engine handles. The CLI picks one (`--league e1|e2`) and hands it to the command it runs.

Élite 2 keeps its historical file names (data/elite2_2026.json...).
"""

import dataclasses
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from .paths import DATA
from .season import SEASON

ZONES = ("promotion", "playoffs", "playin", "relegation")


@dataclass(frozen=True)
class Zones:
    """Ranks of the standings that matter. The first three are cumulative (top 1, top 6, top 10), the last one counts
    from the bottom."""

    promotion: int
    playoffs: int
    playin: int
    relegation: int

    def mask(self, rank: int, n: int) -> int:
        """Bit i set = `rank` (0 = 1st of `n` teams) is in ZONES[i]."""
        return (rank < self.promotion) | (rank < self.playoffs) << 1 | (rank < self.playin) << 2 | (rank >= n - self.relegation) << 3


@dataclass(frozen=True)
class League:
    key: str
    name: str
    de: str
    le: str
    competition_name: str
    competition: int  # LNB id of the league's competition this season, from competition/getMainCompetition
    abbrev: str  # LNB API code of the league (PROB = Élite 2, ex-Pro B)
    career_tag: str  # regex of the league in the LNB career line of a player signed this season
    zones: Zones
    labels: dict[str, str]
    roster: Path
    calendar: Path
    teams: Path
    elo: Path
    sans_stats: Path
    simulations: Path  # simulations of the last projection, reused while their inputs do not change: never committed
    season: int = SEASON  # year the season starts in

    def public(self, seasons: list[int]) -> dict[str, Any]:
        """The fields the front reads (exported to leagues.json). `seasons`: the ones published, the latest first."""
        return {"key": self.key, "name": self.name, "de": self.de, "le": self.le, "labels": self.labels, "seasons": seasons}

    def at(self, season: int, competition: int) -> "League":
        """This league in another season: the LNB competition it was then, and working files of its own, named after
        that season as this one's are after its own."""

        def renamed(path: Path) -> Path:
            name = path.name.replace(str(self.season), str(season))
            if name == path.name:
                raise ValueError(f"{path.name} does not name its season: the season {season} would overwrite it")
            return path.with_name(name)

        return dataclasses.replace(
            self,
            season=season,
            competition=competition,
            roster=renamed(self.roster),
            calendar=renamed(self.calendar),
            teams=renamed(self.teams),
            elo=renamed(self.elo),
            simulations=renamed(self.simulations),
        )


# in this order on the site: the first one is its home page
LEAGUES = {
    "e1": League(
        key="e1",
        name="Betclic Élite",
        de="de Betclic Élite",
        le="la Betclic Élite",
        competition_name="Betclic ÉLITE",
        competition=317,  # Betclic ÉLITE 2026/2027
        abbrev="PROA",
        roster=DATA / f"elite1_{SEASON}.json",
        calendar=DATA / f"elite1_calendar_{SEASON}.json",
        teams=DATA / f"elite1_teams_{SEASON}.json",
        elo=DATA / f"elite1_elo_{SEASON}.json",
        sans_stats=DATA / "elite1_joueurs_sans_stats.txt",
        simulations=DATA / f"elite1_simulations_{SEASON}.json",
        # "(Betclic ELITE)", "(BETCLIC Elite)", "(-Betclic ELITE)" but not "(Espoirs ELITE)"
        career_tag=r"(?i)\(-?betclic elite\)",
        # 2025/26 format (LNB press release, 26/09/2025), carried over to 2026/27: 1-6 play-offs, 7-10 play-in,
        # 15th plays the Élite 2 promotion play-offs to keep its place, 16th relegated
        zones=Zones(promotion=1, playoffs=6, playin=10, relegation=2),
        labels={
            "promotion": "1er",
            "promotion_long": "1re place",
            "relegation": "Barrage/relég.",
            "relegation_zone": "barrage ou relégation",
            "promotion_note": "1er de la saison régulière",
            "relegation_note": "le 15e joue les play-offs d'accession contre des clubs d'Élite 2, le 16e descend",
        },
    ),
    "e2": League(
        key="e2",
        name="Élite 2",
        de="d'Élite 2",
        le="l'Élite 2",
        competition_name="ÉLITE 2",
        competition=318,  # ÉLITE 2 2026/2027
        abbrev="PROB",
        roster=DATA / f"elite2_{SEASON}.json",
        calendar=DATA / f"calendar_{SEASON}.json",
        teams=DATA / f"teams_{SEASON}.json",
        elo=DATA / f"elo_{SEASON}.json",
        sans_stats=DATA / "joueurs_sans_stats.txt",
        simulations=DATA / f"simulations_{SEASON}.json",
        # LNB career line of a player signed this season, e.g. "2026-27 | Caen (ELITE 2)"
        career_tag=r"\(ELITE 2\)",
        # 1st promoted, 2-6 play-offs, 7-10 play-in, last 2 relegated
        zones=Zones(promotion=1, playoffs=6, playin=10, relegation=2),
        labels={
            "promotion": "1er",
            "promotion_long": "1re place",
            "relegation": "Relégation",
            "relegation_zone": "relégation",
            "promotion_note": "montée directe en Betclic Élite",
            "relegation_note": "relégués en NM1",
        },
    ),
}
