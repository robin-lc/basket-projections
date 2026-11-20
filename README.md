# Notes Élite 2 et Betclic Élite

Notes des joueurs et projections des équipes d'Élite 2 et de Betclic Élite (méthode : page Méthode, `templates/methode.html`, qui fait référence).

Les ligues sont décrites dans `scripts/league.py`. Chaque script prend `--league e1|e2` (par défaut `e2`, Élite 2) :

- Élite 2 : `data/elite2_2026.json`, `data/teams_2026.json`… et `site/` ; stats LNB + pages Proballers
- Betclic Élite (`e1`) : `data/elite1_*` et `site/elite1/` ; **sources LNB uniquement** (pas de Proballers)

- `scripts/` : le code, à lancer depuis la racine du repo
- `data/` : données récupérées et calculées ; seuls `leagues.json`, `absents.txt` / `elite1_absents.txt` et `proballers/` (pages Proballers enregistrées à la main) se modifient à la main
- `templates/` → `site/` : pages HTML, à ouvrir directement (`site/index.html`)

## Mise à jour

```sh
python3 scripts/fetch_roster.py        # effectifs
python3 scripts/fetch_lnb_stats.py     # stats LNB match par match
python3 scripts/fetch_calendar.py      # calendrier (prochaine journée, matchs restants)
python3 scripts/parse_proballers.py    # après avoir ajouté des pages dans data/proballers/
python3 scripts/rating.py              # notes
python3 scripts/projection.py          # projections + site/
python3 scripts/joueurs_sans_stats.py  # data/joueurs_sans_stats.txt
```

Betclic Élite : `fetch_lnb_stats.py` est commun aux deux ligues, le reste avec `--league e1` (pas de `parse_proballers.py`) :

```sh
python3 scripts/fetch_roster.py --league e1
python3 scripts/fetch_calendar.py --league e1
python3 scripts/rating.py --league e1
python3 scripts/projection.py --league e1
python3 scripts/joueurs_sans_stats.py --league e1
```

Seule la page change ? `python3 scripts/build_page.py` (reconstruit les deux ligues).
