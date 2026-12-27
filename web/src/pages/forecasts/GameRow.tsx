import { kickoff } from "../../lib/format";
import { disagree, homeFavourite, seenBy, split } from "./model";
import type { Forecast, SeenBy } from "./model";
import styles from "./ForecastsPage.module.css";

type TeamState = "favourite" | "outsider" | "winner" | "beaten";

const VERDICT: Record<SeenBy, { label: string; badge: string }> = {
  both: { label: "trouvé", badge: "badge ok" },
  model: { label: "modèle seul", badge: "badge" },
  elo: { label: "Elo seul", badge: "badge" },
  none: { label: "surprise", badge: "badge bad" },
};
const CONTRARY = { label: "avis contraire", badge: "badge" };

function Odds({ game }: { game: Forecast }) {
  const model = split(game.p_home);
  const home = homeFavourite(game.p_home);
  return (
    <div className={styles.odds}>
      <span className={home ? styles.favourite : undefined}>{`${model.home} %`}</span>
      <span className={styles.bar} aria-hidden="true">
        <i className={home ? styles.filled : undefined} style={{ flexGrow: model.home }} />
        <i className={home ? undefined : styles.filled} style={{ flexGrow: model.away }} />
      </span>
      <span className={home ? undefined : styles.favourite}>{`${model.away} %`}</span>
    </div>
  );
}

function Team({ name, side, state }: { name: string; side: "home" | "away"; state: TeamState }) {
  return (
    <span className={`${styles[side] ?? ""} ${styles[state] ?? ""}`}>
      {name}
      {state === "winner" && (
        <span className={styles.check} role="img" aria-label="vainqueur">
          ✓
        </span>
      )}
    </span>
  );
}

function teamState(game: Forecast, isHome: boolean): TeamState {
  if (game.home_won !== null) return game.home_won === isHome ? "winner" : "beaten";
  return homeFavourite(game.p_home) === isHome ? "favourite" : "outsider";
}

/** A game: the two teams on each side of their chances, then the Elo and who had the winner right once played. */
export function GameRow({ game, home, away }: { game: Forecast; home: string; away: string }) {
  const seen = seenBy(game);
  const elo = split(game.elo_home);
  const verdict = seen ? VERDICT[seen] : disagree(game) ? CONTRARY : null;
  return (
    <li className={styles.game}>
      <Team name={home} side="home" state={teamState(game, true)} />
      <Odds game={game} />
      <Team name={away} side="away" state={teamState(game, false)} />
      <div className={styles.details}>
        <time className={styles.time} dateTime={game.time}>
          {kickoff(game.time)}
        </time>
        <span className={styles.elo}>{`Elo : ${elo.home} % – ${elo.away} %`}</span>
        {verdict && (
          <span className={styles.verdict}>
            <span className={verdict.badge}>{verdict.label}</span>
          </span>
        )}
      </div>
    </li>
  );
}
