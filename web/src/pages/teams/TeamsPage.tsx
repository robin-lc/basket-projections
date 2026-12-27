import { useCallback, useMemo } from "react";
import { useLocation, useNavigate, useParams } from "react-router";
import { clubPage, pageUrl, seasonPath } from "../../app/paths";
import { clubPageMeta, leaguePageMeta } from "../../app/seo";
import { useJournee } from "../../app/useJournee";
import { useLeagueData } from "../../app/useLeagueData";
import { DocumentHead } from "../../components/DocumentHead";
import { PageHead } from "../../components/PageHead";
import { TooltipProvider } from "../../components/Tooltip";
import { DataError, UnknownClubError } from "../../data/api";
import { payrollsOf } from "../../data/payroll";
import { teamFromParam } from "../../lib/text";
import { JourneeBar } from "./JourneeBar";
import { ranksAt, teamsAt, zoneLabels } from "./model";
import type { TeamInfo } from "./model";
import { revealOnPhone } from "./reveal";
import { Scatter } from "./Scatter";
import { Standings } from "./Standings";
import { TeamSheet } from "./TeamSheet";
import styles from "./TeamsPage.module.css";

/** Équipes: projected standings, team profiles and the sheet of a club (/equipe/<club>), at any
 * journée (?j=). */
export function TeamsPage() {
  const { league, season, teams: file } = useLeagueData();
  const { club } = useParams();
  const { search } = useLocation();
  const navigate = useNavigate();
  const [journee, setJournee] = useJournee(file.history.length - 1);
  const clubTeam = teamFromParam(file.teams, club ?? null);
  if (club !== undefined && !clubTeam) throw new UnknownClubError(`Club inconnu : ${club}`);
  const selected = (clubTeam ?? file.teams[0])?.id ?? 0;

  const teams = useMemo(() => teamsAt(file, journee), [file, journee]);
  const previousRanks = useMemo(
    () => (journee > 0 ? ranksAt(file, journee - 1) : null),
    [file, journee],
  );
  const payrolls = payrollsOf(league.key, season);
  const zoneLabel = zoneLabels(file.zones, league.labels);
  const byId = useCallback(
    (id: number): TeamInfo => {
      const t = file.teams.find((x) => x.id === id);
      if (!t) throw new DataError(`équipe ${id} inconnue`);
      return t;
    },
    [file],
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
              {payrolls && (
                <>
                  <p>
                    Masse salariale = joueurs et entraîneurs, en salaires bruts, publiée par la LNB
                    en début de saison. Elle ne compte pas dans les projections.
                  </p>
                  <p>
                    Écart = places entre le classement projeté et le classement des masses
                    salariales. +3 : l'équipe est projetée 3 places plus haut que sa masse
                    salariale, elle surperforme.
                  </p>
                </>
              )}
            </>
          }
        >
          <JourneeBar file={file} journee={journee} onChange={setJournee} />
        </PageHead>

        <section>
          <Standings
            file={file}
            league={league}
            teams={teams}
            previousRanks={previousRanks}
            payrolls={payrolls}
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

        <section className={styles.afterSheet}>
          <h2>Profil des effectifs</h2>
          <p className="note">
            Notes moyennes de la rotation, pondérées par les minutes ; pointillés = médiane des
            équipes. Couleur = force projetée : bleu au-dessus de la moyenne, rouge en dessous, plus
            foncé quand l'écart est grand.
          </p>
          <Scatter teams={teams} selected={selected} onSelect={onSelect} />
        </section>
      </div>
    </TooltipProvider>
  );
}
