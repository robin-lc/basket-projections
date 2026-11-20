"""List the unrated players of a league (--league e1|e2) -> its joueurs_sans_stats file. Run after rating.py (and projection.py for rotations)."""
import json
import os
import re
from collections import defaultdict

from league import L
from rating import K, PAST, proballers_history

NAMES = {"PROA": "Betclic Élite", "PROB": "Élite 2", "ESPA": "Espoirs Élite", "ESPB": "Espoirs Élite 2"}


def main():
    lnb = json.load(open("data/lnb_stats.json", encoding="utf-8"))
    comps = {int(k): v for k, v in lnb["competitions"].items()}
    roster = json.load(open(L["roster"], encoding="utf-8"))
    pb_pages = (json.load(open("data/proballers_stats.json", encoding="utf-8"))["players"]
                if L["proballers"] and os.path.exists("data/proballers_stats.json") else {})
    pb = proballers_history()
    rotation = set()
    if os.path.exists(L["teams"]):
        proj = json.load(open(L["teams"], encoding="utf-8"))
        last = proj["history"][-1]["teams"]  # latest journée
        # rotation = the 10 best estimated GS40 of the team, absents and players under GS_MIN minutes excluded (same as the "data gap" of the Équipes page)
        top = lambda ps: sorted((p for p in ps if not p.get("absent") and not p.get("inactive") and p["gs40"] is not None), key=lambda p: -p["gs40"])[:10]
        rotation = {(t["name"], p["name"]) for t in proj["teams"] for p in top(last[str(t["id"])]["players"])}

    groups = defaultdict(list)
    for t in roster["teams"]:
        for p in t["players"]:
            if p["rating"]:
                continue
            pid = str(p["id"])
            lp = lnb["players"].get(pid, {})
            mins = defaultdict(float)
            for s in lp.get("seasons", []):
                c = comps[s["competition"]]
                if c["year"] in PAST:
                    mins[(NAMES[c["abbrev"]], c["year"])] += sum(g.get("min") or 0 for g in s["games"])
            eff = sum(PAST[y] / 3 * v * (1 if n in ("Betclic Élite", "Élite 2") else 0.5) for (n, y), v in mins.items())
            eff += sum(PAST[y] / 3 * t_["min"] * 0.5 for y, _, _, t_ in pb.get(pid, []))
            prev = [c for c in lp.get("career") or [] if not re.search(r"2026|2027|-27", c["year"])]
            name = f'{p["first_name"]} {p["last_name"]}'
            line = f'{name} ({p["nationality"] or "?"})'
            if (t["name"], name) in rotation:
                line += " [rotation]"
            if p.get("off_roster"):
                line += " [hors effectif officiel]"
            details = [f"{n} {y}/{y + 1} : {round(v)} min" for (n, y), v in sorted(mins.items(), key=lambda x: x[0][1]) if v]
            if pid in pb_pages:
                seasons = [s for s in pb_pages[pid]["seasons"] if s["year"] in PAST]
                details += [f'{s["league"]} {s["season"]} : {round(s["min"])} min' + (" (minutes suspectes, ignorée)" if s["suspect_minutes"] else "")
                            for s in seasons if s["league"].split()[0] not in ("FRA-1", "FRA-2", "FRA-U21", "FRA-U21-B")]
            if eff:
                line += f" — {round(eff)} min retenues sur {K}"
            if details:
                line += " — " + ", ".join(details)
            if prev:
                line += f' — dernier club : {re.sub(r"(?i)pro b\b", "Élite 2", prev[-1]["title"])} ({prev[-1]["year"]})'
            if pid in pb_pages:
                groups["page"].append((t["name"], line))
            elif eff:
                groups["few"].append((t["name"], line))
            else:
                groups["none"].append((t["name"], line))

    def block(rows):
        out, cur = [], None
        for team, line in sorted(rows):
            if team != cur:
                out.append(f"\n{team}")
                cur = team
            out.append(f"  - {line}")
        return out

    total = sum(len(v) for v in groups.values())
    in_rot = sum("[rotation]" in l for v in groups.values() for _, l in v)
    title = f"Joueurs {L['de']} 2026/2027 sans note"
    if not L["proballers"]:  # LNB data only: nothing to add by hand, the season fills the gap
        lines = [
            title, "=" * len(title),
            f"{total} joueurs sur {sum(len(t['players']) for t in roster['teams'])}, dont {in_rot} dans la rotation de leur équipe [rotation].",
            f"Seuil : {K} minutes retenues sur les 3 dernières saisons LNB (poids 3/2/1 ; Espoirs comptés à moitié) + saison en cours.",
            "Sources LNB uniquement : ces joueurs sont notés d'eux-mêmes quand leurs minutes de la saison atteignent le seuil.",
            "",
            f"1. Aucune minute LNB ces 3 dernières saisons ({len(groups['none'])} joueurs)",
            "-" * 50,
            *block(groups["none"]),
            "",
            f"2. Quelques minutes LNB ({len(groups['few'])} joueurs)",
            "-" * 30,
            *block(groups["few"]),
        ]
    else:
        lines = [
            title,
            "=" * len(title),
            f"{total} joueurs sur {sum(len(t['players']) for t in roster['teams'])}, dont {in_rot} dans la rotation de leur équipe [rotation].",
            f"Seuil : {K} minutes retenues sur les 3 dernières saisons (poids 3/2/1 ; Espoirs et ligues hors LNB comptés à moitié) + saison en cours.",
            "Priorité : les joueurs [rotation] des groupes 1 et 2, leur page Proballers « Totaux » complète leur équipe.",
            "",
            f"1. Aucune donnée : ni minutes LNB, ni page Proballers ({len(groups['none'])} joueurs) → page Proballers à enregistrer",
            "--------------------------------------------------------------------------------------",
            *block(groups["none"]),
            "",
            f"2. Quelques minutes LNB, pas de page Proballers ({len(groups['few'])} joueurs) → une page Proballers peut suffire",
            "---------------------------------------------------------------------------------------",
            *block(groups["few"]),
            "",
            f"3. Page Proballers enregistrée, mais pas assez de minutes exploitables ({len(groups['page'])} joueurs) → rien à faire, noté après ~10 journées",
            "-----------------------------------------------------------------------------------------------------------",
            *block(groups["page"]),
        ]
    with open(L["sans_stats"], "w", encoding="utf-8") as f:
        f.write("\n".join(lines) + "\n")
    print(f"{L['sans_stats']} : {total} joueurs ({len(groups['none'])} sans données, {len(groups['few'])} avec peu de minutes, "
          f"{len(groups['page'])} avec page mais trop peu de minutes), {in_rot} dans une rotation")


if __name__ == "__main__":
    main()
