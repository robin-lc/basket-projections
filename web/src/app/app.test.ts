import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { leaguesSchema } from "../data/schema";
import { canonicalPath } from "./canonicalPath";
import { leaguePageMeta, sitePages } from "./seo";

const leagues = leaguesSchema.parse(
  JSON.parse(readFileSync(new URL("../../public/data/leagues.json", import.meta.url), "utf8")),
);

const e1 = leagues.find((l) => l.key === "e1");
if (!e1) throw new Error("leagues.json sans e1");

const clubs = (league: { key: string }, season: number) =>
  league.key === "e1" && season === e1.seasons[0] ? ["Le Mans", "Chalon/Saône"] : [];

describe("sitePages", () => {
  const pages = sitePages(leagues, clubs);
  const paths = pages.map((p) => p.path);

  it("lists the addresses of router.tsx", () => {
    expect(paths).toContain("e1");
    expect(paths).toContain("e1/notes");
    expect(paths).toContain("e1/pronostics");
    expect(paths).toContain("e1/2025/pronostics");
    expect(paths).toContain("e1/sources");
    expect(paths).toContain("e1/2025/elo");
    expect(paths).toContain("methode");
    expect(paths).toContain("e1/equipe/le-mans");
    expect(paths).toContain("e1/equipe/chalon-saone");
    expect(paths).not.toContain("e1/2025/sources");
    expect(paths).not.toContain(`e1/${String(e1.seasons[0])}`);
  });

  it("gives every page its own title and description", () => {
    expect(new Set(pages.map((p) => p.meta.title)).size).toBe(pages.length);
    expect(new Set(pages.map((p) => p.meta.description)).size).toBe(pages.length);
  });

  it("names the league and the season", () => {
    expect(leaguePageMeta(e1, 2025, "notes").title).toMatch(
      /^Notes des joueurs Betclic Élite 2025\/26 · /,
    );
  });
});

describe("canonicalPath", () => {
  const base = "/basket-projections/";
  const at = (pathname: string, search = "", hash = "") =>
    canonicalPath({ pathname, search, hash }, base);

  it("drops a trailing slash, except at the root", () => {
    expect(at("/basket-projections/e1/", "?j=4")).toBe("/basket-projections/e1?j=4");
    expect(at(base)).toBeUndefined();
    expect(at("/basket-projections/e1/notes")).toBeUndefined();
  });
});
