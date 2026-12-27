/** Column sorting of the tables: empty values always last, whatever the direction. */

export type SortValue = number | string | null;
export type Direction = 1 | -1;

export interface SortState<K extends string> {
  key: K;
  dir: Direction;
}

export function compareValues(a: SortValue, b: SortValue, dir: Direction): number {
  if (a === null || b === null) return Number(a === null) - Number(b === null);
  return (a < b ? -1 : a > b ? 1 : 0) * dir;
}

/**
 * Next sort state after a click on column `key`: the same column flips, a new one starts with
 * the highest values first for numbers and alphabetical order for text.
 */
export function nextSort<K extends string>(
  current: SortState<K>,
  key: K,
  numeric: boolean,
): SortState<K> {
  if (current.key === key) return { key, dir: current.dir === 1 ? -1 : 1 };
  return { key, dir: numeric ? -1 : 1 };
}

export function ariaSort<K extends string>(
  state: SortState<K>,
  key: K,
): "ascending" | "descending" | "none" {
  if (state.key !== key) return "none";
  return state.dir === 1 ? "ascending" : "descending";
}

/** Median of the non-null values (the league median of a team stat). */
export function median(values: readonly (number | null)[]): number | null {
  const v = values.filter((x): x is number => x !== null).toSorted((a, b) => a - b);
  const n = v.length;
  const lo = v[(n - 1) >> 1];
  const hi = v[n >> 1];
  return lo === undefined || hi === undefined ? null : (lo + hi) / 2;
}
