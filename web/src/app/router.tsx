import { createHashRouter, redirect } from "react-router";
import type { LoaderFunctionArgs } from "react-router";
import { DataError, loadAllTeams, loadLeague, loadLeagues } from "../data/api";
import { AbsentsPage } from "../pages/absents/AbsentsPage";
import { DataPage } from "../pages/data/DataPage";
import { EloPage } from "../pages/elo/EloPage";
import { MethodPage } from "../pages/method/MethodPage";
import { PlayersPage } from "../pages/players/PlayersPage";
import { TeamsPage } from "../pages/teams/TeamsPage";
import { ErrorPage } from "./ErrorPage";
import { Layout, Loading, LoadingPage } from "./Layout";
import { LEAGUE_ROUTE, ROOT_ROUTE } from "./useLeagueData";

/** "/" opens the first league of leagues.json (Betclic Élite). */
async function homeLoader() {
  const [first] = await loadLeagues();
  if (!first) throw new DataError("leagues.json ne contient aucune ligue");
  return redirect(`/${first.key}`);
}

const leagueLoader = ({ params }: LoaderFunctionArgs) => loadLeague(params.league ?? "");

/** Former page addresses of a league -> current ones (old links keep working). */
const RENAMED = { joueurs: "notes", donnees: "sources", absents: "absences", methode: "methode" };

// Hash routing (#/e1/notes): GitHub Pages serves static files under a sub-path, with no rewrite to index.html.
export const router = createHashRouter([
  {
    id: ROOT_ROUTE,
    path: "/",
    loader: loadLeagues,
    element: <Layout />,
    errorElement: <ErrorPage standalone />,
    hydrateFallbackElement: <LoadingPage />,
    children: [
      { index: true, loader: homeLoader, element: <Loading /> },
      // shared by the leagues: it compares their parameters
      { path: "methode", loader: loadAllTeams, element: <MethodPage /> },
      {
        id: LEAGUE_ROUTE,
        path: ":league",
        loader: leagueLoader,
        errorElement: <ErrorPage />,
        children: [
          { index: true, element: <TeamsPage /> },
          { path: "notes", element: <PlayersPage /> },
          { path: "elo", element: <EloPage /> },
          { path: "absences", element: <AbsentsPage /> },
          { path: "sources", element: <DataPage /> },
          ...Object.entries(RENAMED).map(([from, to]) => ({
            path: from,
            loader: ({ params }: LoaderFunctionArgs) =>
              redirect(to === "methode" ? "/methode" : `/${params.league ?? ""}/${to}`),
          })),
        ],
      },
    ],
  },
]);
