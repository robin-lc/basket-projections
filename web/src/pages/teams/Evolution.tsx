import { useState } from "react";
import { useTooltip } from "../../components/Tooltip";
import type { League, TeamsFile } from "../../data/schema";
import { ordinal, pct } from "../../lib/format";
import { useElementWidth } from "../../lib/useElementWidth";
import {
  OUTCOMES,
  outcomeProbabilities,
  outcomeRanks,
  promotionHeader,
  realGames,
  trajectory,
} from "./model";
import type { Outcome, TrajectoryPoint } from "./model";
import styles from "./TeamsPage.module.css";

interface Props {
  file: TeamsFile;
  league: League;
  teamId: number;
  teamName: string;
  /** index of the journée shown */
  journee: number;
}

interface Band {
  outcome: Outcome;
  label: string;
  ranks: string;
  color: string;
}

const MARGIN = { l: 8, r: 120, t: 6, b: 24 };
const H = 220;
const LABEL_GAP = 13;
/** below this, a band gets no end label */
const LABEL_MIN = 0.01;

/** Diverging, from the theme (base.css): blues for the top of the table, neutral gray mid-table, red at the bottom. */
const COLORS: Record<Outcome, string> = {
  promotion: "var(--band-promotion)",
  playoffs: "var(--band-playoffs)",
  playin: "var(--band-playin)",
  middle: "var(--band-middle)",
  relegation: "var(--band-relegation)",
};

function bandsOf(file: TeamsFile, league: League): Band[] {
  const labels: Record<Outcome, string> = {
    promotion: promotionHeader(file.zones, league.labels),
    playoffs: "Play-off",
    playin: "Play-in",
    middle: "Milieu",
    relegation: league.labels.relegation,
  };
  const ranks = outcomeRanks(file.zones, file.teams.length);
  return OUTCOMES.flatMap((outcome): Band[] => {
    const [first, last] = ranks[outcome];
    if (first > last) return [];
    return [
      {
        outcome,
        label: labels[outcome],
        ranks: first === last ? ordinal(first) : `${ordinal(first)}–${ordinal(last)}`,
        color: COLORS[outcome],
      },
    ];
  });
}

/** End-of-band labels pushed apart so that thin neighbouring bands stay readable. */
function dodge(ys: number[], top: number, bottom: number): number[] {
  const order = ys.map((y, i) => ({ y, i })).toSorted((a, b) => a.y - b.y);
  for (let k = 1; k < order.length; k++) {
    const prev = order[k - 1];
    const cur = order[k];
    if (prev && cur) cur.y = Math.max(cur.y, prev.y + LABEL_GAP);
  }
  const overflow = Math.max(0, (order.at(-1)?.y ?? bottom) - bottom);
  const out = [...ys];
  for (const o of order) out[o.i] = Math.max(top, o.y - overflow);
  return out;
}

const journeeName = (j: number) => (j ? `J${j}` : "Avant");

function tooltipText(point: TrajectoryPoint, bands: readonly Band[]) {
  const { team, rank, journee } = point;
  const p = outcomeProbabilities(team);
  const record = realGames(team) ? ` · bilan ${team.real_wins} – ${team.real_losses}` : "";
  return {
    value: `${journeeName(journee)} · ${ordinal(rank)} projeté${record}`,
    label: bands.map((b) => `${b.label} ${pct(p[b.outcome])}`).join(" · "),
  };
}

function Column({
  point,
  bands,
  x,
  width,
  onHover,
}: {
  point: TrajectoryPoint;
  bands: readonly Band[];
  x: number;
  width: number;
  onHover: (j: number | null) => void;
}) {
  const { value, label } = tooltipText(point, bands);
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

/** Where the team should finish, journée after journée: each band is the probability of one outcome. */
export function Evolution({ file, league, teamId, teamName, journee }: Props) {
  const [ref, width] = useElementWidth<HTMLDivElement>(320);
  const [hover, setHover] = useState<number | null>(null);
  const W = Math.max(260, width);
  const points = trajectory(file, teamId);
  const bands = bandsOf(file, league);
  const n = points.length;
  const plotW = W - MARGIN.l - MARGIN.r;
  const step = n > 1 ? plotW / (n - 1) : plotW;
  const X = (j: number) => MARGIN.l + (n > 1 ? j * step : plotW / 2);
  const Y = (cumulative: number) => MARGIN.t + cumulative * (H - MARGIN.t - MARGIN.b);
  const tickEvery = Math.max(1, Math.ceil(28 / step));
  const marked = hover ?? journee;

  // cumulative[j][i]: share of the bands above band i at journée j
  const cumulative = points.map((p) => {
    const probs = outcomeProbabilities(p.team);
    let acc = 0;
    return bands.map((b) => {
      const start = acc;
      acc += probs[b.outcome];
      return [start, acc] as const;
    });
  });
  const area = (i: number) => {
    const top = cumulative.map(
      (c, j) => `${j ? "L" : "M"}${X(j).toFixed(1)},${Y(c[i]?.[0] ?? 0).toFixed(1)}`,
    );
    const bottom = cumulative
      .map((c, j) => `L${X(j).toFixed(1)},${Y(c[i]?.[1] ?? 0).toFixed(1)}`)
      .toReversed();
    return `${top.join("")}${bottom.join("")}Z`;
  };

  const lastPoint = points.at(-1);
  const lastProbs = lastPoint ? outcomeProbabilities(lastPoint.team) : null;
  const ends = cumulative.at(-1) ?? [];
  const labelled = bands.flatMap((b, i) => {
    const span = ends[i];
    return lastProbs && span && lastProbs[b.outcome] >= LABEL_MIN
      ? [{ band: b, y: Y((span[0] + span[1]) / 2) + 4 }]
      : [];
  });
  const labelYs = dodge(
    labelled.map((l) => l.y),
    MARGIN.t + 8,
    H - MARGIN.b,
  );

  return (
    <div>
      <p className={`note ${styles.legend}`}>
        {bands.map((b) => (
          <span key={b.outcome}>
            <i className={styles.swatch} style={{ background: b.color }} />
            {b.label === b.ranks ? b.label : `${b.label} (${b.ranks})`}
          </span>
        ))}
      </p>
      <div className="card" ref={ref}>
        <svg
          width={W}
          height={H}
          role="img"
          aria-label={`Classement final probable de ${teamName}, journée par journée`}
        >
          {bands.map((b, i) => (
            <path
              key={b.outcome}
              d={area(i)}
              style={{ fill: b.color, stroke: "var(--surface)" }}
              strokeWidth={1}
              strokeLinejoin="round"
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
            strokeWidth={1.5}
            strokeDasharray={hover === null ? "4 3" : undefined}
          />
          {lastProbs &&
            labelled.map(({ band }, k) => (
              <text key={band.outcome} x={W - MARGIN.r + 8} y={labelYs[k]} className="lbl">
                {`${band.label} ${pct(lastProbs[band.outcome])}`}
              </text>
            ))}
          {points.map((p, j) => (
            <Column
              key={p.journee}
              point={p}
              bands={bands}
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
