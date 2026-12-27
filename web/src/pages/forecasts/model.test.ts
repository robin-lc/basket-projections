import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { eloFileSchema, teamsFileSchema } from "../../data/schema";
import { snapshotAt } from "../teams/model";
import { disagree, forecastsAt, lastForecastJournee, seenBy, split, tally } from "./model";
import type { Forecast } from "./model";

const read = (name: string): unknown =>
  JSON.parse(readFileSync(new URL(`../../../public/data/e1/${name}`, import.meta.url), "utf8"));
const file = teamsFileSchema.parse(read("teams.json"));
const elo = eloFileSchema.parse(read("elo.json"));

describe("forecastsAt", () => {
  it("pairs both forecasts of every game of the next journée", () => {
    const games = forecastsAt(file, elo, 0);
    expect(games).toHaveLength(snapshotAt(file, 0).next.length);
    for (const g of games) {
      expect(g.elo_home).toBeGreaterThan(0);
      expect(g.elo_home).toBeLessThan(1);
    }
  });
});

describe("lastForecastJournee", () => {
  it("skips the last journée of a finished season, which no game follows", () => {
    const finished = teamsFileSchema.parse(read("2025/teams.json"));
    expect(lastForecastJournee(finished)).toBe(finished.history.length - 2);
  });
});

const game = (p_home: number, elo_home: number, home_won: boolean | null): Forecast => ({
  home: 1,
  away: 2,
  time: "2026-12-26T19:00:00.000Z",
  p_home,
  elo_home,
  home_won,
  stakes: {},
});

describe("split", () => {
  it("adds up to 100 where rounding both sides would not", () => {
    expect(split(0.645)).toEqual({ home: 65, away: 35 });
  });
});

describe("seenBy and tally", () => {
  it("credits the forecasts whose favourite won", () => {
    const games = [
      game(0.6, 0.7, true),
      game(0.6, 0.4, true),
      game(0.6, 0.4, false),
      game(0.6, 0.7, false),
      game(0.6, 0.7, null),
    ];
    expect(games.map(seenBy)).toEqual(["both", "model", "elo", "none", null]);
    expect(tally(games)).toEqual({ played: 4, model: 2, elo: 2 });
  });
});

describe("disagree", () => {
  it("needs two different favourites, which an even split is not", () => {
    expect(disagree(game(0.6, 0.4, null))).toBe(true);
    expect(disagree(game(0.6, 0.7, null))).toBe(false);
    expect(disagree(game(0.6, 0.498, null))).toBe(false);
  });
});
