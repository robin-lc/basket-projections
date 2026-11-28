import { useState } from "react";
import { useTooltip } from "../../components/Tooltip";
import type { League, TeamsFile } from "../../data/schema";
import { ordinal, pct } from "../../lib/format";
import { useElementWidth } from "../../lib/useElementWidth";
import { promotionHeader, realGames, trajectory } from "./model";
import type { TrajectoryPoint } from "./model";
import styles from "./TeamsPage.module.css";

interface Props {
  file: TeamsFile;
  league: League;
  teamId: number;
  teamName: string;
  /** index of the journée shown */
  journee: number;
}

interface Series {
  key: "p_promotion" | "p_playoffs" | "p_playin" | "p_relegation";
  label: string;
  color: string;
}

const MARGIN = { l: 40, r: 96, t: 10, b: 24 };
const H = 220;
const LABEL_GAP = 13;

/** Palette checked for colour-blind separation; the end labels carry identity too. */
function seriesOf(file: TeamsFile, league: League): Series[] {
  return [
    { key: "p_promotion", label: promotionHeader(file.zones, league.labels), color: "#1e9a8a" },
    { key: "p_playoffs", label: "Play-off", color: "var(--blue)" },
    { key: "p_playin", label: "Play-in", color: "#d98a00" },
    { key: "p_relegation", label: league.labels.relegation, color: "var(--red)" },
  ];
}

/** End-of-line labels pushed apart so that close probabilities stay readable. */
function dodge(ys: number[], top: number, bottom: number): number[] {
  const order = ys.map((y, i) => ({ y, i })).sort((a, b) => a.y - b.y);
  for (let k = 1; k < order.length; k++) {
    const prev = order[k - 1];
    const cur = order[k];
    if (prev && cur) cur.y = Math.max(cur.y, prev.y + LABEL_GAP);
  }
  const overflow = (order.at(-1)?.y ?? bottom) - bottom;
  const out = [...ys];
  for (const o of order) out[o.i] = Math.max(top, o.y - Math.max(0, overflow));
  return out;
}

const journeeName = (j: number) => (j ? `J${j}` : "Avant");

function tooltipText(point: TrajectoryPoint, series: readonly Series[]) {
  const { team, rank, journee } = point;
  const record = realGames(team) ? ` · bilan ${team.real_wins} – ${team.real_losses}` : "";
  return {
    value: `${journeeName(journee)} · ${ordinal(rank)} projeté${record}`,
    label: series.map((s) => `${s.label} ${pct(team[s.key])}`).join(" · "),
  };
}

function Column({
  point,
  series,
  x,
  width,
  onHover,
}: {
  point: TrajectoryPoint;
  series: readonly Series[];
  x: number;
  width: number;
  onHover: (j: number | null) => void;
}) {
  const { value, label } = tooltipText(point, series);
  const tooltip = useTooltip(value, label);
  return (
    <rect
      x={x - width / 2}
      y={MARGIN.t}
      width={width}
      height={H - MARGIN.t - MARGIN.b}
      fill="transparent"
      aria-label={`${value} : ${label}`}
      {...tooltip}
      onPointerEnter={() => {
        onHover(point.journee);
      }}
      onFocus={(e) => {
        onHover(point.journee);
        tooltip.onFocus(e);
      }}
      onPointerLeave={() => {
        onHover(null);
        tooltip.onPointerLeave();
      }}
      onBlur={() => {
        onHover(null);
        tooltip.onBlur();
      }}
    />
  );
}

/** Probabilities of the team's end-of-season zones, journée after journée. */
export function Evolution({ file, league, teamId, teamName, journee }: Props) {
  const [ref, width] = useElementWidth<HTMLDivElement>(320);
  const [hover, setHover] = useState<number | null>(null);
  const W = Math.max(320, width);
  const points = trajectory(file, teamId);
  const series = seriesOf(file, league);
  const n = points.length;
  const step = n > 1 ? (W - MARGIN.l - MARGIN.r) / (n - 1) : 0;
  const X = (j: number) => MARGIN.l + (n > 1 ? j * step : (W - MARGIN.l - MARGIN.r) / 2);
  const Y = (p: number) => MARGIN.t + (1 - p) * (H - MARGIN.t - MARGIN.b);
  const tickEvery = Math.max(1, Math.ceil(28 / Math.max(step, 1)));
  const marked = hover ?? journee;
  const markedPoint = points[marked];
  const lastPoint = points.at(-1);
  const endYs = lastPoint
    ? dodge(
        series.map((s) => Y(lastPoint.team[s.key]) + 4),
        MARGIN.t + 4,
        H - MARGIN.b,
      )
    : [];

  const path = (key: Series["key"]) =>
    points.map((p, j) => `${j ? "L" : "M"}${X(j).toFixed(1)},${Y(p.team[key]).toFixed(1)}`).join("");

  return (
    <div>
      <p className={`note ${styles.legend}`}>
        {series.map((s) => (
          <span key={s.key}>
            <i className={styles.swatch} style={{ background: s.color }} />
            {s.label}
          </span>
        ))}
      </p>
      <div className="card" ref={ref}>
        <svg width={W} height={H} role="img" aria-label={`Évolution des probabilités de ${teamName}`}>
          {[0, 0.25, 0.5, 0.75, 1].map((p) => (
            <g key={p}>
              <line x1={MARGIN.l} x2={W - MARGIN.r} y1={Y(p)} y2={Y(p)} style={{ stroke: "var(--border)" }} />
              <text x={MARGIN.l - 6} y={Y(p) + 4} textAnchor="end">
                {pct(p)}
              </text>
            </g>
          ))}
          {points.map((p, j) =>
            (j % tickEvery === 0 && n - 1 - j >= tickEvery) || j === n - 1 ? (
              <text key={p.journee} x={X(j)} y={H - 6} textAnchor="middle">
                {journeeName(j)}
              </text>
            ) : null,
          )}
          <line
            x1={X(marked)}
            x2={X(marked)}
            y1={MARGIN.t}
            y2={H - MARGIN.b}
            style={{ stroke: "var(--muted)" }}
            strokeDasharray={hover === null ? "3 3" : undefined}
          />
          {series.map((s) => (
            <path
              key={s.key}
              d={path(s.key)}
              fill="none"
              style={{ stroke: s.color }}
              strokeWidth={2}
              strokeLinejoin="round"
            />
          ))}
          {markedPoint &&
            series.map((s) => (
              <circle
                key={s.key}
                cx={X(marked)}
                cy={Y(markedPoint.team[s.key])}
                r={4}
                style={{ fill: s.color, stroke: "var(--surface)" }}
                strokeWidth={2}
              />
            ))}
          {lastPoint &&
            series.map((s, i) => (
              <g key={s.key}>
                <rect x={W - MARGIN.r + 6} y={(endYs[i] ?? 0) - 5} width={8} height={2} style={{ fill: s.color }} />
                <text x={W - MARGIN.r + 18} y={endYs[i]} className="lbl">
                  {`${s.label} ${pct(lastPoint.team[s.key])}`}
                </text>
              </g>
            ))}
          {points.map((p, j) => (
            <Column key={p.journee} point={p} series={series} x={X(j)} width={step || W} onHover={setHover} />
          ))}
        </svg>
      </div>
    </div>
  );
}
