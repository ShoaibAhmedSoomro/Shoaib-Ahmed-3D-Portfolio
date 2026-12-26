import * as THREE from "three";
import { AIR, sky } from "./sky";

type V3 = [number, number, number];
type Plan = [x: number, z: number][];

export interface Site { x: number; z: number; r: number; core: number; h: number; front?: number }

/**
 * Dubai's landmarks at their real size in metres, but closer together than in life so each scene has some in view.
 * r is the plot kept clear, core and h the block that casts its shadow, tall ones also keep a clear view from the office.
 * front is how far the plot in front stays empty.
 */
export const SITES = {
  burjKhalifa: { x: 565, z: -5150, r: 120, core: 34, h: 600 },
  burjAlArab: { x: 395, z: -1500, r: 105, core: 40, h: 210 },
  emiratesTowers: { x: -196, z: -1900, r: 82, core: 0, h: 300 },
  marriottMarquis: { x: -378, z: -2450, r: 80, core: 0, h: 330 },
  cayan: { x: -790, z: -1430, r: 42, core: 32, h: 306 },
  princess: { x: -640, z: -1520, r: 42, core: 34, h: 390 },
  frame: { x: -162, z: -1080, r: 62, core: 0, h: 150 },
  museum: { x: 158, z: -4210, r: 64, core: 0, h: 60, front: 560 },
  ainDubai: { x: -300, z: -4900, r: 135, core: 0, h: 0 },
} satisfies Record<string, Site>;

const [GLASS, SOLID, SCRIPT, WATER] = [0, 1, 2, 3];
interface Look { color: string; style?: number; glow?: number }

const circle = (radius: number, n: number, x = 0, z = 0): Plan => Array.from({ length: n }, (_, i) => [x + Math.cos((i / n) * Math.PI * 2) * radius, z + Math.sin((i / n) * Math.PI * 2) * radius]);
const square = (w: number, d = w): Plan => [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]];
const turn = (plan: Plan, a: number, k = 1): Plan => plan.map(([x, z]) => [(x * Math.cos(a) - z * Math.sin(a)) * k, (x * Math.sin(a) + z * Math.cos(a)) * k]);

export function createLandmarks(phone: boolean) {
  const position: number[] = [], normal: number[] = [], wall: number[] = [], paint: number[] = [];
  const site = new THREE.Matrix4();
  const [a, b, c, n, mid] = Array.from({ length: 5 }, () => new THREE.Vector3());

  /** One flat triangle, turned to face away from `inside`. uv is metres along the wall and metres up. */
  const tri = (points: V3[], uv: [number, number][], inside: V3, { color, style = SOLID, glow = 0 }: Look) => {
    [a, b, c].forEach((v, i) => v.set(...points[i]));
    n.crossVectors(b.clone().sub(a), mid.copy(c).sub(a));
    if (n.lengthSq() < 1e-6) return;
    n.normalize();
    mid.copy(a).add(b).add(c).divideScalar(3).sub(new THREE.Vector3(...inside));
    const order = n.dot(mid) < 0 ? [0, 2, 1] : [0, 1, 2];
    if (order[1] === 2) n.negate();
    n.transformDirection(site);
    const { r, g, b: blue } = new THREE.Color(color);
    for (const i of order) {
      position.push(...a.set(...points[i]).applyMatrix4(site).toArray());
      normal.push(n.x, n.y, n.z);
      wall.push(...uv[i], glow);
      paint.push(r, g, blue, style);
    }
  };
  /** Skins a stack of rings: walls between them, a lid on the last. */
  const loft = (rings: V3[][], look: Look, lid: Look = { color: "#4a4d50" }) => {
    const middle = (ring: V3[]) => ring.reduce<V3>((sum, p) => [sum[0] + p[0] / ring.length, sum[1] + p[1] / ring.length, sum[2] + p[2] / ring.length], [0, 0, 0]);
    for (let k = 0; k < rings.length - 1; k++) {
      const [low, high] = [rings[k], rings[k + 1]];
      const [m0, m1] = [middle(low), middle(high)];
      const inside: V3 = [(m0[0] + m1[0]) / 2, (m0[1] + m1[1]) / 2, (m0[2] + m1[2]) / 2];
      let u = 0;
      for (let i = 0; i < low.length; i++) {
        const j = (i + 1) % low.length;
        const [p, q, r, s] = [low[i], low[j], high[j], high[i]];
        const next = u + Math.hypot(q[0] - p[0], q[2] - p[2]);
        tri([p, q, r], [[u, p[1]], [next, q[1]], [next, r[1]]], inside, look);
        tri([p, r, s], [[u, p[1]], [next, r[1]], [u, s[1]]], inside, look);
        u = next;
      }
    }
    const top = rings[rings.length - 1];
    const m = middle(top);
    top.forEach((p, i) => tri([m, p, top[(i + 1) % top.length]], [[0, 0], [0, 0], [0, 0]], [m[0], m[1] - 50, m[2]], lid));
  };
  const at = (plan: Plan, y: number): V3[] => plan.map(([x, z]) => [x, y, z]);
  const prism = (plan: Plan, y0: number, y1: number, look: Look, lid?: Look) => loft([at(plan, y0), at(plan, y1)], look, lid);
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, look: Look) => prism(square(w, d).map(([px, pz]) => [px + x, pz + z]), y, y + h, look, look);
  /** A round bar along a path. */
  const rod = (points: V3[], radius: number, look: Look) => {
    const path = points.map((p) => new THREE.Vector3(...p));
    const side = new THREE.Vector3(), up = new THREE.Vector3(), way = new THREE.Vector3();
    const rings = path.map((p, i) => {
      way.subVectors(path[Math.min(i + 1, path.length - 1)], path[Math.max(i - 1, 0)]).normalize();
      side.set(0.31, 0.2, 0.93).cross(way).normalize();
      up.crossVectors(way, side);
      return Array.from({ length: 5 }, (_, k): V3 => {
        const t = (k / 5) * Math.PI * 2;
        return p.clone().addScaledVector(side, Math.cos(t) * radius).addScaledVector(up, Math.sin(t) * radius).toArray();
      });
    });
    loft(rings, look, look);
  };
  const build = ({ x, z }: { x: number; z: number }, angle: number, make: () => void) => {
    site.makeRotationY(angle).setPosition(x, 0, z);
    make();
  };

  // Burj Khalifa, 828 m: three wings round a hexagonal core, 27 setbacks climbing in a spiral, then the spire.
  build(SITES.burjKhalifa, 0.42, () => {
    const skin: Look = { color: "#b4c6d2", style: GLASS, glow: 0.42 };
    const steel: Look = { color: "#d3dee4", glow: 1.1 };
    const wing = (length: number, half: number, w: number) => {
      const nose = Array.from({ length: 9 }, (_, i): [number, number] => {
        const t = -Math.PI / 2 + (i / 8) * Math.PI;
        return [length - half + Math.cos(t) * half, Math.sin(t) * half];
      });
      return turn([[0, -half], ...nose, [0, half]], (w * Math.PI * 2) / 3);
    };
    for (let w = 0; w < 3; w++) {
      let from = 0;
      for (let step = 0; step < 9; step++) {
        const to = 78 + (step * 3 + w) * 19.4;
        const length = 72 - step * 6.1;
        prism(wing(length, 7.2, w), from, to, skin);
        prism(wing(length - 9, 12.4, w), from, to - 9, skin);
        from = to;
      }
    }
    prism(circle(15.5, 6), 0, 601, skin);
    const spire: [number, number, number][] = [[601, 640, 10.5], [640, 682, 7.6], [682, 726, 5], [726, 772, 3], [772, 828, 1.3]];
    spire.forEach(([y0, y1, radius]) => prism(circle(radius, 10), y0, y1, steel, steel));
  });

  // Burj Al Arab, 321 m: two wings open from a mast, a white sail stretched between their curved edges.
  build(SITES.burjAlArab, -2.85, () => {
    const white: Look = { color: "#e9eef0", glow: 0.5 };
    const reach = (y: number) => 88 * Math.pow(Math.max(0, 1 - Math.pow(y / 283, 2.1)), 0.72) + 3;
    const levels = Array.from({ length: 29 }, (_, i) => 12 + i * 9.6);
    const tip = (y: number, s: number, k = 1): V3 => [reach(y) * k, y, s * reach(y) * 0.52 * k];
    for (const s of [-1, 1])
      loft(levels.map((y): V3[] => [[-5, y, s * 3], tip(y, s), [tip(y, s)[0] - 7, y, tip(y, s)[2] - s * 10], [-5, y, -s * 2]]), { color: "#b9cdd6", style: GLASS, glow: 0.12 });
    // The sail bellies outwards, brightest at dusk.
    const cloth = Array.from({ length: 9 }, (_, i) => i / 8);
    loft(levels.map((y): V3[] => [[-2, y, 0], ...cloth.map((f): V3 => [reach(y) * (0.93 + 0.2 * Math.sin(f * Math.PI)), y, (f * 2 - 1) * reach(y) * 0.5])]), { color: "#f2f4f2", glow: 0.85 }, white);
    for (const s of [-1, 1]) {
      rod(Array.from({ length: 26 }, (_, i) => tip(i * 11.2, s, 1.05)), 2, white);
      for (let i = 0; i < 3; i++) {
        const [y0, y1] = [18 + i * 74, 78 + i * 74];
        rod([[-9, y0, s * 5], [reach(y1) * 1.02, y1, s * reach(y1) * 0.56]], 1.3, white);
        rod([[-9, y1, s * 5], [reach(y0) * 1.02, y0, s * reach(y0) * 0.56]], 1.3, white);
      }
    }
    rod([[-9, 0, 0], [-9, 150, 0], [-7, 283, 0], [-6, 321, 0]], 2.2, white);
    prism(circle(12.5, 24, 78, 0), 209, 211.5, { color: "#dfe6e4", glow: 0.3 }, { color: "#3f7a58", glow: 0.7 }); // helipad
    box(22, 7, 62, -18, 200, 0, { color: "#c7d6dc", glow: 0.5 }); // the restaurant over the sea
    prism(circle(62, 40, 30, 0), 0, 5, { color: "#cfc4ae" }, { color: "#b9ad97" });
    prism(circle(104, 48, 10, 0), 0, 0.5, { color: "#0e4a58", style: WATER }, { color: "#0e4a58", style: WATER });
  });

  // Emirates Towers, 355 m and 309 m: triangular plans with raked tops and thin masts.
  build(SITES.emiratesTowers, 0.35, () => {
    for (const [x, z, h, angle] of [[-34, 8, 355, 0.2], [34, -14, 309, 1.25]]) {
      const plan = turn(circle(30, 3), angle).map(([px, pz]): [number, number] => [px + x, pz + z]);
      const roof = h - 48;
      const metal: Look = { color: "#b4bfc6", style: GLASS, glow: 0.12 };
      loft([at(plan, 12), at(plan, roof - 48), plan.map(([px, pz], i): V3 => [px, i ? roof - 48 : roof, pz])], metal, { color: "#d5dde0", glow: 0.7 });
      rod([[plan[0][0], roof - 4, plan[0][1]], [plan[0][0], h, plan[0][1]]], 0.9, { color: "#dfe6e8", glow: 0.7 });
    }
    prism(square(150, 80), 0, 12, { color: "#b9ab93", glow: 0.15 }, { color: "#6d675c" });
  });

  // JW Marriott Marquis, 355 m: twins modelled on a date palm's trunk, notched every few floors, crowned with fins.
  build(SITES.marriottMarquis, 0.2, () => {
    for (const x of [-38, 38]) {
      const plan = turn(circle(21, 8), Math.PI / 8).map(([px, pz]): [number, number] => [px, pz * 1.15]);
      for (let i = 0; i < 7; i++) {
        const [low, high] = [16 + i * 42, 16 + (i + 1) * 42];
        const ring = (y: number, k: number) => plan.map(([px, pz]): V3 => [px * k + x, y, pz * k]);
        loft([ring(low, 0.93), ring(high - 1, 1.04)], { color: "#8fa6b4", style: GLASS, glow: 0.1 }, { color: "#c9b48a", glow: 0.6 });
      }
      for (const [px, pz] of plan) rod([[px + x, 300, pz], [px * 0.72 + x, 332, pz * 0.72], [px * 0.12 + x, 355, pz * 0.12]], 1, { color: "#d8c49a", glow: 0.9 });
      prism(square(30).map(([px, pz]) => [px + x, pz]), 305, 322, { color: "#8fa6b4", style: GLASS, glow: 0.3 });
    }
    prism(square(150, 70), 0, 16, { color: "#b9ab93", glow: 0.15 }, { color: "#6d675c" });
  });

  // Cayan Tower, 306 m: each floor turns a little further, a quarter turn from street to roof.
  build(SITES.cayan, 0.3, () => {
    const plan: Plan = [[-20, -9], [-9, -18], [20, -13], [20, 9], [9, 18], [-20, 13]];
    loft(Array.from({ length: 52 }, (_, i) => at(turn(plan, (i / 51) * (Math.PI / 2)), i * 6)), { color: "#c9c2b4", style: GLASS, glow: 0.16 });
  });

  // Princess Tower, 413 m: a square shaft, a drum and a dome with a needle.
  build(SITES.princess, 0.25, () => {
    const stone: Look = { color: "#b8a98e", style: GLASS, glow: 0.12 };
    prism(square(40), 0, 330, stone);
    prism(turn(square(34), Math.PI / 4, 0.92), 0, 342, stone);
    prism(circle(14, 12), 330, 360, { color: "#cdbf9f", glow: 0.7 });
    loft([0, 0.35, 0.65, 0.88, 1].map((k) => at(circle(14 * Math.sqrt(1.001 - k * k), 12), 360 + k * 22)), { color: "#8b7a55", glow: 0.7 });
    rod([[0, 380, 0], [0, 413, 0]], 0.9, { color: "#d9cba6", glow: 0.7 });
  });

  // Dubai Frame, 150 m by 93 m: two towers and the glass bridge between them, clad in gold.
  build(SITES.frame, 0.12, () => {
    const gold: Look = { color: "#e2ab45", glow: 1.1 };
    for (const s of [-1, 1]) {
      box(15, 150, 13, s * 39, 0, 0, gold);
      box(8, 132, 13.6, s * 39, 8, 0, { color: "#c79f55", style: GLASS, glow: 0.8 });
    }
    box(64, 13, 13, 0, 137, 0, gold);
    box(63, 6, 13.6, 0, 140, 0, { color: "#8f7a4c", style: GLASS, glow: 0.9 });
    box(64, 9, 13, 0, 0, 0, gold);
  });

  // Museum of the Future, 77 m: a leaning steel ring on a green hill, its windows cut as Arabic script.
  build(SITES.museum, -0.5, () => {
    const [N, M] = phone ? [44, 14] : [72, 22];
    const ring = (i: number): V3[] => {
      const t = (i / N) * Math.PI * 2;
      const thick = 11.5 + 3.2 * Math.cos(t - 2.6); // the void sits off centre
      return Array.from({ length: M }, (_, k): V3 => {
        const s = (k / M) * Math.PI * 2;
        const out = 1 + (Math.cos(s) * thick) / 27;
        return [Math.cos(t) * 30 * out, 44 + Math.sin(t) * 21 * out, Math.sin(s) * 17 * (0.82 + 0.18 * Math.sin(-t))];
      });
    };
    for (let i = 0; i < N; i++) {
      const [p, q] = [ring(i), ring(i + 1)];
      const t = ((i + 0.5) / N) * Math.PI * 2;
      const heart: V3 = [Math.cos(t) * 30, 44 + Math.sin(t) * 21, 0];
      for (let k = 0; k < M; k++) {
        const l = (k + 1) % M;
        const [u0, u1, v0, v1] = [i * (170 / N), (i + 1) * (170 / N), k * (84 / M), (k + 1) * (84 / M)];
        const steel: Look = { color: "#c5ccd0", style: SCRIPT, glow: 0.06 };
        tri([p[k], q[k], q[l]], [[u0, v0], [u1, v0], [u1, v1]], heart, steel);
        tri([p[k], q[l], p[l]], [[u0, v0], [u1, v1], [u0, v1]], heart, steel);
      }
    }
    loft([0, 7, 13, 18, 21].map((y, i) => at(circle([62, 55, 44, 30, 18][i], 32), y)), { color: "#8fae62", glow: 0.12 }, { color: "#8fae62", glow: 0.12 });
  });

  // Ain Dubai, 250 m: the rim, its cables, 48 cabins and four leaning legs.
  build(SITES.ainDubai, 0.3, () => {
    const white: Look = { color: "#dfe5e8", glow: 0.75 };
    const rim = (radius: number, z: number, i: number, of: number): V3 => [Math.cos((i / of) * Math.PI * 2) * radius, 131 + Math.sin((i / of) * Math.PI * 2) * radius, z];
    for (const z of [-4, 4]) rod(Array.from({ length: 65 }, (_, i) => rim(113, z, i, 64)), 1.5, white);
    for (let i = 0; i < 24; i++) rod([[0, 131, i % 2 ? 5 : -5], rim(113, 0, i, 24)], 0.35, { color: "#aab4b8", glow: 0.3 });
    for (let i = 0; i < 48; i++) box(4.5, 4.5, 7, rim(118, 0, i, 48)[0], rim(118, 0, i, 48)[1] - 2, 0, { color: "#cfe3ea", glow: 1 });
    for (const x of [-1, 1]) for (const z of [-1, 1]) rod([[x * 62, 0, z * 32], [0, 131, z * 9]], 3.4, white);
    prism(circle(7, 14), 125, 137, white);
  });

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3));
  geometry.setAttribute("aWall", new THREE.Float32BufferAttribute(wall, 3));
  geometry.setAttribute("aPaint", new THREE.Float32BufferAttribute(paint, 4));
  const mesh = new THREE.Mesh(
    geometry,
    new THREE.ShaderMaterial({
      uniforms: sky,
      defines: { STEPS: phone ? 4 : 7 },
      vertexShader: /* glsl */ `
        uniform float uLift; attribute vec3 aWall; attribute vec4 aPaint;
        varying vec3 vAt, vFace, vWall; flat varying vec4 vPaint;
        void main() {
          vec4 w = modelMatrix * vec4(position, 1.);
          vAt = w.xyz - vec3(0., uLift, 0.); vFace = normal; vWall = aWall; vPaint = aPaint;
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: /* glsl */ `
        #include <common>
        ${AIR}
        varying vec3 vAt, vFace, vWall; flat varying vec4 vPaint;
        float bar(float x, float a, float b, float e) { return smoothstep(a - e, a + e, x) * smoothstep(b + e, b - e, x); }
        void main() {
          vec3 eye = cameraPosition - vec3(0., uLift, 0.), v = normalize(eye - vAt), n = normalize(vFace);
          float glow = vWall.z, style = vPaint.a;
          vec3 light = daylight(vAt + n * 12., n, .85), metal = vPaint.rgb * vPaint.rgb;
          vec3 r = reflect(-v, n);
          float glance = pow(1. - max(dot(n, v), 0.), 5.);
          vec3 seen = clearSky(vec3(r.x, abs(r.y), r.z)) * smoothstep(-.25, .15, r.y + vAt.y / 500.);
          vec3 c = metal * light * .55 + seen * vPaint.rgb * (.1 + .5 * glance);
          // Floodlights: strongest at the foot, never quite gone at the top.
          c += vPaint.rgb * vec3(1., .93, .82) * glow * uNight * .62;

          if (style < .5) {
            vec2 g = vWall.xy / vec2(3.1, 4.1), f = fract(g), cell = floor(g), e = fwidth(g) * .7 + .004;
            float sharp = 1. - smoothstep(.25, .8, max(e.x, e.y));
            float glass = mix(.6, bar(f.x, .1, .9, e.x) * bar(f.y, .22, .97, e.y), sharp);
            // Plant floors read as dark belts, as they do on the real tower.
            float belt = step(620., vAt.y + 700. * step(500., abs(vAt.x)) * step(vAt.z, -5000.)) * step(abs(fract(vAt.y / 122. - .62) - .5), .032);
            float floorLit = hash2(vec2(cell.y, vPaint.r * 91.)), one = hash2(cell + vPaint.b * 37.);
            float lit = mix(.17, step(.7, floorLit) * step(.3, one) + step(.9, one), sharp) * (1. - belt);
            vec3 pane = vec3(.006, .012, .018) + seen * (.24 + .76 * glance) * mix(vec3(1.), vPaint.rgb * 1.5, .5);
            pane += mix(vec3(1., .86, .64), vec3(1., .68, .38), one) * lit * (.35 + .9 * hash2(cell + 7.)) * mix(.06, 1., uNight) * .75;
            c = mix(c * (1. - .7 * belt), pane + vPaint.rgb * glow * uNight * .3, glass * (1. - .8 * belt));
          } else if (style > 1.5 && style < 2.5) {
            // Flowing strokes with dots above and below: the lines are contours of stretched noise.
            vec2 p = vWall.xy * vec2(.13, .19);
            float line = noise(vec3(p.x + noise(vec3(p * 1.3, 4.)) * 1.6, p.y * 1.5, 2.)), w = fwidth(line) + .012;
            float stroke = 1. - smoothstep(.028, .028 + w, abs(line - .5));
            vec2 q = vWall.xy / 4.2; float dot1 = step(.86, hash2(floor(q))) * smoothstep(.2, .13, length(fract(q) - .5));
            float cut = max(stroke, dot1);
            c = mix(c * 1.25, vec3(.008, .012, .016) + vec3(.92, .97, 1.) * 1.5 * uNight, cut);
          } else if (style > 2.5) {
            vec3 m = normalize(vec3(noise(vec3(vAt.xz * .2, uTime * .5)) - .5, 5., noise(vec3(vAt.xz * .2 + 20., uTime * .5)) - .5));
            vec3 s = reflect(-v, m);
            c = metal * (.3 + 1.2 * (1. - uNight)) + clearSky(vec3(s.x, abs(s.y), s.z)) * (.06 + .94 * pow(1. - max(dot(m, v), 0.), 5.));
          }
          // The aircraft light on the highest spire.
          if (vAt.y > 822.) c += vec3(9., .3, .15) * (.25 + .75 * step(.55, fract(uTime * .45)));

          vec4 air = haze(vAt, eye);
          // The landmarks stand further off than fog would let you see, so it is thinned for them.
          gl_FragColor = vec4(mix(c, air.rgb, air.a * mix(.6, 1., smoothstep(200., 0., vAt.y))), 1.);
          #include <tonemapping_fragment>
        }`,
    })
  );
  mesh.frustumCulled = false;
  return mesh;
}
