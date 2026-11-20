import type { ReactNode } from "react";
import { ariaSort } from "../lib/sort";
import type { SortState } from "../lib/sort";

interface Props<K extends string> {
  sortKey: K;
  sort: SortState<K>;
  onSort: (key: K) => void;
  numeric?: boolean;
  title?: string;
  children: ReactNode;
}

/** Column header sorted on click (or Enter / Space: the label is a button). */
export function SortHeader<K extends string>({ sortKey, sort, onSort, numeric = false, title, children }: Props<K>) {
  return (
    <th scope="col" className={numeric ? "num" : undefined} aria-sort={ariaSort(sort, sortKey)} title={title}>
      <button
        type="button"
        className="sort"
        onClick={() => {
          onSort(sortKey);
        }}
      >
        {children}
      </button>
    </th>
  );
}
