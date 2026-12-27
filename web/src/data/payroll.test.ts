import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { payrollsOf } from "./payroll";
import { leaguesSchema, teamsFileSchema } from "./schema";

const read = (path: string): unknown =>
  JSON.parse(readFileSync(new URL(`../../public/data/${path}`, import.meta.url), "utf8"));

const published = leaguesSchema.parse(read("leagues.json")).flatMap(({ key, seasons }) =>
  seasons.flatMap((season, i) => {
    const payrolls = payrollsOf(key, season);
    const path = `${key}/${i === 0 ? "" : `${season}/`}teams.json`;
    return payrolls ? [{ path, payrolls }] : [];
  }),
);

describe("payrolls", () => {
  it.each(published)("name the clubs as $path does", ({ path, payrolls }) => {
    const clubs = teamsFileSchema.parse(read(path)).teams.map((t) => t.name);
    expect(Object.keys(payrolls).toSorted()).toEqual(clubs.toSorted());
  });

  it("are missing for a season the LNB has not published", () => {
    expect(payrollsOf("e1", 2100)).toBeNull();
  });
});
