import { useRouteLoaderData } from "react-router";
import type { LeagueData } from "../data/api";
import type { League } from "../data/schema";

export const ROOT_ROUTE = "root";
export const LEAGUE_ROUTE = "league";

/** Every league (leagues.json), loaded by the root route. */
export function useLeagues(): readonly League[] {
  const leagues = useRouteLoaderData<readonly League[]>(ROOT_ROUTE);
  if (!leagues) throw new Error("useLeagues() hors de la route racine");
  return leagues;
}

/** The data of the current league, loaded by the league route before any of its pages renders. */
export function useLeagueData(): LeagueData {
  const data = useRouteLoaderData<LeagueData>(LEAGUE_ROUTE);
  if (!data) throw new Error("useLeagueData() hors d'une page de ligue");
  return data;
}
