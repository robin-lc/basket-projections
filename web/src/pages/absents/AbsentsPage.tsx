import { useState } from "react";
import { leaguePageMeta } from "../../app/seo";
import { useLeagueData } from "../../app/useLeagueData";
import { DocumentHead } from "../../components/DocumentHead";
import { PageHead } from "../../components/PageHead";
import type { Absent } from "../../data/schema";
import { isoToFr } from "../../lib/format";
import styles from "./AbsentsPage.module.css";

type Filter = "" | "current" | "past";

const isCurrent = (a: Absent) => a.back === null && !a.gone;

function Status({ absence }: { absence: Absent }) {
  if (absence.gone) return <span className="badge">Parti</span>;
  if (absence.back !== null) return <span className={`badge ${styles.back ?? ""}`}>Revenu</span>;
  return <span className={`badge ${styles.current ?? ""}`}>En cours</span>;
}

/** Absences: every absence detected this season (3 games in a row without playing) that changed a projection. */
export function AbsentsPage() {
  const { league, season, teams } = useLeagueData();
  const [filter, setFilter] = useState<Filter>("");
  // from the engine: current absences first, then the past ones
  const list = teams.absents.filter(
    (a) => filter === "" || (filter === "current" ? isCurrent(a) : !isCurrent(a)),
  );
  const current = teams.absents.filter(isCurrent).length;

  return (
    <div className="table-page">
      <DocumentHead meta={leaguePageMeta(league, season, "absences")} />
      <PageHead
        title="Absences"
        info={
          <p>
            Détectés automatiquement à partir des feuilles de match : un joueur qui n'a joué aucune
            minute lors des 3 derniers matchs de son équipe est considéré absent (blessure, mise à
            l'écart… la cause n'est pas connue), à partir de ce 3<sup>e</sup> match. Il ne reçoit
            plus de minutes dans la force de son équipe, et revient dès qu'il rejoue. Sont listées
            toutes les absences de la saison qui ont changé la projection d'au moins une journée (le
            joueur aurait fait partie de la rotation).
          </p>
        }
      >
        <select
          aria-label="Absences"
          value={filter}
          onChange={(e) => {
            const v = e.target.value;
            setFilter(v === "current" || v === "past" ? v : "");
          }}
        >
          <option value="">{`Toutes les absences (${teams.absents.length})`}</option>
          <option value="current">{`En cours (${current})`}</option>
          <option value="past">{`Terminées (${teams.absents.length - current})`}</option>
        </select>
      </PageHead>
      <div className="wrap">
        <table className={`stack ${styles.absences ?? ""}`}>
          <thead>
            <tr>
              <th>Joueur</th>
              <th>Équipe</th>
              <th>Poste</th>
              <th className="num">Note</th>
              <th>Absent depuis</th>
              <th>Retour</th>
              <th className="num">Matchs manqués</th>
              <th>Statut</th>
            </tr>
          </thead>
          <tbody>
            {list.length === 0 && (
              <tr>
                <td className="empty" colSpan={8}>
                  Aucune absence.
                </td>
              </tr>
            )}
            {list.map((a) => (
              <tr key={`${a.team}-${a.name}-${a.since}`}>
                <td className={styles.name} style={{ gridArea: "name" }}>
                  {a.name}
                </td>
                <td
                  className={`clip ${styles.team ?? ""}`}
                  title={a.team}
                  style={{ gridArea: "team" }}
                >
                  {a.team}
                </td>
                <td className={styles.position} style={{ gridArea: "position" }}>
                  {a.position || "—"}
                </td>
                {a.rating === null ? (
                  <td className="num muted" style={{ gridArea: "rating" }} data-label="Note">
                    non noté
                  </td>
                ) : (
                  <td className="num" style={{ gridArea: "rating" }} data-label="Note">
                    {a.rating}
                  </td>
                )}
                <td style={{ gridArea: "since" }} data-label="Depuis">
                  {isoToFr(a.since)}
                </td>
                {a.back === null ? (
                  <td className="muted" style={{ gridArea: "back" }} data-label="Retour">
                    —
                  </td>
                ) : (
                  <td style={{ gridArea: "back" }} data-label="Retour">
                    {isoToFr(a.back)}
                  </td>
                )}
                <td className="num" style={{ gridArea: "missed" }} data-label="Manqués">
                  {a.missed}
                </td>
                <td className={styles.status} style={{ gridArea: "status" }}>
                  <Status absence={a} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
