import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { teamsFileSchema } from "../../data/schema";
import { journeeLabel, ranksAt, scheduleRank, stakesOf, teamsAt } from "./model";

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

  it("labels the journées", () => {
    expect(journeeLabel(file, 0)).toBe("J0 · avant le début de la saison");
    expect(journeeLabel(file, 1)).toMatch(/^J1 · /);
  });

  it("orders the stakes of a game by impact and ranks schedules", () => {
    const fixture = file.history[0]?.next[0];
    if (!fixture) return;
    const impacts = stakesOf(fixture).map(([, s]) => Math.abs(s.win - s.loss));
    expect(impacts).toEqual([...impacts].sort((a, b) => b - a));
    const teams = teamsAt(file, last);
    const hardest = [...teams].sort((a, b) => (b.sos ?? 0) - (a.sos ?? 0))[0];
    if (hardest && hardest.sos !== null) expect(scheduleRank(teams, hardest.id)).toBe(1);
  });
});
