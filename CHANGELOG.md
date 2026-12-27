# Changelog

All notable changes to this project are listed here.

## 1.7.0 - 2026-12-27

### ⛰️ Features

- _(web)_ Page dédiée aux pronostics, retirés de Projections et d'Elo ([ce7780d](https://github.com/robin-lc/basket-projections/commit/ce7780df37db674432ef12aa3b80889bb806788a))
- _(engine)_ Publier les points Elo gagnés à chaque match ([3d79645](https://github.com/robin-lc/basket-projections/commit/3d79645999aeb12f0fe08c5637a35dd55071aeda))
- _(web)_ Saison match par match et évolution des équipes sur la page Elo ([ea4ccd1](https://github.com/robin-lc/basket-projections/commit/ea4ccd130955809c6de3d1f7a8fbe5f2802a4ebe))
- _(web)_ Nommer le modèle Scout ([8ac499d](https://github.com/robin-lc/basket-projections/commit/8ac499dbef9bd3808bb414c66fadfc4200a3e459))
- _(web)_ Masse salariale et écart au classement projeté sur la page Projections ([0c6d7f1](https://github.com/robin-lc/basket-projections/commit/0c6d7f11395ca46353a22f52239ccd9091dc2f43))
- _(web)_ Switch pour changer de ligue ([778b409](https://github.com/robin-lc/basket-projections/commit/778b409577c8840ae36b38f96f66f9d19290fa1f))
## 1.6.0 - 2026-12-27

### 🐛 Fixes

- _(engine)_ Absences et départs des joueurs transférés comptés par club ([cc24dc6](https://github.com/robin-lc/basket-projections/commit/cc24dc66a38269e8b13c8639b9b186f2f788980b))

### 📦 Build and dependencies

- _(web)_ Remplacer ESLint par Oxlint ([0c3480d](https://github.com/robin-lc/basket-projections/commit/0c3480de5809990b7033f5285c3d2e98d080ef8a))
- _(web)_ Passer à TypeScript 7.1 ([e28bc3d](https://github.com/robin-lc/basket-projections/commit/e28bc3d0bcee63fd798ff947fb4e4dab5e2e5b93))
- _(web)_ Mettre à jour les dépendances ([56cdf23](https://github.com/robin-lc/basket-projections/commit/56cdf2307bac8e6e811812639540911d2fb4a802))

### 🧪 Tests

- _(engine)_ Accélérer la suite de tests ([2423f36](https://github.com/robin-lc/basket-projections/commit/2423f36a2f89923cca43725c031f6282529045b4))

### 🤖 CI

- Publier le site à chaque push sur main ([6de848c](https://github.com/robin-lc/basket-projections/commit/6de848c39396ebc788d755f03e524d55d6181f3e))
- Passer à Node 26 ([17aa6ba](https://github.com/robin-lc/basket-projections/commit/17aa6ba98ba6f648c0791312402af0bb1688a74b))
## 1.5.0 - 2026-11-29

### ⛰️ Features

- _(web)_ Version mobile (onglets en bas, cartes, infobulles au toucher) ([ae4b74c](https://github.com/robin-lc/basket-projections/commit/ae4b74c8afd374520eb6469823c21e2f0ef00bfe))
- _(web)_ Thème sombre, choix système / clair / sombre dans le menu ([0c088e4](https://github.com/robin-lc/basket-projections/commit/0c088e41bf28ae7dfdd61f1a61f32a73c5058f0d))
- _(web)_ Formules de la page Méthode en MathML ([2eb1f1c](https://github.com/robin-lc/basket-projections/commit/2eb1f1c7bd5228ab81950842f70e3e61cfd6c776))
- _(web)_ Schéma de la vue d'ensemble en deux colonnes, joueurs et équipes ([276d63a](https://github.com/robin-lc/basket-projections/commit/276d63a049caf0df64afb53a4f666b2b5d3d1cf3))
## 1.4.0 - 2026-11-29

### ⛰️ Features

- _(engine)_ Saisons terminées rejouées avec --season ([6372776](https://github.com/robin-lc/basket-projections/commit/63727760c6a6b4d4ce46b4731ff6df928dc65305))
- _(web)_ Saisons passées consultables depuis le menu ([308c478](https://github.com/robin-lc/basket-projections/commit/308c478f11b32b6f982565441736ff1db17fce3a))
- _(web)_ Ligue et saison en tête du menu, saison terminée en pastille ([3384141](https://github.com/robin-lc/basket-projections/commit/33841411c04e26d7ef667224683fe8f5173af809))
- _(web)_ En-têtes de page compacts, tableaux à la hauteur de la fenêtre ([a4ed410](https://github.com/robin-lc/basket-projections/commit/a4ed4101300d08705814f81c50ce4f52ecba6308))
- _(web)_ Changements de rang dans le classement Elo ([94d35ca](https://github.com/robin-lc/basket-projections/commit/94d35cab0496010576ff07839ca03b79e77ca388))
- _(web)_ Lien vers le dépôt GitHub dans le menu ([430729e](https://github.com/robin-lc/basket-projections/commit/430729e0ee97c722b5abe10863d007a5864bfbfa))
- _(web)_ Fiche équipe titrée par son nom, sans sélecteur ([4985c06](https://github.com/robin-lc/basket-projections/commit/4985c060fbc505fde807adb8dc03b6399231881b))
- _(web)_ [**breaking**] Une adresse et une page HTML par page, pages par club, sitemap ([ec97aef](https://github.com/robin-lc/basket-projections/commit/ec97aef92c5801cd9f74befbb28e4234fa909516))

### 🐛 Fixes

- _(web)_ Matchs décisifs d'une saison terminée ([1cacfc4](https://github.com/robin-lc/basket-projections/commit/1cacfc40b6f8125d0eaddffae1de9623e80036d3))
- _(web)_ Sélecteur de journée en curseur, lisible sur une saison entière ([bcd954a](https://github.com/robin-lc/basket-projections/commit/bcd954affd18f31cd25c0aec82f33e71a0044bef))
- _(web)_ Curseur de journée dessiné à la main, sans défaut en bout de piste ([dbeafb1](https://github.com/robin-lc/basket-projections/commit/dbeafb17438e5b85532901484a35ed642c1f4cbf))
- _(web)_ Clé unique des joueurs transférés sur la page Sources ([aa01589](https://github.com/robin-lc/basket-projections/commit/aa01589f044a53237d81e7dcd9e4d892d802a5b6))

### 🚜 Refactoring

- [**breaking**] Clé minutes_2026 renommée en minutes_season dans les JSON publiés ([9477fa0](https://github.com/robin-lc/basket-projections/commit/9477fa046b49f2ed0a7757ed843e585a623a85e9))
- _(engine)_ Feuilles de match stockées par saison sportive ([547b7df](https://github.com/robin-lc/basket-projections/commit/547b7dfe9e6f83bd6ec504da440cec28edb433c3))

### 📚 Documentation

- _(web)_ Saisons passées dans la page Méthode ([269a6ee](https://github.com/robin-lc/basket-projections/commit/269a6ee0af5d9d8d6cd15e278796637f2d831bbf))
- Saisons passées dans le README et le guide de contribution ([5abc7e7](https://github.com/robin-lc/basket-projections/commit/5abc7e74a274a953daa1beb8b8a8e7eecb544d71))
- Stockage des feuilles de match par saison ([9ff5ec5](https://github.com/robin-lc/basket-projections/commit/9ff5ec5e8b56d2e5c04bb19fd16a77a0d1557296))
## 1.3.0 - 2026-11-29

### ⛰️ Features

- _(engine)_ Classement Elo des équipes à partir des seuls résultats ([3af14e5](https://github.com/robin-lc/basket-projections/commit/3af14e5cbcdd564673d45a2c4fb12b6056991d76))
- _(web)_ Page Elo comparée aux projections ([43d55a2](https://github.com/robin-lc/basket-projections/commit/43d55a26fab4faf56649ebc94038a33a41724866))
- _(web)_ Journée conservée d'un onglet à l'autre dans une même ligue ([d94706a](https://github.com/robin-lc/basket-projections/commit/d94706a3f95fe0b9319d986786f8a6ee1986e584))
- _(web)_ Colonne « Modèle par force » avec l'écart à l'Elo entre parenthèses ([901621e](https://github.com/robin-lc/basket-projections/commit/901621edba9094f6feb7d0c7eeb830473cf9ebf1))

### 📚 Documentation

- _(web)_ Classement Elo dans la page Méthode ([b0089ac](https://github.com/robin-lc/basket-projections/commit/b0089ac513dbb1a23b9ccac9db4b1319eb3efb77))
- Classement Elo dans le README et le guide de contribution ([1860f8d](https://github.com/robin-lc/basket-projections/commit/1860f8d9b611ce5caa05ada50bc28612773a7354))

### 🤖 CI

- Mise à jour automatique des données du dimanche soir désactivée ([531fcde](https://github.com/robin-lc/basket-projections/commit/531fcde7c888b1eca1ee0cfb505454f2ff5890b4))
## 1.2.0 - 2026-11-29

### ⛰️ Features

- _(web)_ Fiche équipe juste sous le classement projeté ([9989bc2](https://github.com/robin-lc/basket-projections/commit/9989bc24dad66dcdd2d15700c5ac49eb0b558ce0))
- _(web)_ Sélecteur de journées à droite du titre ([dee3171](https://github.com/robin-lc/basket-projections/commit/dee31710a15292013910e089ec1de0a2d8d6dd30))
- _(web)_ Graphique d'évolution des probabilités à la place des tuiles de la fiche équipe ([8bb054e](https://github.com/robin-lc/basket-projections/commit/8bb054e9a76ca2b9357b636bc6422d7687a51060))
- _(web)_ Classement final probable en bandes empilées dans la fiche équipe ([ab57cc4](https://github.com/robin-lc/basket-projections/commit/ab57cc4740294b5fb843e79c2b61228e7af854e0))
- _(engine)_ [**breaking**] Modèle réglé sur les saisons rejouées, correction par les résultats et marge d'erreur sur la force ([409c33f](https://github.com/robin-lc/basket-projections/commit/409c33fa09745dfc8654b741ffdf913ae255af71))
- _(web)_ Correction par les résultats et score de Brier dans la page Méthode ([6357663](https://github.com/robin-lc/basket-projections/commit/6357663e04e4469aab01bf02f42bb928b39f5c51))
- _(engine)_ Poids des résultats réglé sur toutes les ligues réunies ([5b5bd10](https://github.com/robin-lc/basket-projections/commit/5b5bd1099dcb31b16e0f7e3af62c76d71fae1a41))

### 🐛 Fixes

- _(engine)_ Erreurs de typage relevées par pyright corrigées ([3e38794](https://github.com/robin-lc/basket-projections/commit/3e387946dd66ba07828dac758e4025aac9d4e261))

### 🚜 Refactoring

- Commentaires qui paraphrasent le code retirés, préfixe ponytail supprimé ([8f24717](https://github.com/robin-lc/basket-projections/commit/8f24717c8c4f1a632cf068587ccaf6a719d132e2))
- _(engine)_ Types explicites à la place des commentaires de type ([83532f5](https://github.com/robin-lc/basket-projections/commit/83532f55ce810991a1347622b9413b9cde8dba6d))
- _(engine)_ Saison en paramètre des notes, de la rotation et de la calibration ([1a316d2](https://github.com/robin-lc/basket-projections/commit/1a316d2a434a399695ccecefb8a508958daf50ca))
- Plafond d'écart et nombre de saisons rejouées lus dans les données par la page Méthode ([5d996dc](https://github.com/robin-lc/basket-projections/commit/5d996dcc28f9cc92a0899731ac90a0f762bdb22a))

### 📦 Build and dependencies

- _(engine)_ Pyright vérifie les types en local et en CI ([f744567](https://github.com/robin-lc/basket-projections/commit/f7445679b2a22b19f6ce050e2a869137cc750019))

### 📚 Documentation

- README simplifié pour les lecteurs, détails techniques dans CONTRIBUTING.md ([4d3a5db](https://github.com/robin-lc/basket-projections/commit/4d3a5db222e9a156842620c912297d4fbd2f5391))
- _(web)_ Poids des résultats commun aux ligues dans la page Méthode ([78f186e](https://github.com/robin-lc/basket-projections/commit/78f186ea3fe80e5e7b6c558cff800ce01d7d7053))

### 🧪 Tests

- _(engine)_ Tests typés et vérifiés par pyright ([41fc7dc](https://github.com/robin-lc/basket-projections/commit/41fc7dcb9b4d8931ca5270555e7492b19ccf1f16))
## 1.1.0 - 2026-11-28

### ⛰️ Features

- _(fetch)_ Fetch-stats --league ne rafraîchit que la ligue demandée, effectifs en parallèle ([4109105](https://github.com/robin-lc/basket-projections/commit/410910568af4bbc291e77cd1b834ed9be1dfeb46))
- _(projection)_ Coefficients de ligue calculés à la date de chaque journée ([5a1d1e4](https://github.com/robin-lc/basket-projections/commit/5a1d1e47d6780c6f7662b3aebe3b2ad96023c0af))

### ⚡ Performance

- _(projection)_ Simulations gardées tant que leurs entrées ne changent pas ([b772803](https://github.com/robin-lc/basket-projections/commit/b772803119a40f2d88af944c20c4ca8658ac85f6))

### 🚜 Refactoring

- _(engine)_ [**breaking**] Ligue passée en paramètre, modules découpés ([6d48de0](https://github.com/robin-lc/basket-projections/commit/6d48de033420273314e06c61c092ee1d0fb9b0bf))
- _(engine)_ Modules de récupération regroupés dans fetch/ ([6da6983](https://github.com/robin-lc/basket-projections/commit/6da6983812dab2f55d99d60bf178248e8125340d))

### 📚 Documentation

- Consignes pour les agents (AGENTS.md) ([6d13992](https://github.com/robin-lc/basket-projections/commit/6d13992765da65b4f1f4950ba85779ccd5a1f7e8))
- _(readme)_ Modules et tests du moteur ([c0a9040](https://github.com/robin-lc/basket-projections/commit/c0a90405d382befeac13bf91222582071b3454f3))
- _(readme)_ Fetch-stats --league et cache des simulations ([ae30dd0](https://github.com/robin-lc/basket-projections/commit/ae30dd0d41107a0d982fbb36c5f610b60d2798bd))
- _(readme)_ Les trois workflows GitHub Actions ([2120c83](https://github.com/robin-lc/basket-projections/commit/2120c83af47c96600bbcdadb0276c716f394ee04))

### 🧪 Tests

- _(engine)_ Suite pytest, ligue mini et fichiers de référence ([b0f261a](https://github.com/robin-lc/basket-projections/commit/b0f261ab8b407f2ddb50575383fb9c05c9ed1c27))

### 🤖 CI

- Pytest à la place de selftest ([0fe8a21](https://github.com/robin-lc/basket-projections/commit/0fe8a21b731e5cbb017311b63cd6ba94457af7e2))
- Site publié à chaque version, ci.yml renommé en push.yml ([a7e6e55](https://github.com/robin-lc/basket-projections/commit/a7e6e55c6757cce3fcca5e5aab6731e85944d00f))
- _(data)_ Mise à jour et publication des données le dimanche soir ([21800af](https://github.com/robin-lc/basket-projections/commit/21800af2a34b37bba564a59f1b5b4b0ceca4278b))
## 1.0.0 - 2026-11-28

### ⛰️ Features

- Notes et projections Élite 2 2026/2027 ([11a6f6d](https://github.com/robin-lc/basket-projections/commit/11a6f6d6ac0ea9239a51446f5b193130478ed107))
- _(equipes)_ Historique par journée avec notes recalculées ([965e6f5](https://github.com/robin-lc/basket-projections/commit/965e6f5a9cd34ab9a0fd509252acd6c392dc7881))
- _(equipes)_ Exclusion manuelle de joueurs via absents.txt ([c4efa72](https://github.com/robin-lc/basket-projections/commit/c4efa72c8a6c52cf98efe791994c9ac3d5f2b5b1))
- _(equipes)_ Probabilités play-off (top 6), play-in (top 10) et relégation ([5c58889](https://github.com/robin-lc/basket-projections/commit/5c588898aec8edbf939a95bf7cf2be942bcf2099))
- _(absents)_ Onglet des absents longue durée avec raison et dates ([be405bc](https://github.com/robin-lc/basket-projections/commit/be405bce3c62464d0694fd7799cd6072a91c0837))
- _(methode)_ Onglet détaillant les calculs ([ebf58a5](https://github.com/robin-lc/basket-projections/commit/ebf58a574e7050d765ade83285dab17d7cab8ac8))
- _(donnees)_ Colonne Source (LNB, Proballers) et colonne Équipe plus étroite ([f8b585f](https://github.com/robin-lc/basket-projections/commit/f8b585fc4b3032cbd2aa9981829142caf98bdd97))
- _(equipes)_ Tris sur le tableau et tendance de rang par journée ([f1889d1](https://github.com/robin-lc/basket-projections/commit/f1889d13a545a9a21887998aa1989a8aacc3ffbe))
- _(equipes)_ Colorer les 10 de la rotation (vert noté, rouge non noté) ([39caac6](https://github.com/robin-lc/basket-projections/commit/39caac6566ab81a87b1836f0ae0a907f7c1300ae))
- _(notes)_ Pas de GS40 sous 100 minutes retenues ([f5d61b9](https://github.com/robin-lc/basket-projections/commit/f5d61b90da871c2044f83f312c636a555156d0d2))
- _(site)_ Colorer les équipes du profil selon la force ([fb3937a](https://github.com/robin-lc/basket-projections/commit/fb3937adc587c7bb7d9219de711f2c122725d80f))
- _(projection)_ Exclure de la rotation les non notés sans minute en Élite 2 ([5027f15](https://github.com/robin-lc/basket-projections/commit/5027f15bb09ae3d6c5146dcf043cfdfc49595091))
- _(data)_ Récupérer le calendrier de la saison ([0311812](https://github.com/robin-lc/basket-projections/commit/0311812ac6e8e20c1d44c78cb62ccc55452d4a86))
- _(projection)_ Pronostics, calendrier restant et matchs décisifs ([8a6ed88](https://github.com/robin-lc/basket-projections/commit/8a6ed88849c0fffe356456176ad346eb7db053f7))
- _(site)_ Afficher prochaine journée, calendrier et matchs décisifs ([3e41136](https://github.com/robin-lc/basket-projections/commit/3e41136312896ad7c40fc795cc95c9240ed19574))
- _(site)_ Retirer les encarts du haut de la page Équipes ([4081257](https://github.com/robin-lc/basket-projections/commit/4081257fb093ea4bc4df135ff2f3abf253c0edf7))
- _(site)_ Réorganiser la page Équipes ([7dd5bf2](https://github.com/robin-lc/basket-projections/commit/7dd5bf20ffda59b4ebe8edf809c476ccd8500ed3))
- _(site)_ Marqueur de section dans le menu Méthode et sous-titres allégés ([076f9d3](https://github.com/robin-lc/basket-projections/commit/076f9d3f01020301413386aa81c7bda701c8764d))
- _(projection)_ Départager les égalités selon le règlement LNB ([5d5f084](https://github.com/robin-lc/basket-projections/commit/5d5f084fcdb7314b62ba90cac2bdb2dc1aa12c0f))
- _(site)_ Naviguer entre les journées avec des pastilles ([08159cb](https://github.com/robin-lc/basket-projections/commit/08159cb5421afebcea18fb61da7f6eddd416d580))
- _(effectifs)_ Ajouter à la main les recrues hors effectif LNB avec leur date d'arrivée ([a7d72c7](https://github.com/robin-lc/basket-projections/commit/a7d72c7ffc783f1e9aed0c83c31161cb233bf358))
- _(site)_ Barre de navigation fixe en haut des pages ([da3684d](https://github.com/robin-lc/basket-projections/commit/da3684d5226e68ec29096d3945683a9ec7766c27))
- _(absents)_ Masquer les absences terminées dans l'onglet Absents ([25be898](https://github.com/robin-lc/basket-projections/commit/25be8981ad7f11fe01e29daaefa20c9647435b12))
- _(absents)_ Garder les absences terminées en bas de liste ([d5d0835](https://github.com/robin-lc/basket-projections/commit/d5d08358f7c443119b91556576241d0624ea560f))
- _(page)_ Enjeu de la journée plus lisible (si victoire, si défaite) ([0c58643](https://github.com/robin-lc/basket-projections/commit/0c5864352075321749d536969ca5f14dfe1a7360))
- _(page)_ Badge Espoir dans l'effectif pour les joueurs passés par les Espoirs ([c20a5c8](https://github.com/robin-lc/basket-projections/commit/c20a5c8d8bbd643054d9e4a307aad3efa4bd172c))
- _(rating)_ Coefficients Espoirs revus à la baisse (Élite 0,60, Élite 2 0,40), recalcul ([22fa89d](https://github.com/robin-lc/basket-projections/commit/22fa89d62d72b1c945159247d25a8c28fe97d871))
- _(e1)_ Betclic Élite avec les seules sources LNB, sélecteur de ligue sur le site ([9ad7bf2](https://github.com/robin-lc/basket-projections/commit/9ad7bf248756e2692d173e730c1d7e3b2809717d))
- _(projection)_ Exclure de la rotation Élite 1 les joueurs absents des 3 derniers matchs ([3532248](https://github.com/robin-lc/basket-projections/commit/353224893081595e25c2f2d5185f5d0ead686978))
- _(rating)_ Seuil unique de 100 min pour GS/40, notes et rotation, note provisoire sous 250 ([aa54443](https://github.com/robin-lc/basket-projections/commit/aa5444371f44006128e53d44ac3926178658889e))
- _(web)_ Site React (TypeScript 6 strict, ESLint strictTypeChecked) alimenté par les JSON du moteur ([9abd336](https://github.com/robin-lc/basket-projections/commit/9abd336ab1375f0fb065041854c820411e77f2cf))
- _(web)_ Betclic Élite en page d'accueil du site ([34fd714](https://github.com/robin-lc/basket-projections/commit/34fd7140e3b7979b3a8a8873d7d0c81464a0cf7d))
- _(web)_ Page Méthode commune aux deux ligues, paramètres propres à chaque ligue côte à côte ([4233c1f](https://github.com/robin-lc/basket-projections/commit/4233c1fb3e15e7c7a965d4788c1bac5e67957d96))
- _(engine)_ Effectifs datés par les licences LNB, plus de saisie à la main ni de jokers médicaux dans la rotation ([8b0a049](https://github.com/robin-lc/basket-projections/commit/8b0a04946cedf4406b69e8e8c6ab27bb8492a3b4))
- _(projection)_ Absences détectées automatiquement, pigistes médicaux comptés jusqu'à la fin de leur licence ([64fc7ec](https://github.com/robin-lc/basket-projections/commit/64fc7ec2adc079cb88c5c404f4eafe1f559c06e7))
- _(absents)_ Historique des absences de la saison, avec date de retour ([c09a208](https://github.com/robin-lc/basket-projections/commit/c09a20897fe8f79e9cb6b4145ab435c5d7a1e8cf))
- _(projection)_ Recrues de la saison classées dans la rotation selon leur GS/40 estimé ([a11c05f](https://github.com/robin-lc/basket-projections/commit/a11c05ff93cee83f72891e8378b692ef3c2ebc5a))
- _(web)_ Menu renommé et réordonné (Projections, Notes, Absences, Sources, Méthode) ([15172e9](https://github.com/robin-lc/basket-projections/commit/15172e90bbfa855f43e3376bcedaac4aec5e02b8))
- _(web)_ Menu plus fluide, soulignement animé dès le clic et retour en haut de page ([9f3ce44](https://github.com/robin-lc/basket-projections/commit/9f3ce444f6a0276c4a5e47f20efb5a84a5f423ab))

### 🐛 Fixes

- _(rating)_ Coefficients pondérés, fiabilité avec historique, rotation complétée ([c62f905](https://github.com/robin-lc/basket-projections/commit/c62f90564e2a6fe95d7329586ed7558bab8042ce))
- _(joueurs)_ Rapport sans stats compatible avec l'historique par journée ([8081262](https://github.com/robin-lc/basket-projections/commit/808126216d18e3c6ca56ba114b6fc589a51a0421))
- _(notes)_ Inverser ro et rd de l'API LNB (rebonds offensifs/défensifs) ([811e29b](https://github.com/robin-lc/basket-projections/commit/811e29b433bf445a794926cd2c673292f8b7ae4d))
- _(site)_ Pointillés du profil à la médiane des équipes ([a37c4c3](https://github.com/robin-lc/basket-projections/commit/a37c4c32435100d5e8d77eee970c709a327e2df0))
- _(projection)_ Ignorer les matchs fantômes des joueurs transférés ([8ea4e14](https://github.com/robin-lc/basket-projections/commit/8ea4e14b33707d4070f8be872d02fd6021d9ea23))
- _(site)_ Bilan V – D projeté toujours sur le bon nombre de matchs ([a48f909](https://github.com/robin-lc/basket-projections/commit/a48f909cdda84504093e7aa89422114a6ba0f845))
- _(projection)_ Journée d'un match d'après sa date, un match avancé ne décale plus la journée ([c5ff450](https://github.com/robin-lc/basket-projections/commit/c5ff450acb0fc20ecf9eba23edb5f62d990e28a4))
- _(projection)_ Journées officielles du calendrier pour les matchs avancés ou reportés ([0d9d105](https://github.com/robin-lc/basket-projections/commit/0d9d1051a47e4203474428e9ea50465d391131b4))
- _(web)_ Sommaire de Méthode compatible avec le routage par #, styles de la page Équipes isolés ([8ad689b](https://github.com/robin-lc/basket-projections/commit/8ad689b4edcbb4f77581265fd34ec54046f01779))
- _(projection)_ Avant le premier match, les joueurs non notés restent dans la rotation ([13ab66c](https://github.com/robin-lc/basket-projections/commit/13ab66ce5a71beccee101564ab2a724b5a483364))
- _(engine)_ Matchs des joueurs transférés rattachés au bon club, matchs reportés sans données futures ([b2f967b](https://github.com/robin-lc/basket-projections/commit/b2f967b7d569b80f68b844664c89f9d565877010))
- _(absents)_ Absences comptées selon la rotation du moment, autres absents compris ([90be543](https://github.com/robin-lc/basket-projections/commit/90be543e3f5a484db3387422d6e06aa761858beb))

### 🚜 Refactoring

- _(rating)_ Rate players as of a given date ([c0db755](https://github.com/robin-lc/basket-projections/commit/c0db75585513f8630d72ecf8a3f467c98d79c43d))
- Renommer Pro B en Élite 2 ([66293c2](https://github.com/robin-lc/basket-projections/commit/66293c27d8babc96d070d0f552f5b9596215d11b))
- Ranger le repo en scripts/, data/, templates/ et site/ ([f24b0a9](https://github.com/robin-lc/basket-projections/commit/f24b0a9aae0ad5ddcc67ca76159178c25961ab69))
- _(site)_ Équipes devient la page d'accueil, joueurs prend l'ancien index ([0cfa2f2](https://github.com/robin-lc/basket-projections/commit/0cfa2f28d7ac9cc2c4f862412098593362ea3bae))
- _(scripts)_ Paramétrer le pipeline par ligue (--league), sortie Élite 2 inchangée ([ef70e34](https://github.com/robin-lc/basket-projections/commit/ef70e34e0a4196f9b7306016751e3a527255b3f2))
- _(engine)_ Moteur Python en package (engine/), CLI unique et export JSON pour le front ([eb2679b](https://github.com/robin-lc/basket-projections/commit/eb2679b9b93361854fce0ebd62fe9aa131a0ac82))
- _(web)_ Pages Données et Méthode basées sur les seules données LNB ([1a9108e](https://github.com/robin-lc/basket-projections/commit/1a9108ea64e9d8c04a08207342041031cb45e34c))
- _(engine)_ Données LNB uniquement, suppression de Proballers ([44bc179](https://github.com/robin-lc/basket-projections/commit/44bc17936e9c6e36391cdf5082b4b0d5e7dff402))
- _(projection)_ Supprimer la règle des 3 matchs sans jouer, mêmes règles pour les deux ligues ([5e72cb7](https://github.com/robin-lc/basket-projections/commit/5e72cb7b5e49d25918c115ad5ae47553148cbad5))

### 📦 Build and dependencies

- _(release)_ Script de release et changelog git-cliff ([8a87652](https://github.com/robin-lc/basket-projections/commit/8a876522f4650b1c995dcf9ec8697790c3156e3b))

### 📚 Documentation

- _(pages)_ Retirer les références aux fichiers internes ([b552732](https://github.com/robin-lc/basket-projections/commit/b5527328897d6d5d52104e52cad93340a8f83fd6))
- README avec l'organisation du repo et l'ordre des scripts ([c670921](https://github.com/robin-lc/basket-projections/commit/c670921ba5d2cea18baeebb3009eac8a654d7b90))
- _(absents)_ Limiter la page aux absences jusqu'à la fin de saison ([02c0003](https://github.com/robin-lc/basket-projections/commit/02c0003e56b0059241ffcef0b540e7fb2357e723))
- _(specs)_ Aligner minutes_eff sur le calcul réel ([86de010](https://github.com/robin-lc/basket-projections/commit/86de010f9e1f8a53ef3ea26bc67bd489836a5bf5))
- _(site)_ Clarifier le nombre de bilans d'équipe dans la page Méthode ([9c638ed](https://github.com/robin-lc/basket-projections/commit/9c638ed6a7fd3df150452db10d12872578c9b15f))
- _(site)_ Faire de la page Méthode la référence et supprimer SPECS.md ([9cf5b40](https://github.com/robin-lc/basket-projections/commit/9cf5b4010746482166d56c8aa9ff2360119d4cf0))
- _(readme)_ Architecture moteur / site et commandes ([ece92e6](https://github.com/robin-lc/basket-projections/commit/ece92e6e83c773577c98fdaafe8fa1b986851a53))
- Plus aucune saisie à la main (README, CI) ([91db223](https://github.com/robin-lc/basket-projections/commit/91db223e0a4fa55b24d34cc22f8f38a009d51407))
- _(readme)_ Présentation du projet pour l'open source ([76563af](https://github.com/robin-lc/basket-projections/commit/76563af4cceb08e8da6d592cc4cca374aafaf256))
- _(readme)_ Versions et conventions de commit ([818aea6](https://github.com/robin-lc/basket-projections/commit/818aea67f09fc2841db3ea4051a1b50def90b00d))

### 🤖 CI

- Publier site/ sur GitLab Pages ([aa73635](https://github.com/robin-lc/basket-projections/commit/aa736358a4098474a835ce4933e27aff637f8e9b))
- Vérifier engine et web, publier le build React sur GitLab Pages ([2c6b41b](https://github.com/robin-lc/basket-projections/commit/2c6b41b22b70a5a66726ef1fc7a2856ed1b30dfd))
- GitLab CI remplacée par GitHub Actions et Pages ([4cd25b2](https://github.com/robin-lc/basket-projections/commit/4cd25b2cb1ed5e55732ed889a676d7f05b778628))
- Actions mises à jour vers Node 24 ([b234e02](https://github.com/robin-lc/basket-projections/commit/b234e02264cbf82aca3f9ad86c38d076769ca371))
- Release GitHub publiée à chaque tag de version ([e0937d6](https://github.com/robin-lc/basket-projections/commit/e0937d6d9195101d3903f2a7bedd948f3cd8ecf3))
