import { useLeagueData } from "../../app/useLeagueData";
import { isoToFr } from "../../lib/format";
import styles from "./AbsentsPage.module.css";

/** Absents: the players detected absent at the latest journée (3 games in a row without playing) who would play. */
export function AbsentsPage() {
  const { league, teams } = useLeagueData();
  const list = [...teams.absents].sort((x, y) => x.team.localeCompare(y.team) || x.name.localeCompare(y.name));

  return (
    <>
      <title>{`Absents ${league.name}`}</title>
      <h1>Absents</h1>
      <p className="sub">
        Détectés automatiquement à partir des feuilles de match : un joueur qui n'a joué aucune minute lors des 3
        derniers matchs de son équipe est considéré absent (blessure, mise à l'écart… la cause n'est pas connue), à
        partir de ce 3<sup>e</sup> match. Il ne reçoit plus de minutes dans la force de son équipe, et revient dès qu'il
        rejoue. Seuls les absents qui feraient partie de la rotation sont listés ; les autres ne changent rien à la
        projection.
      </p>
      <div className={`wrap ${styles.wrap}`}>
        <table>
          <thead>
            <tr>
              <th>Joueur</th>
              <th>Équipe</th>
              <th>Poste</th>
              <th className="num">Note</th>
              <th>Absent depuis</th>
              <th className="num">Matchs manqués</th>
            </tr>
          </thead>
          <tbody>
            {list.length === 0 && (
              <tr>
                <td className="empty" colSpan={6}>
                  Aucun absent pour le moment.
                </td>
              </tr>
            )}
            {list.map((a) => (
              <tr key={`${a.team}-${a.name}`}>
                <td>{a.name}</td>
                <td className="clip" title={a.team}>
                  {a.team}
                </td>
                <td>{a.position || "—"}</td>
                {a.rating === null ? <td className="num muted">non noté</td> : <td className="num">{a.rating}</td>}
                <td>{isoToFr(a.since)}</td>
                <td className="num">{a.missed}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
