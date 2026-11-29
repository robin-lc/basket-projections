import { useCallback, useLayoutEffect, useRef, useState } from "react";
import type { MouseEvent } from "react";
import {
  NavLink,
  Outlet,
  ScrollRestoration,
  useLocation,
  useNavigation,
  useParams,
  useSearchParams,
} from "react-router";
import { useLeagues } from "./useLeagueData";
import styles from "./Layout.module.css";

const LEAGUE_PAGES = [
  { path: "", label: "Projections" },
  { path: "elo", label: "Elo" },
  { path: "notes", label: "Notes" },
  { path: "absences", label: "Absences" },
  { path: "sources", label: "Sources" },
] as const;

/** Page part of the current path: "/e1/notes" -> "notes", "/e1" -> "". */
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
  const { nav, bar, onPick } = useIndicator();
  const journee = useJourneeSearch();
  return (
    <main className={styles.main} aria-busy={loading}>
      <nav ref={nav} className={styles.nav} aria-label="Pages">
        {league !== undefined &&
          LEAGUE_PAGES.map(({ path, label }) => (
            <PageLink key={path} to={`/${league}/${path}${league === current ? journee : ""}`} end onPick={onPick}>
              {label}
            </PageLink>
          ))}
        <PageLink to="/methode" onPick={onPick}>
          Méthode
        </PageLink>
        {current !== undefined && <LeagueSwitch current={current} />}
        <span ref={bar} className={styles.indicator} aria-hidden="true" />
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
