import { useRouteLoaderData } from "react-router";
import type { LeagueData } from "../data/api";
import type { League } from "../data/schema";

export const ROOT_ROUTE = "root";
export const LEAGUE_ROUTE = "league";
export const SEASON_ROUTE = "season";

/** Every league (leagues.json), loaded by the root route. */
export function useLeagues(): readonly League[] {
  const leagues = useRouteLoaderData<readonly League[]>(ROOT_ROUTE);
  if (!leagues) throw new Error("useLeagues() hors de la route racine");
  return leagues;
}

/**
 * The data of the league shown, loaded before any of its pages renders: by the league route for its current season,
 * by the season route for a finished one.
 */
export function useLeagueData(): LeagueData {
  const current = useRouteLoaderData<LeagueData>(LEAGUE_ROUTE);
  const finished = useRouteLoaderData<LeagueData>(SEASON_ROUTE);
  const data = finished ?? current;
  if (!data) throw new Error("useLeagueData() hors d'une page de ligue");
  return data;
}
