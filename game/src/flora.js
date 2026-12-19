// Stylised Mediterranean flora kit for the Krka karst. Each item is ONE merged,
// non-indexed BufferGeometry (position, normal, color; no uv), base at y = 0.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

// ---------- deterministic helpers ----------
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Hash of a position, so vertices sharing a position always get the same jitter.
function h3(x, y, z, s) {
  let h = (Math.imul(Math.round(x * 512), 374761393) +
           Math.imul(Math.round(y * 512), 668265263) +
           Math.imul(Math.round(z * 512), 1597334677) +
           Math.imul(s | 0, 1274126177)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

// Colour function: lerp lo -> hi between y0 and y1, with per-vertex brightness variation.
function ramp(lo, hi, y0, y1, vary, seed) {
  const a = new THREE.Color(lo), b = new THREE.Color(hi), c = new THREE.Color();
  return (x, y, z) => {
    const t = clamp01((y - y0) / (y1 - y0));
    c.copy(a).lerp(b, t);
    c.multiplyScalar(1 + (h3(x, y, z, seed) - 0.5) * 2 * vary);
    return c;
  };
}

// Jitter, smooth normals, vertex colours, make non-indexed with only position/normal/color.
function finish(geo, jit, seed, colorFn) {
  geo.deleteAttribute('uv');
  geo.deleteAttribute('normal');
  const j = Array.isArray(jit) ? jit : [jit, jit, jit];
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    p.setXYZ(
      i,
      x + (h3(x, y, z, seed + 1) - 0.5) * 2 * j[0],
      y + (h3(x, y, z, seed + 2) - 0.5) * 2 * j[1],
      z + (h3(x, y, z, seed + 3) - 0.5) * 2 * j[2]
    );
  }
  let g = mergeVertices(geo, 1e-3);
  g.computeVertexNormals();
  g = g.toNonIndexed();
  g.deleteAttribute('uv');
  const gp = g.attributes.position;
  const col = new Float32Array(gp.count * 3);
  for (let i = 0; i < gp.count; i++) {
    const c = colorFn(gp.getX(i), gp.getY(i), gp.getZ(i));
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

function merge(parts) {
  const g = mergeGeometries(parts, false);
  return g;
}

// Squashed sphere blob.
function blob(cx, cy, cz, sx, sy, sz, w, h, rotY) {
  const g = new THREE.SphereGeometry(1, w, h);
  g.scale(sx, sy, sz);
  if (rotY) g.rotateY(rotY);
  g.translate(cx, cy, cz);
  return g;
}

// Tapered open cylinder from point A (radius r0) to point B (radius r1).
const UP = new THREE.Vector3(0, 1, 0);
function limb(ax, ay, az, bx, by, bz, r0, r1, radial, segs) {
  const dir = new THREE.Vector3(bx - ax, by - ay, bz - az);
  const len = dir.length();
  dir.normalize();
  const g = new THREE.CylinderGeometry(r1, r0, len, radial, segs || 1, true);
  g.translate(0, len / 2, 0);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, dir));
  g.translate(ax, ay, az);
  return g;
}

// Blade: n sections of width pairs plus a tip vertex. Triangles = 2(n-1) + 1.
function blade(a, bx, bz, H, lean, w, n, wf) {
  const ox = Math.cos(a), oz = Math.sin(a), px = -oz, pz = ox;
  const pos = [];
  for (let k = 0; k < n; k++) {
    const t = k / n;
    const cx = bx + ox * lean * t * t, cz = bz + oz * lean * t * t, cy = H * t;
    const hw = w * wf[k];
    pos.push(cx - px * hw, cy, cz - pz * hw, cx + px * hw, cy, cz + pz * hw);
  }
  pos.push(bx + ox * lean, H, bz + oz * lean);
  const idx = [];
  for (let k = 0; k < n - 1; k++) {
    const l0 = 2 * k, r0 = 2 * k + 1, l1 = 2 * k + 2, r1 = 2 * k + 3;
    idx.push(l0, r0, l1, r0, r1, l1);
  }
  idx.push(2 * (n - 1), 2 * (n - 1) + 1, 2 * n);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}

// ---------- items ----------
function makeCypress() {
  const trunk = new THREE.CylinderGeometry(0.12, 0.2, 1.2, 5, 1, true); // 10 tris
  trunk.translate(0, 0.6, 0);
  const pts = [
    [0.15, 0.9], [0.55, 1.6], [0.65, 3.0], [0.6, 5.0],
    [0.5, 7.0], [0.33, 8.6], [0.15, 9.6], [0.0, 10.0],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const foliage = new THREE.LatheGeometry(pts, 10); // 10 * 7 * 2 = 140 tris
  return {
    geometry: merge([
      finish(trunk, 0.02, 11, ramp(0x4a3a2c, 0x5a4636, 0, 1.2, 0.1, 12)),
      finish(foliage, [0.09, 0.15, 0.09], 13, ramp(0x142a1a, 0x2c5232, 0.8, 10, 0.18, 14)),
    ]),
    height: 10,
  };
}

function makePine() {
  const trunk = new THREE.CylinderGeometry(0.13, 0.25, 6, 6, 3, true); // 36 tris
  trunk.translate(0, 3, 0);
  const tp = trunk.attributes.position;
  for (let i = 0; i < tp.count; i++) {
    const y = tp.getY(i), t = y / 6;
    tp.setX(i, tp.getX(i) + 0.2 * t + 0.8 * t * t);
  }
  const branch = limb(0.7, 5.0, 0, -0.5, 5.4, 0.8, 0.09, 0.05, 4, 1); // 8 tris
  // three crowns, 72 tris each
  const c1 = blob(1.0, 7.0, 0.0, 2.0, 0.9, 1.9, 9, 5, 0.3);
  const c2 = blob(-0.5, 5.6, 0.8, 1.5, 0.55, 1.4, 9, 5, 1.1);
  const c3 = blob(2.0, 6.4, -0.8, 1.3, 0.5, 1.2, 9, 5, 2.0);
  const crown = (g, cy, sy, seed) =>
    finish(g, 0.2, seed, ramp(0x56803a, 0xa3c65c, cy - sy, cy + sy, 0.12, seed + 1));
  return {
    geometry: merge([
      finish(trunk, 0.04, 21, ramp(0x4a3526, 0x6b4e38, 0, 6, 0.12, 22)),
      finish(branch, 0.02, 23, ramp(0x4a3526, 0x6b4e38, 5, 5.4, 0.1, 24)),
      crown(c1, 7.0, 0.9, 25),
      crown(c2, 5.6, 0.55, 27),
      crown(c3, 6.4, 0.5, 29),
    ]),
    height: 8,
  };
}

function makeOlive() {
  const trunkCol = ramp(0x5c4d3f, 0x7d6c58, 0, 3, 0.15, 32);
  const main = limb(0, 0, 0, 0.1, 1.3, 0, 0.34, 0.24, 6, 1); // 12 tris
  const b1 = limb(0.1, 1.3, 0, -0.9, 2.9, 0.3, 0.2, 0.1, 5, 1); // 10
  const b2 = limb(0.1, 1.3, 0, 0.9, 3.0, -0.3, 0.2, 0.1, 5, 1); // 10
  const b3 = limb(0.1, 1.3, 0, 0.2, 3.1, 0.6, 0.16, 0.09, 5, 1); // 10
  // four crowns, 56 tris each
  const crowns = [
    [-1.0, 3.5, 0.3, 1.7, 1.0, 1.5],
    [1.1, 3.6, -0.3, 1.8, 1.0, 1.5],
    [0.1, 3.7, 0.6, 1.7, 0.9, 1.5],
    [0.1, 3.3, -0.7, 1.6, 0.8, 1.3],
  ].map((c, i) => {
    const g = blob(c[0], c[1], c[2], c[3], c[4], c[5], 7, 5, i * 0.9);
    return finish(g, 0.18, 40 + i * 3, ramp(0x667556, 0xb2c09a, c[1] - c[4], c[1] + c[4], 0.12, 41 + i * 3));
  });
  return {
    geometry: merge([
      finish(main, 0.05, 33, trunkCol),
      finish(b1, 0.04, 34, trunkCol),
      finish(b2, 0.04, 35, trunkCol),
      finish(b3, 0.04, 36, trunkCol),
      ...crowns,
    ]),
    height: 4.5,
  };
}

function makeBush() {
  const defs = [
    [0.0, 0.65, 0.0, 1.2, 0.95, 1.1],
    [0.7, 0.5, 0.4, 0.9, 0.65, 0.8],
    [-0.7, 0.5, -0.3, 0.9, 0.6, 0.85],
  ];
  const parts = defs.map((c, i) => {
    const g = blob(c[0], c[1], c[2], c[3], c[4], c[5], 6, 4, i * 1.3); // 36 tris each
    return finish(g, 0.14, 50 + i * 3, ramp(0x2a4f27, 0x65934a, c[1] - c[4], c[1] + c[4], 0.14, 51 + i * 3));
  });
  return { geometry: merge(parts), height: 1.6 };
}

function makeReed() {
  const rnd = mulberry32(77);
  const parts = [];
  const N = 8;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2 + rnd() * 0.6;
    const r = 0.05 + rnd() * 0.2;
    const H = i === 0 ? 2.2 : 1.6 + rnd() * 0.55;
    const lean = 0.25 + rnd() * 0.5;
    const g = blade(a, Math.cos(a) * r, Math.sin(a) * r, H, lean, 0.07, 3, [1, 0.85, 0.55]); // 5 tris
    parts.push(finish(g, 0.015, 60 + i * 3, ramp(0x6f8c33, 0xe0d894, 0, H, 0.1, 61 + i * 3)));
  }
  return { geometry: merge(parts), height: 2.2 };
}

function makeGrass() {
  const rnd = mulberry32(91);
  const parts = [];
  const N = 5;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2 + rnd() * 0.8;
    const r = 0.02 + rnd() * 0.06;
    const H = i === 0 ? 0.5 : 0.32 + rnd() * 0.16;
    const lean = 0.1 + rnd() * 0.15;
    const g = blade(a, Math.cos(a) * r, Math.sin(a) * r, H, lean, 0.045, 2, [1, 0.7]); // 3 tris
    parts.push(finish(g, 0.008, 80 + i * 3, ramp(0x8a9a45, 0xd2c277, 0, H, 0.12, 81 + i * 3)));
  }
  return { geometry: merge(parts), height: 0.5 };
}

function makeRock() {
  const g = new THREE.SphereGeometry(1, 7, 5); // 56 tris
  g.scale(0.95, 0.6, 0.78);
  g.translate(0, 0.55, 0);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) if (p.getY(i) < 0.05) p.setY(i, 0); // flat base
  return {
    geometry: merge([finish(g, [0.14, 0.1, 0.14], 100, ramp(0x8c857a, 0xd0c9ba, 0, 1.15, 0.12, 101))]),
    height: 1.2,
  };
}

function makeSlab() {
  const g = new THREE.CylinderGeometry(1.3, 1.5, 0.7, 8, 2, false); // 48 tris
  g.scale(1.0, 1.0, 0.7);
  g.translate(0, 0.35, 0);
  const cream = new THREE.Color(0xd8c59a), ochre = new THREE.Color(0xc29b62);
  const moss = new THREE.Color(0x6f8f3e), c = new THREE.Color();
  const colorFn = (x, y, z) => {
    const n = h3(x, y, z, 111);
    c.copy(cream).lerp(ochre, n * 0.6);
    const t = clamp01((y - 0.4) / 0.28);
    c.lerp(moss, t * (0.7 + 0.3 * n));
    c.multiplyScalar(0.92 + n * 0.16);
    return c;
  };
  return {
    geometry: merge([finish(g, [0.13, 0.05, 0.1], 110, colorFn)]),
    height: 0.7,
  };
}

// ---------- public ----------
export function floraKit() {
  return {
    cypress: makeCypress(),
    pine: makePine(),
    olive: makeOlive(),
    bush: makeBush(),
    reed: makeReed(),
    grass: makeGrass(),
    rock: makeRock(),
    slab: makeSlab(),
    material: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }),
    bladeMaterial: new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.9,
      side: THREE.DoubleSide,
    }),
  };
}
