# Contribuer

Les issues et les pull requests sont les bienvenues. Ce document décrit l'organisation du code, les commandes du moteur et du site, les tests et la publication des versions. Pour une présentation du projet, voir le [README](README.md).

## Démarrage rapide

Les données calculées sont commitées dans le dépôt : le site se lance sans faire tourner le moteur.

```sh
cd web
npm ci
npm run dev      # http://localhost:5173/basket-projections/
```

Il faut Node (version minimale : `engines` de `web/package.json`).

## Organisation

Le projet a deux parties, reliées par des fichiers JSON :

| Dossier | Rôle |
| --- | --- |
| `engine/` | moteur Python : récupère les données LNB, calcule les notes et les projections, publie les JSON |
| `web/` | site React : lit ces JSON comme une base de données en lecture seule |

Le chemin des données, de l'API LNB jusqu'aux pages :

```mermaid
flowchart TD
    api(["API LNB"])
    config["league.py<br/>ligues suivies"]

    subgraph engine["engine/data/ : fichiers de travail du moteur"]
        stats["lnb/ : feuilles de match<br/>de toutes les ligues, un fichier par saison"]
        roster["effectif de la ligue<br/>+ notes des joueurs"]
        calendar["calendrier de la ligue"]
        teams["projections de la ligue"]
        elo["classement Elo de la ligue"]
    end

    subgraph public["web/public/data/ : JSON publiés et commités"]
        leagues["leagues.json"]
        published["e1/ et e2/ :<br/>roster.json, teams.json, elo.json<br/>+ un dossier par saison terminée"]
    end

    pages(["pages du site"])

    api -- fetch-stats --> stats
    api -- fetch-roster --> roster
    api -- fetch-calendar --> calendar
    stats -- rate --> roster
    stats -- project --> teams
    roster -- project --> teams
    calendar -- project --> teams
    stats -- elo --> elo
    calendar -- elo --> elo
    roster -- export --> published
    teams -- export --> published
    elo -- export --> published
    config -- export --> leagues
    published -- "chargement + validation zod" --> pages
    leagues -- "chargement + validation zod" --> pages
```

Les commandes `fetch-*` sont les seules à interroger le réseau. `compute` enchaîne `rate`, `project`, `elo` (classement Elo, à partir des seuls résultats) et `unrated` (liste des joueurs sans note) ; `rate`, `project` et `elo` publient leur JSON à la fin. Les feuilles de match (`engine/data/lnb/`) ne sont pas publiées : elles pèsent plusieurs dizaines de Mo et le site n'en a pas besoin. Elles sont rangées par saison sportive (`2025-2026.json`...), pas par année civile, plus `players.json` pour l'identité et la carrière des joueurs. Le fichier d'une saison terminée n'est plus jamais réécrit : une mise à jour ne touche que celui de la saison en cours.

Le format des JSON publiés est le contrat entre les deux parties. Si `engine/src/basket_engine/export.py` change ce format, il faut mettre à jour `web/src/data/schema.ts` en même temps. Un test du front (`npm test`) vérifie les vrais fichiers par rapport aux schémas.

Les masses salariales sont la seule donnée saisie à la main : chaque mois d'octobre, recopier dans `web/src/data/payroll.ts` celles du document « Budgets et masses salariales prévisionnels » de la LNB. D'ici là, les colonnes « Masse salariale » n'apparaissent pas pour la nouvelle saison.

## Moteur (`engine/`)

Python (version minimale : `requires-python` de `engine/pyproject.toml`), sans dépendance à l'exécution (ruff, pyright et pytest pour le développement), géré avec [uv](https://docs.astral.sh/uv/). Une seule commande : `basket-engine <commande> [--league e1|e2]`. La ligue par défaut est `e2` (Élite 2) ; `e1` est la Betclic Élite.

```sh
cd engine
uv run basket-engine fetch-stats                 # stats LNB match par match de toutes les ligues (plusieurs minutes)
uv run basket-engine fetch-stats   --league e2   # ou seulement les matchs de la saison d'une ligue (moins d'une minute)
uv run basket-engine fetch-roster  --league e2   # effectifs
uv run basket-engine fetch-calendar --league e2  # calendrier
uv run basket-engine compute --league e2         # notes + projections, puis export pour le site
uv run basket-engine compute --league e1
```

- `compute` enchaîne `rate` (notes), `project` (projections), `elo` (classement Elo) et `unrated` (liste des joueurs sans note). `rate`, `project` et `elo` publient leurs JSON dans `web/public/data/`.
- `fetch-stats --league` ne rafraîchit que la ligue demandée. Les autres ligues et les Espoirs gardent leurs matchs de la dernière récupération complète : en relancer une sans `--league` de temps en temps, elles comptent dans les coefficients de ligue et dans la page Sources.
- `project` garde ses simulations dans `engine/data/*simulations_*.json` (non commité) : une journée dont rien n'a changé n'est pas simulée à nouveau. Supprimer le fichier suffit à tout recalculer.
- Pour republier les JSON sans rien recalculer : `uv run basket-engine export`.
- `--season 2025` rejoue une saison terminée (2025/26) au lieu de la saison en cours : `fetch-calendar` récupère son calendrier, `compute` enchaîne `rate`, `project` et `elo`. Son effectif vient des feuilles de match, il n'y a donc pas de `fetch-roster`. Seules les saisons sur lesquelles le modèle est réglé peuvent l'être (il faut la saison d'avant pour noter les joueurs).

```sh
uv run basket-engine fetch-calendar --league e1 --season 2025
uv run basket-engine compute --league e1 --season 2025   # une dizaine de minutes
```

Les saisons terminées ne sont pas recalculées par `data.yml` : rien de ce qui se joue aujourd'hui ne les change. Les relancer à la main après un changement de méthode, ou quand une saison se termine.
- Les ligues sont décrites dans `src/basket_engine/league.py`, la saison en cours dans `src/basket_engine/season.py`.

Les modules, du calcul de base aux commandes :

| Module | Rôle |
| --- | --- |
| `boxscore.py` | totaux, stats par 40 minutes, Game Score |
| `lnb_stats.py` | lecture et écriture des feuilles de match, un fichier par saison |
| `matches.py` | matchs reconstruits à partir des feuilles de stats des joueurs |
| `rating.py` | notes des joueurs |
| `rotation.py` | absences, minutes de la rotation, force des équipes |
| `simulation.py` | simulation de la saison et départage des égalités (règlement LNB) |
| `backtest.py` | saisons passées rejouées journée par journée : modèle de match, correction par les résultats, score de Brier |
| `projection.py` | une projection par journée |
| `elo.py` | classement Elo des équipes à partir des seuls résultats, comme point de comparaison des projections |
| `past.py` | une saison terminée rejouée : mêmes fichiers que la saison en cours, avec ce qu'on savait alors |
| `simulation_cache.py` | simulations gardées d'une projection à la suivante |
| `unrated.py`, `export.py` | liste des joueurs sans note, publication des JSON |
| `fetch/` | récupération des données LNB : `stats.py`, `roster.py` et `calendar.py` (une commande chacun), `lnb_api.py` (client de l'API) |

### Tests

```sh
cd engine
uv run pytest                    # toute la suite, quelques secondes, sans réseau
uv run pytest --cov              # avec la couverture
uv run pytest tests/test_rotation.py -k absent
```

Les tests n'appellent jamais l'API LNB. Ils s'appuient sur une ligue fictive de 6 équipes (`tests/data/mini/`) qui réunit les cas particuliers : joueur transféré, absences, joker médical, licence terminée, match reporté ou avancé. `tests/golden/` contient les notes et les projections attendues pour cette ligue : tout écart fait échouer `test_golden.py`. Après un changement de méthode voulu, `uv run pytest --update-golden` les réécrit ; le diff montre alors ce que le changement déplace. Détails dans `engine/tests/README.md`.

## Site (`web/`)

React, TypeScript strict, Vite, React Router et zod. Chaque page a sa propre adresse : le build (`vite.config.ts`) écrit un fichier HTML par page, avec son titre, sa description et son adresse canonique, plus `sitemap.xml` et un `404.html` qui renvoie toute autre adresse vers l'application (GitHub Pages ne réécrit pas les URL). Titres et descriptions : `web/src/app/seo.ts`. Le site est construit pour `https://robin-lc.github.io/basket-projections/` : une autre adresse se donne par `SITE_URL` au build.

| Page        | Adresse          |
| ----------- | ---------------- |
| Projections | `/e1`            |
| Elo         | `/e1/elo`        |
| Pronostics  | `/e1/pronostics` |
| Notes       | `/e1/notes`      |
| Absences    | `/e1/absences`   |
| Sources     | `/e1/sources`    |
| Méthode     | `/methode`       |

Remplacer `e1` par `e2` pour l'Élite 2. Chaque club a sa page, Projections avec sa fiche : `/e1/equipe/le-mans`. Sur Elo, l'équipe choisie est dans `?equipe=le-mans`. La page Méthode est commune aux deux ligues.

Une saison terminée a les mêmes pages sous son année de début, sauf Sources : `/e1/2025`, `/e1/2025/elo`... Ses fichiers sont dans `web/public/data/e1/2025/`, et `leagues.json` liste les saisons publiées de chaque ligue.

## Vérifications et CI

Avant de proposer un changement, vérifier que tout passe :

```sh
cd engine && uv run ruff check && uv run ruff format --check && uv run pyright && uv run pytest
cd web && npm run check && npm run build
```

GitHub Actions a trois workflows (`.github/workflows/`) :

| Workflow | Quand | Ce qu'il fait |
| --- | --- | --- |
| `push.yml` | à chaque push et pull request | les vérifications ci-dessus, puis le site sur GitHub Pages pour un push sur `main` |
| `release.yml` | à chaque version (tag `v*.*.*`) | la release GitHub |
| `data.yml` | à la main | récupère les données LNB, recalcule les deux ligues, commite les données sur `main` et publie le site |

Le moteur ne tourne que dans `data.yml`, parce qu'il interroge l'API LNB pendant plusieurs minutes : les JSON qu'il publie sont commités.

Les messages de commit suivent les [Conventional Commits](https://www.conventionalcommits.org/fr/). [git-cliff](https://git-cliff.org) en tire le journal des changements (`cliff.toml`).

## Versions

Le moteur et le site partagent un seul numéro de version, qui suit le code et la méthode. Les mises à jour de données (`chore(data)`) n'en créent pas : elles sont mises en ligne par `data.yml`, à lancer à la main (`gh workflow run data.yml`).

- **majeure** : la méthode change au point que les notes ou les projections ne sont plus comparables, ou le format des JSON publiés change ;
- **mineure** : une nouveauté ;
- **correctif** : une correction.

```sh
git cliff --unreleased                 # ce qui entrerait dans la prochaine version
scripts/release.sh minor               # aperçu (patch, minor ou major)
scripts/release.sh minor --execute     # publie la version
```

Le script met la version dans `engine/` et `web/`, régénère `CHANGELOG.md`, crée le commit et le tag `v<version>`, puis pousse. Le tag déclenche la publication de la release GitHub et celle du site (`.github/workflows/release.yml`). Il faut [git-cliff](https://git-cliff.org/docs/installation), uv et npm.
