/** What the Pronostics page derives from teams.json and elo.json, as pure functions. */
import { DataError } from "../../data/api";
import type { EloFile, Fixture, TeamsFile } from "../../data/schema";
import { eloSnapshotAt } from "../elo/model";
import { snapshotAt } from "../teams/model";

export interface Forecast extends Fixture {
  /** the home team's chances according to the Elo; `p_home` is Scout's, the model of the projections */
  elo_home: number;
}

/** The games of the journée after j in playing order, forecast by Scout and by the Elo. */
export function forecastsAt(file: TeamsFile, elo: EloFile, j: number): Forecast[] {
  const byGame = new Map(eloSnapshotAt(elo, j).next.map((g) => [`${g.home}-${g.away}`, g.p_home]));
  return snapshotAt(file, j)
    .next.map((game) => {
      const p = byGame.get(`${game.home}-${game.away}`);
      if (p === undefined)
        throw new DataError(`match ${game.home}-${game.away} sans pronostic Elo à la journée ${j}`);
      return { ...game, elo_home: p };
    })
    .toSorted((a, b) => a.time.localeCompare(b.time));
}

/** The latest journée followed by games: the last one, or the one before it once the season is over. */
export const lastForecastJournee = (file: TeamsFile) =>
  Math.max(
    0,
    file.history.findLastIndex((snapshot) => snapshot.next.length > 0),
  );

export interface Split {
  home: number;
  away: number;
}

/** Whole percentages of both teams, which always add up to 100. */
export function split(pHome: number): Split {
  const home = Math.round(pHome * 100);
  return { home, away: 100 - home };
}

export const homeFavourite = (pHome: number) => pHome >= 0.5;

/** The two forecasts name different favourites; an even split names none. */
export function disagree(game: Forecast): boolean {
  if (split(game.p_home).home === 50 || split(game.elo_home).home === 50) return false;
  return homeFavourite(game.p_home) !== homeFavourite(game.elo_home);
}

export type SeenBy = "both" | "scout" | "elo" | "none";

/** Which forecasts had the winner as their favourite; null for a game not played yet. */
export function seenBy(game: Forecast): SeenBy | null {
  if (game.home_won === null) return null;
  const scout = homeFavourite(game.p_home) === game.home_won;
  const elo = homeFavourite(game.elo_home) === game.home_won;
  if (scout && elo) return "both";
  if (scout) return "scout";
  return elo ? "elo" : "none";
}

export interface Tally {
  played: number;
  scout: number;
  elo: number;
}

/** How many winners each forecast had as its favourite. */
export function tally(games: readonly Forecast[]): Tally {
  const seen = games.map(seenBy).filter((s) => s !== null);
  return {
    played: seen.length,
    scout: seen.filter((s) => s === "both" || s === "scout").length,
    elo: seen.filter((s) => s === "both" || s === "elo").length,
  };
}
