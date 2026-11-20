import { useEffect, useRef } from "react";
import type { TeamsFile } from "../../data/schema";
import { isPartial, journeeLabel } from "./model";
import styles from "./TeamsPage.module.css";

interface Props {
  file: TeamsFile;
  journee: number;
  onChange: (j: number) => void;
}

/** Sticky journée picker; the arrow keys move between journées too. */
export function JourneeBar({ file, journee, onChange }: Props) {
  const last = file.history.length - 1;
  const current = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    current.current?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [journee]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.target instanceof Element && e.target.closest("input, select, textarea")) return;
      if (e.key === "ArrowLeft") onChange(Math.max(0, journee - 1));
      else if (e.key === "ArrowRight") onChange(Math.min(last, journee + 1));
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
    };
  }, [journee, last, onChange]);

  return (
    <div className={styles.journees}>
      <button
        type="button"
        aria-label="Journée précédente"
        disabled={journee === 0}
        onClick={() => {
          onChange(journee - 1);
        }}
      >
        ◀
      </button>
      <div className={styles.days} role="group" aria-label="Journée de championnat">
        {file.history.map((snap, j) => {
          const partial = isPartial(file, j);
          return (
            <button
              key={snap.journee}
              type="button"
              ref={j === journee ? current : undefined}
              className={partial ? styles.partial : undefined}
              title={partial ? "Journée en cours" : undefined}
              aria-current={j === journee ? "true" : undefined}
              onClick={() => {
                onChange(j);
              }}
            >
              {j ? `J${j}` : "Avant"}
            </button>
          );
        })}
      </div>
      <button
        type="button"
        aria-label="Journée suivante"
        disabled={journee === last}
        onClick={() => {
          onChange(journee + 1);
        }}
      >
        ▶
      </button>
      <b className={styles.journeeLabel}>{journeeLabel(file, journee)}</b>
    </div>
  );
}
