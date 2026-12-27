import { Tile } from "../../components/Tile";
import type { League, TeamsFile, Zone } from "../../data/schema";
import { dec1, isoToFr, pct, signed } from "../../lib/format";
import { DataBadge } from "./DataBadge";
import { promotionHeader, ratedInRotation, realGames, snapshotAt, teamSnapshot } from "./model";
import type { TeamInfo, TeamView } from "./model";
import { Evolution } from "./Evolution";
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
}

/** The figures of the standings a phone leaves out of it, for the selected team. */
function Summary({ file, league, team }: Pick<Props, "file" | "league" | "team">) {
  const wins = Math.round(team.wins);
  return (
    <div className={`phone-only ${styles.summary}`}>
      <div className="tiles">
        <Tile label="Bilan projeté" value={`${wins} – ${file.games - wins}`} />
        <Tile
          label="Bilan réel"
          value={realGames(team) ? `${team.real_wins} – ${team.real_losses}` : "—"}
        />
        <Tile label={promotionHeader(file.zones, league.labels)} value={pct(team.p_promotion)} />
        <Tile label="Play-off" value={pct(team.p_playoffs)} />
        <Tile label="Play-in" value={pct(team.p_playin)} />
        <Tile label={league.labels.relegation} value={pct(team.p_relegation)} />
        <Tile
          label="Force"
          value={signed(team.power_rel)}
          detail={`dont résultats : ${signed(team.correction)}`}
        />
        <Tile
          label="Calendrier restant"
          value={team.sos === null ? "—" : signed(team.sos)}
          detail={`${team.left} matchs, dont ${team.left_home} à domicile`}
        />
      </div>
      <p className="note">
        {"Données de la rotation : "}
        <DataBadge
          complete={team.complete}
          rated={ratedInRotation(team)}
          size={team.rotation_size}
          unrated={team.unrated_rotation}
        />
      </p>
    </div>
  );
}

function Roster({ team }: { team: TeamView }) {
  const maxMinutes = Math.max(...team.players.map((p) => p.minutes), 1);
  return (
    <div className="card">
      <table className={styles.roster}>
        <thead>
          <tr>
            <th>Joueur</th>
            <th className="opt">Poste</th>
            <th className="num">Min. projetées</th>
            <th className="num">Note</th>
            <th className="num opt">GS/40 projeté</th>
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
                <td className="opt">{p.position || "—"}</td>
                <td className="num">
                  {p.minutes ? (
                    <>
                      <span
                        className="bar"
                        style={{ width: `${Math.round((60 * p.minutes) / maxMinutes)}px` }}
                      />{" "}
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
                {p.rating ? (
                  <td className="num">{p.rating.global}</td>
                ) : (
                  <td className="num muted">non noté</td>
                )}
                {p.gs40 !== null ? (
                  <td className="num opt">{dec1(p.gs40)}</td>
                ) : p.minutes ? (
                  // the estimate the rotation uses: mostly the position mean below the rating threshold
                  <td
                    className={`num muted opt ${styles.estimate}`}
                    title="Estimation, surtout la moyenne du poste (pas encore noté)"
                  >
                    {dec1(p.fill)}
                  </td>
                ) : (
                  <td className="num muted opt">—</td>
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
  if (!games.length) {
    return (
      <>
        <h3>Matchs décisifs</h3>
        <p className="note">Saison terminée : plus aucun match ne peut changer le classement.</p>
      </>
    );
  }
  return (
    <>
      <h3>Matchs décisifs</h3>
      <p className="note">
        {`${team.name} : les ${games.length} matchs restants dont le résultat change le plus sa probabilité de finir dans une zone`}
        {journee < last ? ` (calcul à la journée ${last}, la dernière).` : "."} Tôt dans la saison,
        ils pèsent tous à peu près autant.
      </p>
      <div className="card">
        <table className={`stack ${styles.decisive}`}>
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
                <td className="num drop">{d.journee}</td>
                <td
                  className={styles.opp}
                  style={{ gridArea: "opp" }}
                  data-label={`Journée ${d.journee}`}
                >
                  {`${d.home ? "vs" : "à"} ${byId(d.opp).name}`}
                </td>
                <td className="num" style={{ gridArea: "win" }} data-label="Victoire">
                  {pct(d.p_win)}
                </td>
                <td style={{ gridArea: "zone" }} data-label="Enjeu">
                  {d.zone ? zoneLabel[d.zone] : "—"}
                </td>
                <td className="num" style={{ gridArea: "loss" }} data-label="si défaite">
                  {d.zone && d.loss !== undefined ? pct(d.loss) : "—"}
                </td>
                <td className="num" style={{ gridArea: "won" }} data-label="si victoire">
                  {d.zone && d.win !== undefined ? pct(d.win) : "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

/** Sheet of the selected team: probable final standing over the journées, roster with projected minutes, profile, decisive games. */
export function TeamSheet(props: Props) {
  const { file, teams, team } = props;
  return (
    <section>
      <h2 id="fiche" className={styles.sheetHead}>
        {team.name}
      </h2>
      <Summary file={file} league={props.league} team={team} />
      <h3>Classement final probable, journée après journée</h3>
      <Evolution
        file={file}
        league={props.league}
        teamId={team.id}
        teamName={team.name}
        journee={props.journee}
      />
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
              <span className="badge">Pigiste médical</span> licence courte signée en cours de
              saison, compté jusqu'à sa fin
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
