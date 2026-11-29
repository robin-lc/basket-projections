"""Dump raw LNB game logs + careers for every player of the LNB competitions (the season and the three before) to
data/lnb/ (lnb_stats.py). A season fetched earlier stays there once it is out of that window.

Competitions: Betclic ÉLITE, ÉLITE 2, Espoirs ÉLITE, Espoirs ÉLITE 2.
Per player and competition: every game as returned by altrstats/getPersonSeasonAdvanced (logos stripped).
Field names are the LNB ones: two_r/two_t (2 pts made/attempted), three_r/three_t, lr/lt (free throws),
ro/rd/rt (def/off/total rebounds: the API swaps ro and rd), pd (assists), in (steals), ct (blocks), cs (blocks received),
bp (turnovers), fte (fouls committed), fpr (fouls drawn), five_d (starter), plus_minus, eval, min.
"""

import time
from concurrent.futures import ThreadPoolExecutor

from .. import lnb_stats
from ..league import League
from ..paths import LNB_STATS as OUT
from ..season import SEASON
from .lnb_api import get

YEARS = [SEASON - 3, SEASON - 2, SEASON - 1, SEASON]  # last one = current season, always refetched to add its games
DELAY = 0.3  # s between calls, per worker
WORKERS = 4  # parallel calls, ~4 req/s in total


def strip(o):
    """Drop logo URLs and the per-game competition block, which only bloat the file."""
    if isinstance(o, dict):
        return {k: strip(v) for k, v in o.items() if k not in ("logo_white", "logo_black", "competition")}
    if isinstance(o, list):
        return [strip(v) for v in o]
    return o


def call(path, body=None):
    time.sleep(DELAY)
    return get(path, body)


def save(competitions, players):
    lnb_stats.write(OUT, {"competitions": competitions, "players": players})


def main(league: League | None = None):
    """Resumable: saved after each competition; finished past competitions and fetched careers are skipped.
    With a `league`, only its competition of the current season is refetched: the three others keep the games they had."""
    competitions, players = {}, {}
    pool = ThreadPoolExecutor(WORKERS)
    if lnb_stats.exists(OUT):
        data = lnb_stats.read(OUT)
        competitions = {int(k): v for k, v in data["competitions"].items()}
        players = {int(k): v for k, v in data["players"].items()}
    for year in YEARS:
        for c in call(f"competition/getMainCompetition?year={year}"):
            cid = c["external_id"]
            if cid in competitions and (year != YEARS[-1] or (league is not None and cid != league.competition)):
                continue
            for p in players.values():  # refetch of the current season: drop its old games
                p["seasons"] = [s for s in p["seasons"] if s["competition"] != cid]
            todo = {}  # pid -> (team, roster entry); a player traded within a competition is fetched once
            teams = call(f"competition/getCompetitionTeams?competition_external_id={cid}")
            rosters = pool.map(
                lambda t, cid=cid: call(f"teams/getRoster?team_external_id={t['external_id']}&competition_external_id={cid}"), teams
            )
            for t, roster in zip(teams, rosters, strict=True):
                for r in roster:
                    p = r["person"]
                    players.setdefault(
                        p["external_id"],
                        {
                            "first_name": p["first_name"],
                            "last_name": p["family_name"],
                            "birth_date": (p["dob"] or "")[:10] or None,
                            "height_cm": p["height"],
                            "nationality": p["nationality"],
                            "seasons": [],
                        },
                    )
                    todo.setdefault(p["external_id"], (t, r))
            games = pool.map(
                lambda pid, cid=cid: call("altrstats/getPersonSeasonAdvanced", {"competition_external_id": cid, "person_external_id": pid}),
                todo,
            )
            for (pid, (t, r)), g in zip(todo.items(), games, strict=True):
                players[pid]["seasons"].append(
                    {
                        "competition": cid,
                        "team": t["external_id"],
                        "team_name": t["team_name"],
                        "position": r["player_role"]["playing_position"],
                        "games": strip(g),
                    }
                )
                # a competition refetched alone goes back to its place: the file does not depend on what was refetched
                players[pid]["seasons"].sort(key=lambda s: s["competition"])
            competitions[cid] = {"abbrev": c["competition_abbrev"], "name": c["competition_name"], "year": year}
            save(competitions, players)
            print(f"{year} {c['competition_abbrev']}: {len(players)} players so far", flush=True)

    todo = [pid for pid, p in players.items() if "career" not in p]
    for i in range(0, len(todo), 200):
        chunk = todo[i : i + 200]
        careers = pool.map(lambda pid: call("altrstats/getPersonCareer", {"person_external_id": pid}), chunk)
        for pid, career in zip(chunk, careers, strict=True):
            players[pid]["career"] = career
        save(competitions, players)
        print(f"careers {i + len(chunk)}/{len(todo)}", flush=True)

    print(f"{len(competitions)} competitions, {len(players)} players")
