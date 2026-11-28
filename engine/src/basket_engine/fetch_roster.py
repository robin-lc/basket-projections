"""Dump the teams + rosters of a league (--league e1|e2) from the LNB API to its roster file (elite2_2026.json...).

Nothing is entered by hand: the official rosters, completed by the players licensed in a team but not on its roster yet,
each with the dates of his licence (arrival "since", departure "until") read from the LNB API."""

import re
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor

from .league import selected
from .lnb_api import get, norm
from .paths import DATA
from .rating import game_teams
from .store import read_json, write_json

L = selected()

SEASON_END = "2027-06-30"  # end date of a full-season licence
WORKERS = 4


def licence(pid, team_id):
    """(from_date, to_date) of the player's licence in the team, (None, None) without one."""
    d = get("person/getPersonDetail", {"person_external_id": pid, "team_external_id": team_id})
    return (d.get("from_date"), d.get("to_date")) if isinstance(d, dict) else (None, None)


def career_players(teams, lnb):
    """Players whose LNB career says "2026-27 <team> (ELITE 2)" (L["career_tag"]) but who are not on the official
    roster yet (licence pending...): candidates, kept only if they have a licence in that team (main)."""
    on_roster = {p["id"] for t in teams for p in t["players"]}
    by_name = {norm(t["name"]): t for t in teams}
    for pid, p in lnb["players"].items():
        if int(pid) in on_roster:
            continue
        for c in p.get("career") or []:
            if not (c["year"].endswith("27") and re.search(L["career_tag"], c["title"])):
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


def game_dates(lnb):
    """(LNB id str, team id) -> sorted dates of the games he played in the league this season for that team."""
    out = defaultdict(list)
    for pid, team, g in game_teams(L["competition"], lnb) if lnb["players"] else []:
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
    if end and (end < (start or "") or end >= SEASON_END):  # inconsistent (before the arrival) or full season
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


def main():
    teams = []
    for t in get(f"competition/getCompetitionTeams?competition_external_id={L['competition']}"):
        roster = get(f"teams/getRoster?team_external_id={t['external_id']}&competition_external_id={L['competition']}")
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

    lnb = read_json(DATA / "lnb_stats.json") if (DATA / "lnb_stats.json").exists() else {"players": {}}
    candidates = list(career_players(teams, lnb))
    pairs = [(t, p) for t in teams for p in t["players"]] + candidates
    with ThreadPoolExecutor(WORKERS) as pool:  # one call per player: ~4 per second
        dates = list(pool.map(lambda tp: licence(tp[1]["id"], tp[0]["id"]), pairs))
    games = game_dates(lnb)
    for (team, player), d in zip(candidates, dates[len(pairs) - len(candidates) :], strict=True):
        if d[0]:  # licensed in that team: not on the official roster yet
            team["players"].append(player)
            print(f"+ {player['first_name']} {player['last_name']} -> {team['name']} (licence LNB, hors effectif officiel)")
    season_start = min((g[0] for g in games.values() if g), default="")
    for (team, player), d in zip(pairs, dates, strict=True):
        dated(player, team, d, games, season_start)
    left = [f"{p['first_name']} {p['last_name']} ({t['name']}, {p['until']})" for t in teams for p in t["players"] if p.get("until")]
    print(f"licences terminées ou courtes : {len(left)}")
    write_json(L["roster"], {"season": "2026/2027", "competition": L["competition_name"], "teams": teams}, indent=2)
    print(f"{len(teams)} teams, {sum(len(t['players']) for t in teams)} players")
