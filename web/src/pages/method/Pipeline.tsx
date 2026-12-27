import type { ReactNode } from "react";
import styles from "./MethodPage.module.css";

interface Step {
  title: string;
  detail: ReactNode;
  /** id of the section of the page that explains it */
  section: string;
}

interface Lane {
  title: string;
  steps: readonly Step[];
  /** what the lane starts from, when it is another lane's result */
  from?: string;
  /** what the lane produces, on the site */
  output: string;
}

function lanesOf(sims: number): Lane[] {
  return [
    {
      title: "Les joueurs",
      output: "Résultat : la page Notes, une note de 0 à 100 par joueur.",
      steps: [
        {
          title: "Stats match par match",
          detail: "3 saisons passées et la saison en cours, LNB uniquement",
          section: "donnees",
        },
        {
          title: "Conversion",
          detail: "au niveau de la ligue, et selon l'âge du joueur chaque saison",
          section: "ligues",
        },
        {
          title: "Stats par 40 min estimées",
          detail:
            "moyenne pondérée des saisons, rapprochée de la moyenne du poste quand il y a peu de minutes",
          section: "lissage",
        },
        {
          title: "Notes",
          detail:
            "classement parmi les joueurs de la ligue : globale, tir, création, rebond, défense",
          section: "notes",
        },
      ],
    },
    {
      title: "Les équipes",
      from: "À partir des stats par 40 min de leurs joueurs (étape 3).",
      output:
        "Résultat : la page Projections, le classement final probable et les chances de chaque zone.",
      steps: [
        {
          title: "Force de l'équipe",
          detail:
            "le Game Score par 40 min de ses joueurs disponibles, sur une rotation type de 10",
          section: "force",
        },
        {
          title: "Correction par les résultats",
          detail: "ce que les matchs déjà joués disent de plus que les joueurs",
          section: "resultats",
        },
        {
          title: "Probabilité de victoire",
          detail: "pour chaque match restant, d'après l'écart de force et le terrain",
          section: "victoire",
        },
        {
          title: "Simulation de la saison",
          detail: `${sims.toLocaleString("fr-FR")} fins de saison tirées au sort`,
          section: "simulation",
        },
      ],
    },
  ];
}

/** The chain of computations, from the box scores to the two pages of the site, as two numbered lanes. */
export function Pipeline({ sims }: { sims: number }) {
  const lanes = lanesOf(sims);
  return (
    <div className={styles.pipeline}>
      {lanes.map((lane, i) => (
        <div key={lane.title} className={styles.lane}>
          <h3>{lane.title}</h3>
          {lane.from !== undefined && <p className={styles.from}>{lane.from}</p>}
          <ol>
            {lane.steps.map((step, j) => (
              <li key={step.title}>
                {/* numbered on from one lane to the next */}
                <span className={styles.stepNumber}>
                  {1 + j + lanes.slice(0, i).reduce((count, l) => count + l.steps.length, 0)}
                </span>
                <a href={`#${step.section}`} className={styles.stepTitle}>
                  {step.title}
                </a>
                <span className={styles.stepDetail}>{step.detail}</span>
              </li>
            ))}
          </ol>
          <p className={styles.output}>{lane.output}</p>
        </div>
      ))}
    </div>
  );
}
