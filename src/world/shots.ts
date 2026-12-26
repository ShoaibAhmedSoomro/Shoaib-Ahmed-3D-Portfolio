import * as THREE from "three";

// One number, t, drives everything: camera, clock, sky. t = 4 means "section 4 fills the screen".
// The order must match the [data-shot] sections in the page.
export const CAREER = 4;
export const STACK = 9;
export const WORK = 10;
export const CREDENTIALS = 17;
export const CONTACT = 18;
/** From here the sky is bright and the page switches to dark ink. */
export const DAY = 16.5;

export type SetName = "room" | "hall" | "farm";
type V3 = [number, number, number];
interface Key {
  t: number;
  pos: V3;
  look: V3;
  fov: number;
  /** Lens shift: moves the subject sideways on wide screens (fraction of half the width). */
  shift: number;
}

export const side = (i: number) => (i % 2 ? -1 : 1);
export const turbineAt = (i: number): V3 => [side(i) * 78, 0, -420 - i * 300];
export const screenAt = (j: number): V3 => [side(j) * 47, 27, -2420 - j * 150];
export const SKY_CENTRE = new THREE.Vector3(0, 560, -2560);

const k = (t: number, pos: V3, look: V3, fov = 40, shift = 0): Key => ({ t, pos, look, fov, shift });

const sets: { set: SetName; keys: Key[] }[] = [
  {
    set: "room",
    keys: [
      k(0, [0, 13.7, 18.5], [0, 12.9, 0], 30, 0.4),
      k(0.5, [11, 14.6, 17], [0, 12.2, 0], 32, 0.4),
      k(1, [21, 16.5, 11], [0, 10.6, 1], 34, 0.42),
      k(1.28, [9.5, 16.2, -7.5], [0, 12, 4], 36, 0),
      k(1.5, [0, 11.75, 3], [0, 11.7, 5], 34, 0),
    ],
  },
  {
    set: "hall",
    keys: [
      k(1.5, [0, 12, 30], [0, 11.5, -120], 62),
      k(2, [2.5, 11, -110], [-3, 10.5, -260], 50),
      k(3, [-2.5, 10, -330], [3, 11, -480], 50),
      k(3.5, [0, 11, -700], [0, 11, -820], 66),
    ],
  },
  {
    set: "farm",
    keys: [
      k(3.5, [0, 12, -40], [0, 70, -420], 52),
      ...[0, 1, 2, 3, 4].map((i) => {
        const [x, , z] = turbineAt(i);
        return k(CAREER + i, [-side(i) * 14, 44 + i * 9, z + 235], [x * 0.5, 96, z], 42, side(i) * 0.24);
      }),
      k(8.5, [0, 150, -1700], [0, 330, -2100], 46),
      k(STACK, [0, 200, -1860], SKY_CENTRE.toArray() as V3, 44, 0.36),
      k(9.5, [0, 96, -2130], [0, 40, -2500], 46),
      ...[0, 1, 2, 3, 4, 5, 6].map((j) => {
        const [x, y, z] = screenAt(j);
        return k(WORK + j, [-side(j) * 5, 25, z + 112], [x * 0.55, y - 2, z], 42, side(j) * 0.14);
      }),
      k(CREDENTIALS, [0, 34, -3420], [0, 66, -4300], 46),
      k(17.5, [0, 70, -3700], [0, 90, -4600], 40),
    ],
  },
  {
    set: "room",
    keys: [k(17.5, [0, 24, 175], [0, 17, 0], 34, 0.3), k(CONTACT, [0, 14.4, 46], [0, 11.6, 0], 30, 0.36)],
  },
];

const curves = sets.map(({ keys }) => ({
  pos: new THREE.CatmullRomCurve3(keys.map((key) => new THREE.Vector3(...key.pos)), false, "centripetal"),
  look: new THREE.CatmullRomCurve3(keys.map((key) => new THREE.Vector3(...key.look)), false, "centripetal"),
}));

/** Where the picture cuts from one set to the next. */
export const CUTS = [1.5, 3.5, 17.5];

export interface Shot {
  set: SetName;
  pos: THREE.Vector3;
  look: THREE.Vector3;
  fov: number;
  shift: number;
}

export function shotAt(t: number, out: Shot): Shot {
  let s = 0;
  while (s < CUTS.length && t >= CUTS[s]) s++;
  const { keys, set } = sets[s];
  let i = 0;
  while (i < keys.length - 2 && t > keys[i + 1].t) i++;
  const f = THREE.MathUtils.clamp((t - keys[i].t) / (keys[i + 1].t - keys[i].t), 0, 1);
  // getPoint spaces its parameter evenly over the keys, so key i sits at i / (n - 1).
  const u = (i + f) / (keys.length - 1);
  curves[s].pos.getPoint(u, out.pos);
  curves[s].look.getPoint(u, out.look);
  out.set = set;
  out.fov = THREE.MathUtils.lerp(keys[i].fov, keys[i + 1].fov, f);
  out.shift = THREE.MathUtils.lerp(keys[i].shift, keys[i + 1].shift, f);
  return out;
}

const HOURS: [number, number][] = [
  [0, 21.67], [1, 22.4], [2, 23.6], [3, 24.8], [4, 25.4], [8, 27.4], [9, 28], [10, 28.5], [16, 29.75], [17, 30.05], [18, 30.6],
];

/** The clock: hours since midnight, so 30.6 is 06:36 the next morning. */
export function hourAt(t: number) {
  let i = 0;
  while (i < HOURS.length - 2 && t > HOURS[i + 1][0]) i++;
  const [t0, h0] = HOURS[i];
  const [t1, h1] = HOURS[i + 1];
  return THREE.MathUtils.lerp(h0, h1, THREE.MathUtils.clamp((t - t0) / (t1 - t0), 0, 1));
}

export const clockText = (hour: number) => {
  const minutes = Math.floor((hour % 24) * 60);
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
};

/** Reads t from the page: it rests while a section is on screen and eases across the gaps. */
export function readScroll(sections: HTMLElement[]) {
  const vh = window.innerHeight;
  let previous = 0;
  for (let i = 0; i < sections.length; i++) {
    const { top, height } = sections[i].getBoundingClientRect();
    const spare = height - vh;
    const start = spare > 0 ? top : top + spare / 2;
    if (start > 0) {
      if (i === 0) return 0;
      const f = THREE.MathUtils.clamp(-previous / (start - previous), 0, 1);
      return i - 1 + f * f * (3 - 2 * f);
    }
    previous = spare > 0 ? top + spare : start;
    if (previous >= 0) return i;
  }
  return sections.length - 1;
}
