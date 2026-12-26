import * as THREE from "three";

/** Where the logo wall stands in the server room. */
export const WALL_Z = -300;

// One number, t, drives everything: camera, clock, sky. t = 4 means "section 4 fills the screen".
// The order must match the [data-shot] sections in the page.
export const CAREER = 4;
export const STACK = 9;
export const WORK = 10;
export const CREDENTIALS = 17;
export const CONTACT = 18;
/** From here the sky is bright and the page switches to dark ink. */
export const DAY = 16.5;

export type SetName = "room" | "editor" | "hall" | "city";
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
/** Height of the office above the street. */
export const FLOOR = 150;
export const commitAt = (i: number): V3 => [side(i) * 16, 74 + i * 7, -330 - i * 270];
export const screenAt = (j: number): V3 => [side(j) * 42, 74, -2560 - j * 170];
export const HUB = new THREE.Vector3(0, 560, -2700);

const k = (t: number, pos: V3, look: V3, fov = 40, shift = 0): Key => ({ t, pos, look, fov, shift });

const sets: { set: SetName; keys: Key[] }[] = [
  {
    set: "room",
    keys: [
      k(0, [0, 13.7, 18.5], [0, 12.9, 0], 30, 0.4),
      k(0.5, [11, 14.6, 17], [0, 12.2, 0], 32, 0.4),
      k(1, [21, 16.5, 11], [0, 10.6, 1], 34, 0.42),
      k(1.28, [9.5, 16.2, -7.5], [0, 12, 4], 36, 0),
      k(1.5, [0, 11.71, 2.75], [0, 11.71, 5], 60, 0),
    ],
  },
  {
    set: "editor",
    keys: [k(1.5, [0, 0, 21.5], [0, 0, 0], 40), k(2, [3, 1, 52], [0.6, -1.6, 0], 40, 0.4), k(2.5, [6, 9, 92], [0, 0, 0], 40, 0.2)],
  },
  {
    set: "hall",
    keys: [
      k(2.5, [0, 12, -120], [0, 12, -300], 60),
      k(3, [2, 12.6, WALL_Z + 40], [0, 12, WALL_Z], 44, 0.4),
      k(3.5, [0, 13, WALL_Z - 60], [0, 12.5, WALL_Z - 200], 60),
    ],
  },
  {
    set: "city",
    keys: [
      k(3.5, [0, 190, 160], [0, 90, -300], 50),
      ...[0, 1, 2, 3, 4].map((i) => {
        const [x, y, z] = commitAt(i);
        return k(CAREER + i, [x - side(i) * 12, y + 34, z + 128], [x, y + 17, z], 40, side(i) * 0.4);
      }),
      k(8.5, [0, 190, -1720], [0, 330, -2200], 46),
      k(STACK, [0, 470, -1960], HUB.toArray() as V3, 40, 0.38),
      k(9.5, [0, 170, -2300], [0, 90, -2600], 46),
      ...[0, 1, 2, 3, 4, 5, 6].map((j) => {
        const [x, y, z] = screenAt(j);
        return k(WORK + j, [-side(j) * 5, y + 4, z + 112], [x * 0.55, y - 2, z], 42, side(j) * 0.16);
      }),
      k(CREDENTIALS, [0, 150, -3560], [0, 150, -4600], 46),
      k(17.5, [0, 185, -3760], [0, 170, -4800], 42),
    ],
  },
  {
    set: "room",
    keys: [k(17.5, [0, 15.6, 37], [0, 12.6, 0], 34, 0.36), k(CONTACT, [0, 14.2, 27], [0, 11.2, 0], 30, 0.38)],
  },
];

const curves = sets.map(({ keys }) => ({
  pos: new THREE.CatmullRomCurve3(keys.map((key) => new THREE.Vector3(...key.pos)), false, "centripetal"),
  look: new THREE.CatmullRomCurve3(keys.map((key) => new THREE.Vector3(...key.look)), false, "centripetal"),
}));

/** Where the picture cuts from one set to the next. */
export const CUTS = [1.5, 2.5, 3.5, 17.5];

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
