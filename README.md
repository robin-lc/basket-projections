# Notes Élite 2 et Betclic Élite

Notes des joueurs et projections des équipes d'Élite 2 et de Betclic Élite. La méthode est décrite sur la page Méthode du site (commune aux deux ligues), qui fait référence.

Le projet a deux parties, reliées par des fichiers JSON :

```
engine/   moteur Python : récupère les données LNB, calcule notes et projections, publie les JSON
web/      site React (TypeScript) : lit ces JSON comme une base de données en lecture seule
```

```
engine/data/            données de travail du moteur (dont lnb_stats.json, 46 Mo)
        │  export
        ▼
web/public/data/        JSON publiés : leagues.json, <ligue>/roster.json, <ligue>/teams.json
        │  fetch + validation zod (web/src/data/schema.ts)
        ▼
pages du site
```

Le format des JSON publiés est le contrat entre les deux parties. Si `engine/src/basket_engine/export.py` change ce format, il faut mettre à jour `web/src/data/schema.ts` en même temps. Un test du front (`npm test`) vérifie les vrais fichiers par rapport aux schémas.

## Moteur (`engine/`)

Python ≥ 3.12, sans dépendance, géré avec [uv](https://docs.astral.sh/uv/). Une seule commande : `basket-engine <commande> [--league e1|e2]`. La ligue par défaut est `e2` (Élite 2) ; `e1` est la Betclic Élite. Les deux ligues reposent **uniquement sur les données LNB**.

```sh
cd engine
uv run basket-engine fetch-stats                 # stats LNB match par match (commun aux deux ligues)
uv run basket-engine fetch-roster  --league e2   # effectifs
uv run basket-engine fetch-calendar --league e2  # calendrier
uv run basket-engine compute --league e2         # notes + projections + joueurs sans note, puis export pour le site
uv run basket-engine compute --league e1
```

- `compute` enchaîne `rate` (notes), `project` (projections) et `unrated` (`data/*joueurs_sans_stats.txt`). `rate` et `project` publient leurs JSON dans `web/public/data/`.
- Pour republier les JSON sans rien recalculer : `uv run basket-engine export`.
- Les ligues sont décrites dans `src/basket_engine/league.py`.
- Rien ne se saisit à la main : les arrivées, départs et pigistes médicaux viennent des dates de licence de l'API LNB (`fetch-roster`), les absences des feuilles de match (3 matchs de suite sans jouer).

Qualité : `uv run ruff check`, `uv run ruff format`, `uv run basket-engine selftest`.

## Site (`web/`)

React 19, TypeScript 6 strict, Vite, React Router (routage par `#`, pour GitHub Pages), zod. Le lint est ESLint en `strictTypeChecked` + `stylisticTypeChecked`. Node ≥ 22.22.

```sh
cd web
npm ci
npm run dev      # http://localhost:5173
npm run check    # types + lint + format + tests
npm run build    # dist/
```

Pages d'une ligue : Projections (`#/e1`, page d'accueil), Notes (`#/e1/notes`), Absences (`#/e1/absences`), Sources (`#/e1/sources`) ; les anciennes adresses (`joueurs`, `donnees`, `absents`) redirigent. La page Méthode, commune aux deux ligues, est à `#/methode` : elle met côte à côte les paramètres propres à chaque ligue. La page Projections garde la journée et l'équipe choisies dans l'adresse (`?j=5&equipe=1874`).

## Publication

GitHub Actions vérifie les deux parties à chaque push (`.github/workflows/ci.yml`). Sur la branche par défaut, il construit le site et le publie sur GitHub Pages. Le moteur ne tourne pas en CI : on commite les JSON qu'il a publiés dans `web/public/data/`.
