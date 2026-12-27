import * as THREE from "three";
import { Reflector } from "three/examples/jsm/objects/Reflector.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { AIR, sky } from "./sky";

/** The avenue, from the middle out: canal, promenade, road, pavement, towers. */
export const CANAL = 33;
export const WATER = -5;
const [NEAR, FAR] = [420, -5400];
export const isCrossing = (z: number) => (((60 - z) / 62) % 6 + 6) % 6;

const at = /* glsl */ `
  varying vec3 vAt, vNormal2;
  vec3 place(vec4 world) { return world.xyz - vec3(0., uLift, 0.); }`;
const outdoors = (vertexShader: string, fragmentShader: string, steps: number, extra: Partial<THREE.ShaderMaterialParameters> = {}) =>
  new THREE.ShaderMaterial({
    uniforms: sky, vertexShader, fragmentShader, ...extra, defines: { STEPS: steps, ...extra.defines },
  });

/** Paving, road markings, wet patches and the pools of light under the street lamps. */
function createGround(steps: number) {
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(9000, 9000).rotateX(-Math.PI / 2),
    outdoors(
      `uniform float uLift; ${at} void main() { vec4 w = modelMatrix * vec4(position, 1.); vAt = place(w); gl_Position = projectionMatrix * viewMatrix * w; }`,
      /* glsl */ `
      #include <common>
      ${AIR}
      varying vec3 vAt;
      float band(float x, float a, float b) { float e = fwidth(x) + .01; return smoothstep(a - e, a + e, x) * smoothstep(b + e, b - e, x); }
      void main() {
        float ax = abs(vAt.x);
        if (ax < ${CANAL.toFixed(1)}) discard;
        vec3 eye = cameraPosition - vec3(0., uLift, 0.), v = normalize(eye - vAt);
        float away = length(eye - vAt), fine = 1. - smoothstep(300., 900., away);
        float cross6 = mod(60. - vAt.z, 372.), side = band(cross6, 295., 325.);
        float road = max(band(ax, 47., 75.), side * step(47., ax));
        float grain = fbm(vec3(vAt.xz * .35, 1.)), stain = fbm(vec3(vAt.xz * .035, 5.));
        // Asphalt, worn paler along the wheel tracks; pavement in slabs.
        vec3 asphalt = vec3(.022, .024, .027) * (.7 + .8 * grain) * (.75 + .5 * stain);
        vec2 slab = fract(vAt.xz / 3.); float joint = smoothstep(.0, .06, min(slab.x, slab.y));
        vec3 paving = vec3(.16, .145, .12) * (.65 + .5 * grain) * mix(1., .55 + .45 * joint, fine) * (.8 + .3 * hash2(floor(vAt.xz / 3.)) * fine);
        vec3 lot = mix(vec3(.135, .105, .07), vec3(.06, .06, .055), smoothstep(.4, .62, stain)) * (.6 + .8 * grain);
        vec3 c = mix(ax < 84. ? paving : lot, asphalt, road);
        float kerb = band(ax, 46.2, 47.) + band(ax, 75., 75.8) + band(ax, 33., 34.4);
        c = mix(c, vec3(.16) * (.7 + .4 * grain), kerb * (1. - side));
        // Lane lines, stop lines and crossings.
        float dash = band(abs(fract((ax - 47.) / 7.) - .5), .485, .6) * band(ax, 50., 72.) * step(.5, fract(vAt.z / 14.));
        float zebra = band(abs(abs(cross6 - 310.) - 21.), -1., 3.) * step(.5, fract(ax / 2.4)) * band(ax, 47.6, 74.4);
        c = mix(c, vec3(.34) * (.6 + .5 * grain), max(dash * (1. - side), zebra) * .8 * (1. - smoothstep(500., 1200., away)));

        // The same noise decides where the road is wet: dark, smooth and mirror-like.
        float wet = smoothstep(.44, .64, fbm(vec3(vAt.xz * vec2(.05, .02), 2.))) * mix(.45, 1., road);
        c *= 1. - .45 * wet;
        vec3 n = normalize(vec3(noise(vec3(vAt.xz * 1.3, 3.)) - .5, mix(5., 40., wet), noise(vec3(vAt.xz * 1.3, 8.)) - .5));

        float shut = 0.;
        for (int i = 0; i < 4; i++) { vec2 o = (vec2(i & 1, i >> 1) * 2. - 1.) * 24.; shut += 1. - clamp(roofAt(vAt.xz + o) / 60., 0., .85); }
        shut *= .25;
        vec3 light = daylight(vAt, vec3(0., 1., 0.), shut);
        // Pools under the lamps on both kerbs.
        vec2 lamp = vec2(min(abs(ax - 45.), abs(ax - 77.)), abs(mod(vAt.z, 31.) - 15.5));
        light += SODIUM * uNight * 2.6 / (1. + dot(lamp, lamp) * .035) * smoothstep(30., 6., length(lamp));
        c *= light;

        vec3 r = reflect(-v, n); r.y = abs(r.y);
        float gloss = mix(.05, .9, wet), f = .03 + .97 * pow(1. - max(dot(n, v), 0.), 5.);
        vec3 seen = clearSky(r) * open(vAt + vec3(0., 1., 0.), r, 5.) + SODIUM * uNight * .1;
        c += seen * f * gloss;
        // Lamps drag long streaks across wet road.
        float streak = exp(-lamp.x * .32) * pow(max(0., 1. - abs(mod(vAt.z + 9., 31.) - 15.5) / 15.5), 3.);
        c += SODIUM * streak * wet * uNight * .5 * (1. - smoothstep(600., 1600., away));

        vec4 air = haze(vAt, eye);
        gl_FragColor = vec4(mix(c, air.rgb, air.a), 1.);
        #include <tonemapping_fragment>
      }`,
      steps
    )
  );
  return ground;
}

/** The canal: a true mirror of the city, broken up by ripples. */
function createWater(phone: boolean) {
  const water = new Reflector(new THREE.PlaneGeometry(CANAL * 2, NEAR - FAR, 1, 1), {
    textureWidth: phone ? 384 : 1024,
    textureHeight: phone ? 384 : 1024,
    multisample: phone ? 0 : 4,
    shader: {
      name: "canal",
      uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, },
      vertexShader: /* glsl */ `
        uniform mat4 textureMatrix; uniform float uLift; varying vec4 vMirror; varying vec3 vAt;
        void main() { vMirror = textureMatrix * vec4(position, 1.); vec4 w = modelMatrix * vec4(position, 1.); vAt = w.xyz - vec3(0., uLift, 0.); gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: /* glsl */ `
        #define STEPS 1
        #include <common>
        ${AIR}
        uniform sampler2D tDiffuse; uniform float uMirror; varying vec4 vMirror; varying vec3 vAt;
        float swell(vec2 p) { return noise(vec3(p * .16 + vec2(0., uTime * .22), uTime * .25)) + .5 * noise(vec3(p * .43 - vec2(uTime * .3, 0.), uTime * .4)) + .22 * noise(vec3(p * 1.3, uTime * .8)); }
        void main() {
          vec3 eye = cameraPosition - vec3(0., uLift, 0.), v = normalize(eye - vAt); float away = length(eye - vAt);
          float e = .6, h = swell(vAt.xz), calm = 1. / (1. + away * .004);
          vec3 n = normalize(vec3((h - swell(vAt.xz + vec2(e, 0.))) * .42 * calm, e, (h - swell(vAt.xz + vec2(0., e))) * .42 * calm));
          float f = .02 + .98 * pow(1. - max(dot(n, v), 0.), 5.);
          vec2 uv = vMirror.xy / vMirror.w + n.xz * vec2(.16, .34);
          // Taller smears for rougher water: four taps up and down the reflection.
          vec3 seen = vec3(0.);
          for (int i = 0; i < 4; i++) seen += texture2D(tDiffuse, clamp(uv + vec2(0., (float(i) - 1.5) * .007), .002, .998)).rgb * .25;
          vec3 r = reflect(-v, n); r.y = abs(r.y);
          seen = mix(aces(clearSky(r)), seen, uMirror * step(-1., uLift));
          // Depth: green-blue where light gets in, and caustics dancing on the shallow shelf by the walls.
          float edge = smoothstep(9., 0., ${CANAL.toFixed(1)} - abs(vAt.x));
          vec3 deep = vec3(.004, .022, .027) + uMid * .1 + vec3(.0, .075, .085) * (1. - uNight) + vec3(.02, .08, .075) * edge * (.25 + (1. - uNight)) + SODIUM * edge * .03 * uNight;
          float a = noise(vec3(vAt.xz * .55, uTime * .5)), b = noise(vec3(vAt.xz * .55 + 40., uTime * .43));
          float web = pow(1. - abs(a - b), 9.) * (1. - smoothstep(200., 700., away));
          // Bright on the shelf, fainter over the deep middle.
          deep += (SODIUM * .5 * uNight + vec3(1., .85, .6) * (1. - uNight)) * web * (.12 + .5 * edge);
          vec3 c = mix(aces(deep), seen, clamp(f * 1.1 + .26, 0., 1.));
          // Without the mirror, the lamps still lay their streaks along both banks.
          float streak = pow(max(0., 1. - abs(mod(vAt.z + n.x * 9., 31.) - 15.5) / 15.5), 6.) * smoothstep(15., 0., ${CANAL.toFixed(1)} - abs(vAt.x) + n.z * 9.);
          c += SODIUM * streak * uNight * (1. - uMirror) * .24;
          float glint = pow(max(dot(r, uKey), 0.), 420.) * (1. - uNight) * 5.;
          c += vec3(1., .72, .42) * min(glint, 1.);
          vec4 air = haze(vAt, eye);
          gl_FragColor = vec4(mix(c, aces(air.rgb), air.a), min(glint, 1.) * .7 * (1. - air.a));
        }`,
    },
  });
  water.rotation.x = -Math.PI / 2;
  water.position.set(0, WATER, (NEAR + FAR) / 2);
  water.frustumCulled = false;
  Object.assign((water.material as THREE.ShaderMaterial).uniforms, sky);
  // The mirror costs a second look at the city, so from the office window, far above, the sky alone will do.
  const reflectCity = water.onBeforeRender;
  water.onBeforeRender = (...args) => {
    if (sky.uMirror.value && !sky.uLift.value) reflectCity.apply(water, args);
  };
  return water;
}

const paintGeometry = (geometry: THREE.BufferGeometry, color: string, glow = 0) => {
  const plain = geometry.index ? geometry.toNonIndexed() : geometry;
  const [n, c] = [plain.attributes.position.count, new THREE.Color(color)];
  plain.deleteAttribute("uv");
  plain.setAttribute("aPaint", new THREE.BufferAttribute(new Float32Array(Array.from({ length: n }, () => [c.r, c.g, c.b, glow]).flat()), 4));
  return plain;
};
const block = (w: number, h: number, d: number, x: number, y: number, z: number, color: string, glow = 0) =>
  paintGeometry(new THREE.BoxGeometry(w, h, d).translate(x, y, z), color, glow);

/** Street furniture and traffic: many copies of a few small models, lit like everything else. */
function crowd(parts: THREE.BufferGeometry[], places: THREE.Matrix4[], steps: number, kind?: "CARS" | "LEAVES") {
  const mesh = new THREE.InstancedMesh(
    mergeGeometries(parts),
    outdoors(
      /* glsl */ `
      uniform float uLift, uTime; attribute vec4 aPaint; varying vec4 vPaint; flat varying float vId; ${at}
      void main() {
        vPaint = aPaint; vId = float(gl_InstanceID);
        vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.);
        #ifdef CARS
          float pace = sign(instanceMatrix[0].x) * (17. + (abs(instanceMatrix[3].x) - 50.) * .35);
          w.z += 300. - mod(300. - instanceMatrix[3].z + pace * uTime, 5700.) - instanceMatrix[3].z;
        #endif
        vAt = place(w); vNormal2 = mat3(instanceMatrix) * normal;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
      /* glsl */ `
      #include <common>
      ${AIR}
      varying vec4 vPaint; varying vec3 vAt, vNormal2; flat varying float vId;
      void main() {
        vec3 eye = cameraPosition - vec3(0., uLift, 0.), v = normalize(eye - vAt), n = normalize(vNormal2);
        vec3 paint = vPaint.rgb;
        #ifdef CARS
          if (paint.r > .9 && vPaint.a < .01) paint = mix(vec3(.02), vec3(.5, .5, .52), step(.45, hash1(vId))) + step(.86, hash1(vId + 9.)) * vec3(.3, .02, .02);
        #endif
        #ifdef LEAVES
          if (!gl_FrontFacing) n = -n; paint *= .6 + .8 * noise(vAt * 1.6); n = normalize(n + (vec3(noise(vAt * 2.), noise(vAt * 2. + 9.), noise(vAt * 2. + 5.)) - .5) * .8);
        #endif
        vec3 c = paint * daylight(vAt, n, .8) * 1.3;
        #ifdef LEAVES
          // Thin fronds light up yellow-green when the light is behind them.
          c += paint * vec3(1.5, 1.3, .5) * uKeyLight * pow(max(dot(-v, uKey), 0.), 3.) * .7;
        #else
          vec3 r = reflect(-v, n); // paint and glass pick up the sky at a glancing angle
          c += clearSky(vec3(r.x, abs(r.y), r.z)) * (.04 + .6 * pow(1. - max(dot(n, v), 0.), 5.));
        #endif
        c += vPaint.rgb * vPaint.a * mix(.15, 1., uNight);
        vec4 air = haze(vAt, eye);
        gl_FragColor = vec4(mix(c, air.rgb, air.a), 1.);
        #include <tonemapping_fragment>
      }`,
      steps,
      { defines: kind ? { [kind]: "" } : {}, side: kind === "LEAVES" ? THREE.DoubleSide : THREE.FrontSide }
    ),
    places.length
  );
  places.forEach((place, i) => mesh.setMatrixAt(i, place));
  mesh.frustumCulled = false;
  return mesh;
}

export function createStreet(phone: boolean, random: (seed: number) => number) {
  const group = new THREE.Group();
  const steps = phone ? 5 : 9;
  const place = (x: number, y: number, z: number, turn = 0, scale = 1) =>
    new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), turn), new THREE.Vector3(scale, scale, scale));
  const [lamps, trees, cars, bridges]: THREE.Matrix4[][] = [[], [], [], []];
  for (let i = 0; i < 174; i++) {
    const z = NEAR - 15.5 - 15.5 - i * 31 + 4.5;
    for (const s of [-1, 1]) {
      lamps.push(place(s * 45, 0, z, s > 0 ? 0 : Math.PI), place(s * 77, 0, z, s > 0 ? Math.PI : 0));
      for (const [k, x] of [39, 79.5].entries()) {
        const seed = i * 13 + s * 5 + k * 700;
        if (isCrossing(z - 15) < 4.6 && random(seed) > 0.16) trees.push(place(s * x, 0, z - 15 + random(seed + 2) * 5, random(seed + 1) * 6, 0.8 + random(seed + 3) * 0.6));
      }
    }
  }
  for (let i = 0; i < (phone ? 220 : 460); i++) {
    const lane = Math.floor(random(i + 900) * 4), s = i % 2 ? 1 : -1;
    cars.push(place(s * (50.5 + lane * 7), 0, -random(i * 3.3 + 40) * 5800, s > 0 ? 0 : Math.PI));
  }
  for (let k = 0; k < 15; k++) bridges.push(place(0, 0, 60 - 62 * (6 * k + 5)));

  const pole = "#20272b";
  const lampParts = [
    paintGeometry(new THREE.CylinderGeometry(0.14, 0.24, 11, 6).translate(0, 5.5, 0), pole),
    block(3.4, 0.16, 0.2, 1.6, 11, 0, pole),
    block(1.5, 0.14, 0.5, 2.7, 10.86, 0, "#ffb878", 40),
  ];
  // Date palms: a slim trunk and two rings of arching fronds.
  const fronds: number[] = [];
  for (let i = 0; i < 18; i++) {
    const [angle, rise, reach] = [i * 2.4, i % 2 ? 1.5 : 0.35, 3.5 + (i % 3) * 0.35];
    const rib = [0, 0.35, 0.7, 1].map((k): [number, number, number] => [k * reach, 9 + rise * Math.sin(k * 2.6) - k * k * 1.7, 0.62 * Math.sin(0.35 + k * 2.5)]);
    const point = ([out, y, half]: [number, number, number], s: number) => [Math.cos(angle) * out - Math.sin(angle) * half * s, y - Math.abs(s) * 0.25, Math.sin(angle) * out + Math.cos(angle) * half * s];
    for (let k = 0; k < 3; k++)
      for (const s of [-1, 1]) {
        const [a, b, c, d] = [point(rib[k], 0), point(rib[k + 1], 0), point(rib[k + 1], s), point(rib[k], s)];
        fronds.push(...(s > 0 ? [a, c, b, a, d, c] : [a, b, c, a, c, d]).flat());
      }
  }
  const crown = new THREE.BufferGeometry();
  crown.setAttribute("position", new THREE.Float32BufferAttribute(fronds, 3));
  crown.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array((fronds.length / 3) * 2), 2));
  crown.computeVertexNormals();
  const treeParts = [paintGeometry(crown, "#4d6630"), paintGeometry(new THREE.CylinderGeometry(0.2, 0.34, 9, 6).translate(0, 4.5, 0), "#5b4630")];
  const cabin = new THREE.BoxGeometry(2, 0.75, 2.7).translate(0, 1.55, 0.2);
  const c = cabin.attributes.position;
  for (let i = 0; i < c.count; i++) if (c.getY(i) > 1.6) c.setXYZ(i, c.getX(i) * 0.8, c.getY(i), 0.2 + (c.getZ(i) - 0.2) * 0.68);
  cabin.computeVertexNormals();
  // Cars drive towards -z: white in front, red behind.
  const carParts = [
    block(2.2, 0.8, 5.2, 0, 0.8, 0, "#ffffff"), paintGeometry(cabin, "#06080a"), block(2.24, 0.34, 5.1, 0, 0.32, 0, "#050505"),
    block(0.5, 0.24, 0.1, -0.75, 0.88, -2.62, "#fff1d6", 26), block(0.5, 0.24, 0.1, 0.75, 0.88, -2.62, "#fff1d6", 26),
    block(0.55, 0.2, 0.1, -0.75, 0.95, 2.62, "#ff1a08", 9), block(0.55, 0.2, 0.1, 0.75, 0.95, 2.62, "#ff1a08", 9),
  ];
  const stone = "#5b5a56";
  const bridgeParts = [block(CANAL * 2 + 4, 1.1, 30, 0, 0.1, 0, "#3a3d40"), ...[-15, 15].flatMap((z) => [block(CANAL * 2 + 4, 0.5, 0.7, 0, 1.9, z, stone), block(CANAL * 2, 0.12, 0.12, 0, 0.75, z * 1.03, "#ffc489", 5)])];
  for (let i = -8; i <= 8; i++) bridgeParts.push(block(0.5, 1.6, 0.4, i * 4, 1.1, -15, stone), block(0.5, 1.6, 0.4, i * 4, 1.1, 15, stone));
  for (const x of [-14, 14]) bridgeParts.push(block(3, 6, 26, x, -2.6, 0, stone));

  // Every fourth bridge hangs from a white arch, like the Tolerance Bridge.
  const arch = [-1, 1].flatMap((s) => {
    const bow = new THREE.QuadraticBezierCurve3(new THREE.Vector3(-CANAL - 2, 0, s * 15), new THREE.Vector3(0, 46, s * 5), new THREE.Vector3(CANAL + 2, 0, s * 15));
    const cables = [-24, -18, -12, -6, 0, 6, 12, 18, 24].map((x) => {
      const top = bow.getPoint((x + CANAL + 2) / (2 * CANAL + 4));
      return paintGeometry(new THREE.TubeGeometry(new THREE.LineCurve3(top, new THREE.Vector3(x, 1, s * 15)), 1, 0.09, 4), "#e6ecee", 0.3);
    });
    return [paintGeometry(new THREE.TubeGeometry(bow, 40, 0.85, 8), "#eef3f4", 0.75), ...cables];
  });

  // Quay walls: old stone above moving water, so the caustics climb them.
  const walls = [-1, 1].map((s) => {
    const wall = new THREE.Mesh(
      new THREE.PlaneGeometry(NEAR - FAR, -WATER + 1),
      outdoors(
        `uniform float uLift; ${at} void main() { vec4 w = modelMatrix * vec4(position, 1.); vAt = place(w); vNormal2 = vec3(${-s}., 0., 0.); gl_Position = projectionMatrix * viewMatrix * w; }`,
        /* glsl */ `
        #include <common>
        ${AIR}
        varying vec3 vAt, vNormal2;
        void main() {
          vec3 eye = cameraPosition - vec3(0., uLift, 0.);
          float row = floor(vAt.y / 1.4); vec2 b = vec2(fract(vAt.z / 3.4 + row * .5), fract(vAt.y / 1.4));
          float stoneSeed = hash2(vec2(floor(vAt.z / 3.4 + row * .5), row)), joint = smoothstep(0., .08, min(min(b.x, 1. - b.x) * 2.4, min(b.y, 1. - b.y)));
          vec3 c = vec3(.24, .21, .165) * (.55 + .6 * stoneSeed) * (.5 + .5 * joint) * (.6 + .7 * fbm(vec3(vAt.zy, 1.)));
          float tide = smoothstep(${(WATER + 2.2).toFixed(1)}, ${(WATER + 0.6).toFixed(1)}, vAt.y + fbm(vec3(vAt.z * .3, 0., 2.)));
          c = mix(c, vec3(.012, .024, .016), tide * .8);
          vec3 light = daylight(vAt, vNormal2, .6);
          float k = noise(vec3(vAt.z * .5, vAt.y * .7 - uTime * .3, uTime * .5)) - noise(vec3(vAt.z * .5 + 30., vAt.y * .7, uTime * .42));
          light += (SODIUM * .9 * uNight + uHorizon * 1.6 * (1. - uNight)) * pow(1. - abs(k), 11.) * smoothstep(1., ${WATER.toFixed(1)}, vAt.y); // caustics
          vec4 air = haze(vAt, eye);
          gl_FragColor = vec4(mix(c * light, air.rgb, air.a), 1.);
          #include <tonemapping_fragment>
        }`,
        steps
      )
    );
    wall.rotation.y = (-s * Math.PI) / 2;
    wall.position.set(s * CANAL, WATER / 2 - 0.5, (NEAR + FAR) / 2);
    wall.frustumCulled = false;
    return wall;
  });

  group.add(createGround(steps), createWater(phone), ...walls, crowd(lampParts, lamps, steps), crowd(treeParts, trees, steps, "LEAVES"), crowd(carParts, cars, 1, "CARS"), crowd(bridgeParts, bridges, steps), crowd(arch, bridges.filter((_, i) => i % 4 === 1), steps));
  return group;
}
