import type { SVGProps } from "react";
import { LOGO } from "./logoPaths";

/** The {S} mark in currentColor, so it inherits whatever colour its context sets. */
const Logo = (props: SVGProps<SVGSVGElement>) => (
  <svg viewBox="58 90 396 332" role="img" aria-label="Shoaib Ahmed logo" {...props}>
    <g fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
      {LOGO.map(([width, d]) => <path key={d} strokeWidth={width} d={d} />)}
    </g>
  </svg>
);

export default Logo;
