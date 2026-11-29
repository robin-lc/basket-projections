import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { eloFileSchema, teamsFileSchema } from "../../data/schema";
import { snapshotAt } from "../teams/model";
import { eloTrajectory, forecastsAt, modelElo, rowsAt } from "./model";

const read = (name: string): unknown =>
  JSON.parse(readFileSync(new URL(`../../../public/data/e1/${name}`, import.meta.url), "utf8"));
const file = teamsFileSchema.parse(read("teams.json"));
const elo = eloFileSchema.parse(read("elo.json"));
const last = elo.history.length - 1;

describe("modelElo", () => {
  it("puts the league mean at the Elo mean", () => {
    expect(modelElo(file, elo, 0)).toBe(elo.start);
  });

  it("keeps the model's odds: one scale of gap is odds of 10 to 1", () => {
    const power = Math.LN10 / file.calibration.k;
    expect(modelElo(file, elo, power) - elo.start).toBeCloseTo(elo.scale);
  });
});

describe("rowsAt", () => {
  it("ranks every team by Elo", () => {
    const rows = rowsAt(file, elo, last);
    expect(rows).toHaveLength(file.teams.length);
    expect(rows.map((r) => r.rank)).toEqual(rows.map((_, i) => i + 1));
    expect(rows.map((r) => r.elo)).toEqual([...rows.map((r) => r.elo)].sort((a, b) => b - a));
  });

  it("has no step before the season, and nothing gained yet", () => {
    for (const row of rowsAt(file, elo, 0)) {
      expect(row.step).toBeNull();
      expect(row.rankStep).toBeNull();
      expect(row.season).toBe(0);
    }
  });

  it("moves teams between places without creating any: the rank steps of a journée cancel out", () => {
    const rows = rowsAt(file, elo, last);
    expect(rows.reduce((sum, r) => sum + (r.rankStep ?? 0), 0)).toBe(0);
    const before = new Map(rowsAt(file, elo, last - 1).map((r) => [r.id, r.rank]));
    for (const row of rows) expect(row.rankStep).toBe((before.get(row.id) ?? 0) - row.rank);
  });

  it("moves the ratings without creating points: the steps of a journée cancel out", () => {
    const total = rowsAt(file, elo, last).reduce((sum, r) => sum + (r.step ?? 0), 0);
    expect(Math.abs(total)).toBeLessThan(1);
  });
});

describe("eloTrajectory", () => {
  it("has one point per journée, ending on the current rating", () => {
    const [team] = rowsAt(file, elo, last);
    if (!team) throw new Error("no team");
    const points = eloTrajectory(file, elo, team.id);
    expect(points.map((p) => p.journee)).toEqual(elo.history.map((_, j) => j));
    expect(points.at(-1)?.elo).toBe(team.elo);
  });
});

describe("forecastsAt", () => {
  it("pairs both forecasts of every game of the next journée", () => {
    const games = forecastsAt(file, elo, 0);
    expect(games).toHaveLength(snapshotAt(file, 0).next.length);
    for (const g of games) {
      expect(g.elo).toBeGreaterThan(0);
      expect(g.elo).toBeLessThan(1);
    }
  });
});
