import { useCallback, useLayoutEffect, useRef, useState } from "react";
import type { MouseEvent } from "react";
import {
  Link,
  NavLink,
  Outlet,
  ScrollRestoration,
  useLocation,
  useNavigate,
  useNavigation,
  useParams,
  useSearchParams,
} from "react-router";
import { currentSeason } from "../data/api";
import type { League } from "../data/schema";
import { seasonLong } from "../lib/format";
import { useLeagues } from "./useLeagueData";
import styles from "./Layout.module.css";

/** `current`: the page describes the current season only, a finished one does not have it. */
const LEAGUE_PAGES = [
  { path: "", label: "Projections", current: false },
  { path: "elo", label: "Elo", current: false },
  { path: "notes", label: "Notes", current: false },
  { path: "absences", label: "Absences", current: false },
  { path: "sources", label: "Sources", current: true },
] as const;

/** Page part of the current path, without the league and the season: "/e1/2025/notes" -> "notes", "/e1" -> "". */
function usePagePath(): string {
  const { pathname } = useLocation();
  const { season } = useParams();
  return pathname
    .split("/")
    .slice(season === undefined ? 2 : 3)
    .join("/");
}

/** "/e1" for the current season of a league, "/e1/2025" for a finished one. */
const seasonPath = (league: League, season: number) =>
  season === currentSeason(league) ? `/${league.key}` : `/${league.key}/${season}`;

/**
 * League of the league pages linked from the menu: the current one, or on a shared page (Méthode)
 * the last one visited, so that "Joueurs" goes back to the league the reader came from.
 */
function useMenuLeague(): League | undefined {
  const leagues = useLeagues();
  const { league } = useParams();
  const current = leagues.find((l) => l.key === league);
  const [last, setLast] = useState(current ?? leagues[0]);
  if (current && current !== last) setLast(current); // state derived from the previous renders
  return current ?? last;
}

/** The season shown, when it is one of the league's: the year of the address, the current season without one. */
function useSeason(league: League | undefined): number | undefined {
  const { league: key, season } = useParams();
  if (!league || league.key !== key) return undefined;
  const year = season === undefined ? currentSeason(league) : Number(season);
  return league.seasons.includes(year) ? year : undefined;
}

/** A menu link. `data-label` lets the CSS reserve the width of its bold (current) version: the menu never shifts. */
function PageLink({
  to,
  end = false,
  onPick,
  children,
}: {
  to: string;
  end?: boolean;
  onPick: (e: MouseEvent<HTMLAnchorElement>) => void;
  children: string;
}) {
  return (
    <NavLink to={to} end={end} data-label={children} onClick={onPick}>
      {children}
    </NavLink>
  );
}

/**
 * The underline of the current page: one bar under the menu, moved in CSS (translate + width). It moves as soon as
 * a link is clicked, without waiting for the new page to render, and follows back / forward and resizes.
 */
function useIndicator() {
  const nav = useRef<HTMLElement>(null);
  const bar = useRef<HTMLSpanElement>(null);
  const { pathname } = useLocation();

  const place = useCallback((link: Element | null) => {
    const el = bar.current;
    if (!el) return;
    if (!(link instanceof HTMLElement)) {
      el.style.opacity = "0";
      return;
    }
    el.style.opacity = "1";
    el.style.translate = `${link.offsetLeft}px 0`;
    el.style.width = `${link.offsetWidth}px`;
  }, []);
  const placeCurrent = useCallback(() => {
    place(nav.current?.querySelector('a[aria-current="page"]') ?? null);
  }, [place]);

  // after each navigation (link, back / forward, redirect), and when the menu's size changes (fonts, window)
  useLayoutEffect(() => {
    placeCurrent();
  }, [pathname, placeCurrent]);
  useLayoutEffect(() => {
    const el = nav.current;
    if (!el) return undefined;
    const observer = new ResizeObserver(placeCurrent);
    observer.observe(el);
    // enable the slide once the bar sits under the first page: it does not slide in from the left on load
    requestAnimationFrame(() => bar.current?.classList.add(styles.ready ?? ""));
    return () => {
      observer.disconnect();
    };
  }, [placeCurrent]);

  const onPick = useCallback(
    (e: MouseEvent<HTMLAnchorElement>) => {
      place(e.currentTarget);
    },
    [place],
  );
  return { nav, bar, onPick };
}

/**
 * "?j=4" when a journée is picked, "" otherwise: the league pages link to each other with it, so the reader stays at
 * the same point of the season from one page to the next. Another league has other journées: its links drop it.
 */
function useJourneeSearch(): string {
  const [params] = useSearchParams();
  const journee = params.get("j");
  return journee === null ? "" : `?${new URLSearchParams({ j: journee }).toString()}`;
}

/** The same page in the other leagues, in the season shown when they have it (their current one otherwise). */
function LeagueSwitch({ current, season }: { current: League; season: number | undefined }) {
  const leagues = useLeagues();
  const page = usePagePath();
  // in the order of leagues.json (engine/src/basket_engine/league.py)
  return (
    <span className={styles.leagues}>
      {leagues.map((l) =>
        l.key === current.key ? (
          <b key={l.key}>{l.name}</b>
        ) : (
          <NavLink
            key={l.key}
            to={`${seasonPath(l, season !== undefined && l.seasons.includes(season) ? season : currentSeason(l))}/${page}`}
          >
            {l.name}
          </NavLink>
        ),
      )}
    </span>
  );
}

/** The seasons of the league: the same page in another one, when it has it (Projections otherwise). */
function SeasonSwitch({ league, season }: { league: League; season: number }) {
  const navigate = useNavigate();
  const page = usePagePath();
  if (league.seasons.length < 2) return null;
  return (
    <select
      className={styles.seasons}
      aria-label="Saison"
      value={season}
      onChange={(e) => {
        const year = Number(e.target.value);
        const kept = LEAGUE_PAGES.some((p) => p.path === page && !(p.current && year !== currentSeason(league)));
        void navigate(`${seasonPath(league, year)}/${kept ? page : ""}`);
      }}
    >
      {league.seasons.map((year) => (
        <option key={year} value={year}>
          {seasonLong(year)}
        </option>
      ))}
    </select>
  );
}

export function Layout() {
  const league = useMenuLeague();
  const { league: currentKey } = useParams();
  const shown = league?.key === currentKey ? league : undefined;
  const season = useSeason(shown);
  const past = shown !== undefined && season !== undefined && season !== currentSeason(shown);
  const loading = useNavigation().state === "loading";
  const { nav, bar, onPick } = useIndicator();
  const journee = useJourneeSearch();
  const base = league && (shown && season !== undefined ? seasonPath(shown, season) : `/${league.key}`);
  return (
    <main className={styles.main} aria-busy={loading}>
      <nav ref={nav} className={styles.nav} aria-label="Pages">
        {base !== undefined &&
          LEAGUE_PAGES.filter((p) => !(p.current && past)).map(({ path, label }) => (
            <PageLink key={path} to={`${base}/${path}${shown ? journee : ""}`} end onPick={onPick}>
              {label}
            </PageLink>
          ))}
        <PageLink to="/methode" onPick={onPick}>
          Méthode
        </PageLink>
        {shown && (
          <span className={styles.switches}>
            {season !== undefined && <SeasonSwitch league={shown} season={season} />}
            <LeagueSwitch current={shown} season={season} />
          </span>
        )}
        <span ref={bar} className={styles.indicator} aria-hidden="true" />
      </nav>
      {past && (
        <p className={styles.past}>
          {`Saison ${seasonLong(season)} terminée, rejouée après coup : `}
          les effectifs sont reconstitués à partir des feuilles de match (les joueurs qui ont réellement joué) et le
          modèle est réglé sur les autres saisons. <Link to={`/${shown.key}`}>Saison en cours</Link>
        </p>
      )}
      <Outlet />
      {/* a new page opens at its top; back / forward restore the previous position */}
      <ScrollRestoration />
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
