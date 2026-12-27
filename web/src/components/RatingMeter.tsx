import styles from "./RatingMeter.module.css";

interface Props {
  value: number;
  /** the headline rating: bold, thicker bar */
  strong?: boolean;
  /** provisional rating: greyed */
  provisional?: boolean;
}

/** A 0-100 rating with its bar. */
export function RatingMeter({ value, strong = false, provisional = false }: Props) {
  const classes = ["meter", strong && styles.strong, provisional && styles.provisional]
    .filter(Boolean)
    .join(" ");
  return (
    <div className={classes} title={provisional ? "Note provisoire" : undefined}>
      {strong ? <b>{value}</b> : <span>{value}</span>}
      <div className="track" aria-hidden="true">
        <i style={{ width: `${value}%` }} />
      </div>
    </div>
  );
}
