"""Read the Proballers "Totaux" pages saved by hand in data/proballers/ -> proballers_stats.json.

Save each page from the player's "Totaux" tab ("Page web, HTML uniquement"). Other pages are ignored.
Each page is matched to a player of elite2_2026.json by name. Fix a wrong or missing match in MANUAL.
"""

import difflib
import html
import re
import unicodedata

from .league import LEAGUES
from .paths import DATA
from .store import read_json, write_json

SRC = DATA / "proballers"
MANUAL = {  # proballers id -> LNB person id, when the name matching fails or is wrong
    "259408": "10936",  # Nick McMullen -> Nicholas McMullen (Évreux)
    "244255": "10917",  # Achille Elouma -> Junior Elouma (Orléans)
    "252912": "10899",  # Chris Mpaka Laza -> Chris Mpaka (Rouen)
    "244368": "9793",  # Elyon Mosengo -> Elyon Mosengo Masa (Blois)
    "201954": "10957",  # Igor Mintogo Ebang -> Igor Mintongo (Rouen)
    "65148": "8786",  # Reggie Johnson -> Reginald Johnson (Caen)
}


EN = {
    "Season": "Saison",
    "Team": "Equipe",
    "League": "Ligue",
    "GP": "MJ",
    "W-L": "V-D",
    "MIN": "Min",
    "Ast": "Pd",
    "Or": "Ro",
    "Dr": "Rd",
    "Stl": "In",
    "To": "Bp",
    "Blk": "Ct",
    "Fo": "Fa",
    "Eff": "Eva",
    "Équipe": "Equipe",
}  # English site headers, accented "Équipe" of newer French pages


def text(cell):
    return " ".join(html.unescape(re.sub(r"<[^>]+>", " ", cell)).split())


def tables(page):
    """Every <table> as {"headers": [...], "rows": [[...], ...]}, cell text only."""
    out = []
    for t in re.findall(r"<table.*?</table>", page, re.S):
        rows = [[text(c) for c in re.findall(r"<td[^>]*>(.*?)</td>", r, re.S)] for r in re.findall(r"<tr[^>]*>(.*?)</tr>", t, re.S)]
        out.append({"headers": [text(h) for h in re.findall(r"<th[^>]*>(.*?)</th>", t, re.S)], "rows": [r for r in rows if r]})
    return out


def num(v):
    try:
        return float(v)
    except ValueError:
        return 0.0


def season_rows(table):
    """Regular season table -> normalized totals. Playoff rows (league ending in " PO") are skipped."""
    col = {}
    for i, h in enumerate(table["headers"]):
        col.setdefault(EN.get(h, h), i)  # Reb/Pd/Pts appear twice with the same value
    out = []
    for r in table["rows"]:
        g = lambda h, r=r: r[col[h]] if col.get(h, 99) < len(r) else "0"
        pair = lambda h, g=g: [num(x) for x in ([*g(h).split("/"), "0"])[:2]]
        league = g("Ligue")
        if league.endswith(" PO"):
            continue
        start = int(g("Saison")[:2])
        fgm, fga = pair("FGM-FGA")
        fg3m, fg3a = pair("3PM-3PA")
        ftm, fta = pair("FTM-FTA")
        out.append(
            {
                "season": g("Saison"),
                "year": (1900 if start > 50 else 2000) + start,
                "team": g("Equipe"),
                "league": league,
                "gp": num(g("MJ")),
                "min": num(g("Min")),
                "pts": num(g("Pts")),
                "fgm": fgm,
                "fga": fga,
                "fg3m": fg3m,
                "fg3a": fg3a,
                "ftm": ftm,
                "fta": fta,
                "orb": num(g("Ro")),
                "drb": num(g("Rd")),
                "ast": num(g("Pd")),
                "stl": num(g("In")),
                "tov": num(g("Bp")),
                "blk": num(g("Ct")),
                "pf": num(g("Fa")),
                "eval": num(g("Eva")),
            }
        )
        # Proballers sometimes lacks most minutes (all NCAA 2023-24 seasons): > 36 pts per 40 min is not a real season
        out[-1]["suspect_minutes"] = out[-1]["pts"] > 0.9 * out[-1]["min"] > 0 or (out[-1]["pts"] > 0 and not out[-1]["min"])
    return out


def norm(name):
    s = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z]+", " ", s).split()


def match(name, roster):
    """LNB id for a Proballers name: exact (any word order), then same last name + compatible first name, then fuzzy."""
    words = norm(name)
    for pid, (first, last) in roster.items():
        if sorted(words) == sorted(norm(first) + norm(last)):
            return pid
    cands = [
        pid
        for pid, (first, last) in roster.items()
        if norm(last)
        and words[-len(norm(last)) :] == norm(last)
        and any(a.startswith(b) or b.startswith(a) for a in words[:1] for b in norm(first)[:1])
    ]
    if len(cands) == 1:
        return cands[0]  # e.g. "Leonardo De Bruhl" -> "Leo De Bruhl"
    full = {pid: " ".join(sorted(norm(first) + norm(last))) for pid, (first, last) in roster.items()}
    best = difflib.get_close_matches(" ".join(sorted(words)), full.values(), n=1, cutoff=0.85)
    return next((pid for pid, v in full.items() if best and v == best[0]), None)


def main():
    roster = {str(p["id"]): (p["first_name"], p["last_name"]) for t in read_json(LEAGUES["e2"]["roster"])["teams"] for p in t["players"]}
    players, unmatched, skipped = {}, [], []
    for path in sorted(SRC.glob("*.html")):
        f = f"data/proballers/{path.name}"  # kept in the output as before: relative to engine/
        page = path.read_text(encoding="utf-8")
        tbs = tables(page)
        regular = next(
            (t for t in tbs if [EN.get(h, h) for h in t["headers"][:3]] == ["Saison", "Equipe", "Ligue"] and "FGM-FGA" in t["headers"]),
            None,
        )
        url = re.search(r'rel="canonical" href="([^"]+)"', page)
        m = re.search(r"/(?:joueur|player)/(\d+)/", url.group(1)) if url else None
        if not regular or not m:
            skipped.append(f)
            continue
        pb_id = m.group(1)
        title = re.search(r"<title>\s*Totaux en carrière de (.+?)\s*[|_-]\s*Proballers", page) or re.search(
            r"<title>\s*(.+?) career totals", page
        )
        name = html.unescape(title.group(1)) if title else url.group(1).rstrip("/").split("/")[-2].replace("-", " ")
        pid = MANUAL.get(pb_id) or match(name, roster)
        entry = {"proballers_id": pb_id, "url": url.group(1), "name": name, "file": f, "seasons": season_rows(regular), "tables": tbs}
        if pid:
            players[pid] = entry
            bad = [f"{s['season']} {s['league']}" for s in entry["seasons"] if s["suspect_minutes"]]
            print(
                f"ok   {name:<28} -> {' '.join(roster[pid])} ({len(entry['seasons'])} saisons"
                + (f", minutes suspectes ignorées : {', '.join(bad)})" if bad else ")")
            )
        else:
            unmatched.append(entry)
            print(f"???  {name:<28} pas trouvé dans l'effectif, ajoute-le à MANUAL")
    write_json(DATA / "proballers_stats.json", {"players": players, "unmatched": unmatched}, indent=1)
    print(f"{len(players)} joueurs associés, {len(unmatched)} non associés, {len(skipped)} pages ignorées (pas une page Totaux)")


def selftest():
    roster = {"1": ("Leo", "De Bruhl"), "2": ("Cheikh", "Sane"), "3": ("Jean-Éric", "N'Diaye")}
    assert match("Léonardo De Bruhl", roster) == "1"
    assert match("Sane Cheikh", roster) == "2"
    assert match("Jean Eric N'Diaye", roster) == "3"
    assert match("Kevin Durant", roster) is None
    t = {
        "headers": [
            "Saison",
            "Equipe",
            "Ligue",
            "Pts",
            "Reb",
            "Pd",
            "MJ",
            "V-D",
            "Min",
            "2PM-2PA",
            "3PM-3PA",
            "FGM-FGA",
            "FTM-FTA",
            "Ro",
            "Rd",
            "Reb",
            "Pd",
            "In",
            "Bp",
            "Ct",
            "Fa",
            "Pts",
            "Eva",
        ],
        "rows": [
            [
                "25-26",
                "Aix",
                "FRA-2",
                "84",
                "138",
                "42",
                "26",
                "15-11",
                "486",
                "28/45",
                "0/0",
                "28/45",
                "28/63",
                "58",
                "80",
                "138",
                "42",
                "14",
                "22",
                "5",
                "74",
                "84",
                "209",
            ],
            [
                "24-25",
                "X",
                "CAN-2 PO",
                "1",
                "1",
                "1",
                "1",
                "1-0",
                "10",
                "0/1",
                "0/0",
                "0/1",
                "1/2",
                "0",
                "1",
                "1",
                "1",
                "0",
                "0",
                "0",
                "0",
                "1",
                "1",
            ],
        ],
    }
    (s,) = season_rows(t)
    assert (s["year"], s["fga"], s["fta"], s["orb"], s["min"], s["ast"]) == (2025, 45, 63, 58, 486, 42)
    assert not s["suspect_minutes"]
    t["rows"][0][8] = "40"  # 84 pts in 40 min
    assert season_rows(t)[0]["suspect_minutes"]
    print("selftest ok")
