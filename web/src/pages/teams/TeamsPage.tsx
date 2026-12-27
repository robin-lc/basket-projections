import { useCallback, useMemo } from "react";
import { useLocation, useNavigate, useParams, useSearchParams } from "react-router";
import { clubPage, pageUrl, seasonPath } from "../../app/paths";
import { clubPageMeta, leaguePageMeta } from "../../app/seo";
import { useLeagueData } from "../../app/useLeagueData";
import { DocumentHead } from "../../components/DocumentHead";
import { PageHead } from "../../components/PageHead";
import { TooltipProvider } from "../../components/Tooltip";
import { DataError, UnknownClubError } from "../../data/api";
import { teamFromParam } from "../../lib/text";
import { Fixtures } from "./Fixtures";
import { JourneeBar } from "./JourneeBar";
import { ranksAt, snapshotAt, teamsAt, zoneLabels } from "./model";
import type { TeamInfo } from "./model";
import { revealOnPhone } from "./reveal";
import { Scatter } from "./Scatter";
import { Standings } from "./Standings";
import { TeamSheet } from "./TeamSheet";
import styles from "./TeamsPage.module.css";

/** Integer search param within [0, max], else `fallback`. */
function intParam(value: string | null, max: number, fallback: number): number {
  const n = value === null ? NaN : Number(value);
  return Number.isInteger(n) && n >= 0 && n <= max ? n : fallback;
}

/** Équipes: projected standings, next games, team profiles and the sheet of a club (/equipe/<club>), at any
 * journée (?j=). */
export function TeamsPage() {
  const { league, season, teams: file } = useLeagueData();
  const [params, setParams] = useSearchParams();
  const { club } = useParams();
  const { search } = useLocation();
  const navigate = useNavigate();
  const last = file.history.length - 1;
  const journee = intParam(params.get("j"), last, last);
  const clubTeam = teamFromParam(file.teams, club ?? null);
  if (club !== undefined && !clubTeam) throw new UnknownClubError(`Club inconnu : ${club}`);
  const selected = (clubTeam ?? file.teams[0])?.id ?? 0;

  const teams = useMemo(() => teamsAt(file, journee), [file, journee]);
  const previousRanks = useMemo(
    () => (journee > 0 ? ranksAt(file, journee - 1) : null),
    [file, journee],
  );
  const zoneLabel = zoneLabels(file.zones, league.labels);
  const byId = useCallback(
    (id: number): TeamInfo => {
      const t = file.teams.find((x) => x.id === id);
      if (!t) throw new DataError(`équipe ${id} inconnue`);
      return t;
    },
    [file],
  );

  const onJournee = useCallback(
    (j: number) => {
      setParams(
        (p) => {
          const next = new URLSearchParams(p);
          next.set("j", String(j));
          return next;
        },
        { replace: true, preventScrollReset: true },
      );
    },
    [setParams],
  );
  const teamHref = useCallback(
    (id: number) => `${pageUrl(seasonPath(league, season), clubPage(byId(id).name))}${search}`,
    [byId, league, season, search],
  );
  const onSelect = useCallback(
    (id: number) => {
      void navigate(teamHref(id), { replace: true, preventScrollReset: true });
      revealOnPhone("fiche");
    },
    [teamHref, navigate],
  );
  const team = teams.find((t) => t.id === selected) ?? teams[0];

  return (
    <TooltipProvider>
      <div className={styles.page}>
        <DocumentHead
          meta={
            clubTeam
              ? clubPageMeta(league, season, clubTeam.name)
              : leaguePageMeta(league, season, "")
          }
        />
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
            teamHref={teamHref}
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
          />
        )}

        <section className={`${styles.grid2} ${styles.afterSheet}`}>
          <Fixtures
            snapshot={snapshotAt(file, journee)}
            latest={journee === last}
            team={byId}
            zoneLabel={zoneLabel}
          />
          <div>
            <h2>Profil des effectifs</h2>
            <p className="note">
              Notes moyennes de la rotation, pondérées par les minutes ; pointillés = médiane des
              équipes. Couleur = force projetée : bleu au-dessus de la moyenne, rouge en dessous,
              plus foncé quand l'écart est grand.
            </p>
            <Scatter teams={teams} selected={selected} onSelect={onSelect} />
          </div>
        </section>
      </div>
    </TooltipProvider>
  );
}
