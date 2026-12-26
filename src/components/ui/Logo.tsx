import type { CSSProperties, SVGProps } from "react";
import { LOGO, LOGO_BOX } from "./logoPaths";

/** The folded S. Its facets darken with the page when the sun comes up (see .facet in index.css). */
const Logo = (props: SVGProps<SVGSVGElement>) => (
  <svg viewBox={LOGO_BOX.join(" ")} role="img" aria-label="Shoaib Ahmed logo" {...props}>
    <defs>
      {LOGO.map(({ x, night, day }, i) => (
        <linearGradient key={i} id={`facet-${i}`} gradientUnits="userSpaceOnUse" x1={x[0]} x2={x[1]} y1="0" y2="0">
          {night.map((color, k) => (
            <stop key={k} className="facet" offset={k} style={{ "--night-side": color, "--day-side": day[k] } as CSSProperties} />
          ))}
        </linearGradient>
      ))}
    </defs>
    {LOGO.map(({ d }, i) => <path key={d} fill={`url(#facet-${i})`} d={d} />)}
  </svg>
);

export default Logo;
