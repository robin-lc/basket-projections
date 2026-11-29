import type { League } from "../data/schema";
import { slug } from "../lib/text.ts";

type LeagueSeasons = Pick<League, "key" | "seasons">;

/** "/e1" for the current season of a league, "/e1/2025" for a finished one. */
export const seasonPath = (league: LeagueSeasons, season: number) =>
  season === league.seasons[0] ? `/${league.key}` : `/${league.key}/${season}`;

/** A page of a season: "/e1/2025" + "notes" -> "/e1/2025/notes", "/e1/2025" + "" -> "/e1/2025" (no trailing slash, which
 * the menu links would not match). */
export const pageUrl = (season: string, page: string) => (page ? `${season}/${page}` : season);

/** The Projections page with a club's sheet: "equipe/le-mans". */
export const clubPage = (teamName: string) => `equipe/${slug(teamName)}`;

/** The menu entry of a page: a club's sheet is part of Projections. */
export const menuPage = (page: string) => (page.startsWith("equipe/") ? "" : page);
