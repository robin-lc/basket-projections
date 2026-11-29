// The MathML Core elements the site uses: @types/react declares HTML and SVG only.
import "react";

type MathMLProps = React.HTMLAttributes<MathMLElement>;

declare module "react" {
  namespace JSX {
    interface IntrinsicElements {
      math: MathMLProps & { display?: "block" | "inline" };
      mrow: MathMLProps;
      mi: MathMLProps & { mathvariant?: "normal" };
      mn: MathMLProps;
      mo: MathMLProps & { stretchy?: "true" | "false"; lspace?: string; rspace?: string };
      mtext: MathMLProps;
      mfrac: MathMLProps;
      msub: MathMLProps;
      msup: MathMLProps;
      msqrt: MathMLProps;
      mspace: MathMLProps & { width?: string };
    }
  }
}
