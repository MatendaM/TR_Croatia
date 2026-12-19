// Diocletian's Palace, Split. Built entirely in code, merged per material (6 draw calls).
// LOCAL coordinates: u = east, v = south, y = up. World x = ox + u, world z = oz + v.
import * as THREE from 'three';
import { colliders, rng } from './world.js';
import { buildCellars, CELLAR } from './cellars.js';

const PI = Math.PI;
const col = h => new THREE.Color(h);
const WHITE = new THREE.Color(1, 1, 1);

// ---------------------------------------------------------------- textures
function mkTex(size, draw) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  return t;
}

function makeTextures() {
  // Ashlar limestone, tile = 2 m: 4 courses of 0.5 m, blocks 1 m long.
  const stone = mkTex(256, (g, S) => {
    const r = rng(11), rows = 4, rh = S / rows, bw = S / 2;
    g.fillStyle = '#b3a88f'; g.fillRect(0, 0, S, S);
    for (let row = 0; row < rows; row++) {
      const off = (row % 2) * bw / 2;
      for (let k = -1; k < 3; k++) {
        const x = off + k * bw, y = row * rh;
        g.fillStyle = `hsl(${36 + r() * 8},${16 + r() * 12}%,${80 + r() * 12}%)`;
        g.fillRect(x + 1.5, y + 1.5, bw - 3, rh - 3);
        const gr = g.createLinearGradient(0, y, 0, y + rh);
        gr.addColorStop(0, 'rgba(255,255,255,0.10)'); gr.addColorStop(1, 'rgba(60,45,20,0.10)');
        g.fillStyle = gr; g.fillRect(x + 1.5, y + 1.5, bw - 3, rh - 3);
      }
    }
    for (let i = 0; i < 1000; i++) {
      g.fillStyle = r() < 0.5 ? 'rgba(110,95,70,0.13)' : 'rgba(255,255,255,0.16)';
      g.fillRect(r() * S, r() * S, 1 + r() * 2, 1 + r() * 2);
    }
  });
  // Terracotta canal tiles, tile = 3 m.
  const roof = mkTex(256, (g, S) => {
    const r = rng(5), n = 16, sw = S / n, courses = 5, ch = S / courses;
    g.fillStyle = '#5a2a1a'; g.fillRect(0, 0, S, S);
    for (let c = 0; c < courses; c++) for (let i = 0; i < n; i++) {
      const h = 12 + r() * 10, l = 44 + r() * 12, x = i * sw, y = c * ch;
      const gr = g.createLinearGradient(x, 0, x + sw, 0);
      const a = i % 2 ? 14 : -14, b = i % 2 ? -14 : 8;
      gr.addColorStop(0, `hsl(${h},55%,${l + a}%)`); gr.addColorStop(0.5, `hsl(${h},58%,${l + b}%)`); gr.addColorStop(1, `hsl(${h},55%,${l + a}%)`);
      g.fillStyle = gr; g.fillRect(x, y, sw, ch);
      g.fillStyle = 'rgba(40,15,5,0.38)'; g.fillRect(x, y + ch - 6, sw, 6);
    }
  });
  // Large pale slabs, tile = 3 m: 2 x 2 slabs of 1.5 m.
  const pave = mkTex(256, (g, S) => {
    const r = rng(77), h = S / 2;
    g.fillStyle = '#8f8670'; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
      g.fillStyle = `hsl(${38 + r() * 6},${10 + r() * 8}%,${76 + r() * 10}%)`;
      g.fillRect(i * h + 2, j * h + 2, h - 4, h - 4);
    }
    for (let i = 0; i < 900; i++) {
      g.fillStyle = r() < 0.5 ? 'rgba(90,80,60,0.12)' : 'rgba(255,255,255,0.14)';
      g.fillRect(r() * S, r() * S, 1 + r() * 2, 1 + r() * 2);
    }
  });
  // Roman brick with limestone bands, tile = 2 m.
  const brick = mkTex(256, (g, S) => {
    const r = rng(31), rows = 16, rh = S / rows, bw = 32;
    g.fillStyle = '#7d6a58'; g.fillRect(0, 0, S, S);
    for (let row = 0; row < rows; row++) {
      const band = row >= 6 && row <= 8;
      if (band) {
        g.fillStyle = `hsl(40,14%,${78 + r() * 6}%)`; g.fillRect(0, row * rh + 1, S, rh - 1);
        if (row === 7) { g.fillStyle = '#9a917c'; g.fillRect(S / 2, row * rh, 2, rh); g.fillRect(0, row * rh, 2, rh); }
        continue;
      }
      const off = (row % 2) * bw / 2;
      for (let k = -1; k < S / bw + 1; k++) {
        g.fillStyle = `hsl(${14 + r() * 12},${38 + r() * 14}%,${44 + r() * 14}%)`;
        g.fillRect(off + k * bw + 1, row * rh + 1, bw - 2, rh - 2);
      }
    }
  });
  const clock = mkTex(128, (g, S) => {
    g.fillStyle = '#b08a2e'; g.beginPath(); g.arc(S / 2, S / 2, S / 2, 0, PI * 2); g.fill();
    g.fillStyle = '#f1ead6'; g.beginPath(); g.arc(S / 2, S / 2, S / 2 - 8, 0, PI * 2); g.fill();
    g.strokeStyle = '#222'; g.lineWidth = 3;
    for (let i = 0; i < 12; i++) {
      const a = i * PI / 6, r0 = S / 2 - 22, r1 = S / 2 - 11;
      g.beginPath(); g.moveTo(S / 2 + Math.sin(a) * r0, S / 2 - Math.cos(a) * r0); g.lineTo(S / 2 + Math.sin(a) * r1, S / 2 - Math.cos(a) * r1); g.stroke();
    }
    g.lineWidth = 5; g.beginPath(); g.moveTo(S / 2, S / 2); g.lineTo(S / 2 - 18, S / 2 - 20); g.stroke();
    g.lineWidth = 3; g.beginPath(); g.moveTo(S / 2, S / 2); g.lineTo(S / 2 + 6, S / 2 - 34); g.stroke();
  });
  clock.wrapS = clock.wrapT = THREE.ClampToEdgeWrapping;
  return { stone, roof, pave, brick, clock };
}

// ---------------------------------------------------------------- geometry bucket
class Bucket {
  constructor(T) { this.T = T; this.p = []; this.n = []; this.uv = []; this.c = []; }
  _tri(a, b, c, n, col_) {
    const T = this.T, ax = Math.abs(n[0]), ay = Math.abs(n[1]), az = Math.abs(n[2]);
    for (const p of [a, b, c]) {
      let u, v;
      if (ay >= ax && ay >= az) { u = p[0] / T; v = p[2] / T; }
      else if (ax >= az) { u = p[2] / T; v = p[1] / T; }
      else { u = p[0] / T; v = p[1] / T; }
      this.p.push(p[0], p[1], p[2]); this.n.push(n[0], n[1], n[2]); this.uv.push(u, v);
      this.c.push(col_.r, col_.g, col_.b);
    }
  }
  triOut(a, b, c, hint, col_) {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    let n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    const l = Math.hypot(n[0], n[1], n[2]); if (l < 1e-9) return;
    n = [n[0] / l, n[1] / l, n[2] / l];
    if (n[0] * hint[0] + n[1] * hint[1] + n[2] * hint[2] < 0) { n = [-n[0], -n[1], -n[2]]; [b, c] = [c, b]; }
    this._tri(a, b, c, n, col_);
  }
  quadOut(pts, hint, col_) {
    let nx = 0, ny = 0, nz = 0;
    for (let i = 0; i < 4; i++) {
      const p = pts[i], q = pts[(i + 1) % 4];
      nx += (p[1] - q[1]) * (p[2] + q[2]); ny += (p[2] - q[2]) * (p[0] + q[0]); nz += (p[0] - q[0]) * (p[1] + q[1]);
    }
    const l = Math.hypot(nx, ny, nz); if (l < 1e-9) return;
    let n = [nx / l, ny / l, nz / l];
    if (n[0] * hint[0] + n[1] * hint[1] + n[2] * hint[2] < 0) { n = [-n[0], -n[1], -n[2]]; pts = [pts[0], pts[3], pts[2], pts[1]]; }
    this._tri(pts[0], pts[1], pts[2], n, col_); this._tri(pts[0], pts[2], pts[3], n, col_);
  }
  box(x0, x1, y0, y1, z0, z1, c, bottom) {
    const f = (pts, h) => this.quadOut(pts, h, c);
    f([[x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0]], [1, 0, 0]);
    f([[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], [-1, 0, 0]);
    f([[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], [0, 1, 0]);
    f([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [0, 0, 1]);
    f([[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]], [0, 0, -1]);
    if (bottom === undefined ? y0 > 0.02 : bottom) f([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], [0, -1, 0]);
  }
  addGeo(geo, c, mu = 1, mv = 1) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv;
    for (let i = 0; i < P.count; i++) {
      this.p.push(P.getX(i), P.getY(i), P.getZ(i));
      this.n.push(N.getX(i), N.getY(i), N.getZ(i));
      if (U) this.uv.push(U.getX(i) * mu, U.getY(i) * mv); else this.uv.push(0, 0);
      this.c.push(c.r, c.g, c.b);
    }
    if (g !== geo) g.dispose();
    geo.dispose();
  }
  cut(n) { this.p.length = this.n.length = this.c.length = n * 3; this.uv.length = n * 2; }      // drop every vertex after the first n
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  }
}

// ---------------------------------------------------------------- helpers
function cyl(bk, x, y0, y1, z, rBot, rTop, seg, c) {
  const g = new THREE.CylinderGeometry(rTop, rBot, y1 - y0, seg, 1, false);
  g.translate(x, (y0 + y1) / 2, z);
  bk.addGeo(g, c);
}

// Outline of a wall panel (a along the wall, y up) with arched gate openings cut from the bottom.
function wallShape(a0, a1, h, gates, holes) {
  const s = new THREE.Shape();
  s.moveTo(a0, 0);
  for (const g of [...gates].sort((p, q) => p.c - q.c)) {
    const r = g.w / 2, sh = g.h - r;
    s.lineTo(g.c - r, 0);
    if (sh > 1e-3) s.lineTo(g.c - r, sh);
    s.absarc(g.c, Math.max(sh, 0), r, PI, 0, true);
    if (sh > 1e-3) s.lineTo(g.c + r, 0);
  }
  s.lineTo(a1, 0); s.lineTo(a1, h); s.lineTo(a0, h); s.lineTo(a0, 0);
  if (holes) for (const hp of holes) s.holes.push(hp);
  return s;
}
function extrude(shape, depth, seg = 10) {
  return new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: seg });
}
// geo built as (a, y, z in [0,d]) -> world.
function placeWall(geo, alongU, f0, f1, y = 0) {
  if (y) geo.translate(0, y, 0);
  if (alongU) geo.translate(0, 0, f0);
  else { geo.rotateY(-PI / 2); geo.translate(f1, 0, 0); }
  return geo;
}
function segments(a0, a1, gates, margin) {
  const out = []; let cur = a0;
  for (const g of [...gates].sort((p, q) => p.c - q.c)) {
    const s = g.c - g.w / 2 - margin, e = g.c + g.w / 2 + margin;
    if (s > cur) out.push([cur, s]);
    cur = e;
  }
  if (a1 > cur) out.push([cur, a1]);
  return out;
}
function archGeo(w, h, seg = 6) {
  const r = w / 2, sh = Math.max(h - r, 0.01), s = new THREE.Shape();
  s.moveTo(-r, 0); s.lineTo(r, 0); s.lineTo(r, sh); s.absarc(0, sh, r, 0, PI, false); s.lineTo(-r, 0);
  return new THREE.ShapeGeometry(s, seg);
}
// A flat shape (normal +z) stood on a face with outward normal (nx, nz), centred at (px, pz), bottom at py.
function placeFlat(geo, nx, nz, px, py, pz, off) {
  geo.rotateY(Math.atan2(nx, nz));
  geo.translate(px + nx * off, py, pz + nz * off);
  return geo;
}
// Axis-aligned rectangle on a wall face.
function faceQuad(bk, face, fixed, a0, a1, y0, y1, c, off) {
  let pts, h;
  if (face === 'S') { const z = fixed + off; pts = [[a0, y0, z], [a1, y0, z], [a1, y1, z], [a0, y1, z]]; h = [0, 0, 1]; }
  else if (face === 'N') { const z = fixed - off; pts = [[a0, y0, z], [a1, y0, z], [a1, y1, z], [a0, y1, z]]; h = [0, 0, -1]; }
  else if (face === 'E') { const x = fixed + off; pts = [[x, y0, a0], [x, y0, a1], [x, y1, a1], [x, y1, a0]]; h = [1, 0, 0]; }
  else { const x = fixed - off; pts = [[x, y0, a0], [x, y0, a1], [x, y1, a1], [x, y1, a0]]; h = [-1, 0, 0]; }
  bk.quadOut(pts, h, c);
}
function gableRoof(rb, eb, x0, x1, z0, z1, yt, rise, o, cr, ce, axis) {
  const X0 = x0 - o, X1 = x1 + o, Z0 = z0 - o, Z1 = z1 + o, yr = yt + rise;
  if (axis === 'x') {
    const zc = (z0 + z1) / 2;
    rb.quadOut([[X0, yt, Z0], [X1, yt, Z0], [X1, yr, zc], [X0, yr, zc]], [0, 1, -1], cr);
    rb.quadOut([[X0, yt, Z1], [X1, yt, Z1], [X1, yr, zc], [X0, yr, zc]], [0, 1, 1], cr);
    eb.triOut([x0, yt, z0], [x0, yt, z1], [x0, yr, zc], [-1, 0, 0], ce);
    eb.triOut([x1, yt, z0], [x1, yt, z1], [x1, yr, zc], [1, 0, 0], ce);
  } else {
    const xc = (x0 + x1) / 2;
    rb.quadOut([[X0, yt, Z0], [X0, yt, Z1], [xc, yr, Z1], [xc, yr, Z0]], [-1, 1, 0], cr);
    rb.quadOut([[X1, yt, Z0], [X1, yt, Z1], [xc, yr, Z1], [xc, yr, Z0]], [1, 1, 0], cr);
    eb.triOut([x0, yt, z0], [x1, yt, z0], [xc, yr, z0], [0, 0, -1], ce);
    eb.triOut([x0, yt, z1], [x1, yt, z1], [xc, yr, z1], [0, 0, 1], ce);
  }
}
function hipRoof(rb, x0, x1, z0, z1, yt, rise, o, c) {
  const X0 = x0 - o, X1 = x1 + o, Z0 = z0 - o, Z1 = z1 + o, yr = yt + rise, w = X1 - X0, d = Z1 - Z0;
  if (w >= d) {
    const zc = (Z0 + Z1) / 2, A = [X0 + d / 2, yr, zc], B = [X1 - d / 2, yr, zc];
    rb.quadOut([[X0, yt, Z0], [X1, yt, Z0], B, A], [0, 1, -1], c);
    rb.quadOut([[X0, yt, Z1], [X1, yt, Z1], B, A], [0, 1, 1], c);
    rb.triOut([X0, yt, Z0], [X0, yt, Z1], A, [-1, 1, 0], c);
    rb.triOut([X1, yt, Z0], [X1, yt, Z1], B, [1, 1, 0], c);
  } else {
    const xc = (X0 + X1) / 2, A = [xc, yr, Z0 + w / 2], B = [xc, yr, Z1 - w / 2];
    rb.quadOut([[X0, yt, Z0], [X0, yt, Z1], B, A], [-1, 1, 0], c);
    rb.quadOut([[X1, yt, Z0], [X1, yt, Z1], B, A], [1, 1, 0], c);
    rb.triOut([X0, yt, Z0], [X1, yt, Z0], A, [0, 1, -1], c);
    rb.triOut([X0, yt, Z1], [X1, yt, Z1], B, [0, 1, 1], c);
  }
}
// Octagon prism with flat faces on the cardinal/diagonal directions (vertices at 22.5 + k*45 degrees).
function octVerts(cx, cz, R) {
  const v = [];
  for (let k = 0; k < 8; k++) { const a = (k * 45 + 22.5) * PI / 180; v.push([cx + R * Math.cos(a), cz + R * Math.sin(a)]); }
  return v;
}
function octPrism(bk, cx, cz, R, y0, y1, c, cap) {
  const v = octVerts(cx, cz, R);
  for (let k = 0; k < 8; k++) {
    const a = v[k], b = v[(k + 1) % 8], m = ((k + 1) * 45) * PI / 180;
    bk.quadOut([[a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]]], [Math.cos(m), 0, Math.sin(m)], c);
    if (cap) bk.triOut([a[0], y1, a[1]], [b[0], y1, b[1]], [cx, y1, cz], [0, 1, 0], c);
  }
}

// ---------------------------------------------------------------- main
export function buildPalace(scene, ox, oz, gy) {
  const tex = makeTextures();
  const matStone = new THREE.MeshStandardMaterial({ map: tex.stone, vertexColors: true, roughness: 0.92, metalness: 0 });
  const matRoof = new THREE.MeshStandardMaterial({ map: tex.roof, vertexColors: true, roughness: 0.85, metalness: 0, side: THREE.DoubleSide });
  const matPave = new THREE.MeshStandardMaterial({ map: tex.pave, roughness: 0.95, metalness: 0 });
  const matBrick = new THREE.MeshStandardMaterial({ map: tex.brick, roughness: 0.95, metalness: 0 });
  const matPlain = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0.05 });
  const matClock = new THREE.MeshStandardMaterial({ map: tex.clock, roughness: 0.6, metalness: 0.1 });

  const stone = new Bucket(2), roof = new Bucket(3), pave = new Bucket(3), brick = new Bucket(2), plain = new Bucket(1), clk = new Bucket(1);

  const footprints = [];
  const boxW = (u0, u1, v0, v1) => colliders.push({ x0: ox + u0, x1: ox + u1, z0: oz + v0, z1: oz + v1 });
  const circW = (u, v, r) => colliders.push({ x: ox + u, z: oz + v, r });
  const foot = (u0, u1, v0, v1) => footprints.push({ x0: ox + u0, x1: ox + u1, z0: oz + v0, z1: oz + v1 });
  const solid = (u0, u1, v0, v1) => { boxW(u0, u1, v0, v1); foot(u0, u1, v0, v1); };

  const TRIM = col('#f3ecd9'), TRIM2 = col('#e6dcc2'), DARK = col('#232b31'), LIGHT = col('#ebe3cf');
  const RED = col('#7e4a44'), GREY = col('#8b8d8e'), BLACK = col('#1b1b1e'), PLINTH = col('#2a2a2e');
  const DOOR = col('#4a3220'), ROOFSTONE = col('#cfc5ac');

  const U0 = -90, U1 = 90, V0 = -195, V1 = 20, WT = 2.2, WH = 15, TW = 12, TH = 18;

  // ------------------------------------------------------------ outer walls
  const gN = [{ c: 0, w: 4.5, h: 5.5 }], gS = [{ c: 0, w: 3, h: 4 }];
  const gW = [{ c: -88, w: 4.5, h: 5.5 }], gE = [{ c: -88, w: 4.5, h: 5.5 }];
  const walls = [
    { id: 'N', alongU: true, f0: V0, f1: V0 + WT, a0: U0, a1: U1, gates: gN, low: true },
    { id: 'S', alongU: true, f0: V1 - WT, f1: V1, a0: U0, a1: U1, gates: gS, low: false },
    { id: 'W', alongU: false, f0: U0, f1: U0 + WT, a0: V0, a1: V1, gates: gW, low: true },
    { id: 'E', alongU: false, f0: U1 - WT, f1: U1, a0: V0, a1: V1, gates: gE, low: false },
  ];
  function merlons(alongU, f0, f1, outerLow, a0, a1, y) {
    for (let a = a0; a + 1.2 <= a1; a += 2.4) {
      const t0 = outerLow ? f0 : f1 - 0.7, t1 = t0 + 0.7;
      if (alongU) stone.box(a, a + 1.2, y, y + 0.9, t0, t1, TRIM);
      else stone.box(t0, t1, y, y + 0.9, a, a + 1.2, TRIM);
    }
  }
  for (const W of walls) {
    const south = W.id === 'S';
    const lowH = south ? 10 : WH;
    stone.addGeo(placeWall(extrude(wallShape(W.a0, W.a1, lowH, W.gates), WT), W.alongU, W.f0, W.f1), WHITE, 0.5, 0.5);
    if (south) {
      // upper third: arcade of arched openings between half-columns
      const holes = [];
      for (let c = -75; c <= 75; c += 3) {
        const p = new THREE.Path();
        p.moveTo(c - 1, 0.8); p.lineTo(c + 1, 0.8); p.lineTo(c + 1, 2.8); p.absarc(c, 2.8, 1, 0, PI, false); p.lineTo(c - 1, 0.8);
        holes.push(p);
      }
      stone.addGeo(placeWall(extrude(wallShape(W.a0, W.a1, 5, [], holes), WT, 6), true, W.f0, W.f1, 10), WHITE, 0.5, 0.5);
      for (let k = 0; k < 52; k++) {
        const u = -76.5 + k * 3;
        cyl(stone, u, 10.5, 14.3, V1 + 0.02, 0.32, 0.28, 8, TRIM);
        stone.box(u - 0.42, u + 0.42, 14.3, 14.55, V1 - 0.4, V1 + 0.42, TRIM2);
        stone.box(u - 0.42, u + 0.42, 10.3, 10.55, V1 - 0.4, V1 + 0.42, TRIM2);
      }
    }
    // gate trims (jambs + arch ring), protruding 0.15 on both faces
    for (const g of W.gates) {
      const r = g.w / 2, sh = g.h - r, t = 0.45, s = new THREE.Shape();
      s.moveTo(g.c - r - t, 0); s.lineTo(g.c - r, 0);
      if (sh > 1e-3) s.lineTo(g.c - r, sh);
      s.absarc(g.c, Math.max(sh, 0), r, PI, 0, true);
      if (sh > 1e-3) s.lineTo(g.c + r, 0);
      s.lineTo(g.c + r + t, 0);
      if (sh > 1e-3) s.lineTo(g.c + r + t, sh);
      s.absarc(g.c, Math.max(sh, 0), r + t, 0, PI, false);
      s.lineTo(g.c - r - t, 0);
      const geo = extrude(s, WT + 0.3, 12); geo.translate(0, 0, -0.15);
      stone.addGeo(placeWall(geo, W.alongU, W.f0, W.f1), TRIM2, 0.5, 0.5);
    }
    // string courses (cut at the gates) and a top cornice
    const ys = south ? [5] : [5, 10];
    for (const y of ys) for (const [s, e] of segments(W.a0, W.a1, W.gates, 0.5)) {
      if (W.alongU) stone.box(s, e, y, y + 0.3, W.f0 - 0.12, W.f1 + 0.12, TRIM);
      else stone.box(W.f0 - 0.12, W.f1 + 0.12, y, y + 0.3, s, e, TRIM);
    }
    if (south) stone.box(W.a0, W.a1, 10, 10.4, W.f0 - 0.1, W.f1 + 0.28, TRIM);
    if (W.alongU) stone.box(W.a0, W.a1, 14.6, 15, W.f0 - 0.2, W.f1 + 0.2, TRIM);
    else stone.box(W.f0 - 0.2, W.f1 + 0.2, 14.6, 15, W.a0, W.a1, TRIM);
    if (!south) merlons(W.alongU, W.f0, W.f1, W.low, W.a0 + TW, W.a1 - TW, WH);
    // colliders + minimap footprints (gate openings stay free)
    for (const [s, e] of segments(W.a0, W.a1, W.gates, 0)) {
      if (W.alongU) solid(s, e, W.f0, W.f1); else solid(W.f0, W.f1, s, e);
    }
  }

  // ------------------------------------------------------------ corner towers
  const towers = [];
  for (const su of [-1, 1]) for (const sv of [-1, 1]) {
    const tu0 = su < 0 ? U0 : U1 - TW, tu1 = tu0 + TW, tv0 = sv < 0 ? V0 : V1 - TW, tv1 = tv0 + TW;
    towers.push([tu0, tu1, tv0, tv1]);
    stone.box(tu0, tu1, 0, TH, tv0, tv1, WHITE);
    for (const y of [5, 10, 15]) stone.box(tu0 - 0.15, tu1 + 0.15, y, y + 0.3, tv0 - 0.15, tv1 + 0.15, TRIM);
    stone.box(tu0 - 0.3, tu1 + 0.3, 17.2, 18, tv0 - 0.3, tv1 + 0.3, TRIM);
    merlons(true, tv0, tv1, true, tu0, tu1, TH);
    merlons(true, tv0, tv1, false, tu0, tu1, TH);
    merlons(false, tu0, tu1, true, tv0, tv1, TH);
    merlons(false, tu0, tu1, false, tv0, tv1, TH);
    const cu = (tu0 + tu1) / 2, cv = (tv0 + tv1) / 2, faceU = su < 0 ? U0 : U1, faceV = sv < 0 ? V0 : V1;
    for (const y of [3.5, 10.5]) for (const k of [-3, 0, 3]) {
      plain.addGeo(placeFlat(archGeo(0.5, 1.8, 4), su, 0, faceU, y, cv + k, 0.03), DARK);
      plain.addGeo(placeFlat(archGeo(0.5, 1.8, 4), 0, sv, cu + k, y, faceV, 0.03), DARK);
    }
    solid(tu0, tu1, tv0, tv1);
  }

  // ------------------------------------------------------------ Golden Gate decoration (north wall, outer face)
  {
    const f = V0;
    stone.box(-5.5, 5.5, 6.0, 6.5, f - 0.3, f + 0.3, TRIM);
    stone.box(-4.7, 4.7, 9.0, 9.5, f - 0.3, f + 0.3, TRIM);
    for (const u of [-3.2, -1.6, 0, 1.6, 3.2]) {
      plain.addGeo(placeFlat(archGeo(1.25, 2.1, 6), 0, -1, u, 6.8, f, 0.02), LIGHT);
      plain.addGeo(placeFlat(archGeo(0.95, 1.85, 6), 0, -1, u, 6.95, f, 0.035), DARK);
    }
    for (const u of [-4.0, -2.4, -0.8, 0.8, 2.4, 4.0]) {
      cyl(plain, u, 6.5, 9.0, f - 0.2, 0.15, 0.13, 8, LIGHT);
      stone.box(u - 0.22, u + 0.22, 8.9, 9.0, f - 0.42, f + 0.02, TRIM2);
      stone.box(u - 0.22, u + 0.22, 6.5, 6.6, f - 0.42, f + 0.02, TRIM2);
    }
    // flanking pilasters
    for (const s of [-1, 1]) stone.box(s * 3.3 - 0.25, s * 3.3 + 0.25, 0, 5.9, f - 0.2, f + 0.05, TRIM2);
  }
  // Iron Gate clock (west wall, outer face)
  {
    clk.addGeo(placeFlat(new THREE.CircleGeometry(0.9, 28), -1, 0, U0, 7.7, -88, 0.06), WHITE);
    stone.addGeo(placeFlat(new THREE.RingGeometry(0.9, 1.15, 28), -1, 0, U0, 7.7, -88, 0.05), TRIM2, 2, 2);
    stone.box(U0 - 0.2, U0 + 0.05, 6.2, 6.5, -89.5, -86.5, TRIM);
  }

  // ------------------------------------------------------------ streets
  pave.box(-4, 4, 0, 0.03, V0, -92, WHITE, false);                 // Cardo
  pave.box(-4, 4, 0, 0.03, -84, -82, WHITE, false);                // Cardo -> Peristyle link
  pave.box(U0, U1, 0, 0.03, -92, -84, WHITE, false);               // Decumanus
  pave.box(-13, 13, 0, 0.03, -82, -50, WHITE, false);              // Peristyle court
  pave.box(-4, 4, 0, 0.03, -50, -46, WHITE, false);                // Protiron -> Vestibule
  pave.box(-3, 3, 0, 0.03, -34, V1, WHITE, false);                 // cellar passage floor
  pave.box(-34, -13, 0, 0.03, -67, -63, WHITE, false);             // temple lane
  {
    const g = new THREE.CylinderGeometry(6, 6, 0.03, 40); g.translate(0, 0.015, -40);
    pave.addGeo(g, WHITE, 4, 4);
  }

  // ------------------------------------------------------------ Peristyle
  const COLV = [-78, -73, -68, -62, -57, -52];
  function column(u, v, c) {
    stone.box(u - 0.62, u + 0.62, 0, 0.4, v - 0.62, v + 0.62, TRIM);
    cyl(plain, u, 0.4, 6.4, v, 0.46, 0.4, 14, c);
    const cap = new THREE.CylinderGeometry(0.66, 0.44, 0.5, 12); cap.translate(u, 6.65, v);
    stone.addGeo(cap, TRIM, 1, 1);
    stone.box(u - 0.78, u + 0.78, 6.9, 7.15, v - 0.78, v + 0.78, TRIM);
    circW(u, v, 0.5);
  }
  for (const side of [-13, 13]) {
    COLV.forEach((v, i) => column(side, v, i % 2 ? GREY : RED));
    for (let i = 0; i < COLV.length - 1; i++) {
      const a0 = COLV[i], a1 = COLV[i + 1], clear = (a1 - a0) - 1.5;
      const sh = wallShape(a0, a1, 2.9, [{ c: (a0 + a1) / 2, w: clear, h: clear / 2 }]);
      stone.addGeo(placeWall(extrude(sh, 1, 14), false, side - 0.5, side + 0.5, 7.15), WHITE, 0.5, 0.5);
    }
    stone.box(side - 0.85, side + 0.85, 10.05, 10.7, COLV[0] - 0.9, COLV[5] + 0.9, TRIM);
  }
  // Protiron: 4 columns + entablature + triangular pediment, 3.5 m central gap
  [[-6.4, RED], [-2.2, GREY], [2.2, RED], [6.4, GREY]].forEach(([u, c]) => column(u, -50, c));
  stone.box(-7.6, 7.6, 7.15, 8.35, -51, -49, TRIM);
  {
    const s = new THREE.Shape(); s.moveTo(-8.0, 0); s.lineTo(8.0, 0); s.lineTo(0, 2.6);
    const g = extrude(s, 2, 4); g.translate(0, 8.35, -51);
    stone.addGeo(g, TRIM, 0.5, 0.5);
    stone.box(-8.0, 8.0, 8.35, 8.55, -51.2, -48.8, TRIM2);
  }

  // ------------------------------------------------------------ Vestibule (open oculus)
  {
    const RO = 8.5, RI = 6, DW = 1.75;
    const yo = Math.sqrt(RO * RO - DW * DW), yi = Math.sqrt(RI * RI - DW * DW);
    const ao = Math.atan2(yo, DW), ai = Math.atan2(yi, DW);
    const e = new THREE.Shape();
    e.moveTo(DW, yo); e.absarc(0, 0, RO, ao, -ao, true); e.lineTo(DW, -yi); e.absarc(0, 0, RI, -ai, ai, false); e.lineTo(DW, yo);
    const w = new THREE.Shape();
    w.moveTo(-DW, yo); w.lineTo(-DW, yi); w.absarc(0, 0, RI, PI - ai, PI + ai, false); w.lineTo(-DW, -yo); w.absarc(0, 0, RO, PI + ao, PI - ao, true);
    for (const s of [e, w]) {
      const g = extrude(s, 12, 28); g.rotateX(-PI / 2); g.translate(0, 0, -40);
      brick.addGeo(g, WHITE, 0.5, 0.5);
    }
    // cornice ring on top of the wall (two half rings leave the doorways open)
    foot(-RO, RO, -40 - RO, -40 + RO);
    for (let k = 0; k < 24; k++) {
      const a = k * 15 * PI / 180, c = Math.cos(a), s = Math.sin(a);
      if (Math.abs(c) * 7.25 < 3.0) continue;
      circW(7.25 * c, -40 + 7.25 * s, 1.35);
    }
    for (const sg of [-1, 1]) for (const [v0, v1] of [[-48.5, -45.7], [-34.3, -31.5]]) boxW(sg > 0 ? 1.75 : -3.2, sg > 0 ? 3.2 : -1.75, v0, v1);
  }

  // ------------------------------------------------------------ cellar passage
  {
    const door = [{ c: CELLAR.door, w: 3, h: 3.9 }];                  // the way into the cellars (cellars.js)
    stone.addGeo(placeWall(extrude(wallShape(-33, 17.8, 5, door), 1), false, -4, -3), WHITE, 0.5, 0.5);
    stone.box(3, 4, 0, 5, -33, 17.8, WHITE);
    const s = new THREE.Shape();
    s.moveTo(4, 0); s.absarc(0, 0, 4, 0, PI, false); s.lineTo(-3, 0); s.absarc(0, 0, 3, PI, 0, true);
    const g = extrude(s, 50.8, 16); g.translate(0, 5, -33);
    stone.addGeo(g, WHITE, 0.5, 0.5);
    for (const [a, b] of segments(-33, 17.8, door, 0)) boxW(-4, -3, a, b);
    boxW(3, 4, -33, 17.8);
  }

  // ------------------------------------------------------------ Temple of Jupiter
  {
    const x0 = -44, x1 = -34, z0 = -72, z1 = -58, hW = 6.4;
    stone.box(x0, x1, 0, hW, z0, z1, WHITE);
    stone.box(x0 - 0.25, x1 - 0.02, 0, 0.6, z0 - 0.25, z1 + 0.25, TRIM2);
    stone.box(x0 - 0.2, x1 + 0.2, 6.0, 6.4, z0 - 0.2, z1 + 0.2, TRIM);
    gableRoof(stone, stone, x0, x1, z0, z1, hW, 2.7, 0.4, ROOFSTONE, TRIM, 'x');
    plain.addGeo(placeFlat(archGeo(2.9, 4.1, 8), 1, 0, x1, 0, -65, 0.025), LIGHT);
    plain.addGeo(placeFlat(archGeo(2.4, 3.8, 8), 1, 0, x1, 0, -65, 0.04), DOOR);
    solid(x0, x1, z0, z1);
  }

  // ------------------------------------------------------------ Sphinx
  {
    const sx = 9.5, sz = -56;
    plain.box(sx - 1.7, sx + 1.7, 0, 0.5, sz - 1.0, sz + 1.0, PLINTH);
    plain.box(sx - 0.1, sx + 1.3, 0.5, 1.35, sz - 0.42, sz + 0.42, BLACK);
    plain.box(sx + 0.5, sx + 1.35, 0.5, 1.5, sz - 0.5, sz + 0.5, BLACK);
    plain.box(sx - 1.2, sx - 0.1, 0.5, 0.8, sz - 0.4, sz - 0.14, BLACK);
    plain.box(sx - 1.2, sx - 0.1, 0.5, 0.8, sz + 0.14, sz + 0.4, BLACK);
    plain.box(sx - 0.55, sx + 0.05, 0.8, 1.6, sz - 0.33, sz + 0.33, BLACK);
    plain.box(sx - 0.85, sx - 0.35, 1.6, 2.2, sz - 0.25, sz + 0.25, BLACK);
    plain.box(sx - 0.5, sx + 0.1, 1.55, 2.35, sz - 0.46, sz + 0.46, BLACK);
    plain.box(sx - 0.4, sx - 0.2, 1.0, 1.85, sz - 0.52, sz - 0.4, BLACK);
    plain.box(sx - 0.4, sx - 0.2, 1.0, 1.85, sz + 0.4, sz + 0.52, BLACK);
    plain.box(sx + 1.3, sx + 1.5, 0.5, 0.62, sz - 0.08, sz + 0.08, BLACK);
    circW(sx, sz, 1.4);
  }

  // ------------------------------------------------------------ Cathedral of St Domnius
  const CX = 34, CZ = -66;
  {
    octPrism(stone, CX, CZ, 11, 0, 14, WHITE);
    octPrism(stone, CX, CZ, 11.15, 0, 0.7, TRIM2);
    octPrism(stone, CX, CZ, 11.12, 7, 7.35, TRIM);
    octPrism(stone, CX, CZ, 11.4, 13.5, 14.3, TRIM);
    // roof: low octagonal pyramid
    const rv = octVerts(CX, CZ, 11.6), apex = [CX, 19.3, CZ];
    for (let k = 0; k < 8; k++) {
      const a = rv[k], b = rv[(k + 1) % 8], m = ((k + 1) * 45) * PI / 180;
      roof.triOut([a[0], 14.3, a[1]], [b[0], 14.3, b[1]], apex, [Math.cos(m), 1, Math.sin(m)], WHITE);
    }
    octPrism(stone, CX, CZ, 1.3, 19.1, 21.2, TRIM, true);
    // arched windows + west door
    for (let k = 0; k < 8; k++) {
      const m = ((k + 1) * 45) * PI / 180, nx = Math.cos(m), nz = Math.sin(m), ap = 10.16;
      const px = CX + nx * ap, pz = CZ + nz * ap;
      plain.addGeo(placeFlat(archGeo(2.0, 4.9, 8), nx, nz, px, 8.1, pz, 0.02), LIGHT);
      plain.addGeo(placeFlat(archGeo(1.6, 4.5, 8), nx, nz, px, 8.2, pz, 0.035), DARK);
      if (Math.abs(nx + 1) < 0.01) {
        plain.addGeo(placeFlat(archGeo(2.9, 4.4, 8), nx, nz, px, 0, pz, 0.02), LIGHT);
        plain.addGeo(placeFlat(archGeo(2.4, 4.0, 8), nx, nz, px, 0, pz, 0.035), DOOR);
      } else {
        plain.addGeo(placeFlat(archGeo(1.5, 3.2, 6), nx, nz, px, 2.0, pz, 0.03), DARK);
      }
    }
    // ring of small columns at ground level
    for (let k = 0; k < 16; k++) {
      const a = (k * 22.5 + 11.25) * PI / 180, u = CX + 11.9 * Math.cos(a), v = CZ + 11.9 * Math.sin(a);
      if (u > 14.4 && u < 23.6 && v > -62.6 && v < -53.4) continue;
      stone.box(u - 0.4, u + 0.4, 0, 0.3, v - 0.4, v + 0.4, TRIM2);
      cyl(plain, u, 0.3, 4.4, v, 0.27, 0.23, 8, k % 2 ? GREY : RED);
      stone.box(u - 0.4, u + 0.4, 4.4, 4.7, v - 0.4, v + 0.4, TRIM);
    }
    circW(CX, CZ, 11);
    foot(CX - 11, CX + 11, CZ - 11, CZ + 11);
  }

  // ------------------------------------------------------------ Bell tower
  {
    const bu = 19, bv = -58;
    const st = [
      { y0: 0, y1: 13, hw: 4.0, n: 1, w: 0.9, h: 2.8, ay: 6 },
      { y0: 13, y1: 23, hw: 3.85, n: 1, w: 1.5, h: 3.8, ay: 16 },
      { y0: 23, y1: 31, hw: 3.7, n: 2, w: 1.3, h: 3.6, ay: 25 },
      { y0: 31, y1: 38, hw: 3.55, n: 3, w: 1.0, h: 3.4, ay: 32.6 },
      { y0: 38, y1: 44, hw: 3.4, n: 3, w: 1.0, h: 3.3, ay: 39.4 },
    ];
    stone.box(bu - 4.25, bu + 4.25, 0, 1.0, bv - 4.25, bv + 4.25, TRIM2);
    const faces = [[0, 1], [0, -1], [1, 0], [-1, 0]];
    for (const s of st) {
      stone.box(bu - s.hw, bu + s.hw, s.y0, s.y1, bv - s.hw, bv + s.hw, WHITE);
      stone.box(bu - s.hw - 0.3, bu + s.hw + 0.3, s.y1 - 0.5, s.y1, bv - s.hw - 0.3, bv + s.hw + 0.3, TRIM);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        const x0 = sx > 0 ? bu + s.hw - 0.55 : bu - s.hw - 0.12, x1 = sx > 0 ? bu + s.hw + 0.12 : bu - s.hw + 0.55;
        const z0 = sz > 0 ? bv + s.hw - 0.55 : bv - s.hw - 0.12, z1 = sz > 0 ? bv + s.hw + 0.12 : bv - s.hw + 0.55;
        stone.box(x0, x1, s.y0 < 1 ? 1 : s.y0, s.y1 - 0.5, z0, z1, TRIM2);
      }
      for (const [nx, nz] of faces) {
        const px = bu + nx * s.hw, pz = bv + nz * s.hw, tx = nz, tz = -nx;
        for (let j = 0; j < s.n; j++) {
          const c = s.n === 1 ? 0 : (-s.hw + (j + 0.5) * (2 * s.hw / s.n));
          plain.addGeo(placeFlat(archGeo(s.w + 0.4, s.h + 0.25, 8), nx, nz, px + tx * c, s.ay - 0.05, pz + tz * c, 0.02), LIGHT);
          plain.addGeo(placeFlat(archGeo(s.w, s.h, 8), nx, nz, px + tx * c, s.ay, pz + tz * c, 0.035), DARK);
        }
      }
    }
    stone.box(bu - 3.75, bu + 3.75, 43.9, 44.6, bv - 3.75, bv + 3.75, TRIM);
    // spire
    const hw = 3.3, apex = [bu, 57, bv];
    const c4 = [[bu - hw, bv - hw], [bu + hw, bv - hw], [bu + hw, bv + hw], [bu - hw, bv + hw]];
    for (let k = 0; k < 4; k++) {
      const a = c4[k], b = c4[(k + 1) % 4], mx = (a[0] + b[0]) / 2 - bu, mz = (a[1] + b[1]) / 2 - bv;
      stone.triOut([a[0], 44.6, a[1]], [b[0], 44.6, b[1]], apex, [mx, 1.5, mz], TRIM);
    }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const cx = bu + sx * 3.2, cz = bv + sz * 3.2;
      stone.box(cx - 0.3, cx + 0.3, 44.6, 46.4, cz - 0.3, cz + 0.3, TRIM2);
      const ap = [cx, 47.6, cz];
      const q = [[cx - 0.3, cz - 0.3], [cx + 0.3, cz - 0.3], [cx + 0.3, cz + 0.3], [cx - 0.3, cz + 0.3]];
      for (let k = 0; k < 4; k++) {
        const a = q[k], b = q[(k + 1) % 4];
        stone.triOut([a[0], 46.4, a[1]], [b[0], 46.4, b[1]], ap, [(a[0] + b[0]) / 2 - cx, 1, (a[1] + b[1]) / 2 - cz], TRIM);
      }
    }
    solid(15, 23, -62, -54);
  }

  // ------------------------------------------------------------ town houses
  const R = rng(7741);
  const GREENS = [col('#3f6b46'), col('#4e7a4c'), col('#35593e')], BROWNS = [col('#6b4426'), col('#5a3a22'), col('#7a5230')];
  const keep = [
    [-4.8, 4.8, -196, -83.2],            // Cardo
    [-91, 91, -92.8, -83.2],             // Decumanus
    [-14.8, 14.8, -83.2, -48],           // Peristyle + colonnades + Protiron
    [-46, -32, -74, -56],                // Temple (2 m)
    [-34.5, -12.5, -67.5, -62.5],        // temple lane
    [18, 50, -82, -50],                  // Cathedral (5 m)
    [10, 28, -67, -49],                  // Bell tower (5 m)
    [-10.5, 10.5, -50.5, -29.5],         // Vestibule (2 m)
    [-5.2, 5.2, -34, 21],                // cellar passage
  ];
  for (const [a, b, c, d] of towers) keep.push([a - 1.5, b + 1.5, c - 1.5, d + 1.5]);
  const hits = (x0, x1, z0, z1) => { for (const k of keep) if (x0 < k[1] && x1 > k[0] && z0 < k[3] && z1 > k[2]) return true; return false; };

  function addHouse(x0, x1, z0, z1) {
    const w = x1 - x0, d = z1 - z0;
    const stn = R() < 0.35 ? 2 : (R() < 0.7 ? 3 : 4);
    const h = Math.min(13, Math.max(7, 7 + (stn - 2) * 3 + (R() - 0.5) * 0.8));
    const tc = new THREE.Color().setHSL(0.085 + R() * 0.05, 0.12 + R() * 0.3, 0.9 + R() * 0.09);
    const rc = new THREE.Color().setHSL(0.03 + R() * 0.03, 0.1 + R() * 0.3, 0.8 + R() * 0.2);
    stone.box(x0, x1, 0, h, z0, z1, tc);
    stone.box(x0 - 0.06, x1 + 0.06, h - 0.35, h, z0 - 0.06, z1 + 0.06, TRIM);
    const rise = (Math.min(w, d) / 2 + 0.35) * (0.38 + R() * 0.12);
    if (R() < 0.55) gableRoof(roof, stone, x0, x1, z0, z1, h, rise, 0.35, rc, tc, w >= d ? 'x' : 'z');
    else hipRoof(roof, x0, x1, z0, z1, h, rise, 0.35, rc);
    if (R() < 0.35) {
      const cx = x0 + w * (0.25 + R() * 0.5), cz = z0 + d * (0.35 + R() * 0.3);
      stone.box(cx - 0.3, cx + 0.3, h, h + rise + 1.2, cz - 0.3, cz + 0.3, TRIM2);
    }
    const sh = (h - 0.5) / stn, shut = R() < 0.6 ? GREENS[(R() * GREENS.length) | 0] : BROWNS[(R() * BROWNS.length) | 0];
    const doorFace = (R() * 4) | 0;
    [['S', z1, x0, w], ['N', z0, x0, w], ['E', x1, z0, d], ['W', x0, z0, d]].forEach(([f, fixed, a0, L], fi) => {
      const n = Math.max(1, Math.min(3, Math.floor(L / 3.4)));
      for (let k = 0; k < stn; k++) for (let i = 0; i < n; i++) {
        const c = a0 + (i + 0.5) * L / n;
        if (k === 0 && fi === doorFace && i === (n >> 1)) { faceQuad(plain, f, fixed, c - 0.55, c + 0.55, 0, 2.2, DOOR, 0.03); continue; }
        const y0 = 0.3 + k * sh + (k === 0 ? 0.9 : 0.7), y1 = y0 + 1.3;
        faceQuad(plain, f, fixed, c - 0.45, c + 0.45, y0, y1, DARK, 0.03);
        faceQuad(plain, f, fixed, c - 0.83, c - 0.45, y0, y1, shut, 0.045);
        faceQuad(plain, f, fixed, c + 0.45, c + 0.83, y0, y1, shut, 0.045);
      }
    });
    solid(x0, x1, z0, z1);
  }
  function fillBlock(bx0, bx1, bz0, bz1) {
    let z = bz0;
    while (bz1 - z >= 7.5) {
      let d = 9 + R() * 5; if (bz1 - z - d < 7.5) d = Math.min(bz1 - z, 15);
      let x = bx0;
      while (bx1 - x >= 5.5) {
        let w = 6 + R() * 7; if (bx1 - x - w < 5.5) w = bx1 - x;
        let ok = false;
        for (let t = 0; t < 4 && w >= 5; t++) { if (!hits(x, x + w, z, z + d)) { ok = true; break; } w -= 1.8; }
        if (ok) {
          if (R() > 0.06) {
            // a house that would stand on the cellars is rolled as before and then taken out again, so every other house keeps its look
            const C = CELLAR, gone = x < C.u1 && x + w > C.u0 && z < C.v1 && z + d > C.v0, bks = [stone, roof, plain], n = bks.map(b => b.p.length / 3), nc = colliders.length, nf = footprints.length;
            addHouse(x, x + w, z, z + d);
            if (gone) { bks.forEach((b, i) => b.cut(n[i])); colliders.length = nc; footprints.length = nf; }
          }
          x += w + 0.25;
        }
        else x += 1.5;
      }
      z += d + 0.25;
    }
  }
  const XB = [[-84.8, -58.5], [-55.5, -31.5], [-28.5, -4.8], [4.8, 28.5], [31.5, 55.5], [58.5, 84.8]];
  const ZB = [[-189.8, -161.5], [-158.5, -127.5], [-124.5, -92.8], [-83.2, -55], [-52, -30], [-27, -4], [-1, 14.8]];
  for (const [bx0, bx1] of XB) for (const [bz0, bz1] of ZB) fillBlock(bx0, bx1, bz0, bz1);

  // ------------------------------------------------------------ assemble
  const grp = new THREE.Group(); grp.name = 'palace';
  grp.position.set(ox, gy, oz);
  const cellars = buildCellars({ grp, ox, oz, gy, stone, pave, plain, tex, boxW, circW, foot, wallShape, extrude, placeWall, segments, archGeo, placeFlat, cyl });
  const add = (bk, mat, cast, recv) => {
    if (!bk.p.length) return;
    const m = new THREE.Mesh(bk.build(), mat); m.castShadow = cast; m.receiveShadow = recv; grp.add(m);
  };
  add(stone, matStone, true, true);
  add(roof, matRoof, true, true);
  add(pave, matPave, false, true);
  add(brick, matBrick, true, true);
  add(plain, matPlain, true, true);
  add(clk, matClock, false, false);
  scene.add(grp);

  const P = (u, v) => ({ x: ox + u, z: oz + v });
  return {
    footprints, cellars,
    points: {
      ...cellars.points,
      golden: P(0, V0 + WT / 2), silver: P(U1 - WT / 2, -88), iron: P(U0 + WT / 2, -88), bronze: P(0, V1 - WT / 2),
      peristyle: P(0, -66), vestibule: P(0, -40), sphinx: P(9.5, -56), cathedral: P(CX, CZ), tower: P(19, -58),
    },
  };
}
