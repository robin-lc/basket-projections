import { useMemo, useState } from "react";
import { leaguePageMeta } from "../../app/seo";
import { useLeagueData } from "../../app/useLeagueData";
import { DocumentHead } from "../../components/DocumentHead";
import { PageHead } from "../../components/PageHead";
import { RatingMeter } from "../../components/RatingMeter";
import { SortHeader } from "../../components/SortHeader";
import { SortSelect } from "../../components/SortSelect";
import type { Rating, RosterPlayer } from "../../data/schema";
import { age } from "../../lib/format";
import { compareValues, nextSort } from "../../lib/sort";
import type { SortState, SortValue } from "../../lib/sort";
import { uniqueSorted } from "../../lib/text";
import styles from "./PlayersPage.module.css";

interface Player extends RosterPlayer {
  team: string;
  age: number | null;
}

type RatingKey = "global" | "tir" | "creation" | "rebond" | "defense";

interface Column {
  key: string;
  label: string;
  numeric: boolean;
  get: (p: Player) => SortValue;
  /** a 0-100 rating shown with its bar */
  rating?: RatingKey;
  format?: (v: number) => string;
  clip?: boolean;
  /** place in the player's card (phones, PlayersPage.module.css); left out of it when undefined */
  card?: { area: string; labelled: boolean };
}

const fromRating = (key: keyof Omit<Rating, "provisoire">) => (p: Player) =>
  p.rating?.[key] ?? null;
const ratingColumn = (key: RatingKey, label: string): Column => ({
  key,
  label,
  numeric: true,
  get: fromRating(key),
  rating: key,
  card: { area: key, labelled: key !== "global" },
});

const COLUMNS: readonly Column[] = [
  {
    key: "number",
    label: "N°",
    numeric: true,
    get: (p) => (p.number ? Number(p.number) || null : null),
  },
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
    clip: true,
    card: { area: "team", labelled: false },
  },
  {
    key: "position",
    label: "Poste",
    numeric: false,
    get: (p) => p.position || null,
    card: { area: "position", labelled: false },
  },
  ratingColumn("global", "Globale"),
  ratingColumn("tir", "Tir"),
  ratingColumn("creation", "Création"),
  ratingColumn("rebond", "Rebond"),
  ratingColumn("defense", "Défense"),
  { key: "age", label: "Âge", numeric: true, get: (p) => p.age },
  {
    key: "height",
    label: "Taille",
    numeric: true,
    get: (p) => p.height_cm,
    format: (v) => `${v} cm`,
  },
  {
    key: "nat",
    label: "Nationalité",
    numeric: false,
    get: (p) => p.nationality || null,
    clip: true,
  },
  { key: "min", label: "Min. saison", numeric: true, get: fromRating("minutes_season") },
  {
    key: "fiab",
    label: "Fiabilité",
    numeric: true,
    get: fromRating("fiabilite"),
    format: (v) => `${Math.round(v * 100)} %`,
  },
];

function Cell({ column, player }: { column: Column; player: Player }) {
  const v = column.get(player);
  const { card } = column;
  const place = {
    style: card && { gridArea: card.area },
    "data-label": card?.labelled ? column.label : undefined,
  };
  const classes = (...names: (string | false)[]) =>
    [...names, card ? (styles[card.area] ?? false) : "drop"].filter(Boolean).join(" ") || undefined;
  if (v === null || v === "")
    return (
      <td className={classes(column.numeric && "num", "muted")} {...place}>
        —
      </td>
    );
  if (column.rating && typeof v === "number") {
    return (
      <td className={classes()} {...place}>
        <RatingMeter
          value={v}
          strong={column.rating === "global"}
          provisional={player.rating?.provisoire ?? false}
        />
      </td>
    );
  }
  const text = typeof v === "number" && column.format ? column.format(v) : String(v);
  if (column.clip)
    return (
      <td className={classes("clip")} title={text} {...place}>
        {text}
      </td>
    );
  return (
    <td className={classes(column.numeric && "num")} {...place}>
      {text}
    </td>
  );
}

const TODAY = new Date();

/** Joueurs: every player of the league with his ratings, filters and column sorting. */
export function PlayersPage() {
  const { league, roster, season, past } = useLeagueData();
  const [query, setQuery] = useState("");
  const [team, setTeam] = useState("");
  const [position, setPosition] = useState("");
  const [ratedOnly, setRatedOnly] = useState(false);
  const [sort, setSort] = useState<SortState<string>>({ key: "global", dir: -1 });

  const players = useMemo(() => {
    // a finished season: the age the players had when it ended
    const day = past ? new Date(`${season + 1}-06-30`) : TODAY;
    const all = roster.teams.flatMap((t) =>
      t.players.map((p): Player => ({ ...p, team: t.name, age: age(p.birth_date, day) })),
    );
    // a player who changed teams during a replayed season is on both rosters: listed with the team he ended it in
    const stayed = new Set(all.filter((p) => p.until === undefined).map((p) => p.id));
    return all.filter((p) => p.until === undefined || !stayed.has(p.id));
  }, [roster, season, past]);

  const column = COLUMNS.find((c) => c.key === sort.key) ?? COLUMNS[0];
  const q = query.trim().toLowerCase();
  const list = players
    .filter(
      (p) =>
        (!q || `${p.first_name} ${p.last_name}`.toLowerCase().includes(q)) &&
        (!team || p.team === team) &&
        (!position || p.position === position) &&
        (!ratedOnly || p.rating),
    )
    .toSorted((a, b) => (column ? compareValues(column.get(a), column.get(b), sort.dir) : 0));

  return (
    <div className="table-page">
      <DocumentHead meta={leaguePageMeta(league, season, "notes")} />
      <PageHead
        title="Notes des joueurs"
        info={
          <>
            <p>{`Notes en gris italique : provisoires (moins de ${roster.provisional_threshold} minutes retenues + saison), encore proches de la moyenne du poste.`}</p>
            <p>
              * pas encore dans l'effectif officiel LNB, mais licencié dans le club (données LNB).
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
            aria-label="Poste"
            value={position}
            onChange={(e) => {
              setPosition(e.target.value);
            }}
          >
            <option value="">Tous les postes</option>
            {uniqueSorted(players.map((p) => p.position)).map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
          <label>
            <input
              type="checkbox"
              checked={ratedOnly}
              onChange={(e) => {
                setRatedOnly(e.target.checked);
              }}
            />{" "}
            Joueurs notés uniquement
          </label>
          <SortSelect options={COLUMNS} sort={sort} onSort={setSort} />
        </div>
      </PageHead>
      <div className="wrap">
        <table className={`stack ${styles.players}`}>
          <thead>
            <tr>
              {COLUMNS.map((c) => (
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
                  {COLUMNS.map((c) => (
                    <Cell key={c.key} column={c} player={p} />
                  ))}
                </tr>
              ))
            ) : (
              <tr>
                <td className="empty" colSpan={COLUMNS.length}>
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
