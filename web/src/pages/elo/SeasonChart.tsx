import { useTooltip } from "../../components/Tooltip";
import { DataError } from "../../data/api";
import type { TeamsFile } from "../../data/schema";
import { pct } from "../../lib/format";
import { useElementWidth } from "../../lib/useElementWidth";
import type { EloRow, TeamGame } from "./model";

const MARGIN = { l: 36, r: 8, t: 20 };
const PLOT = 180;
/** room under the plot for the value of a column that reaches its lowest line */
const VALUE_ROOM = 12;
const TICK = 10;
const MAX_BAR = 24;
/** px a game needs for its opponent's code to be written flat, then upright */
const FLAT_CODE = 30;
const UPRIGHT_CODE = 11;
/** below that, one game out of this many is named by its journée */
const SPARSE = 5;

const signed = (x: number) => `${x > 0 ? "+" : ""}${Math.round(x)}`;
const points = (margin: number) => `${Math.abs(margin)} point${Math.abs(margin) > 1 ? "s" : ""}`;

type Team = TeamsFile["teams"][number];

function teamOf(file: TeamsFile, id: number): Team {
  const team = file.teams.find((t) => t.id === id);
  if (!team) throw new DataError(`équipe ${id} inconnue`);
  return team;
}

const describe = (game: TeamGame, opponent: Team) =>
  `${game.margin > 0 ? "victoire" : "défaite"} ${game.home ? "contre" : "chez"} ${opponent.name}`;

/** A column growing from the zero line, rounded at its far end only. */
function columnPath(x: number, width: number, zero: number, end: number): string {
  const r = Math.min(4, width / 2, Math.abs(end - zero));
  const inner = end < zero ? end + r : end - r;
  return `M${x},${zero}V${inner}Q${x},${end} ${x + r},${end}H${x + width - r}Q${x + width},${end} ${x + width},${inner}V${zero}Z`;
}

function Game({
  game,
  opponent,
  x,
  step,
  y,
  labelled,
}: {
  game: TeamGame;
  opponent: Team;
  /** centre of the game's slot */
  x: number;
  step: number;
  y: (change: number) => number;
  labelled: boolean;
}) {
  const title = `J${game.journee} · ${game.home ? "contre" : "chez"} ${opponent.name}`;
  const detail = `${game.margin > 0 ? "Victoire" : "Défaite"} de ${points(game.margin)} · ${signed(game.change)} · ${pct(game.chance)} de chances avant le match`;
  const tooltip = useTooltip(title, detail);
  const width = Math.min(MAX_BAR, step - 2);
  const gain = game.change > 0;
  const bottom = MARGIN.t + PLOT + VALUE_ROOM;
  return (
    <g>
      <path
        opacity={game.counted ? 1 : 0.25}
        d={columnPath(x - width / 2, width, y(0), y(game.change))}
        style={{ fill: gain ? "var(--blue)" : "var(--red)" }}
      />
      {labelled && (
        <text x={x} y={y(game.change) + (gain ? -5 : 14)} textAnchor="middle" className="lbl">
          {signed(game.change)}
        </text>
      )}
      {step >= FLAT_CODE && (
        <text x={x} y={bottom + 18} textAnchor="middle">
          {opponent.code}
        </text>
      )}
      {step < FLAT_CODE && step >= UPRIGHT_CODE && (
        <text
          x={x + 4}
          y={bottom + 8}
          textAnchor="end"
          transform={`rotate(-90 ${x + 4} ${bottom + 8})`}
        >
          {opponent.code}
        </text>
      )}
      {step < UPRIGHT_CODE && game.journee % SPARSE === 0 && (
        <text x={x} y={bottom + 18} textAnchor="middle">
          {`J${game.journee}`}
        </text>
      )}
      <rect
        x={x - step / 2}
        y={0}
        width={step}
        height={bottom}
        fill="transparent"
        aria-label={`${title} : ${detail}`}
        {...tooltip}
      />
    </g>
  );
}

/** Where the Elo started and stands, and the two games that moved it the most. */
function Summary({
  file,
  team,
  best,
  worst,
}: {
  file: TeamsFile;
  team: EloRow;
  best: TeamGame | undefined;
  worst: TeamGame | undefined;
}) {
  const start = Math.round(team.elo - team.season);
  const told = (game: TeamGame) =>
    `${describe(game, teamOf(file, game.opponent))} (${signed(game.change)})`;
  return (
    <p className="note">
      {`Points Elo gagnés ou perdus à chaque match. ${start} avant la saison, ${Math.round(team.elo)} à cette journée.`}
      {best && ` Plus gros gain : ${told(best)}.`}
      {worst && ` Plus grosse perte : ${told(worst)}.`}
    </p>
  );
}

/** The season of a team: what each of its games won or lost it, the ones after the journée shown faded. */
export function SeasonChart({
  file,
  team,
  games,
}: {
  file: TeamsFile;
  team: EloRow;
  games: readonly TeamGame[];
}) {
  const [ref, width] = useElementWidth<HTMLDivElement>(320);
  const W = Math.max(260, width);
  const byChange = games.filter((g) => g.counted).toSorted((a, b) => a.change - b.change);
  const worst = byChange.find((g) => g.change < 0);
  const best = byChange.findLast((g) => g.change > 0);
  const changes = games.map((g) => g.change);
  const high = Math.ceil(Math.max(...changes, TICK) / TICK) * TICK;
  const low = Math.floor(Math.min(...changes, -TICK) / TICK) * TICK;
  const y = (change: number) => MARGIN.t + ((high - change) / (high - low)) * PLOT;
  const step = (W - MARGIN.l - MARGIN.r) / Math.max(1, games.length);
  const height =
    MARGIN.t + PLOT + VALUE_ROOM + (step < FLAT_CODE && step >= UPRIGHT_CODE ? 36 : 24);
  const ticks = Array.from({ length: (high - low) / TICK + 1 }, (_, i) => low + i * TICK);

  return (
    <div>
      <Summary file={file} team={team} best={best} worst={worst} />
      <div className="card" ref={ref}>
        {games.length === 0 ? (
          <p className="muted">Pas encore de match joué.</p>
        ) : (
          <svg
            width={W}
            height={height}
            role="group"
            aria-label={`Points Elo gagnés ou perdus par ${team.name}, match par match`}
          >
            {ticks.map((t) => (
              <g key={t}>
                <line
                  x1={MARGIN.l}
                  x2={W - MARGIN.r}
                  y1={y(t)}
                  y2={y(t)}
                  style={{ stroke: t === 0 ? "var(--muted)" : "var(--border)" }}
                />
                <text x={MARGIN.l - 6} y={y(t) + 4} textAnchor="end">
                  {signed(t)}
                </text>
              </g>
            ))}
            {games.map((g, i) => (
              <Game
                key={`${g.opponent}-${String(g.home)}`}
                game={g}
                opponent={teamOf(file, g.opponent)}
                x={MARGIN.l + (i + 0.5) * step}
                step={step}
                y={y}
                labelled={g === best || g === worst}
              />
            ))}
          </svg>
        )}
      </div>
    </div>
  );
}
