# basket-projections

[![CI](https://github.com/robin-lc/basket-projections/actions/workflows/push.yml/badge.svg)](https://github.com/robin-lc/basket-projections/actions/workflows/push.yml)

Qui va finir en play-offs, qui risque de descendre ? Ce projet note chaque joueur de **Betclic Élite** et d'**Élite 2** et en tire les chances de chaque équipe pour la fin de saison, uniquement à partir des statistiques publiques de la LNB.

**Site : <https://robin-lc.github.io/basket-projections/>**

## Sur le site

- **Projections** : le classement attendu en fin de saison, avec pour chaque équipe ses chances de play-offs, de play-in, de montée ou de descente, et les matchs qui pèsent le plus sur sa saison. On peut revenir à n'importe quelle journée pour voir comment les projections ont évolué.
- **Elo** : un classement tiré des seuls résultats, sans regarder les joueurs, pour le comparer aux projections.
- **Pronostics** : les chances de victoire de chaque match de la prochaine journée, selon le modèle Scout et selon l'Elo, puis lequel des deux prévoit le mieux.
- **Notes** : tous les joueurs de la ligue, notés de 0 à 100, au global et par domaine (tir, création, rebond, défense).
- **Absences** : les joueurs absents depuis plusieurs matchs et l'effet de leur absence sur leur équipe.
- **Sources** : la quantité de données derrière chaque note, pour savoir lesquelles sont solides.
- **Méthode** : le détail des calculs et des paramètres, en français.

Les saisons 2024/25 et 2025/26 se consultent aussi, rejouées journée par journée avec ce qu'on savait à l'époque.

## Comment ça marche

Les projections viennent de **Scout**, notre modèle. Comme un recruteur, il juge les joueurs un par un pour en déduire la force de leur équipe, là où l'Elo ne regarde que les résultats.

1. **Noter les joueurs.** Chaque joueur est jugé sur ses feuilles de match des quatre dernières saisons, les plus récentes comptant davantage. Une saison jouée dans une ligue plus forte ou plus faible est ajustée en conséquence. Un joueur qui a peu joué reste proche de la moyenne de son poste, le temps que ses matchs parlent pour lui.
2. **Estimer la force des équipes.** Les dix meilleurs joueurs disponibles d'une équipe se partagent les minutes. Un joueur qui n'a pas joué trois matchs de suite est compté comme absent jusqu'à son retour. Les résultats de la saison corrigent ensuite cette force : une équipe qui gagne plus largement que ses joueurs ne le laissaient prévoir est revue à la hausse.
3. **Simuler la fin de saison.** Les matchs restants sont joués 10 000 fois, en tenant compte de l'avantage du terrain, de la marge d'erreur sur la force de chaque équipe et des règles de départage de la LNB. Scout est réglé sur les saisons passées, rejouées journée par journée. Les chances affichées sont la part des simulations où chaque scénario se produit.

Rien de ce qui sert aux calculs n'est saisi à la main : effectifs, transferts et pigistes médicaux viennent des licences enregistrées par la LNB. Seules les masses salariales, affichées pour comparaison, sont recopiées du document que la LNB publie chaque automne.

## Lancer le site en local

Les données calculées sont dans le dépôt : il suffit de Node.

```sh
cd web
npm ci
npm run dev      # http://localhost:5173/basket-projections/
```

Pour recalculer les notes et les projections, faire tourner les tests ou publier une version, voir [CONTRIBUTING.md](CONTRIBUTING.md).

## Données

Les données viennent de l'API utilisée par le site [lnb.fr](https://www.lnb.fr), qui n'est pas documentée et peut changer sans préavis. Ce projet est indépendant : il n'est ni affilié à la Ligue Nationale de Basket, ni soutenu par elle.

## Licence

Le code est publié sous licence [MIT](LICENSE). Elle ne couvre pas les données de la LNB présentes dans le dépôt.
