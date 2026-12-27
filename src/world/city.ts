import * as THREE from "three";
import { LuAppWindow } from "react-icons/lu";
import { projects } from "../data/projects";
import { stack } from "../data/stack";
import { careerEntries } from "../data/career";
import { CAREER, commitAt, screenAt, HUB } from "./shots";
import { sky } from "./sky";
import { createStreet } from "./street";
import { createTowers } from "./towers";
import { createLandmarks } from "./landmarks";
import { browserBar } from "./editor";
import { icon, logo, paint, slab, tile } from "./draw";
import { fetchImage } from "../utils/fetchFile";

const { lerp, clamp, smoothstep } = THREE.MathUtils;

// The same skyline on every visit.
const random = (seed: number) => {
  const x = Math.sin(seed * 127.1) * 43758.5453;
  return x - Math.floor(x);
};

/** Dubai: towers, streets and landmarks either side of the Water Canal. */
export function createCity(phone: boolean) {
  const group = new THREE.Group();
  group.add(createTowers(phone, random), createLandmarks(phone), createStreet(phone, random));
  return group;
}

/** The career as a git history: one lit line down the avenue, one commit per job. */
export function createBranch() {
  const group = new THREE.Group();
  const nodes = careerEntries.map((_, i) => new THREE.Vector3(...commitAt(i)));
  const first = nodes[0].clone().add(new THREE.Vector3(0, -10, 330));
  const last = nodes[nodes.length - 1].clone().add(new THREE.Vector3(0, 60, -420));
  const main = new THREE.CatmullRomCurve3([first, ...nodes, last], false, "centripetal");
  const light = (color: string) =>
    new THREE.ShaderMaterial({
      uniforms: { uTime: sky.uTime, uColor: { value: new THREE.Color(color) } },
      vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
      fragmentShader: /* glsl */ `
        #include <common>
        uniform float uTime; uniform vec3 uColor; varying vec2 vUv;
        void main() {
          float pulse = pow(.5 + .5 * sin(vUv.x * 60. - uTime * 2.6), 14.);
          gl_FragColor = vec4(uColor * (1.1 + pulse * 5.) + pulse * .6, 1.);
          #include <tonemapping_fragment>
        }`,
    });
  group.add(new THREE.Mesh(new THREE.TubeGeometry(main, 500, 1.1, 12), light("#5fd0de")));
  // Side branches leave one commit and merge at the next.
  for (let i = 0; i < nodes.length - 1; i++) {
    const [a, b] = [nodes[i], nodes[i + 1]];
    const out = new THREE.Vector3(i % 2 ? 34 : -34, 12, 0);
    const branch = new THREE.CatmullRomCurve3([a, a.clone().lerp(b, 0.3).add(out), a.clone().lerp(b, 0.7).add(out), b], false, "centripetal");
    group.add(new THREE.Mesh(new THREE.TubeGeometry(branch, 90, 0.7, 10), light("#ff7a4d")));
  }
  const cards = nodes.map((at, i) => {
    const node = new THREE.Group();
    node.position.copy(at);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(4.6, 32, 20), new THREE.MeshBasicMaterial({ color: "#f3f7f6", fog: false, toneMapped: false }));
    const ring = new THREE.Mesh(new THREE.TorusGeometry(7.6, 0.6, 14, 64), new THREE.MeshBasicMaterial({ color: "#5fd0de", fog: false, toneMapped: false }));
    const map = paint(512, 512, async (c) => {
      c.fillStyle = "#fff";
      c.fillRect(0, 0, 512, 512);
      const { logo: src } = careerEntries[i];
      // Freelance work, or a logo that failed to load.
      const plain = () => icon(c, LuAppWindow, "#0b2028", 116, 116, 280);
      await (src ? logo(c, src, 400).catch(plain) : plain());
    });
    const card = slab(32, 32, 3, 5, map, "#5fd0de");
    card.position.y = 30;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 11, 8), ring.material);
    stem.position.y = 9.5;
    node.add(ball, ring, stem, card);
    group.add(node);
    return card;
  });
  const update = (t: number, time: number) =>
    cards.forEach((card, i) => {
      card.rotation.y = Math.sin(time * 0.5 + i) * 0.14;
      // Each sign opens as the camera arrives, so none hides behind another.
      card.scale.setScalar(Math.max(0.001, 1 - smoothstep(Math.abs(t - CAREER - i), 0.4, 0.8)));
    });
  return { group, update };
}

/** The projects: seven screens that rise above the avenue as the camera reaches them. */
export function createScreens() {
  const group = new THREE.Group();
  const [w, h] = [66, 47.5];
  const steel = new THREE.MeshBasicMaterial({ color: "#16252b" });
  const panels = projects.map((project, j) => {
    const [x, y, z] = screenAt(j);
    let picture: HTMLImageElement | undefined;
    const draw = (c: CanvasRenderingContext2D) => {
      c.fillStyle = "#0b2028";
      c.fillRect(0, 0, 1200, 864);
      browserBar(c, 1200, 64, project.link.replace("https://", ""));
      if (picture) c.drawImage(picture, 0, 64, 1200, 800);
    };
    const map = paint(1200, 864, draw);
    const holder = new THREE.Group();
    holder.position.set(x, y, z);
    holder.rotation.y = -Math.sign(x) * 0.26;
    const frame = slab(w + 1.6, h + 1.6, 2, 1.8, new THREE.Texture(), "#2b444c");
    (frame.children[1] as THREE.Mesh).material = steel;
    const screen = slab(w, h, 0.4, 1.2, map, "#0b2028");
    screen.position.z = 0.6;
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.9, 120, 20), steel);
    mast.position.set(0, -h / 2 - 60, -1);
    holder.add(frame, screen, mast);
    group.add(holder);
    const load = () =>
      fetchImage(project.image)
        .then((image) => {
          picture = image;
          draw((map.image as HTMLCanvasElement).getContext("2d")!);
          map.needsUpdate = true;
        })
        .catch(() => undefined); // The screen stays up without its picture.
    return { holder, y, load };
  });
  // Only one screen is ever up beside the text.
  const setFocus = (work: number) =>
    panels.forEach(({ holder, y }, j) => {
      const away = smoothstep(j - work, 0.12, 0.92);
      holder.visible = away < 1 && work - j < 1.2;
      holder.position.y = y - away * 118;
    });
  // Called once the character is in, so the pictures do not slow him down.
  const load = () => panels.forEach((panel) => panel.load());
  return { group, setFocus, load };
}

/** Every tool in orbit over the city: an inner ring of five, an outer ring of ten. */
export function createOrbit() {
  const group = new THREE.Group();
  group.position.copy(HUB);
  const INNER = 5;
  const logos = stack.map((name) => {
    const logo = tile(name);
    group.add(logo);
    return logo;
  });
  const rings = [92, 196].map((radius) => {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(radius, 0.7, 8, 160),
      new THREE.MeshBasicMaterial({ color: "#5fd0de", transparent: true, depthWrite: false, fog: false, toneMapped: false })
    );
    ring.position.z = -4;
    group.add(ring);
    return ring;
  });
  const update = (near: number, time: number) => {
    group.visible = near > 0.01;
    rings.forEach((ring) => (ring.material.opacity = near * 0.45));
    logos.forEach((logo, i) => {
      const inner = i < INNER;
      const angle = inner ? (i / INNER) * Math.PI * 2 + time * 0.05 : ((i - INNER) / (stack.length - INNER)) * Math.PI * 2 - time * 0.03;
      const radius = lerp(0.4, 1, near) * (inner ? 92 : 196);
      logo.position.set(Math.cos(angle) * radius, Math.sin(angle) * radius, 0);
      logo.scale.setScalar(Math.max(0.001, clamp(near * 2 - i * 0.05, 0, 1) * 17));
    });
  };
  return { group, update };
}
