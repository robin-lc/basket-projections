/** French number and date formatting shared by the pages. */

const decimals = (digits: number) =>
  new Intl.NumberFormat("fr-FR", { minimumFractionDigits: digits, maximumFractionDigits: digits });

/** 1234.5 -> "1 234,50" (digits = 2) */
export const num = (x: number, digits = 2) => decimals(digits).format(x);

/** 0.425 -> "43 %" */
export const pct = (x: number, digits = 0) => `${(x * 100).toFixed(digits)} %`;

/** 0.425 -> "42,5 %" (French decimal comma) */
export const pctFr = (x: number, digits = 1) => `${num(x * 100, digits)} %`;

/** one decimal with a comma: 1.25 -> "1,3" */
export const dec1 = (x: number) => x.toFixed(1).replace(".", ",");

/** explicit sign: 1.25 -> "+1,3", -0.5 -> "-0,5" */
export const signed = (x: number, digits = 1) =>
  `${x > 0 ? "+" : ""}${x.toFixed(digits).replace(".", ",")}`;

/** season 2025 -> "25-26" */
export const seasonShort = (year: number) =>
  `${String(year).slice(2)}-${String(year + 1).slice(2)}`;

/** season 2025 -> "2025/26" */
export const seasonLong = (year: number) => `${year}/${String(year + 1).slice(2)}`;

/** "2026-11-20" -> "20/11/2026" */
export const isoToFr = (date: string) => date.split("-").toReversed().join("/");

/** 1st, 2nd... in French: 1 -> "1er", 2 -> "2e" */
export const ordinal = (rank: number) => `${rank}${rank > 1 ? "e" : "er"}`;

/** age in whole years on `today` */
export function age(birthDate: string | null, today: Date): number | null {
  if (!birthDate) return null;
  return Math.floor((today.getTime() - new Date(birthDate).getTime()) / 3.15576e10);
}

/** "2026-11-20T18:00:00Z" -> "ven. 20 nov. 19:00" in France */
export function kickoff(iso: string): string {
  const date = new Date(iso);
  const timeZone = "Europe/Paris";
  const day = date.toLocaleDateString("fr-FR", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone,
  });
  const time = date.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone });
  return `${day} ${time}`;
}
