import { Link } from "react-router";
import type { EloFile, TeamsFile } from "../../data/schema";
import { num, seasonLong } from "../../lib/format";
import styles from "./ForecastsPage.module.css";

/** Brier points: a smaller gap between two scores is chance, over the hundred or so games of a season (Méthode). */
const NOISE = 0.02;

const error = (x: number | null) => (x === null ? "—" : num(x, 3));

function verdict(scout: number | null, elo: number | null): string {
  if (scout === null || elo === null) return "Aucun match vérifiable pour l'instant cette saison.";
  if (Math.abs(scout - elo) < NOISE)
    return "Cette saison, les deux se valent : l'écart est trop petit pour les départager.";
  return `Cette saison, ${scout < elo ? "le modèle Scout" : "l'Elo"} prévoit mieux.`;
}

/** The mean error of both forecasts, next to the one of always trusting the home team. */
export function Reliability({ file, elo }: { file: TeamsFile; elo: EloFile }) {
  const { accuracy, calibration } = file;
  const rows = [
    { name: "Modèle Scout", now: accuracy.brier, past: calibration.brier },
    { name: "Elo", now: elo.accuracy.brier, past: elo.backtest.brier },
    { name: "Avantage du terrain seul", now: accuracy.brier_home, past: calibration.brier_home },
  ];
  return (
    <section className={styles.reliability}>
      <h2>Qui prévoit le mieux ?</h2>
      <p className="note">
        {verdict(accuracy.brier, elo.accuracy.brier)} Plus l'erreur est basse, meilleurs sont les
        pronostics : 0 = parfait, 0,25 = pile ou face.{" "}
        <Link to="/methode#qualite">Détail du calcul</Link>
      </p>
      <div className="card">
        <table>
          <thead>
            <tr>
              <th>Erreur moyenne</th>
              <th className="num">
                Cette saison
                <span className={styles.sample}>{`${accuracy.games} matchs`}</span>
              </th>
              <th className="num">
                {elo.backtest.seasons.map(seasonLong).join(" et ")}
                <span className={styles.sample}>{`${elo.backtest.games} matchs`}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.name}>
                <td>{row.name}</td>
                <td className="num">{error(row.now)}</td>
                <td className="num">{error(row.past)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
