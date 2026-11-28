"""Builds the "mini" league of the test-suite: tests/data/mini/{lnb_stats,roster,calendar}.json.

A made-up 6-team league, small enough to read, with every case the engine has rules for: past seasons to calibrate on,
a player traded during a season (filed under his first team), absences (no log, logs without minutes, a return), a
medical joker, a licence that ended, Espoirs, players without any data, a postponed game and a game brought forward.

The files are committed: run this script (`uv run python tests/data/build_mini.py`) only to change the league itself,
then refresh the expected outputs with `uv run pytest --update-golden` and review the diff.
"""

import datetime
import json
import random
from pathlib import Path

OUT = Path(__file__).parent / "mini"
TEAMS = {101: "Alpha", 102: "Bravo", 103: "Charlie", 104: "Delta", 105: "Echo", 106: "Foxtrot"}
STRENGTH = {101: 1.25, 102: 1.1, 103: 1.0, 104: 0.95, 105: 0.9, 106: 0.8}
POSITIONS = ["1 - Meneur", "2 - Arrière", "3 - Ailier", "4 - Ailier fort", "5 - Pivot", "1/2 - Meneur/Arrière", "4/5 - Intérieur", None]
MINUTES = [34, 32, 30, 28, 26, 22, 16, 12]  # by rank among the players of a game, scaled to 200
# competition id -> (abbrev, year); 30 is the league of the tests (PROB = Élite 2)
COMPETITIONS = {10: ("PROB", 2024), 20: ("PROB", 2025), 21: ("PROA", 2025), 22: ("ESPB", 2025), 30: ("PROB", 2026), 32: ("ESPB", 2026)}
STARTS = {10: "2024-09-20", 20: "2025-09-19", 30: "2026-09-25"}
PLAYED = 4  # journées of the current season already played

rng = random.Random(7)


def round_robin():
    """Double round robin of the 6 teams: [(journée, home, away)], 10 journées of 3 games."""
    ids = list(TEAMS)
    legs = []
    for r in range(5):
        rot = [ids[0], *ids[1 + r :], *ids[1 : 1 + r]]
        legs.append([(rot[i], rot[5 - i]) if (r + i) % 2 else (rot[5 - i], rot[i]) for i in range(3)])
    return [(j + 1, h, a) for j, games in enumerate(legs) for h, a in games] + [
        (j + 6, a, h) for j, games in enumerate(legs) for h, a in games
    ]


def when(comp, journee, slot=0, shift=0):
    day = datetime.date.fromisoformat(STARTS[comp]) + datetime.timedelta(days=7 * (journee - 1) + shift)
    return f"{day.isoformat()}T{17 + slot}:00:00"


def line(skill, minutes):
    """A box score line: volume follows the minutes and the player's skill."""
    f = minutes / 30 * skill
    n = lambda mean: max(0, round(rng.gauss(mean * f, 1 + mean * f * 0.3)))
    two_t, three_t, lt = n(7) + 1, n(4), n(4)
    two_r, three_r, lr = min(two_t, n(3.8)), min(three_t, n(1.4)), min(lt, n(3))
    return {
        "min": minutes,
        "pts": 2 * two_r + 3 * three_r + lr,
        "two_r": two_r,
        "two_t": two_t,
        "three_r": three_r,
        "three_t": three_t,
        "lr": lr,
        "lt": lt,
        "ro": n(3.5),  # the LNB API swaps them: "ro" is the defensive count
        "rd": n(1.2),
        "pd": n(3),
        "in": n(1),
        "ct": n(0.5),
        "bp": n(2),
        "fte": n(2.2),
    }


def main():
    players = {}  # LNB id -> player of lnb_stats.json
    skills = {}
    lineups = {c: {t: [] for t in TEAMS} for c in (10, 20, 30)}  # competition -> team -> [(player id, first journée, last journée, 0 min?)]
    seasons = {}  # (player id, competition) -> season entry

    def person(pid, first, last, born, skill, career=()):
        players[pid] = {
            "first_name": first,
            "last_name": last,
            "birth_date": born,
            "height_cm": 180 + pid % 30,
            "nationality": "France" if pid % 3 else "États-Unis",
            "seasons": [],
            "career": [{"year": y, "title": t} for y, t in career],
        }
        skills[pid] = skill

    def season(pid, comp, team, position):
        s = {"competition": comp, "team": team, "team_name": TEAMS.get(team, f"Club {team}"), "position": position, "games": []}
        seasons[pid, comp] = s
        players[pid]["seasons"].append(s)
        return s

    def enrol(pid, comp, team, position, first=1, last=99, idle=range(0)):
        """The player's games of `comp` for `team`, journées first..last; `idle` journées: on the sheet without playing."""
        if (pid, comp) not in seasons:
            season(pid, comp, team, position)  # filed under his first team, as the LNB does
        lineups[comp][team].append((pid, first, last, idle))

    def elsewhere(pid, comp, team, position, games, minutes):
        """A season in another league (Betclic Élite, Espoirs): only its totals matter."""
        s = season(pid, comp, team, position)
        for i in range(games):
            g = line(skills[pid], minutes)
            s["games"].append(
                {
                    "match_time_utc": when(20 if comp < 30 else 30, i + 1, shift=1),
                    "away_team": {"external_id": 900 + i % 5},
                    "is_home_game": i % 2 == 0,
                    "score": "80 - 75",
                    "is_win": "yes" if i % 2 == 0 else "no",
                    **g,
                }
            )

    roster = {t: [] for t in TEAMS}

    def sign(team, pid, number, position, **licence):
        p = players[pid]
        roster[team].append(
            {
                "id": pid,
                "first_name": p["first_name"],
                "last_name": p["last_name"],
                "number": str(number),
                "position": position,
                "birth_date": p["birth_date"],
                "height_cm": p["height_cm"],
                "nationality": p["nationality"],
                "since": "2026-08-15",
                **licence,
            }
        )

    for t, name in TEAMS.items():
        for i in range(6):  # six regulars, more or less good, of all ages
            pid = t * 100 + i
            pos = POSITIONS[(i + t) % 5]
            skill = STRENGTH[t] * (1.35 - 0.13 * i) * rng.uniform(0.9, 1.1)
            person(pid, f"Joueur{i}", name, f"{1989 + (pid * 7) % 16}-0{1 + i}-15", skill, [("2022-26", f"{name} (Pro B)")])
            if i == 2:  # came from Betclic Élite: a pair for the league coefficients
                enrol(pid, 10, t, pos)
                elsewhere(pid, 21, 950 + t, pos, 20, 24)
            elif i == 5:  # a young player who only joined the pros last season
                enrol(pid, 20, t, pos)
            else:
                enrol(pid, 10, t, pos)
                enrol(pid, 20, t, pos)
            sign(t, pid, 4 + i, pos)
        # a seventh man in the past seasons, gone since: the teams always have their >= 3 logs per game
        person(t * 100 + 50, "Ancien", name, "1988-03-03", STRENGTH[t] * 0.7)
        enrol(t * 100 + 50, 10, t, POSITIONS[2])
        enrol(t * 100 + 50, 20, t, POSITIONS[2])
        # an Espoir: Espoirs minutes last season and this one, none with the pros
        person(t * 100 + 6, "Espoir", name, "2007-05-05", 0.5)
        elsewhere(t * 100 + 6, 22, t, POSITIONS[1], 18 if t % 2 else 4, 25)  # even teams: too few minutes for a rating
        elsewhere(t * 100 + 6, 32, t, POSITIONS[1], 3, 28)
        sign(t, t * 100 + 6, 30, POSITIONS[1])
        # a newcomer the LNB knows nothing about
        person(t * 100 + 7, "Inconnu", name, None, 0.8, [("2024-26", "Club étranger (LEB Oro)")])
        sign(t, t * 100 + 7, 40, POSITIONS[7 if t % 2 else 3])

    absent, back, gone, moved, joker, traded = 10100, 10201, 10405, 10503, 10360, 9002
    # 30 = the current season: who plays when
    for t in TEAMS:
        for i in range(6):
            pid = t * 100 + i
            pos = roster[t][i]["position"]
            if pid == absent:  # plays journée 1, then nothing
                enrol(pid, 30, t, pos, last=1)
            elif pid == back:  # on the sheet without a minute for 3 journées, back for the 4th
                enrol(pid, 30, t, pos, idle=range(1, 4))
            elif pid == gone:  # licence over after journée 2
                enrol(pid, 30, t, pos, last=2)
                roster[t][i]["until"] = "2026-10-05"
            elif pid == moved:  # journées 1-2 for Echo, then signs for Foxtrot: the LNB files everything under Echo
                enrol(pid, 30, 105, pos, last=2)
                enrol(pid, 30, 106, pos, first=3)
            else:
                enrol(pid, 30, t, pos)
    roster[106].append({**roster[105].pop(3), "since": "2026-10-06"})
    person(joker, "Joker", "Charlie", "1995-09-09", 1.1, [("2025-26", "Club étranger (G League)"), ("2026-27", "Charlie (ELITE 2)")])
    enrol(joker, 30, 103, POSITIONS[4], first=3)
    sign(103, joker, 99, POSITIONS[4], since="2026-10-06", until="2026-11-30", joker=True)
    # last season: five journées for Alpha, then five for Charlie, all filed under Alpha
    person(traded, "Transfuge", "Passé", "1996-06-06", 1.0)
    enrol(traded, 20, 101, POSITIONS[0], last=5)
    enrol(traded, 20, 103, POSITIONS[0], first=6)

    calendar = []
    for comp in (10, 20, 30):
        for journee, home, away in round_robin():
            slot = [m for m in round_robin() if m[0] == journee].index((journee, home, away))
            time, played = when(comp, journee, slot), comp != 30 or journee <= PLAYED
            if comp == 30:
                if (journee, slot) == (3, 2):  # postponed: played after journée 4
                    time = when(comp, 4, slot, shift=2)
                if (journee, slot) == (6, 0):  # brought forward: played before journée 5
                    time, played = when(comp, 4, slot, shift=3), True
                calendar.append(
                    {
                        "journee": journee,
                        "time": time + ".000Z",
                        "status": "COMPLETE" if played else "SCHEDULED",
                        "home": home,
                        "away": away,
                        "venue": f"Salle {TEAMS[home]}",
                    }
                )
            if not played:
                continue
            logs = {}
            for team in (home, away):
                sheet = [(pid, journee in idle) for pid, first, last, idle in lineups[comp][team] if first <= journee <= last]
                active = sorted((pid for pid, off in sheet if not off), key=lambda p: -skills[p])
                scale = 200 / sum(MINUTES[: len(active)])
                mins = {pid: round(m * scale, 2) for pid, m in zip(active, MINUTES, strict=False)}
                logs[team] = [
                    (pid, line(skills[pid], mins[pid]) if pid in mins else {**line(0, 0), "two_t": 0, "min": 0}) for pid, _ in sheet
                ]
            pts = {team: sum(g["pts"] for _, g in logs[team]) + (3 if team == home else 0) for team in (home, away)}
            if pts[home] == pts[away]:
                pts[home] += 2
            for team, opp in ((home, away), (away, home)):
                for pid, g in logs[team]:
                    seasons[pid, comp]["games"].append(
                        {
                            "match_time_utc": time,
                            "away_team": {"external_id": opp, "team_name": TEAMS[opp]},  # the opponent, whoever is at home
                            "is_home_game": team == home,
                            "score": f"{pts[home]} - {pts[away]}",
                            "is_win": "yes" if pts[team] > pts[opp] else "no",
                            **g,
                        }
                    )
    for s in seasons.values():
        s["games"].sort(key=lambda g: g["match_time_utc"])

    OUT.mkdir(exist_ok=True)

    def dump(name, obj, indent: int | None = 1):
        (OUT / name).write_text(json.dumps(obj, ensure_ascii=False, indent=indent) + "\n", encoding="utf-8")

    dump(
        "lnb_stats.json",
        {
            "competitions": {str(c): {"abbrev": a, "name": a, "year": y} for c, (a, y) in COMPETITIONS.items()},
            "players": {str(pid): p for pid, p in players.items()},
        },
        indent=None,  # one line, as the real file: 3 000 box score lines
    )
    dump(
        "roster.json",
        {
            "season": "2026/2027",
            "competition": "MINI",
            "teams": [{"id": t, "name": n, "code": n[:3].upper(), "players": roster[t]} for t, n in TEAMS.items()],
        },
    )
    dump("calendar.json", {"matches": calendar})


if __name__ == "__main__":
    main()
