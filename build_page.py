"""Build the HTML pages: each template with its JSON embedded (open them directly, no server needed)."""
import json
import os

PAGES = [  # template, data, output
    ("page_template.html", "elite2_2026.json", "index.html"),
    ("teams_template.html", "teams_2026.json", "equipes.html"),
    ("donnees_template.html", "elite2_2026.json", "donnees.html"),
    ("absents_template.html", "teams_2026.json", "absents.html"),
    ("methode_template.html", "teams_2026.json", "methode.html"),
]


def main():
    for template, data_file, out in PAGES:
        if not os.path.exists(data_file):
            continue
        with open(data_file, encoding="utf-8") as f:
            data = json.dumps(json.load(f), ensure_ascii=False).replace("</", "<\\/")  # can't close the <script>
        with open(template, encoding="utf-8") as f:
            page = f.read().replace("/*DATA*/null", data)
        with open(out, "w", encoding="utf-8") as f:
            f.write(page)
        print(f"{out} written")


if __name__ == "__main__":
    main()
