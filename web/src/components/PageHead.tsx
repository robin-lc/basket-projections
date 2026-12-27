import { useId } from "react";
import type { ReactNode } from "react";
import styles from "./PageHead.module.css";

interface Props {
  title: string;
  /** Explanations of the page, behind an ⓘ next to the title. */
  info?: ReactNode;
  /** A short figure next to the title ("283 joueurs"). */
  meta?: ReactNode;
  /** Kept under the menu while the page scrolls: for the controls the whole page depends on (journée). */
  sticky?: boolean;
  /** Controls, on the right of the title. */
  children?: ReactNode;
}

/** The title row of a page: title, ⓘ and figure on the left, the page's controls on the right. */
export function PageHead({ title, info, meta, sticky = false, children }: Props) {
  const infoId = useId();
  return (
    <header className={`${styles.head} ${sticky ? styles.sticky : ""}`}>
      <div className={styles.title}>
        <h1>{title}</h1>
        {info !== undefined && (
          <>
            <button
              type="button"
              className={styles.infoButton}
              popoverTarget={infoId}
              aria-label="Explications"
            >
              i
            </button>
            <div id={infoId} popover="auto" className={styles.info}>
              {info}
            </div>
          </>
        )}
        {meta !== undefined && <span className={styles.meta}>{meta}</span>}
      </div>
      {children !== undefined && <div className={styles.controls}>{children}</div>}
    </header>
  );
}
