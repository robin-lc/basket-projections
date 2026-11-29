"""The raw LNB game logs (fetch/stats.py), in data/lnb/: one file per season, and one for the players.

    players.json      every player: who he is, and his career
    2025-2026.json    the competitions of the 2025/2026 season, and the games each player played in them

A file is a sporting season, not a calendar year: a game of January 2026 is in 2025-2026.json.

The file of a finished season never changes again: `write` only touches the files whose content changed, so an update
of the current season rewrites its own file (and players.json when a player arrives). `read` puts the files back
together, as the engine uses them:

    {"competitions": {id: {abbrev, name, year}},
     "players": {id: {first_name, last_name, birth_date, height_cm, nationality,
                      seasons: [{competition, team, team_name, position, games}], career}}}
"""

import json
from collections import defaultdict
from pathlib import Path

from .store import read_json, write_text

PLAYERS = "players.json"
SEASONS = "[0-9]*-[0-9]*.json"


def season_file(year: int) -> str:
    """File of the season that starts in `year` (the "year" of its competitions)."""
    return f"{year}-{year + 1}.json"


def exists(directory: Path) -> bool:
    return (directory / PLAYERS).exists()


def read(directory: Path):
    competitions, seasons = {}, defaultdict(list)
    for path in sorted(directory.glob(SEASONS)):
        season = read_json(path)
        competitions |= season["competitions"]
        for pid, played in season["players"].items():
            seasons[pid] += played
    players = {}
    for pid, person in read_json(directory / PLAYERS).items():
        who = {k: v for k, v in person.items() if k != "career"}
        career = {"career": person["career"]} if "career" in person else {}
        players[pid] = who | {"seasons": sorted(seasons[pid], key=lambda s: s["competition"])} | career
    return {"competitions": competitions, "players": players}


def write(directory: Path, lnb) -> None:
    """`lnb`: as `read` returns it (its ids may be numbers)."""
    competitions = {str(cid): c for cid, c in lnb["competitions"].items()}
    files = {PLAYERS: {}}
    for cid, c in competitions.items():
        files.setdefault(season_file(c["year"]), {"competitions": {}, "players": {}})["competitions"][cid] = c
    for pid, player in lnb["players"].items():
        files[PLAYERS][str(pid)] = {k: v for k, v in player.items() if k != "seasons"}
        for season in player["seasons"]:
            year = competitions[str(season["competition"])]["year"]
            files[season_file(year)]["players"].setdefault(str(pid), []).append(season)
    for name, content in files.items():
        path, text = directory / name, json.dumps(content, ensure_ascii=False)
        if not path.exists() or path.read_text(encoding="utf-8") != text:
            write_text(path, text)
