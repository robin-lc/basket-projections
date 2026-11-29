"""List the unrated players of a league -> its joueurs_sans_stats file.
Run after rating.py (and projection.py for rotations)."""

import re
from collections import defaultdict

from . import lnb_stats
from .league import League
from .paths import LNB_STATS
from .rating import PAST, RATED_MIN
from .season import LABEL, SEASON, SHORT_END
from .store import read_json, write_text

NAMES = {"PROA": "Betclic Élite", "PROB": "Élite 2", "ESPA": "Espoirs Élite", "ESPB": "Espoirs Élite 2"}
THIS_SEASON = rf"{SEASON}|{SEASON + 1}|-{SHORT_END}"  # in the "year" of a career line: "2026-27", "2025-27"...


def past_minutes(lnb_player, comps):
    """(league name, season) -> minutes played, over the seasons the ratings use."""
    mins = defaultdict(float)
    for s in lnb_player.get("seasons", []):
        c = comps[s["competition"]]
        if c["year"] in PAST:
            mins[(NAMES[c["abbrev"]], c["year"])] += sum(g.get("min") or 0 for g in s["games"])
    return mins


def player_line(p, lnb_player, comps, in_rotation):
    """One line of the report for a roster player `p` (rated by rating.py: "data" has his retained minutes)."""
    mins = past_minutes(lnb_player, comps)
    prev = [c for c in lnb_player.get("career") or [] if not re.search(THIS_SEASON, c["year"])]
    line = f"{p['first_name']} {p['last_name']} ({p['nationality'] or '?'})"
    if in_rotation:
        line += " [rotation]"
    if p.get("off_roster"):
        line += " [hors effectif officiel]"
    if p["data"]["eff"]:
        line += f" — {p['data']['eff']} min retenues sur {RATED_MIN}"
    details = [f"{n} {y}/{y + 1} : {round(v)} min" for (n, y), v in sorted(mins.items(), key=lambda x: x[0][1]) if v]
    if details:
        line += " — " + ", ".join(details)
    if prev:
        line += f" — dernier club : {re.sub(r'(?i)pro b\b', 'Élite 2', prev[-1]['title'])} ({prev[-1]['year']})"
    return line


def block(rows):
    """Lines of a group, by team."""
    out, cur = [], None
    for team, line in sorted(rows):
        if team != cur:
            out.append(f"\n{team}")
            cur = team
        out.append(f"  - {line}")
    return out


def report(lnb, roster, projection, league: League):
    """-> (text of the report, {"none", "few", "rotation"} counts). `roster` = the rated roster, `projection` = the
    teams file (None before the first projection: nobody is flagged [rotation])."""
    comps = {int(k): v for k, v in lnb["competitions"].items()}
    rotation = set()
    if projection:
        last = projection["history"][-1]["teams"]
        # rotation = the players given minutes in the projection (same as the "data gap" of the Équipes page)
        # by name, the published rotation has no player id: two namesakes in a team would both be flagged
        rotation = {(t["name"], p["name"]) for t in projection["teams"] for p in last[str(t["id"])]["players"] if p["minutes"]}

    none, few, in_rot = [], [], 0
    for t in roster["teams"]:
        for p in t["players"]:
            if p["rating"]:
                continue
            flagged = (t["name"], f"{p['first_name']} {p['last_name']}") in rotation
            in_rot += flagged
            lnb_player = lnb["players"].get(str(p["id"]), {})
            played = any(past_minutes(lnb_player, comps).values())
            (few if played else none).append((t["name"], player_line(p, lnb_player, comps, flagged)))

    title = f"Joueurs {league.de} {LABEL} sans note"
    # LNB data only: nothing to add by hand, the season fills the gap
    lines = [
        title,
        "=" * len(title),
        f"{len(none) + len(few)} joueurs sur {sum(len(t['players']) for t in roster['teams'])}, dont {in_rot} dans la rotation de leur équipe [rotation].",
        f"Seuil : {RATED_MIN} minutes retenues sur les 3 dernières saisons LNB (poids 3/2/1 ; ligues au coefficient provisoire comptées à moitié) + saison en cours.",
        "Ces joueurs sont notés d'eux-mêmes quand leurs minutes de la saison atteignent le seuil.",
        "",
        f"1. Aucune minute LNB ces 3 dernières saisons ({len(none)} joueurs)",
        "-" * 50,
        *block(none),
        "",
        f"2. Quelques minutes LNB ({len(few)} joueurs)",
        "-" * 30,
        *block(few),
    ]
    return "\n".join(lines) + "\n", {"none": len(none), "few": len(few), "rotation": in_rot}


def main(league: League):
    projection = read_json(league.teams) if league.teams.exists() else None
    text, n = report(lnb_stats.read(LNB_STATS), read_json(league.roster), projection, league)
    write_text(league.sans_stats, text)
    print(
        f"{league.sans_stats.name} : {n['none'] + n['few']} joueurs ({n['none']} sans données, {n['few']} avec peu de minutes), "
        f"{n['rotation']} dans une rotation"
    )
