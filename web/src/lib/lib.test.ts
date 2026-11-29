import { describe, expect, it } from "vitest";
import { age, isoToFr, num, ordinal, pct, pctFr, seasonLong, seasonShort, signed } from "./format";
import { compareValues, median, nextSort } from "./sort";
import { slug, teamFromParam } from "./text";

describe("format", () => {
  it("formats French numbers", () => {
    expect(num(1234.5)).toBe("1\u202f234,50"); // narrow no-break space, French grouping
    expect(pct(0.425)).toBe("43 %");
    expect(pctFr(0.425)).toBe("42,5 %");
    expect(signed(1.25)).toBe("+1,3");
    expect(signed(-0.5)).toBe("-0,5");
    expect(signed(0)).toBe("0,0");
  });

  it("formats seasons, dates and ranks", () => {
    expect(seasonShort(2025)).toBe("25-26");
    expect(seasonLong(2025)).toBe("2025/26");
    expect(isoToFr("2026-11-20")).toBe("20/11/2026");
    expect(ordinal(1)).toBe("1er");
    expect(ordinal(3)).toBe("3e");
  });

  it("computes ages", () => {
    expect(age("2000-06-01", new Date("2026-11-20"))).toBe(26);
    expect(age(null, new Date())).toBeNull();
  });
});

describe("sort", () => {
  it("keeps empty values last in both directions", () => {
    const values = [2, null, 1, 3];
    expect([...values].sort((a, b) => compareValues(a, b, 1))).toEqual([1, 2, 3, null]);
    expect([...values].sort((a, b) => compareValues(a, b, -1))).toEqual([3, 2, 1, null]);
  });

  it("flips the same column, starts a new one highest first for numbers", () => {
    expect(nextSort({ key: "a", dir: -1 }, "a", true)).toEqual({ key: "a", dir: 1 });
    expect(nextSort({ key: "a", dir: 1 }, "b", true)).toEqual({ key: "b", dir: -1 });
    expect(nextSort({ key: "a", dir: 1 }, "b", false)).toEqual({ key: "b", dir: 1 });
  });

  it("computes medians of the non-null values", () => {
    expect(median([3, null, 1, 2])).toBe(2);
    expect(median([4, 1, 2, 3])).toBe(2.5);
    expect(median([null])).toBeNull();
  });
});

describe("team addresses", () => {
  const teams = [
    { id: 7, name: "Chalon/Saône" },
    { id: 9, name: "SCABB Saint-Étienne-Métropole" },
  ];

  it("names a team in an address", () => {
    expect(slug("Chalon/Saône")).toBe("chalon-saone");
    expect(slug("SCABB Saint-Étienne-Métropole")).toBe("scabb-saint-etienne-metropole");
  });

  it("finds a team by its name", () => {
    expect(teamFromParam(teams, "chalon-saone")?.id).toBe(7);
    expect(teamFromParam(teams, "scabb-saint-etienne-metropole")?.id).toBe(9);
    expect(teamFromParam(teams, "9")).toBeUndefined();
    expect(teamFromParam(teams, "monaco")).toBeUndefined();
    expect(teamFromParam(teams, null)).toBeUndefined();
  });
});
