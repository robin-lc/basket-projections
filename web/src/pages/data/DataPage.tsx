import { Fragment, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { useLeagueData } from "../../app/useLeagueData";
import { SortHeader } from "../../components/SortHeader";
import { Tile } from "../../components/Tile";
import type { RosterPlayer } from "../../data/schema";
import { seasonShort } from "../../lib/format";
import { compareValues, nextSort } from "../../lib/sort";
import type { SortState, SortValue } from "../../lib/sort";
import { uniqueSorted } from "../../lib/text";
import styles from "./DataPage.module.css";

const ROTATION = 10; // same as projection.py: 10 players share the minutes
const YEARS = { lnb: [2026, 2025, 2024, 2023], ext: [2025, 2024, 2023] } as const;
const STATUSES = ["Noté", "Pas assez de minutes", "Aucune donnée"] as const;
type Status = (typeof STATUSES)[number];

interface Player extends RosterPlayer {
  team: string;
  /** rank in the team's rotation (~ projection.py), null outside of it */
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
  render?: (p: Player) => ReactNode;
}

function statusOf(p: RosterPlayer): Status {
  if (p.rating) return "Noté";
  return total(p.data.lnb) + total(p.data.esp) + total(p.data.ext) ? "Pas assez de minutes" : "Aucune donnée";
}

function columns(proballers: boolean, threshold: number): Column[] {
  const sources = proballers ? (["lnb", "ext"] as const) : (["lnb"] as const);
  return [
    {
      key: "name",
      label: "Joueur",
      numeric: false,
      get: (p) => `${p.last_name} ${p.first_name}${p.off_roster ? " *" : ""}`,
    },
    {
      key: "team",
      label: "Équipe",
      numeric: false,
      get: (p) => p.team,
      render: (p) => (
        <td className={`clip ${styles.team}`} title={p.team}>
          {p.team}
        </td>
      ),
    },
    {
      key: "rot",
      label: "Rotation",
      numeric: true,
      get: (p) => p.rot,
      render: (p) => (p.rot === null ? <td className="num muted">—</td> : <td className="num">{`n° ${p.rot}`}</td>),
    },
    {
      key: "status",
      label: "Statut",
      numeric: false,
      get: (p) => p.status,
      render: (p) => (
        <td>
          <span className={`badge ${p.rating ? "ok" : p.status === "Aucune donnée" ? "bad" : ""}`}>{p.status}</span>
        </td>
      ),
    },
    ...sources.flatMap((source) =>
      YEARS[source].map((year): Column => ({
        key: `${source}${year}`,
        label: `${source === "lnb" ? "LNB" : "Autres"} ${seasonShort(year)}`,
        numeric: true,
        get: (p) => minutesOf(p.data[source], year) || null,
        render: (p) => {
          const pro = minutesOf(p.data[source], year);
          const espoirs = source === "lnb" ? minutesOf(p.data.esp, year) : 0; // pro minutes, Espoirs apart
          if (!pro && !espoirs) return <td className="num muted">—</td>;
          return (
            <td className="num">
              {pro}
              {espoirs ? <span className="muted">{` +${espoirs} esp.`}</span> : null}
            </td>
          );
        },
      })),
    ),
    {
      key: "page",
      label: "Source",
      numeric: false,
      get: (p) =>
        [total(p.data.lnb) + total(p.data.esp) ? "LNB" : "", p.data.page ? "Proballers" : ""]
          .filter(Boolean)
          .join(" + ") || null,
    },
    {
      key: "kept",
      label: `Retenues / ${threshold}`,
      numeric: true,
      get: kept,
      render: (p) => {
        const v = kept(p);
        return (
          <td>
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
  if (v === null || v === "") return <td className={column.numeric ? "num muted" : "muted"}>—</td>;
  return <td className={column.numeric ? "num" : undefined}>{v}</td>;
}

/** Données: how much data each player has, and why he is rated or not. */
export function DataPage() {
  const { league, roster } = useLeagueData();
  const threshold = roster.min_threshold;
  const [query, setQuery] = useState("");
  const [team, setTeam] = useState("");
  const [status, setStatus] = useState("");
  const [rotationOnly, setRotationOnly] = useState(false);
  const [sort, setSort] = useState<SortState<string>>({ key: "kept", dir: 1 }); // least data first

  const cols = useMemo(() => columns(league.proballers, threshold), [league.proballers, threshold]);
  const players = useMemo(
    () =>
      roster.teams.flatMap((t) => {
        // ~ projection.py: rated players first by GS40, then the others who played this season (absents unknown here)
        const top = t.players
          .filter((p) => p.rating !== null || p.data.cur > 0)
          .sort((a, b) => Number(!a.rating) - Number(!b.rating) || b.fill - a.fill)
          .slice(0, ROTATION);
        return t.players.map((p): Player => {
          const i = top.indexOf(p);
          return { ...p, team: t.name, rot: i < 0 ? null : i + 1, status: statusOf(p) };
        });
      }),
    [roster],
  );
  const count = (f: (p: Player) => boolean) => players.filter(f).length;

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
    .sort((a, b) => (column ? compareValues(column.get(a), column.get(b), sort.dir) : 0));

  return (
    <>
      <title>{`Données ${league.name}`}</title>
      <h1>Données disponibles par joueur</h1>
      <p className="sub">{`Seuil de notation : ${threshold} minutes retenues (note provisoire sous ${roster.provisional_threshold})`}</p>
      <div className="tiles">
        <Tile label="Joueurs" value={players.length} />
        <Tile label="Notés" value={count((p) => p.rating !== null)} />
        <Tile label="Rotation sans note" value={count((p) => p.rot !== null && !p.rating)} />
        <Tile label="Aucune donnée" value={count((p) => p.status === "Aucune donnée")} />
        <Tile label="Hors effectif officiel" value={count((p) => p.off_roster === true)} />
      </div>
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
      </div>
      <p className="sub">
        Minutes brutes par saison (25-26 = saison 2025/2026). « LNB » : Betclic Élite et Élite 2, suivies en gris des
        minutes Espoirs (+N esp.)
        {league.proballers && " ; « Autres » : pages Proballers (NM1, NCAA, étranger…)"}. « Retenues » : minutes
        pondérées vers le seuil de notation (3/2/1 selon la saison, ligues non calibrées et Espoirs à moitié) + minutes
        2026. * pas encore dans l'effectif officiel LNB.
      </p>
      <div className={`wrap ${styles.wrap}`}>
        <table>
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
                <tr key={p.id}>
                  {cols.map((c) =>
                    c.render ? (
                      <Fragment key={c.key}>{c.render(p)}</Fragment>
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
    </>
  );
}
