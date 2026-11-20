"""Build the HTML pages: each templates/ page with its JSON embedded -> site/ (Élite 2) and site/elite1/ (Betclic Élite).
Open them directly, no server needed. Alone, rebuilds every league that has data; from rating.py / projection.py, only theirs."""
import json
import os

from league import LEAGUES

META = ("key", "name", "de", "le", "proballers", "rotation_first", "inactive_after", "labels")  # league fields the pages read (window.LEAGUE)

PAGES = {  # page -> data file key in the league config
    "joueurs.html": "roster",
    "index.html": "teams",
    "donnees.html": "roster",
    "absents.html": "teams",
    "methode.html": "teams",
}


def switch(lg, page):
    """League links of the nav bar, to the same page of the other league."""
    out = []
    for other in sorted(LEAGUES.values(), key=lambda x: x["key"]):  # Betclic Élite first
        if other is lg:
            out.append(f"<b>{other['name']}</b>")
        else:
            out.append(f'<a href="{os.path.relpath(other["site"], lg["site"])}/{page}">{other["name"]}</a>')
    return f'<span class="lg">{"".join(out)}</span>'


def build(lg):
    meta = json.dumps({k: lg[k] for k in META}, ensure_ascii=False)
    for page, key in PAGES.items():
        if not os.path.exists(lg[key]):
            continue
        with open(lg[key], encoding="utf-8") as f:
            data = json.dumps(json.load(f), ensure_ascii=False).replace("</", "<\\/")  # can't close the <script>
        with open(f"templates/{page}", encoding="utf-8") as f:
            html = f.read().replace("/*DATA*/null", data).replace("/*LEAGUE*/null", meta)
        html = html.replace("{{SWITCH}}", switch(lg, page)).replace("{{LIGUE}}", lg["name"]).replace("{{DE_LIGUE}}", lg["de"])
        os.makedirs(lg["site"], exist_ok=True)
        with open(f"{lg['site']}/{page}", "w", encoding="utf-8") as f:
            f.write(html)
        print(f"{lg['site']}/{page} written")


def main(lg=None):
    for x in [lg] if lg else LEAGUES.values():
        build(x)


if __name__ == "__main__":
    main()
