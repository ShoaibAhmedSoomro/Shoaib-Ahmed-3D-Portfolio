// Sculpts the portfolio character's head, ears, neck, collar and tie knot, and writes public/models/me-head.glb.
// Run: node scripts/build-me.mjs   (distance fields -> surface nets -> quantised GLB)
import { readFileSync, writeFileSync } from "node:fs";
import assert from "node:assert";
const { sqrt, abs, min, max, hypot, ceil } = Math;
const clamp = (v, a = 0, b = 1) => min(b, max(a, v)), mix = (a, b, t) => a + (b - a) * t;
const smin = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * 0.25; };
const smax = (a, b, k) => -smin(-a, -b, k);

// Head: a grid wrapped around the measured outline, so its front view is the portrait's silhouette.
// Head units: 100 px of the 800x1000 portrait = 1, origin between the eyes.
const { outline, depth, origin, ears } = JSON.parse(readFileSync(new URL("me-measurements.json", import.meta.url)));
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
const relief = (x, y) =>
  (y > 250 && y < 328 ? noseHeight(y) * Math.exp(-Math.pow(abs(x - 403.5) / noseWidth(y), 2.4)) : 0) +
  0.1 * (g(x, y, 384, 311, 9, 9) + g(x, y, 424, 310, 9, 9)) -
  0.11 * (g(x, y, 358, 263, 27, 14) + g(x, y, 446, 261, 27, 14)) +
  0.06 * (g(x, y, 357, 267, 15, 9) + g(x, y, 447, 265, 15, 9)) +
  0.04 * (g(x, y, 352, 244, 30, 10) + g(x, y, 455, 242, 30, 10)) +
  0.04 * (g(x, y, 343, 297, 24, 20) + g(x, y, 465, 296, 24, 20)) +
  0.07 * g(x, y, 404, 345, 36, 17) + 0.03 * (g(x, y, 404, 341, 26, 5) + g(x, y, 404, 354, 22, 5)) -
  0.04 * g(x, y, 404, 369, 26, 7) + 0.05 * g(x, y, 404, 395, 26, 13);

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
  const z = c > 0 ? s + (front(y) - s) * Math.pow(c, 0.86) + relief(x, y) * ss(0.1, 0.5, c) : s + (s - back(y)) * c;
  return [(x - origin[0]) / 100, (origin[1] - y) / 100, z];
}

// Ear: a curved plate with a rolled rim, bowl, ridge, tragus and lobe, 28 degrees off the head.
const ear = (cx, cy, half, s) => (x, y, z) => {
  const X = (x - cx) * s, Z = -(z + 0.06), c = Math.cos(0.5), k = Math.sin(0.5), u = X * k + Z * c, n = X * c - Z * k, w = (y - cy) / half;
  const e = hypot((u - 0.2 - w * 0.05) / (0.235 + 0.025 * w), w) , q = (cu, cw, su, sw) => Math.exp(-(((u - cu) / su) ** 2) - ((w - cw) / sw) ** 2);
  const h = 0.055 * Math.exp(-(((e - 0.88) / 0.13) ** 2)) * ss(-0.75, -0.3, w) - 0.075 * q(0.15, -0.12, 0.085, 0.3) + 0.03 * q(0.26, 0.05, 0.035, 0.45) + 0.05 * q(0.045, -0.15, 0.03, 0.14);
  return smax(abs(n - h) * 0.8 - 0.024, (e - 1) * 0.2, 0.03);
};
const neck = (u, v) => { const a = u * 2 * Math.PI + Math.PI, y = -0.85 - 2.1 * v, r = 0.7 + 0.03 * v; return [0.05 + r * Math.sin(a), y, -0.3 + r * Math.cos(a) * 0.98]; };

// Collar and knot are in the character's bind space, relative to the neck (0, 12, -0.35).
const R = (y) => 0.64 + max(0, 0.62 - y) * 0.24;
// v runs down the outside of the collar and back up the inside, giving it real cloth thickness.
function collar(u, v) {
  const out = v < 0.5, t = out ? v * 2 : 2 - v * 2;
  const edge = 0.03 + 0.5 * t ** 1.7, round = edge + 2 * (Math.PI - edge) * u, sign = round > Math.PI ? -1 : 1, a = sign > 0 ? round : 2 * Math.PI - round;
  const high = 0.2 + 0.42 * ss(-0.35, 1.25, a) - 0.42 * ss(-0.35, 1.25, 0), hem = -0.46 + 0.42 * ss(0.5, 1.35, a);
  const y = high + (hem - high) * t, r = R(y) + (out ? 0.022 : -0.022) * Math.sqrt(1 - (2 * t - 1) ** 8) * min(1, u * 60, (1 - u) * 60);
  return [sign * r * Math.sin(a), y, r * Math.cos(a)];
}
function knot(x, y0, z) {
  const y = y0 - 0.02, X = abs(x), bow = smax(smax(abs(z - R(y) + 0.0) - 0.085, abs(y) - 0.17, 0.08), X - (0.15 + y * 0.32), 0.07);
  const tail = smax(max(abs(z - 0.74 + (y + 0.1) * 0.12 + 0.9 * max(0, -0.25 - y) ** 2) - 0.05, y, -1.3 - y), X - (0.1 - (y + 0.15) * 0.08), 0.03);
  return min(bow, tail);
}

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

const parts = {
  head: grid(132, 120, (u, v) => headPoint(u, 0.5 - Math.cos(v * Math.PI) / 2)),
  earL: surface(ear(-0.96, -0.39, 0.37, -1), [-1.35, -0.85, -0.7], [-0.75, 0.05, 0.25], 0.018),
  earR: surface(ear(0.96, -0.305, 0.365, 1), [0.75, -0.77, -0.7], [1.35, 0.13, 0.25], 0.018),
  neck: grid(48, 16, neck, false),
  collar: grid(120, 28, collar),
  knot: surface(knot, [-0.4, -1.4, -0.3], [0.4, 0.4, 1.1], 0.024),
};
// The grid is squeezed towards crown and chin; v in the texture stays linear in photo rows.
for (let i = 1; i < parts.head.UV.length; i += 2) parts.head.UV[i] = 0.5 - Math.cos(parts.head.UV[i] * Math.PI) / 2;
for (const [name, [x0, y0, x1, y1, u0, v0, du, dv]] of Object.entries(ears)) {
  const { P } = parts[name];
  parts[name].UV = [];
  for (let i = 0; i < P.length; i += 3) parts[name].UV.push(u0 + du * clamp((P[i] * 100 + origin[0] - x0) / (x1 - x0)), v0 + dv * clamp((origin[1] - P[i + 1] * 100 - y0) / (y1 - y0)));
}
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
writeFileSync(new URL("../public/models/me-head.glb", import.meta.url), glb);
console.log("me-head.glb", (glb.length / 1024).toFixed(0), "KB");
