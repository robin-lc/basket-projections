# Notation des joueurs d'Élite 2

Donner à chaque joueur d'Élite 2 (saison 2026/2027) une **note globale** et **4 sous-notes** (Tir, Création, Rebond, Défense), toutes entre 0 et 100.

Les notes sont **relatives à l'Élite 2** : 100 = meilleur joueur de la ligue, 0 = le plus faible, pas meilleur joueur du monde.

## 1. Données

Pour chaque joueur, par saison et par ligue :
`matchs, minutes, PTS, FGM, FGA, FTM, FTA, ORB, DRB, AST, STL, BLK, TOV, PF`

| Source | Contenu | État |
|---|---|---|
| API LNB `api-prod.lnb.fr` | Effectifs Élite 2 (`competition/getCompetitionTeams`, `teams/getRoster`) | ✅ en place (`fetch_elite2.py`) |
| API LNB | Stats **match par match** Betclic Élite / Élite 2 / Espoirs Élite / Espoirs Élite 2, saisons 2023/24 → 2026/27 (`altrstats/getPersonSeasonAdvanced`, POST) + parcours club par saison, NM1 comprise (`altrstats/getPersonCareer`, POST) | ✅ `fetch_lnb_stats.py` → `lnb_stats.json` |
| Proballers | Historique toutes ligues (NM1, étranger, NCAA) : pages « Totaux » enregistrées **à la main** dans `data/proballers/` | ✅ `parse_proballers.py` → `proballers_stats.json` |

### Données brutes

- `lnb_stats.json` : **toutes** les données LNB telles que l'API les renvoie (seules les URL de logos sont retirées) : chaque match de chaque joueur, toutes les colonnes (tirs à 2 et 3 points, lancers, rebonds offensifs et défensifs, +/-, évaluation…), plus le parcours club par saison. **Attention : l'API inverse `ro` et `rd`** (`ro` = rebonds défensifs, `rd` = offensifs ; part de `ro` à ~70 % sinon, et le box score de lnb.fr confirme) ; `rating.py` les remet dans le bon sens.
- Le tri (3 dernières saisons, colonnes utilisées) se fait **uniquement dans le calcul des notes**. Changer la règle de calcul ne demande donc pas de nouvelle récupération.

## 2. Stats de référence : Game Score sur 40 min

```
GS = PTS + 0.4·FGM − 0.7·FGA − 0.4·(FTA − FTM) + 0.7·ORB + 0.3·DRB
     + STL + 0.7·AST + 0.7·BLK − 0.4·PF − TOV
```

Toutes les stats sont converties **par 40 minutes** (`stat40 = stat / minutes × 40`).
On combine les **stats par 40 minutes** (étapes 3 à 5), puis on calcule GS40 et les sous-notes à partir du résultat.

## 3. Historique : 3 saisons précédentes

Pour chaque saison passée `s` (N-1, N-2, N-3) :

1. **Conversion de ligue** : `stat40_E2 = stat40 × coef[ligue]`
   (le même coefficient pour toutes les stats de volume, donc les pourcentages de réussite ne changent pas)
2. **Âge** : `× 1.05` par année d'écart si le joueur avait < 25 ans, `× 0.95` si > 31 ans
3. **Pondération** : `poids = 3 / 2 / 1` pour N-1 / N-2 / N-3

```
hist40      = Σ (poids × minutes × stat40_E2) / Σ (poids × minutes)
minutes_eff = Σ (poids / 3 × minutes × fiabilité_ligue)
```

`fiabilité_ligue` = 1 pour l'Élite 2 et les ligues au coefficient calibré, ½ sinon (coefficient provisoire : Espoirs, ligues Proballers).

Plusieurs ligues dans la même saison → une ligne par ligue, chacune convertie.

## 4. Référence (a priori)

Mélange de l'historique avec la moyenne du poste (postes 1 à 5, premier chiffre de `playing_position`, moyenne des joueurs d'Élite 2 de la saison N-1) :

```
prior40 = (hist40 × minutes_eff + moyenne_poste40 × K) / (minutes_eff + K)
```

Joueur sans historique → `prior40 = moyenne_poste40`.

## 5. Saison en cours

```
stat40_final = (stat40_2026 × minutes_2026 + prior40 × K) / (minutes_2026 + K)
fiabilite    = 1 − K² / ((minutes_2026 + K) × (minutes_eff + K))
```

`fiabilite` = part des données du joueur (historique + saison) dans `stat40_final`, le reste étant la moyenne du poste.

### Seuil de notation

Un joueur n'est **noté** que si `minutes_total = minutes_eff + minutes_2026 ≥ K` (250 min).

Pourquoi `K` : c'est le point où les stats du joueur pèsent autant que la moyenne de son poste. En dessous, la note décrirait surtout un « joueur moyen au même poste », pas le joueur lui-même. 250 min ≈ 10 matchs à 25 min, ou une demi-saison de remplaçant.

- Les minutes jouées dans une ligue au coefficient **non calibré** comptent **à moitié** dans `minutes_eff` (donc dans le seuil, le poids de l'historique et la fiabilité) : on ne sait pas convertir ces stats de façon fiable.
- Joueur non noté → `"rating": null`. Il est exclu du calcul des rangs et le sera jusqu'à atteindre le seuil (un nouvel arrivant sans historique : vers la 10e journée).
- Le même seuil vaut pour les 4 sous-notes.
- Sous `GS_MIN` (100 min) le joueur n'a pas non plus de GS40 (`"gs40": null`) : il ne figure pas dans le « top 10 estimé » des pages et de `joueurs_sans_stats.txt`. Entre 100 et 250 min il a un GS40 projeté sans note. `"fill"` garde l'estimation (moyenne du poste ou presque) pour compléter une rotation dans `projection.py`. Un joueur sans note et à 0 minute en Élite 2 cette saison (`"inactive"`, probablement espoir) n'entre pas dans la rotation ni dans le « top 10 estimé » ; il reste listé à 0 minute.

## 6. Notes

À partir des `stat40_final` :

| Note | Score brut |
|---|---|
| Globale | `GS40` |
| Tir | `PTS40 × TS% / TS%_moyen_E2`, avec `TS% = PTS / (2 × (FGA + 0.44·FTA))` |
| Création | `AST40 − 0.5 × TOV40` |
| Rebond | `0.7 × ORB40 + 0.3 × DRB40` |
| Défense | `STL40 + 0.7 × BLK40` |

Chaque score brut → rang (percentile `p` ∈ [0, 1]) parmi les joueurs **notés** de l'effectif Élite 2 →
`note = round(100 × p)`

Les notes sont donc réparties uniformément (autant de joueurs entre 40 et 50 qu'entre 90 et 100).

## 7. Coefficients de ligue

**Calcul** : pour les joueurs ayant joué ≥ 300 min en ligue A (saison N) puis ≥ 300 min en Élite 2 (saison N+1) :

```
coef[A] = Σ w × GS40_E2  /  Σ w × GS40_A      avec w = min(minutes en A, minutes en E2)
```

- On compte les transferts dans les deux sens (A → E2 et E2 → A) ; le rapport GS40_E2 / GS40_A estime le même coefficient.
- Moins de 15 transferts pour une ligue → on la range dans un **niveau** et on prend le coefficient de ce niveau.
- Biais connu : on change de ligue après une saison atypique (on monte après une bonne saison, on descend après une mauvaise). Pour une ligue plus forte (Betclic Élite), les deux sens **surestiment** le coefficient ; pour une ligue plus faible, ils le sous-estiment. On l'accepte en v1.
- Espoirs : trop peu de transferts d'une saison à l'autre. Les joueurs qui jouent Espoirs et Élite 2 la même saison donnent un coefficient ≈ 0.3, biaisé à la baisse (leader en Espoirs, fin de banc en pro) : non retenu, on garde les valeurs provisoires.

**Valeurs provisoires** : `leagues.json`, 69 ligues classées par force, avec l'Élite 2 = 1.00 (NBA 2.40, Liga Endesa 1.65, Betclic Élite 1.30, NM1 0.75, Espoirs Élite 0.65…). Ce sont des estimations fondées sur les classements Eurohoops 2025-26, German Basketball Analytics 2025 et les coefficients FIBA BCL. Chaque coefficient est remplacé par le calcul dès que la ligue compte assez de transferts. `rating.py` y lit les valeurs des ligues LNB.

## 8. Paramètres

| Nom | Valeur | Rôle |
|---|---|---|
| `K` | 250 min | poids de la référence (étapes 4 et 5) et seuil de notation |
| `poids` | 3 / 2 / 1 | poids des saisons N-1 / N-2 / N-3 |
| âge | ×1.05 < 25 ans, ×0.95 > 31 ans | progression / déclin |
| seuil calibrage | 300 min, 15 transferts | calcul des coefficients de ligue |

## 9. Sortie

Ajout d'un champ `rating` à chaque joueur de `elite2_2026.json` :

```json
"rating": { "global": 78, "tir": 85, "creation": 62, "rebond": 55, "defense": 70,
            "minutes_2026": 312, "fiabilite": 0.56 }
```

Joueur sous le seuil : `"rating": null`.

## 10. Validation

- **Vérification à l'œil** : le MVP et le 5 majeur d'Élite 2 2025/2026 doivent être dans le top 15 des notes globales.
- **Test sur le passé** : prédire le GS40 2025/2026 à partir des saisons 2022 à 2025, mesurer l'écart moyen, et ajuster `K`, les `poids` et l'âge pour le réduire.

## Points ouverts

- **Proballers** : son `robots.txt` interdit les robots d'IA et Cloudflare bloque les navigateurs automatisés. On ne contourne pas ces protections. Les pages « Totaux » sont enregistrées à la main (Firefox, « Page web, HTML uniquement ») ; `parse_proballers.py` les lit, en ignorant les ligues déjà couvertes par la LNB. Les coefficients de `leagues.json` (codes Proballers `PAYS-niveau`) ne sont pas calibrés : ces minutes comptent à moitié pour le seuil.
- **NM1** : `competitions.ffbb.com` est aussi derrière un anti-robots (Bunny Shield), et `www.ffbb.com` ne publie pas de stats par joueur. Pas de source NM1 en v1.
- **Joueurs sans historique** (ni LNB, ni page Proballers) : pas notés avant d'avoir joué 250 min en 2026/2027.
- **Défense** : les stats de base la mesurent mal. On pourra ajouter le +/- s'il est disponible dans `getPerformancePersonV2`.

## Hors v1

Correction par le rythme de jeu de l'équipe, stats avancées (USG%, on/off), notes séparées par poste.
