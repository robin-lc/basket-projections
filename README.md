# Notes Élite 2

Notes des joueurs et projections des équipes d'Élite 2 (méthode : page Méthode, `templates/methode.html`, qui fait référence).

- `scripts/` : le code, à lancer depuis la racine du repo
- `data/` : données récupérées et calculées ; seuls `leagues.json`, `absents.txt` et `proballers/` (pages Proballers enregistrées à la main) se modifient à la main
- `templates/` → `site/` : pages HTML, à ouvrir directement (`site/index.html`)

## Mise à jour

```sh
python3 scripts/fetch_elite2.py        # effectifs
python3 scripts/fetch_lnb_stats.py     # stats LNB match par match
python3 scripts/fetch_calendar.py      # calendrier (prochaine journée, matchs restants)
python3 scripts/parse_proballers.py    # après avoir ajouté des pages dans data/proballers/
python3 scripts/rating.py              # notes
python3 scripts/projection.py          # projections + site/
python3 scripts/joueurs_sans_stats.py  # data/joueurs_sans_stats.txt
```

Seule la page change ? `python3 scripts/build_page.py`.
