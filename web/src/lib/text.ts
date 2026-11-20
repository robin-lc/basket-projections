/** Distinct non-empty values, in alphabetical order (filter options). */
export const uniqueSorted = (values: readonly string[]) => [...new Set(values.filter(Boolean))].sort();
