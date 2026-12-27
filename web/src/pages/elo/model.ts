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
 * The model's strength of a team on the Elo scale: its power relative to the league mean (points of Game Score),
 * through the model's own logit per point of power. Same gap = same odds of a win in both columns.
 */
export const modelElo = (file: TeamsFile, elo: EloFile, powerRel: number) =>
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
  model: number;
  /** model minus Elo: what the players' ratings say that the results do not, and the other way round */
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
      const model = modelElo(file, elo, team.power_rel);
      return {
        id: t.id,
        name: t.name,
        elo: rating,
        step: before ? rating - ratingOf(before, t.id) : null,
        season: rating - ratingOf(first, t.id),
        model,
        gap: model - rating,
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

export interface EloPoint {
  journee: number;
  elo: number;
  model: number;
}

/** A team at every journée of the history: its Elo and the model's strength on the same scale. */
export function eloTrajectory(file: TeamsFile, elo: EloFile, id: number): EloPoint[] {
  return elo.history.map((snap, j) => ({
    journee: j,
    elo: ratingOf(snap, id),
    model: modelElo(file, elo, teamSnapshot(snapshotAt(file, j), id).power_rel),
  }));
}

export interface ForecastPair {
  home: number;
  away: number;
  time: string;
  elo: number;
  model: number;
  /** null for games not played yet */
  homeWon: boolean | null;
}

/** The games of the journée after j, forecast by both. */
export function forecastsAt(file: TeamsFile, elo: EloFile, j: number): ForecastPair[] {
  const mine = new Map(eloSnapshotAt(elo, j).next.map((g) => [`${g.home}-${g.away}`, g.p_home]));
  return snapshotAt(file, j).next.flatMap((g) => {
    const p = mine.get(`${g.home}-${g.away}`);
    return p === undefined
      ? []
      : [
          {
            home: g.home,
            away: g.away,
            time: g.time,
            elo: p,
            model: g.p_home,
            homeWon: g.home_won,
          },
        ];
  });
}
