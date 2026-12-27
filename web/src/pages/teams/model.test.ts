import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { teamsFileSchema } from "../../data/schema";
import {
  OUTCOMES,
  journeeLabel,
  outcomeProbabilities,
  outcomeRanks,
  ranksAt,
  teamsAt,
  placesOverPayroll,
  trajectory,
} from "./model";

const file = teamsFileSchema.parse(
  JSON.parse(readFileSync(new URL("../../../public/data/e1/teams.json", import.meta.url), "utf8")),
);
const last = file.history.length - 1;

describe("teams model", () => {
  it("ranks the teams by expected wins", () => {
    const teams = teamsAt(file, last);
    expect(teams).toHaveLength(file.teams.length);
    for (let i = 1; i < teams.length; i++)
      expect(teams[i - 1]?.wins).toBeGreaterThanOrEqual(teams[i]?.wins ?? 0);
    expect(ranksAt(file, last).get(teams[0]?.id ?? -1)).toBe(1);
  });

  it("follows a team through the journées", () => {
    const id = file.teams[0]?.id ?? -1;
    const points = trajectory(file, id);
    expect(points.map((p) => p.journee)).toEqual(file.history.map((_, j) => j));
    expect(points.at(-1)?.rank).toBe(ranksAt(file, last).get(id));
  });

  it("splits the zone probabilities into outcomes covering every rank", () => {
    for (const t of teamsAt(file, last)) {
      const p = outcomeProbabilities(t);
      expect(OUTCOMES.reduce((sum, o) => sum + p[o], 0)).toBeCloseTo(1, 6);
    }
    const ranks = outcomeRanks(file.zones, file.teams.length);
    expect(ranks.promotion[0]).toBe(1);
    expect(ranks.relegation[1]).toBe(file.teams.length);
    for (let i = 1; i < OUTCOMES.length; i++) {
      const prev = OUTCOMES[i - 1];
      const cur = OUTCOMES[i];
      if (prev && cur) expect(ranks[cur][0]).toBe(ranks[prev][1] + 1);
    }
  });

  it("labels the journées", () => {
    expect(journeeLabel(file, 0)).toBe("J0 · avant la saison");
    expect(journeeLabel(file, 1)).toMatch(/^J1 · /);
  });
});

const club = (id: number) => ({ id, name: `club ${id}` });

describe("placesOverPayroll", () => {
  const payrolls = { "club 1": 3_000_000, "club 2": 1_000_000, "club 3": 2_000_000 };

  it("counts the places between the projected and the payroll ranks", () => {
    const gaps = placesOverPayroll([club(2), club(1), club(3)], payrolls);
    expect([gaps.get(1), gaps.get(2), gaps.get(3)]).toEqual([-1, 2, -1]);
  });

  it("gives equal payrolls the same rank", () => {
    const gaps = placesOverPayroll([club(1), club(2), club(3)], {
      ...payrolls,
      "club 2": 2_000_000,
    });
    expect([gaps.get(2), gaps.get(3)]).toEqual([0, -1]);
  });

  it("leaves out a team without a payroll", () => {
    expect(placesOverPayroll([club(4), club(1)], payrolls).has(4)).toBe(false);
  });
});
