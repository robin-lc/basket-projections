import type { Snapshot } from "../../data/schema";
import { pct, shortDate } from "../../lib/format";
import { stakesOf } from "./model";
import type { TeamInfo } from "./model";
import type { Zone } from "../../data/schema";
import styles from "./TeamsPage.module.css";

interface Props {
  snapshot: Snapshot;
  /** the journée shown is the latest one: its games are forecasts, not results */
  latest: boolean;
  team: (id: number) => TeamInfo;
  zoneLabel: Record<Zone, string>;
}

/** Games of the journée after the snapshot: forecast, stake, and the result once played. */
export function Fixtures({ snapshot, latest, team, zoneLabel }: Props) {
  const games = snapshot.next;
  const title = games.length
    ? `Journée ${snapshot.journee + 1}${latest ? " : pronostics" : " (jouée)"}`
    : "Prochaine journée";
  return (
    <div>
      <h2>{title}</h2>
      <p className="note">
        Enjeu : l'équipe dont la saison dépend le plus de ce match, et ses chances de finir dans la
        zone concernée selon qu'elle gagne ou perde.
      </p>
      <div className="card">
        <table className={`stack ${styles.fixtures}`}>
          <thead>
            <tr>
              <th>Date</th>
              <th>Domicile</th>
              <th className="num">Victoire dom.</th>
              <th>Extérieur</th>
              <th>Enjeu</th>
              <th>Résultat</th>
            </tr>
          </thead>
          <tbody>
            {games.length === 0 && (
              <tr>
                <td colSpan={6} className="muted empty">
                  Saison terminée.
                </td>
              </tr>
            )}
            {games.map((m) => {
              const stakes = stakesOf(m);
              const [main] = stakes;
              const favourite = m.p_home >= 0.5;
              const home = team(m.home);
              const away = team(m.away);
              const winner = m.home_won === null ? null : team(m.home_won ? m.home : m.away);
              const expected = m.home_won === favourite;
              return (
                <tr key={`${m.home}-${m.away}`} className={styles.static}>
                  <td className={styles.date} style={{ gridArea: "date" }}>
                    {shortDate(m.time)}
                  </td>
                  <td
                    className="clip"
                    title={home.name}
                    style={{ gridArea: "home", ...(favourite ? { fontWeight: 600 } : {}) }}
                  >
                    {home.name}
                  </td>
                  <td className="num" style={{ gridArea: "pct" }}>
                    <span className="bar" style={{ width: `${Math.round(60 * m.p_home)}px` }} />{" "}
                    {pct(m.p_home)}
                  </td>
                  <td
                    className={`clip ${styles.away}`}
                    title={away.name}
                    style={{ gridArea: "away", ...(favourite ? {} : { fontWeight: 600 }) }}
                  >
                    {away.name}
                  </td>
                  <td
                    style={{ gridArea: "stake" }}
                    data-label={main ? "Enjeu" : undefined}
                    className={main ? undefined : "drop"}
                    title={stakes
                      .map(
                        ([id, s]) =>
                          `${team(id).name} · ${zoneLabel[s.zone]} : ${pct(s.win)} si victoire, ${pct(s.loss)} si défaite`,
                      )
                      .join("\n")}
                  >
                    {main && (
                      <>
                        {`${team(main[0]).name} · ${zoneLabel[main[1].zone]}`}
                        <br />
                        <span className="muted">{`${pct(main[1].win)} si victoire, ${pct(main[1].loss)} si défaite`}</span>
                      </>
                    )}
                  </td>
                  {winner ? (
                    <td
                      className={`${expected ? "up" : "down"} ${styles.result}`}
                      style={{ gridArea: "res" }}
                    >{`${winner.name} ${expected ? "✓ favori" : "· surprise"}`}</td>
                  ) : (
                    <td className={`muted ${styles.result}`} style={{ gridArea: "res" }}>
                      —
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
