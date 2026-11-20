/** The sections of the Méthode page, which documents the engine (engine/src/basket_engine/). */
import type { ReactNode } from "react";
import type { League, TeamsFile } from "../../data/schema";
import { num, pctFr, seasonLong } from "../../lib/format";

export interface Ctx {
  league: League;
  file: TeamsFile;
  /** past seasons, most recent first */
  years: number[];
}

export interface Section {
  id: string;
  title: string;
  body: (ctx: Ctx) => ReactNode;
}

const POSITIONS: Record<string, string> = { 1: "Meneur", 2: "Arrière", 3: "Ailier", 4: "Ailier fort", 5: "Pivot" };

const cleanName = (name: string) => name.replace("France ", "").replace("Elite", "Élite");

const oldest = (years: number[]) => years[years.length - 1] ?? 0;

function Overview({ league }: Ctx) {
  return (
    <>
      <p>
        Le site répond à deux questions : <b>quel est le niveau de chaque joueur {league.de}</b> cette saison, et{" "}
        <b>où chaque équipe va-t-elle finir</b>. Tout part des statistiques individuelles, match par match.
      </p>
      <div className="flow">
        {[
          "Stats des 3 saisons passées + saison en cours",
          `conversion au niveau ${league.name}`,
          "stats par 40 min estimées",
          "notes des joueurs",
          "force des équipes",
          "simulation de la saison",
        ].map((step, i) => (
          <span key={step} className="flowStep">
            {i > 0 && <i>→</i>}
            <span>{step}</span>
          </span>
        ))}
      </div>
      <p>Deux principes guident les calculs :</p>
      <ul>
        <li>
          <b>Tout est relatif à {league.le}.</b> Une note de 100 désigne le meilleur joueur de la ligue, pas du monde.
        </li>
        <li>
          <b>On se méfie des petits échantillons.</b> Un joueur qui a peu joué est rapproché de la moyenne de son poste,
          d'autant plus qu'il a peu de minutes.
        </li>
        {!league.proballers && (
          <li>
            <b>Sources LNB uniquement.</b> Aucune statistique hors LNB (étranger, NCAA, NM1) : un joueur qui arrive
            d'ailleurs part de la moyenne de son poste, et sa saison en cours prend le relais au fil des matchs.
          </li>
        )}
      </ul>
    </>
  );
}

function Sources({ league, years }: Ctx) {
  return (
    <>
      <ul>
        <li>
          <b>Ligue nationale (LNB)</b> : chaque match de chaque joueur en Betclic Élite, Élite 2, Espoirs Élite et
          Espoirs Élite 2, depuis la saison {seasonLong(oldest(years))}, ainsi que les effectifs actuels {league.de}.
        </li>
        {league.proballers ? (
          <li>
            <b>Autres championnats</b> (NM1, étranger, université américaine…) : totaux par saison relevés sur
            Proballers pour les joueurs arrivés d'ailleurs. Seule la saison régulière compte, pas les play-offs ; un
            championnat déjà couvert par la LNB est pris chez la LNB. Les saisons aux minutes manifestement incomplètes
            (plus de 36 points par 40 minutes, ou des points sans minutes) sont écartées.
          </li>
        ) : (
          <li>
            <b>Rien d'autre</b> : ni Proballers, ni autre site. Les matchs de coupe d'Europe (EuroLeague, EuroCup, BCL…)
            ne sont pas dans les données LNB et ne comptent pas.
          </li>
        )}
      </ul>
      <p>L'effectif d'une équipe est celui de la LNB, complété par les joueurs pas encore inscrits :</p>
      <ul>
        <li>
          ceux dont le parcours LNB indique déjà ce club en {league.name} cette saison (licence en attente…), sauf s'ils
          ont déjà joué cette saison dans une autre ligue pro LNB (parcours pas encore mis à jour) ;
        </li>
        <li>
          les recrues ajoutées à la main (pigiste médical, premier contrat en France…), avec leur <b>date d'arrivée</b>{" "}
          : elles ne comptent pas pour les journées jouées avant.
        </li>
      </ul>
      <p>
        Pour chaque saison et chaque championnat, on utilise : matchs, minutes, points, tirs réussis et tentés, lancers
        francs réussis et tentés, rebonds offensifs et défensifs, passes décisives, interceptions, contres, balles
        perdues et fautes.
      </p>
      <p>
        Toutes les stats sont ramenées <b>à 40 minutes</b> (la durée d'un match) :{" "}
        <code>stat40 = stat ÷ minutes × 40</code>. Cela permet de comparer un titulaire et un remplaçant.
      </p>
    </>
  );
}

function GameScore({ league, file }: Ctx) {
  return (
    <>
      <p>
        La mesure de référence est le <b>Game Score</b> (John Hollinger), qui résume en un nombre la production d'un
        joueur :
      </p>
      <pre>
        {`GS = PTS + 0,4 × tirs réussis − 0,7 × tirs tentés − 0,4 × lancers ratés
     + 0,7 × rebonds off. + 0,3 × rebonds déf. + interceptions + 0,7 × passes
     + 0,7 × contres − 0,4 × fautes − balles perdues`}
      </pre>
      <p>
        On l'utilise <b>par 40 minutes</b> (GS/40). À titre de repère, la moyenne {league.de} la saison dernière,
        pondérée par les minutes :
      </p>
      <table>
        <thead>
          <tr>
            <th>Poste</th>
            <th className="num">GS/40 moyen</th>
          </tr>
        </thead>
        <tbody>
          {Object.entries(file.method.pos_gs40).map(([position, gs]) => (
            <tr key={position}>
              <td>{`${position} – ${POSITIONS[position] ?? ""}`}</td>
              <td className="num">{num(gs, 1)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

function Leagues({ league, file }: Ctx) {
  const M = file.method;
  const e2 = M.lnb_coefs.find((c) => c.abbrev === "PROB"); // bridge of the estimated coefficients
  const estimated = M.lnb_coefs.filter((c) => !c.calibrated);
  const fallback = M.unknown_fallback;
  return (
    <>
      <p>
        Marquer 15 points en Betclic Élite ne vaut pas 15 points en NM1. Les stats d'un autre championnat sont donc
        multipliées par un <b>coefficient</b> qui les ramène au niveau {league.name} ({league.name} = 1) :
      </p>
      <pre>{`stat40 en équivalent ${league.name} = stat40 dans sa ligue × coefficient`}</pre>
      <p>Le même coefficient s'applique à toutes les stats de volume : les pourcentages de réussite ne changent pas.</p>
      <h3>Coefficients calculés</h3>
      <p>
        Quand assez de joueurs ont fait le passage entre une ligue et {league.le} d'une saison à l'autre (au moins{" "}
        {M.calib.pairs} joueurs, avec {M.calib.min} minutes ou plus dans chaque ligue), le coefficient est <b>mesuré</b>{" "}
        :
      </p>
      <pre>
        {`coef = Σ poids × GS/40 en ${league.name}  ÷  Σ poids × GS/40 dans l'autre ligue
poids = le plus petit des deux volumes de minutes`}
      </pre>
      <p>Les passages dans les deux sens comptent (montée et descente).</p>
      <table>
        <thead>
          <tr>
            <th>Championnat LNB</th>
            <th className="num">Coefficient</th>
            <th>Origine</th>
          </tr>
        </thead>
        <tbody>
          {M.lnb_coefs.map((c) => (
            <tr key={c.abbrev}>
              <td>{cleanName(c.name)}</td>
              <td className="num">{num(c.coef)}</td>
              <td>
                {c.abbrev === M.ref ? (
                  <span className="badge">référence</span>
                ) : c.calibrated ? (
                  <span className="badge ok">mesuré</span>
                ) : (
                  <span className="badge">estimé</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="note">
        Biais connu : on change souvent de ligue après une saison atypique (on monte après une bonne saison, on descend
        après une mauvaise). Cela gonfle un peu le coefficient d'une ligue plus forte comme la Betclic Élite, et baisse
        celui d'une ligue plus faible.
      </p>
      {M.ref !== "PROB" && e2 && (
        <>
          <p>
            Une ligue LNB avec trop peu de passages (les Espoirs) garde le coefficient <b>estimé</b> qu'elle a par
            rapport à l'Élite 2, ramené à l'échelle {league.de} par le coefficient mesuré de l'Élite 2 :
          </p>
          <pre>{`coef = coefficient estimé vs Élite 2 × ${num(e2.coef)}`}</pre>
          <p>
            {estimated
              .map((c) => `${cleanName(c.name)} : ${num(c.estimate)} × ${num(e2.coef)} = ${num(c.coef)}`)
              .join(" ; ")}
            . Ces minutes <b>comptent à moitié</b> pour le seuil de notation (voir plus bas).
          </p>
        </>
      )}
      {league.proballers && (
        <>
          <h3>Coefficients estimés</h3>
          <p>
            Pour les autres championnats, le coefficient est une <b>estimation</b> tirée de classements publics des
            ligues (Eurohoops, German Basketball Analytics, coefficients FIBA). Comme on ne sait pas les convertir de
            façon fiable, ces minutes <b>comptent à moitié</b> pour le seuil de notation (voir plus bas).
            {fallback &&
              ` Un championnat absent de la liste reçoit un coefficient selon sa division : ${Object.entries(fallback)
                .map(([k, v]) => `${k === "other" ? "autre" : `D${k}`} ${num(v)}`)
                .join(", ")}.`}
          </p>
          <details>
            <summary>{`Voir les ${M.leagues.length} coefficients estimés`}</summary>
            <table>
              <thead>
                <tr>
                  <th>Championnat</th>
                  <th>Pays</th>
                  <th className="num">Niveau</th>
                  <th className="num">Coefficient</th>
                </tr>
              </thead>
              <tbody>
                {[...M.leagues]
                  .sort((a, b) => b.coef - a.coef)
                  .map((l) => (
                    <tr key={`${l.name}-${l.country ?? ""}`}>
                      <td>{l.name}</td>
                      <td>{l.country ?? ""}</td>
                      <td className="num">{l.level ?? ""}</td>
                      <td className="num">{num(l.coef)}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </details>
        </>
      )}
    </>
  );
}

function AgeEffect({ file, years }: Ctx) {
  const A = file.method.age;
  const first = seasonLong(oldest(years));
  return (
    <>
      <p>
        Un jeune joueur progresse, un joueur âgé décline. Les saisons passées sont donc ajustées, pour chaque année qui
        les sépare de la saison en cours :
      </p>
      <ul>
        <li>
          <b>× {num(A.up)}</b> par année si le joueur avait moins de {A.young} ans cette année-là ;
        </li>
        <li>
          <b>× {num(A.down)}</b> par année s'il avait plus de {A.old} ans ;
        </li>
        <li>pas d'ajustement entre les deux.</li>
      </ul>
      <p>
        L'âge est recalculé pour chaque année (année − année de naissance) : un joueur de 24 ans en {first} reçoit ×{" "}
        {num(A.up)} pour cette année-là, puis rien les années suivantes, à 25 et 26 ans. Sans date de naissance, pas
        d'ajustement.
      </p>
      <p>
        Exemple : la saison {first} d'un joueur de 20 ans est multipliée par {num(A.up)}
        <sup>{years.length}</sup> ≈ {num(A.up ** years.length)}.
      </p>
    </>
  );
}

function History({ league, file, years }: Ctx) {
  const W = file.method.weights;
  const weight = (y: number) => W[String(y)] ?? 0;
  return (
    <>
      <p>Les {years.length} saisons précédentes comptent, la plus récente pesant le plus :</p>
      <table>
        <thead>
          <tr>
            <th>Saison</th>
            {years.map((y) => (
              <th key={y} className="num">
                {seasonLong(y)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Poids</td>
            {years.map((y) => (
              <td key={y} className="num">
                {weight(y)}
              </td>
            ))}
          </tr>
        </tbody>
      </table>
      <p>
        Chaque saison est d'abord convertie (ligue et âge), puis on fait une moyenne pondérée par le poids <b>et</b> les
        minutes jouées :
      </p>
      <pre>historique40 = Σ (poids × minutes × stat40 convertie) ÷ Σ (poids × minutes)</pre>
      <p>
        On calcule aussi les <b>minutes retenues</b>, qui mesurent combien on peut faire confiance à cet historique :
      </p>
      <pre>{`minutes retenues = Σ (poids ÷ ${Math.max(...years.map(weight))} × minutes × fiabilité de la ligue)`}</pre>
      <p>
        La fiabilité de la ligue vaut 1 pour {league.le} et les ligues au coefficient mesuré, ½ pour les ligues au
        coefficient estimé (dont les Espoirs). Un joueur qui a changé de club ou de ligue en cours de saison a une ligne
        par ligue, chacune convertie.
      </p>
    </>
  );
}

function Shrinkage({ league, file }: Ctx) {
  const { K, season, ref } = file.method;
  const cur = seasonLong(season);
  return (
    <>
      <p>
        Un joueur qui a peu joué peut avoir des stats extrêmes par hasard. On mélange donc ses stats avec la moyenne de
        son poste la saison dernière, en donnant à cette moyenne le poids de <b>K = {K} minutes</b>. Ce mélange se fait
        en deux temps.
      </p>
      <h3>1. Référence avant la saison</h3>
      <pre>{`référence40 = (historique40 × minutes retenues + moyenne du poste40 × ${K}) ÷ (minutes retenues + ${K})`}</pre>
      <p>
        Un joueur sans aucun historique part de la moyenne de son poste. Le poste est le premier chiffre du poste LNB (1
        à 5) ; un joueur sans poste prend la moyenne de toute {league.le}.
      </p>
      <h3>2. Saison en cours</h3>
      <pre>{`stat40 finale = (stat40 ${cur} × minutes ${cur} + référence40 × ${K}) ÷ (minutes ${cur} + ${K})`}</pre>
      <p>
        Au fil des matchs, la saison en cours prend le dessus : à {K} minutes jouées, elle pèse autant que la référence.
      </p>
      <p className="note">
        Pourquoi {K} minutes ? Un test sur la saison dernière{ref === "PROB" ? "" : " d'Élite 2"} (prédire la 2
        <sup>e</sup> moitié de saison à partir de la 1<sup>re</sup> et des saisons précédentes) donne la plus petite
        erreur autour de cette valeur : écart moyen de 2,4 points de GS/40, contre 2,65 en ne regardant que la 1
        <sup>re</sup> moitié de saison.
      </p>
    </>
  );
}

function Ratings({ file }: Ctx) {
  const { K, season, rated_min } = file.method;
  const cur = seasonLong(season);
  return (
    <>
      <p>À partir des stats finales par 40 minutes, on calcule cinq scores :</p>
      <table>
        <thead>
          <tr>
            <th>Note</th>
            <th>Score</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>
              <b>Globale</b>
            </td>
            <td>Game Score par 40 min</td>
          </tr>
          <tr>
            <td>
              <b>Tir</b>
            </td>
            <td>points × efficacité au tir (TS% = points ÷ (2 × (tirs tentés + 0,44 × lancers tentés)))</td>
          </tr>
          <tr>
            <td>
              <b>Création</b>
            </td>
            <td>passes − 0,5 × balles perdues</td>
          </tr>
          <tr>
            <td>
              <b>Rebond</b>
            </td>
            <td>0,7 × rebonds offensifs + 0,3 × rebonds défensifs</td>
          </tr>
          <tr>
            <td>
              <b>Défense</b>
            </td>
            <td>interceptions + 0,7 × contres</td>
          </tr>
        </tbody>
      </table>
      <p>
        Chaque score devient une note de 0 à 100 par <b>classement</b> parmi les joueurs notés de la ligue :{" "}
        <code>note = 100 × rang ÷ (nombre de joueurs − 1)</code>, les ex-aequo recevant la moyenne de leurs rangs. 100 =
        meilleur de la ligue, 50 = joueur médian, 0 = le plus faible. Les notes sont donc réparties uniformément.
      </p>
      <p className="note">
        La note Défense est la plus fragile : les statistiques classiques mesurent mal la défense. Les notes Rebond et
        Défense ne sont pas corrigées par poste : les intérieurs y sont naturellement mieux classés.
      </p>
      <h3>Seuil de notation</h3>
      <p>
        Un joueur a un <b>GS/40 et des notes</b> dès que{" "}
        <code>{`minutes retenues + minutes ${cur} ≥ ${rated_min}`}</code> (un nouvel arrivant sans historique : 4 ou 5
        matchs). En dessous, son estimation est presque entièrement la moyenne de son poste : un test sur 2025/26 montre
        qu'elle ne fait alors pas mieux que cette moyenne.
      </p>
      <p>
        Jusqu'à <b>{K} minutes</b>, la note est <b>provisoire</b> (affichée en gris) : l'estimation se trompe à peu près
        autant qu'au-delà, mais elle sépare moins bien les joueurs, car elle reste proche de la moyenne du poste. Le
        même seuil vaut pour l'affichage du GS/40, les notes et la rotation des équipes.
      </p>
      <h3>Fiabilité</h3>
      <p>
        La fiabilité indique la part des données propres au joueur (historique + saison) dans ses stats finales, le
        reste venant de la moyenne du poste :
      </p>
      <pre>{`fiabilité = 1 − ${K}² ÷ ((minutes ${cur} + ${K}) × (minutes retenues + ${K}))`}</pre>
    </>
  );
}

function Strength({ league, file }: Ctx) {
  const { rated_min } = file.method;
  const rotation = file.method.rotation.map((minutes, i) => ({ rank: i + 1, minutes }));
  return (
    <>
      <p>
        La force d'une équipe est le <b>Game Score qu'elle devrait produire par match</b>. Ses joueurs reçoivent des
        minutes selon une rotation type de 10 joueurs (200 minutes = 5 joueurs × 40 minutes) :
      </p>
      <table>
        <thead>
          <tr>
            <th>Rang</th>
            {rotation.map(({ rank }) => (
              <th key={rank} className="num">
                {rank}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Minutes</td>
            {rotation.map(({ rank, minutes }) => (
              <td key={rank} className="num">
                {minutes}
              </td>
            ))}
          </tr>
        </tbody>
      </table>
      <pre>force = Σ (minutes × GS/40) ÷ 40</pre>
      <p>
        Avec moins de 10 joueurs disponibles, la moyenne des GS/40 (pondérée par les minutes distribuées) est ramenée à
        200 minutes.
      </p>
      <ul>
        <li>
          Les joueurs <b>notés</b> (au moins {rated_min} minutes, voir plus haut) sont classés par GS/40 et prennent les
          minutes en premier.
        </li>
        <li>
          Les autres ne complètent la rotation qu'ensuite, avec un GS/40 estimé (surtout la moyenne de leur poste). Un
          joueur non noté qui n'a <b>aucune minute en {league.name}</b> cette saison (probablement un espoir) est exclu
          de la rotation : il reste listé, sans minutes. Avant la 1<sup>re</sup> journée, aucun joueur non noté n'a
          encore joué : tous sont exclus de la rotation de la J0.
        </li>
        {league.inactive_after !== null && (
          <li>
            Un joueur, noté ou non, qui n'a joué <b>aucune minute lors des {league.inactive_after} derniers matchs</b>{" "}
            de son équipe (blessure, mise à l'écart, départ) est lui aussi exclu de la rotation : sans saisie à la main
            des absences, c'est le seul signal disponible dans les données LNB. Il y revient dès qu'il rejoue.
          </li>
        )}
        <li>
          Les joueurs <b>absents</b> (blessure longue, mise à l'écart : onglet Absents) ne reçoivent aucune minute
          pendant leur absence ; les suivants remontent dans la rotation.
        </li>
      </ul>
      <p>
        Le tableau des équipes affiche la force <b>relative</b> : l'écart avec la moyenne des équipes de la ligue.
      </p>
    </>
  );
}

function WinProbability({ league, file }: Ctx) {
  const cal = file.calibration;
  const perPoint = cal.k / 4; // win % per power point
  return (
    <>
      <p>
        Sur les saisons {league.de} passées ({cal.team_seasons} bilans au total : chaque équipe, chaque saison), on
        relie la force d'une équipe à son pourcentage de victoires :
      </p>
      <pre>% de victoires ≈ 50 % + b × (force − force moyenne)</pre>
      <p>
        Ici, la force d'une équipe passée est le Game Score qu'elle a <b>réellement</b> produit par match cette
        saison-là (somme des Game Scores de ses joueurs), pas une projection. Seuls les bilans d'au moins 10 matchs
        comptent.
      </p>
      <p>
        On obtient <b>b = {num(perPoint * 100, 1)} % de victoires par point de force</b> (R² = {num(cal.r2)}). Pour un
        match entre deux équipes A et B, une courbe logistique de même pente au centre (coefficient = 4 × b) :
      </p>
      <pre>
        {`P(A gagne) = 1 ÷ (1 + e`}
        <sup>{`−(${num(cal.k, 3)} × (force A − force B) ± ${num(cal.h, 3)})`}</sup>
        {")"}
      </pre>
      <p>
        Le terme {num(cal.h, 3)} est l'<b>avantage du terrain</b> (+ pour l'équipe qui reçoit) : l'équipe à domicile a
        gagné {pctFr(cal.home_win)} des matchs. Exemple : deux équipes de même force, l'équipe qui reçoit gagne{" "}
        {pctFr(cal.home_win)} du temps ; avec 5 points de force d'avance, elle gagne{" "}
        {pctFr(1 / (1 + Math.exp(-(cal.k * 5 + cal.h))))}.
      </p>
      <p className="note">
        R² = {num(cal.r2)} : la force explique environ {Math.round(cal.r2 * 100)} % des écarts de victoires. Le Game
        Score mesure surtout l'attaque ; la défense collective, le banc et le coaching n'y sont pas.
      </p>
    </>
  );
}

function Simulation({ league, file }: Ctx) {
  const { calibration: cal, zones, method: M } = file;
  return (
    <>
      <p>
        La saison (matchs aller et retour) est simulée <b>{file.sims.toLocaleString("fr-FR")} fois</b>. À chaque
        simulation, chaque match restant est tiré au sort avec la probabilité ci-dessus, avec un écart de points
        cohérent avec cette probabilité (calé sur les saisons passées : environ{" "}
        {num((cal.s * Math.PI) / Math.sqrt(3), 0)} points d'écart-type) ; les matchs <b>déjà joués</b> gardent leur vrai
        résultat et leur vrai score.
      </p>
      <p>
        Les égalités au classement sont départagées selon le <b>règlement LNB</b> (article 205.2) : victoires dans les
        matchs entre les équipes à égalité, puis différence de points dans ces matchs, puis différence de points
        générale, puis tirage au sort. Dès qu'un critère sépare une partie des équipes, on reprend depuis le début pour
        celles encore à égalité.
      </p>
      <p>On compte, sur toutes les simulations, combien de fois chaque équipe finit à chaque place :</p>
      <table>
        <thead>
          <tr>
            <th>Colonne</th>
            <th>Signification</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>1er</td>
            <td>
              probabilité de finir 1<sup>er</sup> ({league.labels.promotion_note})
            </td>
          </tr>
          <tr>
            <td>Play-off</td>
            <td>
              probabilité de finir dans le top {zones.playoffs} (
              {M.ref === "PROB" ? (
                <>
                  le 1<sup>er</sup> monte, les 2<sup>e</sup> à {zones.playoffs}
                  <sup>e</sup> vont en play-offs
                </>
              ) : (
                "qualifiés directement pour les play-offs"
              )}
              )
            </td>
          </tr>
          <tr>
            <td>Play-in</td>
            <td>
              probabilité de finir dans le top {zones.playin} (les {zones.playoffs + 1}
              <sup>e</sup> à {zones.playin}
              <sup>e</sup> jouent le play-in pour 2 places en play-offs)
            </td>
          </tr>
          <tr>
            <td>{league.labels.relegation}</td>
            <td>
              probabilité de finir dans les {zones.relegation} derniers ({league.labels.relegation_note})
            </td>
          </tr>
        </tbody>
      </table>
      {M.ref === "PROA" && (
        <p className="note">
          Zones reprises du format 2025/26 (communiqué LNB du 26/09/2025 : 16 équipes, 30 matchs), non vérifiées pour
          2026/27.
        </p>
      )}
      <h3>Historique par journée</h3>
      <p>
        Le curseur de la page Équipes rejoue la projection telle qu'elle était après chaque journée : les notes sont
        recalculées avec les seuls matchs joués à cette date, les absences en cours à cette date sont appliquées, et la
        suite de la saison est simulée à nouveau. {M.matches_played} matchs ont été joués à ce jour.
      </p>
      <p>
        La date d'une journée est celle de son dernier match (la J0 : le jour du premier match joué ; la dernière
        journée : aujourd'hui). Toutes les journées utilisent l'effectif actuel (un joueur parti disparaît de tout
        l'historique, une recrue datée n'apparaît qu'après son arrivée) et les coefficients de ligue calculés avec
        toutes les données.
      </p>
    </>
  );
}

function Indicators({ file }: Ctx) {
  return (
    <table>
      <thead>
        <tr>
          <th>Indicateur</th>
          <th>Calcul</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td>Calendrier</td>
          <td>force moyenne des adversaires restants moins la force moyenne de la ligue (+ = calendrier plus dur)</td>
        </tr>
        <tr>
          <td>Pronostic</td>
          <td>probabilité de victoire de l'équipe qui reçoit, pour chaque match de la journée suivante</td>
        </tr>
        <tr>
          <td>Enjeu</td>
          <td>
            pour un match restant, la zone (1<sup>re</sup> place, play-off, play-in, relégation) dont la probabilité
            change le plus selon le résultat : probabilité si défaite → si victoire, mesurée dans les simulations
          </td>
        </tr>
        <tr>
          <td>Matchs décisifs</td>
          <td>les {file.method.decisive} matchs restants d'une équipe au plus grand enjeu</td>
        </tr>
        <tr>
          <td>Profil</td>
          <td>
            notes moyennes des joueurs <b>notés</b> de la rotation, pondérées par leurs minutes. Attaque = moyenne Tir
            et Création, Défense = moyenne Rebond et Défense ; les pointillés marquent la médiane des équipes
          </td>
        </tr>
        <tr>
          <td>Données (x/y notés)</td>
          <td>
            parmi les joueurs qui reçoivent des minutes dans la rotation projetée, combien ont une note (les autres sont
            estimés à la moyenne de leur poste)
          </td>
        </tr>
      </tbody>
    </table>
  );
}

function Limits({ league }: Ctx) {
  return (
    <ul>
      <li>
        <b>Défense</b> mal mesurée par les statistiques de base (pas de +/- ni de stats avancées).
      </li>
      <li>
        <b>Rythme de jeu</b> des équipes non corrigé : une équipe qui joue vite gonfle les stats de ses joueurs.
      </li>
      {!league.proballers && (
        <li>
          <b>Sources LNB uniquement</b> : environ un tiers des minutes jouées le sont par des joueurs sans passé LNB
          récent, estimés à la moyenne de leur poste jusqu'à ce que leur saison prenne le relais. Coupes d'Europe
          ignorées (stats et fatigue).
        </li>
      )}
      <li>
        <b>Coefficients estimés</b> pour {league.proballers ? "la plupart des championnats étrangers et pour " : ""}les
        Espoirs ; les coefficients mesurés utilisent aussi les matchs de la saison en cours.
      </li>
      <li>
        <b>Rotation type</b> identique pour toutes les équipes, attribuée par GS/40 sans tenir compte des postes.
      </li>
      <li>
        <b>Absences</b> prises en compte seulement si elles sont saisies ; un absent avec une date de retour reste
        compté absent pour tous les matchs restants. Transferts en cours de saison : les arrivées hors effectif LNB sont
        saisies à la main avec leur date ; les départs ne sont pas gérés (le joueur disparaît de tout l'historique).
      </li>
      <li>
        <b>Égalités</b> : les critères « points marqués » du règlement LNB et le classement en dernier d'une équipe
        battue par forfait ne sont pas appliqués. Les critères du face-à-face s'appliquent même si les équipes à égalité
        ne se sont pas encore toutes rencontrées.
      </li>
      <li>
        <b>Pistes non retenues pour l'instant</b> : +/- pour la défense, stats avancées (USG%, on/off), notes séparées
        par poste.
      </li>
    </ul>
  );
}

export const SECTIONS: readonly Section[] = [
  { id: "vue", title: "Vue d'ensemble", body: Overview },
  { id: "donnees", title: "Données utilisées", body: Sources },
  { id: "gs", title: "Le Game Score", body: GameScore },
  { id: "ligues", title: "Conversion des autres championnats", body: Leagues },
  { id: "age", title: "Effet de l'âge", body: AgeEffect },
  { id: "historique", title: "Historique pondéré", body: History },
  { id: "lissage", title: "Lissage vers la moyenne du poste", body: Shrinkage },
  { id: "notes", title: "Les notes", body: Ratings },
  { id: "force", title: "Force des équipes", body: Strength },
  { id: "victoire", title: "Probabilité de victoire", body: WinProbability },
  { id: "simulation", title: "Simulation de la saison", body: Simulation },
  { id: "equipes", title: "Indicateurs de la page Équipes", body: Indicators },
  { id: "limites", title: "Limites connues", body: Limits },
];
