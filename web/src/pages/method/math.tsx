/**
 * Formulas of the Méthode page, in MathML (drawn by the browser: stacked fractions, sums, exponents). Variables are
 * French words, upright; single letters (K, N, β, σ) in italics, as MathML does by default.
 */
import type { ReactNode } from "react";
import styles from "./MethodPage.module.css";

/** A formula inside a sentence. */
export const M = ({ children }: { children: ReactNode }) => <math>{children}</math>;

/**
 * A formula on its own line, in a box; `note` is a short remark under it. With `lhs`, the right-hand side moves under
 * "lhs =" when the line is too long for the screen (phones), instead of making the box scroll.
 */
export function Formula({
  lhs,
  rel = "=",
  children,
  note,
}: {
  lhs?: ReactNode;
  rel?: "=" | "≈";
  children: ReactNode;
  note?: ReactNode;
}) {
  return (
    <div className={styles.formula}>
      <div className={styles.formulaLine}>
        {lhs !== undefined && (
          <math>
            {lhs}
            <mo>{rel}</mo>
          </math>
        )}
        <math className={lhs === undefined ? undefined : styles.rhs}>{children}</math>
      </div>
      {note !== undefined && <p className={styles.formulaNote}>{note}</p>}
    </div>
  );
}

/** Several formulas that go together, in one box. */
export const Formulas = ({ children }: { children: ReactNode }) => (
  <div className={styles.formulas}>{children}</div>
);

/** A variable named by words, with its subscript ("stat₄₀", "minutes₂₀₂₆/₂₇"). */
export function V({ children, sub }: { children: string; sub?: string | number }) {
  if (sub === undefined) return <mi>{children}</mi>;
  return (
    <msub>
      <mi>{children}</mi>
      <mn>{sub}</mn>
    </msub>
  );
}

/** Plain text inside a formula. */
export const T = ({ children }: { children: string }) => <mtext>{children}</mtext>;

export const N = ({ children }: { children: string | number }) => <mn>{children}</mn>;

export const O = ({ children }: { children: string }) => <mo>{children}</mo>;

export const Frac = ({ num, den }: { num: ReactNode; den: ReactNode }) => (
  <mfrac>
    <mrow>{num}</mrow>
    <mrow>{den}</mrow>
  </mfrac>
);

/** Parentheses that grow with their content. */
export const P = ({ children }: { children: ReactNode }) => (
  <mrow>
    <mo>(</mo>
    {children}
    <mo>)</mo>
  </mrow>
);

export const Sum = () => <mo>∑</mo>;

export const Sup = ({ base, exp }: { base: ReactNode; exp: ReactNode }) => (
  <msup>
    <mrow>{base}</mrow>
    <mrow>{exp}</mrow>
  </msup>
);

export const Sqrt = ({ children }: { children: ReactNode }) => <msqrt>{children}</msqrt>;
