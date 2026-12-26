import * as THREE from "three";

// Sky colours through the night, by hour. Everything outdoors (fog, water, light) reads from here.
const PALETTE: { hour: number; top: string; mid: string; horizon: string; light: string }[] = [
  { hour: 21.6, top: "#040b11", mid: "#0a2630", horizon: "#2d6468", light: "#6fa7b4" },
  { hour: 25.2, top: "#02060a", mid: "#06151d", horizon: "#15363f", light: "#6d9fb3" },
  { hour: 28.2, top: "#030912", mid: "#0a2231", horizon: "#2a5563", light: "#7fb0c0" },
  { hour: 29.2, top: "#0a1f33", mid: "#24506a", horizon: "#b27a63", light: "#c9b3a4" },
  { hour: 30.0, top: "#123650", mid: "#4b7d90", horizon: "#f0a070", light: "#f3c6a0" },
  { hour: 30.6, top: "#1d5270", mid: "#6fa0a8", horizon: "#ffc98d", light: "#ffdcb0" },
];
const stops = PALETTE.map((p) => ({
  hour: p.hour,
  top: new THREE.Color(p.top),
  mid: new THREE.Color(p.mid),
  horizon: new THREE.Color(p.horizon),
  light: new THREE.Color(p.light),
}));

export const sky = {
  uTop: { value: new THREE.Color() },
  uMid: { value: new THREE.Color() },
  uHorizon: { value: new THREE.Color() },
  uSun: { value: new THREE.Vector3() },
  uNight: { value: 1 },
  uTime: { value: 0 },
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
  sky.uSun.value.set(0.1, elevation, -1).normalize();
}

export function createSky() {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: sky,
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
        gl_Position.z = gl_Position.w; // always behind everything
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uTop, uMid, uHorizon, uSun;
      uniform float uNight, uTime;
      varying vec3 vDir;
      float hash(vec3 p) { p = fract(p * .3183 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      float noise(vec3 x) {
        vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
        return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
                   mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
      }
      void main() {
        vec3 d = normalize(vDir);
        float h = max(d.y, 0.);
        vec3 c = mix(uHorizon, uMid, smoothstep(0., .2, h));
        c = mix(c, uTop, smoothstep(.14, .75, h));

        // Long flat cloud bands, lit by whatever the horizon is doing.
        vec3 q = vec3(d.x * 3., d.y * 22., d.z * 3.) + vec3(uTime * .006, 0., 0.);
        float cloud = noise(q) * .6 + noise(q * 2.3) * .3 + noise(q * 5.1) * .1;
        cloud = smoothstep(.5, .85, cloud) * smoothstep(.015, .07, h) * smoothstep(.55, .12, h);
        c = mix(c, mix(uHorizon, uMid, .35) * 1.12, cloud * .5);

        float sun = max(dot(d, uSun), 0.), up = smoothstep(-.12, .03, uSun.y);
        c += vec3(1., .55, .25) * pow(sun, 14.) * .4 * up;
        c += vec3(1., .72, .42) * pow(sun, 220.) * .7 * up;
        c = mix(c, vec3(1., .95, .82), smoothstep(.99925, .9996, sun) * step(0., d.y));

        vec3 moonDir = normalize(vec3(-1.15, .4, -1.));
        float moon = max(dot(d, moonDir), 0.);
        c += vec3(.55, .75, .8) * pow(moon, 420.) * .16 * uNight;
        c = mix(c, vec3(.86, .92, .9) * (.82 + .18 * noise(d * 60.)), smoothstep(.99972, .9998, moon) * uNight);

        vec3 cell = d * 190.;
        float star = hash(floor(cell));
        float point = smoothstep(.42, .0, length(fract(cell) - .5));
        float twinkle = .65 + .35 * sin(uTime * (1. + star * 3.) + star * 400.);
        c += vec3(.8, .92, 1.) * step(.9965, star) * point * twinkle * uNight * smoothstep(.03, .3, h) * (1. - cloud);

        gl_FragColor = vec4(c, 1.);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), material);
  mesh.scale.setScalar(6000);
  mesh.frustumCulled = false;
  mesh.renderOrder = -1;
  return mesh;
}
