import * as THREE from "three";
import { SITES, type Site } from "./landmarks";
import { AIR, ROOFS, sky } from "./sky";

const { smoothstep } = THREE.MathUtils;

// Facades by kind. The shader draws each one's panes, joints, balconies and stains.
const [GLASS, CONCRETE, STONE, PODIUM, PLANT] = [0, 1, 2, 3, 4];

/** Towers with podiums, setbacks, roof machinery and masts, either side of the avenue. */
export function createTowers(phone: boolean, random: (seed: number) => number) {
  type Block = [x: number, y: number, z: number, w: number, h: number, d: number, kind: number, seed: number];
  const blocks: Block[] = [];
  const roofs = new Uint16Array(512 * 1024);
  const shade = (x: number, z: number, w: number, d: number, h: number) => {
    const [x0, x1] = [x - w / 2, x + w / 2].map((v) => Math.round(((v - ROOFS.x) / ROOFS.w) * 512));
    const [z0, z1] = [z + d / 2, z - d / 2].map((v) => Math.round(((ROOFS.z - v) / ROOFS.d) * 1024));
    const height = THREE.DataUtils.toHalfFloat(h / ROOFS.scale);
    for (let j = Math.max(0, z0); j < Math.min(1024, z1); j++) for (let i = Math.max(0, x0); i < Math.min(512, x1); i++) if (roofs[j * 512 + i] < height) roofs[j * 512 + i] = height;
  };
  const sites: Site[] = Object.values(SITES);
  for (const { x, z, core, h } of sites) if (core) shade(x, z, core, core, h);
  for (let row = 0; row < 86; row++)
    for (let col = 0; col < 15; col++)
      for (const s of [-1, 1]) {
        const seed = row * 31 + col * 7 + (s > 0 ? 3000 : 0);
        const r = (k: number) => random(seed + k * 11.7);
        if (row % 6 === 5 || r(0.7) < 0.05) continue; // cross streets and gaps
        const downtown = 1 + 0.5 * smoothstep(row, 62, 84) * (1 - Math.min(1, col / 13));
        const full = (26 + random(seed) ** 2.4 * 210) * (col === 0 ? 0.5 : 1) * downtown;
        const [w, d] = [36 + r(2) * 14, 36 + r(3) * 14];
        // The street front keeps its line; the blocks behind stand looser.
        const x = s * (col === 0 ? 84 + w / 2 : 104 + col * 66 + r(1) * 10), z = 60 - row * 62;
        if (sites.some((site) => Math.abs(x - site.x) < site.r + w / 2 && z > site.z - site.r - d / 2 && z < site.z + (site.front ?? site.r) + d / 2)) continue;
        // Nothing tall stands between a landmark and the office window, or the last view of the Burj.
        const hides = sites.some((site) =>
          (site.h > 500 ? [0, -3560] : site.h > 100 ? [0] : []).some((eye) => {
            const f = (z - eye) / (site.z - eye);
            return f > 0 && f < 1 && Math.abs(x - site.x * f) < site.r * 0.7 * f + w / 2 + 6;
          })
        );
        const h = hides ? Math.min(full, 92 + r(13) * 34) : full;
        const kind = h > 105 ? (r(4) < 0.72 ? GLASS : CONCRETE) : r(4) < 0.28 ? GLASS : r(4) < 0.68 ? CONCRETE : STONE;
        const add = (y: number, tall: number, k: number, facade: number, dx = 0, dz = 0) => blocks.push([x + dx, y, z + dz, w * k, tall, d * k, facade, seed + facade * 0.37]);
        const base = h > 48 ? 11 + r(5) * 5 : 0;
        if (base) add(0, base, 1.1, PODIUM);
        shade(x, z, w * 1.05, d * 1.05, h);
        // One, two or three tiers, each a step in from the one below.
        const tiers = h > 150 && r(6) < 0.75 ? 3 : h > 72 && r(6) < 0.6 ? 2 : 1;
        let [y, k] = [base, 1];
        for (let i = 0; i < tiers; i++) {
          const top = i === tiers - 1 ? h : base + (h - base) * [0.58, 0.84][i + (tiers === 2 ? 0 : 0)];
          add(y, top - y, k, kind);
          add(top, 1.5, k * 1.012, PLANT); // parapet
          [y, k] = [top, k * (0.74 + r(7 + i) * 0.1)];
        }
        if (col < 9) {
          k = tiers > 1 ? k / 0.78 : 1;
          const units = 2 + Math.floor(r(8) * 4);
          for (let i = 0; i < units; i++)
            blocks.push([x + (r(20 + i) - 0.5) * w * k * 0.6, h + 0.4, z + (r(30 + i) - 0.5) * d * k * 0.6, 3 + r(40 + i) * 8, 2.6 + r(50 + i) * 5, 3 + r(60 + i) * 8, PLANT, seed + i]);
          if (h > 120 && r(9) < 0.6) blocks.push([x, h, z, 0.9, 20 + r(10) * 34, 0.9, PLANT, 9999]); // mast with a warning light
        }
      }
  const map = new THREE.DataTexture(roofs, 512, 1024, THREE.RedFormat, THREE.HalfFloatType);
  map.magFilter = map.minFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  sky.uRoofs.value = map;

  const geometry = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  geometry.setAttribute("aFacade", new THREE.InstancedBufferAttribute(new Float32Array(blocks.flatMap(([, , , , , , kind, seed]) => [kind, seed])), 2));
  const mesh = new THREE.InstancedMesh(
    geometry,
    new THREE.ShaderMaterial({
      uniforms: sky,
      defines: { STEPS: phone ? 5 : 9, ...(phone && { LIGHT: "" }) },
      vertexShader: /* glsl */ `
        uniform float uLift; attribute vec2 aFacade;
        varying vec3 vUnit, vAt; flat varying vec3 vSide, vSize; flat varying vec2 vFacade;
        void main() {
          vSize = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
          vUnit = position * vSize; vSide = normal; vFacade = aFacade;
          vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.);
          vAt = w.xyz - vec3(0., uLift, 0.);
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: /* glsl */ `
        #include <common>
        ${AIR}
        varying vec3 vUnit, vAt; flat varying vec3 vSide, vSize; flat varying vec2 vFacade;
        float pick(float k) { return hash2(vec2(vFacade.y, k)); }
        float bar(float x, float a, float b, float e) { return smoothstep(a - e, a + e, x) * smoothstep(b + e, b - e, x); }
        // A furnished room behind every window: where does this line of sight end?
        vec3 room(vec2 f, vec3 look, vec2 cell, float warm) {
          vec3 p = vec3(f, 0.), d = vec3(look.xy / cell, look.z / 5.5) + 1e-4;
          vec3 t = (step(0., d) - p) / d; float hit = min(t.x, min(t.y, t.z));
          vec3 q = p + d * hit;
          float r = hash2(cell + vFacade.y);
          vec3 wall = mix(vec3(.62, .55, .46), vec3(.5, .56, .6), r);
          float things = step(q.y, .16 + .4 * hash1(floor(q.x * 5.) + r * 90.)) * step(.7, q.z);
          vec3 c = hit == t.y ? (d.y > 0. ? vec3(.8) : vec3(.2, .14, .1)) : wall * mix(1., .22, things);
          vec3 lampAt = vec3(.5, .92, .5) - q;
          vec3 lamp = mix(vec3(1., .93, .82), vec3(1., .6, .28), warm);
          return c * lamp * (.35 + 1.1 / (1. + 7. * dot(lampAt, lampAt))) + lamp * 3. * smoothstep(.17, .1, length(lampAt.xz * vec2(1., .5))) * step(.9, q.y);
        }
        void main() {
          float kind = vFacade.x, roof = step(.5, vSide.y);
          vec3 eye = cameraPosition - vec3(0., uLift, 0.), v = normalize(eye - vAt), n = vSide;
          float away = length(eye - vAt);
          vec3 along = abs(vSide.x) > .5 ? vec3(0., 0., -vSide.x) : vec3(vSide.z, 0., 0.);
          float x = dot(vUnit, along), span = abs(vSide.x) > .5 ? vSize.z : vSize.x, face = dot(vSide, vec3(1., 2., 3.));

          // Layout: a pane or window per cell, whole cells on every wall.
          vec2 want = kind < .5 ? vec2(2.7 + pick(1.) * 1.6, 4.2) : kind < 1.5 ? vec2(4.4 + pick(1.) * 2.4, 4.) : kind < 2.5 ? vec2(3.9, 4.3) : vec2(7.5, vSize.y);
          vec2 cellSize = vec2(span / max(1., floor(span / want.x)), vSize.y / max(1., floor(vSize.y / want.y)));
          vec2 g = vec2(x + span * .5, vUnit.y) / cellSize, f = fract(g), cell = floor(g), e = fwidth(g) * .7 + .004;
          float sharp = 1. - smoothstep(.22, .75, max(e.x, e.y));
          vec4 frame = kind < .5 ? vec4(.045, .955, .2, .97) : kind < 1.5 ? vec4(.12, .88, .24, .86) : kind < 2.5 ? vec4(.26, .74, .24, .8) : vec4(.07, .93, .1, .74);
          float pane = bar(f.x, frame.x, frame.y, e.x) * bar(f.y, frame.z, frame.w, e.y);
          float cover = (frame.y - frame.x) * (frame.w - frame.z);
          float glass = mix(cover, pane, sharp) * (1. - roof) * step(kind, 3.5);

          // Wall: pale render, sandstone or metal, rain-streaked under every ledge.
          float grain = fbm(vec3(vUnit.xz * .5 + vUnit.y * .13, vUnit.y * .5) + vFacade.y), streaks = noise(vec3(x * 1.7, vUnit.y * .05, vFacade.y));
          vec3 wall = kind < .5 ? mix(vec3(.05, .06, .068), vec3(.12, .11, .1), pick(2.))
                    : kind < 1.5 ? mix(vec3(.33, .29, .225), vec3(.36, .355, .34), pick(2.))
                    : kind < 2.5 ? mix(vec3(.31, .26, .195), vec3(.3, .27, .225), pick(2.)) : kind < 3.5 ? vec3(.13, .125, .12) : vec3(.075, .08, .085);
          wall *= (.62 + .62 * grain) * mix(1., .55 + .6 * streaks, .55);
          // Relief: a deep reveal round windows, slabs that shade the floor below, joints in the cladding.
          vec2 edge = min(f - frame.xz, frame.yw - f);
          float reveal = smoothstep(-.12, .02, min(edge.x, edge.y));
          float under = smoothstep(.0, .3, frame.w - f.y);
          float ao = mix(1., mix(1., .55, reveal * (1. - pane)) * mix(1., .4 + .6 * under, pane), sharp * (1. - roof));
          float slab = kind > .5 && kind < 1.5 && pick(3.) < .6 ? bar(f.y, -.1, .13, e.y) : 0.;
          wall = mix(wall, wall * 1.5 + .02, slab * sharp);
          ao *= mix(1., .5, sharp * (slab > 0. || pick(3.) < .6 ? bar(f.y, .8, 1.1, e.y) : 0.) * step(.5, kind) * step(kind, 1.5));
          ao *= .45 + .55 * smoothstep(0., 9., vAt.y); // where towers meet the ground
          float bump = noise(vUnit * 1.4) - noise(vUnit * 1.4 + along * .3);
          n = normalize(n + along * bump * .5 * sharp * (1. - glass) + along * ((1. - smoothstep(0., .05, abs(f.x - frame.x))) - (1. - smoothstep(0., .05, abs(f.x - frame.y)))) * .5 * sharp * step(.5, kind) * (1. - roof));

          float shut = 0.;
          { vec2 out1 = vAt.xz + vSide.xz * 26.; shut = 1. - clamp((roofAt(out1) - vAt.y) / 70., 0., .8); }
          vec3 c = wall * daylight(vAt, n, shut) * ao;

          if (glass > .01) {
            // Each pane hangs a hair out of true, so reflections break from one to the next.
            vec3 tilt = n + (along * (hash2(cell + 5.) - .5) + vec3(0., hash2(cell + 8.) - .5, 0.)) * .035 * sharp;
            vec3 r = reflect(-v, normalize(tilt));
            float clear = open(vAt + vSide * 5., normalize(vec3(r.x, max(r.y, .015), r.z)), 9.);
            float hill = noise(vec3(vAt.xz * .02 + r.xz * 3., floor((vAt.y + r.y * 90.) / 4.2)));
            vec3 across = mix(uMid * .2, SODIUM * .22, step(.62, hill) * uNight) + uHorizon * .25 * (1. - uNight);
            vec3 mirror = mix(across, clearSky(vec3(r.x, abs(r.y), r.z)), clear);
            float fresnel = (kind < .5 ? .24 : .06) + .84 * pow(1. - max(dot(v, vSide), 0.), 5.);

            // Offices light whole floors; homes light a window here and there.
            float floorLit = hash2(vec2(cell.y, vFacade.y + (kind < .5 ? 0. : face)));
            float r1 = hash2(cell + vec2(vFacade.y * 3.1, face * 17.)), busy = .1 + .32 * pick(9.);
            float lit = kind > 2.5 ? step(.25, r1) : kind < .5 ? step(1. - busy * .9, floorLit) * step(.18, r1) + step(.95, r1) : step(1. - busy, r1);
            lit = min(lit, 1.); float mean = kind > 2.5 ? .75 : busy * .8;
            float warm = kind < .5 ? step(.8, pick(4.)) * .6 : .35 + .65 * hash2(cell * 1.7 + vFacade.y);
            vec3 far = mix(vec3(1., .9, .76), vec3(1., .6, .3), warm) * .5;
            vec3 inside = far;
            #ifndef LIGHT
              if (sharp > .05) inside = mix(far, room(clamp((f - frame.xz) / (frame.yw - frame.xz), 0., 1.), vec3(-dot(v, along), -v.y, max(dot(v, vSide), .05)), vec2(cellSize.x, 4.), warm), sharp);
            #endif
            float blind = step(.62, hash2(cell + 21.)) * step(.35 + .5 * hash2(cell + 23.), f.y);
            inside = mix(inside, far * .8, blind * sharp);
            float strength = (.35 + 1.5 * hash2(cell + 3.) * hash2(cell + 31.)) * (kind > 2.5 ? 2.4 : 1.25);
            vec3 seen = vec3(.006, .009, .011) + uMid * .03;
            seen += inside * mix(mean * .8, lit * strength, sharp) * mix(.1, 1., uNight);
            mirror *= kind < .5 ? mix(vec3(.62, .92, 1.12), vec3(.95, 1., 1.02), pick(14.)) : vec3(1.); // blue glass
            c = mix(c, seen * (1. - fresnel) + mirror * fresnel * mix(.8, 1., sharp) * (.7 + .3 * ao), glass);
          }
          if (roof > .5) {
            c = vec3(.05, .052, .054) * (.6 + .8 * grain) * daylight(vAt, vec3(0., 1., 0.), 1.);
            c *= .55 + .45 * smoothstep(0., 3., min(min(vUnit.x + vSize.x * .5, vSize.x * .5 - vUnit.x), min(vUnit.z + vSize.z * .5, vSize.z * .5 - vUnit.z)));
          }
          // Some tall towers wear a lit crown.
          if (kind > 3.5 && roof < .5 && vSize.y < 1.6 && vAt.y > 118. && pick(12.) < .22) c += mix(vec3(1., .62, .3), vec3(.45, .85, 1.), step(.7, pick(13.))) * 1.7 * uNight * bar(vUnit.y, .35, 1.1, .05);
          if (vFacade.y > 9998.) c = mix(vec3(.02), vec3(9., .25, .12) * (.25 + .75 * step(.55, fract(uTime * .45 + vAt.x))), step(vSize.y - 1.8, vUnit.y));

          vec4 air = haze(vAt, eye);
          gl_FragColor = vec4(mix(c, air.rgb, air.a), 1.);
          #include <tonemapping_fragment>
        }`,
    }),
    blocks.length
  );
  const m = new THREE.Matrix4();
  blocks.forEach(([x, y, z, w, h, d], i) => mesh.setMatrixAt(i, m.makeScale(w, h, d).setPosition(x, y, z)));
  mesh.frustumCulled = false;
  return mesh;
}
