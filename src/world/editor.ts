import * as THREE from "three";
import { SiReact, SiTypescript } from "react-icons/si";
import { frontend } from "../data/stack";
import { FONT, icon, paint, slab, tile } from "./draw";

const { smoothstep } = THREE.MathUtils;
const [KEY, NAME, TEXT, TAG, PLAIN, DIM] = ["#ff9a75", "#8fe3f0", "#b8e08a", "#7fb8ff", "#e6efee", "#5d7880"];
type Token = [text: string, color: string];
// The code on the left is what the browser and phone beside it show.
const CODE: Token[][] = [
  [["import", KEY], [" { Button } ", PLAIN], ["from", KEY], [' "./Button"', TEXT], [";", PLAIN]],
  [],
  [["export default function", KEY], [" Hero", NAME], ["() {", PLAIN]],
  [["  return", KEY], [" (", PLAIN]],
  [["    <section", TAG], [" className", NAME], ["=", PLAIN], ['"hero"', TEXT], [">", TAG]],
  [["      <h1>", TAG], ["Shoaib Ahmed", PLAIN], ["</h1>", TAG]],
  [["      <p>", TAG]],
  [["        AI and full-stack developer", PLAIN]],
  [["      </p>", TAG]],
  [["      <Button", TAG], [" href", NAME], ["=", PLAIN], ['"#work"', TEXT], [">", TAG]],
  [["        See my work", PLAIN]],
  [["      </Button>", TAG]],
  [["    </section>", TAG]],
  [["  );", PLAIN]],
  [["}", PLAIN]],
];

const editorPicture = () =>
  paint(1664, 1040, async (c) => {
    c.fillStyle = "#0a1a21";
    c.fillRect(0, 0, 1664, 1040);
    c.fillStyle = "#06131a";
    c.fillRect(0, 0, 1664, 84);
    c.fillRect(0, 84, 330, 956);
    c.fillStyle = "#0a1a21";
    c.fillRect(330, 0, 330, 84);
    c.fillStyle = "#ff7a4d";
    c.fillRect(330, 0, 330, 5);
    ["#ff5f57", "#febc2e", "#28c840"].forEach((color, i) => {
      c.fillStyle = color;
      c.beginPath();
      c.arc(46 + i * 38, 42, 11, 0, 7);
      c.fill();
    });
    c.textBaseline = "middle";
    c.font = `500 28px ${FONT}`;
    c.fillStyle = PLAIN;
    c.fillText("Hero.tsx", 416, 45);
    await icon(c, SiReact, "#61dafb", 364, 26, 34);
    c.fillStyle = DIM;
    c.fillText("src", 40, 136);
    const files: [string, boolean][] = [["App.tsx", false], ["Hero.tsx", true], ["Button.tsx", false], ["Work.tsx", false], ["main.ts", false]];
    for (const [i, [file, open]] of files.entries()) {
      const y = 194 + i * 56;
      if (open) {
        c.fillStyle = "#12303a";
        c.fillRect(0, y - 28, 330, 56);
      }
      await icon(c, file.endsWith("x") ? SiReact : SiTypescript, file.endsWith("x") ? "#61dafb" : "#3178c6", 44, y - 14, 28);
      c.fillStyle = open ? PLAIN : "#9fb5b8";
      c.fillText(file, 90, y + 2);
    }
    c.font = "500 34px Consolas, Menlo, monospace";
    CODE.forEach((line, i) => {
      const y = 146 + i * 57;
      c.fillStyle = DIM;
      c.textAlign = "right";
      c.fillText(String(i + 1), 412, y);
      c.textAlign = "left";
      let x = 450;
      for (const [text, color] of line) {
        c.fillStyle = color;
        c.fillText(text, x, y);
        x += c.measureText(text).width;
      }
    });
  });

/** The page the code describes, at any size. */
function page(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, scale: number, centred: boolean) {
  const sky = c.createLinearGradient(0, y, 0, y + h);
  sky.addColorStop(0, "#0d3a4a");
  sky.addColorStop(0.62, "#d98a6a");
  sky.addColorStop(1, "#ffc98d");
  c.fillStyle = sky;
  c.fillRect(x, y, w, h);
  c.fillStyle = "#08212b";
  for (let i = 0; i * 34 * scale < w; i++) {
    const tall = (50 + ((i * 37) % 90)) * scale;
    c.fillRect(x + i * 34 * scale, y + h - tall, 34.5 * scale, tall);
  }
  c.textAlign = centred ? "center" : "left";
  c.textBaseline = "alphabetic";
  const left = centred ? x + w / 2 : x + 56 * scale;
  c.fillStyle = "#fff";
  c.font = `600 ${74 * scale}px ${FONT}`;
  const lines = centred ? ["Shoaib", "Ahmed"] : ["Shoaib Ahmed"];
  const top = y + h * 0.26;
  lines.forEach((line, i) => c.fillText(line, left, top + i * 72 * scale));
  const after = top + (lines.length - 1) * 72 * scale;
  c.font = `500 ${29 * scale}px ${FONT}`;
  c.fillText("AI and full-stack developer", left, after + 54 * scale);
  const [bw, bh] = [210 * scale, 62 * scale];
  const bx = centred ? left - bw / 2 : left;
  c.fillStyle = "#ff7a4d";
  c.beginPath();
  c.roundRect(bx, after + 90 * scale, bw, bh, 8 * scale);
  c.fill();
  c.fillStyle = "#06232c";
  c.textAlign = "center";
  c.font = `600 ${27 * scale}px ${FONT}`;
  c.fillText("See my work", bx + bw / 2, after + 130 * scale);
}

/** Browser window furniture, shared by the frontend scene and the project screens. */
export function browserBar(c: CanvasRenderingContext2D, w: number, h: number, address: string) {
  c.fillStyle = "#dfe8e7";
  c.fillRect(0, 0, w, h);
  ["#ff5f57", "#febc2e", "#28c840"].forEach((color, i) => {
    c.fillStyle = color;
    c.beginPath();
    c.arc(h * (0.55 + i * 0.5), h / 2, h * 0.15, 0, 7);
    c.fill();
  });
  c.fillStyle = "#fff";
  c.beginPath();
  c.roundRect(h * 2.1, h * 0.18, w - h * 2.7, h * 0.64, h * 0.32);
  c.fill();
  c.fillStyle = "#3b5359";
  c.textAlign = "left";
  c.textBaseline = "middle";
  c.font = `500 ${h * 0.36}px ${FONT}`;
  c.fillText(address, h * 2.5, h * 0.53);
}

/** Inside the monitor: code, and the page it makes on a desktop and a phone. */
export function createEditor() {
  const group = new THREE.Group();
  const grid = new THREE.GridHelper(400, 100, "#1c4a56", "#12323c");
  grid.position.y = -17;
  (grid.material as THREE.Material & { fog: boolean }).fog = false;
  group.add(grid);

  const editor = slab(26, 16.25, 0.5, 0.6, editorPicture(), "#24505c");
  const browser = slab(
    16, 10.6, 0.4, 0.45,
    paint(1280, 848, (c) => {
      page(c, 0, 72, 1280, 776, 1.35, false);
      browserBar(c, 1280, 72, "shoaibahmedsoomro.eu.cc");
    }),
    "#8fb4b8"
  );
  const phone = slab(
    5, 10.2, 0.45, 0.75,
    paint(500, 1020, (c) => {
      c.fillStyle = "#05090b";
      c.fillRect(0, 0, 500, 1020);
      c.save();
      c.beginPath();
      c.roundRect(18, 18, 464, 984, 58);
      c.clip();
      page(c, 18, 18, 464, 984, 1.12, true);
      c.restore();
      c.fillStyle = "#05090b";
      c.beginPath();
      c.roundRect(180, 36, 140, 34, 17);
      c.fill();
    }),
    "#3d5a62"
  );
  const logos = frontend.map(tile);
  group.add(editor, browser, phone, ...logos);

  const update = (t: number, time: number, still: boolean) => {
    // Opens on the code alone, then everything it produces slides out from behind it.
    const out = smoothstep(t, 1.55, 1.95);
    const float = (seed: number) => (still ? 0 : Math.sin(time * 0.7 + seed) * 0.16);
    editor.position.set(-1.6 * out, 3.6 * out + float(0) * out, 0);
    editor.rotation.y = 0.1 * out;
    browser.position.set(6.4 * out, -3.6 * out + float(1), -1.5 + 6 * out);
    browser.rotation.y = -0.12 * out;
    phone.position.set(12.4 * out, -2.2 * out + float(2), -2 + 10 * out);
    phone.rotation.y = -0.2 * out;
    browser.visible = phone.visible = out > 0.01;
    logos.forEach((logo, i) => {
      const arrive = smoothstep(out, 0.25 + i * 0.05, 0.6 + i * 0.05);
      logo.visible = arrive > 0.01;
      logo.scale.setScalar(0.76 * arrive);
      logo.position.set(-13.2 + i * 3.62, -11.4 + float(i) * 0.6, 3);
      logo.rotation.y = (1 - arrive) * -1.4;
    });
  };
  return { group, update };
}
