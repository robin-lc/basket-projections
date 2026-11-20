/**
 * The sections of the Méthode page, which documents the engine (engine/src/basket_engine/). The method is the same for
 * every league; what differs (sources, coefficients, calibration, zones) is shown side by side, one column per league.
 */
import type { ReactNode } from "react";
import type { LeagueTeams } from "../../data/api";
import type { Method } from "../../data/schema";
import { num, pctFr, seasonLong } from "../../lib/format";

export interface Ctx {
  /** every league with its projections, in the order of leagues.json */
  leagues: readonly LeagueTeams[];
  /** the engine constants, the same for every league (checked by schema.test.ts) */
  shared: Method;
  /** number of simulated seasons, the same for every league */
  sims: number;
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

/** "Betclic Élite", "Betclic Élite et Élite 2" */
const names = (leagues: readonly LeagueTeams[]) => leagues.map((l) => l.league.name).join(" et ");

const lnbOnly = (leagues: readonly LeagueTeams[]) => leagues.filter((l) => !l.league.proballers);
const withProballers = (leagues: readonly LeagueTeams[]) => leagues.filter((l) => l.league.proballers);

/** Marks a rule that applies to some leagues only. */
function Only({ leagues }: { leagues: readonly LeagueTeams[] }) {
  return <span className="badge">{`${names(leagues)} uniquement`}</span>;
}

interface Row {
  key: string;
  label: ReactNode;
  value: (l: LeagueTeams) => ReactNode;
  /** right-aligned numbers (default) or left-aligned text */
  text?: boolean;
}

/** A table with one column per league. */
function PerLeague({ head, rows, leagues }: { head: string; rows: readonly Row[]; leagues: readonly LeagueTeams[] }) {
  return (
    <table>
      <thead>
        <tr>
          <th>{head}</th>
          {leagues.map((l) => (
            <th key={l.league.key} className={rows.some((r) => r.text) ? undefined : "num"}>
              {l.league.name}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.key}>
            <td>{row.label}</td>
            {leagues.map((l) => (
              <td key={l.league.key} className={row.text ? undefined : "num"}>
                {row.value(l)}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Overview({ leagues }: Ctx) {
  const lnb = lnbOnly(leagues);
  const pb = withProballers(leagues);
  return (
    <>
      <p>
        Le site répond à deux questions, pour chaque ligue ({names(leagues)}) :{" "}
        <b>quel est le niveau de chaque joueur</b> cette saison, et <b>où chaque équipe va-t-elle finir</b>. Tout part
        des statistiques individuelles, match par match. La méthode est la même pour toutes les ligues ; seuls les
        paramètres mesurés sur chacune changent.
      </p>
      <div className="flow">
        {[
          "Stats des 3 saisons passées + saison en cours",
          "conversion au niveau de la ligue",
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
          <b>Tout est relatif à la ligue du joueur.</b> Une note de 100 désigne le meilleur joueur de sa ligue, pas du
          monde : une note d'Élite 2 ne se compare pas à une note de Betclic Élite.
        </li>
        <li>
          <b>On se méfie des petits échantillons.</b> Un joueur qui a peu joué est rapproché de la moyenne de son poste,
          d'autant plus qu'il a peu de minutes.
        </li>
      </ul>
      <p>Les sources diffèrent selon la ligue :</p>
      <ul>
        {lnb.length > 0 && (
          <li>
            <b>{names(lnb)} : sources LNB uniquement.</b> Aucune statistique hors LNB (étranger, NCAA, NM1) : un joueur
            qui arrive d'ailleurs part de la moyenne de son poste, et sa saison en cours prend le relais au fil des
            matchs.
          </li>
        )}
        {pb.length > 0 && (
          <li>
            <b>{names(pb)} : LNB et Proballers</b>, pour les joueurs arrivés d'autres championnats.
          </li>
        )}
      </ul>
    </>
  );
}

function Sources({ leagues, years }: Ctx) {
  const lnb = lnbOnly(leagues);
  const pb = withProballers(leagues);
  return (
    <>
      <ul>
        <li>
          <b>Ligue nationale (LNB)</b> : chaque match de chaque joueur en Betclic Élite, Élite 2, Espoirs Élite et
          Espoirs Élite 2, depuis la saison {seasonLong(oldest(years))}, ainsi que les effectifs actuels de chaque
          ligue. Les matchs de coupe d'Europe (EuroLeague, EuroCup, BCL…) ne sont pas dans les données LNB et ne
          comptent pas.
        </li>
        {pb.length > 0 && (
          <li>
            <b>Autres championnats</b> (NM1, étranger, université américaine…) <Only leagues={pb} /> : totaux par saison
            relevés sur Proballers pour les joueurs arrivés d'ailleurs. Seule la saison régulière compte, pas les
            play-offs ; un championnat déjà couvert par la LNB est pris chez la LNB. Les saisons aux minutes
            manifestement incomplètes (plus de 36 points par 40 minutes, ou des points sans minutes) sont écartées.
          </li>
        )}
        {lnb.length > 0 && (
          <li>
            <b>Rien d'autre</b> pour la {names(lnb)} : ni Proballers, ni autre site.
          </li>
        )}
      </ul>
      <p>L'effectif d'une équipe est celui de la LNB, complété par les joueurs pas encore inscrits :</p>
      <ul>
        <li>
          ceux dont le parcours LNB indique déjà ce club dans sa ligue cette saison (licence en attente…), sauf s'ils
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

function GameScore({ leagues }: Ctx) {
  const positions = [...new Set(leagues.flatMap((l) => Object.keys(l.teams.method.pos_gs40)))].sort();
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
        On l'utilise <b>par 40 minutes</b> (GS/40). À titre de repère, la moyenne de chaque ligue la saison dernière,
        pondérée par les minutes :
      </p>
      <PerLeague
        head="GS/40 moyen par poste"
        leagues={leagues}
        rows={positions.map((p) => ({
          key: p,
          label: `${p} – ${POSITIONS[p] ?? ""}`,
          value: (l: LeagueTeams) => {
            const gs = l.teams.method.pos_gs40[p];
            return gs === undefined ? "—" : num(gs, 1);
          },
        }))}
      />
    </>
  );
}

function Leagues({ leagues, shared }: Ctx) {
  const pb = withProballers(leagues);
  const allCoefs = leagues.flatMap((l) => l.teams.method.lnb_coefs);
  const abbrevs = [...new Set(allCoefs.map((c) => c.abbrev))];
  const coefOf = (l: LeagueTeams, abbrev: string) => l.teams.method.lnb_coefs.find((c) => c.abbrev === abbrev);
  const nameOf = (abbrev: string) => cleanName(allCoefs.find((c) => c.abbrev === abbrev)?.name ?? abbrev);
  // leagues whose estimated coefficients go through the measured Élite 2 one
  const bridged = leagues.flatMap((l) => {
    const e2 = coefOf(l, "PROB");
    return l.teams.method.ref !== "PROB" && e2 ? [{ l, e2 }] : [];
  });
  const fallback = pb[0]?.teams.method.unknown_fallback ?? null;
  const pbLeagues = pb[0]?.teams.method.leagues ?? [];
  return (
    <>
      <p>
        Marquer 15 points en Betclic Élite ne vaut pas 15 points en NM1. Les stats d'un autre championnat sont donc
        multipliées par un <b>coefficient</b> qui les ramène au niveau de la ligue notée, qui vaut 1 :
      </p>
      <pre>stat40 en équivalent de la ligue notée = stat40 dans sa ligue × coefficient</pre>
      <p>Le même coefficient s'applique à toutes les stats de volume : les pourcentages de réussite ne changent pas.</p>
      <h3>Coefficients calculés</h3>
      <p>
        Quand assez de joueurs ont fait le passage entre une ligue et la ligue notée d'une saison à l'autre (au moins{" "}
        {shared.calib.pairs} joueurs, avec {shared.calib.min} minutes ou plus dans chaque ligue), le coefficient est{" "}
        <b>mesuré</b> :
      </p>
      <pre>
        {`coef = Σ poids × GS/40 dans la ligue notée  ÷  Σ poids × GS/40 dans l'autre ligue
poids = le plus petit des deux volumes de minutes`}
      </pre>
      <p>
        Les passages dans les deux sens comptent (montée et descente). Chaque ligue est sa propre référence : vue de la
        Betclic Élite, l'Élite 2 vaut moins que 1 ; vue de l'Élite 2, la Betclic Élite vaut plus que 1.
      </p>
      <PerLeague
        head="Championnat LNB"
        leagues={leagues}
        rows={abbrevs.map((abbrev) => ({
          key: abbrev,
          label: nameOf(abbrev),
          value: (l: LeagueTeams) => {
            const c = coefOf(l, abbrev);
            if (!c) return "—";
            const origin =
              c.abbrev === l.teams.method.ref ? (
                <span className="badge">référence</span>
              ) : c.calibrated ? (
                <span className="badge ok">mesuré</span>
              ) : (
                <span className="badge">estimé</span>
              );
            return (
              <>
                {num(c.coef)} {origin}
              </>
            );
          },
        }))}
      />
      <p className="note">
        Biais connu : on change souvent de ligue après une saison atypique (on monte après une bonne saison, on descend
        après une mauvaise). Cela gonfle un peu le coefficient d'une ligue plus forte et baisse celui d'une ligue plus
        faible.
      </p>
      <p>
        Une ligue LNB avec trop peu de passages (les Espoirs) garde un coefficient <b>estimé</b> par rapport à l'Élite
        2. Ces minutes <b>comptent à moitié</b> pour le seuil de notation (voir plus bas).
      </p>
      {bridged.map(({ l, e2 }) => (
        <p key={l.league.key}>
          <Only leagues={[l]} /> l'estimation est ramenée à l'échelle de la ligue par le coefficient mesuré de l'Élite 2
          (<code>coef = coefficient estimé vs Élite 2 × {num(e2.coef)}</code>) :{" "}
          {l.teams.method.lnb_coefs
            .filter((c) => !c.calibrated)
            .map((c) => `${cleanName(c.name)} : ${num(c.estimate)} × ${num(e2.coef)} = ${num(c.coef)}`)
            .join(" ; ")}
          .
        </p>
      ))}
      {pb.length > 0 && (
        <>
          <h3>
            Coefficients estimés <Only leagues={pb} />
          </h3>
          <p>
            Pour les autres championnats, le coefficient est une <b>estimation</b> tirée de classements publics des
            ligues (Eurohoops, German Basketball Analytics, coefficients FIBA). Comme on ne sait pas les convertir de
            façon fiable, ces minutes <b>comptent à moitié</b> pour le seuil de notation.
            {fallback &&
              ` Un championnat absent de la liste reçoit un coefficient selon sa division : ${Object.entries(fallback)
                .map(([k, v]) => `${k === "other" ? "autre" : `D${k}`} ${num(v)}`)
                .join(", ")}.`}
          </p>
          <details>
            <summary>{`Voir les ${pbLeagues.length} coefficients estimés`}</summary>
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
                {[...pbLeagues]
                  .sort((a, b) => b.coef - a.coef)
                  .map((lg) => (
                    <tr key={`${lg.name}-${lg.country ?? ""}`}>
                      <td>{lg.name}</td>
                      <td>{lg.country ?? ""}</td>
                      <td className="num">{lg.level ?? ""}</td>
                      <td className="num">{num(lg.coef)}</td>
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

function AgeEffect({ shared, years }: Ctx) {
  const A = shared.age;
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

function History({ shared, years }: Ctx) {
  const weight = (y: number) => shared.weights[String(y)] ?? 0;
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
        La fiabilité de la ligue vaut 1 pour la ligue notée et les ligues au coefficient mesuré, ½ pour les ligues au
        coefficient estimé (dont les Espoirs). Un joueur qui a changé de club ou de ligue en cours de saison a une ligne
        par ligue, chacune convertie.
      </p>
    </>
  );
}

function Shrinkage({ shared }: Ctx) {
  const { K, season } = shared;
  const cur = seasonLong(season);
  return (
    <>
      <p>
        Un joueur qui a peu joué peut avoir des stats extrêmes par hasard. On mélange donc ses stats avec la moyenne de
        son poste dans sa ligue la saison dernière, en donnant à cette moyenne le poids de <b>K = {K} minutes</b>. Ce
        mélange se fait en deux temps.
      </p>
      <h3>1. Référence avant la saison</h3>
      <pre>{`référence40 = (historique40 × minutes retenues + moyenne du poste40 × ${K}) ÷ (minutes retenues + ${K})`}</pre>
      <p>
        Un joueur sans aucun historique part de la moyenne de son poste. Le poste est le premier chiffre du poste LNB (1
        à 5) ; un joueur sans poste prend la moyenne de toute la ligue.
      </p>
      <h3>2. Saison en cours</h3>
      <pre>{`stat40 finale = (stat40 ${cur} × minutes ${cur} + référence40 × ${K}) ÷ (minutes ${cur} + ${K})`}</pre>
      <p>
        Au fil des matchs, la saison en cours prend le dessus : à {K} minutes jouées, elle pèse autant que la référence.
      </p>
      <p className="note">
        Pourquoi {K} minutes ? Un test sur la saison dernière d'Élite 2 (prédire la 2<sup>e</sup> moitié de saison à
        partir de la 1<sup>re</sup> et des saisons précédentes) donne la plus petite erreur autour de cette valeur :
        écart moyen de 2,4 points de GS/40, contre 2,65 en ne regardant que la 1<sup>re</sup> moitié de saison.
      </p>
    </>
  );
}

function Ratings({ shared }: Ctx) {
  const { K, season, rated_min } = shared;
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
        Chaque score devient une note de 0 à 100 par <b>classement</b> parmi les joueurs notés de la même ligue :{" "}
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

function Strength({ leagues, shared }: Ctx) {
  const rotation = shared.rotation.map((minutes, i) => ({ rank: i + 1, minutes }));
  const benching = leagues.filter((l) => l.league.inactive_after !== null);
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
          Les joueurs <b>notés</b> (au moins {shared.rated_min} minutes, voir plus haut) sont classés par GS/40 et
          prennent les minutes en premier.
        </li>
        <li>
          Les autres ne complètent la rotation qu'ensuite, avec un GS/40 estimé (surtout la moyenne de leur poste). Un
          joueur non noté qui n'a <b>aucune minute dans sa ligue</b> cette saison (probablement un espoir) est exclu de
          la rotation : il reste listé, sans minutes. Avant la 1<sup>re</sup> journée, aucun joueur non noté n'a encore
          joué : tous sont exclus de la rotation de la J0.
        </li>
        {benching.map((l) => (
          <li key={l.league.key}>
            <Only leagues={[l]} /> un joueur, noté ou non, qui n'a joué{" "}
            <b>aucune minute lors des {l.league.inactive_after} derniers matchs</b> de son équipe (blessure, mise à
            l'écart, départ) est lui aussi exclu de la rotation : sans saisie à la main des absences, c'est le seul
            signal disponible dans les données LNB. Il y revient dès qu'il rejoue.
          </li>
        ))}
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

const winAt = (k: number, h: number, diff: number) => 1 / (1 + Math.exp(-(k * diff + h)));

function WinProbability({ leagues }: Ctx) {
  return (
    <>
      <p>
        Sur les saisons passées de chaque ligue (chaque équipe, chaque saison), on relie la force d'une équipe à son
        pourcentage de victoires :
      </p>
      <pre>% de victoires ≈ 50 % + b × (force − force moyenne)</pre>
      <p>
        Ici, la force d'une équipe passée est le Game Score qu'elle a <b>réellement</b> produit par match cette
        saison-là (somme des Game Scores de ses joueurs), pas une projection. Seuls les bilans d'au moins 10 matchs
        comptent. Pour un match entre deux équipes A et B, une courbe logistique de même pente au centre (k = 4 × b) :
      </p>
      <pre>
        {"P(A gagne) = 1 ÷ (1 + e"}
        <sup>−(k × (force A − force B) ± h)</sup>
        {")"}
      </pre>
      <p>
        Le terme h est l'<b>avantage du terrain</b> (+ pour l'équipe qui reçoit). Chaque ligue a ses propres valeurs :
      </p>
      <PerLeague
        head="Calibration"
        leagues={leagues}
        rows={[
          { key: "n", label: "Bilans d'équipes utilisés", value: (l) => l.teams.calibration.team_seasons },
          {
            key: "b",
            label: "b : victoires par point de force",
            value: (l) => `${num((l.teams.calibration.k / 4) * 100, 1)} %`,
          },
          { key: "k", label: "k", value: (l) => num(l.teams.calibration.k, 3) },
          { key: "h", label: "h (avantage du terrain)", value: (l) => num(l.teams.calibration.h, 3) },
          { key: "home", label: "Victoires à domicile", value: (l) => pctFr(l.teams.calibration.home_win) },
          {
            key: "plus5",
            label: "À domicile, avec 5 points de force d'avance",
            value: (l) => pctFr(winAt(l.teams.calibration.k, l.teams.calibration.h, 5)),
          },
          { key: "r2", label: "R²", value: (l) => num(l.teams.calibration.r2) },
        ]}
      />
      <p className="note">
        R² : la part des écarts de victoires que la force explique (
        {leagues.map((l) => `${Math.round(l.teams.calibration.r2 * 100)} % en ${l.league.name}`).join(", ")}). Le Game
        Score mesure surtout l'attaque ; la défense collective, le banc et le coaching n'y sont pas.
      </p>
    </>
  );
}

function Simulation({ leagues, sims }: Ctx) {
  const proa = leagues.filter((l) => l.teams.method.ref === "PROA");
  return (
    <>
      <p>
        La saison (matchs aller et retour) est simulée <b>{sims.toLocaleString("fr-FR")} fois</b>. À chaque simulation,
        chaque match restant est tiré au sort avec la probabilité ci-dessus, avec un écart de points cohérent avec cette
        probabilité (calé sur les saisons passées, écart-type d'environ{" "}
        {leagues
          .map((l) => `${num((l.teams.calibration.s * Math.PI) / Math.sqrt(3), 0)} points en ${l.league.name}`)
          .join(" et ")}
        ) ; les matchs <b>déjà joués</b> gardent leur vrai résultat et leur vrai score.
      </p>
      <p>
        Les égalités au classement sont départagées selon le <b>règlement LNB</b> (article 205.2) : victoires dans les
        matchs entre les équipes à égalité, puis différence de points dans ces matchs, puis différence de points
        générale, puis tirage au sort. Dès qu'un critère sépare une partie des équipes, on reprend depuis le début pour
        celles encore à égalité.
      </p>
      <p>On compte, sur toutes les simulations, combien de fois chaque équipe finit à chaque place :</p>
      <PerLeague
        head="Colonne"
        leagues={leagues}
        rows={[
          {
            key: "promotion",
            label: "1er",
            text: true,
            value: (l) => `probabilité de finir 1er (${l.league.labels.promotion_note})`,
          },
          {
            key: "playoffs",
            label: "Play-off",
            text: true,
            value: (l) =>
              `top ${l.teams.zones.playoffs} : ${
                l.teams.method.ref === "PROB"
                  ? `le 1er monte, les 2e à ${l.teams.zones.playoffs}e vont en play-offs`
                  : "qualifiés directement pour les play-offs"
              }`,
          },
          {
            key: "playin",
            label: "Play-in",
            text: true,
            value: (l) =>
              `top ${l.teams.zones.playin} : les ${l.teams.zones.playoffs + 1}e à ${l.teams.zones.playin}e jouent le play-in pour 2 places en play-offs`,
          },
          {
            key: "relegation",
            label: "Bas de classement",
            text: true,
            value: (l) =>
              `${l.league.labels.relegation} : les ${l.teams.zones.relegation} derniers (${l.league.labels.relegation_note})`,
          },
        ]}
      />
      {proa.length > 0 && (
        <p className="note">
          {names(proa)} : zones reprises du format 2025/26 (communiqué LNB du 26/09/2025 : 16 équipes, 30 matchs), non
          vérifiées pour 2026/27.
        </p>
      )}
      <h3>Historique par journée</h3>
      <p>
        Le curseur de la page Équipes rejoue la projection telle qu'elle était après chaque journée : les notes sont
        recalculées avec les seuls matchs joués à cette date, les absences en cours à cette date sont appliquées, et la
        suite de la saison est simulée à nouveau. Matchs joués à ce jour :{" "}
        {leagues.map((l) => `${l.teams.method.matches_played} en ${l.league.name}`).join(", ")}.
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

function Indicators({ shared }: Ctx) {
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
            pour un match restant, la zone (1<sup>re</sup> place, play-off, play-in, bas de classement) dont la
            probabilité change le plus selon le résultat : probabilité si défaite → si victoire, mesurée dans les
            simulations
          </td>
        </tr>
        <tr>
          <td>Matchs décisifs</td>
          <td>les {shared.decisive} matchs restants d'une équipe au plus grand enjeu</td>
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

function Limits({ leagues }: Ctx) {
  const lnb = lnbOnly(leagues);
  const pb = withProballers(leagues);
  return (
    <ul>
      <li>
        <b>Défense</b> mal mesurée par les statistiques de base (pas de +/- ni de stats avancées).
      </li>
      <li>
        <b>Rythme de jeu</b> des équipes non corrigé : une équipe qui joue vite gonfle les stats de ses joueurs.
      </li>
      {lnb.length > 0 && (
        <li>
          <b>Sources LNB uniquement</b> en {names(lnb)} : environ un tiers des minutes jouées le sont par des joueurs
          sans passé LNB récent, estimés à la moyenne de leur poste jusqu'à ce que leur saison prenne le relais. Coupes
          d'Europe ignorées (stats et fatigue).
        </li>
      )}
      <li>
        <b>Coefficients estimés</b> pour les Espoirs
        {pb.length > 0 && ` et, en ${names(pb)}, pour la plupart des championnats étrangers`} ; les coefficients mesurés
        utilisent aussi les matchs de la saison en cours.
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
