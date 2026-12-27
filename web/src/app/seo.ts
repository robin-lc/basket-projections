import type { League } from "../data/schema";
import { seasonLong } from "../lib/format.ts";
import { clubPage, pageUrl, seasonPath } from "./paths.ts";

/** What the build (vite.config.ts) and the pages need of a league to name its pages. */
type LeagueNames = Pick<League, "key" | "name" | "de" | "seasons">;

export type LeaguePage = "" | "elo" | "pronostics" | "notes" | "absences" | "sources";

export interface PageMeta {
  title: string;
  description: string;
}

export const SITE_NAME = "Basket LNB : notes et projections";

export function leaguePageMeta(league: LeagueNames, season: number, page: LeaguePage): PageMeta {
  const past = season !== league.seasons[0];
  const s = seasonLong(season);
  const name = `${league.name} ${s}`;
  const pages: Record<LeaguePage, PageMeta> = {
    "": {
      title: `Classement projeté ${name}`,
      description: past
        ? `Saison ${s} ${league.de} rejouée journée par journée : le classement final projeté, et les chances de titre, de play-offs et de relégation de chaque équipe.`
        : `Classement projeté en fin de saison ${league.de} ${s} : chances de titre, de play-offs et de relégation de chaque équipe, simulées à partir des notes des joueurs et du calendrier.`,
    },
    pronostics: {
      title: `Pronostics ${name}`,
      description: past
        ? `Pronostics des matchs ${league.de} ${s}, rejoués journée par journée et comparés aux résultats : chances de victoire selon le modèle Scout, qui note les joueurs, et selon l'Elo.`
        : `Pronostics de la prochaine journée ${league.de} ${s} : chances de victoire de chaque équipe selon le modèle Scout, qui note les joueurs, et selon l'Elo.`,
    },
    elo: {
      title: `Classement Elo ${name}`,
      description: `Classement Elo des équipes ${league.de} ${s}, mis à jour après chaque match, et la saison de chaque équipe match par match.`,
    },
    notes: {
      title: `Notes des joueurs ${name}`,
      description: `Notes de tous les joueurs ${league.de} ${s}, calculées à partir de leurs statistiques (Game Score) : qui pèse le plus dans la force de son équipe.`,
    },
    absences: {
      title: `Absences ${name}`,
      description: `Joueurs absents ${league.de} ${s} (blessures, mises à l'écart), détectés sur les feuilles de match, et leur effet sur la force de leur équipe.`,
    },
    sources: {
      title: `Sources des notes ${name}`,
      description: `Les données LNB derrière les notes des joueurs ${league.de} ${s} : matchs, minutes et statistiques retenus pour chacun.`,
    },
  };
  const meta = pages[page];
  return { title: `${meta.title} · ${SITE_NAME}`, description: meta.description };
}

export const METHOD_META: PageMeta = {
  title: `Méthode · ${SITE_NAME}`,
  description:
    "Comment sont calculées les notes des joueurs, la force des équipes, le classement Elo et les projections de fin de saison de Betclic Élite et d'Élite 2.",
};

export function clubPageMeta(league: LeagueNames, season: number, team: string): PageMeta {
  const past = season !== league.seasons[0];
  const name = `${league.name} ${seasonLong(season)}`;
  return {
    title: `${team} : projection ${name} · ${SITE_NAME}`,
    description: past
      ? `${team} en ${name}, saison rejouée journée par journée : classement projeté, chances de titre, de play-offs et de relégation, effectif et notes des joueurs, matchs.`
      : `${team} en ${name} : classement projeté en fin de saison, chances de titre, de play-offs et de relégation, effectif et notes des joueurs, prochains matchs.`,
  };
}

export interface SitePage {
  /** Relative to the site root, without a leading slash: "" (home), "e1", "e1/notes", "e1/2025/elo",
   * "e1/equipe/le-mans", "methode". */
  path: string;
  meta: PageMeta;
}

const SEASON_PAGES = [
  "",
  "elo",
  "pronostics",
  "notes",
  "absences",
] as const satisfies readonly LeaguePage[];

/** Every indexable page, as router.tsx serves them: the current season has no year in its address, and only it has
 * Sources. `clubs`: the names of the teams of a season. */
export function sitePages<L extends LeagueNames>(
  leagues: readonly L[],
  clubs: (league: L, season: number) => readonly string[],
): SitePage[] {
  const pages = leagues.flatMap((league) =>
    league.seasons.flatMap((season) => {
      const base = seasonPath(league, season).slice(1);
      const list: readonly LeaguePage[] =
        season === league.seasons[0] ? [...SEASON_PAGES, "sources"] : SEASON_PAGES;
      return [
        ...list.map((page) => ({
          path: pageUrl(base, page),
          meta: leaguePageMeta(league, season, page),
        })),
        ...clubs(league, season).map((team) => ({
          path: pageUrl(base, clubPage(team)),
          meta: clubPageMeta(league, season, team),
        })),
      ];
    }),
  );
  return [...pages, { path: "methode", meta: METHOD_META }];
}
