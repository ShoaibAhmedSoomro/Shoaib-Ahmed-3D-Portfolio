import * as THREE from "three";
import { AIR, sky } from "./sky";
import { backend } from "../data/stack";
import { tile } from "./draw";
import { WALL_Z } from "./shots";

const { smoothstep } = THREE.MathUtils;
const [PITCH, ROWS, DEPTH] = [12, 80, 14];
/** Cold air lying on the floor in slow banks; y is the height above it. */
const MIST = /* glsl */ `
  vec3 mist(vec3 c, vec2 p, float y, float away) {
    float bank = smoothstep(.34, .72, fbm(vec3(p * vec2(.09, .045) + vec2(0., uTime * .1), uTime * .07)));
    return mix(c, vec3(.03, .105, .125), (1. - exp(-away * .009)) * exp(-y / 3.6) * (.12 + .7 * bank));
  }`;

/** The server room: racks to the vanishing point, mirrored in a polished floor. */
export function createHall() {
  const group = new THREE.Group();
  const m = new THREE.Matrix4();
  const racks = new THREE.InstancedMesh(
    new THREE.BoxGeometry(DEPTH, 24, PITCH),
    new THREE.ShaderMaterial({
      uniforms: sky,
      defines: { STEPS: 1 },
      side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        varying vec3 vPos, vSide; varying float vDist, vMirror; flat varying float vId;
        void main() {
          vPos = position; vSide = normal;
          vId = float(gl_InstanceID / 4);
          vec4 w = instanceMatrix * vec4(position, 1.);
          vMirror = step(w.y, 0.);
          vec4 mv = modelViewMatrix * w;
          vDist = -mv.z;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        #include <common>
        ${AIR}
        ${MIST}
        varying vec3 vPos, vSide; varying float vDist, vMirror; flat varying float vId;
        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        // A soft-edged box that fades out instead of shimmering when it gets smaller than a pixel.
        float box(vec2 p, vec2 a, vec2 b) {
          vec2 e = fwidth(p) + .003;
          vec2 s = smoothstep(a - e, a + e, p) * smoothstep(b + e, b - e, p);
          return s.x * s.y;
        }
        void main() {
          float aisle = step(.5, abs(vSide.x));
          float up = mix(vPos.y, -vPos.y, vMirror);
          vec2 p = vec2(vPos.z + 6., up + 12.); // 12 wide, 24 high
          vec3 c = vec3(.006, .011, .014);
          // Door frame, then 20 servers, each one unit high.
          float door = box(p, vec2(.5, .9), vec2(11.5, 23.1));
          c = mix(c, vec3(.018, .03, .036), door);
          float unit = floor((p.y - 1.5) / 1.05);
          vec2 u = vec2(p.x - 1., fract((p.y - 1.5) / 1.05));
          float inside = step(0., unit) * step(unit, 19.);
          float seed = hash(vec2(unit, vId));
          float server = box(u, vec2(0., .08), vec2(10., .92)) * inside;
          c = mix(c, vec3(.045, .068, .076) * (.75 + seed * .5), server);
          // Drive bays on most servers, an air grille on the rest.
          vec2 bay = vec2(fract((u.x - .5) / .82), u.y);
          float row = box(u, vec2(.5, .0), vec2(7.05, 1.));
          float drives = box(bay, vec2(.07, .2), vec2(.93, .8)) * row * inside;
          float grille = step(.5, fract(u.x * 6.)) * box(u, vec2(.5, .25), vec2(7.05, .75)) * inside;
          c = mix(c, vec3(.014, .022, .026), mix(grille * .8, drives, step(.3, seed)));
          // Small status lights at the right of every server.
          for (int i = 0; i < 3; i++) {
            float k = hash(vec2(unit * 7. + float(i), vId + 3.));
            float on = i == 0 ? 1. : step(.45, fract(k * 31. + uTime * (.3 + k * 2.)));
            float led = box(u, vec2(7.9 + float(i) * .62, .4), vec2(8.2 + float(i) * .62, .62)) * inside;
            vec3 tint = i == 0 ? vec3(.2, .95, .55) : vec3(.3, .85, 1.);
            c += tint * led * (.15 + on * 3.4) * step(.12, seed);
          }
          c *= mix(.35, 1., aisle);
          float z = vId * ${PITCH.toFixed(1)} - vPos.z, wave = fract(uTime * .1) * 1100.;
          c += vec3(.03, .16, .19) * exp(-abs(z - wave) * .06) * server * aisle; // a pulse of traffic
          c *= mix(1., .28, vMirror) * exp(-vDist * .0035);
          c += vec3(.010, .034, .041) * (1. - exp(-vDist * .0024));
          c *= mix(.45, 1.15, smoothstep(0., 5., up + 12.)) * (.86 + .28 * hash(floor(vec2(p.x * 3., p.y * 40.)) + vId)); // floor shade, brushed doors
          c = mist(c * 1.25, vec2(sign(vSide.x) * 16., 20. - vId * ${PITCH.toFixed(1)} + vPos.z), up + 12., vDist);
          gl_FragColor = vec4(c, 1.);
          #include <tonemapping_fragment>
        }`,
    }),
    ROWS * 4
  );
  const lights = new THREE.InstancedMesh(new THREE.BoxGeometry(7, 0.25, 1.1), new THREE.MeshBasicMaterial({ color: new THREE.Color("#bfe4e6").multiplyScalar(3.5), fog: false }), ROWS);
  for (let i = 0; i < ROWS; i++) {
    const z = 20 - i * PITCH;
    [[-1, 1], [1, 1], [-1, -1], [1, -1]].forEach(([x, y], s) => racks.setMatrixAt(i * 4 + s, m.makeTranslation(x * 23, y * 12.1, z)));
    lights.setMatrixAt(i, m.makeTranslation(0, 25.6, z * 2));
  }
  racks.frustumCulled = lights.frustumCulled = false;
  const plane = (color: string, y: number, opacity: number) => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(34, 1200), new THREE.MeshBasicMaterial({ color, fog: false, transparent: opacity < 1, opacity, side: THREE.DoubleSide }));
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(0, y, -560);
    return mesh;
  };
  // Polished floor: almost a mirror at a glancing angle, dark resin when you look straight down.
  const floor = plane("#000", -0.02, 0.82);
  floor.material = new THREE.ShaderMaterial({
    uniforms: sky, defines: { STEPS: 1 }, transparent: true, side: THREE.DoubleSide,
    // Alpha in the frame is the bloom weight, so the floor only dims the glow of what it mirrors.
    blending: THREE.CustomBlending, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    vertexShader: "varying vec3 vAt; void main() { vec4 w = modelMatrix * vec4(position, 1.); vAt = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }",
    fragmentShader: /* glsl */ `
      #include <common>
      ${AIR}
      ${MIST}
      varying vec3 vAt;
      void main() {
        vec3 v = cameraPosition - vAt; float away = length(v), fresnel = pow(1. - abs(v.y) / away, 5.);
        vec2 slab = abs(fract(vAt.xz / 6.) - .5); float joint = smoothstep(.49, .5, max(slab.x, slab.y)) * exp(-away * .012);
        vec3 c = vec3(.009, .024, .031) * (.8 + .4 * noise(vec3(vAt.xz * .4, 2.))) * (1. - .6 * joint);
        c *= .45 + .55 * smoothstep(17., 11., abs(vAt.x)); // where the racks stand
        gl_FragColor = vec4(mist(c, vAt.xz, 0., away), mix(.9, .5, fresnel));
        gl_FragColor.rgb = aces(gl_FragColor.rgb);
      }`,
  }) as never;
  group.add(racks, lights, plane("#0b171c", 26, 1), floor);

  // The backend tools as one wired-up system: three rows, joined where they stand next to each other.
  const wall = new THREE.Group();
  wall.position.set(0, 12, WALL_Z);
  const spots = backend.map((_, i) => {
    const row = Math.floor(i / 3);
    const inRow = Math.min(3, backend.length - row * 3);
    return new THREE.Vector3(((i % 3) - (inRow - 1) / 2) * 6.6, (1 - row) * 6.6, 0);
  });
  const wire: THREE.Vector3[] = [];
  spots.forEach((a, i) => spots.forEach((b, j) => j > i && a.distanceTo(b) < 7.6 && wire.push(a, b)));
  const wires = new THREE.Group();
  for (let i = 0; i < wire.length; i += 2) {
    const along = wire[i + 1].clone().sub(wire[i]);
    const rod = new THREE.Mesh(new THREE.BoxGeometry(along.length(), 0.14, 0.14), new THREE.MeshBasicMaterial({ color: "#5fd0de", fog: false, transparent: true }));
    rod.position.copy(wire[i]).addScaledVector(along, 0.5).setZ(-0.4);
    rod.rotation.z = Math.atan2(along.y, along.x);
    wires.add(rod);
  }
  const logos = backend.map((name, i) => {
    const logo = tile(name);
    logo.position.copy(spots[i]);
    wall.add(logo);
    return logo;
  });
  wall.add(wires);
  group.add(wall);

  const update = (t: number) => {
    const shown = smoothstep(t, 2.6, 2.95) * (1 - smoothstep(t, 3.1, 3.32));
    wall.visible = shown > 0.01;
    logos.forEach((logo, i) => logo.scale.setScalar(Math.max(0.001, smoothstep(shown, i * 0.07, 0.5 + i * 0.07))));
    wires.children.forEach((rod) => (((rod as THREE.Mesh).material as THREE.Material).opacity = smoothstep(shown, 0.6, 1) * 0.8));
  };
  return { group, update };
}
