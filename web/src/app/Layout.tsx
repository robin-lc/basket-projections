import { NavLink, Outlet, useLocation, useNavigation } from "react-router";
import { useLeagueData } from "./useLeagueData";
import styles from "./Layout.module.css";

const PAGES = [
  { path: "", label: "Équipes" },
  { path: "joueurs", label: "Joueurs" },
  { path: "donnees", label: "Données" },
  { path: "absents", label: "Absents" },
  { path: "methode", label: "Méthode" },
] as const;

/** Page part of the current path: "/e1/joueurs" -> "joueurs", "/e1" -> "". */
function usePagePath(): string {
  const { pathname } = useLocation();
  return pathname.split("/").slice(2).join("/");
}

function LeagueSwitch() {
  const { leagues, league } = useLeagueData();
  const page = usePagePath();
  // Betclic Élite (e1) first
  const sorted = [...leagues].sort((a, b) => a.key.localeCompare(b.key));
  return (
    <span className={styles.leagues}>
      {sorted.map((l) =>
        l.key === league.key ? (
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
  const { league } = useLeagueData();
  const loading = useNavigation().state === "loading";
  return (
    <main className={styles.main} aria-busy={loading}>
      <nav className={styles.nav} aria-label="Pages">
        {PAGES.map(({ path, label }) => (
          <NavLink key={path} to={`/${league.key}/${path}`} end>
            {label}
          </NavLink>
        ))}
        <LeagueSwitch />
      </nav>
      <Outlet />
    </main>
  );
}

export function LoadingPage() {
  return (
    <main className={styles.main}>
      <p className="empty">Chargement des données…</p>
    </main>
  );
}
