import { useRouteLoaderData } from "react-router";
import type { LeagueData } from "../data/api";

export const LEAGUE_ROUTE = "league";

/** The data of the current league, loaded by the league route before any of its pages renders. */
export function useLeagueData(): LeagueData {
  const data = useRouteLoaderData<LeagueData>(LEAGUE_ROUTE);
  if (!data) throw new Error("useLeagueData() hors d'une page de ligue");
  return data;
}
