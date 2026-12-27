import { useState } from "react";
import { useTooltip } from "../../components/Tooltip";
import { useElementWidth } from "../../lib/useElementWidth";
import type { EloPoint } from "./model";
import styles from "./EloPage.module.css";

interface Props {
  teamName: string;
  /** the selected team, journée by journée */
  points: readonly EloPoint[];
  /** Elo of every other team, journée by journée: the context */
  others: readonly (readonly number[])[];
  /** league mean */
  mean: number;
  /** index of the journée shown */
  journee: number;
}

const MARGIN = { l: 40, r: 96, t: 10, b: 24 };
const H = 260;
const TICK = 100;
const LABEL_GAP = 14;

const journeeName = (j: number) => (j ? `J${j}` : "Avant");
const rounded = (x: number) => String(Math.round(x));

function Column({
  point,
  teamName,
  x,
  width,
  onHover,
}: {
  point: EloPoint;
  teamName: string;
  x: number;
  width: number;
  onHover: (j: number | null) => void;
}) {
  const value = `${journeeName(point.journee)} · ${teamName}`;
  const label = `Elo ${rounded(point.elo)} · Modèle ${rounded(point.model)}`;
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
      onPointerLeave={(e) => {
        tooltip.onPointerLeave(e);
        if (e.pointerType !== "touch") onHover(null);
      }}
      onBlur={() => {
        onHover(null);
        tooltip.onBlur();
      }}
    />
  );
}

/** The Elo of a team through the season, next to the model's strength on the same scale, the other teams behind. */
export function EloChart({ teamName, points, others, mean, journee }: Props) {
  const [ref, width] = useElementWidth<HTMLDivElement>(320);
  const [hover, setHover] = useState<number | null>(null);
  const W = Math.max(260, width);
  const n = points.length;
  const values = [...others.flat(), ...points.flatMap((p) => [p.elo, p.model]), mean];
  const low = Math.floor(Math.min(...values) / TICK) * TICK;
  const high = Math.ceil(Math.max(...values) / TICK) * TICK;
  const plotW = W - MARGIN.l - MARGIN.r;
  const step = n > 1 ? plotW / (n - 1) : plotW;
  const X = (j: number) => MARGIN.l + (n > 1 ? j * step : plotW / 2);
  const Y = (rating: number) =>
    MARGIN.t + ((high - rating) / (high - low || 1)) * (H - MARGIN.t - MARGIN.b);
  const path = (ratings: readonly number[]) =>
    ratings.map((r, j) => `${j ? "L" : "M"}${X(j).toFixed(1)},${Y(r).toFixed(1)}`).join("");
  const ticks = Array.from({ length: (high - low) / TICK + 1 }, (_, i) => low + i * TICK);
  const tickEvery = Math.max(1, Math.ceil(28 / step));
  const marked = hover ?? journee;
  const shown = points[marked];
  const end = points.at(-1);

  // end labels pushed apart when both lines finish close to each other
  let eloY = end ? Y(end.elo) + 4 : 0;
  let modelY = end ? Y(end.model) + 4 : 0;
  if (Math.abs(eloY - modelY) < LABEL_GAP) {
    const middle = (eloY + modelY) / 2;
    const eloAbove = eloY <= modelY;
    eloY = middle + (eloAbove ? -LABEL_GAP : LABEL_GAP) / 2;
    modelY = middle + (eloAbove ? LABEL_GAP : -LABEL_GAP) / 2;
  }

  return (
    <div>
      <p className={`note ${styles.legend}`}>
        <span>
          <i className={styles.lineElo} />
          {`Elo de ${teamName}`}
        </span>
        <span>
          <i className={styles.lineModel} />
          Force selon le modèle, sur la même échelle
        </span>
        <span>
          <i className={styles.lineOther} />
          Elo des autres équipes
        </span>
      </p>
      <div className="card" ref={ref}>
        <svg width={W} height={H} role="img" aria-label={`Elo de ${teamName}, journée par journée`}>
          {ticks.map((t) => (
            <g key={t}>
              <line
                x1={MARGIN.l}
                x2={W - MARGIN.r}
                y1={Y(t)}
                y2={Y(t)}
                style={{ stroke: t === mean ? "var(--muted)" : "var(--border)" }}
                strokeWidth={1}
              />
              <text x={MARGIN.l - 6} y={Y(t) + 4} textAnchor="end">
                {t}
              </text>
            </g>
          ))}
          {others.map((ratings, i) => (
            <path
              // oxlint-disable-next-line react/no-array-index-key -- anonymous context lines, never reordered
              key={i}
              d={path(ratings)}
              fill="none"
              style={{ stroke: "var(--track)" }}
              strokeWidth={1}
            />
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
            style={{ stroke: "var(--text)" }}
            strokeWidth={1}
            strokeDasharray={hover === null ? "4 3" : undefined}
          />
          <path
            d={path(points.map((p) => p.model))}
            fill="none"
            style={{ stroke: "var(--text-2)" }}
            strokeWidth={1.5}
            strokeDasharray="5 4"
            strokeLinejoin="round"
          />
          <path
            d={path(points.map((p) => p.elo))}
            fill="none"
            style={{ stroke: "var(--blue)" }}
            strokeWidth={2}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
          {shown && (
            <>
              <circle
                cx={X(marked)}
                cy={Y(shown.model)}
                r={3.5}
                style={{ fill: "var(--text-2)", stroke: "var(--surface)" }}
                strokeWidth={2}
              />
              <circle
                cx={X(marked)}
                cy={Y(shown.elo)}
                r={4.5}
                style={{ fill: "var(--blue)", stroke: "var(--surface)" }}
                strokeWidth={2}
              />
            </>
          )}
          {end && (
            <>
              <text x={W - MARGIN.r + 8} y={eloY} className="lbl">
                {`Elo ${rounded(end.elo)}`}
              </text>
              <text x={W - MARGIN.r + 8} y={modelY} className="lbl">
                {`Modèle ${rounded(end.model)}`}
              </text>
            </>
          )}
          {points.map((p, j) => (
            <Column
              key={p.journee}
              point={p}
              teamName={teamName}
              x={X(j)}
              width={step}
              onHover={setHover}
            />
          ))}
        </svg>
      </div>
    </div>
  );
}
