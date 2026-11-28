"""The games of a competition, rebuilt from the players' game logs of lnb_stats.json (the LNB API has no results feed
we use): who played whom, the result, and which team each player played for.

The LNB files a traded player's games under his first team. A real match has the logs of two whole teams; the pairs
his later games create with his first team have one: keeping the matches with >= 3 logs drops them.
"""

from collections import Counter
from typing import NamedTuple

from .ids import TeamId

MIN_LOGS = 3  # logs for a (time, home, away) to be a real match


class Match(NamedTuple):
    journee: int
    home: TeamId
    away: TeamId
    margin: int  # home points - away points
    time: str  # match_time_utc of the game logs


def played_matches(comp_id, lnb):
    """The matches played in a competition, by time.
    Journée of a match = max over both teams of "n-th game of the season" (robust to postponed games)."""
    votes = Counter()
    for p in lnb["players"].values():
        for s in p["seasons"]:
            if s["competition"] != comp_id:
                continue
            for g in s["games"]:
                opp = g["away_team"]["external_id"]
                home, away = (s["team"], opp) if g["is_home_game"] else (opp, s["team"])
                hp, ap = map(int, g["score"].split(" - "))
                votes[(g["match_time_utc"], home, away, hp - ap)] += 1
    count, out = Counter(), []
    for time, home, away, margin in sorted(m for m, n in votes.items() if n >= MIN_LOGS):
        count[home] += 1
        count[away] += 1
        out.append(Match(max(count[home], count[away]), home, away, margin, time))
    return out


def game_teams(comp_id, lnb, matches=None):
    """[(player id str, team id, game log)] of a competition, each game with the team the player played it for: the
    match at that time against his opponent says which. A log without minutes on a day the player has another one (two
    sheets) is left out."""
    at = {}
    for m in matches if matches is not None else played_matches(comp_id, lnb):
        at[m.time, m.home] = m.away
        at[m.time, m.away] = m.home
    out = []
    for pid, p in lnb["players"].items():
        logs = [g for s in p["seasons"] if s["competition"] == comp_id for g in s["games"]]
        timed = Counter(g["match_time_utc"][:10] for g in logs if g.get("min"))
        for g in logs:
            team = at.get((g["match_time_utc"], g["away_team"]["external_id"]))
            if team is not None and (g.get("min") or not timed[g["match_time_utc"][:10]]):
                out.append((pid, team, g))
    return out
