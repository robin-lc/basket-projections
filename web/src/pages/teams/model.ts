/** What the Équipes page derives from teams.json, as pure functions. */
import { DataError } from "../../data/api";
import type { Payrolls } from "../../data/payroll";
import type { League, Snapshot, TeamSnapshot, TeamsFile, Zone } from "../../data/schema";

export type TeamInfo = TeamsFile["teams"][number];
/** A team as of a journée: its static fields and that journée's snapshot. */
export type TeamView = TeamInfo & TeamSnapshot;

export function snapshotAt(file: TeamsFile, j: number): Snapshot {
  const snap = file.history[j];
  if (!snap) throw new DataError(`journée ${j} absente de l'historique`);
  return snap;
}

export function teamSnapshot(snap: Snapshot, id: number): TeamSnapshot {
  const t = snap.teams[String(id)];
  if (!t) throw new DataError(`équipe ${id} absente de la journée ${snap.journee}`);
  return t;
}

/** The teams as of journée j, best expected wins first (the projected ranking). */
export function teamsAt(file: TeamsFile, j: number): TeamView[] {
  const snap = snapshotAt(file, j);
  return file.teams
    .map((t) => ({ ...t, ...teamSnapshot(snap, t.id) }))
    .toSorted((a, b) => b.wins - a.wins);
}

/** Projected rank of each team (id -> 1-based rank) as of journée j. */
export function ranksAt(file: TeamsFile, j: number): Map<number, number> {
  return new Map(teamsAt(file, j).map((t, i) => [t.id, i + 1]));
}

export interface TrajectoryPoint {
  journee: number;
  rank: number;
  team: TeamSnapshot;
}

/** A team at every journée of the history, with its projected rank. */
export function trajectory(file: TeamsFile, id: number): TrajectoryPoint[] {
  return file.history.map((_, j) => ({
    journee: j,
    rank: ranksAt(file, j).get(id) ?? 0,
    team: teamSnapshot(snapshotAt(file, j), id),
  }));
}

/** End-of-season outcomes that do not overlap, best first: together they cover every rank. */
export const OUTCOMES = ["promotion", "playoffs", "playin", "middle", "relegation"] as const;
export type Outcome = (typeof OUTCOMES)[number];

/** Probability of each outcome; the zone probabilities are cumulative (1st ⊂ play-off ⊂ play-in). */
export function outcomeProbabilities(t: TeamSnapshot): Record<Outcome, number> {
  return {
    promotion: t.p_promotion,
    playoffs: Math.max(0, t.p_playoffs - t.p_promotion),
    playin: Math.max(0, t.p_playin - t.p_playoffs),
    middle: Math.max(0, 1 - t.p_playin - t.p_relegation),
    relegation: t.p_relegation,
  };
}

/** First and last rank of each outcome, in a league of `n` teams. */
export function outcomeRanks(
  zones: TeamsFile["zones"],
  n: number,
): Record<Outcome, [number, number]> {
  return {
    promotion: [1, zones.promotion],
    playoffs: [zones.promotion + 1, zones.playoffs],
    playin: [zones.playoffs + 1, zones.playin],
    middle: [zones.playin + 1, n - zones.relegation],
    relegation: [n - zones.relegation + 1, n],
  };
}

export function zoneLabels(
  zones: TeamsFile["zones"],
  labels: League["labels"],
): Record<Zone, string> {
  return {
    promotion: zones.promotion === 1 ? labels.promotion_long : `top ${zones.promotion}`,
    playoffs: "play-off",
    playin: "play-in",
    relegation: labels.relegation_zone,
  };
}

/** Header of the 1st place column: "1er", or "Top 2" for a league with 2 promoted teams. */
export const promotionHeader = (zones: TeamsFile["zones"], labels: League["labels"]) =>
  zones.promotion === 1 ? labels.promotion : `Top ${zones.promotion}`;

/** Games played during journée j (0 for the pre-season snapshot). */
export function gamesOfJournee(file: TeamsFile, j: number): number {
  if (j === 0) return 0;
  return snapshotAt(file, j).matches - snapshotAt(file, j - 1).matches;
}

/** "J5 · 3/8 matchs joués", "J5 · terminée", "J0 · avant la saison" */
export function journeeLabel(file: TeamsFile, j: number): string {
  if (j === 0) return "J0 · avant la saison";
  const played = gamesOfJournee(file, j);
  const full = file.teams.length / 2;
  return `J${j} · ${played < full ? `${played}/${full} matchs joués` : "terminée"}`;
}

export const ratedInRotation = (t: TeamSnapshot) => t.rotation_size - t.unrated_rotation;

export const realGames = (t: TeamSnapshot) => t.real_wins + t.real_losses;

/** Real win rate, -1 before the team's first game (sorted last). */
export const realWinRate = (t: TeamSnapshot) => (realGames(t) ? t.real_wins / realGames(t) : -1);

/** Payroll rank of each team (by id, equal payrolls share theirs) minus its projected rank: positive = does better than it pays. */
export function placesOverPayroll(
  ranked: readonly Pick<TeamView, "id" | "name">[],
  payrolls: Payrolls,
): Map<number, number> {
  const amounts = Object.values(payrolls);
  return new Map(
    ranked.flatMap(({ id, name }, i) => {
      const euros = payrolls[name];
      return euros === undefined ? [] : [[id, amounts.filter((x) => x > euros).length - i]];
    }),
  );
}
