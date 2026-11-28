# basket-projections

[![CI](https://github.com/robin-lc/basket-projections/actions/workflows/push.yml/badge.svg)](https://github.com/robin-lc/basket-projections/actions/workflows/push.yml)

Notes des joueurs et projections de fin de saison pour la **Betclic Élite** et l'**Élite 2**, calculées uniquement à partir des données publiques de la LNB.

**Site : <https://robin-lc.github.io/basket-projections/>**

## Ce que fait le projet

- **Notes** : chaque joueur reçoit une note tirée de ses feuilles de match (Game Score ramené à 40 minutes), pondérée sur les saisons récentes et ajustée selon le niveau de la ligue où il a joué.
- **Projections** : la force d'une équipe est la somme des notes de sa rotation de 10 joueurs. La fin de saison est simulée 10 000 fois pour estimer les chances de play-offs, de play-in, de montée et de descente.
- **Absences** : un joueur qui ne joue pas 3 matchs de suite est considéré comme absent et sort de la rotation.

Rien n'est saisi à la main : effectifs, arrivées, départs et pigistes médicaux viennent des dates de licence de la LNB. La méthode complète, avec les paramètres de chaque ligue, est décrite sur la [page Méthode](https://robin-lc.github.io/basket-projections/#/methode) du site, qui fait référence.

## Démarrage rapide

Les données calculées sont commitées dans le dépôt : le site se lance sans faire tourner le moteur.

```sh
cd web
npm ci
npm run dev      # http://localhost:5173
```

Il faut Node ≥ 22.22.

## Organisation

Le projet a deux parties, reliées par des fichiers JSON :

```
engine/   moteur Python : récupère les données LNB, calcule notes et projections, publie les JSON
web/      site React (TypeScript) : lit ces JSON comme une base de données en lecture seule
```

```
engine/data/            données de travail du moteur
        │  export
        ▼
web/public/data/        JSON publiés : leagues.json, <ligue>/roster.json, <ligue>/teams.json
        │  fetch + validation zod (web/src/data/schema.ts)
        ▼
pages du site
```

Le format des JSON publiés est le contrat entre les deux parties. Si `engine/src/basket_engine/export.py` change ce format, il faut mettre à jour `web/src/data/schema.ts` en même temps. Un test du front (`npm test`) vérifie les vrais fichiers par rapport aux schémas.

## Moteur (`engine/`)

Python ≥ 3.12, sans dépendance à l'exécution (ruff, pyright et pytest pour le développement), géré avec [uv](https://docs.astral.sh/uv/). Une seule commande : `basket-engine <commande> [--league e1|e2]`. La ligue par défaut est `e2` (Élite 2) ; `e1` est la Betclic Élite.

```sh
cd engine
uv run basket-engine fetch-stats                 # stats LNB match par match de toutes les ligues (plusieurs minutes)
uv run basket-engine fetch-stats   --league e2   # ou seulement les matchs de la saison d'une ligue (moins d'une minute)
uv run basket-engine fetch-roster  --league e2   # effectifs
uv run basket-engine fetch-calendar --league e2  # calendrier
uv run basket-engine compute --league e2         # notes + projections, puis export pour le site
uv run basket-engine compute --league e1
```

- `compute` enchaîne `rate` (notes), `project` (projections) et `unrated` (liste des joueurs sans note). `rate` et `project` publient leurs JSON dans `web/public/data/`.
- `fetch-stats --league` ne rafraîchit que la ligue demandée. Les autres ligues et les Espoirs gardent leurs matchs de la dernière récupération complète : en relancer une sans `--league` de temps en temps, elles comptent dans les coefficients de ligue et dans la page Sources.
- `project` garde ses simulations dans `engine/data/*simulations_*.json` (non commité) : une journée dont rien n'a changé n'est pas simulée à nouveau. Supprimer le fichier suffit à tout recalculer.
- Pour republier les JSON sans rien recalculer : `uv run basket-engine export`.
- Les ligues sont décrites dans `src/basket_engine/league.py`, la saison en cours dans `src/basket_engine/season.py`.

Les modules, du calcul de base aux commandes :

| Module | Rôle |
| --- | --- |
| `boxscore.py` | totaux, stats par 40 minutes, Game Score |
| `matches.py` | matchs reconstruits à partir des feuilles de stats des joueurs |
| `rating.py` | notes des joueurs |
| `rotation.py` | absences, minutes de la rotation, force des équipes |
| `simulation.py` | simulation de la saison et départage des égalités (règlement LNB) |
| `projection.py` | calibration du modèle et une projection par journée |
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

React 19, TypeScript strict, Vite, React Router et zod. Le routage se fait par `#`, pour fonctionner sur GitHub Pages sans réécriture d'URL.

| Page        | Adresse         |
| ----------- | --------------- |
| Projections | `#/e1`          |
| Notes       | `#/e1/notes`    |
| Absences    | `#/e1/absences` |
| Sources     | `#/e1/sources`  |
| Méthode     | `#/methode`     |

Remplacer `e1` par `e2` pour l'Élite 2. La page Méthode est commune aux deux ligues.

## Contribuer

Les issues et les pull requests sont les bienvenues. Avant de proposer un changement, vérifier que tout passe :

```sh
cd engine && uv run ruff check && uv run ruff format --check && uv run pyright && uv run pytest
cd web && npm run check && npm run build
```

GitHub Actions a trois workflows (`.github/workflows/`) :

| Workflow | Quand | Ce qu'il fait |
| --- | --- | --- |
| `push.yml` | à chaque push et pull request | les vérifications ci-dessus, sans rien publier |
| `release.yml` | à chaque version (tag `v*.*.*`) | la release GitHub, puis le site sur GitHub Pages |
| `data.yml` | le dimanche soir, ou à la main | récupère les données LNB, recalcule les deux ligues, commite les données sur `main` et publie le site |

Le moteur ne tourne que dans `data.yml`, parce qu'il interroge l'API LNB pendant plusieurs minutes : les JSON qu'il publie sont commités.

Les messages de commit suivent les [Conventional Commits](https://www.conventionalcommits.org/fr/). [git-cliff](https://git-cliff.org) en tire le journal des changements (`cliff.toml`).

## Versions

Le moteur et le site partagent un seul numéro de version, qui suit le code et la méthode. Les mises à jour de données (`chore(data)`) n'en créent pas : elles sont mises en ligne chaque dimanche soir par `data.yml`, qu'on peut aussi lancer à la main (`gh workflow run data.yml`).

- **majeure** : la méthode change au point que les notes ou les projections ne sont plus comparables, ou le format des JSON publiés change ;
- **mineure** : une nouveauté ;
- **correctif** : une correction.

```sh
git cliff --unreleased                 # ce qui entrerait dans la prochaine version
scripts/release.sh minor               # aperçu (patch, minor ou major)
scripts/release.sh minor --execute     # publie la version
```

Le script met la version dans `engine/` et `web/`, régénère `CHANGELOG.md`, crée le commit et le tag `v<version>`, puis pousse. Le tag déclenche la publication de la release GitHub et celle du site (`.github/workflows/release.yml`). Il faut [git-cliff](https://git-cliff.org/docs/installation), uv et npm.

## Données

Les données viennent de l'API utilisée par le site [lnb.fr](https://www.lnb.fr), qui n'est pas documentée et peut changer sans préavis. Ce projet est indépendant : il n'est ni affilié à la Ligue Nationale de Basket, ni soutenu par elle.

## Licence

Le code est publié sous licence [MIT](LICENSE). Elle ne couvre pas les données de la LNB présentes dans le dépôt.
