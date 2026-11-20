import { useState } from "react";
import { NavLink, Outlet, useLocation, useNavigation, useParams } from "react-router";
import { useLeagues } from "./useLeagueData";
import styles from "./Layout.module.css";

const LEAGUE_PAGES = [
  { path: "", label: "Équipes" },
  { path: "joueurs", label: "Joueurs" },
  { path: "donnees", label: "Données" },
  { path: "absents", label: "Absents" },
] as const;

/** Page part of the current path: "/e1/joueurs" -> "joueurs", "/e1" -> "". */
function usePagePath(): string {
  const { pathname } = useLocation();
  return pathname.split("/").slice(2).join("/");
}

/**
 * League of the league pages linked from the menu: the current one, or on a shared page (Méthode)
 * the last one visited, so that "Joueurs" goes back to the league the reader came from.
 */
function useMenuLeague(): string | undefined {
  const leagues = useLeagues();
  const { league } = useParams();
  const current = leagues.some((l) => l.key === league) ? league : undefined;
  const [last, setLast] = useState(current ?? leagues[0]?.key);
  if (current && current !== last) setLast(current); // state derived from the previous renders
  return current ?? last;
}

function LeagueSwitch({ current }: { current: string }) {
  const leagues = useLeagues();
  const page = usePagePath();
  // in the order of leagues.json (engine/src/basket_engine/league.py)
  return (
    <span className={styles.leagues}>
      {leagues.map((l) =>
        l.key === current ? (
          <b key={l.key}>{l.name}</b>
        ) : (
          <NavLink key={l.key} to={`/${l.key}/${page}`}>
            {l.name}
          </NavLink>
        ),
      )}
    </span>
  );
}

export function Layout() {
  const league = useMenuLeague();
  const { league: current } = useParams();
  const loading = useNavigation().state === "loading";
  return (
    <main className={styles.main} aria-busy={loading}>
      <nav className={styles.nav} aria-label="Pages">
        {league !== undefined &&
          LEAGUE_PAGES.map(({ path, label }) => (
            <NavLink key={path} to={`/${league}/${path}`} end>
              {label}
            </NavLink>
          ))}
        <NavLink to="/methode">Méthode</NavLink>
        {current !== undefined && <LeagueSwitch current={current} />}
      </nav>
      <Outlet />
    </main>
  );
}

export const Loading = () => <p className="empty">Chargement des données…</p>;

/** Before the first data is loaded, without the menu (it needs leagues.json). */
export function LoadingPage() {
  return (
    <main className={styles.main}>
      <Loading />
    </main>
  );
}
