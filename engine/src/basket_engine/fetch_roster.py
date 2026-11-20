"""Dump the teams + rosters of a league (--league e1|e2) from the LNB API to its roster file (elite2_2026.json...)."""

import re

from .league import selected
from .lnb_api import get, norm
from .paths import DATA
from .store import read_json, write_json

L = selected()

SIGNED = {
    "e2": [  # signings not on the LNB roster yet and without LNB career (first season in France): added by hand.
        # Negative id until the LNB has one; once the player is on the official roster (same name), only "since" is kept.
        # since = arrival date (AAAA-MM-JJ): left out of the journées played before it (projection.py)
        {
            "id": 11194,
            "first_name": "Evan",
            "last_name": "Gilyard",
            "team": "La Rochelle",
            "position": "1 - Meneur",
            "since": "2026-10-07",
        },  # contrat jusqu'à la fin de saison (pas pigiste médical de Townsend)
        {
            "id": 4591,
            "first_name": "Théo",
            "last_name": "Léon",
            "team": "Vichy",
            "position": "1 - Meneur",
            "since": "2026-10-14",
        },  # pigiste médical de Benitez
        {
            "id": 10027,
            "first_name": "Ilane",
            "last_name": "Fibleuil",
            "team": "Fos",
            "position": "2 - Arrière",
            "since": "2026-10-16",
        },  # recrue jusqu'à la fin de saison
        {
            "id": 1773,
            "first_name": "Thimothé",
            "last_name": "Crusol",
            "team": "La Rochelle",
            "position": "1 - Meneur",
            "since": "2026-10-22",
        },  # pigiste médical de Derradji
        {
            "id": -1,
            "first_name": "Mathias",
            "last_name": "M'Madi",
            "team": "Caen",
            "position": "2 - Arrière",
            "since": "2026-11-09",
        },  # arrivé après la J8, pas encore dans l'effectif officiel
        {
            "id": 1046,
            "first_name": "Sofiane",
            "last_name": "Briki",
            "team": "Hyères",
            "position": "2 - Arrière",
            "since": "2026-11-20",
        },  # quitte Caen, signé le 19/11, encore dans l'effectif officiel de Caen
    ],
    "e1": [],
}


def signed_players(teams):
    names = {norm(p["first_name"] + p["last_name"]): p for t in teams for p in t["players"]}
    for s in SIGNED[L["key"]]:
        team = next(t for t in teams if norm(t["name"]).startswith(norm(s["team"])))
        if p := names.get(norm(s["first_name"] + s["last_name"])):  # now on the official roster: keep only the arrival date
            p["since"] = s["since"]
            if p not in team["players"]:  # transfer the LNB roster does not show yet: move him to his new team
                for t in teams:
                    if p in t["players"]:
                        t["players"].remove(p)
                team["players"].append(p)
                print(f"SIGNED : {s['first_name']} {s['last_name']} déplacé vers {team['name']}")
                continue
            print(f"SIGNED : {s['first_name']} {s['last_name']} est dans l'effectif officiel (id LNB {p['id']})")
            continue
        team["players"].append(
            {
                "id": s["id"],
                "first_name": s["first_name"],
                "last_name": s["last_name"],
                "number": None,
                "position": s["position"],
                "birth_date": None,
                "height_cm": None,
                "nationality": None,
                "off_roster": True,
                "since": s["since"],
            }
        )
        print(f"+ {s['first_name']} {s['last_name']} -> {team['name']} (SIGNED, hors effectif officiel)")


def missing_players(teams):
    """Players whose LNB career says "2026-27 <team> (ELITE 2)" (L["career_tag"]) but who are not on the official roster yet
    (licence pending, injury...). Taken from lnb_stats.json (fetch_lnb_stats.py), when it exists."""
    if not (DATA / "lnb_stats.json").exists():
        return
    lnb = read_json(DATA / "lnb_stats.json")
    on_roster = {p["id"] for t in teams for p in t["players"]} | L["career_skip"]
    by_name = {norm(t["name"]): t for t in teams}
    for pid, p in lnb["players"].items():
        if int(pid) in on_roster:
            continue
        # career not updated after a move: games this season in another LNB pro league (Fibleuil: "Paris", plays at Fos)
        if any(
            s["competition"] != L["competition"]
            and s["games"]
            and lnb["competitions"][str(s["competition"])]["year"] == 2026
            and lnb["competitions"][str(s["competition"])]["abbrev"] in ("PROA", "PROB")
            for s in p["seasons"]
        ):
            continue
        for c in p.get("career") or []:
            if not (c["year"].endswith("27") and re.search(L["career_tag"], c["title"])):
                continue
            club = norm(c["title"].split(" puis ")[-1].split(" (")[0])
            team = next((t for k, t in by_name.items() if k.startswith(club) or club.startswith(k)), None)
            if not team:
                continue
            last = max(p["seasons"], key=lambda s: s["competition"], default={})
            team["players"].append(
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
                }
            )
            print(f"+ {p['first_name']} {p['last_name']} -> {team['name']} (parcours LNB, hors effectif officiel)")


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

    missing_players(teams)
    signed_players(teams)
    write_json(L["roster"], {"season": "2026/2027", "competition": L["competition_name"], "teams": teams}, indent=2)
    print(f"{len(teams)} teams, {sum(len(t['players']) for t in teams)} players")
