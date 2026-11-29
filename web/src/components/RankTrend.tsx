/** Places gained (▲) or lost (▼) since the journée before, as a table cell; empty when the rank did not change. */
export function RankTrend({ delta, className = "" }: { delta: number; className?: string }) {
  return (
    <td className={`num ${delta > 0 ? "up" : "down"} ${className}`}>
      {delta ? `${delta > 0 ? "▲" : "▼"} ${Math.abs(delta)}` : ""}
    </td>
  );
}
