import * as THREE from "three";

// The sky through the night, by hour. Everything outdoors (fog, water, glass, light) reads from here.
// lamp is the light that falls on things: the moon until dawn, then the sun.
const PALETTE = [
  { hour: 21.6, top: "#070d18", mid: "#10212f", horizon: "#3b4a54", light: "#6fa7b4", lamp: "#8fb0d8", power: 0.22 },
  { hour: 25.2, top: "#04070e", mid: "#0b1722", horizon: "#29363f", light: "#6d9fb3", lamp: "#8fb0d8", power: 0.26 },
  { hour: 28.2, top: "#080f1e", mid: "#17293d", horizon: "#4d6070", light: "#7fb0c0", lamp: "#8fb0d8", power: 0.2 },
  { hour: 29.2, top: "#1b3452", mid: "#4c6a86", horizon: "#c98d70", light: "#c9b3a4", lamp: "#ff9a6a", power: 0.35 },
  { hour: 30.0, top: "#2f5a86", mid: "#7396b4", horizon: "#ffae74", light: "#f3c6a0", lamp: "#ffb27a", power: 2.2 },
  { hour: 30.6, top: "#3f76a8", mid: "#8fb4c6", horizon: "#ffc583", light: "#ffdcb0", lamp: "#ffc68c", power: 3.6 },
];
const NAMES = ["top", "mid", "horizon", "light", "lamp"] as const;
const stops = PALETTE.map((p) => ({ ...p, ...(Object.fromEntries(NAMES.map((name) => [name, new THREE.Color(p[name])])) as Record<(typeof NAMES)[number], THREE.Color>) }));

let seed = 7;
const grains = Float32Array.from({ length: 65536 }, () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const layered = new Uint16Array(131072);
for (let y = 0; y < 256; y++)
  for (let x = 0; x < 256; x++) {
    layered[(y * 256 + x) * 2] = THREE.DataUtils.toHalfFloat(grains[y * 256 + x]);
    layered[(y * 256 + x) * 2 + 1] = THREE.DataUtils.toHalfFloat(grains[((y + 239) % 256) * 256 + ((x + 37) % 256)]);
  }
export const grain = new THREE.DataTexture(layered, 256, 256, THREE.RGFormat, THREE.HalfFloatType, undefined, THREE.RepeatWrapping, THREE.RepeatWrapping, THREE.LinearFilter, THREE.LinearFilter);
grain.needsUpdate = true;

const MOON = new THREE.Vector3(-1.15, 0.4, -1).normalize();
export const sky = {
  uTop: { value: new THREE.Color() },
  uMid: { value: new THREE.Color() },
  uHorizon: { value: new THREE.Color() },
  uSun: { value: new THREE.Vector3() },
  uMoon: { value: MOON },
  /** Direction and colour of the light that casts shadows outdoors. */
  uKey: { value: new THREE.Vector3() },
  uKeyLight: { value: new THREE.Color() },
  uNight: { value: 1 },
  uTime: { value: 0 },
  /** How far the city is lowered: seen from the office, the street lies far below. */
  uLift: { value: 0 },
  /** 1 while the canal reflects the buildings, 0 when only the sky. */
  uMirror: { value: 1 },
  uNoise: { value: grain },
  /** Roof heights from above, for shadows and reflections between buildings. */
  uRoofs: { value: null as THREE.Texture | null },
};
export const skyLight = new THREE.Color();

export function setHour(hour: number) {
  let i = 0;
  while (i < stops.length - 2 && hour > stops[i + 1].hour) i++;
  const [a, b] = [stops[i], stops[i + 1]];
  const f = THREE.MathUtils.clamp((hour - a.hour) / (b.hour - a.hour), 0, 1);
  sky.uTop.value.lerpColors(a.top, b.top, f);
  sky.uMid.value.lerpColors(a.mid, b.mid, f);
  sky.uHorizon.value.lerpColors(a.horizon, b.horizon, f);
  skyLight.lerpColors(a.light, b.light, f);
  sky.uNight.value = 1 - THREE.MathUtils.smoothstep(hour, 28.6, 29.9);
  const elevation = (hour - 30.25) * 0.17;
  sky.uSun.value.set(-0.075, elevation, -1).normalize();
  sky.uKeyLight.value.lerpColors(a.lamp, b.lamp, f).multiplyScalar(THREE.MathUtils.lerp(a.power, b.power, f));
  // The first light comes from just above the horizon, wherever the disc itself is.
  if (hour > 28.8) sky.uKey.value.set(0.42, Math.max(0.16, elevation + 0.12), -1).normalize();
  else sky.uKey.value.copy(MOON);
}

/** The buildings' roofs cover x -1050 to 1050 and z 120 to -5400 in this texture. */
export const ROOFS = { x: -1050, z: 120, w: 2100, d: 5520, scale: 600 };

/** Shared by everything outdoors: noise, the sky itself, haze, and light that knows about the buildings. */
export const AIR = /* glsl */ `
uniform vec3 uTop, uMid, uHorizon, uSun, uMoon, uKey, uKeyLight; uniform float uNight, uTime, uLift; uniform sampler2D uRoofs;
const vec3 SODIUM = vec3(1., .56, .24);
float hash1(float n) { return fract(sin(n * 91.7) * 43758.5453); }
float hash2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float hash3(vec3 p) { p = fract(p * .3183 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
uniform sampler2D uNoise;
// Smooth 3D noise in a single lookup: the texture's second channel holds the next layer up.
float noise(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
  vec2 n = textureLod(uNoise, (i.xy + vec2(37., 239.) * i.z + f.xy + .5) / 256., 0.).rg;
  return mix(n.x, n.y, f.z);
}
float fbm(vec3 p) { return noise(p) * .5 + noise(p * 2.03 + 7.) * .27 + noise(p * 4.1 + 3.) * .15 + noise(p * 8.3) * .08; }
vec3 clearSky(vec3 d) {
  float h = max(d.y, 0.);
  vec3 c = mix(uHorizon, uMid, smoothstep(0., .24, h));
  c = mix(c, uTop, smoothstep(.12, .8, h));
  c += SODIUM * .032 * exp(-h * 9.) * uNight; // the city lights up its own haze
  float sun = max(dot(d, uSun), 0.), up = smoothstep(-.14, .03, uSun.y);
  c += vec3(1., .42, .16) * (pow(sun, 7.) * .35 + pow(sun, 60.) * .6) * up;
  return c;
}
// Haze lies low and drifts in banks: a closed-form integral through air that thins with height.
vec4 haze(vec3 at, vec3 eye) {
  vec3 ray = at - eye; float far = length(ray); vec3 d = ray / max(far, .001);
  float dy = d.y * far / 52., low = abs(dy) < .001 ? 1. : (1. - exp(-dy)) / dy;
  float bank = .55 + .9 * noise(vec3(at.x * .006, at.y * .012, at.z * .004 + uTime * .02));
  float depth = far * (.00036 + .0015 * exp(-max(eye.y, 0.) / 52.) * low * bank);
  vec3 c = clearSky(normalize(vec3(d.x, max(d.y, .02), d.z)));
  c += SODIUM * .03 * uNight * exp(-max(at.y, 0.) / 45.);
  return vec4(c, 1. - exp(-depth));
}
float roofAt(vec2 p) { return texture2D(uRoofs, vec2((p.x + 1050.) / 2100., (120. - p.y) / 5520.)).r * 600.; }
// 1 where the way along d is open, 0 behind a building; the edge softens with distance, as real shadows do.
float open(vec3 p, vec3 d, float soft) {
  float s = 1., t = 9.;
  for (int i = 0; i < STEPS; i++) {
    vec3 q = p + d * t;
    s = min(s, .5 + soft * (q.y - roofAt(q.xz)) / t);
    t *= 1.42;
  }
  return smoothstep(0., 1., s);
}
// Everything the outdoors shines on a matte surface.
vec3 daylight(vec3 p, vec3 n, float shut) {
  vec3 bounce = mix(uHorizon * .35, uMid * .9 + uTop * .5, n.y * .5 + .5);
  float near = exp(-abs(abs(p.x) - 58.) / 46.);
  vec3 street = SODIUM * uNight * exp(-max(p.y, 0.) / 24.) * (.1 + .55 * near);
  return bounce * shut + street * (.6 + .4 * shut) + uKeyLight * max(dot(n, uKey), 0.) * open(p + n * 5., uKey, 7.);
}
`;

export function createSky() {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    defines: { STEPS: 1 },
    uniforms: sky,
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
        gl_Position.z = gl_Position.w; // always behind everything
      }`,
    fragmentShader: /* glsl */ `
      #include <common>
      ${AIR}
      varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        float h = max(d.y, 0.);
        vec3 c = clearSky(d);

        // Two decks of cloud on a flat ceiling, thick enough to shade themselves.
        vec2 ceil1 = d.xz / (h + .09);
        vec3 q = vec3(ceil1 * 1.15 + vec2(uTime * .006, 0.), uTime * .008);
        float body = fbm(q + .8 * fbm(q * .7)), lean = fbm(q + vec3(uSun.xz * .22, 0.) + .8 * fbm(q * .7));
        float cloud = smoothstep(.46, .74, body) * smoothstep(.0, .1, h);
        float edge = clamp(.5 + (body - lean) * 4., 0., 1.);
        vec3 dark = mix(uMid, uTop, .35) * .9 + SODIUM * .018 * uNight, bright = mix(uHorizon, vec3(1., .8, .62), (1. - uNight) * .4) * 1.15;
        c = mix(c, mix(dark, bright, edge * mix(.35, 1., 1. - uNight) + .12), cloud * .78);
        float wisp = smoothstep(.5, .8, fbm(vec3(ceil1 * vec2(.5, 2.4), 9.))) * smoothstep(.05, .3, h);
        c = mix(c, bright, wisp * .16 * (1. - cloud));

        float sun = max(dot(d, uSun), 0.);
        c += vec3(60., 38., 18.) * smoothstep(.99925, .9996, sun) * step(-.01, d.y) * (1. - cloud * .7);

        float moon = max(dot(d, uMoon), 0.);
        c += vec3(.4, .5, .62) * (pow(moon, 900.) * .22 + pow(moon, 60.) * .035) * uNight;
        vec3 face = vec3(3.2, 3.3, 3.1) * (.55 + .45 * smoothstep(.35, .62, fbm(d * 42.)));
        c = mix(c, face, smoothstep(.99972, .99978, moon) * uNight * (1. - cloud * .8));

        vec3 cell = d * 260.;
        float star = hash3(floor(cell));
        float point = smoothstep(.34, .0, length(fract(cell) - .5));
        float twinkle = .65 + .35 * sin(uTime * (1. + star * 3.) + star * 400.);
        vec3 tint = mix(vec3(1., .8, .62), vec3(.7, .84, 1.), fract(star * 733.));
        c += tint * step(.9975, star) * point * twinkle * (.4 + 3. * fract(star * 97.)) * uNight * smoothstep(.06, .4, h) * (1. - cloud);

        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), material);
  mesh.scale.setScalar(6000);
  mesh.frustumCulled = false;
  mesh.renderOrder = -1;
  return mesh;
}
