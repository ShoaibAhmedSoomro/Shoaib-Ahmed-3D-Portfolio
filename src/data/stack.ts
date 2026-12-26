import type { IconType } from "react-icons";
import { LuSmartphone } from "react-icons/lu";
import {
  SiExpress, SiGithubactions, SiGooglecloud, SiGsap, SiJavascript, SiLinux, SiMongodb, SiMysql, SiNextdotjs,
  SiNodedotjs, SiOpenapiinitiative, SiPython, SiReact, SiTailwindcss, SiThreedotjs, SiTypescript,
} from "react-icons/si";
import { MicrosoftLogo } from "../components/ui/MicrosoftLogo";

/** Logo and official brand colour of each tool. */
export const tech = {
  JavaScript: [SiJavascript, "#e8c500"],
  TypeScript: [SiTypescript, "#3178c6"],
  React: [SiReact, "#149eca"],
  "Next.js": [SiNextdotjs, "#000000"],
  "Three.js": [SiThreedotjs, "#000000"],
  GSAP: [SiGsap, "#0ae448"],
  "Tailwind CSS": [SiTailwindcss, "#06b6d4"],
  "Responsive UI": [LuSmartphone, "#06232c"],
  "Node.js": [SiNodedotjs, "#5fa04e"],
  Python: [SiPython, "#3776ab"],
  MySQL: [SiMysql, "#4479a1"],
  Linux: [SiLinux, "#111111"],
  "Google Cloud": [SiGooglecloud, "#4285f4"],
  "Microsoft 365": [MicrosoftLogo, ""],
  "CI/CD": [SiGithubactions, "#2088ff"],
  "REST APIs": [SiOpenapiinitiative, "#6ba539"],
  MongoDB: [SiMongodb, "#47a248"],
  Express: [SiExpress, "#000000"],
  "GitHub Actions": [SiGithubactions, "#2088ff"],
} satisfies Record<string, [IconType, string]>;

export type Tech = keyof typeof tech;

export const frontend: Tech[] = ["JavaScript", "TypeScript", "React", "Next.js", "Three.js", "GSAP", "Tailwind CSS", "Responsive UI"];
export const backend: Tech[] = ["REST APIs", "Node.js", "Python", "MySQL", "Linux", "Google Cloud", "CI/CD", "Microsoft 365"];
export const stack: Tech[] = [
  "React", "Node.js", "Python", "TypeScript", "Next.js", "Linux", "Google Cloud", "JavaScript",
  "Three.js", "MySQL", "MongoDB", "Express", "GSAP", "Tailwind CSS", "GitHub Actions",
];
