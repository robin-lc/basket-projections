"""Dump Élite 2 teams + rosters from the (undocumented) LNB API to elite2_2026.json."""
import json
import os
import re
import time
import unicodedata
import urllib.request

API = "https://api-prod.lnb.fr/"
COMPETITION = 318  # ÉLITE 2 2026/2027, from competition/getMainCompetition


_token = (0, "")


def token():
    """Anonymous bearer token of the lnb.fr website (valid 15 min), required by the API since 2026-10."""
    global _token
    if time.time() - _token[0] > 600:
        req = urllib.request.Request("https://lnb.fr/api/token", headers={"User-Agent": "Mozilla/5.0"})
        with urllib.request.urlopen(req, timeout=30) as r:
            _token = (time.time(), json.load(r)["token"])
    return _token[1]


def get(path, body=None):
    """GET, or POST with a JSON body. Retries network errors 3 times."""
    headers = {"device_type": "web", "User-Agent": "Mozilla/5.0", "Content-Type": "application/json",
               "Authorization": f"Bearer {token()}"}
    data = json.dumps(body).encode() if body is not None else None
    for attempt in range(3):
        try:
            with urllib.request.urlopen(urllib.request.Request(API + path, data, headers), timeout=30) as r:
                return json.load(r)["data"]
        except OSError:
            if attempt == 2:
                raise
            time.sleep(10 * (attempt + 1))


def norm(s):
    return re.sub(r"[^a-z]", "", unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode().lower())


SIGNED = [  # signings not on the LNB roster yet and without LNB career (first season in France): added by hand.
    # Negative id until the LNB has one; once the player is on the official roster (same name), only "since" is kept.
    # since = arrival date (AAAA-MM-JJ): left out of the journées played before it (projection.py)
    {"id": 11194, "first_name": "Evan", "last_name": "Gilyard", "team": "La Rochelle", "position": "1 - Meneur",
     "since": "2026-10-07"},  # contrat jusqu'à la fin de saison (pas pigiste médical de Townsend)
    {"id": 4591, "first_name": "Théo", "last_name": "Léon", "team": "Vichy", "position": "1 - Meneur",
     "since": "2026-10-14"},  # pigiste médical de Benitez
    {"id": 10027, "first_name": "Ilane", "last_name": "Fibleuil", "team": "Fos", "position": "2 - Arrière",
     "since": "2026-10-16"},  # recrue jusqu'à la fin de saison
    {"id": 1773, "first_name": "Thimothé", "last_name": "Crusol", "team": "La Rochelle", "position": "1 - Meneur",
     "since": "2026-10-22"},  # pigiste médical de Derradji
    {"id": -1, "first_name": "Mathias", "last_name": "M'Madi", "team": "Caen", "position": "2 - Arrière",
     "since": "2026-11-09"},  # arrivé après la J8, pas encore dans l'effectif officiel
    {"id": 1046, "first_name": "Sofiane", "last_name": "Briki", "team": "Hyères", "position": "2 - Arrière",
     "since": "2026-11-20"},  # quitte Caen, signé le 19/11, encore dans l'effectif officiel de Caen
]


def signed_players(teams):
    names = {norm(p["first_name"] + p["last_name"]): p for t in teams for p in t["players"]}
    for s in SIGNED:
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
        team["players"].append({"id": s["id"], "first_name": s["first_name"], "last_name": s["last_name"], "number": None,
                                "position": s["position"], "birth_date": None, "height_cm": None, "nationality": None,
                                "off_roster": True, "since": s["since"]})
        print(f"+ {s['first_name']} {s['last_name']} -> {team['name']} (SIGNED, hors effectif officiel)")


def missing_players(teams):
    """Players whose LNB career says "2026-27 <team> (ELITE 2)" but who are not on the official roster yet
    (licence pending, injury...). Taken from lnb_stats.json (fetch_lnb_stats.py), when it exists."""
    if not os.path.exists("data/lnb_stats.json"):
        return
    lnb = json.load(open("data/lnb_stats.json", encoding="utf-8"))
    # LNB career says Élite 2 2026-27 but the web finds no such signing: Quinn, Boyer, I. Diallo
    on_roster = {p["id"] for t in teams for p in t["players"]} | {10073, 8383, 9697}
    by_name = {norm(t["name"]): t for t in teams}
    for pid, p in lnb["players"].items():
        if int(pid) in on_roster:
            continue
        for c in p.get("career") or []:
            if not (c["year"].endswith("27") and "(ELITE 2)" in c["title"]):
                continue
            club = norm(c["title"].split(" puis ")[-1].split(" (")[0])
            team = next((t for k, t in by_name.items() if k.startswith(club) or club.startswith(k)), None)
            if not team:
                continue
            last = max(p["seasons"], key=lambda s: s["competition"], default={})
            team["players"].append({
                "id": int(pid), "first_name": p["first_name"], "last_name": p["last_name"], "number": None,
                "position": last.get("position"), "birth_date": p["birth_date"], "height_cm": p["height_cm"],
                "nationality": p["nationality"], "off_roster": True,
            })
            print(f"+ {p['first_name']} {p['last_name']} -> {team['name']} (parcours LNB, hors effectif officiel)")


def main():
    teams = []
    for t in get(f"competition/getCompetitionTeams?competition_external_id={COMPETITION}"):
        roster = get(f"teams/getRoster?team_external_id={t['external_id']}&competition_external_id={COMPETITION}")
        teams.append({
            "id": t["external_id"],
            "name": t["team_name"],
            "code": t["team_code"],
            "players": [{
                "id": p["person"]["external_id"],
                "first_name": p["person"]["first_name"],
                "last_name": p["person"]["family_name"],
                "number": p["player_role"]["shirt_number"],
                "position": p["player_role"]["playing_position"],
                "birth_date": (p["person"]["dob"] or "")[:10] or None,
                "height_cm": p["person"]["height"],
                "nationality": p["person"]["nationality"],
            } for p in roster],
        })

    missing_players(teams)
    signed_players(teams)
    with open("data/elite2_2026.json", "w", encoding="utf-8") as f:
        json.dump({"season": "2026/2027", "competition": "ÉLITE 2", "teams": teams}, f, ensure_ascii=False, indent=2)
    print(f"{len(teams)} teams, {sum(len(t['players']) for t in teams)} players")


if __name__ == "__main__":
    main()
