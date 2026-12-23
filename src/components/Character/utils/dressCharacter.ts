import * as THREE from "three";
import { GLTFLoader } from "three-stdlib";

// Puts Shoaib's head and a suit on the rigged character. Meshes come from
// scripts/build-me.mjs; the original face stays in the rig, hidden, because
// its blink and eyebrow tracks drive the new face.
const HEAD_SCALE = 0.8;
const HEAD_POSITION = new THREE.Vector3(0, 13.8, -0.12);
const NECK_POSITION = new THREE.Vector3(0, 12, -0.35);
const REPLACED = ["Plane007", "hair", "Ear001", "Eyebrow", "EYEs001", "Neck"];

export const loadHead = (loader: GLTFLoader) =>
  Promise.all([
    loader.loadAsync("/models/me-head.glb"),
    new THREE.TextureLoader().loadAsync("/models/me-skin.webp"),
  ]);

// The portrait already contains its own light, so skin is shown mostly as
// photographed (uGlow follows the scene's lights-on fade) plus a little live light.
const uniforms = {
  uGlow: { value: 0 },
  uBlink: { value: 0 },
  uBrow: { value: 0 },
};

// p is the position in portrait pixels; eyelid curves were measured there.
const FACE_MAP = /* glsl */ `
vec2 p = vec2(404. + vFace.x * 100., 265. - vFace.y * 100.);
float k = 1. / 310.;
vec2 at = vMapUv;
at.y += uBrow * k * smoothstep(262., 246., p.y) * smoothstep(195., 232., p.y);
vec3 skin = texture2D(map, at).rgb;
bool l = p.x < 402.;
float t = clamp(l ? (p.x - 334.5) / 45. : (p.x - 424.) / 47.5, 0., 1.);
float corner = l ? mix(272., 269.5, t) : mix(268.5, 270.3, t), arc = pow(4. * t * (1. - t), .8);
float upper = corner - (l ? 10. : 11.) * arc, lower = corner + (l ? 3.2 : 2.2) * arc;
float edge = mix(upper - .5, lower, uBlink), shut = smoothstep(0., .12, uBlink) * smoothstep(0., .06, t) * smoothstep(1., .94, t) * step(.1, vFace.z);
// The lid is the skin between crease and brow, drawn down over the eye.
float from = l ? mix(255., 254., t) : mix(251.5, 251.5, t), s = clamp((p.y - upper + 5.) / (edge - upper + 5.), 0., 1.);
vec3 lid = texture2D(map, vMapUv + vec2(0., (from + s * 2.2 - p.y) * k)).rgb;
lid *= mix(1., .84, smoothstep(.0, 1., s)) * (1. - .16 * exp(-pow((p.y - mix(upper, edge, .25)) / 1.1, 2.)));
float inLid = smoothstep(upper - 5., upper - 1.5, p.y) * smoothstep(edge + .5, edge - .5, p.y);
skin = mix(skin, lid, inLid * shut);
float lash = exp(-pow((p.y - edge) / mix(1., 1.5, t * (1. - t) * 4.), 2.));
skin = mix(skin, vec3(.018, .012, .012), lash * .88 * shut);
diffuseColor.rgb = skin;`;

function photoMaterial(options: THREE.MeshStandardMaterialParameters, face = false) {
  const material = new THREE.MeshStandardMaterial({ roughness: 0.7, toneMapped: false, ...options });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float uGlow, uBlink, uBrow; varying vec3 vFace;")
      .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += diffuseColor.rgb * uGlow; diffuseColor.rgb *= .3;")
      .replace("#include <lights_fragment_end>", "#include <lights_fragment_end>\nreflectedLight.directSpecular *= .25; reflectedLight.indirectSpecular *= .25;");
    if (face) shader.fragmentShader = shader.fragmentShader.replace("#include <map_fragment>", FACE_MAP);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vFace; uniform float uSize;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvFace = position * uSize;");
  };
  material.customProgramCacheKey = () => (face ? "me-face" : "me-skin");
  return material;
}

// Neck skin, with the soft shadow the jaw casts on it in the portrait.
function neckTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const c = canvas.getContext("2d")!;
  const down = c.createLinearGradient(0, 0, 0, 128);
  [[0.18, "#7d4f38"], [0.31, "#a8704f"], [0.43, "#c98d69"], [0.6, "#d29872"]].forEach(([at, color]) => down.addColorStop(at as number, color as string));
  c.fillStyle = down;
  c.fillRect(0, 0, 128, 128);
  const round = c.createLinearGradient(0, 0, 128, 0);
  [[0, 0.6], [0.3, 0.42], [0.42, 0.06], [0.56, 0], [0.68, 0.3], [0.75, 0.5], [1, 0.6]].forEach(([at, a]) => round.addColorStop(at, `rgba(60,28,16,${a})`));
  c.fillStyle = round;
  c.fillRect(0, 0, 128, 128);
  const texture = new THREE.CanvasTexture(canvas);
  texture.flipY = false;
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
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
  face.colorSpace = THREE.SRGBColorSpace;
  face.flipY = false;
  face.wrapS = THREE.RepeatWrapping;
  face.anisotropy = 8;
  Object.assign(uniforms, { uSize: { value: headMesh.scale.x } });
  headMesh.material = photoMaterial({ map: face }, true);
  const brow = bones.find((bone) => bone.name === "eyebrow_L");
  const browRest = brow?.position.y ?? 0;
  headMesh.onBeforeRender = (_renderer, scene) => {
    uniforms.uGlow.value = (0.8 * (scene as THREE.Scene).environmentIntensity) / 0.64;
    uniforms.uBlink.value = original.morphTargetInfluences?.[2] ?? 0;
    if (brow) uniforms.uBrow.value = THREE.MathUtils.clamp((brow.position.y - browRest) * 60, -4, 4);
  };
  attach("spine006", headMesh, HEAD_POSITION, HEAD_SCALE);
  const skins = { earL: face, earR: face, neck: neckTexture() };
  for (const [name, map] of Object.entries(skins)) {
    const mesh = part(name);
    mesh.material = photoMaterial({ map });
    attach("spine006", mesh, HEAD_POSITION, HEAD_SCALE);
  }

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
