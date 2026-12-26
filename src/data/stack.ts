import type { IconType } from "react-icons";
import {
  SiExpress, SiGithubactions, SiGooglecloud, SiGreensock, SiJavascript, SiLinux, SiMongodb, SiMysql, SiNextdotjs,
  SiNodedotjs, SiPython, SiReact, SiTailwindcss, SiThreedotjs, SiTypescript,
} from "react-icons/si";

export const stack: [string, IconType][] = [
  ["React", SiReact], ["Node.js", SiNodedotjs], ["Python", SiPython], ["TypeScript", SiTypescript], ["Next.js", SiNextdotjs],
  ["Linux", SiLinux], ["Google Cloud", SiGooglecloud], ["JavaScript", SiJavascript], ["Three.js", SiThreedotjs],
  ["MySQL", SiMysql], ["MongoDB", SiMongodb], ["Express", SiExpress], ["GSAP", SiGreensock], ["Tailwind CSS", SiTailwindcss],
  ["GitHub Actions", SiGithubactions],
];
