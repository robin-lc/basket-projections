import { useTooltip } from "../../components/Tooltip";
import { median } from "../../lib/sort";
import { useElementWidth } from "../../lib/useElementWidth";
import type { TeamView } from "./model";

const SCORES = [
  ["Tir", "tir"],
  ["Création", "creation"],
  ["Rebond", "rebond"],
  ["Défense", "defense"],
] as const;

const ROW_H = 34;
const LEFT = 90;

function Bar({
  x,
  y,
  width,
  value,
  label,
}: {
  x: number;
  y: number;
  width: number;
  value: number;
  label: string;
}) {
  const tooltip = useTooltip(String(value), `${label} · moyenne pondérée de la rotation`);
  return (
    <rect
      x={x}
      y={y}
      width={width}
      height={10}
      rx={3}
      style={{ fill: "var(--blue)" }}
      {...tooltip}
    />
  );
}

/** The 4 sub-scores of a team; dashed tick = median of the teams. */
export function Profile({ team, teams }: { team: TeamView; teams: readonly TeamView[] }) {
  const [ref, width] = useElementWidth<HTMLDivElement>(280);
  const W = Math.max(280, width);
  const H = SCORES.length * ROW_H + 40;
  const X = (v: number) => LEFT + (v / 100) * (W - LEFT - 36);
  return (
    <div className="card" ref={ref}>
      <svg width={W} height={H} role="img" aria-label={`Profil de ${team.name}`}>
        <text x={0} y={12} className="lbl" fontWeight={600}>
          {`Profil de ${team.name}`}
        </text>
        {SCORES.map(([label, key], i) => {
          const y = 28 + i * ROW_H;
          const v = team.profile[key];
          const avg = median(teams.map((t) => t.profile[key]));
          return (
            <g key={key}>
              <text x={LEFT - 8} y={y + 14} textAnchor="end">
                {label}
              </text>
              <rect
                x={X(0)}
                y={y + 6}
                width={X(100) - X(0)}
                height={10}
                rx={3}
                style={{ fill: "var(--track)" }}
              />
              {v === null ? (
                <text x={X(0) + 6} y={y + 15}>
                  pas de joueur noté
                </text>
              ) : (
                <>
                  <Bar x={X(0)} y={y + 6} width={X(v) - X(0)} value={v} label={label} />
                  <text x={X(v) + 6} y={y + 15} className="lbl">
                    {v}
                  </text>
                </>
              )}
              {avg !== null && (
                <line
                  x1={X(avg)}
                  x2={X(avg)}
                  y1={y + 2}
                  y2={y + 20}
                  style={{ stroke: "var(--text-2)" }}
                  strokeWidth={1.5}
                  strokeDasharray="3 2"
                />
              )}
            </g>
          );
        })}
        <text x={LEFT} y={H - 2}>
          pointillé = médiane des équipes
        </text>
      </svg>
    </div>
  );
}
