import { leaguePageMeta } from "../../app/seo";
import { useJournee } from "../../app/useJournee";
import { useLeagueData } from "../../app/useLeagueData";
import { DocumentHead } from "../../components/DocumentHead";
import { PageHead } from "../../components/PageHead";
import { DataError } from "../../data/api";
import type { TeamsFile } from "../../data/schema";
import { JourneeBar } from "../teams/JourneeBar";
import teamsStyles from "../teams/TeamsPage.module.css";
import { GameRow } from "./GameRow";
import { forecastsAt, lastForecastJournee, tally } from "./model";
import type { Tally } from "./model";
import { Reliability } from "./Reliability";
import styles from "./ForecastsPage.module.css";

/** The journée of the games shown, which the picker names rather than the one the forecasts were made after. */
function gamesLabel(journee: number, { played }: Tally, total: number): string {
  const name = `Journée ${journee + 1}`;
  if (played === 0) return `${name} · à venir`;
  return `${name} · ${played < total ? `${played}/${total} matchs joués` : "jouée"}`;
}

function Summary({ score }: { score: Tally }) {
  if (score.played === 0)
    return (
      <p className={styles.summary}>
        Barre : chances de victoire selon le <b>modèle Scout</b> (notes des joueurs). L'<b>Elo</b>{" "}
        ne regarde que les résultats.
      </p>
    );
  return (
    <p className={styles.summary}>
      {"Vainqueurs trouvés : "}
      <b>{`modèle Scout ${score.scout}/${score.played}`}</b>
      {" · "}
      <b>{`Elo ${score.elo}/${score.played}`}</b>
    </p>
  );
}

const teamName = (file: TeamsFile, id: number): string => {
  const team = file.teams.find((t) => t.id === id);
  if (!team) throw new DataError(`équipe ${id} inconnue`);
  return team.name;
};

/** Pronostics: the games after a journée (?j=), forecast by Scout, the model of the projections, and by the Elo. */
export function ForecastsPage() {
  const { league, season, teams: file, elo } = useLeagueData();
  const last = lastForecastJournee(file);
  const [journee, setJournee] = useJournee(last);
  const games = forecastsAt(file, elo, journee);
  const score = tally(games);

  return (
    <div className={teamsStyles.page}>
      <DocumentHead meta={leaguePageMeta(league, season, "pronostics")} />
      <PageHead
        title="Pronostics"
        sticky
        info={
          <>
            <p>
              Chaque journée est pronostiquée avec ce qu'on savait juste après la précédente. La
              barre bleue est du côté du favori.
            </p>
            <p>
              Une fois le match joué : « trouvé » = le modèle Scout et l'Elo avaient le bon favori,
              « surprise » = aucun des deux. Avant : « avis contraire » = l'Elo voit l'autre équipe
              gagner.
            </p>
          </>
        }
      >
        <JourneeBar
          file={file}
          journee={journee}
          last={last}
          label={gamesLabel(journee, score, games.length)}
          onChange={setJournee}
        />
      </PageHead>
      <Summary score={score} />
      <ul className={styles.games}>
        {games.map((g) => (
          <GameRow
            key={`${g.home}-${g.away}`}
            game={g}
            home={teamName(file, g.home)}
            away={teamName(file, g.away)}
          />
        ))}
      </ul>
      <Reliability file={file} elo={elo} />
    </div>
  );
}
