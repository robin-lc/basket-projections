import type { SortState } from "../lib/sort";

interface SortOption<K extends string> {
  key: K;
  label: string;
  numeric: boolean;
}

interface Props<K extends string> {
  options: readonly SortOption<K>[];
  sort: SortState<K>;
  onSort: (sort: SortState<K>) => void;
}

/** The sorting of a table shown as cards (phones), where there are no column headers to click. */
export function SortSelect<K extends string>({ options, sort, onSort }: Props<K>) {
  return (
    <span className="phone-only sort-select">
      <select
        aria-label="Trier par"
        value={sort.key}
        onChange={(e) => {
          const option = options.find((o) => o.key === e.target.value);
          if (option) onSort({ key: option.key, dir: option.numeric ? -1 : 1 });
        }}
      >
        {options.map((o) => (
          <option key={o.key} value={o.key}>
            {`Trier par : ${o.label}`}
          </option>
        ))}
      </select>
      <button
        type="button"
        aria-label={sort.dir === 1 ? "Ordre croissant, inverser" : "Ordre décroissant, inverser"}
        onClick={() => {
          onSort({ key: sort.key, dir: sort.dir === 1 ? -1 : 1 });
        }}
      >
        {sort.dir === 1 ? "↑" : "↓"}
      </button>
    </span>
  );
}
