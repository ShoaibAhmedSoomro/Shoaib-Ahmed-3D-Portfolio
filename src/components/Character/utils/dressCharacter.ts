import * as THREE from "three";
import { GLTFLoader } from "three-stdlib";

// Puts Shoaib's head and a suit on the rigged character. Meshes come from
// scripts/build-me.mjs; the original face stays in the rig, hidden, because
// its blink and eyebrow tracks drive the new face.
const HEAD_SCALE = 0.8;
const HEAD_POSITION = new THREE.Vector3(0, 13.4, -0.12);
const NECK_POSITION = new THREE.Vector3(0, 12, -0.35);
const REPLACED = ["Plane007", "hair", "Ear001", "Eyebrow", "EYEs001", "Neck"];

export const loadHead = (loader: GLTFLoader) =>
  Promise.all([
    loader.loadAsync("/models/me.glb"),
    new THREE.TextureLoader().loadAsync("/models/me-face.webp"),
  ]);

const FACE_PARS = /* glsl */ `
varying vec3 vP; varying vec3 vN;
uniform sampler2D uFace; uniform float uBlink; uniform float uBrow;
float hash(vec3 p) { return fract(sin(dot(p, vec3(12.9, 78.2, 37.7))) * 43758.5); }
float noise(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
}`;

const FACE_COLOR = /* glsl */ `
vec3 skin = vec3(.70, .37, .265);
vec3 hair = vec3(.013, .010, .010) * (.6 + noise(vP * vec3(40., 12., 40.)));
float ax = abs(vP.x), n = (noise(vP * 9.) - .5) * .08 + (noise(vP * 40.) - .5) * .05;
float line = mix(1., .3, smoothstep(.5, 1., ax)) - smoothstep(.35, -.15, vP.z) * 1.05;
float scalp = smoothstep(-.06, .06, vP.y - line + n);
float side = smoothstep(-.02, .14, vP.z + n) * smoothstep(.62, .2, vP.z + n) * smoothstep(-1., -.6, vP.y) * step(vP.y, .5) * smoothstep(.7, .8, ax);
float beard = smoothstep(-.55, -.95, vP.y - (ax - .5) * .5 + n) * smoothstep(-1.55, -1.4, vP.y) * smoothstep(-.05, .3, vP.z);
float ear = smoothstep(1., 1.07, ax) * smoothstep(.3, .22, vP.y) * step(-.56, vP.y) * smoothstep(.16, .06, vP.z);
float dark = max(scalp, max(side * .7, beard * (.55 + .4 * noise(vP * 50.)))) * (1. - ear);
vec3 base = mix(skin, hair, clamp(dark, 0., 1.));
vec2 at = vP.xy;
at.y -= uBrow * smoothstep(.02, .16, vP.y) * smoothstep(.75, .3, vP.y);
vec4 photo = texture2D(uFace, vec2((at.x * 100. + 140.) / 280., 1. - (177. - at.y * 100.) / 350.));
vec2 eye = vec2(vP.x - (vP.x < 0. ? -.475 : .435), vP.y + .025) / vec2(.21, .085);
float open = mix(1.1, -.6, uBlink), above = eye.y - eye.x * eye.x * .45 - open;
float lid = smoothstep(1.1, .7, dot(eye, eye)) * smoothstep(-.12, .04, above) * smoothstep(0., .1, uBlink);
photo.rgb = mix(photo.rgb, skin * vec3(.62, .56, .54) * mix(.12, 1., smoothstep(.02, .3, above)), lid);
diffuseColor.rgb = mix(base, photo.rgb, photo.a * smoothstep(.3, .66, vN.z) * step(0., vP.z));`;

function faceMaterial(face: THREE.Texture) {
  face.colorSpace = THREE.SRGBColorSpace;
  face.anisotropy = 8;
  const uniforms = { uFace: { value: face }, uBlink: { value: 0 }, uBrow: { value: 0 } };
  const material = new THREE.MeshStandardMaterial({ roughness: 0.62 });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vP; varying vec3 vN; uniform float uSize;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvP = position * uSize; vN = normal;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${FACE_PARS}`)
      .replace("#include <color_fragment>", FACE_COLOR)
      // Short hair scatters light: without this the scalp shines like plastic.
      .replace("#include <lights_fragment_end>", `#include <lights_fragment_end>
        float matte = mix(1., .4, clamp(dark, 0., 1.));
        reflectedLight.directSpecular *= matte; reflectedLight.indirectSpecular *= matte;`);
  };
  return { material, uniforms };
}

// Jacket front, shirt and tie, drawn flat and projected onto the torso.
const VIEW = { x: 1.6, bottom: 6.9, top: 12.2 };
function suitTextures() {
  const paint = (bump: boolean) => {
    const canvas = document.createElement("canvas");
    canvas.width = 1024;
    canvas.height = 1696;
    const c = canvas.getContext("2d")!;
    const k = 320;
    c.setTransform(k, 0, 0, -k, 512, VIEW.top * k);
    const shape = (fill: string, points: number[][]) => {
      c.beginPath();
      points.forEach(([x, y]) => c.lineTo(x, y));
      c.closePath();
      c.fillStyle = fill;
      c.fill();
    };
    const line = (stroke: string, width: number, points: number[][]) => {
      c.beginPath();
      points.forEach(([x, y]) => c.lineTo(x, y));
      c.strokeStyle = stroke;
      c.lineWidth = width;
      c.stroke();
    };
    const tone = (color: string, height: string) => (bump ? height : color);
    c.fillStyle = tone("#17171d", "#808080");
    c.fillRect(-2, 6, 4, 7);
    shape(tone("#eef0f6", "#606060"), [[-0.62, 12.3], [0.62, 12.3], [0, 8.75]]);
    shape(tone("#0b0b10", "#a0a0a0"), [[-0.12, 11.9], [0.12, 11.9], [0.27, 9.2], [0, 8.7], [-0.27, 9.2]]);
    for (const s of [-1, 1]) {
      const lapel = [[0.5, 12.3], [0.98, 11.55], [0.8, 11.42], [1.02, 11.3], [0.03, 8.72], [0, 8.85]].map(([x, y]) => [x * s, y]);
      shape(tone("#1d1d25", "#c8c8c8"), lapel);
      line(tone("#07070a", "#303030"), 0.022, lapel.slice(0, 5));
    }
    line(tone("#07070a", "#303030"), 0.02, [[0.02, 8.75], [0.06, 7.6], [0.3, 6.8]]);
    line(tone("#0a0a0e", "#404040"), 0.03, [[0.72, 10.32], [1.2, 10.4]]);
    for (const s of [-1, 1]) line(tone("#0a0a0e", "#404040"), 0.03, [[0.6 * s, 7.95], [1.3 * s, 7.9]]);
    for (const y of [8.5, 7.8]) {
      c.beginPath();
      c.arc(-0.07, y, 0.055, 0, 7);
      c.fillStyle = tone("#050507", "#ffffff");
      c.fill();
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.anisotropy = 8;
    if (!bump) texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  };
  return { map: paint(false), bumpMap: paint(true) };
}

function dressTorso(body: THREE.SkinnedMesh) {
  const geometry = body.geometry.toNonIndexed();
  const position = geometry.attributes.position;
  const uv = new Float32Array(position.count * 2);
  const color = new Float32Array(position.count * 3).fill(1);
  for (let i = 0; i < position.count; i += 3) {
    const [a, b, c] = [i, i + 1, i + 2];
    const front = (position.getZ(a) + position.getZ(b) + position.getZ(c)) / 3 > -0.35;
    const cuff = Math.min(...[a, b, c].map((v) => Math.abs(position.getX(v)))) > 5.62;
    for (const v of [a, b, c]) {
      const x = position.getX(v);
      uv[v * 2] = front ? THREE.MathUtils.clamp(x / (2 * VIEW.x) + 0.5, 0.02, 0.98) : 0.02;
      uv[v * 2 + 1] = (position.getY(v) - VIEW.bottom) / (VIEW.top - VIEW.bottom);
      if (cuff) color.fill(60, v * 3, v * 3 + 3);
    }
  }
  geometry.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  geometry.setAttribute("color", new THREE.BufferAttribute(color, 3));
  body.geometry = geometry;
  body.material = new THREE.MeshStandardMaterial({ ...suitTextures(), bumpScale: 3, roughness: 0.8, vertexColors: true });
}

export function dressCharacter(
  character: THREE.Object3D,
  [head, face]: Awaited<ReturnType<typeof loadHead>>
) {
  const original = character.getObjectByName("Plane007") as THREE.SkinnedMesh;
  const { bones, boneInverses } = original.skeleton;
  // Children of this group are positioned in the rig's bind pose.
  const attach = (boneName: string, mesh: THREE.Object3D, position: THREE.Vector3, scale: number) => {
    const index = bones.findIndex((bone) => bone.name === boneName);
    const group = new THREE.Group();
    group.matrixAutoUpdate = false;
    group.matrix.copy(boneInverses[index]);
    mesh.position.copy(position);
    mesh.scale.multiplyScalar(scale);
    group.add(mesh);
    bones[index].add(group);
  };
  const part = (name: string) => head.scene.getObjectByName(name) as THREE.Mesh;
  const cloth = (color: string, roughness = 0.8) => new THREE.MeshStandardMaterial({ color, roughness });

  const headMesh = part("head");
  const { material, uniforms } = faceMaterial(face);
  Object.assign(uniforms, { uSize: { value: headMesh.scale.x } });
  headMesh.material = material;
  const brow = bones.find((bone) => bone.name === "eyebrow_L");
  const browRest = brow?.position.y ?? 0;
  headMesh.onBeforeRender = () => {
    uniforms.uBlink.value = original.morphTargetInfluences?.[2] ?? 0;
    if (brow) uniforms.uBrow.value = THREE.MathUtils.clamp((brow.position.y - browRest) * 1.2, -0.1, 0.1);
  };
  attach("spine006", headMesh, HEAD_POSITION, HEAD_SCALE);

  const collar = part("collar");
  const knot = part("knot");
  collar.material = cloth("#eef0f6");
  knot.material = cloth("#0b0b10", 0.5);
  attach("spine003", collar, NECK_POSITION, 1);
  attach("spine003", knot, NECK_POSITION, 1);

  dressTorso(character.getObjectByName("BODYSHIRT") as THREE.SkinnedMesh);
  const recolor: Record<string, THREE.Material> = {
    Hand: new THREE.MeshStandardMaterial({ color: new THREE.Color(0.7, 0.37, 0.265), roughness: 0.6 }),
    Pant: cloth("#17171d"),
    Shoe: cloth("#0a0a0c", 0.35),
    Sole: cloth("#050506"),
  };
  for (const [name, value] of Object.entries(recolor)) {
    const mesh = character.getObjectByName(name) as THREE.Mesh | undefined;
    if (mesh) mesh.material = value;
  }
  for (const name of REPLACED) {
    const mesh = character.getObjectByName(name);
    if (mesh) mesh.visible = false;
  }
}
