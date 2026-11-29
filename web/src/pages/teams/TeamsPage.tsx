import { useCallback, useMemo } from "react";
import { useSearchParams } from "react-router";
import { useLeagueData } from "../../app/useLeagueData";
import { PageHead } from "../../components/PageHead";
import { TooltipProvider } from "../../components/Tooltip";
import { DataError } from "../../data/api";
import { Fixtures } from "./Fixtures";
import { JourneeBar } from "./JourneeBar";
import { ranksAt, snapshotAt, teamsAt, zoneLabels } from "./model";
import type { TeamInfo } from "./model";
import { Scatter } from "./Scatter";
import { Standings } from "./Standings";
import { TeamSheet } from "./TeamSheet";
import styles from "./TeamsPage.module.css";

/** Integer search param within [0, max], else `fallback`. */
function intParam(value: string | null, max: number, fallback: number): number {
  const n = value === null ? NaN : Number(value);
  return Number.isInteger(n) && n >= 0 && n <= max ? n : fallback;
}

/** Équipes: projected standings, next games, team profiles and the team sheet, at any journée (?j=, ?equipe=). */
export function TeamsPage() {
  const { league, teams: file } = useLeagueData();
  const [params, setParams] = useSearchParams();
  const last = file.history.length - 1;
  const journee = intParam(params.get("j"), last, last);
  const requested = Number(params.get("equipe"));
  const selected = file.teams.some((t) => t.id === requested) ? requested : (file.teams[0]?.id ?? 0);

  const teams = useMemo(() => teamsAt(file, journee), [file, journee]);
  const previousRanks = useMemo(() => (journee > 0 ? ranksAt(file, journee - 1) : null), [file, journee]);
  const zoneLabel = zoneLabels(file.zones, league.labels);
  const byId = useCallback(
    (id: number): TeamInfo => {
      const t = file.teams.find((x) => x.id === id);
      if (!t) throw new DataError(`équipe ${id} inconnue`);
      return t;
    },
    [file],
  );

  const update = useCallback(
    (key: "j" | "equipe", value: number) => {
      setParams(
        (p) => {
          const next = new URLSearchParams(p);
          next.set(key, String(value));
          return next;
        },
        { replace: true, preventScrollReset: true },
      );
    },
    [setParams],
  );
  const onJournee = useCallback(
    (j: number) => {
      update("j", j);
    },
    [update],
  );
  const onSelect = useCallback(
    (id: number) => {
      update("equipe", id);
    },
    [update],
  );
  const team = teams.find((t) => t.id === selected) ?? teams[0];

  return (
    <TooltipProvider>
      <div className={styles.page}>
        <title>{`Projections ${league.name}`}</title>
        <PageHead
          title="Classement projeté en fin de saison"
          sticky
          info={
            <>
              <p>Force = écart au Game Score par match moyen de la ligue (points de GS).</p>
              <p>Calendrier = force moyenne des adversaires restants (+ = plus dur).</p>
            </>
          }
        >
          <JourneeBar file={file} journee={journee} onChange={onJournee} />
        </PageHead>

        <section>
          <Standings
            file={file}
            league={league}
            teams={teams}
            previousRanks={previousRanks}
            selected={selected}
            onSelect={onSelect}
          />
        </section>

        {team && (
          <TeamSheet
            file={file}
            league={league}
            teams={teams}
            team={team}
            journee={journee}
            byId={byId}
            zoneLabel={zoneLabel}
            onSelect={onSelect}
          />
        )}

        <section className={`${styles.grid2} ${styles.afterSheet}`}>
          <Fixtures snapshot={snapshotAt(file, journee)} latest={journee === last} team={byId} zoneLabel={zoneLabel} />
          <div>
            <h2>Profil des effectifs</h2>
            <p className="note">
              Notes moyennes de la rotation, pondérées par les minutes ; pointillés = médiane des équipes. Couleur =
              force projetée : bleu au-dessus de la moyenne, rouge en dessous, plus foncé quand l'écart est grand.
            </p>
            <Scatter teams={teams} selected={selected} onSelect={onSelect} />
          </div>
        </section>
      </div>
    </TooltipProvider>
  );
}
