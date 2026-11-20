import type { ReactNode } from "react";

interface Props {
  label: string;
  value: ReactNode;
  detail?: string;
}

export function Tile({ label, value, detail }: Props) {
  return (
    <div className="tile">
      <div className="k">{label}</div>
      <div className="v">{value}</div>
      {detail !== undefined && <div className="d">{detail}</div>}
    </div>
  );
}
