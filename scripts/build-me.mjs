// Sculpts the portfolio character's head, collar and tie knot, and writes public/models/me.glb.
// Run: node scripts/build-me.mjs   (distance fields -> surface nets -> quantised GLB)
import { writeFileSync } from "node:fs";
import assert from "node:assert";
const { sqrt, abs, min, max, hypot, ceil } = Math;
const clamp = (v, a = 0, b = 1) => min(b, max(a, v)), mix = (a, b, t) => a + (b - a) * t;
const smin = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * 0.25; };
const smax = (a, b, k) => -smin(-a, -b, k);
const ell = (x, y, z, cx, cy, cz, a, b, c) => { const X = x - cx, Y = y - cy, Z = z - cz, k0 = hypot(X / a, Y / b, Z / c), k1 = hypot(X / a / a, Y / b / b, Z / c / c); return k1 < 1e-6 ? -min(a, b, c) : (k0 * (k0 - 1)) / k1; };
const cap = (x, y, z, a, b, r0, r1 = r0) => { const px = x - a[0], py = y - a[1], pz = z - a[2], bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], t = clamp((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz)); return hypot(px - bx * t, py - by * t, pz - bz * t) - mix(r0, r1, t); };

// Head units: 100 px of the 800x1000 portrait = 1, origin between the eyes (404, 265).
function head(x0, y, z) {
  const x = abs(x0);
  let d = ell(x, y, z, 0, 0.38, -0.16, 1.07, 1.13, 1.25);
  d = smin(d, ell(x, y, z, 0, -0.35, 0.12, 0.95, 1.02, 0.93), 0.35);
  d = smin(d, ell(x, y, z, 0.2, -0.95, 0.3, 0.57, 0.5, 0.6), 0.35);
  d = smin(d, ell(x, y, z, 0, -1.3, 0.66, 0.32, 0.2, 0.25), 0.3);
  d = smin(d, ell(x, y, z, 0.5, -0.32, 0.72, 0.33, 0.26, 0.26), 0.3);
  d = smin(d, ell(x, y, z, 0.38, 0.24, 0.88, 0.34, 0.1, 0.11), 0.25);
  d = smin(d, ell(x, y, z, 0, -0.82, 0.84, 0.46, 0.32, 0.29), 0.25);
  d = smax(d, -ell(x, y, z, 0.47, -0.02, 1.2, 0.27, 0.14, 0.18), 0.16);
  d = smin(d, ell(x, y, z, 0.47, -0.03, 0.86, 0.225, 0.19, 0.205), 0.06);
  d = smin(d, cap(x, y, z, [0, 0.12, 0.99], [0, -0.32, 1.24], 0.1, 0.13), 0.17);
  d = smin(d, ell(x, y, z, 0, -0.38, 1.27, 0.15, 0.12, 0.15), 0.12);
  d = smin(d, ell(x, y, z, 0.19, -0.43, 1.1, 0.11, 0.09, 0.14), 0.09);
  d = smin(d, ell(x, y, z, 0, -0.63, 1.06, 0.38, 0.085, 0.1), 0.12);
  d = smin(d, ell(x, y, z, 0, -0.76, 1.08, 0.31, 0.055, 0.085), 0.05);
  d = smin(d, ell(x, y, z, 0, -0.885, 1.065, 0.27, 0.07, 0.09), 0.05);
  // Ear: tilted bowl with a raised rim, a lobe and a tragus.
  const c = 0.9, s = 0.436, ex = x - 1.1, ez = z + 0.14, X = ex * c + ez * s, Z = -ex * s + ez * c, Y = y + 0.1;
  let e = ell(X, Y, Z, 0, 0, 0, 0.075, 0.33, 0.21);
  e = smax(e, -ell(X, Y, Z, 0.09, 0.02, 0.02, 0.075, 0.24, 0.135), 0.03);
  e = smin(e, ell(X, Y, Z, 0.01, -0.02, -0.03, 0.045, 0.15, 0.03), 0.04);
  e = smin(e, ell(X, Y, Z, 0, -0.27, 0.05, 0.05, 0.09, 0.09), 0.05);
  e = smin(e, ell(X, Y, Z, 0.02, -0.04, 0.15, 0.05, 0.07, 0.05), 0.05);
  d = smin(d, e, 0.07);
  return smin(d, cap(x, y, z, [0, -0.9, -0.28], [0, -2.2, -0.32], 0.6, 0.55), 0.28);
}

// Collar and knot are in the character's bind space, relative to the neck (0, 12, -0.35).
const R = (y) => 0.56 + (0.3 - y) * 0.42;
function collar(x, y, z) {
  const X = abs(x), front = clamp((z - 0.05) / 0.3);
  let d = (abs(hypot(x, z) - R(y)) - 0.028) * 0.9;
  const hem = mix(-0.06, -0.12 - 0.62 * clamp(X / 0.4) + 1.5 * max(0, X - 0.4), front);
  d = smax(d, max(y - 0.3 + z * 0.1, hem - y), 0.03);
  return z > 0 ? smax(d, (0.27 - y) * 0.55 + 0.015 - X, 0.02) : d;
}
function knot(x, y, z) {
  const X = abs(x), bow = smax(smax(abs(z - R(y) + 0.02) - 0.085, abs(y) - 0.17, 0.08), X - (0.15 + y * 0.32), 0.07);
  const tail = smax(max(abs(z - 0.62 + (y + 0.1) * 0.3 + 1.6 * max(0, -0.45 - y) ** 2) - 0.05, y, -0.95 - y), X - (0.1 - (y + 0.15) * 0.08), 0.03);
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
  head: surface(head, [-1.5, -2.35, -1.6], [1.5, 1.75, 1.6], 0.045),
  collar: surface(collar, [-1.1, -0.9, -1.1], [1.1, 0.5, 1.1], 0.024),
  knot: surface(knot, [-0.4, -1.05, 0.3], [0.4, 0.4, 1.1], 0.024),
};
const chunks = [], json = { asset: { version: "2.0", generator: "build-me.mjs" }, extensionsUsed: ["KHR_mesh_quantization"], extensionsRequired: ["KHR_mesh_quantization"], scene: 0, scenes: [{ nodes: [] }], nodes: [], meshes: [], accessors: [], bufferViews: [], buffers: [] };
let offset = 0;
const view = (typed, target, byteStride) => { const b = Buffer.from(typed.buffer), pad = Buffer.alloc((4 - (b.length % 4)) % 4); json.bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: b.length, target, ...(byteStride && { byteStride }) }); chunks.push(b, pad); offset += b.length + pad.length; return json.bufferViews.length - 1; };
for (const [name, { P, N, I }] of Object.entries(parts)) {
  const n = P.length / 3, m = P.reduce((a, v) => max(a, abs(v)), 0), p = new Int16Array(n * 4), q = new Int8Array(n * 4);
  assert(n > 100 && n < 65536, `${name}: ${n} vertices`);
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (let i = 0; i < n; i++) for (let a = 0; a < 3; a++) { const v = Math.round((P[i * 3 + a] / m) * 32767); p[i * 4 + a] = v; lo[a] = min(lo[a], v); hi[a] = max(hi[a], v); q[i * 4 + a] = Math.round(N[i * 3 + a] * 127); }
  const A = json.accessors.length;
  json.accessors.push({ bufferView: view(p, 34962, 8), componentType: 5122, normalized: true, count: n, type: "VEC3", min: lo, max: hi }, { bufferView: view(q, 34962, 4), componentType: 5120, normalized: true, count: n, type: "VEC3" }, { bufferView: view(new Uint16Array(I), 34963), componentType: 5123, count: I.length, type: "SCALAR" });
  json.scenes[0].nodes.push(json.nodes.length);
  json.nodes.push({ name, mesh: json.meshes.length, scale: [m, m, m] });
  json.meshes.push({ name, primitives: [{ attributes: { POSITION: A, NORMAL: A + 1 }, indices: A + 2 }] });
  console.log(name, n, "vertices");
}
json.buffers.push({ byteLength: offset });
let text = JSON.stringify(json); text += " ".repeat((4 - (text.length % 4)) % 4);
const u32 = (...v) => Buffer.from(new Uint32Array(v).buffer), bin = Buffer.concat(chunks);
const glb = Buffer.concat([u32(0x46546c67, 2, 28 + text.length + bin.length, text.length, 0x4e4f534a), Buffer.from(text), u32(bin.length, 0x4e4942), bin]);
writeFileSync(new URL("../public/models/me.glb", import.meta.url), glb);
console.log("me.glb", (glb.length / 1024).toFixed(0), "KB");
