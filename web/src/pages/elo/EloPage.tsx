import { useCallback, useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import { leaguePageMeta } from "../../app/seo";
import { useLeagueData } from "../../app/useLeagueData";
import { DocumentHead } from "../../components/DocumentHead";
import { RankTrend } from "../../components/RankTrend";
import { SortHeader } from "../../components/SortHeader";
import { Tile } from "../../components/Tile";
import { PageHead } from "../../components/PageHead";
import { TooltipProvider } from "../../components/Tooltip";
import type { EloFile, TeamsFile } from "../../data/schema";
import { num, pct, seasonLong, shortDate } from "../../lib/format";
import { compareValues, nextSort } from "../../lib/sort";
import type { SortState } from "../../lib/sort";
import { slug, teamFromParam } from "../../lib/text";
import { JourneeBar } from "../teams/JourneeBar";
import { revealOnPhone } from "../teams/reveal";
import teamsStyles from "../teams/TeamsPage.module.css";
import { EloChart } from "./EloChart";
import { eloSnapshotAt, eloTrajectory, forecastsAt, rowsAt } from "./model";
import type { EloRow, ForecastPair } from "./model";
import styles from "./EloPage.module.css";

type Key = "elo" | "record" | "step" | "season" | "model";

const NEWCOMER = { promoted: "Promu", relegated: "Relégué" } as const;

const rounded = (x: number) => String(Math.round(x));
const signedRound = (x: number) => `${Math.round(x) > 0 ? "+" : ""}${Math.round(x)}`;
const brier = (x: number | null) => (x === null ? "—" : num(x, 3));

function sortValue(row: EloRow, key: Key): number | null {
  if (key === "record") return row.wins + row.losses ? row.wins / (row.wins + row.losses) : null;
  return row[key];
}

function Change({ value, className = "" }: { value: number | null; className?: string }) {
  if (value === null || Math.round(value) === 0)
    return <td className={`num muted ${className}`}>—</td>;
  return <td className={`num ${value > 0 ? "up" : "down"} ${className}`}>{signedRound(value)}</td>;
}

function Ranking({
  rows,
  selected,
  onSelect,
}: {
  rows: readonly EloRow[];
  selected: number;
  onSelect: (id: number) => void;
}) {
  const [sort, setSort] = useState<SortState<Key>>({ key: "elo", dir: -1 });
  const sorted = rows.toSorted((a, b) =>
    compareValues(sortValue(a, sort.key), sortValue(b, sort.key), sort.dir),
  );
  // on phones: record, Elo and the last change; the model's figures stay in the chart under the table
  const header = (key: Key, label: string, title: string, phone = true) => (
    <SortHeader
      sortKey={key}
      sort={sort}
      numeric
      title={title}
      {...(phone ? {} : { className: "opt" })}
      onSort={(k) => {
        setSort(nextSort(sort, k, true));
      }}
    >
      {label}
    </SortHeader>
  );
  return (
    <div className="card">
      <table className={styles.ranking}>
        <thead>
          <tr>
            <th className="num">#</th>
            <th>Équipe</th>
            <th className="opt" title="Places gagnées ou perdues depuis la journée précédente" />
            {header("record", "Bilan", "Victoires – défaites de la saison")}
            {header("elo", "Elo", "Note Elo : 1500 = moyenne de la ligue")}
            {header("step", "Journée", "Points gagnés ou perdus depuis la journée précédente")}
            {header(
              "season",
              "Saison",
              "Points gagnés ou perdus depuis le début de la saison",
              false,
            )}
            {header(
              "model",
              "Modèle par force",
              "Force de l'équipe selon le modèle des projections, convertie en points Elo. Entre parenthèses : son écart à l'Elo",
              false,
            )}
          </tr>
        </thead>
        <tbody>
          {sorted.map((row) => (
            <tr
              key={row.id}
              className={`${styles.row ?? ""} ${row.id === selected ? (styles.selected ?? "") : ""}`}
              onClick={() => {
                onSelect(row.id);
              }}
            >
              <td className="num muted">{row.rank}</td>
              <td className={styles.teamCell}>
                <button type="button" className={styles.pick} aria-pressed={row.id === selected}>
                  {row.name}
                </button>
                {row.newcomer && (
                  <span className={`badge ${styles.newcomer ?? ""}`}>{NEWCOMER[row.newcomer]}</span>
                )}
              </td>
              <RankTrend delta={row.rankStep ?? 0} className="opt" />
              <td className="num">{`${row.wins} – ${row.losses}`}</td>
              <td className="num">
                <b>{rounded(row.elo)}</b>
              </td>
              <Change value={row.step} />
              <Change value={row.season} className="opt" />
              <td className="num opt">
                {rounded(row.model)}
                <span className={`muted ${styles.gap ?? ""}`}>{`(${signedRound(row.gap)})`}</span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Outcome({ game }: { game: ForecastPair }) {
  const place = { gridArea: "outcome" };
  if (game.homeWon === null)
    return (
      <td className={`muted ${styles.outcome ?? ""}`} style={place}>
        à jouer
      </td>
    );
  const right = (p: number) => p > 0.5 === game.homeWon;
  const who = [right(game.elo) ? "Elo" : null, right(game.model) ? "modèle" : null].filter(
    (x) => x !== null,
  );
  return (
    <td className={styles.outcome} style={place}>
      {game.homeWon ? "Domicile" : "Extérieur"}
      <span className="muted">{` · vu par ${who.length ? who.join(" et ") : "aucun des deux"}`}</span>
    </td>
  );
}

function Forecasts({
  games,
  journee,
  name,
}: {
  games: readonly ForecastPair[];
  journee: number;
  name: (id: number) => string;
}) {
  if (!games.length) return null;
  return (
    <section>
      <h2>{`Journée ${journee + 1} : les deux pronostics`}</h2>
      <p className="note">
        Chances de victoire de l'équipe à domicile, selon l'Elo et selon le modèle des projections.
      </p>
      <div className="card">
        <table className={`stack ${styles.forecasts}`}>
          <thead>
            <tr>
              <th>Date</th>
              <th>Domicile</th>
              <th>Extérieur</th>
              <th className="num">Elo</th>
              <th className="num">Modèle</th>
              <th className="num">Écart</th>
              <th>Résultat</th>
            </tr>
          </thead>
          <tbody>
            {games.map((g) => (
              <tr key={`${g.home}-${g.away}`}>
                <td className={styles.date} style={{ gridArea: "date" }}>
                  {shortDate(g.time)}
                </td>
                <td style={{ gridArea: "home" }} data-label="Domicile">
                  {name(g.home)}
                </td>
                <td className={styles.away} style={{ gridArea: "away" }} data-label="Extérieur">
                  {name(g.away)}
                </td>
                <td
                  className={`num ${styles.elo ?? ""}`}
                  style={{ gridArea: "elo" }}
                  data-label="Elo"
                >
                  {pct(g.elo)}
                </td>
                <td
                  className={`num ${styles.model ?? ""}`}
                  style={{ gridArea: "model" }}
                  data-label="Modèle"
                >
                  {pct(g.model)}
                </td>
                <td className="num muted" style={{ gridArea: "gap" }} data-label="Écart">
                  {`${signedRound((g.elo - g.model) * 100)} pts`}
                </td>
                <Outcome game={g} />
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function Scores({ file, elo }: { file: TeamsFile; elo: EloFile }) {
  const seasons = elo.backtest.seasons.map(seasonLong).join(", ");
  const past = `${elo.backtest.games} matchs rejoués (${seasons})`;
  const now = elo.accuracy.games
    ? `${elo.accuracy.games} matchs de la saison`
    : "aucun match vérifiable pour l'instant";
  return (
    <section>
      <h2>Qui prévoit le mieux ?</h2>
      <p className="note">
        Score de Brier : l'erreur moyenne des pronostics, 0 = parfait, 0,25 = pile ou face. Plus bas
        = meilleur. Donner toujours à l'équipe à domicile son taux de victoire habituel fait{" "}
        {num(file.calibration.brier_home, 3)} sur les saisons passées. Les deux sont jugés sur les
        mêmes matchs
        {elo.backtest.held_out && file.calibration.held_out
          ? ", chaque saison passée étant prévue avec des réglages faits sur les autres."
          : "."}
      </p>
      <div className="tiles">
        <Tile label="Elo · saisons passées" value={brier(elo.backtest.brier)} detail={past} />
        <Tile
          label="Modèle · saisons passées"
          value={brier(file.calibration.brier)}
          detail={past}
        />
        <Tile label="Elo · cette saison" value={brier(elo.accuracy.brier)} detail={now} />
        <Tile label="Modèle · cette saison" value={brier(file.accuracy.brier)} detail={now} />
      </div>
    </section>
  );
}

function Rules({ elo, cap, leagueName }: { elo: EloFile; cap: number; leagueName: string }) {
  const { params } = elo;
  return (
    <section>
      <h2>Les règles de cet Elo</h2>
      <p className="note">
        Après chaque match, le vainqueur prend des points au perdant, d'autant plus que le résultat
        était inattendu. Les réglages sont ceux qui prévoient le mieux les saisons passées de{" "}
        {leagueName}.
      </p>
      <ul className={styles.params}>
        <li>
          {`K = ${params.k} : les points que rapporte la victoire la plus inattendue${params.margin ? `, pour ${elo.usual_margin} points d'écart au score` : ""}. Entre deux équipes de même niveau, c'est la moitié.`}
        </li>
        <li>{`Jouer à domicile vaut ${params.home} points.`}</li>
        {params.margin && (
          <li>
            {`L'écart au score compte : une victoire de ${elo.usual_margin} points pèse le poids normal, une plus large davantage, sans dépasser celui d'une victoire de ${cap} points.`}
          </li>
        )}
        <li>
          {`D'une saison à l'autre, un club garde ${pct(params.carry)} de son écart à la moyenne (${elo.start}). Les notes partent toutes de ${elo.start} en ${seasonLong(elo.first_season)}.`}
        </li>
        <li>
          {`Un promu démarre ${params.promoted} points sous la moyenne, un peu moins une fois la moyenne de la ligue ramenée à ${elo.start}.`}
        </li>
        {params.relegated !== null && (
          <li>{`Un relégué démarre ${params.relegated} points au-dessus.`}</li>
        )}
      </ul>
    </section>
  );
}

/** Integer search param within [0, max], else `fallback`. */
function intParam(value: string | null, max: number, fallback: number): number {
  const n = value === null ? NaN : Number(value);
  return Number.isInteger(n) && n >= 0 && n <= max ? n : fallback;
}

/** Elo: the teams rated from their results alone, next to the model of the projections (?j=, ?equipe=). */
export function EloPage() {
  const { league, season, teams: file, elo } = useLeagueData();
  const [params, setParams] = useSearchParams();
  const last = elo.history.length - 1;
  const journee = intParam(params.get("j"), last, last);
  const rows = useMemo(() => rowsAt(file, elo, journee), [file, elo, journee]);
  const requested = teamFromParam(file.teams, params.get("equipe"))?.id;
  const selected = rows.find((r) => r.id === requested) ?? rows[0];

  const update = useCallback(
    (key: "j" | "equipe", value: string) => {
      setParams(
        (p) => {
          const next = new URLSearchParams(p);
          next.set(key, value);
          return next;
        },
        { replace: true, preventScrollReset: true },
      );
    },
    [setParams],
  );
  const onJournee = useCallback(
    (j: number) => {
      update("j", String(j));
    },
    [update],
  );
  const onSelect = useCallback(
    (id: number) => {
      const team = file.teams.find((t) => t.id === id);
      if (team) update("equipe", slug(team.name));
      revealOnPhone("courbe");
    },
    [file.teams, update],
  );
  const name = useCallback(
    (id: number) => file.teams.find((t) => t.id === id)?.name ?? String(id),
    [file],
  );
  const others = useMemo(
    () =>
      file.teams
        .filter((t) => t.id !== selected?.id)
        .map((t) =>
          elo.history.map((_, j) => eloSnapshotAt(elo, j).ratings[String(t.id)] ?? elo.start),
        ),
    [file, elo, selected?.id],
  );

  return (
    <TooltipProvider>
      <div className={teamsStyles.page}>
        <DocumentHead meta={leaguePageMeta(league, season, "elo")} />
        <PageHead
          title="Classement Elo"
          sticky
          info={
            <>
              <p>
                Modèle par force = la force de l'équipe selon les projections, convertie en points
                Elo (même écart = mêmes chances de victoire), avec entre parenthèses son écart à
                l'Elo.
              </p>
              <p>Cliquer sur une équipe pour voir sa courbe.</p>
            </>
          }
        >
          <JourneeBar file={file} journee={journee} onChange={onJournee} />
        </PageHead>

        <section>
          <Ranking rows={rows} selected={selected?.id ?? 0} onSelect={onSelect} />
        </section>

        {selected && (
          <section>
            <h2
              id="courbe"
              className={styles.chartHead}
            >{`${selected.name} : Elo et modèle, journée par journée`}</h2>
            <EloChart
              teamName={selected.name}
              points={eloTrajectory(file, elo, selected.id)}
              others={others}
              mean={elo.start}
              journee={journee}
            />
          </section>
        )}

        <Forecasts games={forecastsAt(file, elo, journee)} journee={journee} name={name} />
        <Scores file={file} elo={elo} />
        <Rules elo={elo} cap={file.method.margin_cap} leagueName={league.le} />
      </div>
    </TooltipProvider>
  );
}
