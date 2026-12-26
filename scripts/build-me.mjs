// Sculpts the portfolio character's head, ears, neck, shirt and jacket collar, and writes public/models/me-head-6.glb.
// Run: node scripts/build-me.mjs [points.json for the texture script]   (distance fields -> surface nets -> quantised GLB)
import { readFileSync, writeFileSync } from "node:fs";
import assert from "node:assert";
const { sqrt, abs, min, max, hypot, ceil } = Math;
const clamp = (v, a = 0, b = 1) => min(b, max(a, v)), mix = (a, b, t) => a + (b - a) * t;
const smin = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * 0.25; };
const smax = (a, b, k) => -smin(-a, -b, k);

// Head: a grid wrapped around the measured outline, so its front view is the portrait's silhouette.
// Head units: 100 px of the portrait = 1, origin between the eyes. Clothes use the character's own units.
const { outline, depth, origin, ears, neck: neckBox, torso, profile, ear: earShape } = JSON.parse(readFileSync(new URL("me-measurements.json", import.meta.url)));
const ss = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
// Monotone cubic through table rows [y, ...values]: smooth, and never overshoots a measurement.
function curve(rows, col) {
  const n = rows.length, X = rows.map((r) => r[0]), Y = rows.map((r) => r[col]);
  const s = X.slice(1).map((x, i) => (Y[i + 1] - Y[i]) / (x - X[i]));
  const m = X.map((_, i) => (i === 0 ? s[0] : i === n - 1 ? s[n - 2] : s[i - 1] * s[i] <= 0 ? 0 : (2 * s[i - 1] * s[i]) / (s[i - 1] + s[i])));
  return (x) => { let i = 0; while (i < n - 2 && x > X[i + 1]) i++; const h = X[i + 1] - X[i], u = clamp((x - X[i]) / h), v = 1 - u; return Y[i] * (1 + 2 * u) * v * v + h * m[i] * u * v * v + Y[i + 1] * u * u * (3 - 2 * u) - h * m[i + 1] * u * u * v; };
}
const [left, right] = [1, 2].map((c) => curve(outline, c)), [front, side, back] = [1, 2, 3].map((c) => curve(depth, c));
const g = (x, y, cx, cy, sx, sy) => Math.exp(-(((x - cx) / sx) ** 2) - ((y - cy) / sy) ** 2);
const noseHeight = curve([[250, 0], [262, 0.03], [275, 0.08], [290, 0.17], [300, 0.24], [308, 0.28], [314, 0.24], [321, 0.07], [328, 0]], 1);
const noseWidth = curve([[250, 9], [265, 9], [290, 12], [308, 17], [328, 18]], 1);
// Relief of the features on top of the smooth head, placed at their photo positions.
const relief = (x0, y, x = x0 + 1.5) =>
  (y > 250 && y < 328 ? noseHeight(y) * Math.exp(-Math.pow(abs(x - 403.5) / noseWidth(y), 2.4)) : 0) +
  0.1 * (g(x, y, 384, 311, 9, 9) + g(x, y, 424, 310, 9, 9)) -
  0.11 * (g(x, y, 358, 263, 27, 14) + g(x, y, 446, 261, 27, 14)) +
  0.06 * (g(x, y, 357, 267, 15, 9) + g(x, y, 447, 265, 15, 9)) +
  0.04 * (g(x, y, 352, 244, 30, 10) + g(x, y, 455, 242, 30, 10)) +
  0.04 * (g(x, y, 343, 297, 24, 20) + g(x, y, 465, 296, 24, 20)) +
  0.07 * g(x, y, 404, 345, 36, 17) + 0.03 * (g(x, y, 404, 341, 26, 5) + g(x, y, 404, 354, 22, 5)) -
  0.04 * g(x, y, 404, 369, 26, 7) + 0.05 * g(x, y, 404, 395, 26, 13);

// The real profile: whatever the forms above miss along the middle of the face is made up here, fading out to the cheeks.
const middle = curve(profile, 1), reach = curve([[160, 60], [240, 45], [262, 12], [290, 12], [303, 15], [314, 17], [322, 20], [330, 30], [350, 34], [369, 34], [390, 38], [412, 45]], 1);
const missing = (y) => (y < 165 || y > 412 ? 0 : (middle(y) - front(y) - relief(402, y)) * ss(165, 175, y) * ss(412, 408, y));
const cheek = curve([[117, 0.86], [250, 0.86], [285, 0.74], [350, 0.74], [385, 0.8], [418, 0.86]], 1);

function grid(cols, rows, at, closed = true) {
  const P = [], N = [], UV = [], I = [], e = 1e-3;
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
    const u = i / cols, v = j / rows, a = at(u, v);
    const v0 = max(v - e, closed ? 1e-4 : 0), v1 = min(v + e, closed ? 1 - 1e-4 : 1);
    const du = at(u + e, clamp(v, 1e-3, 0.999)).map((q, k) => q - at(u - e, clamp(v, 1e-3, 0.999))[k]), dv = at(u, v1).map((q, k) => q - at(u, v0)[k]);
    const c = [dv[1] * du[2] - dv[2] * du[1], dv[2] * du[0] - dv[0] * du[2], dv[0] * du[1] - dv[1] * du[0]], l = hypot(...c) || 1;
    P.push(...a); N.push(...c.map((q) => q / l)); UV.push(u, v);
    if (i < cols && j < rows) { const o = j * (cols + 1) + i, w = o + cols + 1; I.push(o, w, o + 1, o + 1, w, w + 1); }
  }
  return { P, N, UV, I };
}
const [top, bottom] = [outline[0][0], outline.at(-1)[0]];
// u: angle around the head (0.5 = face). v: photo row. The texture script uses the same mapping.
function headPoint(u, v) {
  const y = top + (bottom - top) * v, a = (u - 0.5) * 2 * Math.PI, L = left(y), R = right(y);
  const x = (L + R) / 2 + ((R - L) / 2) * Math.sin(a), c = Math.cos(a), s = side(y);
  const z = c > 0 ? s + (front(y) - s) * Math.pow(c, cheek(y)) + (relief(x, y) + missing(y) * Math.exp(-((abs(x - 403.5) / reach(y)) ** 2.4))) * ss(0.1, 0.5, c) : s + (s - back(y)) * c;
  return [(x - origin[0]) / 100, (origin[1] - y) / 100, z];
}
// The site's camera shrinks what lies further back. Undo that, so its front view is the photo itself.
const HEAD = { scale: 0.78, y: 13.08, z: -0.12 }, CAMERA = 24.7, FACE = 0.73; // keep HEAD in step with dressCharacter.ts
const NECK = { scale: 0.85, y: 13.2 }; // how the portrait is laid on the neck
const unshrink = ([x, y, z], cy = NECK.y) => { const k = (CAMERA - z) / (CAMERA - FACE); return [x * k, cy + (y - cy) * k, z]; };
const unshrinkHead = ([x, y, z]) => { const p = unshrink([x, y, HEAD.z + z * HEAD.scale], 0); return [p[0], p[1], z]; };

// Ear: a thin plate with the outline and folds traced from a side photo, as height above its own plane.
const segment = (p, a, b) => { const [x, y] = [b[0] - a[0], b[1] - a[1]], t = clamp(((p[0] - a[0]) * x + (p[1] - a[1]) * y) / (x * x + y * y)); return hypot(p[0] - a[0] - x * t, p[1] - a[1] - y * t); };
const path = (p, line) => line.slice(1).reduce((d, b, i) => min(d, segment(p, line[i], b)), 9);
const inside = (p, loop) => {
  let odd = false, d = 9;
  loop.forEach((b, i) => { const a = loop.at(i - 1); d = min(d, segment(p, a, b)); if (a[1] > p[1] !== b[1] > p[1] && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) odd = !odd; });
  return odd ? -d : d;
};
// Rounds the corners of a traced line (Chaikin).
const round = (line, closed) => { for (let k = 0; k < 2; k++) line = line.flatMap((a, i) => { const b = line[(i + 1) % line.length]; return !closed && i === line.length - 1 ? [a] : [[0.75 * a[0] + 0.25 * b[0], 0.75 * a[1] + 0.25 * b[1]], [0.25 * a[0] + 0.75 * b[0], 0.25 * a[1] + 0.75 * b[1]]]; }); return line; };
const [rim, helix, antihelix, bowl] = [round(earShape.outline, true), round(earShape.helix), round(earShape.antihelix), round(earShape.bowl, true)];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const earSpace = (at, s, wide) => (x, y, z) => { const d = [(x - at[0]) * s, y - at[1], z - at[2]]; return [dot(d, earShape.u) / wide, dot(d, earShape.w), dot(d, earShape.n)]; };
const ear = (...of) => (x, y, z) => {
  const [u, w, n] = earSpace(...of)(x, y, z), p = [u, w], bump = (d, wide) => Math.exp(-((d / wide) ** 2));
  const h = -0.045 + 0.062 * bump(path(p, helix), 0.034) + 0.05 * bump(path(p, antihelix), 0.04) - 0.075 * ss(0.02, -0.06, inside(p, bowl))
    + 0.05 * bump(hypot(u, (w + 0.035) * 0.7), 0.035) + 0.03 * bump(hypot(u - 0.14, w + 0.27), 0.09); // tragus, lobe
  return smax(abs(n - h) * 0.8 - 0.02, inside(p, rim) * 0.9, 0.03);
};
// Neck: upright under the jaw, leaning forward into the chest, flat in front like the throat.
const throat = curve([[-12.9, 0.05], [-12.2, 0.1], [-11.9, 0.17], [-11.6, 0.32], [-11.4, 0.42], [-11.2, 0.53], [-10.9, 0.605], [-10.7, 0.64]], 1);
const neck = (u, v) => {
  const a = (u - 0.5) * 2 * Math.PI, y = 12.9 - 2.15 * v, f = throat(-y), c = Math.cos(a);
  const b = 0.9 + 0.13 * ss(12.3, 11.7, y);
  return unshrink([0.01 + (0.55 + 0.066 * ss(12.35, 11.8, y) - 0.05 * ss(11.7, 11.3, y)) * Math.sin(a), y, (f - b) / 2 + ((f + b) / 2) * Math.sign(c) * abs(c) ** mix(0.92, 0.55, ss(12, 11.3, y))]);
};

// Cloth: a strip lofted through rows of [inner, middle, outer] points, from the front round to the back of the neck.
function strip(half, thick) {
  const full = [...half, ...half.slice(0, -1).reverse().map((row) => row.map(([x, y, z]) => [-x, y, z]))];
  const c = [0, 1, 2].map((p) => [0, 1, 2].map((a) => curve(full.map((row, i) => [i, row[p][a]]), 1)));
  const at = (u, t) => c.map((p) => p.map((f) => f(u * (full.length - 1)))).reduce((s, p, i) => s.map((q, a) => q + p[a] * [(1 - t) * (1 - 2 * t), 4 * t * (1 - t), t * (2 * t - 1)][i]), [0, 0, 0]);
  // v runs over the outside and back along the inside, which gives the cloth its thickness.
  return (u, v) => {
    const t = v < 0.5 ? v * 2 : 2 - v * 2, [x, y, z] = at(u, t), e = thick * (v < 0.5 ? 1 : -1) * Math.sqrt(max(0, 1 - (2 * t - 1) ** 8)) * min(1, u * 60, (1 - u) * 60);
    const r = hypot(x, z + 0.4) || 1;
    return unshrink([x + (e * x) / r, y + e * 0.5, z + (e * (z + 0.4)) / r]);
  };
}
const collar = strip([
  [[0.33, 11.37, 0.49], [0.5, 11.27, 0.56], [0.65, 11.13, 0.57]],
  [[0.46, 11.66, 0.3], [0.6, 11.58, 0.38], [0.7, 11.42, 0.45]],
  [[0.565, 11.9, 0.02], [0.655, 11.82, 0.08], [0.72, 11.65, 0.17]],
  [[0.63, 12.12, -0.42], [0.665, 12.05, -0.42], [0.68, 11.8, -0.42]],
  [[0.44, 12.2, -0.9], [0.46, 12.14, -0.93], [0.47, 11.9, -0.93]],
  [[0, 12.23, -1.06], [0, 12.17, -1.09], [0, 11.9, -1.09]],
], 0.016);
const jacket = strip([
  [[0.587, 11.15, 0.6], [0.78, 11.2, 0.58], [0.97, 11.25, 0.49]],
  [[0.63, 11.55, 0.44], [0.83, 11.6, 0.4], [1.05, 11.63, 0.29]],
  [[0.66, 11.86, 0.14], [0.82, 11.87, 0.12], [1.08, 11.81, 0.06]],
  [[0.67, 12.03, -0.4], [0.78, 12.01, -0.41], [1.02, 11.92, -0.42]],
  [[0.6, 12.07, -0.75], [0.69, 12.01, -0.79], [0.88, 11.79, -0.84]],
  [[0.36, 12.09, -1.0], [0.42, 12.02, -1.08], [0.52, 11.7, -1.05]],
  [[0, 12.1, -1.11], [0, 12.04, -1.18], [0, 11.68, -1.13]],
], 0.02); // from the shoulder back, the outer edge lies on the measured jacket
// Shirt and lapels lie on the measured jacket body.
const depths = Array.from({ length: 14 }, (_, i) => curve(torso, i + 1));
const chest = (x, y) => { const q = min(abs(x) * 10, 12.999), i = Math.floor(q); return mix(depths[i](-y), depths[i + 1](-y), q - i); };
const open = curve([[-11.5, 0.39], [-11.37, 0.285], [-11.25, 0.18], [-11.14, 0.1], [-11, 0.045], [-10.8, 0], [-8, 0]], 1);
const fold = curve([[-11.5, 0.6], [-11.1, 0.585], [-10.7, 0.53], [-10, 0.335], [-9.3, 0.14], [-8.8, 0.02], [-8.6, 0.02]], 1); // where the lapel turns back
const shirt = (s) => (u, v) => {
  const y = 11.45 - 2.65 * v, a = open(-y) - (s > 0 ? 0.04 * ss(10.95, 10.8, y) : 0), b = max(a, fold(-y) + 0.05), x = s > 0 ? mix(a, b, u) : mix(-b, -a, u);
  const roll = 0.02 * ss(0, 0.05, abs(x) - a) * ss(10.4, 10.8, y), placket = 0.012 * ss(0.075, 0.06, abs(x)) * ss(10.95, 10.8, y) * (s > 0 ? 1.4 : 0);
  return unshrink([x, y, chest(x, y) + 0.02 + roll + placket]);
};
const edge = curve([[0, 1.07], [0.1, 1.04], [0.45, 0.72], [0.8, 0.26], [1, 0.05]], 1);
const lapel = (s) => (u, v) => {
  const w = s > 0 ? u : 1 - u, y0 = mix(11.21, 8.78, v), y1 = mix(11.06, 8.68, v), x = mix(fold(-y0), edge(v), w), y = mix(y0, y1, w);
  const puff = Math.sqrt(clamp(w * 9) * clamp((1 - w) * 16) * clamp(v * 30) * clamp((1 - v) * 30));
  return unshrink([x * s, y, chest(x, y) + 0.004 + (0.05 + 0.035 * (1 - w)) * puff]);
};

function surface(f, lo, hi, h) {
  const [nx, ny, nz] = [0, 1, 2].map((i) => ceil((hi[i] - lo[i]) / h) + 1), id = (i, j, k) => i + nx * (j + ny * k);
  const V = new Float32Array(nx * ny * nz), vi = new Int32Array(V.length).fill(-1), P = [], I = [];
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) V[id(i, j, k)] = f(lo[0] + i * h, lo[1] + j * h, lo[2] + k * h);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let n = 0, sx = 0, sy = 0, sz = 0;
    const edge = (a, b) => { const p = V[id(i + a[0], j + a[1], k + a[2])], q = V[id(i + b[0], j + b[1], k + b[2])]; if (p < 0 !== q < 0) { const t = p / (p - q); sx += mix(a[0], b[0], t); sy += mix(a[1], b[1], t); sz += mix(a[2], b[2], t); n++; } };
    for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) { edge([0, a, b], [1, a, b]); edge([a, 0, b], [a, 1, b]); edge([a, b, 0], [a, b, 1]); }
    if (n) { vi[id(i, j, k)] = P.length / 3; P.push(lo[0] + (i + sx / n) * h, lo[1] + (j + sy / n) * h, lo[2] + (k + sz / n) * h); }
  }
  const quad = (a, b, c, d, s) => (s ? I.push(a, b, c, a, c, d) : I.push(a, c, b, a, d, c));
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const o = V[id(i, j, k)] < 0;
    if (o !== V[id(i + 1, j, k)] < 0) quad(vi[id(i, j - 1, k - 1)], vi[id(i, j, k - 1)], vi[id(i, j, k)], vi[id(i, j - 1, k)], o);
    if (o !== V[id(i, j + 1, k)] < 0) quad(vi[id(i - 1, j, k - 1)], vi[id(i - 1, j, k)], vi[id(i, j, k)], vi[id(i, j, k - 1)], o);
    if (o !== V[id(i, j, k + 1)] < 0) quad(vi[id(i - 1, j - 1, k)], vi[id(i, j - 1, k)], vi[id(i, j, k)], vi[id(i - 1, j, k)], o);
  }
  const N = P.map(() => 0), e = h * 0.6;
  for (let q = 0; q < P.length; q += 3) { const [x, y, z] = P.slice(q, q + 3), g = [f(x + e, y, z) - f(x - e, y, z), f(x, y + e, z) - f(x, y - e, z), f(x, y, z + e) - f(x, y, z - e)], l = hypot(...g) || 1; for (let a = 0; a < 3; a++) N[q + a] = g[a] / l; }
  return { P, N, I };
}

const earAt = { earL: [earShape.left, -1, 0.87], earR: [earShape.right, 1, 1] }; // his right ear is the narrower one
const parts = {
  head: grid(160, 140, (u, v) => unshrinkHead(headPoint(u, 0.5 - Math.cos(v * Math.PI) / 2))),
  earL: surface(ear(...earAt.earL), [-1.32, -0.8, -0.72], [-0.8, 0.16, 0.16], 0.0125),
  earR: surface(ear(...earAt.earR), [0.84, -0.78, -0.7], [1.36, 0.18, 0.18], 0.0125),
  neck: grid(64, 40, neck, false),
  collar: grid(120, 28, collar),
  jacket: grid(120, 28, jacket),
  shirtL: grid(32, 80, shirt(-1), false),
  shirtR: grid(32, 80, shirt(1), false),
  lapelL: grid(24, 60, lapel(-1), false),
  lapelR: grid(24, 60, lapel(1), false),
};
// The grid is squeezed towards crown and chin; v in the texture stays linear in photo rows.
for (let i = 1; i < parts.head.UV.length; i += 2) parts.head.UV[i] = 0.5 - Math.cos(parts.head.UV[i] * Math.PI) / 2;
const flat = {}; // positions as the photos see them, for the texture script
for (const [name, [u0, v0, du, dv]] of Object.entries(ears)) {
  const { P } = parts[name];
  flat[name] = { P: [...P], N: parts[name].N, I: parts[name].I };
  parts[name].UV = [];
  for (let i = 0; i < P.length; i += 3) {
    const [u, w] = earSpace(...earAt[name])(...P.slice(i, i + 3));
    parts[name].UV.push(u0 + du * clamp((w + 0.4) / 0.84), v0 + dv * clamp((u + 0.05) / 0.52));
    P.splice(i, 3, ...unshrinkHead(P.slice(i, i + 3)));
  }
}
if (process.argv[2]) {
  const [cols, rows] = [256, 256];
  flat.head = { P: Array.from({ length: (cols + 1) * (rows + 1) }, (_, i) => headPoint((i % (cols + 1)) / cols, Math.floor(i / (cols + 1)) / rows)).flat() };
  for (const name of ["earL", "earR"]) flat[name].UV = parts[name].UV;
  writeFileSync(process.argv[2], JSON.stringify(flat));
}
// The neck wears the photo straight from the front.
parts.neck.UV = Array.from({ length: parts.neck.P.length / 3 }, (_, i) => {
  const [x, y, z] = parts.neck.P.slice(i * 3, i * 3 + 3), k = (CAMERA - z) / (CAMERA - FACE), [x0, y0, x1, y1] = neckBox, px = 100 / NECK.scale;
  return [clamp((origin[0] + (x / k) * px - x0) / (x1 - x0)), clamp((origin[1] - ((y - NECK.y) / k) * px - y0) / (y1 - y0))];
}).flat();
// Self-check: the face's front silhouette must stay within half a pixel of the measurements.
for (const [y, L, Rr] of outline) { const v = (y - top) / (bottom - top); assert(abs(headPoint(0.25, v)[0] * 100 + origin[0] - L) < 0.5 && abs(headPoint(0.75, v)[0] * 100 + origin[0] - Rr) < 0.5, `outline at ${y}`); }
const chunks = [], json = { asset: { version: "2.0", generator: "build-me.mjs" }, extensionsUsed: ["KHR_mesh_quantization"], extensionsRequired: ["KHR_mesh_quantization"], scene: 0, scenes: [{ nodes: [] }], nodes: [], meshes: [], accessors: [], bufferViews: [], buffers: [] };
let offset = 0;
const view = (typed, target, byteStride) => { const b = Buffer.from(typed.buffer), pad = Buffer.alloc((4 - (b.length % 4)) % 4); json.bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: b.length, target, ...(byteStride && { byteStride }) }); chunks.push(b, pad); offset += b.length + pad.length; return json.bufferViews.length - 1; };
for (const [name, { P, N, I, UV }] of Object.entries(parts)) {
  const n = P.length / 3, m = P.reduce((a, v) => max(a, abs(v)), 0), p = new Int16Array(n * 4), q = new Int8Array(n * 4);
  assert(n > 100 && n < 65536, `${name}: ${n} vertices`);
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (let i = 0; i < n; i++) for (let a = 0; a < 3; a++) { const v = Math.round((P[i * 3 + a] / m) * 32767); p[i * 4 + a] = v; lo[a] = min(lo[a], v); hi[a] = max(hi[a], v); q[i * 4 + a] = Math.round(N[i * 3 + a] * 127); }
  const A = json.accessors.length;
  json.accessors.push({ bufferView: view(p, 34962, 8), componentType: 5122, normalized: true, count: n, type: "VEC3", min: lo, max: hi }, { bufferView: view(q, 34962, 4), componentType: 5120, normalized: true, count: n, type: "VEC3" }, { bufferView: view(new Uint16Array(I), 34963), componentType: 5123, count: I.length, type: "SCALAR" });
  if (UV) json.accessors.push({ bufferView: view(new Uint16Array(UV.map((v) => Math.round(v * 65535))), 34962), componentType: 5123, normalized: true, count: n, type: "VEC2" });
  json.scenes[0].nodes.push(json.nodes.length);
  json.nodes.push({ name, mesh: json.meshes.length, scale: [m, m, m] });
  json.meshes.push({ name, primitives: [{ attributes: { POSITION: A, NORMAL: A + 1, ...(UV && { TEXCOORD_0: A + 3 }) }, indices: A + 2 }] });
  console.log(name, n, "vertices");
}
json.buffers.push({ byteLength: offset });
let text = JSON.stringify(json); text += " ".repeat((4 - (text.length % 4)) % 4);
const u32 = (...v) => Buffer.from(new Uint32Array(v).buffer), bin = Buffer.concat(chunks);
const glb = Buffer.concat([u32(0x46546c67, 2, 28 + text.length + bin.length, text.length, 0x4e4f534a), Buffer.from(text), u32(bin.length, 0x4e4942), bin]);
writeFileSync(new URL("../public/models/me-head-6.glb", import.meta.url), glb);
console.log("me-head-6.glb", (glb.length / 1024).toFixed(0), "KB");
