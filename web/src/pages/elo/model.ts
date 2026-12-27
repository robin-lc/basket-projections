/** What the Elo page derives from elo.json and teams.json, as pure functions. */
import { DataError } from "../../data/api";
import type { EloFile, TeamsFile } from "../../data/schema";
import { snapshotAt, teamSnapshot } from "../teams/model";

type EloSnapshot = EloFile["history"][number];

export function eloSnapshotAt(elo: EloFile, j: number): EloSnapshot {
  const snap = elo.history[j];
  if (!snap) throw new DataError(`journée ${j} absente de l'historique Elo`);
  return snap;
}

function ratingOf(snap: EloSnapshot, id: number): number {
  const rating = snap.ratings[String(id)];
  if (rating === undefined)
    throw new DataError(`équipe ${id} sans Elo à la journée ${snap.journee}`);
  return rating;
}

/**
 * Scout's strength of a team (the model of the projections) on the Elo scale: its power relative to the league mean (points of Game Score),
 * through Scout's own logit per point of power. Same gap = same odds of a win in both columns.
 */
export const scoutElo = (file: TeamsFile, elo: EloFile, powerRel: number) =>
  elo.start + (powerRel * file.calibration.k * elo.scale) / Math.LN10;

export interface EloRow {
  id: number;
  name: string;
  /** 1-based, by Elo */
  rank: number;
  /** places gained since the journée before (negative: lost); null before the season */
  rankStep: number | null;
  elo: number;
  /** since the journée before; null before the season */
  step: number | null;
  /** since the first game of the season */
  season: number;
  scout: number;
  /** Scout minus Elo: what the players' ratings say that the results do not, and the other way round */
  gap: number;
  wins: number;
  losses: number;
  newcomer: EloFile["newcomers"][string] | null;
}

/** 1-based rank of each team by Elo at a snapshot. */
function ranksOf(file: TeamsFile, snap: EloSnapshot): Map<number, number> {
  const order = file.teams
    .map((t) => ({ id: t.id, elo: ratingOf(snap, t.id) }))
    .toSorted((a, b) => b.elo - a.elo);
  return new Map(order.map((t, i) => [t.id, i + 1]));
}

/** The teams as of journée j, best Elo first. */
export function rowsAt(file: TeamsFile, elo: EloFile, j: number): EloRow[] {
  const snap = eloSnapshotAt(elo, j);
  const before = j > 0 ? eloSnapshotAt(elo, j - 1) : null;
  const ranksBefore = before && ranksOf(file, before);
  const first = eloSnapshotAt(elo, 0);
  const projected = snapshotAt(file, j);
  return file.teams
    .map((t) => {
      const rating = ratingOf(snap, t.id);
      const team = teamSnapshot(projected, t.id);
      const scout = scoutElo(file, elo, team.power_rel);
      return {
        id: t.id,
        name: t.name,
        elo: rating,
        step: before ? rating - ratingOf(before, t.id) : null,
        season: rating - ratingOf(first, t.id),
        scout,
        gap: scout - rating,
        wins: team.real_wins,
        losses: team.real_losses,
        newcomer: elo.newcomers[String(t.id)] ?? null,
      };
    })
    .toSorted((a, b) => b.elo - a.elo)
    .map((row, i) => {
      const previous = ranksBefore?.get(row.id);
      return { ...row, rank: i + 1, rankStep: previous === undefined ? null : previous - (i + 1) };
    });
}

/** The lowest and highest ratings of the season, all teams and journées: a scale that stays put from one journée to
 * the next. */
export function ratingRange(elo: EloFile): { low: number; high: number } {
  const ratings = elo.history.flatMap((snap) => Object.values(snap.ratings));
  return { low: Math.min(...ratings), high: Math.max(...ratings) };
}

/** A game of the season as one of its teams lived it. */
export interface TeamGame {
  journee: number;
  opponent: number;
  home: boolean;
  /** points scored minus points conceded */
  margin: number;
  /** chances of winning just before the game */
  chance: number;
  /** Elo points won or lost */
  change: number;
  /** already counted in the ratings of the journée shown */
  counted: boolean;
}

/** Every game of a team this season by time, those counted in the ratings of journée j being marked. */
export function seasonOf(file: TeamsFile, elo: EloFile, id: number, j: number): TeamGame[] {
  const team = teamSnapshot(snapshotAt(file, j), id);
  let left = team.real_wins + team.real_losses;
  return elo.games
    .filter((g) => g.home === id || g.away === id)
    .map((g) => {
      const home = g.home === id;
      // a postponed game keeps its journée: it only counts once played
      const counted = g.journee <= j && left > 0;
      if (counted) left -= 1;
      return {
        journee: g.journee,
        opponent: home ? g.away : g.home,
        home,
        margin: home ? g.margin : -g.margin,
        chance: home ? g.p_home : 1 - g.p_home,
        change: home ? g.change : -g.change,
        counted,
      };
    });
}
