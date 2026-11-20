import { useEffect, useRef, useState } from "react";
import type { RefObject } from "react";
import { useLoaderData } from "react-router";
import type { LeagueTeams } from "../../data/api";
import { SECTIONS } from "./sections";
import type { Ctx } from "./sections";
import styles from "./MethodPage.module.css";

/** Index of the section being read: the last one whose top passed 30 % of the viewport (the last one at the bottom). */
function useCurrentSection(refs: RefObject<(HTMLElement | null)[]>): number {
  const [current, setCurrent] = useState(0);
  useEffect(() => {
    const spy = () => {
      const sections = refs.current;
      const end = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;
      const passed = sections.findLastIndex(
        (s) => s !== null && s.getBoundingClientRect().top <= window.innerHeight * 0.3,
      );
      setCurrent(end ? sections.length - 1 : Math.max(0, passed));
    };
    spy();
    window.addEventListener("scroll", spy, { passive: true });
    window.addEventListener("resize", spy);
    return () => {
      window.removeEventListener("scroll", spy);
      window.removeEventListener("resize", spy);
    };
  }, [refs]);
  return current;
}

/** Méthode: how the ratings and projections are computed, the same for every league, with their own parameters. */
export function MethodPage() {
  const leagues = useLoaderData<LeagueTeams[]>();
  const [first] = leagues;
  const refs = useRef<(HTMLElement | null)[]>([]);
  const current = useCurrentSection(refs);
  if (!first) return <p className="empty">Aucune ligue.</p>;
  const years = Object.keys(first.teams.method.weights)
    .map(Number)
    .sort((a, b) => b - a); // N-1, N-2, N-3
  const ctx: Ctx = { leagues, shared: first.teams.method, sims: first.teams.sims, years };

  return (
    <div className={styles.page}>
      <title>Méthode</title>
      <h1>Méthode de calcul</h1>
      <p className="sub">{`Comment sont calculées les notes des joueurs et les projections des équipes, en ${leagues.map((l) => l.league.name).join(" et ")}`}</p>
      <div className={styles.layout}>
        <nav className={styles.toc} aria-label="Sommaire">
          <ol>
            {SECTIONS.map((s, i) => (
              <li key={s.id}>
                {/* buttons, not #anchors: with hash routing the URL hash is the route */}
                <button
                  type="button"
                  aria-current={i === current ? "location" : undefined}
                  onClick={() => {
                    refs.current[i]?.scrollIntoView();
                  }}
                >
                  {s.title}
                </button>
              </li>
            ))}
          </ol>
        </nav>
        <article className={styles.doc}>
          {SECTIONS.map(({ id, title, body: Body }, i) => (
            <section
              key={id}
              id={id}
              ref={(el) => {
                refs.current[i] = el;
              }}
            >
              <h2>{`${i + 1}. ${title}`}</h2>
              <Body {...ctx} />
            </section>
          ))}
        </article>
      </div>
    </div>
  );
}
