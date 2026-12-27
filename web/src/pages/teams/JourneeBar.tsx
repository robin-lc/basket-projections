import { useEffect } from "react";
import type { TeamsFile } from "../../data/schema";
import { journeeLabel } from "./model";
import styles from "./TeamsPage.module.css";

/** px: diameter of the slider's thumb, as in TeamsPage.module.css */
const THUMB = 16;

interface Props {
  file: TeamsFile;
  journee: number;
  /** the last journée offered, by default the last one played */
  last?: number;
  label?: string;
  onChange: (j: number) => void;
}

/**
 * Sticky journée picker: a slider from before the season to the last journée played, whatever their number (a
 * finished season has 30 to 38). The arrow keys move between journées too, wherever the focus is.
 */
export function JourneeBar({
  file,
  journee,
  last = file.history.length - 1,
  label = journeeLabel(file, journee),
  onChange,
}: Props) {
  // left edge of the thumb, which travels the width of the slider less its own
  const offset = `(100% - ${THUMB}px) * ${last ? journee / last : 0}`;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      // the slider handles its own arrow keys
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
      <span className={styles.scale}>
        <span className={styles.slider}>
          {/* drawn here, the native thumb is invisible: the part already played, then the thumb at its end */}
          <span
            className={styles.fill}
            style={{ width: `calc(${offset} + ${THUMB / 2}px)` }}
            aria-hidden="true"
          />
          <span className={styles.thumb} style={{ left: `calc(${offset})` }} aria-hidden="true" />
          <input
            type="range"
            min={0}
            max={last}
            step={1}
            value={journee}
            aria-label="Journée de championnat"
            aria-valuetext={label}
            onChange={(e) => {
              onChange(Number(e.target.value));
            }}
          />
        </span>
      </span>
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
      <b className={styles.journeeLabel}>{label}</b>
    </div>
  );
}
