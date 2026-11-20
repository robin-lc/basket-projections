"""Build the HTML pages: each templates/ page with its JSON embedded -> site/ (Élite 2) and site/elite1/ (Betclic Élite).
Open them directly, no server needed. Alone, rebuilds every league that has data; from rating.py / projection.py, only theirs."""
import json
import os

from league import LEAGUES

PAGES = {  # page -> data file key in the league config
    "joueurs.html": "roster",
    "index.html": "teams",
    "donnees.html": "roster",
    "absents.html": "teams",
    "methode.html": "teams",
}


def build(lg):
    for page, key in PAGES.items():
        if not os.path.exists(lg[key]):
            continue
        with open(lg[key], encoding="utf-8") as f:
            data = json.dumps(json.load(f), ensure_ascii=False).replace("</", "<\\/")  # can't close the <script>
        with open(f"templates/{page}", encoding="utf-8") as f:
            html = f.read().replace("/*DATA*/null", data)
        os.makedirs(lg["site"], exist_ok=True)
        with open(f"{lg['site']}/{page}", "w", encoding="utf-8") as f:
            f.write(html)
        print(f"{lg['site']}/{page} written")


def main(lg=None):
    for x in [lg] if lg else LEAGUES.values():
        build(x)


if __name__ == "__main__":
    main()
