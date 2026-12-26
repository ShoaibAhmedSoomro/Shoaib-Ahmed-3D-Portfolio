import * as THREE from "three";
import type { IconType } from "react-icons";
import { LuActivity, LuAppWindow, LuBot, LuCodeXml, LuShieldCheck } from "react-icons/lu";
import { projects } from "../data/projects";
import { stack } from "../data/stack";
import { careerEntries } from "../data/career";
import { CAREER, commitAt, screenAt, HUB } from "./shots";
import { sky, skyLight } from "./sky";
import { browserBar } from "./editor";
import { icon, paint, slab, tile } from "./draw";

const { lerp, clamp, smoothstep } = THREE.MathUtils;

// The same skyline on every visit.
const random = (seed: number) => {
  const x = Math.sin(seed * 127.1) * 43758.5453;
  return x - Math.floor(x);
};

/** Streets and towers either side of one long avenue. */
export function createCity() {
  const group = new THREE.Group();
  const towers: [x: number, z: number, w: number, d: number, h: number][] = [];
  for (let row = 0; row < 86; row++)
    for (let col = 0; col < 15; col++)
      for (const s of [-1, 1]) {
        const seed = row * 31 + col * 7 + (s > 0 ? 3000 : 0);
        if (row % 6 === 5 || random(seed + 0.7) < 0.06) continue; // cross streets and gaps
        const near = col === 0 ? 0.45 : 1;
        const downtown = 1 + 1.5 * smoothstep(row, 62, 84) * (1 - Math.min(1, col / 13));
        const h = (26 + random(seed) ** 2.6 * 200) * near * downtown;
        towers.push([s * (104 + col * 66 + random(seed + 1) * 10), 60 - row * 62, 38 + random(seed + 2) * 16, 36 + random(seed + 3) * 14, h]);
      }
  const mesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0),
    new THREE.ShaderMaterial({
      uniforms: { ...sky, uLight: { value: skyLight } },
      vertexShader: /* glsl */ `
        varying vec3 vUnit, vSide, vEye; flat varying vec3 vSize; flat varying float vId;
        void main() {
          vSize = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
          vUnit = position * vSize; vSide = normal; vId = float(gl_InstanceID);
          vec4 mv = modelViewMatrix * instanceMatrix * vec4(position, 1.);
          vEye = mv.xyz;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uTop, uMid, uHorizon, uSun, uLight; uniform float uNight;
        varying vec3 vUnit, vSide, vEye; flat varying vec3 vSize; flat varying float vId;
        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        void main() {
          float id = hash(vec2(vId, 4.)), roof = step(.5, vSide.y);
          vec3 wall = mix(vec3(.05, .075, .085), vec3(.085, .08, .078), id);
          float facing = .55 + .45 * max(dot(vSide, normalize(uSun + vec3(0., .35, .4))), 0.) + .15 * abs(vSide.x);
          vec3 c = wall * (uLight * facing * mix(2.4, 1., uNight) + .12);
          // Windows, laid out from the centre so both edges of every wall match.
          float across = abs(vSide.x) > .5 ? vUnit.z : vUnit.x;
          float span = abs(vSide.x) > .5 ? vSize.z : vSize.x;
          vec2 size = vec2(span / floor(span / 3.6), vSize.y / floor(vSize.y / 4.2));
          vec2 g = vec2(across + span * .5, vUnit.y) / size, f = fract(g), cell = floor(g);
          vec2 e = fwidth(g);
          float sharp = 1. - smoothstep(.25, .8, max(e.x, e.y));
          float glass = smoothstep(.16 - e.x, .16 + e.x, f.x) * smoothstep(.84 + e.x, .84 - e.x, f.x)
                      * smoothstep(.22 - e.y, .22 + e.y, f.y) * smoothstep(.8 + e.y, .8 - e.y, f.y);
          float face = floor(dot(vSide, vec3(1., 2., 3.)) + 4.5);
          float r = hash(cell + vec2(vId * 3.1, face * 17.)), fill = .16 + .3 * hash(vec2(vId, 9.));
          float lit = step(1. - fill, r);
          vec3 lamp = mix(vec3(1., .66, .34), vec3(.62, .88, 1.), step(.72, hash(cell * 1.7 + vId)));
          vec3 pane = mix(uMid * .22, uHorizon * .55, (1. - uNight) * (.4 + .6 * id));
          float at = mix(.41, glass, sharp);
          c = mix(c, pane, at * (1. - roof) * .8);
          c += lamp * mix(fill, lit * (.5 + .5 * hash(cell + 3.)), sharp) * at * (1. - roof) * mix(.12, .85, uNight);
          c = mix(c, uHorizon * .1 + .008, roof);
          float dist = length(vEye);
          c = mix(c, mix(uHorizon, uMid, .3), smoothstep(250., 3300., dist) * .97);
          gl_FragColor = vec4(c, 1.);
          #include <colorspace_fragment>
        }`,
    }),
    towers.length
  );
  const m = new THREE.Matrix4();
  towers.forEach(([x, z, w, d, h], i) => mesh.setMatrixAt(i, m.makeScale(w, h, d).setPosition(x, 0, z)));
  mesh.frustumCulled = false;

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(9000, 9000).rotateX(-Math.PI / 2),
    new THREE.ShaderMaterial({
      uniforms: sky,
      vertexShader: /* glsl */ `
        varying vec2 vAt; varying float vDist;
        void main() { vAt = position.xz; vec4 mv = modelViewMatrix * vec4(position, 1.); vDist = length(mv.xyz); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uMid, uHorizon; uniform float uNight, uTime;
        varying vec2 vAt; varying float vDist;
        float hash(float n) { return fract(sin(n * 91.7) * 43758.5453); }
        void main() {
          vec3 c = vec3(.012, .02, .024) + uHorizon * .05;
          float road = smoothstep(47., 45., abs(vAt.x));
          c = mix(c, vec3(.018, .026, .03) + uHorizon * .035, road);
          // Six lanes: headlights come towards us on the left, tail lights leave on the right.
          float lane = floor(vAt.x / 14.), x = fract(vAt.x / 14.) - .5, dir = vAt.x < 0. ? 1. : -1.;
          float run = vAt.y - dir * uTime * (34. + hash(lane) * 16.), slot = floor(run / 46.);
          float z = fract(run / 46.) - .5, car = step(.42, hash(slot + lane * 37.));
          float blur = fwidth(vAt.x / 14.) * .5;
          float beam = exp(-pow(abs(abs(x) - .13) / (.045 + blur), 2.)) * exp(-pow(z / .075, 2.));
          c += (dir > 0. ? vec3(1., .9, .72) : vec3(1., .13, .06)) * beam * car * road * mix(.35, 1., uNight);
          float line = step(.47, abs(x)) * step(.5, fract(vAt.y / 16.)) * (1. - smoothstep(200., 700., vDist));
          c += vec3(.12, .15, .15) * line * road;
          c += vec3(1., .62, .3) * exp(-abs(abs(vAt.x) - 56.) * .16) * pow(.5 + .5 * cos(vAt.y * .125), 10.) * .3 * uNight; // street lamps
          c = mix(c, mix(uHorizon, uMid, .3), smoothstep(250., 3300., vDist) * .97);
          gl_FragColor = vec4(c, 1.);
          #include <colorspace_fragment>
        }`,
    })
  );
  group.add(mesh, ground);
  return group;
}

const JOB_ICONS: IconType[] = [LuBot, LuAppWindow, LuCodeXml, LuActivity, LuShieldCheck];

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
        uniform float uTime; uniform vec3 uColor; varying vec2 vUv;
        void main() {
          float pulse = pow(.5 + .5 * sin(vUv.x * 60. - uTime * 2.6), 14.);
          gl_FragColor = vec4(uColor * (.62 + pulse * .7) + pulse * .25, 1.);
          #include <colorspace_fragment>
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
      c.fillStyle = "#0b2028";
      c.fillRect(0, 0, 512, 512);
      await icon(c, JOB_ICONS[i], "#f3f7f6", 116, 116, 280);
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
export function createScreens(loader: THREE.ImageLoader) {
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
      loader.load(project.image, (image) => {
        picture = image;
        draw((map.image as HTMLCanvasElement).getContext("2d")!);
        map.needsUpdate = true;
      });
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
