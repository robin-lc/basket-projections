import { useCallback, useLayoutEffect, useRef, useState } from "react";
import type { MouseEvent } from "react";
import {
  Link,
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
import { ThemeToggle } from "../components/ThemeToggle";
import { menuPage, pageUrl, seasonPath } from "./paths";
import { useLeagues } from "./useLeagueData";
import styles from "./Layout.module.css";

/** `current`: the page describes the current season only, a finished one does not have it. */
const LEAGUE_PAGES = [
  { path: "", label: "Projections", current: false },
  { path: "elo", label: "Elo", current: false },
  { path: "pronostics", label: "Pronostics", current: false },
  { path: "notes", label: "Notes", current: false },
  { path: "absences", label: "Absences", current: false },
  { path: "sources", label: "Sources", current: true },
] as const;

/** Menu entry of the current path, without the league and the season: "/e1/2025/notes" -> "notes", "/e1" -> "",
 * "/e1/equipe/le-mans" -> "". */
function usePagePath(): string {
  const { pathname } = useLocation();
  const { season } = useParams();
  return menuPage(
    pathname
      .split("/")
      .slice(season === undefined ? 2 : 3)
      .join("/"),
  );
}

interface MenuContext {
  league: League;
  season: number;
}

/**
 * League and season of the menu: those of the address, or on a shared page (Méthode) the last ones visited, so that
 * the menu stays the same there and its pages lead back to where the reader came from.
 */
function useMenuContext(): MenuContext | undefined {
  const leagues = useLeagues();
  const { league: key, season: year } = useParams();
  const league = leagues.find((l) => l.key === key);
  const season = league && (year === undefined ? currentSeason(league) : Number(year));
  const current =
    league && season !== undefined && league.seasons.includes(season)
      ? { league, season }
      : undefined;
  const first = leagues[0];
  const [last, setLast] = useState(
    () => current ?? (first && { league: first, season: currentSeason(first) }),
  );
  // state derived from the previous renders
  if (current && (current.league !== last?.league || current.season !== last.season))
    setLast(current);
  return current ?? last;
}

/** A menu link. `data-label` lets the CSS reserve the width of its bold (current) version: the menu never shifts. */
function PageLink({
  to,
  active,
  onPick,
  children,
}: {
  to: string;
  active: boolean;
  onPick: (e: MouseEvent<HTMLAnchorElement>) => void;
  children: string;
}) {
  return (
    <Link to={to} aria-current={active ? "page" : undefined} data-label={children} onClick={onPick}>
      {children}
    </Link>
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
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- pathname triggers it, the active link is read from the DOM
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

/** The same page in another league, in the season shown when it has it (its current one otherwise). */
function LeagueSwitch({ current, season }: { current: League; season: number }) {
  const leagues = useLeagues();
  const navigate = useNavigate();
  const page = usePagePath();
  // in the order of leagues.json (engine/src/basket_engine/league.py)
  return (
    <select
      className={`${styles.picker} ${styles.league}`}
      aria-label="Ligue"
      value={current.key}
      onChange={(e) => {
        const l = leagues.find((x) => x.key === e.target.value);
        if (!l) return;
        void navigate(
          pageUrl(seasonPath(l, l.seasons.includes(season) ? season : currentSeason(l)), page),
        );
      }}
    >
      {leagues.map((l) => (
        <option key={l.key} value={l.key}>
          {l.name}
        </option>
      ))}
    </select>
  );
}

/** The seasons of the league: the same page in another one, when it has it (Projections otherwise). */
function SeasonSwitch({ league, season }: { league: League; season: number }) {
  const navigate = useNavigate();
  const page = usePagePath();
  if (league.seasons.length < 2) return null;
  return (
    <select
      className={styles.picker}
      aria-label="Saison"
      value={season}
      onChange={(e) => {
        const year = Number(e.target.value);
        const kept = LEAGUE_PAGES.some(
          (p) => p.path === page && !(p.current && year !== currentSeason(league)),
        );
        void navigate(pageUrl(seasonPath(league, year), kept ? page : ""));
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

/** The GitHub logo (Octicons "mark-github"). */
const GitHubMark = () => (
  <svg viewBox="0 0 16 16" width="18" height="18" aria-hidden="true" fill="currentColor">
    <path d="M8 0c4.42 0 8 3.58 8 8a8.013 8.013 0 0 1-5.45 7.59c-.4.08-.55-.17-.55-.38 0-.27.01-1.13.01-2.2 0-.75-.25-1.23-.54-1.48 1.78-.2 3.65-.88 3.65-3.95 0-.88-.31-1.59-.82-2.15.08-.2.36-1.02-.08-2.12 0 0-.67-.22-2.2.82-.64-.18-1.32-.27-2-.27-.68 0-1.36.09-2 .27-1.53-1.03-2.2-.82-2.2-.82-.44 1.1-.16 1.92-.08 2.12-.51.56-.82 1.28-.82 2.15 0 3.06 1.86 3.75 3.64 3.95-.23.2-.44.55-.51 1.07-.46.21-1.61.55-2.33-.66-.15-.24-.6-.83-1.23-.82-.67.01-.27.38.01.53.34.19.73.9.82 1.13.16.45.68 1.31 2.69.94 0 .67.01 1.3.01 1.49 0 .21-.15.45-.55.38A7.995 7.995 0 0 1 0 8c0-4.42 3.58-8 8-8Z" />
  </svg>
);

export function Layout() {
  const menu = useMenuContext();
  const shared = useParams().league === undefined;
  const past = menu !== undefined && menu.season !== currentSeason(menu.league);
  const loading = useNavigation().state === "loading";
  const { nav, bar, onPick } = useIndicator();
  const journee = useJourneeSearch();
  const base = menu && seasonPath(menu.league, menu.season);
  const page = usePagePath();
  return (
    <main className={styles.main} aria-busy={loading}>
      <nav ref={nav} className={styles.nav} aria-label="Pages">
        {menu && (
          <span className={styles.context}>
            <LeagueSwitch current={menu.league} season={menu.season} />
            <SeasonSwitch league={menu.league} season={menu.season} />
            {past && (
              <Link
                className={styles.past}
                to={`/${menu.league.key}`}
                title="Saison rejouée journée par journée"
              >
                terminée
                <span className={styles.back}>
                  {" · "}
                  <u>{`revenir à ${seasonLong(currentSeason(menu.league))}`}</u>
                </span>
              </Link>
            )}
          </span>
        )}
        <div className={styles.pages}>
          {base !== undefined &&
            LEAGUE_PAGES.filter((p) => !(p.current && past)).map(({ path, label }) => (
              <PageLink
                key={path}
                to={`${pageUrl(base, path)}${shared ? "" : journee}`}
                active={!shared && page === path}
                onPick={onPick}
              >
                {label}
              </PageLink>
            ))}
          <PageLink to="/methode" active={shared} onPick={onPick}>
            Méthode
          </PageLink>
          <span ref={bar} className={styles.indicator} aria-hidden="true" />
        </div>
        <ThemeToggle className={styles.theme} />
        <a
          className={styles.github}
          href="https://github.com/robin-lc/basket-projections"
          target="_blank"
          rel="noreferrer"
          title="Code source sur GitHub"
          aria-label="Code source sur GitHub"
        >
          <GitHubMark />
        </a>
      </nav>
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
