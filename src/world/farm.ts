import * as THREE from "three";
import { sky } from "./sky";
import { screenAt, turbineAt } from "./shots";
import { WATER_Y } from "./water";
import { projects } from "../data/projects";

const HUB = 132;
const BLADE = 66;
const OVERHANG = 9;

function bladeGeometry() {
  // A tapered, slightly twisted blade pointing up, then copied to 3 angles.
  const parts: THREE.BufferGeometry[] = [];
  for (let b = 0; b < 3; b++) {
    const g = new THREE.BoxGeometry(1, BLADE, 1, 1, 10, 1);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const f = (p.getY(i) + BLADE / 2) / BLADE;
      const chord = f < 0.12 ? THREE.MathUtils.lerp(2.2, 5, f / 0.12) : THREE.MathUtils.lerp(5, 0.7, (f - 0.12) / 0.88);
      const twist = 0.55 * (1 - f);
      const x = p.getX(i) * chord + chord * 0.18;
      const z = p.getZ(i) * chord * 0.24;
      p.setXYZ(i, x * Math.cos(twist) - z * Math.sin(twist), f * BLADE + 1.4, x * Math.sin(twist) + z * Math.cos(twist));
    }
    g.rotateZ((b * Math.PI * 2) / 3);
    parts.push(g);
  }
  const hub = new THREE.SphereGeometry(3.4, 20, 14);
  hub.scale(1, 1, 1.35);
  parts.push(hub);
  return merge(parts);
}

/** Joins indexed geometries that share position + normal. */
export function merge(parts: THREE.BufferGeometry[]) {
  const position: number[] = [];
  const index: number[] = [];
  for (const part of parts) {
    const offset = position.length / 3;
    position.push(...(part.attributes.position.array as Float32Array));
    index.push(...Array.from(part.index!.array, (i) => i + offset));
    part.dispose();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

// Career turbines first, then the rest of the farm. Fixed positions: the same skyline every visit.
const SITES: [number, number, number][] = [
  ...[0, 1, 2, 3, 4].map(turbineAt),
  [-330, 0, -520], [360, 0, -760], [-420, 0, -980], [470, 0, -1240], [-300, 0, -1420], [330, 0, -1640],
  [-620, 0, -700], [690, 0, -1000], [-760, 0, -1350], [620, 0, -1900], [-520, 0, -2150],
  [300, 0, -2720], [-340, 0, -3050], [420, 0, -3420], [-260, 0, -3900], [240, 0, -4180], [-620, 0, -4300], [640, 0, -4500], [60, 0, -4900],
];

export function createFarm() {
  const group = new THREE.Group();
  const paint = new THREE.MeshLambertMaterial({ color: "#c9d6d6", toneMapped: false });
  const tower = new THREE.CylinderGeometry(1.7, 3.6, HUB - WATER_Y, 20, 1, true);
  tower.translate(0, (HUB + WATER_Y) / 2, 0);
  const nacelle = new THREE.BoxGeometry(6, 6.4, 17);
  nacelle.translate(0, HUB, 0);
  const still = new THREE.InstancedMesh(merge([tower, nacelle]), paint, SITES.length);
  const rotors = new THREE.InstancedMesh(bladeGeometry(), paint, SITES.length);
  still.frustumCulled = rotors.frustumCulled = false;
  const beacon = new Float32Array(SITES.length * 3);
  const m = new THREE.Matrix4();
  SITES.forEach(([x, , z], i) => {
    still.setMatrixAt(i, m.makeTranslation(x, 0, z));
    beacon.set([x, HUB + 5.5, z], i * 3);
  });

  // Red aviation lights. On a real farm they all blink together.
  const lights = new THREE.Points(
    new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(beacon, 3)),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uTime: sky.uTime, uNight: sky.uNight, uScale: { value: 1 } },
      vertexShader: /* glsl */ `
        uniform float uScale;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = clamp(uScale * 26. / -mv.z, 7. * uScale / 900., uScale * .16);
        }`,
      fragmentShader: /* glsl */ `
        uniform float uTime, uNight;
        void main() {
          float r = length(gl_PointCoord - .5) * 2.;
          float blink = pow(.5 + .5 * sin(uTime * 2.4), 3.);
          float glow = exp(-r * 5.) * 1.1 + smoothstep(.2, .05, r);
          gl_FragColor = vec4(vec3(1., .2, .1) * glow * smoothstep(1., .5, r) * (.12 + blink) * (.25 + .75 * uNight), 1.);
          #include <colorspace_fragment>
        }`,
    })
  );
  lights.frustumCulled = false;
  group.add(still, rotors, lights);

  const spin = new THREE.Euler();
  const q = new THREE.Quaternion();
  const at = new THREE.Vector3();
  const one = new THREE.Vector3(1, 1, 1);
  const setAngle = (angle: number) => {
    SITES.forEach(([x, , z], i) => {
      q.setFromEuler(spin.set(0, 0, -(angle * (1 + (i % 5) * 0.07) + i * 1.7)));
      rotors.setMatrixAt(i, m.compose(at.set(x, HUB, z + OVERHANG), q, one));
    });
    rotors.instanceMatrix.needsUpdate = true;
  };
  setAngle(0);
  return { group, setAngle, lights };
}

/** The projects: seven screens standing in the water. */
export function createScreens(loader: THREE.ImageLoader) {
  const group = new THREE.Group();
  const [w, h] = [66, 44];
  const steel = new THREE.MeshLambertMaterial({ color: "#1b2a30", toneMapped: false });
  const panels = projects.map((project, j) => {
    const [x, y, z] = screenAt(j);
    const map = new THREE.Texture();
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 8;
    const face = new THREE.MeshBasicMaterial({ map, toneMapped: false });
    const holder = new THREE.Group();
    holder.position.set(x, y, z);
    holder.rotation.y = -Math.sign(x) * 0.3;
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(w, h), face);
    screen.position.z = 0.85;
    const back = new THREE.Mesh(new THREE.BoxGeometry(w + 1.6, h + 1.6, 1.6), steel);
    holder.add(screen, back);
    for (const s of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(1.4, 40, 1.4), steel);
      leg.position.set(s * w * 0.32, -h / 2 - 18, -0.6);
      holder.add(leg);
    }
    group.add(holder);
    return { face, holder, y, map, image: project.image };
  });
  // Each screen surfaces from the water as the camera reaches it, so only one is ever up beside the text.
  const setFocus = (work: number) =>
    panels.forEach(({ face, holder, y }, j) => {
      const away = THREE.MathUtils.smoothstep(j - work, 0.12, 0.92);
      holder.visible = away < 1 && work - j < 1.2;
      holder.position.y = y - away * 62;
      face.color.setScalar(1 - away * 0.8);
    });
  // Called once the character is in, so the pictures do not slow him down.
  const load = () =>
    panels.forEach(({ map, image }) =>
      loader.load(image, (picture) => {
        map.image = picture;
        map.needsUpdate = true;
      })
    );
  return { group, setFocus, load };
}
