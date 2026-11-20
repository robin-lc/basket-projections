// Contract check: the files published by the engine (public/data/) parse against the front's schemas.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { leaguesSchema, rosterSchema, teamsFileSchema } from "./schema";

const read = (path: string): unknown =>
  JSON.parse(readFileSync(new URL(`../../public/data/${path}`, import.meta.url), "utf8"));

const leagues = leaguesSchema.parse(read("leagues.json"));

describe("published data", () => {
  it("lists both leagues", () => {
    expect(leagues.map((l) => l.key).sort()).toEqual(["e1", "e2"]);
  });

  describe.each(leagues.map((l) => l.key))("league %s", (key) => {
    it("roster.json matches the schema", () => {
      const result = rosterSchema.safeParse(read(`${key}/roster.json`));
      expect(result.error).toBeUndefined();
    });

    it("teams.json matches the schema, with a snapshot of every team at every journée", () => {
      const result = teamsFileSchema.safeParse(read(`${key}/teams.json`));
      expect(result.error).toBeUndefined();
      const file = result.data;
      if (!file) return;
      for (const [j, snap] of file.history.entries()) {
        expect(snap.journee).toBe(j);
        expect(Object.keys(snap.teams).sort()).toEqual(file.teams.map((t) => String(t.id)).sort());
      }
    });
  });
});

describe("engine constants", () => {
  it("are the same in every league (the Méthode page states them once)", () => {
    const shared = leagues.map((l) => {
      const file = teamsFileSchema.parse(read(`${l.key}/teams.json`));
      const { K, rated_min, weights, season, age, calib, rotation, decisive } = file.method;
      return { K, rated_min, weights, season, age, calib, rotation, decisive, sims: file.sims };
    });
    for (const s of shared) expect(s).toEqual(shared[0]);
  });
});
