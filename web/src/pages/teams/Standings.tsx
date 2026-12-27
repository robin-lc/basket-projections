import { useState } from "react";
import { Link } from "react-router";
import { RankTrend } from "../../components/RankTrend";
import { SortHeader } from "../../components/SortHeader";
import type { Payrolls } from "../../data/payroll";
import type { League, TeamsFile } from "../../data/schema";
import { num, pct, signed } from "../../lib/format";
import { compareValues, nextSort } from "../../lib/sort";
import type { SortState } from "../../lib/sort";
import { DataBadge } from "./DataBadge";
import {
  placesOverPayroll,
  promotionHeader,
  ratedInRotation,
  realGames,
  realWinRate,
} from "./model";
import type { TeamView } from "./model";
import { revealOnPhone } from "./reveal";
import styles from "./TeamsPage.module.css";

type Key =
  | "real"
  | "wins"
  | "power_rel"
  | "p_promotion"
  | "p_playoffs"
  | "p_playin"
  | "p_relegation"
  | "sos"
  | "payroll"
  | "payroll_gap";

interface Props {
  file: TeamsFile;
  league: League;
  /** teams ranked by expected wins at the selected journée */
  teams: readonly TeamView[];
  /** projected ranks at the previous journée, for the trend arrows */
  previousRanks: Map<number, number> | null;
  /** null: not published yet for the season, no column */
  payrolls: Payrolls | null;
  selected: number;
  onSelect: (id: number) => void;
  /** address of a club's page */
  teamHref: (id: number) => string;
}

/** Background darker as the probability grows. */
const heat = (p: number, color: "--blue" | "--red") => ({
  background: `color-mix(in oklab, var(${color}) ${Math.round(45 * p)}%, transparent)`,
});

function PowerBar({
  value,
  correction,
  maxAbs,
}: {
  value: number;
  correction: number;
  maxAbs: number;
}) {
  const w = Math.round((40 * Math.abs(value)) / (maxAbs || 1));
  return (
    <td className="opt" title={`Dont résultats de la saison : ${signed(correction)}`}>
      <svg width="84" height="12" className={styles.inline} aria-hidden="true">
        <line x1="42" x2="42" y1="0" y2="12" style={{ stroke: "var(--muted)" }} />
        <rect
          x={value >= 0 ? 42 : 42 - w}
          y="3"
          width={w}
          height="6"
          rx="2"
          style={{ fill: value >= 0 ? "var(--blue)" : "var(--red)" }}
        />
      </svg>
      <span className="muted"> {signed(value)}</span>
    </td>
  );
}

function PayrollCells({ euros, gap }: { euros: number | undefined; gap: number | undefined }) {
  if (euros === undefined || gap === undefined)
    return (
      <>
        <td className="num muted opt">—</td>
        <td className="num muted opt">—</td>
      </>
    );
  const tone = gap > 0 ? "up" : gap < 0 ? "down" : "muted";
  return (
    <>
      <td className="num opt" title={`${num(euros, 0)} €`}>
        {`${num(euros / 1e6)} M€`}
      </td>
      <td className={`num opt ${tone}`}>{gap === 0 ? "=" : signed(gap, 0)}</td>
    </>
  );
}

export function Standings({
  file,
  league,
  teams,
  previousRanks,
  payrolls,
  selected,
  onSelect,
  teamHref,
}: Props) {
  const [sort, setSort] = useState<SortState<Key>>({ key: "wins", dir: -1 });
  const { zones } = file;
  const n = teams.length;
  const rank = new Map(teams.map((t, i) => [t.id, i + 1]));
  const maxAbs = Math.max(...teams.map((t) => Math.abs(t.power_rel)));
  // zone boundaries only make sense in projected-rank order
  const zoneEnds = new Set(
    sort.key === "wins" && sort.dir < 0
      ? [zones.promotion, zones.playoffs, zones.playin, n - zones.relegation]
      : [],
  );
  const payrollGaps = payrolls && placesOverPayroll(teams, payrolls);
  const sortValue = (t: TeamView): number | null => {
    if (sort.key === "real") return realWinRate(t);
    if (sort.key === "payroll") return payrolls?.[t.name] ?? null;
    if (sort.key === "payroll_gap") return payrollGaps?.get(t.id) ?? null;
    return t[sort.key];
  };
  const rows = teams.toSorted((a, b) => compareValues(sortValue(a), sortValue(b), sort.dir));
  // on phones the table keeps the projected record and two probabilities: the team sheet has the rest
  const header = (key: Key, label: string, title?: string, phone = false) => (
    <SortHeader
      sortKey={key}
      sort={sort}
      numeric
      {...(phone ? {} : { className: "opt" })}
      onSort={(k) => {
        setSort(nextSort(sort, k, true));
      }}
      {...(title === undefined ? {} : { title })}
    >
      {label}
    </SortHeader>
  );

  return (
    <div className="card">
      <table className={styles.standings}>
        <thead>
          <tr className="opt">
            <th colSpan={6} />
            <th colSpan={4} className={styles.group}>
              Probabilités en fin de saison
            </th>
            <th />
            {payrolls && (
              <th colSpan={2} className={styles.group}>
                Masse salariale
              </th>
            )}
            <th />
          </tr>
          <tr>
            <th className="num">#</th>
            <th>Équipe</th>
            <th className="opt" title="Évolution du rang projeté depuis la journée précédente" />
            {header("real", "Réel", "Bilan réel à cette journée")}
            {header("wins", "V – D proj.", "Bilan attendu en fin de saison", true)}
            {header(
              "power_rel",
              "Force",
              "Force des joueurs, corrigée par les résultats de la saison : écart à la moyenne de la ligue",
            )}
            {header("p_promotion", promotionHeader(zones, league.labels))}
            {header("p_playoffs", "Play-off", undefined, true)}
            {header("p_playin", "Play-in")}
            {/* "Barrage/relég." may wrap after its slash in a narrow column */}
            {header(
              "p_relegation",
              league.labels.relegation.replace("/", "/\u200b"),
              undefined,
              true,
            )}
            {header(
              "sos",
              "Calendrier",
              "Force moyenne des adversaires restants : + = calendrier plus dur que la moyenne",
            )}
            {payrolls &&
              header(
                "payroll",
                "Montant",
                "Masse salariale de la saison : joueurs et entraîneurs, salaires bruts (source : LNB)",
              )}
            {payrolls &&
              header(
                "payroll_gap",
                "Écart",
                "Places gagnées ou perdues au classement projeté par rapport au classement des masses salariales",
              )}
            <th className="ctr opt">Données</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((t) => {
            const r = rank.get(t.id) ?? 0;
            const classes = [
              t.id === selected && styles.selected,
              zoneEnds.has(r) && styles.zoneEnd,
            ].filter(Boolean);
            const wins = Math.round(t.wins);
            return (
              <tr
                key={t.id}
                className={classes.join(" ") || undefined}
                onClick={() => {
                  onSelect(t.id);
                }}
              >
                <td className="num">{r}</td>
                <td className="clip" title={t.name}>
                  {/* the row selects too: the link navigates by itself (and lets crawlers reach the club pages) */}
                  <Link
                    to={teamHref(t.id)}
                    replace
                    preventScrollReset
                    className={styles.teamLink}
                    onClick={(e) => {
                      e.stopPropagation();
                      revealOnPhone("fiche");
                    }}
                  >
                    {t.name}
                  </Link>
                </td>
                <RankTrend
                  delta={previousRanks ? (previousRanks.get(t.id) ?? r) - r : 0}
                  className="opt"
                />
                {realGames(t) ? (
                  <td className="num opt">{`${t.real_wins} – ${t.real_losses}`}</td>
                ) : (
                  <td className="num muted opt">—</td>
                )}
                <td className="num">{`${wins} – ${file.games - wins}`}</td>
                <PowerBar value={t.power_rel} correction={t.correction} maxAbs={maxAbs} />
                <td className="num opt" style={heat(t.p_promotion, "--blue")}>
                  {pct(t.p_promotion)}
                </td>
                <td className="num" style={heat(t.p_playoffs, "--blue")}>
                  {pct(t.p_playoffs)}
                </td>
                <td className="num opt" style={heat(t.p_playin, "--blue")}>
                  {pct(t.p_playin)}
                </td>
                <td className="num" style={heat(t.p_relegation, "--red")}>
                  {pct(t.p_relegation)}
                </td>
                {t.sos === null ? (
                  <td className="num muted opt">—</td>
                ) : (
                  <td
                    className={`num opt ${t.sos > 0.5 ? "down" : t.sos < -0.5 ? "up" : ""}`}
                    title={`${t.left} matchs restants, dont ${t.left_home} à domicile`}
                  >
                    {signed(t.sos)}
                  </td>
                )}
                {payrolls && <PayrollCells euros={payrolls[t.name]} gap={payrollGaps?.get(t.id)} />}
                <td className="ctr opt">
                  <DataBadge
                    complete={t.complete}
                    rated={ratedInRotation(t)}
                    size={t.rotation_size}
                    unrated={t.unrated_rotation}
                  />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
