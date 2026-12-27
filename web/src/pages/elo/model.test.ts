import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { eloFileSchema, teamsFileSchema } from "../../data/schema";
import { modelElo, ratingRange, rowsAt, seasonOf } from "./model";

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
    expect(rows.map((r) => r.elo)).toEqual(rows.map((r) => r.elo).toSorted((a, b) => b - a));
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

describe("ratingRange", () => {
  it("holds the first and latest ratings of every team, at any journée", () => {
    const { low, high } = ratingRange(elo);
    for (const j of [0, last])
      for (const row of rowsAt(file, elo, j))
        for (const rating of [row.elo, row.elo - row.season]) {
          expect(rating).toBeGreaterThanOrEqual(low - 0.01);
          expect(rating).toBeLessThanOrEqual(high + 0.01);
        }
  });
});

const counted = (id: number, j: number) => seasonOf(file, elo, id, j).filter((g) => g.counted);

describe("seasonOf", () => {
  it("leads from the first rating to the one of any journée", () => {
    for (const j of [0, 5, last])
      for (const row of rowsAt(file, elo, j)) {
        const total = counted(row.id, j).reduce((sum, g) => sum + g.change, 0);
        expect(Math.abs(total - row.season)).toBeLessThan(1.5);
        expect(counted(row.id, j)).toHaveLength(row.wins + row.losses);
      }
  });

  it("gains points in a win and loses some in a defeat, whoever plays at home", () => {
    for (const { id } of file.teams)
      for (const g of seasonOf(file, elo, id, last)) expect(g.change > 0).toBe(g.margin > 0);
  });
});
