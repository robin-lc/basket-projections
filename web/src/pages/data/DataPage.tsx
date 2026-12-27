import { Fragment, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { leaguePageMeta } from "../../app/seo";
import { useLeagueData } from "../../app/useLeagueData";
import { DocumentHead } from "../../components/DocumentHead";
import { PageHead } from "../../components/PageHead";
import { SortHeader } from "../../components/SortHeader";
import { SortSelect } from "../../components/SortSelect";
import type { RosterPlayer } from "../../data/schema";
import { seasonShort } from "../../lib/format";
import { compareValues, nextSort } from "../../lib/sort";
import type { SortState, SortValue } from "../../lib/sort";
import { uniqueSorted } from "../../lib/text";
import styles from "./DataPage.module.css";

const ROTATION = 10; // same as rotation.py: 10 players share the minutes
const YEARS = [2026, 2025, 2024, 2023] as const;
const STATUSES = ["Noté", "Pas assez de minutes", "Aucune donnée"] as const;
type Status = (typeof STATUSES)[number];

interface Player extends RosterPlayer {
  team: string;
  /** rank in the team's rotation (~ rotation.py), null outside of it */
  rot: number | null;
  status: Status;
}

const total = (byYear: Record<string, number>) => Object.values(byYear).reduce((a, b) => a + b, 0);
const kept = (p: RosterPlayer) => p.data.eff + p.data.cur;
const minutesOf = (byYear: Record<string, number>, year: number) => byYear[String(year)] ?? 0;

interface Column {
  key: string;
  label: string;
  numeric: boolean;
  get: (p: Player) => SortValue;
  render?: (p: Player, place: Place) => ReactNode;
  /** place in the player's card (phones, DataPage.module.css); left out of it when undefined */
  card?: { area: string; labelled: boolean };
}

/** Props that place a cell in the player's card; `className` to be added to the cell's own. */
interface Place {
  className: string;
  style: { gridArea: string } | undefined;
  "data-label": string | undefined;
}

function placeOf(column: Column): Place {
  const { card } = column;
  return {
    className: card ? (styles[card.area] ?? "") : "drop",
    style: card && { gridArea: card.area },
    "data-label": card?.labelled ? column.label : undefined,
  };
}

function statusOf(p: RosterPlayer): Status {
  if (p.rating) return "Noté";
  return total(p.data.lnb) + total(p.data.esp) ? "Pas assez de minutes" : "Aucune donnée";
}

function columns(threshold: number): Column[] {
  return [
    {
      key: "name",
      label: "Joueur",
      numeric: false,
      get: (p) => `${p.last_name} ${p.first_name}${p.off_roster ? " *" : ""}`,
      card: { area: "name", labelled: false },
    },
    {
      key: "team",
      label: "Équipe",
      numeric: false,
      get: (p) => p.team,
      card: { area: "team", labelled: false },
      render: (p, { className, ...place }) => (
        <td className={`clip ${styles.teamCell} ${className}`} title={p.team} {...place}>
          {p.team}
        </td>
      ),
    },
    {
      key: "rot",
      label: "Rotation",
      numeric: true,
      get: (p) => p.rot,
      card: { area: "rot", labelled: false },
      render: (p, { className, ...place }) =>
        p.rot === null ? (
          <td className={`num muted ${className}`} {...place}>
            <span className="phone-only">hors rotation</span>
            <span className="wide-only">—</span>
          </td>
        ) : (
          <td className={`num ${className}`} {...place}>
            <span className="phone-only">rotation </span>
            {`n° ${p.rot}`}
          </td>
        ),
    },
    {
      key: "status",
      label: "Statut",
      numeric: false,
      get: (p) => p.status,
      card: { area: "status", labelled: false },
      render: (p, { className, ...place }) => (
        <td className={className} {...place}>
          <span className={`badge ${p.rating ? "ok" : p.status === "Aucune donnée" ? "bad" : ""}`}>
            {p.status}
          </span>
        </td>
      ),
    },
    ...YEARS.map((year): Column => ({
      key: `lnb${year}`,
      label: `LNB ${seasonShort(year)}`,
      numeric: true,
      get: (p) => minutesOf(p.data.lnb, year) || null,
      render: (p, { className, ...place }) => {
        const pro = minutesOf(p.data.lnb, year);
        const espoirs = minutesOf(p.data.esp, year); // pro minutes, Espoirs apart
        if (!pro && !espoirs)
          return (
            <td className={`num muted ${className}`} {...place}>
              —
            </td>
          );
        return (
          <td className={`num ${className}`} {...place}>
            {pro}
            {espoirs ? <span className="muted">{` +${espoirs} esp.`}</span> : null}
          </td>
        );
      },
    })),
    {
      key: "kept",
      label: `Retenues / ${threshold}`,
      numeric: true,
      get: kept,
      card: { area: "kept", labelled: true },
      render: (p, { className, ...place }) => {
        const v = kept(p);
        return (
          <td className={className} {...place}>
            <div className={styles.progress}>
              <span>{v}</span>
              <div className="track" aria-hidden="true">
                <i
                  className={v >= threshold ? styles.full : undefined}
                  style={{ width: `${Math.min(100, (v / threshold) * 100)}%` }}
                />
              </div>
            </div>
          </td>
        );
      },
    },
  ];
}

function DefaultCell({ column, player }: { column: Column; player: Player }) {
  const v = column.get(player);
  const { className, ...place } = placeOf(column);
  const numeric = column.numeric ? "num " : "";
  if (v === null || v === "")
    return (
      <td className={`${numeric}muted ${className}`} {...place}>
        —
      </td>
    );
  return (
    <td className={`${numeric}${className}`} {...place}>
      {v}
    </td>
  );
}

/** Données: how much data each player has, and why he is rated or not. */
export function DataPage() {
  const { league, season, roster } = useLeagueData();
  const threshold = roster.min_threshold;
  const [query, setQuery] = useState("");
  const [team, setTeam] = useState("");
  const [status, setStatus] = useState("");
  const [rotationOnly, setRotationOnly] = useState(false);
  const [sort, setSort] = useState<SortState<string>>({ key: "kept", dir: 1 }); // least data first

  const cols = useMemo(() => columns(threshold), [threshold]);
  const players = useMemo(
    () =>
      roster.teams.flatMap((t) => {
        // ~ rotation.py: rated players first by GS40, then the others who played this season (absents unknown here)
        const top = t.players
          .filter((p) => p.rating !== null || p.data.cur > 0)
          .toSorted((a, b) => Number(!a.rating) - Number(!b.rating) || b.fill - a.fill)
          .slice(0, ROTATION);
        return t.players.map((p): Player => {
          const i = top.indexOf(p);
          return { ...p, team: t.name, rot: i < 0 ? null : i + 1, status: statusOf(p) };
        });
      }),
    [roster],
  );

  const column = cols.find((c) => c.key === sort.key);
  const q = query.trim().toLowerCase();
  const list = players
    .filter(
      (p) =>
        (!q || `${p.first_name} ${p.last_name}`.toLowerCase().includes(q)) &&
        (!team || p.team === team) &&
        (!status || p.status === status) &&
        (!rotationOnly || p.rot !== null),
    )
    .toSorted((a, b) => (column ? compareValues(column.get(a), column.get(b), sort.dir) : 0));

  return (
    <div className="table-page">
      <DocumentHead meta={leaguePageMeta(league, season, "sources")} />
      <PageHead
        title="Sources des notes"
        info={
          <>
            <p>{`Seuil de notation : ${threshold} minutes retenues (note provisoire sous ${roster.provisional_threshold}).`}</p>
            <p>
              Minutes brutes par saison (25-26 = saison 2025/2026). « LNB » : Betclic Élite et Élite
              2, suivies en gris des minutes Espoirs (+N esp.). « Retenues » : minutes pondérées
              vers le seuil de notation (3/2/1 selon la saison, Espoirs à moitié) + minutes 2026. *
              pas encore dans l'effectif officiel LNB.
            </p>
          </>
        }
      >
        <div className="filters">
          <input
            type="search"
            placeholder="Rechercher un joueur…"
            aria-label="Rechercher un joueur"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
            }}
          />
          <select
            aria-label="Équipe"
            value={team}
            onChange={(e) => {
              setTeam(e.target.value);
            }}
          >
            <option value="">Toutes les équipes</option>
            {uniqueSorted(players.map((p) => p.team)).map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
          <select
            aria-label="Statut"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
            }}
          >
            <option value="">Tous les statuts</option>
            {STATUSES.map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
          <label>
            <input
              type="checkbox"
              checked={rotationOnly}
              onChange={(e) => {
                setRotationOnly(e.target.checked);
              }}
            />{" "}
            Rotation uniquement
          </label>
          <SortSelect options={cols} sort={sort} onSort={setSort} />
        </div>
      </PageHead>
      <div className="wrap">
        <table className={`stack ${styles.players}`}>
          <thead>
            <tr>
              {cols.map((c) => (
                <SortHeader
                  key={c.key}
                  sortKey={c.key}
                  sort={sort}
                  numeric={c.numeric}
                  onSort={(k) => {
                    setSort(nextSort(sort, k, c.numeric));
                  }}
                >
                  {c.label}
                </SortHeader>
              ))}
            </tr>
          </thead>
          <tbody>
            {list.length ? (
              list.map((p) => (
                <tr key={`${p.team}-${p.id}`}>
                  {cols.map((c) =>
                    c.render ? (
                      <Fragment key={c.key}>{c.render(p, placeOf(c))}</Fragment>
                    ) : (
                      <DefaultCell key={c.key} column={c} player={p} />
                    ),
                  )}
                </tr>
              ))
            ) : (
              <tr>
                <td className="empty" colSpan={cols.length}>
                  Aucun joueur ne correspond aux filtres.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
