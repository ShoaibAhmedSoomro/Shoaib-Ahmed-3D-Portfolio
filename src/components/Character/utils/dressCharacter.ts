import * as THREE from "three";
import { GLTFLoader } from "three-stdlib";

// Puts Shoaib's head and a suit on the rigged character. Meshes come from
// scripts/build-me.mjs; the original face stays in the rig, hidden, because
// its blink and eyebrow tracks drive the new face.
const HEAD_SCALE = 0.85;
const HEAD_TILT = -0.08; // the rig rests slightly nodded; this makes the resting gaze match the portrait
const HEAD_POSITION = new THREE.Vector3(0, 13.2, -0.12);
const REPLACED = ["Plane007", "hair", "Ear001", "Eyebrow", "EYEs001", "Neck"];

export const loadHead = (loader: GLTFLoader) =>
  Promise.all([
    loader.loadAsync("/models/me-head-2.glb"),
    new THREE.TextureLoader().loadAsync("/models/me-skin-2.webp"),
    new THREE.TextureLoader().loadAsync("/models/me-neck-2.webp"),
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
vec2 p = vec2(402. + vFace.x * 100., 117. + vMapUv.y * 301.);
float k = 1. / 301.;
vec2 at = vMapUv;
at.y += uBrow * k * smoothstep(262., 246., p.y) * smoothstep(195., 232., p.y);
vec3 skin = texture2D(map, at).rgb;
bool l = p.x < 402.;
float t = clamp(l ? (p.x - 336.) / 43.5 : (p.x - 424.5) / 44., 0., 1.);
float corner = l ? mix(271., 269.5, t) : mix(269.5, 271.5, t), arc = pow(4. * t * (1. - t), .8);
float upper = corner - 9. * arc, lower = corner + (l ? 3.2 : 2.7) * arc;
float edge = mix(upper - .5, lower, uBlink), shut = smoothstep(0., .12, uBlink) * smoothstep(0., .06, t) * smoothstep(1., .94, t) * step(.1, vFace.z);
// The lid is the skin between crease and brow, drawn down over the eye.
float from = l ? mix(255., 253.5, t) : mix(252.5, 255., t), s = clamp((p.y - upper + 5.) / (edge - upper + 5.), 0., 1.);
vec3 lid = texture2D(map, vMapUv + vec2(0., (from + s * 2.2 - p.y) * k), 2.5).rgb;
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
      .replace("#include <lights_fragment_end>", "#include <lights_fragment_end>\nreflectedLight.directSpecular *= .08; reflectedLight.indirectSpecular *= .08;");
    if (face) shader.fragmentShader = shader.fragmentShader.replace("#include <map_fragment>", FACE_MAP);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vFace; uniform float uSize;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvFace = position * uSize;");
  };
  material.customProgramCacheKey = () => (face ? "me-face" : "me-skin");
  return material;
}

// Jacket front and open shirt, drawn flat and projected onto the torso.
const NAVY = "#16203c", LAPEL = "#1a2546", SHIRT = "#eef0f6";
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
    c.fillStyle = tone(NAVY, "#808080");
    c.fillRect(-2, 6, 4, 7);
    shape(tone(SHIRT, "#606060"), [[-0.56, 11.5], [0.56, 11.5], [0.56, 10.8], [0, 8.75], [-0.56, 10.8]]);
    line(tone("#c3c6d2", "#505050"), 0.015, [[0, 10.8], [0, 8.8]]);
    for (const s of [-1, 1]) {
      const lapel = [[0.54, 11.4], [0.86, 11.18], [1.05, 11.12], [0.03, 8.72], [0, 8.85], [0.57, 10.8]].map(([x, y]) => [x * s, y]);
      shape(tone(LAPEL, "#c8c8c8"), lapel);
      line(tone("#080c18", "#303030"), 0.022, lapel.slice(1, 4));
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
  const kept: number[] = [];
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
    // Drop the original round neckline: the open shirt and neck replace it.
    const x = Math.min(...[a, b, c].map((v) => Math.abs(position.getX(v))));
    const y = Math.max(...[a, b, c].map((v) => position.getY(v)));
    const wide = Math.max(...[a, b, c].map((v) => Math.abs(position.getX(v))));
    const hidden = (x < 0.64 && y > (front ? 11.2 : 11.8)) || (front && wide < 0.5 && y > 10.8);
    if (!hidden) kept.push(a, b, c);
  }
  geometry.setIndex(kept);
  geometry.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  geometry.setAttribute("color", new THREE.BufferAttribute(color, 3));
  body.geometry = geometry;
  body.material = new THREE.MeshStandardMaterial({ ...suitTextures(), bumpScale: 3, roughness: 0.8, vertexColors: true, side: THREE.DoubleSide });
}

export function dressCharacter(
  character: THREE.Object3D,
  [head, face, throat]: Awaited<ReturnType<typeof loadHead>>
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
  throat.colorSpace = THREE.SRGBColorSpace;
  throat.flipY = false;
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
  headMesh.rotation.x = HEAD_TILT;
  attach("spine006", headMesh, HEAD_POSITION, HEAD_SCALE);
  for (const name of ["earL", "earR"]) {
    const mesh = part(name);
    mesh.material = photoMaterial({ map: face });
    mesh.rotation.x = HEAD_TILT;
    attach("spine006", mesh, HEAD_POSITION, HEAD_SCALE);
  }
  // Neck and clothes are modelled in the rig's own space.
  const origin = new THREE.Vector3();
  part("neck").material = photoMaterial({ map: throat });
  attach("spine003", part("neck"), origin, 1);
  for (const [name, color] of Object.entries({ collar: SHIRT, shirtL: SHIRT, shirtR: SHIRT, jacket: LAPEL })) {
    part(name).material = cloth(color);
    attach("spine003", part(name), origin, 1);
  }

  dressTorso(character.getObjectByName("BODYSHIRT") as THREE.SkinnedMesh);
  const recolor: Record<string, THREE.Material> = {
    Hand: new THREE.MeshStandardMaterial({ color: new THREE.Color(0.7, 0.37, 0.265), roughness: 0.6 }),
    Pant: cloth(NAVY),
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
