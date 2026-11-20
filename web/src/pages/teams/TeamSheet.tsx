import { Tile } from "../../components/Tile";
import type { League, TeamsFile, Zone } from "../../data/schema";
import { dec1, isoToFr, ordinal, pct, signed } from "../../lib/format";
import { promotionHeader, ratedInRotation, scheduleRank, snapshotAt, teamSnapshot } from "./model";
import type { TeamInfo, TeamView } from "./model";
import { Profile } from "./Profile";
import styles from "./TeamsPage.module.css";

interface Props {
  file: TeamsFile;
  league: League;
  teams: readonly TeamView[];
  team: TeamView;
  /** index of the journée shown */
  journee: number;
  byId: (id: number) => TeamInfo;
  zoneLabel: Record<Zone, string>;
  onSelect: (id: number) => void;
}

function Tiles({ file, league, teams, team }: Pick<Props, "file" | "league" | "teams" | "team">) {
  const { zones } = file;
  const rank = teams.indexOf(team) + 1;
  const wins = Math.round(team.wins);
  const sosRank = scheduleRank(teams, team.id);
  return (
    <div className="tiles">
      <Tile label="Rang projeté" value={ordinal(rank)} detail={`${wins} V – ${file.games - wins} D attendues`} />
      <Tile label={promotionHeader(zones, league.labels)} value={pct(team.p_promotion)} detail="de probabilité" />
      <Tile label="Play-off" value={pct(team.p_playoffs)} detail={`de finir dans le top ${zones.playoffs}`} />
      <Tile label="Play-in" value={pct(team.p_playin)} detail={`de finir dans le top ${zones.playin}`} />
      <Tile
        label={league.labels.relegation}
        value={pct(team.p_relegation)}
        detail={`de probabilité (${zones.relegation} derniers)`}
      />
      <Tile
        label="Calendrier restant"
        value={team.sos === null ? "—" : signed(team.sos)}
        detail={
          team.sos === null || sosRank === null
            ? "saison terminée"
            : `${sosRank}e plus dur · ${team.left_home}/${team.left} à domicile`
        }
      />
      <Tile
        label="Données"
        value={team.complete ? "✓ complètes" : `${ratedInRotation(team)} / ${team.rotation_size}`}
        detail={
          team.complete
            ? "toute la rotation est notée"
            : `joueurs de la rotation notés : ${team.unrated_rotation} sans note, estimé(s) à la moyenne du poste`
        }
      />
    </div>
  );
}

function Roster({ team }: { team: TeamView }) {
  const maxMinutes = Math.max(...team.players.map((p) => p.minutes), 1);
  return (
    <div className="card">
      <table>
        <thead>
          <tr>
            <th>Joueur</th>
            <th>Poste</th>
            <th className="num">Min. projetées</th>
            <th className="num">Note</th>
            <th className="num">GS/40 projeté</th>
          </tr>
        </thead>
        <tbody>
          {team.players.map((p) => {
            // the players given minutes are the ones of the "N/10 notés" badge: green rated, orange unrated
            const rotation = p.minutes ? (p.rating ? styles.rotation : styles.unrated) : "";
            return (
              <tr
                key={p.name}
                className={`${styles.static} ${rotation}`}
                style={p.absent || p.gone ? { opacity: 0.5 } : undefined}
              >
                <td>
                  {p.name}
                  {p.espoir && (
                    <>
                      {" "}
                      <span className="badge" title="A joué en Espoirs cette saison">
                        Espoir
                      </span>
                    </>
                  )}
                  {p.joker && p.until && (
                    <>
                      {" "}
                      <span
                        className="badge"
                        title={`Licence courte signée en cours de saison, jusqu'au ${isoToFr(p.until)} : très probablement un pigiste médical (la LNB ne le précise pas)`}
                      >
                        Pigiste médical
                      </span>
                    </>
                  )}
                </td>
                <td>{p.position || "—"}</td>
                <td className="num">
                  {p.minutes ? (
                    <>
                      <span className="bar" style={{ width: `${Math.round((60 * p.minutes) / maxMinutes)}px` }} />{" "}
                      {p.minutes}
                    </>
                  ) : (
                    <span
                      className="muted"
                      title={
                        p.absent && p.absent_since
                          ? `Absent depuis le ${isoToFr(p.absent_since)} : ${p.missed} matchs sans jouer`
                          : undefined
                      }
                    >
                      {p.gone && p.until
                        ? `parti le ${isoToFr(p.until)}`
                        : p.absent
                          ? `absent (${p.missed} matchs)`
                          : "—"}
                    </span>
                  )}
                </td>
                {p.rating ? <td className="num">{p.rating.global}</td> : <td className="num muted">non noté</td>}
                {p.gs40 !== null ? (
                  <td className="num">{dec1(p.gs40)}</td>
                ) : p.minutes ? (
                  // the estimate the rotation uses: mostly the position mean below the rating threshold
                  <td
                    className={`num muted ${styles.estimate}`}
                    title="Estimation, surtout la moyenne du poste (pas encore noté)"
                  >
                    {dec1(p.fill)}
                  </td>
                ) : (
                  <td className="num muted">—</td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function Decisive({
  file,
  team,
  journee,
  byId,
  zoneLabel,
}: Pick<Props, "file" | "team" | "journee" | "byId" | "zoneLabel">) {
  // decisive games are computed for the latest snapshot only
  const last = file.history.length - 1;
  const games = teamSnapshot(snapshotAt(file, last), team.id).decisive ?? [];
  return (
    <>
      <h3>Matchs décisifs</h3>
      <p className="note">
        {`${team.name} : les ${games.length} matchs restants dont le résultat change le plus sa probabilité de finir dans une zone`}
        {journee < last ? ` (calcul à la journée ${last}, la dernière).` : "."} Tôt dans la saison, ils pèsent tous à
        peu près autant.
      </p>
      <div className="card">
        <table>
          <thead>
            <tr>
              <th className="num">J</th>
              <th>Adversaire</th>
              <th className="num">Victoire</th>
              <th>Enjeu</th>
              <th className="num">si défaite</th>
              <th className="num">si victoire</th>
            </tr>
          </thead>
          <tbody>
            {games.map((d) => (
              <tr key={`${d.journee}-${d.opp}`} className={styles.static}>
                <td className="num">{d.journee}</td>
                <td>{`${d.home ? "vs" : "à"} ${byId(d.opp).name}`}</td>
                <td className="num">{pct(d.p_win)}</td>
                <td>{d.zone ? zoneLabel[d.zone] : "—"}</td>
                <td className="num">{d.zone && d.loss !== undefined ? pct(d.loss) : "—"}</td>
                <td className="num">{d.zone && d.win !== undefined ? pct(d.win) : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

/** Sheet of the selected team: tiles, roster with projected minutes, profile, decisive games. */
export function TeamSheet(props: Props) {
  const { file, teams, team, onSelect } = props;
  const sorted = [...file.teams].sort((a, b) => a.name.localeCompare(b.name));
  return (
    <section>
      <div className={styles.sheetHead}>
        <h2>Fiche équipe</h2>
        <select
          aria-label="Équipe"
          value={team.id}
          onChange={(e) => {
            onSelect(Number(e.target.value));
          }}
        >
          {sorted.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
      </div>
      <Tiles {...props} />
      <div className={styles.grid2}>
        <div>
          <h3>Effectif</h3>
          <p className={`note ${styles.legend}`}>
            <span>
              <i className={`${styles.swatch} ${styles.rotation}`} />
              rotation, joueur noté
            </span>
            <span>
              <i className={`${styles.swatch} ${styles.unrated}`} />
              rotation, sans note
            </span>
            <span>
              <span className="badge">Espoir</span> a joué en Espoirs cette saison
            </span>
            <span>
              <span className="badge">Pigiste médical</span> licence courte signée en cours de saison, compté jusqu'à sa
              fin
            </span>
          </p>
          <Roster team={team} />
        </div>
        <div>
          <h3>Profil</h3>
          <Profile team={team} teams={teams} />
          <Decisive {...props} />
        </div>
      </div>
    </section>
  );
}
