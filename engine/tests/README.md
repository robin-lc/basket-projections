# Tests du moteur

```sh
uv run pytest                 # tout, sans réseau
uv run pytest --cov           # avec la couverture (lignes et branches)
uv run pytest --update-golden # réécrit tests/golden/ après un changement de méthode voulu
```

## Organisation

Un fichier de test par module du moteur (`test_rating.py` pour `rating.py`, etc.), plus :

| Fichier | Contenu |
| --- | --- |
| `conftest.py` | fixtures partagées : la ligue mini, ses sorties calculées une fois, la comparaison aux fichiers de référence |
| `factories.py` | constructeurs d'entrées à la main pour les tests unitaires (`LnbBuilder`, `player`, `roster`, `info`) |
| `test_golden.py` | non-régression de tout le calcul sur la ligue mini |
| `test_commands.py` | les commandes telles que la CLI les lance, fichiers en entrée et en sortie, dans un dossier temporaire |
| `test_fetch.py`, `test_lnb_api.py` | les commandes de récupération face à une fausse API LNB |

Deux sortes de données, pour deux usages :

- **`factories.py`** : quelques lignes écrites dans le test lui-même, pour qu'il montre le cas qu'il vérifie (un joueur absent, une égalité à trois...). À préférer pour toute nouvelle règle.
- **La ligue mini** (`data/mini/`) : une saison entière et fictive de 6 équipes, pour les tests de bout en bout. Elle est produite par `data/build_mini.py`, qui décrit ses cas particuliers, et commitée telle quelle.

## Fichiers de référence (`golden/`)

`golden/roster.json`, `golden/teams.json` et `golden/unrated.txt` sont les sorties attendues du moteur sur la ligue mini, à la décimale près. Ils ont été produits par le moteur d'avant sa réorganisation : ils garantissent qu'un refactor ne change aucun résultat.

Quand `test_golden.py` échoue :

- le changement ne devait rien changer aux résultats : c'est une régression, à corriger ;
- le changement de méthode est voulu : lancer `uv run pytest --update-golden`, relire le diff de `golden/` (il montre exactement ce que le changement déplace), et le commiter avec le code.

La ligue mini est vue au 20 octobre 2026 (`conftest.MINI_TODAY`), après sa 4e journée. Pour la modifier, changer `data/build_mini.py`, le relancer (`uv run python tests/data/build_mini.py`), puis mettre à jour les fichiers de référence.

## Sur les données réelles

`engine/data/` est commité : relancer `uv run basket-engine compute --league e1` puis `--league e2` sans avoir récupéré de nouvelles données ne doit modifier aucun fichier (`git status`), sauf changement de jour qui touche une licence. C'est la vérification à faire avant de fusionner un changement qui ne doit pas déplacer les résultats.
