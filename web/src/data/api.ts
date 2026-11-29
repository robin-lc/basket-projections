/** Loads the engine's published JSON (public/data/) and validates it: the front's read-only database. */
import type { z } from "zod";
import { eloFileSchema, leaguesSchema, rosterSchema, teamsFileSchema } from "./schema";
import type { EloFile, League, Roster, TeamsFile } from "./schema";

export class DataError extends Error {
  override name = "DataError";
}

/** A league key that leagues.json does not know (a mistyped URL). */
export class UnknownLeagueError extends Error {
  override name = "UnknownLeagueError";
}

async function fetchParsed<S extends z.ZodType>(path: string, schema: S): Promise<z.infer<S>> {
  const response = await fetch(`${import.meta.env.BASE_URL}data/${path}`);
  if (!response.ok) throw new DataError(`data/${path} : HTTP ${response.status}`);
  const parsed = schema.safeParse(await response.json());
  if (!parsed.success) throw new DataError(`data/${path} ne respecte pas le format attendu : ${parsed.error.message}`);
  return parsed.data;
}

/** One load per file and per session; a failed load is forgotten so that a retry refetches it. */
function cached<T>(loader: (path: string) => Promise<T>): (path: string) => Promise<T> {
  const cache = new Map<string, Promise<T>>();
  return (path) => {
    const hit = cache.get(path);
    if (hit) return hit;
    const promise = loader(path);
    cache.set(path, promise);
    promise.catch(() => cache.delete(path));
    return promise;
  };
}

const leaguesFile = cached((path) => fetchParsed(path, leaguesSchema));
const rosterFile = cached((path) => fetchParsed(path, rosterSchema));
const teamsFile = cached((path) => fetchParsed(path, teamsFileSchema));
const eloFile = cached((path) => fetchParsed(path, eloFileSchema));

export interface LeagueData {
  /** every league, for the league switch */
  leagues: readonly League[];
  league: League;
  roster: Roster;
  teams: TeamsFile;
  elo: EloFile;
}

export const loadLeagues = () => leaguesFile("leagues.json");

/** Everything the pages of a league read. */
export async function loadLeague(key: string): Promise<LeagueData> {
  const leagues = await loadLeagues();
  const league = leagues.find((l) => l.key === key);
  if (!league) throw new UnknownLeagueError(`Ligue inconnue : ${key}`);
  const [roster, teams, elo] = await Promise.all([
    rosterFile(`${key}/roster.json`),
    teamsFile(`${key}/teams.json`),
    eloFile(`${key}/elo.json`),
  ]);
  return { leagues, league, roster, teams, elo };
}

export interface LeagueTeams {
  league: League;
  teams: TeamsFile;
  elo: EloFile;
}

/** The projections and the Elo ratings of every league, in the order of leagues.json (the Méthode page compares them). */
export async function loadAllTeams(): Promise<LeagueTeams[]> {
  const leagues = await loadLeagues();
  return Promise.all(
    leagues.map(async (league) => {
      const [teams, elo] = await Promise.all([
        teamsFile(`${league.key}/teams.json`),
        eloFile(`${league.key}/elo.json`),
      ]);
      return { league, teams, elo };
    }),
  );
}
