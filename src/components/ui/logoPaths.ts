/** The folded S: one ribbon in a hexagon. Each facet: path, left and right edge, its two colours by night and by day. */
export const LOGO: { d: string; x: [number, number]; night: [string, string]; day: [string, string] }[] = [
  { d: "M460 138L256 20L256 138L460 256Z", x: [256, 460], night: ["#7fe3ec", "#c8f8f9"], day: ["#1f8296", "#46b3c4"] },
  { d: "M256 20L52 138L52 167L205 167L256 138Z", x: [52, 256], night: ["#1f8ea3", "#7fe3ec"], day: ["#0b3f50", "#1f8296"] },
  { d: "M52 167L52 197L307 345L460 345L460 315L205 167Z", x: [52, 460], night: ["#e6fdfd", "#2b9db2"], day: ["#58bfce", "#176a7d"] },
  { d: "M460 345L307 345L256 374L256 492L460 374Z", x: [256, 460], night: ["#1f8ea3", "#0d4a5d"], day: ["#0d4a5d", "#06232c"] },
  { d: "M256 374L52 256L52 374L256 492Z", x: [52, 256], night: ["#ffb48f", "#ff7a4d"], day: ["#ff9468", "#f05a28"] },
];
/** The box the facets fill: x, y, width, height. */
export const LOGO_BOX = [51, 20, 410, 472] as const;
