import * as THREE from "three";
import { GLTFLoader, mergeVertices } from "three-stdlib";

// Puts Shoaib's head and a suit on the rigged character. Meshes come from
// scripts/build-me.mjs; the original face stays in the rig, hidden, because
// its blink and eyebrow tracks drive the new face.
const HEAD_SCALE = 0.78;
const HEAD_TILT = -0.08; // the rig rests slightly nodded; this makes the resting gaze match the portrait
const HEAD_POSITION = new THREE.Vector3(0, 13.08, -0.12);
const REPLACED = ["Plane007", "hair", "Ear001", "Eyebrow", "EYEs001", "Neck"];

export const loadHead = (loader: GLTFLoader) =>
  Promise.all([
    loader.loadAsync("/models/me-head-4.glb"),
    new THREE.TextureLoader().loadAsync("/models/me-skin-3.webp"),
    new THREE.TextureLoader().loadAsync("/models/me-neck-2.webp"),
  ]);

// The portrait already contains its own light, so skin is shown mostly as
// photographed (uGlow follows the scene's lights-on fade) plus a little live light.
/** Light arriving from behind him; the room sets it from the sky. */
export const rimLight = new THREE.Color(0);
const uniforms = {
  uRim: { value: rimLight },
  uGlow: { value: 0 },
  uBlink: { value: 0 },
  uBrow: { value: 0 },
};

// Fresnel rim, plus light that has travelled through thin skin and come out red (a cheap subsurface scatter).
const RIM = (skin: string) => /* glsl */ `
{
  float graze = 1. - clamp(dot(normal, normalize(vViewPosition)), 0., 1.);
  outgoingLight += uRim * (pow(graze, 4.) * .16 + pow(graze, 1.7) * vec3(1., .3, .14) * ${skin});
}
#include <opaque_fragment>`;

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

// Behind the ears the portrait has no skin to show: an even tone there, with the haircut fading into it.
const NAPE = /* glsl */ `
#include <map_fragment>
float back = smoothstep(.2, -.25, vFace.z);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.45, .23, .135) * (.82 + .18 * smoothstep(12.5, 11.9, vFace.y)), back);
// What the collars should cover is shirt, or a strip of skin shows beside them from the side.
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.62, .65, .7), step(vFace.y, 11.8) * smoothstep(.0, .02, abs(vFace.x) - .385 - (vFace.y - 11.37) * .44));
float fuzz = fract(sin(dot(floor(vec2(atan(vFace.x, vFace.z + .1) * 230., vFace.y * 80.)), vec2(12.9, 78.2))) * 43758.5);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.012, .009, .008), back * smoothstep(.1, 1., smoothstep(12.25, 12.58, vFace.y) + (fuzz - .5) * .35));`;

// The photo only knows the ear from the front. Seen from the side it is plain skin, shaded by the sculpted folds.
const EAR = /* glsl */ `
#include <map_fragment>
diffuseColor.rgb = mix(vec3(.6, .3, .185) * pow(vec3(vShade), vec3(1., 1.5, 1.6)), diffuseColor.rgb * vec3(.93, .82, .74), smoothstep(.88, .98, vFrontal));`;

function photoMaterial(options: THREE.MeshStandardMaterialParameters, part: "face" | "ear" | "neck" | "hand", size = 1) {
  const material = new THREE.MeshStandardMaterial({ roughness: 0.7, toneMapped: false, ...options });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms, { uSize: { value: size } });
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform vec3 uRim; uniform float uGlow, uBlink, uBrow; varying vec3 vFace;")
      .replace("#include <opaque_fragment>", RIM({ face: ".02", neck: ".03", ear: ".2", hand: ".07" }[part]))
      .replace("#include <emissivemap_fragment>", part === "hand" ? "totalEmissiveRadiance += diffuseColor.rgb * uGlow * .72; diffuseColor.rgb *= .55;" : "totalEmissiveRadiance += diffuseColor.rgb * uGlow; diffuseColor.rgb *= .3;")
      .replace("#include <lights_fragment_end>", "#include <lights_fragment_end>\nreflectedLight.directSpecular *= .08; reflectedLight.indirectSpecular *= .08;");
    if (part !== "hand") shader.fragmentShader = shader.fragmentShader.replace("#include <map_fragment>", { face: FACE_MAP, neck: NAPE, ear: EAR }[part]);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vFace; uniform float uSize;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvFace = position * uSize;");
  };
  if (part === "ear") {
    const base = material.onBeforeCompile;
    material.onBeforeCompile = (shader, renderer) => {
      base(shader, renderer);
      shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nattribute float _shade; varying float vShade, vFrontal;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvShade = _shade; vFrontal = normalize((inverse(modelMatrix) * vec4(cameraPosition, 1.)).xyz - position).z;");
      shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vShade, vFrontal;");
    };
  }
  material.customProgramCacheKey = () => "me-" + part;
  return material;
}

// Jacket closure, pockets and buttons, drawn flat and projected onto the torso.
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

// Sleeve thickness along the arm (the rig's arms lie flat along x). The original was one inflated tube.
const SLEEVE = [[1.3, 1], [1.9, 0.9], [3.2, 0.8], [4.4, 0.76], [5.34, 0.72], [5.36, 0.97], [6.1, 0.97]];
function tailor(source: THREE.BufferGeometry) {
  source = source.clone();
  source.deleteAttribute("uv");
  source.deleteAttribute("normal");
  delete source.morphAttributes.normal; // the rig's own correction for the old shading: it dents the new back
  const geometry = mergeVertices(source, 1e-4);
  const position = geometry.attributes.position;
  for (let i = 0; i < position.count; i++) {
    const x = Math.abs(position.getX(i));
    if (x < 0.9 || position.getY(i) < 10.2) continue;
    const along = THREE.MathUtils.smoothstep(x, 3.2, 5.3), [cy, cz] = [11.1 + along * 0.07, -0.32 + along * 0.04];
    const z = position.getZ(i) - cz;
    let y = position.getY(i) - cy;
    // A padded shoulder instead of a slope from the neck.
    if (y > 0) y += 0.24 * (y / 0.68) * Math.exp(-(((x - 1.5) / 0.42) ** 2));
    const next = Math.max(1, SLEEVE.findIndex(([at]) => at > x)), [a, b] = [SLEEVE[next - 1], SLEEVE[next]];
    const thick = x < 1.3 ? 1 : THREE.MathUtils.mapLinear(x, a[0], b[0], a[1], b[1]);
    position.setY(i, cy + y * thick);
    position.setZ(i, cz + z * thick);
  }
  // The mesh is coarse and split along seams: average normals over every vertex at the same spot, then over neighbours.
  geometry.computeVertexNormals();
  const normal = geometry.attributes.normal, index = geometry.index!, n = new THREE.Vector3();
  const spots = new Map<string, number>();
  const spot = Array.from({ length: position.count }, (_, i) => {
    const key = [position.getX(i), position.getY(i), position.getZ(i)].map((v) => Math.round(v * 500)).join();
    if (!spots.has(key)) spots.set(key, spots.size);
    return spots.get(key)!;
  });
  for (let pass = 0; pass < 4; pass++) {
    const sum = new Float32Array(spots.size * 3);
    for (let i = 0; i < index.count; i++)
      for (let j = 0, at = spot[index.getX(i)] * 3; j < 3; j++) {
        n.fromBufferAttribute(normal, index.getX(i - (i % 3) + j));
        sum[at] += n.x;
        sum[at + 1] += n.y;
        sum[at + 2] += n.z;
      }
    for (let i = 0; i < normal.count; i++) normal.setXYZ(i, ...n.fromArray(sum, spot[i] * 3).normalize().toArray());
  }
  return geometry;
}

// Creases at elbow, cuff and shoulder plus a fine weave, as height in the jacket's rest pose.
const CLOTH = /* glsl */ `
float ax = abs(vRest.x), turn = atan(vRest.y - 11.1, vRest.z + .32);
float crease = sin(ax * 13. + turn * 1.6 + sin(turn * 2.) * 1.3) * exp(-pow((ax - 3.15) / .5, 2.)) * .022
  + sin(ax * 17. - turn * 2.3) * exp(-pow((ax - 4.9) / .4, 2.)) * .01
  + sin((ax - vRest.y) * 9. + turn) * exp(-pow((ax - 1.75) / .32, 2.)) * .012;
float close = 1. - smoothstep(.002, .012, length(fwidth(vRest)));
crease += sin((vRest.x + vRest.y) * 260.) * .0006 * close;
normal = perturbNormalArb(-vViewPosition, normal, dHdxy_fwd() + vec2(dFdx(crease), dFdy(crease)), faceDirection);`;

// Lets a separately modelled piece bend with the jacket: every vertex takes the bone weights of the jacket right behind it.
function wear(piece: THREE.Mesh, body: THREE.SkinnedMesh) {
  const { position: cloth, skinIndex, skinWeight } = body.geometry.attributes; // un-indexed: three vertices a triangle
  const source = piece.geometry, count = source.attributes.position.count;
  const geometry = new THREE.BufferGeometry().setIndex(source.index).setAttribute("normal", source.attributes.normal);
  const position = new THREE.BufferAttribute(new Float32Array(count * 3), 3); // the file's are 16-bit, scaled by the mesh
  for (let i = 0; i < count; i++) position.setXYZ(i, ...new THREE.Vector3().fromBufferAttribute(source.attributes.position, i).multiply(piece.scale).toArray());
  geometry.setAttribute("position", position);
  const [index, weight] = [new Uint16Array(count * 4), new Float32Array(count * 4)];
  const front: number[][] = []; // seen from the front the jacket is flat: [first vertex, x and y of each corner, 1 / area]
  for (let t = 0; t < cloth.count; t += 3) {
    const [ax, ay, bx, by, cx, cy] = [0, 1, 2].flatMap((k) => [cloth.getX(t + k), cloth.getY(t + k)]);
    const area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
    if (cloth.getZ(t) > 0 && Math.abs(ax) < 1.6 && Math.abs(area) > 1e-9) front.push([t, ax, ay, bx, by, cx, cy, 1 / area]);
  }
  for (let i = 0; i < count; i++) {
    const [x, y] = [position.getX(i), position.getY(i)];
    let [best, inside, u, v] = [0, -Infinity, 0, 0];
    for (let f = 0; f < front.length; f++) {
      const [t, ax, ay, bx, by, cx, cy, k] = front[f];
      const p = ((x - ax) * (cy - ay) - (cx - ax) * (y - ay)) * k, q = ((bx - ax) * (y - ay) - (x - ax) * (by - ay)) * k;
      const least = Math.min(p, q, 1 - p - q);
      if (least > inside) [best, inside, u, v] = [t, least, p, q];
      if (least >= 0) {
        front.unshift(...front.splice(f, 1)); // the next vertex is a neighbour: look here first
        break;
      }
    }
    const bones = new Map<number, number>();
    [1 - u - v, u, v].forEach((share, k) => {
      for (let j = 0; j < 4; j++) bones.set(skinIndex.getComponent(best + k, j), (bones.get(skinIndex.getComponent(best + k, j)) ?? 0) + THREE.MathUtils.clamp(share, 0, 1) * skinWeight.getComponent(best + k, j));
    });
    const top = [...bones].sort((a, b) => b[1] - a[1]).slice(0, 4), total = top.reduce((sum, [, w]) => sum + w, 0);
    console.assert(total > 0.5, "clothing vertex without a bone", piece.name, i);
    top.forEach(([bone, w], j) => {
      index[i * 4 + j] = bone;
      weight[i * 4 + j] = w / total;
    });
  }
  geometry.setAttribute("skinIndex", new THREE.BufferAttribute(index, 4));
  geometry.setAttribute("skinWeight", new THREE.BufferAttribute(weight, 4));
  const worn = new THREE.SkinnedMesh(geometry, piece.material);
  worn.bind(body.skeleton, body.bindMatrix);
  worn.frustumCulled = false;
  body.parent!.add(worn);
}

// Short hair standing off the scalp in thin layers, coloured by the portrait underneath.
function haircut(head: THREE.Mesh, face: THREE.Texture) {
  const LAYERS = 7;
  const material = new THREE.MeshBasicMaterial({ map: face, toneMapped: false });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms, { uSize: { value: head.scale.x } });
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float uSize; varying vec3 vFace; varying float vLayer;")
      .replace("#include <begin_vertex>", `vLayer = float(gl_InstanceID + 1) / ${LAYERS}.;
        vec3 transformed = position + normal * vLayer * mix(.012, .034, smoothstep(.45, 1., position.y * uSize)) / uSize; // faded sides, longer top
         vFace = position * uSize;`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float uGlow; varying vec3 vFace; varying float vLayer;\nfloat hash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }")
      .replace("#include <map_fragment>", /* glsl */ `
        vec3 under = texture2D(map, vMapUv, 2.).rgb;
        float row = 266. - vFace.y * 100.;
        float dark = 1. - smoothstep(.02, .075, dot(under, vec3(.33)));
        float scalp = dark * max(smoothstep(215., 195., row), smoothstep(.45, .2, vFace.z)) * smoothstep(338., 318., row);
        scalp *= smoothstep(.3, .42, length((vec3(abs(vFace.x), vFace.yz) - vec3(.95, -.34, -.1)) * vec3(.6, .75, 1.))); // no strands through the ears
        // Straight strands: combed down at the sides, forward on top, each a long thin cell.
        vec3 lean = vFace + vec3(sin(vFace.y * 9. + vFace.z * 7.) * .012, 0., 0.);
        bool above = vFace.y + (hash(floor(vFace * 60.)) - .5) * .3 > .95;
        vec3 q = lean * (above ? vec3(105., 40., 13.) : vec3(105., 11., 105.)) + vec3(0., vLayer * .5, -vLayer * .5), cell = floor(q);
        float grow = hash(cell), away = length(fract(q) - .5);
        if (grow * scalp < vLayer * .92 || away > .62 - vLayer * .22) discard;
        diffuseColor.rgb = (under * .5 + vec3(.006, .005, .005)) * (.5 + vLayer * .8 + grow * .3) * uGlow;`);
  };
  const hair = new THREE.InstancedMesh(head.geometry, material, LAYERS);
  for (let i = 0; i < LAYERS; i++) hair.setMatrixAt(i, new THREE.Matrix4());
  hair.frustumCulled = false;
  head.add(hair);
}

function dressTorso(body: THREE.SkinnedMesh) {
  const geometry = tailor(body.geometry).toNonIndexed();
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
  const suit = new THREE.MeshStandardMaterial({ ...suitTextures(), bumpScale: 3, roughness: 0.8, vertexColors: true, side: THREE.DoubleSide });
  suit.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vRest;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvRest = position;");
    shader.uniforms.uRim = uniforms.uRim;
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vRest; uniform vec3 uRim;").replace("#include <opaque_fragment>", RIM("0.")).replace("#include <normal_fragment_maps>", CLOTH);
  };
  body.material = suit;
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
  headMesh.material = photoMaterial({ map: face }, "face", headMesh.scale.x);
  const brow = bones.find((bone) => bone.name === "eyebrow_L");
  const browRest = brow?.position.y ?? 0;
  headMesh.onBeforeRender = (_renderer, scene) => {
    uniforms.uGlow.value = (0.8 * (scene as THREE.Scene).environmentIntensity) / 0.64;
    uniforms.uBlink.value = original.morphTargetInfluences?.[2] ?? 0;
    if (brow) uniforms.uBrow.value = THREE.MathUtils.clamp((brow.position.y - browRest) * 60, -4, 4);
  };
  haircut(headMesh, face);
  headMesh.rotation.x = HEAD_TILT;
  attach("spine006", headMesh, HEAD_POSITION, HEAD_SCALE);
  for (const name of ["earL", "earR"]) {
    const mesh = part(name);
    mesh.material = photoMaterial({ map: face }, "ear");
    mesh.rotation.x = HEAD_TILT;
    attach("spine006", mesh, HEAD_POSITION, HEAD_SCALE);
  }
  // Neck and clothes are modelled in the rig's own space.
  const origin = new THREE.Vector3();
  part("neck").material = photoMaterial({ map: throat }, "neck", part("neck").scale.x);
  attach("spine003", part("neck"), origin, 1);
  for (const [name, color] of Object.entries({ collar: SHIRT, jacket: LAPEL })) {
    part(name).material = cloth(color);
    attach("spine003", part(name), origin, 1);
  }

  const body = character.getObjectByName("BODYSHIRT") as THREE.SkinnedMesh;
  dressTorso(body);
  for (const [name, color] of Object.entries({ shirtL: SHIRT, shirtR: SHIRT, lapelL: LAPEL, lapelR: LAPEL })) {
    part(name).material = new THREE.MeshStandardMaterial({ color, roughness: 0.8, side: THREE.DoubleSide });
    wear(part(name), body);
  }
  const pearl = new THREE.MeshStandardMaterial({ color: "#9aa3b5", roughness: 0.35 });
  for (const [y, z] of [[10.55, 0.7], [10.05, 0.745], [9.55, 0.758]]) {
    wear(new THREE.Mesh(new THREE.SphereGeometry(0.036, 16, 10).scale(1, 1, 0.4).translate(-0.01, y, z), pearl), body);
  }
  const recolor: Record<string, THREE.Material> = {
    Hand: photoMaterial({ color: new THREE.Color(0.62, 0.345, 0.235) }, "hand"),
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
