/**
 * The sections of the Méthode page, which documents the engine (engine/src/basket_engine/). The method is the same for
 * every league; what differs (sources, coefficients, calibration, zones) is shown side by side, one column per league.
 */
import type { ReactNode } from "react";
import type { LeagueTeams } from "../../data/api";
import type { Method } from "../../data/schema";
import { num, pctFr, seasonLong } from "../../lib/format";
import { Pipeline } from "./Pipeline";
import { Formula, Formulas, Frac, M, N, O, P, Sqrt, Sum, Sup, T, V } from "./math";

export interface Ctx {
  /** every league with its projections and its Elo ratings, in the order of leagues.json */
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

const POSITIONS: Record<string, string> = {
  1: "Meneur",
  2: "Arrière",
  3: "Ailier",
  4: "Ailier fort",
  5: "Pivot",
};

const cleanName = (name: string) => name.replace("France ", "").replace("Elite", "Élite");

const oldest = (years: number[]) => years[years.length - 1] ?? 0;

/** "Betclic Élite", "Betclic Élite et Élite 2" */
const names = (leagues: readonly LeagueTeams[]) => leagues.map((l) => l.league.name).join(" et ");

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
function PerLeague({
  head,
  rows,
  leagues,
}: {
  head: string;
  rows: readonly Row[];
  leagues: readonly LeagueTeams[];
}) {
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

function Overview({ leagues, sims }: Ctx) {
  return (
    <>
      <p>
        Le site répond à deux questions, pour chaque ligue ({names(leagues)}) :{" "}
        <b>quel est le niveau de chaque joueur</b> cette saison, et{" "}
        <b>où chaque équipe va-t-elle finir</b>. Tout part des statistiques individuelles, match par
        match. La méthode est la même pour toutes les ligues ; seuls les paramètres mesurés sur
        chacune changent.
      </p>
      <p>
        Le modèle décrit ici s'appelle <b>Scout</b>. Comme un recruteur, il juge les joueurs un par
        un pour en déduire la force de leur équipe, là où l'Elo ne regarde que les résultats. C'est
        lui qui produit les projections et les pronostics du site.
      </p>
      <Pipeline sims={sims} />
      <p>Trois principes guident les calculs :</p>
      <ul>
        <li>
          <b>Tout est relatif à la ligue du joueur.</b> Une note de 100 désigne le meilleur joueur
          de sa ligue, pas du monde : une note d'Élite 2 ne se compare pas à une note de Betclic
          Élite.
        </li>
        <li>
          <b>On se méfie des petits échantillons.</b> Un joueur qui a peu joué est rapproché de la
          moyenne de son poste, d'autant plus qu'il a peu de minutes.
        </li>
        <li>
          <b>Sources LNB uniquement.</b> Aucune statistique hors LNB (étranger, NCAA, NM1) : un
          joueur qui arrive d'ailleurs part de la moyenne de son poste, et sa saison en cours prend
          le relais au fil des matchs.
        </li>
      </ul>
    </>
  );
}

function Sources({ years }: Ctx) {
  return (
    <>
      <ul>
        <li>
          <b>Ligue nationale (LNB)</b> : chaque match de chaque joueur en Betclic Élite, Élite 2,
          Espoirs Élite et Espoirs Élite 2, depuis la saison {seasonLong(oldest(years))}, ainsi que
          les effectifs actuels de chaque ligue.
        </li>
        <li>
          <b>Rien d'autre</b> : aucun autre site ni championnat. Les matchs de coupe d'Europe
          (EuroLeague, EuroCup, BCL…) ne sont pas dans les données LNB et ne comptent pas.
        </li>
      </ul>
      <p>
        L'effectif d'une équipe est celui de la LNB, complété par les joueurs dont le parcours
        indique déjà le club cette saison et qui y ont une licence, mais n'apparaissent pas encore
        dans l'effectif officiel. Ni l'effectif ni les absences ne sont saisis à la main : chaque
        joueur a les <b>dates de sa licence</b> dans le club, données par la LNB, et ses absences
        sont déduites des feuilles de match (voir « Force des équipes »).
      </p>
      <ul>
        <li>
          <b>Arrivée</b> : un joueur ne compte pas pour les journées jouées avant le début de sa
          licence (ou son premier match, s'il est plus tôt).
        </li>
        <li>
          <b>Licence plus courte que la saison</b> (joker médical, contrat court) : le joueur compte
          comme les autres tant que sa licence court, puis il est considéré parti. Aucun lien n'est
          fait avec le blessé qu'il remplace.
        </li>
        <li>
          <b>Badge « Pigiste médical »</b> : une licence plus courte que la saison, signée après son
          début. La LNB ne précise pas qu'il s'agit d'un pigiste médical : c'est une déduction, un
          contrat court pour une autre raison aurait le même badge.
        </li>
        <li>
          <b>Départ</b> : un joueur dont la licence est terminée ne reçoit plus de minutes et
          apparaît comme « parti ».
        </li>
        <li>
          Un transfert entre deux clubs n'est pris en compte qu'une fois enregistré par la LNB.
        </li>
      </ul>
      <p>
        Pour chaque saison et chaque ligue, on utilise : matchs, minutes, points, tirs réussis et
        tentés, lancers francs réussis et tentés, rebonds offensifs et défensifs, passes décisives,
        interceptions, contres, balles perdues et fautes.
      </p>
      <p>
        Toutes les stats sont ramenées <b>à 40 minutes</b> (la durée d'un match) :{" "}
        <M>
          <V sub="40">stat</V>
          <O>=</O>
          <Frac num={<V>stat</V>} den={<V>minutes</V>} />
          <O>×</O>
          <N>40</N>
        </M>
        . Cela permet de comparer un titulaire et un remplaçant.
      </p>
    </>
  );
}

function GameScore({ leagues }: Ctx) {
  const positions = [
    ...new Set(leagues.flatMap((l) => Object.keys(l.teams.method.pos_gs40))),
  ].toSorted();
  return (
    <>
      <p>
        La mesure de référence est le <b>Game Score</b> (John Hollinger), qui résume en un nombre la
        production d'un joueur :
      </p>
      <Formulas>
        <Formula lhs={<V>GS</V>}>
          <V>points</V>
          <O>+</O>
          <N>0,4</N>
          <O>×</O>
          <V>tirs réussis</V>
          <O>−</O>
          <N>0,7</N>
          <O>×</O>
          <V>tirs tentés</V>
        </Formula>
        <Formula>
          <O>−</O>
          <N>0,4</N>
          <O>×</O>
          <V>lancers ratés</V>
          <O>+</O>
          <N>0,7</N>
          <O>×</O>
          <V>rebonds off.</V>
        </Formula>
        <Formula>
          <O>+</O>
          <N>0,3</N>
          <O>×</O>
          <V>rebonds déf.</V>
          <O>+</O>
          <V>interceptions</V>
          <O>+</O>
          <N>0,7</N>
          <O>×</O>
          <V>passes</V>
        </Formula>
        <Formula>
          <O>+</O>
          <N>0,7</N>
          <O>×</O>
          <V>contres</V>
          <O>−</O>
          <N>0,4</N>
          <O>×</O>
          <V>fautes</V>
          <O>−</O>
          <V>balles perdues</V>
        </Formula>
      </Formulas>
      <p>
        On l'utilise <b>par 40 minutes</b> (GS/40). À titre de repère, la moyenne de chaque ligue la
        saison dernière, pondérée par les minutes :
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

const coefOf = (l: LeagueTeams, abbrev: string) =>
  l.teams.method.lnb_coefs.find((c) => c.abbrev === abbrev);

function coefValue(l: LeagueTeams, abbrev: string): ReactNode {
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
}

function Leagues({ leagues, shared }: Ctx) {
  const allCoefs = leagues.flatMap((l) => l.teams.method.lnb_coefs);
  const abbrevs = [...new Set(allCoefs.map((c) => c.abbrev))];
  const nameOf = (abbrev: string) =>
    cleanName(allCoefs.find((c) => c.abbrev === abbrev)?.name ?? abbrev);
  // leagues whose estimated coefficients go through the measured Élite 2 one
  const bridged = leagues.flatMap((l) => {
    const e2 = coefOf(l, "PROB");
    return l.teams.method.ref !== "PROB" && e2 ? [{ l, e2 }] : [];
  });
  return (
    <>
      <p>
        Marquer 15 points en Élite 2 ou en Espoirs ne vaut pas 15 points en Betclic Élite. Les stats
        d'une autre ligue LNB sont donc multipliées par un <b>coefficient</b> qui les ramène au
        niveau de la ligue notée, qui vaut 1 :
      </p>
      <Formula
        lhs={
          <>
            <V sub="40">stat</V>
            <P>
              <T>ligue notée</T>
            </P>
          </>
        }
      >
        <V sub="40">stat</V>
        <P>
          <T>sa ligue</T>
        </P>
        <O>×</O>
        <V>coefficient</V>
      </Formula>
      <p>
        Le même coefficient s'applique à toutes les stats de volume : les pourcentages de réussite
        ne changent pas.
      </p>
      <h3>Coefficients calculés</h3>
      <p>
        Quand assez de joueurs ont fait le passage entre une ligue et la ligue notée d'une saison à
        l'autre (au moins {shared.calib.pairs} joueurs, avec {shared.calib.min} minutes ou plus dans
        chaque ligue), le coefficient est <b>mesuré</b> :
      </p>
      <Formula
        note={
          <>
            <M>
              <V>poids</V>
            </M>{" "}
            : le plus petit des deux volumes de minutes du joueur.
          </>
        }
        lhs={<V>coef</V>}
      >
        <Frac
          num={
            <>
              <Sum />
              <V>poids</V>
              <O>×</O>
              <V sub="40">GS</V>
              <P>
                <T>ligue notée</T>
              </P>
            </>
          }
          den={
            <>
              <Sum />
              <V>poids</V>
              <O>×</O>
              <V sub="40">GS</V>
              <P>
                <T>autre ligue</T>
              </P>
            </>
          }
        />
      </Formula>
      <p>
        Les passages dans les deux sens comptent (montée et descente). Chaque ligue est sa propre
        référence : vue de la Betclic Élite, l'Élite 2 vaut moins que 1 ; vue de l'Élite 2, la
        Betclic Élite vaut plus que 1.
      </p>
      <PerLeague
        head="Championnat LNB"
        leagues={leagues}
        rows={abbrevs.map((abbrev) => ({
          key: abbrev,
          label: nameOf(abbrev),
          value: (l: LeagueTeams) => coefValue(l, abbrev),
        }))}
      />
      <p className="note">
        Biais connu : on change souvent de ligue après une saison atypique (on monte après une bonne
        saison, on descend après une mauvaise). Cela gonfle un peu le coefficient d'une ligue plus
        forte et baisse celui d'une ligue plus faible.
      </p>
      <p>
        Une ligue LNB avec trop peu de passages (les Espoirs) garde un coefficient <b>estimé</b> par
        rapport à l'Élite 2. Ces minutes <b>comptent à moitié</b> pour le seuil de notation (voir
        plus bas).
      </p>
      {bridged.map(({ l, e2 }) => (
        <p key={l.league.key}>
          <Only leagues={[l]} /> l'estimation est ramenée à l'échelle de la ligue par le coefficient
          mesuré de l'Élite 2 (
          <M>
            <V>coef</V>
            <O>=</O>
            <V>coefficient estimé</V>
            <P>
              <T>vs Élite 2</T>
            </P>
            <O>×</O>
            <N>{num(e2.coef)}</N>
          </M>
          ) :{" "}
          {l.teams.method.lnb_coefs
            .filter((c) => !c.calibrated)
            .map(
              (c) => `${cleanName(c.name)} : ${num(c.estimate)} × ${num(e2.coef)} = ${num(c.coef)}`,
            )
            .join(" ; ")}
          .
        </p>
      ))}
    </>
  );
}

function AgeEffect({ shared, years }: Ctx) {
  const A = shared.age;
  const first = seasonLong(oldest(years));
  return (
    <>
      <p>
        Un jeune joueur progresse, un joueur âgé décline. Les saisons passées sont donc ajustées,
        pour chaque année qui les sépare de la saison en cours :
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
        L'âge est recalculé pour chaque année (année − année de naissance) : un joueur de 24 ans en{" "}
        {first} reçoit × {num(A.up)} pour cette année-là, puis rien les années suivantes, à 25 et 26
        ans. Sans date de naissance, pas d'ajustement.
      </p>
      <p>
        Exemple : la saison {first} d'un joueur de 20 ans est multipliée par{" "}
        <M>
          <Sup base={<N>{num(A.up)}</N>} exp={<N>{years.length}</N>} />
          <O>≈</O>
          <N>{num(A.up ** years.length)}</N>
        </M>
        .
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
        Chaque saison est d'abord convertie (ligue et âge), puis on fait une moyenne pondérée par le
        poids <b>et</b> les minutes jouées :
      </p>
      <Formula lhs={<V sub="40">historique</V>}>
        <Frac
          num={
            <>
              <Sum />
              <V>poids</V>
              <O>×</O>
              <V>minutes</V>
              <O>×</O>
              <V sub="40">stat</V>
              <P>
                <T>convertie</T>
              </P>
            </>
          }
          den={
            <>
              <Sum />
              <V>poids</V>
              <O>×</O>
              <V>minutes</V>
            </>
          }
        />
      </Formula>
      <p>
        On calcule aussi les <b>minutes retenues</b>, qui mesurent combien on peut faire confiance à
        cet historique :
      </p>
      <Formula lhs={<V>minutes retenues</V>}>
        <Sum />
        <Frac num={<V>poids</V>} den={<N>{Math.max(...years.map(weight))}</N>} />
        <O>×</O>
        <V>minutes</V>
        <O>×</O>
        <V>fiabilité de la ligue</V>
      </Formula>
      <p>
        La fiabilité de la ligue vaut 1 pour la ligue notée et les ligues au coefficient mesuré, ½
        pour les ligues au coefficient estimé (dont les Espoirs). Un joueur qui a changé de club ou
        de ligue en cours de saison a une ligne par ligue, chacune convertie.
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
        Un joueur qui a peu joué peut avoir des stats extrêmes par hasard. On mélange donc ses stats
        avec la moyenne de son poste dans sa ligue la saison dernière, en donnant à cette moyenne le
        poids de <b>K = {K} minutes</b>. Ce mélange se fait en deux temps.
      </p>
      <h3>1. Référence avant la saison</h3>
      <Formula lhs={<V sub="40">référence</V>}>
        <Frac
          num={
            <>
              <V sub="40">historique</V>
              <O>×</O>
              <V>minutes retenues</V>
              <O>+</O>
              <V sub="40">moyenne du poste</V>
              <O>×</O>
              <N>{K}</N>
            </>
          }
          den={
            <>
              <V>minutes retenues</V>
              <O>+</O>
              <N>{K}</N>
            </>
          }
        />
      </Formula>
      <p>
        Un joueur sans aucun historique part de la moyenne de son poste. Le poste est le premier
        chiffre du poste LNB (1 à 5) ; un joueur sans poste prend la moyenne de toute la ligue.
      </p>
      <h3>2. Saison en cours</h3>
      <Formula
        note={
          <>
            <M>
              <V sub="40">stat</V>
            </M>{" "}
            et{" "}
            <M>
              <V>minutes</V>
            </M>{" "}
            : celles de la saison {cur}.
          </>
        }
        lhs={<V sub="40">stat finale</V>}
      >
        <Frac
          num={
            <>
              <V sub="40">stat</V>
              <O>×</O>
              <V>minutes</V>
              <O>+</O>
              <V sub="40">référence</V>
              <O>×</O>
              <N>{K}</N>
            </>
          }
          den={
            <>
              <V>minutes</V>
              <O>+</O>
              <N>{K}</N>
            </>
          }
        />
      </Formula>
      <p>
        Au fil des matchs, la saison en cours prend le dessus : à {K} minutes jouées, elle pèse
        autant que la référence.
      </p>
      <p className="note">
        Pourquoi {K} minutes ? Un test sur la saison dernière d'Élite 2 (prédire la 2<sup>e</sup>{" "}
        moitié de saison à partir de la 1<sup>re</sup> et des saisons précédentes) donne la plus
        petite erreur autour de cette valeur : écart moyen de 2,4 points de GS/40, contre 2,65 en ne
        regardant que la 1<sup>re</sup> moitié de saison.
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
            <td>
              <M>
                <V>points</V>
                <O>×</O>
                <V>TS%</V>
              </M>
              , avec l'efficacité au tir{" "}
              <M>
                <V>TS%</V>
                <O>=</O>
                <Frac
                  num={<V>points</V>}
                  den={
                    <>
                      <N>2</N>
                      <O>×</O>
                      <P>
                        <V>tirs tentés</V>
                        <O>+</O>
                        <N>0,44</N>
                        <O>×</O>
                        <V>lancers tentés</V>
                      </P>
                    </>
                  }
                />
              </M>
            </td>
          </tr>
          <tr>
            <td>
              <b>Création</b>
            </td>
            <td>
              <M>
                <V>passes</V>
                <O>−</O>
                <N>0,5</N>
                <O>×</O>
                <V>balles perdues</V>
              </M>
            </td>
          </tr>
          <tr>
            <td>
              <b>Rebond</b>
            </td>
            <td>
              <M>
                <N>0,7</N>
                <O>×</O>
                <V>rebonds offensifs</V>
                <O>+</O>
                <N>0,3</N>
                <O>×</O>
                <V>rebonds défensifs</V>
              </M>
            </td>
          </tr>
          <tr>
            <td>
              <b>Défense</b>
            </td>
            <td>
              <M>
                <V>interceptions</V>
                <O>+</O>
                <N>0,7</N>
                <O>×</O>
                <V>contres</V>
              </M>
            </td>
          </tr>
        </tbody>
      </table>
      <p>
        Chaque score devient une note de 0 à 100 par <b>classement</b> parmi les joueurs notés de la
        même ligue :{" "}
        <M>
          <V>note</V>
          <O>=</O>
          <N>100</N>
          <O>×</O>
          <Frac
            num={<V>rang</V>}
            den={
              <>
                <V>nombre de joueurs</V>
                <O>−</O>
                <N>1</N>
              </>
            }
          />
        </M>
        , les ex-aequo recevant la moyenne de leurs rangs. 100 = meilleur de la ligue, 50 = joueur
        médian, 0 = le plus faible. Les notes sont donc réparties uniformément.
      </p>
      <p className="note">
        La note Défense est la plus fragile : les statistiques classiques mesurent mal la défense.
        Les notes Rebond et Défense ne sont pas corrigées par poste : les intérieurs y sont
        naturellement mieux classés.
      </p>
      <h3>Seuil de notation</h3>
      <p>
        Un joueur a un <b>GS/40 et des notes</b> dès que{" "}
        <M>
          <V>minutes retenues</V>
          <O>+</O>
          <V sub={cur}>minutes</V>
          <O>≥</O>
          <N>{rated_min}</N>
        </M>{" "}
        (un nouvel arrivant sans historique : 4 ou 5 matchs). En dessous, son estimation est presque
        entièrement la moyenne de son poste : un test sur 2025/26 montre qu'elle ne fait alors pas
        mieux que cette moyenne.
      </p>
      <p>
        Jusqu'à <b>{K} minutes</b>, la note est <b>provisoire</b> (affichée en gris) : l'estimation
        se trompe à peu près autant qu'au-delà, mais elle sépare moins bien les joueurs, car elle
        reste proche de la moyenne du poste. Le même seuil vaut pour l'affichage du GS/40, les notes
        et la rotation des équipes.
      </p>
      <h3>Fiabilité</h3>
      <p>
        La fiabilité indique la part des données propres au joueur (historique + saison) dans ses
        stats finales, le reste venant de la moyenne du poste :
      </p>
      <Formula lhs={<V>fiabilité</V>}>
        <N>1</N>
        <O>−</O>
        <Frac
          num={<Sup base={<N>{K}</N>} exp={<N>2</N>} />}
          den={
            <>
              <P>
                <V sub={cur}>minutes</V>
                <O>+</O>
                <N>{K}</N>
              </P>
              <O>×</O>
              <P>
                <V>minutes retenues</V>
                <O>+</O>
                <N>{K}</N>
              </P>
            </>
          }
        />
      </Formula>
    </>
  );
}

function Strength({ shared }: Ctx) {
  const rotation = shared.rotation.map((minutes, i) => ({ rank: i + 1, minutes }));
  return (
    <>
      <p>
        La force d'une équipe est le <b>Game Score qu'elle devrait produire par match</b>. Ses
        joueurs reçoivent des minutes selon une rotation type de 10 joueurs (200 minutes = 5 joueurs
        × 40 minutes) :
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
      <Formula lhs={<V>force</V>}>
        <Frac
          num={
            <>
              <Sum />
              <V>minutes</V>
              <O>×</O>
              <V sub="40">GS</V>
            </>
          }
          den={<N>40</N>}
        />
      </Formula>
      <p>
        Avec moins de 10 joueurs disponibles, la moyenne des GS/40 (pondérée par les minutes
        distribuées) est ramenée à 200 minutes.
      </p>
      <ul>
        <li>
          Les joueurs <b>notés</b> (au moins {shared.rated_min} minutes, voir plus haut) sont
          classés par GS/40 et prennent les minutes en premier.
        </li>
        <li>
          Les autres ne complètent la rotation qu'ensuite, avec un GS/40 estimé (surtout la moyenne
          de leur poste). Une fois que son équipe a joué, un joueur non noté qui n'a{" "}
          <b>aucune minute dans sa ligue</b> cette saison (probablement un espoir) est exclu de la
          rotation : il reste listé, sans minutes.
        </li>
        <li>
          <b>Exception, les recrues de la saison</b> (pigiste médical ou autre signature après le
          premier match) : une fois qu'elles ont joué, elles sont classées avec les joueurs notés,
          selon leur GS/40 estimé, même sans note. Un club recrute en cours de saison pour faire
          jouer le joueur ; tant qu'il a peu de minutes, son estimation reste surtout la moyenne de
          son poste (par exemple, avec 81 minutes : 24 % ses matchs, 76 % la moyenne du poste).
        </li>
        <li>
          <b>Avant le premier match d'une équipe</b> (la J0), personne n'a encore de minutes : ses
          joueurs non notés restent dans la rotation, estimés à la moyenne de leur poste, et le
          badge « Données » de la page Projections les compte comme non notés. Ceux qui sortent des
          Espoirs (minutes Espoirs, pas de minutes pro la saison passée) passent après les autres.
          Une équipe qui a beaucoup recruté hors LNB est donc projetée, à la J0, avec une large part
          de joueurs « moyens » à leur poste.
        </li>
        <li>
          <b>Absences, détectées automatiquement</b> : un joueur qui n'a joué aucune minute lors des
          3 derniers matchs de son équipe (comptés pendant sa licence) est considéré absent, à
          partir de ce 3<sup>e</sup> match : rien n'est rétroactif, ni dans le calcul, ni dans
          l'affichage. La cause n'est pas connue (blessure, mise à l'écart, choix de l'entraîneur).
          Aucune date de retour n'est supposée : il ne reçoit aucune minute pour toute la suite de
          la saison, et revient dans la rotation dès qu'il rejoue un match. Les suivants remontent
          dans la rotation.
        </li>
        <li>
          La page <b>Absences</b> garde l'historique de la saison : chaque absence qui a changé la
          projection d'au moins une journée (le joueur aurait fait partie de la rotation, les autres
          absents restant absents), avec sa date de début (3<sup>e</sup> match manqué), sa date de
          retour (premier match rejoué) ou son statut en cours. Les absences des joueurs qui ne
          seraient pas entrés dans la rotation (fin de banc, espoirs) ne changent rien à la
          projection et n'y figurent pas.
        </li>
        <li>
          Les joueurs <b>partis</b> (licence terminée, voir « Données utilisées ») ne reçoivent plus
          de minutes ; les pigistes médicaux comptent jusqu'à la fin de leur licence.
        </li>
      </ul>
      <p>
        Cette force ne vient que des joueurs. Elle est ensuite corrigée par les résultats de la
        saison (voir « Correction par les résultats ») : le tableau des équipes affiche la force
        corrigée, en écart avec la moyenne des équipes de la ligue.
      </p>
    </>
  );
}

const winAt = (k: number, h: number, diff: number) => 1 / (1 + Math.exp(-(k * diff + h)));

const seasonList = (years: readonly number[]) => years.map(seasonLong).join(", ");

function WinProbability({ leagues }: Ctx) {
  return (
    <>
      <p>
        Pour savoir ce que vaut un écart de force, les{" "}
        <b>saisons passées sont rejouées journée par journée</b>. Avant chaque journée, la force de
        chaque équipe est calculée comme elle l'aurait été ce jour-là : notes des joueurs avec les
        seuls matchs déjà joués, absences connues à cette date, rien de ce qui s'est passé ensuite.
        On relie alors l'écart de force prévu à l'écart de points réel du match :
      </p>
      <Formula lhs={<V>écart de points attendu</V>}>
        <mi>β</mi>
        <O>×</O>
        <P>
          <V>force A</V>
          <O>−</O>
          <V>force B</V>
        </P>
        <O>±</O>
        <V>avantage du terrain</V>
      </Formula>
      <p>Une courbe logistique transforme cet écart attendu en probabilité de victoire :</p>
      <Formula
        lhs={
          <>
            <mi>P</mi>
            <P>
              <T>A gagne</T>
            </P>
          </>
        }
      >
        <Frac
          num={<N>1</N>}
          den={
            <>
              <N>1</N>
              <O>+</O>
              <Sup
                base={<mi>e</mi>}
                exp={
                  <>
                    <O>−</O>
                    <V>écart attendu</V>
                    <O>/</O>
                    <mi>s</mi>
                  </>
                }
              />
            </>
          }
        />
      </Formula>
      <p>Chaque ligue a ses propres valeurs :</p>
      <PerLeague
        head="Calibration"
        leagues={leagues}
        rows={[
          {
            key: "seasons",
            label: "Saisons rejouées",
            value: (l) => seasonList(l.teams.calibration.seasons),
          },
          { key: "n", label: "Matchs rejoués", value: (l) => l.teams.calibration.games },
          {
            key: "beta",
            label: "β : points d'écart par point de force",
            value: (l) => num(l.teams.calibration.beta),
          },
          {
            key: "home",
            label: "Avantage du terrain (points)",
            value: (l) => num(l.teams.calibration.h * l.teams.calibration.s, 1),
          },
          { key: "s", label: "s (points)", value: (l) => num(l.teams.calibration.s, 1) },
          {
            key: "homewin",
            label: "Victoires à domicile",
            value: (l) => pctFr(l.teams.calibration.home_win),
          },
          {
            key: "plus5",
            label: "À domicile, avec 5 points de force d'avance",
            value: (l) => pctFr(winAt(l.teams.calibration.k, l.teams.calibration.h, 5)),
          },
        ]}
      />
      <p className="note">
        Les effectifs des saisons passées sont reconstitués à partir des feuilles de match : ce sont
        les joueurs qui ont réellement joué pour l'équipe, ce qu'on ne sait pas à l'avance. Ces
        saisons ont aussi moins d'historique (une ou deux saisons précédentes, contre trois pour la
        saison en cours).
      </p>
    </>
  );
}

function Results({ leagues, shared }: Ctx) {
  return (
    <>
      <p>
        Les notes des joueurs ne voient pas tout : défense collective, complémentarité, coaching.
        Les <b>résultats de la saison</b> disent ce qui leur échappe. Pour chaque match joué, on
        mesure la surprise :
      </p>
      <Formula
        lhs={<V>surprise</V>}
        note="Écart de points du match, l'attendu d'après la force des joueurs."
      >
        <V>écart réel</V>
        <O>−</O>
        <V>écart attendu</V>
      </Formula>
      <p>
        L'écart attendu est celui d'<b>avant le match</b>, avec les absents de ce jour-là : une
        blessure déjà comptée dans la force des joueurs n'est pas comptée une seconde fois. L'écart
        réel est plafonné à {shared.margin_cap} points : une victoire plus large n'en dit pas plus.
        Chaque équipe reçoit alors une <b>correction</b>, celle qui explique le mieux ses surprises
        compte tenu de ses adversaires, ramenée vers zéro tant qu'elle a peu joué :
      </p>
      <Formulas>
        <Formula lhs={<V>correction</V>} rel="≈">
          <V>surprise moyenne</V>
          <O>×</O>
          <Frac
            num={<V>matchs joués</V>}
            den={
              <>
                <V>matchs joués</V>
                <O>+</O>
                <mi>N</mi>
              </>
            }
          />
        </Formula>
        <Formula lhs={<V>force de l'équipe</V>}>
          <V>force des joueurs</V>
          <O>+</O>
          <Frac num={<V>correction</V>} den={<mi>β</mi>} />
        </Formula>
      </Formulas>
      <p>
        N est le nombre de matchs que « vaut » la force des joueurs : après N matchs, les résultats
        pèsent autant qu'elle. C'est la valeur qui donne les meilleurs pronostics sur les saisons
        rejouées de <b>toutes les ligues réunies</b> : deux saisons par ligue ne suffisent pas à
        régler un N propre à chacune.
      </p>
      <PerLeague
        head="Correction"
        leagues={leagues}
        rows={[
          { key: "n", label: "N (matchs)", value: (l) => l.teams.calibration.prior_games },
          {
            key: "max",
            label: "Plus grande correction actuelle (points de force)",
            value: (l) => {
              const latest = l.teams.history[l.teams.history.length - 1];
              const all = Object.values(latest?.teams ?? {}).map((t) => Math.abs(t.correction));
              return num(Math.max(0, ...all), 1);
            },
          },
        ]}
      />
      <p className="note">
        Avant le premier match, la correction vaut zéro. Dans le tableau des équipes, le survol de
        la colonne Force donne la part qui vient des résultats.
      </p>
    </>
  );
}

const spread = (l: LeagueTeams, played: number) =>
  l.teams.calibration.sigma /
  l.teams.calibration.beta /
  Math.sqrt(played + l.teams.calibration.prior_games);

function Simulation({ leagues, sims }: Ctx) {
  const proa = leagues.filter((l) => l.teams.method.ref === "PROA");
  return (
    <>
      <p>
        La saison (matchs aller et retour) est simulée <b>{sims.toLocaleString("fr-FR")} fois</b>. À
        chaque simulation, chaque match restant est tiré au sort avec la probabilité ci-dessus, avec
        un écart de points cohérent avec cette probabilité ; les matchs <b>déjà joués</b> gardent
        leur vrai résultat et leur vrai score.
      </p>
      <p>
        La force d'une équipe n'est qu'une <b>estimation</b>. Chaque simulation tire donc, pour
        chaque équipe, une force autour de cette estimation, et la garde pour tous ses matchs
        restants : une équipe peut être meilleure ou moins bonne que prévu sur toute la fin de
        saison. La marge d'erreur diminue quand les résultats s'accumulent :
      </p>
      <Formula lhs={<V>écart-type de la force</V>}>
        <Frac
          num={<mi>σ</mi>}
          den={
            <>
              <mi>β</mi>
              <Sqrt>
                <V>matchs joués</V>
                <O>+</O>
                <mi>N</mi>
              </Sqrt>
            </>
          }
        />
      </Formula>
      <PerLeague
        head="Marge d'erreur sur la force (écart-type)"
        leagues={leagues}
        rows={[
          {
            key: "sigma",
            label: "σ : écart-type d'un match (points)",
            value: (l) => num(l.teams.calibration.sigma, 1),
          },
          {
            key: "j0",
            label: "Avant la saison (points de force)",
            value: (l) => num(spread(l, 0), 1),
          },
          { key: "j10", label: "Après 10 matchs", value: (l) => num(spread(l, 10), 1) },
          { key: "j25", label: "Après 25 matchs", value: (l) => num(spread(l, 25), 1) },
        ]}
      />
      <p className="note">
        Sans ce tirage, les probabilités de fin de saison étaient trop tranchées : sur les saisons
        rejouées, le bilan final d'une équipe tombait dans l'intervalle annoncé à 80 % un peu plus
        d'une fois sur deux en début de saison, contre environ trois fois sur quatre avec le tirage.
      </p>
      <p>
        Les égalités au classement sont départagées selon le <b>règlement LNB</b> (article 205.2) :
        victoires dans les matchs entre les équipes à égalité, puis différence de points dans ces
        matchs, puis différence de points générale, puis tirage au sort. Dès qu'un critère sépare
        une partie des équipes, on reprend depuis le début pour celles encore à égalité.
      </p>
      <p>
        On compte, sur toutes les simulations, combien de fois chaque équipe finit à chaque place :
      </p>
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
          {names(proa)} : zones reprises du format 2025/26 (communiqué LNB du 26/09/2025 : 16
          équipes, 30 matchs), non vérifiées pour 2026/27.
        </p>
      )}
      <h3>Historique par journée</h3>
      <p>
        Le curseur de la page Projections rejoue la projection telle qu'elle était après chaque
        journée : les notes sont recalculées avec les seuls matchs joués à cette date, les absences
        en cours à cette date sont appliquées, la correction ne connaît que les résultats de cette
        date, et la suite de la saison est simulée à nouveau. Matchs joués à ce jour :{" "}
        {leagues.map((l) => `${l.teams.method.matches_played} en ${l.league.name}`).join(", ")}.
      </p>
      <p>
        La date d'une journée est celle de son dernier match joué à temps, avant que la journée
        suivante commence (la J0 : le jour du premier match joué ; la dernière journée :
        aujourd'hui) : un match reporté compte à partir de la journée où il est joué. Toutes les
        journées utilisent l'effectif actuel (un joueur parti disparaît de tout l'historique, une
        recrue datée n'apparaît qu'après son arrivée). Les coefficients de ligue, eux, sont ceux de
        la date de la journée : ils ignorent les matchs joués ensuite, dans toutes les ligues.
      </p>
    </>
  );
}

const brierCell = (x: number | null) => (x === null ? "—" : num(x, 3));

function Quality({ leagues }: Ctx) {
  const heldOut = leagues.every((l) => l.teams.calibration.held_out);
  return (
    <>
      <p>
        Un pronostic se juge avec le <b>score de Brier</b> : l'écart entre la probabilité annoncée
        et le résultat (1 si l'équipe qui reçoit gagne, 0 sinon), au carré, en moyenne sur tous les
        matchs.
      </p>
      <Formulas>
        <Formula
          lhs={
            <>
              <T>annoncer 70 %, gagner :</T>
              <Sup
                base={
                  <P>
                    <N>0,7</N>
                    <O>−</O>
                    <N>1</N>
                  </P>
                }
                exp={<N>2</N>}
              />
            </>
          }
        >
          <N>0,09</N>
        </Formula>
        <Formula
          lhs={
            <>
              <T>annoncer 70 %, perdre :</T>
              <Sup
                base={
                  <P>
                    <N>0,7</N>
                    <O>−</O>
                    <N>0</N>
                  </P>
                }
                exp={<N>2</N>}
              />
            </>
          }
        >
          <N>0,49</N>
        </Formula>
      </Formulas>
      <p>
        Plus le score est bas, mieux c'est : 0 est parfait, 0,25 est celui de qui annonce toujours
        50 %. Le repère utile est « le terrain seul » : toujours donner à l'équipe qui reçoit son
        taux de victoires habituel. Un modèle qui ne fait pas mieux n'apporte rien.
      </p>
      <PerLeague
        head="Score de Brier"
        leagues={leagues}
        rows={[
          {
            key: "pn",
            label: "Saisons rejouées : matchs",
            value: (l) => l.teams.calibration.games,
          },
          {
            key: "pm",
            label: "Saisons rejouées : modèle Scout",
            value: (l) => num(l.teams.calibration.brier, 3),
          },
          {
            key: "ph",
            label: "Saisons rejouées : terrain seul",
            value: (l) => num(l.teams.calibration.brier_home, 3),
          },
          { key: "cn", label: "Saison en cours : matchs", value: (l) => l.teams.accuracy.games },
          {
            key: "cm",
            label: "Saison en cours : modèle Scout",
            value: (l) => brierCell(l.teams.accuracy.brier),
          },
          {
            key: "ch",
            label: "Saison en cours : terrain seul",
            value: (l) => brierCell(l.teams.accuracy.brier_home),
          },
        ]}
      />
      <ul>
        <li>
          <b>Saisons rejouées</b> :{" "}
          {heldOut
            ? "chaque saison est pronostiquée par un modèle réglé sur les autres saisons, jamais sur elle-même."
            : "le modèle est réglé sur ces mêmes matchs, ce qui flatte son score."}
        </li>
        <li>
          <b>Saison en cours</b> : les pronostics de chaque journée, tels que le curseur de la page
          Pronostics les rejoue, comparés aux résultats. Le modèle n'est jamais réglé sur ces
          matchs. Ils utilisent l'effectif actuel : ce ne sont pas tout à fait les pronostics de
          l'époque.
        </li>
        <li>
          <b>Petits nombres</b> : sur une centaine de matchs, le score varie d'environ 0,02 par
          simple hasard. Un écart plus petit entre Scout et le terrain seul ne prouve rien, dans un
          sens comme dans l'autre.
        </li>
      </ul>
    </>
  );
}

function Elo({ leagues, shared }: Ctx) {
  const [first] = leagues;
  if (!first) return null;
  const { start, scale, usual_margin: usual } = first.elo;
  const heldOut = leagues.every((l) => l.elo.backtest.held_out);
  return (
    <>
      <p>
        La page Elo note les équipes avec leurs <b>seuls résultats</b> : ni joueurs, ni absences, ni
        transferts. Ce n'est pas ce qui produit les projections, c'est un point de comparaison : si
        un calcul aussi simple prévoit aussi bien que le modèle Scout, c'est que les notes des
        joueurs n'apportent pas grand-chose.
      </p>
      <p>
        Chaque équipe a une note, {start} en moyenne. Avant un match, l'écart de notes donne les
        chances de l'équipe qui reçoit. Après le match, le vainqueur prend des points au perdant,
        d'autant plus que le résultat était inattendu :
      </p>
      <Formulas>
        <Formula
          lhs={
            <>
              <mi>P</mi>
              <P>
                <T>A gagne</T>
              </P>
            </>
          }
        >
          <Frac
            num={<N>1</N>}
            den={
              <>
                <N>1</N>
                <O>+</O>
                <Sup
                  base={<N>10</N>}
                  exp={
                    <>
                      <O>−</O>
                      <P>
                        <V>note A</V>
                        <O>+</O>
                        <V>terrain</V>
                        <O>−</O>
                        <V>note B</V>
                      </P>
                      <O>/</O>
                      <N>{scale}</N>
                    </>
                  }
                />
              </>
            }
          />
        </Formula>
        <Formula
          note={
            <>
              <M>
                <V>résultat</V>
              </M>{" "}
              : 1 si A gagne, 0 sinon.
            </>
          }
          lhs={<V>note A après</V>}
        >
          <V>note A</V>
          <O>+</O>
          <mi>K</mi>
          <O>×</O>
          <V>poids</V>
          <O>×</O>
          <P>
            <V>résultat</V>
            <O>−</O>
            <mi>P</mi>
          </P>
        </Formula>
      </Formulas>
      <p>
        {scale} points d'écart font dix chances de gagner contre une. Quand l'écart au score compte,
        une victoire large pèse plus qu'une victoire courte, jusqu'au plafond de {shared.margin_cap}{" "}
        points déjà utilisé pour la correction par les résultats :
      </p>
      <Formula note={`Le poids vaut 1 pour une victoire de ${usual} points.`}>
        <V>poids</V>
        <O>=</O>
        <Frac
          num={
            <>
              <mi>ln</mi>
              <P>
                <N>1</N>
                <O>+</O>
                <V>écart de points plafonné</V>
              </P>
            </>
          }
          den={
            <>
              <mi>ln</mi>
              <P>
                <N>1</N>
                <O>+</O>
                <N>{usual}</N>
              </P>
            </>
          }
        />
      </Formula>
      <p>
        Les notes partent toutes de {start} au début de la première saison disponible et traversent
        toutes les saisons. La LNB change l'identifiant des équipes chaque été : un club est suivi
        d'une saison à l'autre par son code ou son nom. Au début de chaque saison :
      </p>
      <ul>
        <li>
          <b>un club resté dans la ligue</b> garde une part de son écart à la moyenne, parce que les
          effectifs changent beaucoup d'une saison à l'autre ;
        </li>
        <li>
          <b>un promu</b> démarre sous la moyenne, à la même note que les autres promus : sa note
          dans la division d'en dessous n'est pas reprise. Est traité comme promu tout club qui
          n'était pas dans la ligue la saison d'avant ;
        </li>
        <li>
          <b>un relégué</b> de la ligue du dessus démarre au-dessus de la moyenne ;
        </li>
        <li>
          la moyenne de la ligue est ensuite ramenée à {start}, ce qui décale un peu toutes les
          notes.
        </li>
      </ul>
      <p>
        Les réglages sont ceux qui donnent le meilleur score de Brier sur les saisons rejouées,
        parmi une grille de valeurs, pour chaque ligue :
      </p>
      <PerLeague
        head="Réglages de l'Elo"
        leagues={leagues}
        rows={[
          { key: "first", label: "Première saison", value: (l) => seasonLong(l.elo.first_season) },
          { key: "k", label: "K (points)", value: (l) => l.elo.params.k },
          { key: "home", label: "Avantage du terrain (points)", value: (l) => l.elo.params.home },
          {
            key: "margin",
            label: "L'écart au score compte",
            value: (l) => (l.elo.params.margin ? "oui" : "non"),
          },
          {
            key: "carry",
            label: "Part de l'écart à la moyenne gardée",
            value: (l) => pctFr(l.elo.params.carry, 0),
          },
          {
            key: "promoted",
            label: "Promu : points sous la moyenne",
            value: (l) => l.elo.params.promoted,
          },
          {
            key: "relegated",
            label: "Relégué : points au-dessus de la moyenne",
            value: (l) => l.elo.params.relegated ?? "—",
          },
        ]}
      />
      <p>
        Les deux sont jugés sur <b>les mêmes matchs</b>, avec le score de Brier de la section
        précédente :
      </p>
      <PerLeague
        head="Score de Brier"
        leagues={leagues}
        rows={[
          { key: "pn", label: "Saisons rejouées : matchs", value: (l) => l.elo.backtest.games },
          {
            key: "pe",
            label: "Saisons rejouées : Elo",
            value: (l) => num(l.elo.backtest.brier, 3),
          },
          {
            key: "pm",
            label: "Saisons rejouées : modèle Scout",
            value: (l) => num(l.teams.calibration.brier, 3),
          },
          { key: "cn", label: "Saison en cours : matchs", value: (l) => l.elo.accuracy.games },
          {
            key: "ce",
            label: "Saison en cours : Elo",
            value: (l) => brierCell(l.elo.accuracy.brier),
          },
          {
            key: "cm",
            label: "Saison en cours : modèle Scout",
            value: (l) => brierCell(l.teams.accuracy.brier),
          },
        ]}
      />
      <ul>
        <li>
          <b>Saisons rejouées</b> :{" "}
          {heldOut
            ? "comme pour Scout, chaque saison est pronostiquée avec les réglages qui conviennent aux autres, jamais à elle-même."
            : "les réglages sont choisis sur ces mêmes matchs, ce qui flatte le score."}
        </li>
        <li>
          <b>Saison en cours</b> : les notes Elo sont arrêtées aux mêmes dates que les projections
          de chaque journée, et les pronostics portent sur la journée suivante.
        </li>
        <li>
          <b>Colonne Modèle Scout de la page Elo</b> : la force de l'équipe selon les projections,
          mise sur la même échelle pour qu'un même écart donne les mêmes chances de victoire.
        </li>
      </ul>
      <Formula
        note={
          <>
            avec{" "}
            <M>
              <mi>k</mi>
              <O>=</O>
              <mi>β</mi>
              <O>/</O>
              <mi>s</mi>
            </M>
            , les réglages de la probabilité de victoire.
          </>
        }
        lhs={<V>force en points Elo</V>}
      >
        <N>{start}</N>
        <O>+</O>
        <V>force relative</V>
        <O>×</O>
        <mi>k</mi>
        <O>×</O>
        <Frac
          num={<N>{scale}</N>}
          den={
            <>
              <mi>ln</mi>
              <N>10</N>
            </>
          }
        />
      </Formula>
      <p className="note">
        Peu de saisons pour régler tout cela : deux saisons rejouées par ligue, et une poignée de
        promus. La note de départ des promus est le réglage le plus fragile.
      </p>
    </>
  );
}

function PastSeasons({ leagues }: Ctx) {
  const [first] = leagues;
  if (!first) return null;
  const [, ...finished] = first.league.seasons;
  if (!finished.length) return <p>Aucune saison terminée n'est publiée pour l'instant.</p>;
  return (
    <>
      <p>
        Le menu permet de revenir aux saisons terminées ({seasonList(finished)}). Elles sont{" "}
        <b>rejouées journée par journée</b> avec la méthode d'aujourd'hui et ce qu'on savait alors :
        rien de ce qui s'est joué après une journée n'entre dans ses notes ni dans ses pronostics.
        Les notes de la page Notes sont celles du dernier jour de la saison.
      </p>
      <p>Deux choses viennent quand même d'après coup :</p>
      <ul>
        <li>
          <b>Les effectifs</b> sont reconstitués à partir des feuilles de match : ce sont les
          joueurs qui ont réellement joué pour l'équipe, pas les licences de l'époque. Un joueur
          recruté en cours de saison apparaît à son premier match, un joueur parti disparaît après
          son dernier.
        </li>
        <li>
          <b>Le modèle de match et les réglages de l'Elo</b> d'une saison terminée sont ceux qui
          conviennent aux autres saisons terminées, y compris plus récentes. Elle n'est jamais
          réglée sur elle-même.
        </li>
      </ul>
      <p className="note">
        Les saisons plus anciennes ne peuvent pas être rejouées : il faut la saison d'avant pour
        noter les joueurs, et les feuilles de match ne remontent pas plus loin. La page Sources
        n'existe que pour la saison en cours.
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
          <td>
            force moyenne des adversaires restants moins la force moyenne de la ligue (+ =
            calendrier plus dur)
          </td>
        </tr>
        <tr>
          <td>Pronostic</td>
          <td>
            probabilité de victoire de l'équipe qui reçoit, pour chaque match de la journée suivante
          </td>
        </tr>
        <tr>
          <td>Enjeu</td>
          <td>
            pour un match restant, la zone (1<sup>re</sup> place, play-off, play-in, bas de
            classement) dont la probabilité change le plus selon le résultat : probabilité si
            défaite → si victoire, mesurée dans les simulations. L'écart compte aussi ce que le
            résultat révèle de l'équipe : dans les simulations où elle gagne ce match, elle est en
            moyenne un peu plus forte que prévu pour tous les autres
          </td>
        </tr>
        <tr>
          <td>Matchs décisifs</td>
          <td>les {shared.decisive} matchs restants d'une équipe au plus grand enjeu</td>
        </tr>
        <tr>
          <td>Profil</td>
          <td>
            notes moyennes des joueurs <b>notés</b> de la rotation, pondérées par leurs minutes.
            Attaque = moyenne Tir et Création, Défense = moyenne Rebond et Défense ; les pointillés
            marquent la médiane des équipes
          </td>
        </tr>
        <tr>
          <td>Masse salariale</td>
          <td>
            montant accordé au club par la DNCCG, le gendarme financier du basket, et publié par la
            LNB en début de saison : salaires bruts et avantages en nature des joueurs et des
            entraîneurs, sans le dépassement autorisé à certains clubs. Elle n'entre pas dans les
            projections
          </td>
        </tr>
        <tr>
          <td>Écart à la masse salariale</td>
          <td>
            rang de l'équipe au classement des masses salariales moins son rang projeté : positif,
            elle surperforme ; négatif, elle sous-performe. Deux masses salariales égales ont le
            même rang. Beaucoup de clubs paient presque autant : quelques milliers d'euros peuvent
            changer le rang de plusieurs places
          </td>
        </tr>
        <tr>
          <td>Données (x/y notés)</td>
          <td>
            parmi les joueurs qui reçoivent des minutes dans la rotation projetée, combien ont une
            note (les autres sont estimés à la moyenne de leur poste)
          </td>
        </tr>
      </tbody>
    </table>
  );
}

function Limits({ leagues }: Ctx) {
  const seasons = Math.max(...leagues.map((l) => l.teams.calibration.seasons.length));
  return (
    <ul>
      <li>
        <b>Calibration sur {seasons} saisons</b> rejouées par ligue, avec des effectifs reconstitués
        après coup et moins d'historique que la saison en cours : β, N et la marge d'erreur restent
        des estimations.
      </li>
      <li>
        <b>Correction par les résultats</b> : une seule valeur par équipe pour toute la saison. Une
        équipe transformée par un changement d'entraîneur ou de joueurs garde un temps la correction
        de ses anciens résultats.
      </li>
      <li>
        <b>Défense</b> mal mesurée par les statistiques de base (pas de +/- ni de stats avancées).
      </li>
      <li>
        <b>Rythme de jeu</b> des équipes non corrigé : une équipe qui joue vite gonfle les stats de
        ses joueurs.
      </li>
      <li>
        <b>Sources LNB uniquement</b> : environ un tiers des minutes jouées le sont par des joueurs
        sans passé LNB récent, estimés à la moyenne de leur poste jusqu'à ce que leur saison prenne
        le relais. Coupes d'Europe ignorées (stats et fatigue).
      </li>
      <li>
        <b>Coefficients estimés</b> pour les Espoirs ; les coefficients mesurés utilisent aussi les
        matchs de la saison en cours, joués jusqu'à la date de la journée projetée.
      </li>
      <li>
        <b>Rotation type</b> identique pour toutes les équipes, attribuée par GS/40 sans tenir
        compte des postes.
      </li>
      <li>
        <b>Absences</b> détectées après 3 matchs sans jouer : une blessure courte sous-estime
        l'équipe jusqu'au retour du joueur, et un joueur écarté par choix de l'entraîneur compte
        comme absent. Un absent manque tous les matchs restants de la projection, et un pigiste
        médical les joue tous tant que sa licence court : une seule force par équipe pour toute la
        fin de saison. Transferts et départs : pris en compte quand la LNB les enregistre (dates de
        licence).
      </li>
      <li>
        <b>Égalités</b> : les critères « points marqués » du règlement LNB et le classement en
        dernier d'une équipe battue par forfait ne sont pas appliqués. Les critères du face-à-face
        s'appliquent même si les équipes à égalité ne se sont pas encore toutes rencontrées.
      </li>
      <li>
        <b>Pistes non retenues pour l'instant</b> : minutes réelles à la place de la rotation type,
        +/- pour la défense, stats avancées (USG%, on/off), notes séparées par poste.
      </li>
    </ul>
  );
}

export const SECTIONS: readonly Section[] = [
  { id: "vue", title: "Vue d'ensemble", body: Overview },
  { id: "donnees", title: "Données utilisées", body: Sources },
  { id: "gs", title: "Le Game Score", body: GameScore },
  { id: "ligues", title: "Conversion des autres ligues LNB", body: Leagues },
  { id: "age", title: "Effet de l'âge", body: AgeEffect },
  { id: "historique", title: "Historique pondéré", body: History },
  { id: "lissage", title: "Lissage vers la moyenne du poste", body: Shrinkage },
  { id: "notes", title: "Les notes", body: Ratings },
  { id: "force", title: "Force des équipes", body: Strength },
  { id: "victoire", title: "Probabilité de victoire", body: WinProbability },
  { id: "resultats", title: "Correction par les résultats", body: Results },
  { id: "simulation", title: "Simulation de la saison", body: Simulation },
  { id: "qualite", title: "Qualité des pronostics", body: Quality },
  { id: "elo", title: "Classement Elo", body: Elo },
  { id: "equipes", title: "Indicateurs des pages Projections et Pronostics", body: Indicators },
  { id: "passe", title: "Saisons passées", body: PastSeasons },
  { id: "limites", title: "Limites connues", body: Limits },
];
