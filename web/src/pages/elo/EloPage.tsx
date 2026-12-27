import { useCallback, useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import { leaguePageMeta } from "../../app/seo";
import { useJournee } from "../../app/useJournee";
import { useLeagueData } from "../../app/useLeagueData";
import { DocumentHead } from "../../components/DocumentHead";
import { RankTrend } from "../../components/RankTrend";
import { SortHeader } from "../../components/SortHeader";
import { PageHead } from "../../components/PageHead";
import { TooltipProvider } from "../../components/Tooltip";
import type { EloFile } from "../../data/schema";
import { pct, seasonLong } from "../../lib/format";
import { compareValues, nextSort } from "../../lib/sort";
import type { SortState } from "../../lib/sort";
import { slug, teamFromParam } from "../../lib/text";
import { JourneeBar } from "../teams/JourneeBar";
import { revealOnPhone } from "../teams/reveal";
import teamsStyles from "../teams/TeamsPage.module.css";
import { ratingRange, rowsAt, seasonOf } from "./model";
import type { EloRow } from "./model";
import { SeasonChart } from "./SeasonChart";
import styles from "./EloPage.module.css";

type Range = ReturnType<typeof ratingRange>;
type Key = "elo" | "record" | "step" | "season" | "model";

const NEWCOMER = { promoted: "Promu", relegated: "Relégué" } as const;

const rounded = (x: number) => String(Math.round(x));
const signedRound = (x: number) => `${Math.round(x) > 0 ? "+" : ""}${Math.round(x)}`;

function sortValue(row: EloRow, key: Key): number | null {
  if (key === "record") return row.wins + row.losses ? row.wins / (row.wins + row.losses) : null;
  return row[key];
}

function Change({ value, className = "" }: { value: number | null; className?: string }) {
  if (value === null || Math.round(value) === 0)
    return <td className={`num muted ${className}`}>—</td>;
  return <td className={`num ${value > 0 ? "up" : "down"} ${className}`}>{signedRound(value)}</td>;
}

/** From the rating before the season (ring) to the one shown (dot), on the scale of the whole league. */
function Evolution({ row, range, mean }: { row: EloRow; range: Range; mean: number }) {
  const at = (rating: number) => ((rating - range.low) / (range.high - range.low || 1)) * 100;
  const start = row.elo - row.season;
  const left = Math.min(at(start), at(row.elo));
  return (
    <td className="opt" title={`${rounded(start)} avant la saison, ${rounded(row.elo)} maintenant`}>
      <span
        className={`${styles.evolution ?? ""} ${(row.season < 0 ? styles.falling : styles.rising) ?? ""}`}
        aria-hidden="true"
      >
        <i className={styles.mean} style={{ left: `${at(mean)}%` }} />
        <i
          className={styles.path}
          style={{ left: `${left}%`, width: `${Math.abs(at(row.elo) - at(start))}%` }}
        />
        <i className={styles.from} style={{ left: `${at(start)}%` }} />
        <i className={styles.to} style={{ left: `${at(row.elo)}%` }} />
      </span>
    </td>
  );
}

function Ranking({
  rows,
  range,
  mean,
  selected,
  onSelect,
}: {
  rows: readonly EloRow[];
  range: Range;
  /** league mean */
  mean: number;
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
            <th
              className="opt"
              title="De l'Elo d'avant la saison (cercle) à l'Elo actuel (point) ; trait vertical = moyenne de la ligue"
            >
              Évolution
            </th>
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
              <Evolution row={row} range={range} mean={mean} />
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

/** Elo: the teams rated from their results alone, next to the model of the projections (?j=, ?equipe=). */
export function EloPage() {
  const { league, season, teams: file, elo } = useLeagueData();
  const [params, setParams] = useSearchParams();
  const [journee, setJournee] = useJournee(elo.history.length - 1);
  const rows = useMemo(() => rowsAt(file, elo, journee), [file, elo, journee]);
  const range = useMemo(() => ratingRange(elo), [elo]);
  const requested = teamFromParam(file.teams, params.get("equipe"))?.id;
  const selected = rows.find((r) => r.id === requested) ?? rows[0];

  const onSelect = useCallback(
    (id: number) => {
      const team = file.teams.find((t) => t.id === id);
      if (team)
        setParams(
          (p) => {
            const next = new URLSearchParams(p);
            next.set("equipe", slug(team.name));
            return next;
          },
          { replace: true, preventScrollReset: true },
        );
      revealOnPhone("saison");
    },
    [file.teams, setParams],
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
              <p>
                Évolution = de l'Elo d'avant la saison (cercle) à l'Elo actuel (point), en vert pour
                une hausse, en rouge pour une baisse. Le trait vertical est la moyenne de la ligue.
              </p>
              <p>Cliquer sur une équipe pour voir sa saison match par match.</p>
            </>
          }
        >
          <JourneeBar file={file} journee={journee} onChange={setJournee} />
        </PageHead>

        <section>
          <Ranking
            rows={rows}
            range={range}
            mean={elo.start}
            selected={selected?.id ?? 0}
            onSelect={onSelect}
          />
        </section>

        {selected && (
          <section>
            <h2 id="saison" className={styles.chartHead}>
              {`${selected.name} : la saison match par match`}
            </h2>
            <SeasonChart
              file={file}
              team={selected}
              games={seasonOf(file, elo, selected.id, journee)}
            />
          </section>
        )}

        <Rules elo={elo} cap={file.method.margin_cap} leagueName={league.le} />
      </div>
    </TooltipProvider>
  );
}
