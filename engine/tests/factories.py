"""Builders of the engine's inputs for the unit tests: hand-made, a few lines each, so a test shows the case it checks.
(The "mini" league of conftest.py is the opposite: a whole made-up season, for the end-to-end tests.)"""

from collections import defaultdict


class LnbBuilder:
    """The game logs (what lnb_stats.read returns) in memory.

    >>> b = LnbBuilder().competition(30, "PROB", 2026)
    >>> b.match(30, "2026-09-25T18:00:00", home=1, away=2, score=(80, 70), lineups={1: [11, 12, 13], 2: [21, 22, 23]})
    >>> lnb = b.build()
    """

    def __init__(self):
        self.competitions = {}
        self.players = defaultdict(lambda: {"first_name": "Prénom", "last_name": "Nom", "birth_date": "1998-01-01", "seasons": []})

    def competition(self, comp, abbrev, year):
        self.competitions[str(comp)] = {"abbrev": abbrev, "name": abbrev, "year": year}
        return self

    def season(self, pid, comp, team, position="1 - Meneur"):
        """The player's season entry in the competition, created under `team` the first time: where the LNB files it."""
        seasons = self.players[str(pid)]["seasons"]
        for s in seasons:
            if s["competition"] == comp:
                return s
        seasons.append({"competition": comp, "team": team, "team_name": f"Team {team}", "position": position, "games": []})
        return seasons[-1]

    def log(self, pid, comp, team, time, opponent, home, score, minutes=20, filed=None, **stats):
        """One game log of a player. `filed`: the team his season is filed under, when it is not the one he plays for."""
        hp, ap = score
        self.season(pid, comp, filed or team)["games"].append(
            {
                "match_time_utc": time,
                "away_team": {"external_id": opponent},  # the LNB's name for "the opponent"
                "is_home_game": home,
                "score": f"{hp} - {ap}",
                "is_win": "yes" if (hp > ap) == home else "no",
                "min": minutes,
                **stats,
            }
        )
        return self

    def match(self, comp, time, home, away, score, lineups, minutes=20, **stats):
        """A whole match: one log per player of `lineups` ({team: [player ids]})."""
        for team, opponent in ((home, away), (away, home)):
            for pid in lineups[team]:
                self.log(pid, comp, team, time, opponent, team == home, score, minutes, **stats)
        return self

    def totals(self, pid, comp, team, minutes, games=10, position="1 - Meneur", **stats):
        """A season known by its totals only (`stats` in LNB fields: pts, two_r, pd...), spread over `games` games
        against a made-up opponent."""
        for i in range(games):
            self.log(
                pid,
                comp,
                team,
                f"2000-01-{i + 1:02}T20:00:00",
                999,
                True,
                (80, 70),
                minutes / games,
                **{k: v / games for k, v in stats.items()},
            )
        self.season(pid, comp, team)["position"] = position
        return self

    def build(self):
        return {"competitions": self.competitions, "players": dict(self.players)}


def player(pid, position: str | None = "1 - Meneur", birth_date="1998-01-01", **licence):
    """A roster player. `licence`: since, until, joker."""
    return {"id": pid, "first_name": "Prénom", "last_name": f"Nom{pid}", "position": position, "birth_date": birth_date, **licence}


def roster(teams):
    """A roster file from {team id: [players]}."""
    return {
        "season": "2026/2027",
        "competition": "TEST",
        "teams": [{"id": t, "name": f"Team {t}", "code": f"T{t}", "players": players} for t, players in teams.items()],
    }


def info(fill, rated=True, cur=0, esp=None, lnb=None):
    """What rating.rate_players says of a player: `fill` = his projected GS40, `cur` = his minutes of the season,
    `esp` / `lnb` = {season: minutes} in the Espoirs / pro leagues."""
    rating = {"global": 50, "tir": 50, "creation": 50, "rebond": 50, "defense": 50} if rated else None
    return {
        "rating": rating,
        "gs40": fill if rated else None,
        "fill": fill,
        "data": {"lnb": lnb or {}, "esp": esp or {}, "eff": 0, "cur": cur},
    }
