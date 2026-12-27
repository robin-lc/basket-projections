import { useTooltip } from "../../components/Tooltip";
import { signed } from "../../lib/format";
import { median } from "../../lib/sort";
import { useElementWidth } from "../../lib/useElementWidth";
import type { TeamView } from "./model";

interface Props {
  teams: readonly TeamView[];
  selected: number;
  onSelect: (id: number) => void;
}

interface Point {
  team: TeamView;
  attack: number;
  defense: number;
}

const MARGIN = { l: 36, r: 12, t: 12, b: 34 };

function Dot({
  point,
  x,
  y,
  selected,
  onSelect,
}: {
  point: Point;
  x: number;
  y: number;
  selected: boolean;
  onSelect: (id: number) => void;
}) {
  const { team } = point;
  const tooltip = useTooltip(
    `Attaque ${point.attack} · Défense ${point.defense} · Force ${signed(team.power_rel)}`,
    team.name,
  );
  // same colours as the Force column; full colour from ±3 GS, sqrt keeps mid-table teams visible
  const strength = 0.3 + 0.7 * Math.sqrt(Math.min(1, Math.abs(team.power_rel) / 3));
  return (
    <g
      style={{ cursor: "pointer" }}
      role="button"
      aria-label={team.name}
      onClick={() => {
        onSelect(team.id);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") onSelect(team.id);
      }}
      {...tooltip}
    >
      <circle cx={x} cy={y} r={12} fill="transparent" />
      <circle
        cx={x}
        cy={y}
        r={5.5}
        style={{
          fill: team.power_rel >= 0 ? "var(--blue)" : "var(--red)",
          stroke: "var(--surface)",
        }}
        fillOpacity={strength}
        strokeWidth={2}
      />
      <text x={x + 8} y={y + 4} className="lbl" fontWeight={selected ? 700 : 400}>
        {team.code}
      </text>
    </g>
  );
}

/** Attack vs defense profile of the teams; dashed cross = median of the teams. */
export function Scatter({ teams, selected, onSelect }: Props) {
  const [ref, width] = useElementWidth<HTMLDivElement>(300);
  const W = Math.max(260, width);
  const H = Math.min(W, 420);
  const points = teams.flatMap((team): Point[] =>
    team.profile.attaque !== null && team.profile.defense_reb !== null
      ? [{ team, attack: team.profile.attaque, defense: team.profile.defense_reb }]
      : [],
  );
  if (!points.length) {
    return (
      <div className="card" ref={ref}>
        <p className="muted">Pas encore de notes.</p>
      </div>
    );
  }
  const values = points.flatMap((p) => [p.attack, p.defense]);
  const lo = Math.min(...values, 50) - 5;
  const hi = Math.max(...values, 50) + 5;
  const X = (v: number) => MARGIN.l + ((v - lo) / (hi - lo)) * (W - MARGIN.l - MARGIN.r);
  const Y = (v: number) => H - MARGIN.b - ((v - lo) / (hi - lo)) * (H - MARGIN.t - MARGIN.b);
  const ticks: number[] = [];
  for (let v = Math.ceil(lo / 10) * 10; v <= hi; v += 10) ticks.push(v);
  const mx = median(teams.map((t) => t.profile.attaque));
  const my = median(teams.map((t) => t.profile.defense_reb));
  // the selected team drawn last, on top
  const ordered = points.toSorted(
    (a, b) => Number(a.team.id === selected) - Number(b.team.id === selected),
  );

  return (
    <div className="card" ref={ref}>
      <svg width={W} height={H} role="img" aria-label="Attaque contre défense par équipe">
        {ticks.map((v) => (
          <g key={v}>
            <line
              x1={X(v)}
              x2={X(v)}
              y1={MARGIN.t}
              y2={H - MARGIN.b}
              style={{ stroke: "var(--border)" }}
            />
            <line
              x1={MARGIN.l}
              x2={W - MARGIN.r}
              y1={Y(v)}
              y2={Y(v)}
              style={{ stroke: "var(--border)" }}
            />
            <text x={X(v)} y={H - MARGIN.b + 14} textAnchor="middle">
              {v}
            </text>
            <text x={MARGIN.l - 6} y={Y(v) + 4} textAnchor="end">
              {v}
            </text>
          </g>
        ))}
        {mx !== null && (
          <line
            x1={X(mx)}
            x2={X(mx)}
            y1={MARGIN.t}
            y2={H - MARGIN.b}
            style={{ stroke: "var(--muted)" }}
            strokeDasharray="3 3"
          />
        )}
        {my !== null && (
          <line
            x1={MARGIN.l}
            x2={W - MARGIN.r}
            y1={Y(my)}
            y2={Y(my)}
            style={{ stroke: "var(--muted)" }}
            strokeDasharray="3 3"
          />
        )}
        <text x={W - MARGIN.r} y={H - 4} textAnchor="end">
          Attaque (tir + création) →
        </text>
        <text x={4} y={MARGIN.t - 2}>
          ↑ Défense (rebond + défense)
        </text>
        {ordered.map((p) => (
          <Dot
            key={p.team.id}
            point={p}
            x={X(p.attack)}
            y={Y(p.defense)}
            selected={p.team.id === selected}
            onSelect={onSelect}
          />
        ))}
      </svg>
    </div>
  );
}
