/** Distinct non-empty values, in alphabetical order (filter options). */
export const uniqueSorted = (values: readonly string[]) =>
  [...new Set(values.filter(Boolean))].toSorted();

/** A name as an address part: "Chalon/Saône" -> "chalon-saone". */
export const slug = (name: string) =>
  name
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

interface NamedTeam {
  id: number;
  name: string;
}

/** The team of ?equipe=, by its name in the address ("le-mans"). */
export const teamFromParam = <T extends NamedTeam>(
  teams: readonly T[],
  value: string | null,
): T | undefined => (value === null ? undefined : teams.find((t) => slug(t.name) === value));
