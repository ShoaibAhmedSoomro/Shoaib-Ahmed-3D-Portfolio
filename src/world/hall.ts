import * as THREE from "three";
import { sky } from "./sky";

const [PITCH, ROWS, DEPTH] = [13, 74, 12];

type Shape = [x: number, y: number, w: number, h: number, color: string];
const [INK, SOFT, ACCENT] = ["#dff3f2", "rgba(150,215,222,.4)", "#ff7a4d"];
const PAGE: Shape[][] = [
  [[0, 0, 1024, 640, "rgba(8,32,40,.92)"], [0, 0, 1024, 6, "#8fe3f0"]],
  [[44, 40, 120, 22, INK], [640, 44, 90, 14, SOFT], [756, 44, 90, 14, SOFT], [872, 34, 108, 34, SOFT]],
  [[44, 130, 470, 46, INK], [44, 192, 360, 46, INK], [44, 262, 420, 14, SOFT], [44, 288, 380, 14, SOFT], [600, 120, 380, 230, SOFT]],
  [[44, 420, 296, 170, SOFT], [364, 420, 296, 170, SOFT], [684, 420, 296, 170, SOFT]],
  [[44, 326, 170, 48, ACCENT], [64, 546, 120, 14, INK], [384, 546, 160, 14, INK], [704, 546, 90, 14, INK]],
];

/** The server hall behind the screen: racks to the vanishing point, mirrored in a polished floor. */
export function createHall() {
  const group = new THREE.Group();
  const m = new THREE.Matrix4();
  const racks = new THREE.InstancedMesh(
    new THREE.BoxGeometry(DEPTH, 24, PITCH - 1),
    new THREE.ShaderMaterial({
      uniforms: { uTime: sky.uTime },
      side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        varying vec3 vPos, vNormal2; varying float vDist, vMirror, vId;
        void main() {
          vPos = position; vNormal2 = normal;
          vId = float(gl_InstanceID);
          vec4 w = instanceMatrix * vec4(position, 1.);
          vMirror = step(w.y, 0.);
          vec4 mv = modelViewMatrix * w;
          vDist = -mv.z;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        varying vec3 vPos, vNormal2; varying float vDist, vMirror, vId;
        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        void main() {
          float aisle = step(.5, abs(vNormal2.x));
          vec3 c = vec3(.008, .016, .02);
          vec2 p = vec2(vPos.z + 6., vPos.y + 12.); // 12 wide, 24 high
          vec2 cell = floor(p / vec2(.5, 1.)), f = fract(p / vec2(.5, 1.));
          float frame = step(.6, p.x) * step(p.x, 11.4) * step(.8, p.y) * step(p.y, 23.2);
          float slot = smoothstep(.04, .12, f.y) * smoothstep(1., .9, f.y);
          c += vec3(.016, .034, .04) * slot * frame * aisle;
          float seed = hash(cell + vId * 17.);
          float on = step(.82, seed) * step(.35, fract(seed * 91. + uTime * (.15 + seed * 1.6)));
          float led = smoothstep(.34, .1, length((f - .5) * vec2(1., 1.6)));
          vec3 tint = mix(vec3(.25, .95, 1.), vec3(1., .3, .14), step(.985, seed));
          c += tint * led * on * frame * aisle * 1.25;
          // A pulse of traffic runs down the aisle now and then.
          float z = vId * ${PITCH.toFixed(1)} * .5 + vPos.z, wave = fract(uTime * .11) * 1100.;
          c += vec3(.05, .3, .36) * exp(-abs(z - wave) * .05) * slot * frame * aisle;
          c *= mix(1., .3, vMirror) * exp(-vDist * .0042);
          c += vec3(.012, .05, .06) * (1. - exp(-vDist * .0022));
          gl_FragColor = vec4(c, 1.);
          #include <colorspace_fragment>
        }`,
    }),
    ROWS * 4
  );
  const tubes = new THREE.InstancedMesh(new THREE.BoxGeometry(0.5, 0.2, 9), new THREE.MeshBasicMaterial({ color: "#bfeef2", fog: false }), ROWS * 2);
  for (let i = 0; i < ROWS; i++) {
    const z = 20 - i * PITCH;
    [[-1, 1], [1, 1], [-1, -1], [1, -1]].forEach(([x, y], s) => racks.setMatrixAt(i * 4 + s, m.makeTranslation(x * 17, y * 12.2, z)));
    tubes.setMatrixAt(i * 2, m.makeTranslation(0, 26, z));
    tubes.setMatrixAt(i * 2 + 1, m.makeTranslation(0, -26, z));
    tubes.setColorAt(i * 2, new THREE.Color(1, 1, 1));
    tubes.setColorAt(i * 2 + 1, new THREE.Color(0.18, 0.2, 0.2));
  }
  racks.frustumCulled = tubes.frustumCulled = false;
  group.add(racks, tubes);

  // A web page in layers. They sit apart in the aisle and close up into one page as the camera arrives.
  const page = new THREE.Group();
  page.position.set(4.2, 11, -131);
  page.rotation.y = -0.42;
  const layers = PAGE.map((shapes) => {
    const canvas = document.createElement("canvas");
    canvas.width = 1024;
    canvas.height = 640;
    const c = canvas.getContext("2d")!;
    for (const [x, y, w, h, color] of shapes) {
      c.fillStyle = color;
      c.beginPath();
      c.roundRect(x, y, w, h, 10);
      c.fill();
    }
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(13, 8.1),
      new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false })
    );
    page.add(mesh);
    return mesh;
  });
  group.add(page);
  const update = (t: number) => {
    const open = 0.35 + 2.4 * THREE.MathUtils.smoothstep(Math.abs(t - 2), 0.05, 0.45);
    page.visible = t > 1.4 && t < 2.6;
    layers.forEach((layer, i) => {
      layer.position.z = i * open;
      layer.material.opacity = 1 - THREE.MathUtils.smoothstep(t, 2.12, 2.4);
    });
  };
  return { group, update };
}
