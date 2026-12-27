import { useCallback } from "react";
import { useSearchParams } from "react-router";

/** The journée of the address (?j=) within [0, last], else the last one, and the function that changes it. */
export function useJournee(last: number): [number, (j: number) => void] {
  const [params, setParams] = useSearchParams();
  const value = params.get("j");
  const n = value === null ? NaN : Number(value);
  const journee = Number.isInteger(n) && n >= 0 && n <= last ? n : last;
  const setJournee = useCallback(
    (j: number) => {
      setParams(
        (p) => {
          const next = new URLSearchParams(p);
          next.set("j", String(j));
          return next;
        },
        { replace: true, preventScrollReset: true },
      );
    },
    [setParams],
  );
  return [journee, setJournee];
}
