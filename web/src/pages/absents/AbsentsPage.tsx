import { useState } from "react";
import { useLeagueData } from "../../app/useLeagueData";
import type { Absent } from "../../data/schema";
import { isoToFr } from "../../lib/format";
import styles from "./AbsentsPage.module.css";

type Status = "À venir" | "En cours" | "Terminé";

function statusOf(a: Absent, today: string): Status {
  if (a.start && today < a.start) return "À venir";
  if (a.end && today >= a.end) return "Terminé";
  return "En cours";
}

const BADGE: Record<Status, string> = { "À venir": "", "En cours": styles.on ?? "", Terminé: styles.off ?? "" };

function host(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

/** Absents: long absences entered by hand (absents.txt), current ones first. */
export function AbsentsPage() {
  const { league, teams } = useLeagueData();
  const [today] = useState(() => new Date().toISOString().slice(0, 10));
  const done = (a: Absent) => statusOf(a, today) === "Terminé";
  const list = [...teams.absents].sort(
    (x, y) => Number(done(x)) - Number(done(y)) || x.team.localeCompare(y.team) || x.name.localeCompare(y.name),
  );

  return (
    <>
      <title>{`Absents ${league.name}`}</title>
      <h1>Absents</h1>
      <p className="sub">
        Blessures et mises à l'écart connues jusqu'à la fin de saison. Un joueur absent ne reçoit pas de minutes dans la
        force de son équipe pour tous les matchs restants ; il garde sa note. Les absences terminées (joueur de retour)
        restent listées en bas.
      </p>
      <div className={`wrap ${styles.wrap}`}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th>Joueur</th>
              <th>Équipe</th>
              <th>Poste</th>
              <th>Raison</th>
              <th>Début</th>
              <th>Fin</th>
              <th>Statut</th>
              <th>Source</th>
            </tr>
          </thead>
          <tbody>
            {list.length === 0 && (
              <tr>
                <td className="empty" colSpan={8}>
                  Aucun absent pour le moment.
                </td>
              </tr>
            )}
            {list.map((a) => {
              const status = statusOf(a, today);
              return (
                <tr key={`${a.team}-${a.name}-${a.start}`}>
                  <td className={styles.nowrap}>{a.name}</td>
                  <td className="clip" title={a.team}>
                    {a.team}
                  </td>
                  <td>{a.position || "—"}</td>
                  <td>{a.reason || <span className="muted">—</span>}</td>
                  <td className={styles.nowrap}>
                    {a.start ? isoToFr(a.start) : <span className="muted">début de saison</span>}
                  </td>
                  <td className={styles.nowrap}>{a.end ? isoToFr(a.end) : <span className="muted">inconnue</span>}</td>
                  <td>
                    <span className={`badge ${BADGE[status]}`}>{status}</span>
                  </td>
                  <td>
                    {a.source ? (
                      <a href={a.source} target="_blank" rel="noopener noreferrer">
                        {host(a.source)}
                      </a>
                    ) : (
                      <span className="muted">—</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
