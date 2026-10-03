"""Build the HTML pages: each templates/ page with its JSON embedded -> site/ (open them directly, no server needed)."""
import json
import os

PAGES = {  # page -> data
    "joueurs.html": "data/elite2_2026.json",
    "index.html": "data/teams_2026.json",
    "donnees.html": "data/elite2_2026.json",
    "absents.html": "data/teams_2026.json",
    "methode.html": "data/teams_2026.json",
}


def main():
    for page, data_file in PAGES.items():
        if not os.path.exists(data_file):
            continue
        with open(data_file, encoding="utf-8") as f:
            data = json.dumps(json.load(f), ensure_ascii=False).replace("</", "<\\/")  # can't close the <script>
        with open(f"templates/{page}", encoding="utf-8") as f:
            html = f.read().replace("/*DATA*/null", data)
        with open(f"site/{page}", "w", encoding="utf-8") as f:
            f.write(html)
        print(f"site/{page} written")


if __name__ == "__main__":
    main()
