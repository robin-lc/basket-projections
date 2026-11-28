/** What the Équipes page derives from teams.json, as pure functions. */
import { DataError } from "../../data/api";
import type { Fixture, League, Snapshot, Stake, TeamSnapshot, TeamsFile, Zone } from "../../data/schema";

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
  return file.teams.map((t) => ({ ...t, ...teamSnapshot(snap, t.id) })).sort((a, b) => b.wins - a.wins);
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

export function zoneLabels(zones: TeamsFile["zones"], labels: League["labels"]): Record<Zone, string> {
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

/** "J5 · 3/8 matchs joués", "J5 · terminée", "J0 · avant le début de la saison" */
export function journeeLabel(file: TeamsFile, j: number): string {
  if (j === 0) return "J0 · avant le début de la saison";
  const played = gamesOfJournee(file, j);
  const full = file.teams.length / 2;
  return `J${j} · ${played < full ? `${played}/${full} matchs joués` : "terminée"}`;
}

/** A journée still being played (fewer games than half the teams). */
export const isPartial = (file: TeamsFile, j: number) => j > 0 && gamesOfJournee(file, j) < file.teams.length / 2;

export const ratedInRotation = (t: TeamSnapshot) => t.rotation_size - t.unrated_rotation;

export const realGames = (t: TeamSnapshot) => t.real_wins + t.real_losses;

/** Real win rate, -1 before the team's first game (sorted last). */
export const realWinRate = (t: TeamSnapshot) => (realGames(t) ? t.real_wins / realGames(t) : -1);

/** The stakes of a game, the team whose season depends the most on it first. */
export function stakesOf(fixture: Fixture): [number, Stake][] {
  return Object.entries(fixture.stakes)
    .flatMap(([id, s]): [number, Stake][] => (s ? [[Number(id), s]] : []))
    .sort(([, a], [, b]) => Math.abs(b.win - b.loss) - Math.abs(a.win - a.loss));
}
