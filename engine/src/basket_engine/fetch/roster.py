"""Dump the teams + rosters of a league from the LNB API to its roster file (elite2_2026.json...).

Nothing is entered by hand: the official rosters, completed by the players licensed in a team but not on its roster yet,
each with the dates of his licence (arrival "since", departure "until") read from the LNB API."""

import re
import unicodedata
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta
from itertools import pairwise

from .. import lnb_stats, season
from ..league import League
from ..matches import game_teams
from ..paths import LNB_STATS
from ..store import write_json
from .lnb_api import get

WORKERS = 4


def norm(s):
    """A club name without accents, case, spaces or punctuation, to compare the roster's with the career lines'."""
    return re.sub(r"[^a-z]", "", unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode().lower())


def licence(pid, team_id):
    """(from_date, to_date) of the player's licence in the team, (None, None) without one."""
    d = get("person/getPersonDetail", {"person_external_id": pid, "team_external_id": team_id})
    return (d.get("from_date"), d.get("to_date")) if isinstance(d, dict) else (None, None)


def career_players(teams, lnb, career_tag):
    """Players whose LNB career says "2026-27 <team> (ELITE 2)" (`career_tag`, League.career_tag) but who are not on the official
    roster yet (licence pending...): candidates, kept only if they have a licence in that team (main)."""
    on_roster = {p["id"] for t in teams for p in t["players"]}
    by_name = {norm(t["name"]): t for t in teams}
    for pid, p in lnb["players"].items():
        if int(pid) in on_roster:
            continue
        for c in p.get("career") or []:
            if not (c["year"].endswith(season.SHORT_END) and re.search(career_tag, c["title"])):
                continue
            club = norm(c["title"].split(" puis ")[-1].split(" (")[0])
            team = next((t for k, t in by_name.items() if k.startswith(club) or club.startswith(k)), None)
            if team:
                last = max(p["seasons"], key=lambda s: s["competition"], default={})
                yield (
                    team,
                    {
                        "id": int(pid),
                        "first_name": p["first_name"],
                        "last_name": p["last_name"],
                        "number": None,
                        "position": last.get("position"),
                        "birth_date": p["birth_date"],
                        "height_cm": p["height_cm"],
                        "nationality": p["nationality"],
                        "off_roster": True,
                    },
                )


def game_dates(comp_id, lnb):
    """(LNB id str, team id) -> sorted dates of the games he played in the competition for that team."""
    out = defaultdict(list)
    for pid, team, g in game_teams(comp_id, lnb):
        if g.get("min"):
            out[pid, team].append(g["match_time_utc"][:10])
    return {k: sorted(v) for k, v in out.items()}


def dated(player, team, dates, games, season_start):
    """Adds the licence dates: "since" (arrival) and "until" (departure, absent for a full-season licence), corrected by
    the games actually played for that team (a player who played for it before his licence date had arrived).
    "joker": a licence shorter than the season signed after its start, most likely a medical joker (the LNB API does
    not say)."""
    start, end = dates
    played = games.get((str(player["id"]), team["id"]), [])
    if played and (not start or played[0] < start):
        start = played[0]
    if end and (end < (start or "") or end >= season.END):  # inconsistent (before the arrival) or full season
        end = None
    if end and played and played[-1] > end:
        end = played[-1]
    if start:
        player["since"] = start
    if end:
        player["until"] = end
        if start and start > season_start:
            player["joker"] = True
    return player


def left_for_another_team(teams):
    """A player licensed in two teams of the league whose first licence has no end (the LNB API does not always close
    it): it ends the day before the second one starts. -> the (player, team left) whose departure was set here."""
    stints = defaultdict(list)
    for t in teams:
        for p in t["players"]:
            stints[p["id"]].append((p, t))
    out = []
    for entries in stints.values():
        entries.sort(key=lambda e: e[0].get("since", ""))
        for (old, team), (new, _) in pairwise(entries):
            if not old.get("until") and new.get("since", "") > old.get("since", ""):
                old["until"] = (date.fromisoformat(new["since"]) - timedelta(days=1)).isoformat()
                out.append((old, team))
    return out


def main(league: League):
    teams = []
    for t in get(f"competition/getCompetitionTeams?competition_external_id={league.competition}"):
        roster = get(f"teams/getRoster?team_external_id={t['external_id']}&competition_external_id={league.competition}")
        teams.append(
            {
                "id": t["external_id"],
                "name": t["team_name"],
                "code": t["team_code"],
                "players": [
                    {
                        "id": p["person"]["external_id"],
                        "first_name": p["person"]["first_name"],
                        "last_name": p["person"]["family_name"],
                        "number": p["player_role"]["shirt_number"],
                        "position": p["player_role"]["playing_position"],
                        "birth_date": (p["person"]["dob"] or "")[:10] or None,
                        "height_cm": p["person"]["height"],
                        "nationality": p["person"]["nationality"],
                    }
                    for p in roster
                ],
            }
        )

    lnb = lnb_stats.read(LNB_STATS) if lnb_stats.exists(LNB_STATS) else {"players": {}}
    candidates = list(career_players(teams, lnb, league.career_tag))
    pairs = [(t, p) for t in teams for p in t["players"]] + candidates
    with ThreadPoolExecutor(WORKERS) as pool:  # one call per player: ~4 per second
        dates = list(pool.map(lambda tp: licence(tp[1]["id"], tp[0]["id"]), pairs))
    games = game_dates(league.competition, lnb)
    for (team, player), d in zip(candidates, dates[len(pairs) - len(candidates) :], strict=True):
        if d[0]:  # licensed in that team: not on the official roster yet
            team["players"].append(player)
            print(f"+ {player['first_name']} {player['last_name']} -> {team['name']} (licence LNB, hors effectif officiel)")
    season_start = min((g[0] for g in games.values() if g), default="")
    for (team, player), d in zip(pairs, dates, strict=True):
        dated(player, team, d, games, season_start)
    for player, team in left_for_another_team(teams):
        print(f"- {player['first_name']} {player['last_name']} a quitté {team['name']} le {player['until']} (licence dans un autre club)")
    left = [f"{p['first_name']} {p['last_name']} ({t['name']}, {p['until']})" for t in teams for p in t["players"] if p.get("until")]
    print(f"licences terminées ou courtes : {len(left)}")
    write_json(league.roster, {"season": season.LABEL, "competition": league.competition_name, "teams": teams}, indent=2)
    print(f"{len(teams)} teams, {sum(len(t['players']) for t in teams)} players")
