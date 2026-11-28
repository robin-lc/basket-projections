import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { teamsFileSchema } from "../../data/schema";
import { journeeLabel, ranksAt, stakesOf, teamsAt, trajectory } from "./model";

const file = teamsFileSchema.parse(
  JSON.parse(readFileSync(new URL("../../../public/data/e1/teams.json", import.meta.url), "utf8")),
);
const last = file.history.length - 1;

describe("teams model", () => {
  it("ranks the teams by expected wins", () => {
    const teams = teamsAt(file, last);
    expect(teams).toHaveLength(file.teams.length);
    for (let i = 1; i < teams.length; i++) expect(teams[i - 1]?.wins).toBeGreaterThanOrEqual(teams[i]?.wins ?? 0);
    expect(ranksAt(file, last).get(teams[0]?.id ?? -1)).toBe(1);
  });

  it("follows a team through the journées", () => {
    const id = file.teams[0]?.id ?? -1;
    const points = trajectory(file, id);
    expect(points.map((p) => p.journee)).toEqual(file.history.map((_, j) => j));
    expect(points.at(-1)?.rank).toBe(ranksAt(file, last).get(id));
  });

  it("labels the journées", () => {
    expect(journeeLabel(file, 0)).toBe("J0 · avant le début de la saison");
    expect(journeeLabel(file, 1)).toMatch(/^J1 · /);
  });

  it("orders the stakes of a game by impact", () => {
    const fixture = file.history[0]?.next[0];
    if (!fixture) return;
    const impacts = stakesOf(fixture).map(([, s]) => Math.abs(s.win - s.loss));
    expect(impacts).toEqual([...impacts].sort((a, b) => b - a));
  });
});
