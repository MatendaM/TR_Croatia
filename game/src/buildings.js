// Dalmatian-style buildings for the Visovac / Krka scene, built entirely in code.
// Static geometry is collected per material and merged, so each building is only a handful of draw calls.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { heightAt, colliders, decks, ISLAND } from './world.js';

// ---------------------------------------------------------------- textures
function lcg(seed) { let s = seed >>> 0; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); }
function mkTex(size, draw) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  return t;
}

// Pale limestone ashlar: 4 courses per 2 m tile, 1 m blocks, staggered.
const stoneTex = mkTex(256, (g, S) => {
  const r = lcg(11), rows = 4, rh = S / rows, bw = S / 2;
  g.fillStyle = '#b3a88f'; g.fillRect(0, 0, S, S);
  const cols = [];
  for (let i = 0; i < rows; i++) cols.push([0, 1].map(() => `hsl(${36 + r() * 8},${16 + r() * 12}%,${80 + r() * 12}%)`));
  for (let row = 0; row < rows; row++) {
    const off = (row % 2) * bw / 2;
    for (let k = -1; k < 3; k++) {
      const kk = ((k % 2) + 2) % 2, x = off + k * bw, y = row * rh;
      g.fillStyle = cols[row][kk]; g.fillRect(x + 1.5, y + 1.5, bw - 3, rh - 3);
      const gr = g.createLinearGradient(0, y, 0, y + rh);
      gr.addColorStop(0, 'rgba(255,255,255,0.10)'); gr.addColorStop(1, 'rgba(60,45,20,0.10)');
      g.fillStyle = gr; g.fillRect(x + 1.5, y + 1.5, bw - 3, rh - 3);
    }
  }
  for (let i = 0; i < 1100; i++) {
    g.fillStyle = r() < 0.5 ? 'rgba(110,95,70,0.13)' : 'rgba(255,255,255,0.16)';
    g.fillRect(r() * S, r() * S, 1 + r() * 2, 1 + r() * 2);
  }
});

// Terracotta canal tiles: vertical convex/concave stripes, overlapping courses.
const roofTex = mkTex(256, (g, S) => {
  const r = lcg(5), n = 16, sw = S / n, courses = 5, ch = S / courses;
  g.fillStyle = '#5a2a1a'; g.fillRect(0, 0, S, S);
  for (let c = 0; c < courses; c++) for (let i = 0; i < n; i++) {
    const h = 12 + r() * 10, l = 44 + r() * 12, x = i * sw, y = c * ch;
    const gr = g.createLinearGradient(x, 0, x + sw, 0);
    const a = i % 2 ? 14 : -14, b = i % 2 ? -14 : 8;
    gr.addColorStop(0, `hsl(${h},55%,${l + a}%)`); gr.addColorStop(0.5, `hsl(${h},58%,${l + b}%)`); gr.addColorStop(1, `hsl(${h},55%,${l + a}%)`);
    g.fillStyle = gr; g.fillRect(x, y, sw, ch);
    g.fillStyle = 'rgba(40,15,5,0.38)'; g.fillRect(x, y + ch - 6, sw, 6);
    if (r() < 0.15) { g.fillStyle = 'rgba(210,200,170,0.25)'; g.fillRect(x + 2, y + 6, sw - 4, ch - 14); }
  }
});

// Weathered planks: 8 per tile.
const woodTex = mkTex(256, (g, S) => {
  const r = lcg(23), n = 8, ph = S / n;
  for (let p = 0; p < n; p++) {
    g.fillStyle = `hsl(${26 + r() * 8},${24 + r() * 12}%,${40 + r() * 16}%)`; g.fillRect(0, p * ph, S, ph);
    for (let k = 0; k < 12; k++) {
      const y = p * ph + r() * ph;
      g.strokeStyle = `rgba(30,18,8,${0.08 + r() * 0.16})`; g.lineWidth = 1;
      g.beginPath(); g.moveTo(0, y); g.lineTo(S, y + (r() - 0.5) * 2); g.stroke();
    }
    g.fillStyle = 'rgba(20,12,6,0.75)'; g.fillRect(0, p * ph, S, 2);
    const jx = r() * S; g.fillRect(jx, p * ph, 2, ph);
    if (r() < 0.5) { g.fillStyle = 'rgba(40,24,10,0.5)'; g.beginPath(); g.ellipse(r() * S, p * ph + ph / 2, 4 + r() * 3, 2 + r(), 0, 0, 6.283); g.fill(); }
  }
});

function signTex(text, w, h, bg, fg, border) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  g.strokeStyle = border; g.lineWidth = h * 0.07; g.strokeRect(h * 0.06, h * 0.06, w - h * 0.12, h - h * 0.12);
  let fs = h * 0.62;
  g.font = `bold ${fs}px Georgia, serif`;
  while (g.measureText(text).width > w * 0.86 && fs > 8) { fs -= 2; g.font = `bold ${fs}px Georgia, serif`; }
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2, h / 2 + h * 0.03);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

// ---------------------------------------------------------------- materials (shared)
const std = o => new THREE.MeshStandardMaterial({ roughness: 0.92, metalness: 0, ...o });
const mStone = std({ map: stoneTex, color: 0xf4eddc });
const mCream = std({ map: stoneTex, color: 0xf2dfb8 });
const mTrim = std({ map: stoneTex, color: 0xffffff });
const mPave = std({ map: stoneTex, color: 0xcfc5ad });
const mRoof = std({ map: roofTex, color: 0xffffff, side: THREE.DoubleSide });
const mWood = std({ map: woodTex, color: 0xd9c7aa });
const mWoodDark = std({ map: woodTex, color: 0x6a4630 });
const mWoodPost = std({ map: woodTex, color: 0x9a8268 });
const mGlass = std({ color: 0x24323d, roughness: 0.25, metalness: 0.2 });
const mIron = std({ color: 0x25272a, roughness: 0.6, metalness: 0.6 });
const mBronze = std({ color: 0xb8863b, roughness: 0.4, metalness: 0.7, side: THREE.DoubleSide });
const mGreen = std({ color: 0x3f6f4c });
const mBlue = std({ color: 0x3a6ea3 });
const mPot = std({ color: 0xb5623f });
const mPlant = std({ color: 0x4f7d3a, flatShading: true });
const mVine = std({ color: 0x5b8a3a, flatShading: true });
const mFlowerR = std({ color: 0xd8333a });
const mFlowerY = std({ color: 0xf2c230 });
const mWell = std({ color: 0x16262c, roughness: 0.2 });
const mClock = std({ color: 0xf3eede });
const mDarkInner = std({ color: 0x1b1712 });
const mLamp = std({ color: 0xffd27a, emissive: 0xffb347, emissiveIntensity: 1.2 });
const mPole = std({ color: 0xe8e4da });
const mGold = std({ color: 0xd9b24a, roughness: 0.4, metalness: 0.6 });
const mFlagR = std({ color: 0xd6252e });
const mFlagW = std({ color: 0xf6f3ec });
const mFlagB = std({ color: 0x1f3c88 });
const mCanoe = [0xc8372d, 0xe6b422, 0x2f7f4f].map(c => std({ color: c, roughness: 0.5, side: THREE.DoubleSide }));
const VMATS = [0xf3e9d4, 0xeadfc3, 0xf0d9c0, 0xe6e0d0].map(c => std({ map: stoneTex, color: c }));

// ---------------------------------------------------------------- geometry toolkit
const Y_AXIS = new THREE.Vector3(0, 1, 0), ONE = new THREE.Vector3(1, 1, 1);
function MR(x, y, z, ry = 0) {
  return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(Y_AXIS, ry), ONE);
}
// Face frames: local +z points out of the wall, local y is up, origin is on the wall surface.
const FACE = { S: 0, N: Math.PI, E: Math.PI / 2, W: -Math.PI / 2 };
const M4 = (face, x, y, z) => MR(x, y, z, FACE[face]);

class Acc {
  constructor() { this.m = new Map(); }
  add(geo, mat, M) {
    if (M) geo.applyMatrix4(M);
    const g = geo.index ? geo.toNonIndexed() : geo;
    if (!this.m.has(mat)) this.m.set(mat, []);
    this.m.get(mat).push(g);
  }
  flush(parent) {
    for (const [mat, list] of this.m) {
      const geo = mergeGeometries(list, false);
      if (!geo) continue;
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = mesh.receiveShadow = true;
      parent.add(mesh);
    }
    this.m.clear();
  }
}

function uvScale(g, k) { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * k, uv.getY(i) * k); }

// Box by corners (local coordinates, then optional matrix); UVs follow metres so textures keep a constant scale.
function bx(acc, mat, M, xa, ya, za, xb, yb, zb, tile = 2) {
  const x0 = Math.min(xa, xb), x1 = Math.max(xa, xb), y0 = Math.min(ya, yb), y1 = Math.max(ya, yb), z0 = Math.min(za, zb), z1 = Math.max(za, zb);
  const w = x1 - x0, h = y1 - y0, d = z1 - z0;
  const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    const f = (i / 4) | 0;
    const su = f < 2 ? d : w, sv = f < 2 ? h : f < 4 ? d : h;
    uv.setXY(i, uv.getX(i) * su / tile, uv.getY(i) * sv / tile);
  }
  g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  acc.add(g, mat, M);
}
function cyl(acc, mat, x, y0, z, rBot, rTop, h, seg = 8) {
  const g = new THREE.CylinderGeometry(rTop, rBot, h, seg); g.translate(x, y0 + h / 2, z); acc.add(g, mat);
}
// Planar polygon (CCW seen from outside) with world-scaled UVs.
function poly(pts, tile = 2) {
  const p = pts.map(a => new THREE.Vector3(a[0], a[1], a[2]));
  const e = p[1].clone().sub(p[0]);
  const u = e.clone().normalize();
  const n = e.clone().cross(p[2].clone().sub(p[0])).normalize();
  const v = n.clone().cross(u);
  const pos = [], uv = [];
  const push = q => { pos.push(q.x, q.y, q.z); const d = q.clone().sub(p[0]); uv.push(d.dot(u) / tile, d.dot(v) / tile); };
  for (let i = 1; i < p.length - 1; i++) { push(p[0]); push(p[i]); push(p[i + 1]); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}

function archShape(w, h) {
  const r = w / 2, s = new THREE.Shape();
  h = Math.max(h, r);
  s.moveTo(-r, 0); s.lineTo(r, 0); s.lineTo(r, h - r); s.absarc(0, h - r, r, 0, Math.PI, false); s.lineTo(-r, 0);
  return s;
}
function archG(w, h) { const g = new THREE.ShapeGeometry(archShape(w, h), 8); uvScale(g, 0.5); return g; }
// Half-ring band centred on origin (springing line y = 0), extruded along +z.
function archBandG(rIn, rOut, depth) {
  const s = new THREE.Shape();
  s.moveTo(-rOut, 0); s.absarc(0, 0, rOut, Math.PI, 0, true); s.lineTo(rIn, 0); s.absarc(0, 0, rIn, 0, Math.PI, false); s.lineTo(-rOut, 0);
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 10 }); uvScale(g, 0.5); return g;
}
// Wall segment of width s whose bottom edge is notched by a semicircular arch of radius r (spandrel piece).
function spandrelG(s, r, top, depth) {
  const sh = new THREE.Shape();
  sh.moveTo(-s / 2, 0); sh.lineTo(-r, 0); sh.absarc(0, 0, r, Math.PI, 0, true); sh.lineTo(s / 2, 0); sh.lineTo(s / 2, top); sh.lineTo(-s / 2, top); sh.lineTo(-s / 2, 0);
  const g = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: false, curveSegments: 10 }); uvScale(g, 0.5); return g;
}
// Belfry wall: slab with an arched opening that starts at height `sill`.
function belfryG(wid, T, hs, r, sill, depth) {
  const sh = new THREE.Shape();
  sh.moveTo(-wid / 2, 0); sh.lineTo(wid / 2, 0); sh.lineTo(wid / 2, T); sh.lineTo(-wid / 2, T); sh.lineTo(-wid / 2, 0);
  const hole = new THREE.Path();
  hole.moveTo(-r, sill); hole.lineTo(-r, hs); hole.absarc(0, hs, r, Math.PI, 0, true); hole.lineTo(r, sill); hole.lineTo(-r, sill);
  sh.holes.push(hole);
  const g = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: false, curveSegments: 10 }); uvScale(g, 0.5); return g;
}

// Gable roof: ridge along local z (axis 'z') or world x (axis 'x'). Includes the stone/wood gable triangles.
function gableRoof(A, cx, cz, yb, across, along, rise, axis, over, wallMat) {
  const M = MR(cx, yb, cz, axis === 'x' ? Math.PI / 2 : 0);
  const a = across / 2, l = along / 2, o = over, ye = -(rise / a) * o;
  const E1 = [-a - o, ye, -l - o], E2 = [a + o, ye, -l - o], E3 = [a + o, ye, l + o], E4 = [-a - o, ye, l + o];
  const R1 = [0, rise, -l - o], R2 = [0, rise, l + o];
  A.add(poly([E1, E4, R2, R1], 2), mRoof, M);
  A.add(poly([E3, E2, R1, R2], 2), mRoof, M);
  A.add(poly([[-a, 0, l], [a, 0, l], [0, rise, l]], 2), wallMat, M);
  A.add(poly([[a, 0, -l], [-a, 0, -l], [0, rise, -l]], 2), wallMat, M);
  bx(A, mRoof, M, -0.16, rise - 0.06, -l - o, 0.16, rise + 0.1, l + o, 1.2);
}
// Hipped roof (no gable ends); ridge runs along the longer side.
function hipRoof(A, cx, cz, yb, across, along, rise, axis, over) {
  const M = MR(cx, yb, cz, axis === 'x' ? Math.PI / 2 : 0);
  const a = across / 2, l = along / 2, o = over, ye = -(rise / a) * o, rl = Math.max(l - a, 0);
  const E1 = [-a - o, ye, -l - o], E2 = [a + o, ye, -l - o], E3 = [a + o, ye, l + o], E4 = [-a - o, ye, l + o];
  const R1 = [0, rise, -rl], R2 = [0, rise, rl];
  A.add(poly([E1, E4, R2, R1], 2), mRoof, M);
  A.add(poly([E3, E2, R1, R2], 2), mRoof, M);
  A.add(poly([E2, E1, R1], 2), mRoof, M);
  A.add(poly([E4, E3, R2], 2), mRoof, M);
  if (rl > 0) bx(A, mRoof, M, -0.16, rise - 0.06, -rl, 0.16, rise + 0.1, rl, 1.2);
}

// Wall block with plinth, optional belt courses and a cornice.
function wallBox(A, x0, x1, z0, z1, yb, h, mat, belts = []) {
  const bot = yb - 1.2;
  bx(A, mat, null, x0, bot, z0, x1, yb + h, z1);
  bx(A, mTrim, null, x0 - 0.12, bot, z0 - 0.12, x1 + 0.12, yb + 0.45, z1 + 0.12);
  for (const b of belts) bx(A, mTrim, null, x0 - 0.07, yb + b, z0 - 0.07, x1 + 0.07, yb + b + 0.16, z1 + 0.07);
  bx(A, mTrim, null, x0 - 0.2, yb + h - 0.28, z0 - 0.2, x1 + 0.2, yb + h, z1 + 0.2);
}

// ---------------------------------------------------------------- wall details (face-local)
function win(A, face, x, y, z, w, h, shut, trim = mTrim) {
  const M = M4(face, x, y, z), a = w / 2, b = 0.14;
  bx(A, trim, M, -a - b, -b, 0, a + b, 0, 0.12);
  bx(A, trim, M, -a - b, h, 0, a + b, h + b, 0.12);
  bx(A, trim, M, -a - b, 0, 0, -a, h, 0.12);
  bx(A, trim, M, a, 0, 0, a + b, h, 0.12);
  bx(A, mGlass, M, -a, 0, 0, a, h, 0.05);
  bx(A, trim, M, -0.02, 0, 0.04, 0.02, h, 0.09);
  bx(A, trim, M, -a, h * 0.58 - 0.02, 0.04, a, h * 0.58 + 0.02, 0.09);
  bx(A, trim, M, -a - 0.22, -b - 0.08, 0, a + 0.22, -b, 0.28);
  if (shut) {
    bx(A, shut, M, -a - b - a, -b, 0.02, -a - b, h + b, 0.08);
    bx(A, shut, M, a + b, -b, 0.02, a + b + a, h + b, 0.08);
  }
}
function archWin(A, face, x, y, z, w, h, fr = 0.28) {
  const M = M4(face, x, y, z), r = w / 2, hs = Math.max(h, w) - r;
  const gl = archG(w, h); gl.translate(0, 0, 0.04); A.add(gl, mGlass, M);
  bx(A, mTrim, M, -r - fr, 0, 0, -r, hs, 0.12);
  bx(A, mTrim, M, r, 0, 0, r + fr, hs, 0.12);
  const band = archBandG(r, r + fr, 0.12); band.translate(0, hs, 0); A.add(band, mTrim, M);
  bx(A, mTrim, M, -r - fr - 0.1, -0.18, 0, r + fr + 0.1, -0.04, 0.3);
  bx(A, mTrim, M, -0.02, 0, 0.05, 0.02, hs + r * 0.9, 0.09);
  bx(A, mTrim, M, -r, hs * 0.6 - 0.02, 0.05, r, hs * 0.6 + 0.02, 0.09);
}
function roundWin(A, face, x, y, z, r) {
  const M = M4(face, x, y, z);
  const ring = new THREE.RingGeometry(r, r + 0.34, 24); ring.translate(0, 0, 0.05); A.add(ring, mTrim, M);
  const gl = new THREE.CircleGeometry(r, 24); gl.translate(0, 0, 0.04); A.add(gl, mGlass, M);
  bx(A, mTrim, M, -0.025, -r, 0.05, 0.025, r, 0.09);
  bx(A, mTrim, M, -r, -0.025, 0.05, r, 0.025, 0.09);
  bx(A, mTrim, M, -r - 0.4, -r - 0.5, 0, r + 0.4, -r - 0.34, 0.24);
}
function door(A, face, x, y, z, w, h, mat = mWoodDark) {
  const M = M4(face, x, y, z), a = w / 2;
  bx(A, mTrim, M, -a - 0.16, 0, 0, -a, h + 0.02, 0.14);
  bx(A, mTrim, M, a, 0, 0, a + 0.16, h + 0.02, 0.14);
  bx(A, mTrim, M, -a - 0.3, h, 0, a + 0.3, h + 0.2, 0.2);
  bx(A, mat, M, -a, 0, 0, a, h, 0.08);
  bx(A, mIron, M, -0.02, 0, 0.07, 0.02, h, 0.1);
  bx(A, mIron, M, a - 0.28, h * 0.45, 0.08, a - 0.18, h * 0.45 + 0.1, 0.14);
  bx(A, mTrim, M, -a - 0.25, -0.22, 0, a + 0.25, 0.05, 0.6);
}
function archDoor(A, face, x, y, z, w, h, fr = 0.3, mat = mWoodDark) {
  const M = M4(face, x, y, z), r = w / 2, hs = h - r;
  const d = archG(w, h); d.translate(0, 0, 0.05); A.add(d, mat, M);
  bx(A, mTrim, M, -r - fr, 0, 0, -r, hs, 0.14);
  bx(A, mTrim, M, r, 0, 0, r + fr, hs, 0.14);
  const b = archBandG(r, r + fr, 0.14); b.translate(0, hs, 0); A.add(b, mTrim, M);
  bx(A, mTrim, M, -0.2, h, 0, 0.2, h + fr + 0.15, 0.2);
  bx(A, mIron, M, -r, hs * 0.22, 0.06, r, hs * 0.22 + 0.1, 0.1);
  bx(A, mIron, M, -r, hs * 0.7, 0.06, r, hs * 0.7 + 0.1, 0.1);
  bx(A, mIron, M, -0.015, 0, 0.06, 0.015, hs, 0.1);
  bx(A, mTrim, M, -r - fr - 0.2, -0.22, 0, r + fr + 0.2, 0.06, 0.7);
}

function pot(A, x, y, z) {
  cyl(A, mPot, x, y, z, 0.16, 0.24, 0.4, 8);
  const b = new THREE.IcosahedronGeometry(0.3, 0); b.scale(1, 0.8, 1); b.translate(x, y + 0.6, z); A.add(b, mPlant);
  for (let k = 0; k < 4; k++) {
    const f = new THREE.IcosahedronGeometry(0.07, 0);
    f.translate(x + Math.cos(k * 1.6) * 0.22, y + 0.7 + (k % 2) * 0.08, z + Math.sin(k * 1.6) * 0.22);
    A.add(f, k % 2 ? mFlowerR : mFlowerY);
  }
}
function bench(A, x, y, z) {   // along x
  bx(A, mStone, null, x - 0.9, y + 0.42, z - 0.24, x + 0.9, y + 0.52, z + 0.24);
  bx(A, mStone, null, x - 0.78, y, z - 0.22, x - 0.62, y + 0.42, z + 0.22);
  bx(A, mStone, null, x + 0.62, y, z - 0.22, x + 0.78, y + 0.42, z + 0.22);
}
function lowWall(A, x0, x1, z0, z1, y, h = 0.9) {
  bx(A, mStone, null, x0, y - 0.3, z0, x1, y + h, z1);
  bx(A, mTrim, null, x0 - 0.08, y + h, z0 - 0.08, x1 + 0.08, y + h + 0.12, z1 + 0.08);
}

// ---------------------------------------------------------------- jetty
export function buildJetty(scene, x0, x1, z, top) {
  const A = new Acc(), g = new THREE.Group(); scene.add(g);
  const len = x1 - x0, n = Math.max(1, Math.floor(len / 0.32)), pw = len / n;
  for (let i = 0; i < n; i++) bx(A, mWood, null, x0 + i * pw + 0.015, top - 0.1, z - 1.2, x0 + (i + 1) * pw - 0.015, top, z + 1.2, 1.6);
  for (const s of [-1, 0, 1]) bx(A, mWoodPost, null, x0, top - 0.3, z + s * 0.9 - 0.08, x1, top - 0.1, z + s * 0.9 + 0.08);
  for (let x = x0 + 0.6; x <= x1 - 0.2; x += 3) {
    for (const s of [-1, 1]) {
      const p = new THREE.CylinderGeometry(0.14, 0.17, 3.9, 8); p.translate(x, top - 3.4 + 1.95, z + s * 1.3); A.add(p, mWoodPost);
    }
    bx(A, mWoodPost, null, x - 0.09, top - 0.62, z - 1.3, x + 0.09, top - 0.3, z + 1.3);
  }
  for (const bxp of [x0 + 1.2, x1 - 3.2]) for (const s of [-1, 1]) {
    cyl(A, mWoodDark, bxp, top, z + s * 1.0, 0.1, 0.1, 0.42, 8);
    cyl(A, mWoodDark, bxp, top + 0.42, z + s * 1.0, 0.15, 0.15, 0.09, 8);
  }
  A.flush(g);
  decks.push({ x0, x1, z0: z - 1.2, z1: z + 1.2, top });
  return [{ x0, x1, z0: z - 1.2, z1: z + 1.2 }];
}

// ---------------------------------------------------------------- monastery
function arcade(A, face, fixed, a0, a1, y, skip) {
  const at = (a, yy) => (face === 'S' || face === 'N') ? M4(face, a, yy, fixed) : M4(face, fixed, yy, a);
  const hl = (a1 - a0) / 2, s = 3, nb = Math.round((a1 - a0) / s), drawn = [];
  for (let k = 0; k < nb; k++) drawn.push(!(skip && skip(a0 + s * k + s / 2)));
  for (let k = 0; k < nb; k++) {
    if (!drawn[k]) continue;
    const c = a0 + s * k + s / 2, M = at(c, y);
    const sp = spandrelG(s, s / 2 - 0.25, 1.6, 0.5); sp.translate(0, 3.0, 1.35); A.add(sp, mStone, M);
    const rec = archG(1.3, 2.5); rec.translate(0, 0.2, 0.03); A.add(rec, mGlass, M);
  }
  for (let k = 0; k <= nb; k++) {
    if (!((k > 0 && drawn[k - 1]) || (k < nb && drawn[k]))) continue;
    const M = at(a0 + s * k, y);
    bx(A, mTrim, M, -0.28, 0, 1.32, 0.28, 0.25, 1.88);
    const sh = new THREE.CylinderGeometry(0.2, 0.2, 2.55, 10); sh.translate(0, 0.25 + 1.275, 1.6); A.add(sh, mTrim, M);
    bx(A, mTrim, M, -0.28, 2.8, 1.32, 0.28, 3.0, 1.88);
  }
  // lean-to roof over the walkway
  const M0 = at((a0 + a1) / 2, y);
  A.add(poly([[-hl, 4.95, 1.9], [hl, 4.95, 1.9], [hl, 5.6, 0], [-hl, 5.6, 0]], 2), mRoof, M0);
  bx(A, mTrim, M0, -hl, 4.6, 1.35, hl, 4.95, 1.85);
}

export function buildMonastery(scene) {
  const Y = ISLAND.top, g = new THREE.Group(), A = new Acc(), out = [];
  scene.add(g);
  const foot = (x0, x1, z0, z1) => { colliders.push({ x0, x1, z0, z1 }); out.push({ x0, x1, z0, z1 }); };

  // ---- church nave
  wallBox(A, -6, 6, -40, -12, Y, 11, mStone);
  gableRoof(A, 0, -26, Y + 11, 12, 28, 4.2, 'z', 0.55, mStone);
  foot(-6, 6, -40, -12);
  archDoor(A, 'S', 0, Y, -12, 2.4, 4.0, 0.45);
  roundWin(A, 'S', 0, Y + 7.6, -12, 1.0);
  bx(A, mTrim, null, -6.1, Y + 5.3, -12, 6.1, Y + 5.5, -11.88);
  for (const sx of [-1, 1]) {
    archWin(A, 'S', sx * 3.7, Y + 2.2, -12, 1.1, 3.0);
    bx(A, mTrim, null, sx * 6 - 0.3, Y - 1, -12.0, sx * 6 + 0.3, Y + 11, -11.85);
  }
  bx(A, mTrim, null, -0.35, Y + 15.1, -12.2, 0.35, Y + 15.6, -11.8);   // cross on the gable
  bx(A, mTrim, null, -0.15, Y + 15.6, -12.15, 0.15, Y + 17.6, -11.85);
  bx(A, mTrim, null, -0.65, Y + 16.6, -12.15, 0.65, Y + 16.95, -11.85);
  for (const z of [-36, -31, -26, -21, -16]) { archWin(A, 'E', 6, Y + 2.5, z, 1.3, 4.6); archWin(A, 'W', -6, Y + 2.5, z, 1.3, 4.6); }
  for (const z of [-33.5, -28.5, -23.5, -18.5]) {
    bx(A, mTrim, null, 6, Y - 1, z - 0.3, 6.55, Y + 8.5, z + 0.3);
    bx(A, mTrim, null, -6.55, Y - 1, z - 0.3, -6, Y + 8.5, z + 0.3);
  }
  archWin(A, 'N', 0, Y + 3, -40, 1.4, 5);

  // ---- bell tower
  wallBox(A, 7, 13, -40, -34, Y, 19, mStone, [8.3, 14.0]);
  for (const [f, px, pz] of [['S', 10, -34], ['N', 10, -40], ['E', 13, -37], ['W', 7, -37]]) {
    const p = belfryG(6, 5, 2.4, 1.6, 1.0, 1.0); p.translate(0, 0, -1.0); A.add(p, mStone, M4(f, px, Y + 19, pz));
    if (f !== 'W') { archWin(A, f, px, Y + 5.5, pz, 0.6, 1.8, 0.2); archWin(A, f, px, Y + 11.5, pz, 0.6, 1.8, 0.2); }
  }
  bx(A, mTrim, null, 6.8, Y + 23.72, -40.2, 13.2, Y + 24, -33.8);
  { // clock on the south face
    const M = M4('S', 10, Y + 15.5, -34);
    const ring = new THREE.RingGeometry(0.85, 1.1, 24); ring.translate(0, 0, 0.05); A.add(ring, mIron, M);
    const face = new THREE.CircleGeometry(0.85, 24); face.translate(0, 0, 0.04); A.add(face, mClock, M);
    bx(A, mIron, M, -0.04, 0, 0.06, 0.04, 0.5, 0.08);
    bx(A, mIron, M, 0, -0.03, 0.07, 0.65, 0.03, 0.09);
  }
  { // bell
    const prof = [[0.01, 1.25], [0.18, 1.2], [0.3, 1.05], [0.38, 0.7], [0.55, 0.35], [0.72, 0.0]].map(p => new THREE.Vector2(p[0], p[1]));
    const bell = new THREE.LatheGeometry(prof, 12); bell.translate(10, Y + 20.4, -37); A.add(bell, mBronze);
    bx(A, mWoodDark, null, 8, Y + 22.4, -37.15, 12, Y + 22.65, -36.85);
    bx(A, mIron, null, 9.96, Y + 21.6, -37.04, 10.04, Y + 22.4, -36.96);
  }
  { // pyramid roof, ball and cross
    const cone = new THREE.ConeGeometry(Math.SQRT1_2 * 7, 6.5, 4); cone.rotateY(Math.PI / 4);
    const uv = cone.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 8, uv.getY(i) * 4);
    cone.translate(10, Y + 24 + 3.25, -37); A.add(cone, mRoof);
    const ball = new THREE.IcosahedronGeometry(0.28, 1); ball.translate(10, Y + 30.6, -37); A.add(ball, mGold);
    bx(A, mGold, null, 9.95, Y + 30.8, -37.05, 10.05, Y + 32.2, -36.95);
    bx(A, mGold, null, 9.5, Y + 31.6, -37.05, 10.5, Y + 31.7, -36.95);
  }
  foot(7, 13, -40, -34);

  // ---- cloister wings
  const wings = [[-18, 18, -8, -2], [-18, -12, -2, 22], [12, 18, -2, 22], [-18, -2.5, 22, 28], [2.5, 18, 22, 28]];
  for (const [x0, x1, z0, z1] of wings) { wallBox(A, x0, x1, z0, z1, Y, 6.5, mCream, [3.25]); foot(x0, x1, z0, z1); }
  hipRoof(A, 0, -5, Y + 6.5, 6, 36, 2.6, 'x', 0.5);
  hipRoof(A, -15, 10, Y + 6.5, 6, 24, 2.6, 'z', 0.5);
  hipRoof(A, 15, 10, Y + 6.5, 6, 24, 2.6, 'z', 0.5);
  hipRoof(A, 0, 25, Y + 6.5, 6, 36, 2.6, 'x', 0.5);
  for (const [cx, cz] of [[-9, -5], [8, -5], [-8, 25], [9, 25]]) {
    bx(A, mCream, null, cx - 0.45, Y + 8, cz - 0.45, cx + 0.45, Y + 10.5, cz + 0.45);
    bx(A, mTrim, null, cx - 0.6, Y + 10.5, cz - 0.6, cx + 0.6, Y + 10.68, cz + 0.6);
    bx(A, mIron, null, cx - 0.28, Y + 10.68, cz - 0.28, cx + 0.28, Y + 10.72, cz + 0.28);
  }
  // gate arch over the 5 m gap (walkable beneath, no collider)
  const gate = spandrelG(5, 2.5, 4.1, 6); gate.translate(0, Y + 2.4, 22); A.add(gate, mCream);
  for (const zz of [28, 21.8]) {
    const band = archBandG(2.5, 2.85, 0.2); band.translate(0, Y + 2.4, zz); A.add(band, mTrim);
    for (const sx of [-1, 1]) bx(A, mTrim, null, sx * 2.5, Y, zz, sx * 2.85, Y + 2.4, zz + 0.2);
  }
  // outer windows with shutters
  for (const x of [-16, -12, -8, -4, 0, 4, 8, 12, 16]) {
    win(A, 'N', x, Y + 1.3, -8, 0.9, 1.6, mGreen); win(A, 'N', x, Y + 3.9, -8, 0.9, 1.7, mGreen);
  }
  for (const x of [-16, -12, -8, -4, 4, 8, 12, 16]) {
    win(A, 'S', x, Y + 1.3, 28, 0.9, 1.6, mGreen); win(A, 'S', x, Y + 3.9, 28, 0.9, 1.7, mGreen);
  }
  for (const z of [-6, -2, 2, 6, 10, 14, 18, 22, 26]) {
    win(A, 'W', -18, Y + 1.3, z, 0.9, 1.6, mGreen); win(A, 'W', -18, Y + 3.9, z, 0.9, 1.7, mGreen);
    win(A, 'E', 18, Y + 1.3, z, 0.9, 1.6, mGreen); win(A, 'E', 18, Y + 3.9, z, 0.9, 1.7, mGreen);
  }
  // courtyard: paving, arcades, library door, well
  bx(A, mPave, null, -12, Y, -2, 12, Y + 0.05, 22);
  bx(A, mPave, null, -2.5, Y, 22, 2.5, Y + 0.05, 34);
  arcade(A, 'S', -2, -12, 12, Y, null);
  arcade(A, 'E', -12, -2, 22, Y, null);
  arcade(A, 'W', 12, -2, 22, Y, c => c > 7 && c < 13);
  arcade(A, 'N', 22, -12, -3, Y, null);
  arcade(A, 'N', 22, 3, 12, Y, null);
  { // library door in the east wing
    const M = M4('W', 12, Y, 10);
    door(A, 'W', 12, Y, 10, 2.0, 3.0, std({ map: woodTex, color: 0x3d2414 }));
    bx(A, mTrim, M, -1.45, 3.2, 0, 1.45, 3.45, 0.34);
    A.add(poly([[-1.35, 3.45, 0.2], [1.35, 3.45, 0.2], [0, 4.2, 0.2]], 2), mTrim, M);
    for (const sx of [-1, 1]) {
      bx(A, mIron, M, sx * 1.75 - 0.02, 2.55, 0, sx * 1.75 + 0.02, 2.75, 0.3);
      bx(A, mLamp, M, sx * 1.75 - 0.12, 2.2, 0.12, sx * 1.75 + 0.12, 2.55, 0.34);
    }
    bx(A, mTrim, M, -0.9, 3.55, 0.2, 0.9, 3.58, 0.23);
    bx(A, mTrim, M, -0.03, 3.45, 0.2, 0.03, 3.9, 0.24);
  }
  { // well
    const cx = 0, cz = 10;
    cyl(A, mStone, cx, Y, cz, 1.3, 1.3, 1.0, 16);
    const rim = new THREE.TorusGeometry(1.15, 0.14, 6, 18); rim.rotateX(Math.PI / 2); rim.translate(cx, Y + 1.0, cz); A.add(rim, mTrim);
    const water = new THREE.CircleGeometry(1.0, 16); water.rotateX(-Math.PI / 2); water.translate(cx, Y + 1.02, cz); A.add(water, mWell);
    for (const s of [-1, 1]) bx(A, mWoodPost, null, cx + s * 1.2 - 0.1, Y, cz - 0.1, cx + s * 1.2 + 0.1, Y + 2.5, cz + 0.1);
    bx(A, mWoodPost, null, cx - 1.3, Y + 2.35, cz - 0.07, cx + 1.3, Y + 2.5, cz + 0.07);
    const wl = new THREE.CylinderGeometry(0.11, 0.11, 2.3, 8); wl.rotateZ(Math.PI / 2); wl.translate(cx, Y + 1.9, cz); A.add(wl, mWood);
    bx(A, mIron, null, cx + 1.15, Y + 1.5, cz - 0.02, cx + 1.45, Y + 1.56, cz + 0.02);
    bx(A, mIron, null, cx + 1.4, Y + 1.0, cz - 0.02, cx + 1.45, Y + 1.56, cz + 0.02);
    cyl(A, mIron, cx + 0.3, Y + 1.2, cz, 0.012, 0.012, 0.7, 4);
    cyl(A, mWoodDark, cx + 0.3, Y + 0.95, cz, 0.18, 0.22, 0.26, 8);
    gableRoof(A, cx, cz, Y + 2.5, 2.6, 2.8, 0.8, 'x', 0.3, mWood);
    colliders.push({ x: cx, z: cz, r: 1.3 });
  }

  // ---- extras: benches, flower pots, lane walls south of the gate
  bench(A, -9, Y, -8.7); bench(A, 9, Y, -8.7);
  for (const sx of [-1, 1]) {
    pot(A, sx * 2.9, Y, -11.6);
    pot(A, sx * 3.4, Y, 28.45);
  }
  pot(A, 11.4, Y, 8.4); pot(A, 11.4, Y, 11.6);
  for (const sx of [-1, 1]) {
    const x0 = sx > 0 ? 4.3 : -4.75, x1 = sx > 0 ? 4.75 : -4.3;
    lowWall(A, x0, x1, 28, 42, Y);
    colliders.push({ x0, x1, z0: 28, z1: 42 });
    for (let z = 32; z <= 42; z += 5) bx(A, mTrim, null, sx * 4.525 - 0.35, Y - 0.3, z - 0.35, sx * 4.525 + 0.35, Y + 1.15, z + 0.35);
    pot(A, sx * 4.525, Y + 1.15, 42);
  }
  bench(A, -2.5, Y, 38); bench(A, 2.5, Y, 38);

  A.flush(g);
  buildJetty(g, -98, -80, 10, 0.55);
  return out;
}

// ---------------------------------------------------------------- village
const VSPOTS = [[-968, 282, 0.3], [-962, 320, -0.2], [-940, 342, 1.4], [-906, 338, 1.7], [-950, 256, 0.1], [-990, 306, 0]];
const VTWO = [true, false, true, true, true, false];

export function buildVillage(scene) {
  const out = [];
  VSPOTS.forEach(([x, z, rot], i) => {
    const A = new Acc(), g = new THREE.Group();
    g.position.set(x, heightAt(x, z) - 0.5, z); g.rotation.y = rot; scene.add(g);
    const two = VTWO[i], F = 0.5, hs = two ? 5.6 : 3.1, wm = VMATS[i % VMATS.length], sh = i % 2 ? mBlue : mGreen, rise = 2.3;
    const top = F + hs;
    bx(A, wm, null, -4.5, -2.2, -3.5, 4.5, top, 3.5);
    bx(A, mTrim, null, -4.62, -2.2, -3.62, 4.62, F + 0.4, 3.62);
    if (two) bx(A, mTrim, null, -4.56, F + 3.0, -3.56, 4.56, F + 3.14, 3.56);
    bx(A, mTrim, null, -4.7, top - 0.22, -3.7, 4.7, top, 3.7);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const cx = sx * 4.5, cz = sz * 3.5;
      for (let k = 0; F + k * 0.6 + 0.5 < top - 0.2; k++) {
        const y = F + 0.4 + k * 0.6, even = k % 2 === 0;
        bx(A, mTrim, null, cx - sx * (even ? 0.6 : 0.3), y, cz - sz * (even ? 0.3 : 0.6), cx + sx * 0.06, y + 0.5, cz + sz * 0.06);
      }
    }
    gableRoof(A, 0, 0, top, 7, 9, rise, 'x', 0.45, wm);
    bx(A, wm, null, -2.7, top + 0.2, -0.4, -1.9, top + rise + 1.2, 0.4);
    bx(A, mTrim, null, -2.85, top + rise + 1.2, -0.55, -1.75, top + rise + 1.34, 0.55);
    bx(A, mIron, null, -2.6, top + rise + 1.34, -0.3, -2.0, top + rise + 1.38, 0.3);

    // front (south, local +z)
    if (i % 2 === 0) archDoor(A, 'S', 1.5, F, 3.5, 1.0, 2.1, 0.2); else door(A, 'S', 1.5, F, 3.5, 1.0, 2.1);
    win(A, 'S', -2.4, F + 0.9, 3.5, 0.85, 1.15, sh); win(A, 'S', 3.3, F + 0.9, 3.5, 0.85, 1.15, sh);
    if (two) {
      const xs = i === 3 ? [-3.0, 3.3] : [-2.4, 1.5, 3.3];
      for (const wx of xs) win(A, 'S', wx, F + 3.6, 3.5, 0.85, 1.15, sh);
    }
    win(A, 'N', -2.4, F + 0.9, -3.5, 0.85, 1.15, sh); win(A, 'N', 2.4, F + 0.9, -3.5, 0.85, 1.15, sh);
    if (two) { win(A, 'N', -2.4, F + 3.6, -3.5, 0.85, 1.15, sh); win(A, 'N', 2.4, F + 3.6, -3.5, 0.85, 1.15, sh); }
    win(A, 'W', -4.5, F + 0.9, 0, 0.85, 1.15, sh);
    if (two) win(A, 'W', -4.5, F + 3.6, 0, 0.85, 1.15, sh);
    if (two && i % 2 === 0) {   // outside stone stairs (balatura) to the upper floor on the east gable
      for (let k = 0; k < 7; k++) bx(A, mStone, null, 4.5, -1.5, -3.0 + k * 0.5, 5.6, F + (k + 1) * 0.4286, -2.5 + k * 0.5);
      bx(A, mStone, null, 4.5, -1.5, 0.5, 5.6, F + 3.0, 1.9);
      bx(A, mTrim, null, 4.5, F + 3.0, 0.5, 5.7, F + 3.1, 1.95);
      bx(A, mIron, null, 5.55, F + 3.1, 0.5, 5.6, F + 3.95, 1.9);
      bx(A, mIron, null, 5.5, F + 3.9, 0.5, 5.65, F + 3.97, 1.9);
      door(A, 'E', 4.5, F + 3.0, 1.2, 0.9, 2.0);
      win(A, 'E', 4.5, F + 3.6, -1.8, 0.85, 1.15, sh);
    } else if (i !== 3) {
      win(A, 'E', 4.5, F + 0.9, 0, 0.85, 1.15, sh);
      if (two) win(A, 'E', 4.5, F + 3.6, 0, 0.85, 1.15, sh);
    } else {
      win(A, 'E', 4.5, F + 0.9, 0, 0.85, 1.15, sh); win(A, 'E', 4.5, F + 3.6, 0, 0.85, 1.15, sh);
    }
    pot(A, 0.5, F, 3.9); pot(A, 2.55, F, 3.9);

    if (i === 3) {   // konoba: pergola, table, barrels, sign
      const pw = mWoodPost;
      for (const sx of [-1, 1]) {
        bx(A, pw, null, sx * 3.7 - 0.1, -0.5, 7.3, sx * 3.7 + 0.1, F + 2.7, 7.5);
        bx(A, pw, null, sx * 3.7 - 0.1, F + 2.7, 3.5, sx * 3.7 + 0.1, F + 2.9, 7.5);
      }
      bx(A, pw, null, -3.9, F + 2.7, 7.3, 3.9, F + 2.9, 7.5);
      bx(A, pw, null, -3.9, F + 2.7, 3.5, 3.9, F + 2.9, 3.7);
      for (let zz = 3.9; zz < 7.3; zz += 0.5) bx(A, pw, null, -3.9, F + 2.9, zz, 3.9, F + 3.0, zz + 0.12);
      for (const [vx, vz, vr] of [[-2.5, 5, 1.1], [0, 6, 1.3], [2.8, 4.5, 1.0], [1, 7, 0.9], [-3.2, 6.6, 0.9]]) {
        const v = new THREE.IcosahedronGeometry(vr, 1); v.scale(1, 0.28, 0.9); v.translate(vx, F + 3.2, vz); A.add(v, mVine);
      }
      bx(A, pw, null, -0.9, F + 0.7, 5.2, 0.9, F + 0.78, 6.0);
      for (const lx of [-0.8, 0.8]) for (const lz of [5.3, 5.9]) bx(A, pw, null, lx - 0.04, F, lz - 0.04, lx + 0.04, F + 0.7, lz + 0.04);
      for (const bz of [4.75, 6.45]) {
        bx(A, pw, null, -0.9, F + 0.42, bz - 0.15, 0.9, F + 0.48, bz + 0.15);
        for (const lx of [-0.75, 0.75]) bx(A, pw, null, lx - 0.04, F, bz - 0.04, lx + 0.04, F + 0.42, bz + 0.04);
      }
      cyl(A, mWoodDark, -3.4, F, 4.3, 0.36, 0.36, 0.85, 10); cyl(A, mWoodDark, -3.0, F, 5.1, 0.36, 0.36, 0.85, 10);
      for (const [bxx, bzz] of [[-3.4, 4.3], [-3.0, 5.1]]) cyl(A, mIron, bxx, F + 0.4, bzz, 0.375, 0.375, 0.05, 10);
      const sM = M4('S', 0, F + 3.5, 3.5);
      bx(A, mWoodDark, sM, -1.25, 0, 0, 1.25, 0.8, 0.08);
      for (const sx of [-1, 1]) bx(A, mIron, sM, sx * 1.1 - 0.03, 0.8, 0, sx * 1.1 + 0.03, 1.0, 0.04);
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 0.62), std({ map: signTex('KONOBA', 512, 138, '#4a2e1b', '#f3e2b8', '#c9a45c') }));
      sign.position.set(0, F + 3.9, 3.5 + 0.09); sign.castShadow = true; g.add(sign);
    }
    A.flush(g);
    colliders.push({ x, z, r: 5.2 });
    out.push({ x0: x - 4, x1: x + 4, z0: z - 3.5, z1: z + 3.5 });
  });
  return out;
}

// ---------------------------------------------------------------- canoe club
function canoeG() {
  const g = new THREE.SphereGeometry(1, 16, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);
  g.scale(2.3, 0.4, 0.55);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const t = Math.abs(p.getX(i)) / 2.3;
    p.setZ(i, p.getZ(i) * (1 - 0.35 * t * t)); p.setY(i, p.getY(i) + 0.14 * t * t);
  }
  g.computeVertexNormals(); g.rotateY(Math.PI / 2);
  return g;
}

export function buildCanoeClub(scene, x, z, rot = 0) {
  const A = new Acc(), g = new THREE.Group();
  g.position.set(x, heightAt(x, z), z); g.rotation.y = rot; scene.add(g);
  const wh = 3.2;
  bx(A, mStone, null, -5.1, -1.8, -3.6, 5.1, 0.7, 3.6);
  bx(A, mWood, null, -5, 0.7, -3.5, 5, wh, 3.5);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) bx(A, mWoodPost, null, sx * 5 - 0.13, 0.7, sz * 3.5 - 0.13, sx * 5 + 0.13, wh, sz * 3.5 + 0.13);
  bx(A, mWoodPost, null, -5.1, wh - 0.15, -3.6, 5.1, wh, 3.6);
  gableRoof(A, 0, 0, wh, 10, 7, 2.4, 'z', 0.6, mWood);
  // boat door on the front (south, +z)
  const dM = M4('S', 0, 0.7, 3.5);
  bx(A, mDarkInner, dM, -1.7, 0, 0, 1.7, 2.3, 0.04);
  for (const sx of [-1, 1]) bx(A, mWoodPost, dM, sx * 1.7 - (sx > 0 ? 0 : 0.2), 0, 0, sx * 1.7 + (sx > 0 ? 0.2 : 0), 2.5, 0.15);
  bx(A, mWoodPost, dM, -1.9, 2.3, 0, 1.9, 2.5, 0.15);
  bx(A, mWood, dM, 0.1, 0, 0.15, 1.8, 2.3, 0.25);
  bx(A, mIron, dM, -1.9, 2.5, 0.2, 2.0, 2.58, 0.26);
  bx(A, mWoodDark, dM, 0.15, 1.0, 0.25, 0.4, 1.12, 0.3);
  win(A, 'S', -3.7, 1.8, 3.5, 0.8, 0.9, mBlue, mWoodPost); win(A, 'S', 3.7, 1.8, 3.5, 0.8, 0.9, mBlue, mWoodPost);
  for (const zz of [-1.5, 1.5]) { win(A, 'E', 5, 1.8, zz, 0.8, 0.9, mBlue, mWoodPost); win(A, 'W', -5, 1.8, zz, 0.8, 0.9, mBlue, mWoodPost); }
  win(A, 'N', -2, 1.8, -3.5, 0.8, 0.9, mBlue, mWoodPost); win(A, 'N', 2, 1.8, -3.5, 0.8, 0.9, mBlue, mWoodPost);
  bx(A, mWood, null, -2.4, -0.5, 3.5, 2.4, 0.15, 5.6);      // apron in front of the door
  bx(A, mWoodPost, null, -2.4, -0.5, 5.5, 2.4, -0.05, 5.7);
  bx(A, mWoodPost, null, 2.6, 0, 3.7, 4.4, 0.45, 4.2);       // bench by the door
  bx(A, mWoodPost, null, 2.7, -0.5, 3.75, 2.85, 0, 4.15); bx(A, mWoodPost, null, 4.15, -0.5, 3.75, 4.3, 0, 4.15);
  // sign
  const sM = M4('S', 0, 3.55, 3.5);
  bx(A, mWoodDark, sM, -2.0, 0, 0, 2.0, 0.95, 0.08);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 0.8), std({ map: signTex('KANU KLUB KRKA', 1024, 216, '#1f4f7a', '#f6f1e3', '#f6f1e3') }));
  sign.position.set(0, 3.55 + 0.475, 3.5 + 0.09); sign.castShadow = true; g.add(sign);
  // canoe rack with three canoes (local +x side)
  const rx = 8, bars = [0.75, 1.5, 2.25];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) bx(A, mWoodPost, null, rx + sx * 0.85 - 0.07, -0.8, sz * 2.0 - 0.07, rx + sx * 0.85 + 0.07, 2.9, sz * 2.0 + 0.07);
  for (const hb of bars) for (const sz of [-1, 1]) bx(A, mWoodPost, null, rx - 0.92, hb - 0.08, sz * 2.0 - 0.07, rx + 0.92, hb, sz * 2.0 + 0.07);
  bars.forEach((hb, k) => {
    const c = canoeG(); c.translate(rx + (k - 1) * 0.03, hb + 0.38, (k - 1) * 0.25); A.add(c, mCanoe[k]);
    for (const tz of [-0.9, 0.9]) bx(A, mWood, null, rx - 0.5, hb + 0.3, tz + (k - 1) * 0.25 - 0.04, rx + 0.5, hb + 0.36, tz + (k - 1) * 0.25 + 0.04);
  });
  // flagpole with a Croatian flag
  const px = -6.3, pz = 4.6;
  const pole = new THREE.CylinderGeometry(0.06, 0.09, 7, 8); pole.translate(px, 3.5, pz); A.add(pole, mPole);
  const ball = new THREE.IcosahedronGeometry(0.12, 1); ball.translate(px, 7.1, pz); A.add(ball, mGold);
  bx(A, mFlagR, null, px + 0.08, 6.4, pz - 0.01, px + 1.48, 6.7, pz + 0.01);
  bx(A, mFlagW, null, px + 0.08, 6.1, pz - 0.01, px + 1.48, 6.4, pz + 0.01);
  bx(A, mFlagB, null, px + 0.08, 5.8, pz - 0.01, px + 1.48, 6.1, pz + 0.01);
  for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) if ((a + b) % 2 === 0) bx(A, mFlagR, null, px + 0.55 + a * 0.1, 6.0 + b * 0.1, pz + 0.01, px + 0.65 + a * 0.1, 6.1 + b * 0.1, pz + 0.025);
  bx(A, mStone, null, px - 0.3, -0.5, pz - 0.3, px + 0.3, 0.25, pz + 0.3);
  A.flush(g);
  colliders.push({ x, z, r: 6 });
  const c = Math.cos(rot), s = Math.sin(rot);
  const xs = [], zs = [];
  for (const [lx, lz] of [[-5, -3.5], [5, -3.5], [5, 3.5], [-5, 3.5]]) { xs.push(x + lx * c + lz * s); zs.push(z - lx * s + lz * c); }
  return [{ x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) }];
}

// ================================================================ Skradinski buk additions
const RX = a => new THREE.Matrix4().makeRotationX(a);
const mMillstone = std({ color: 0xd6cfbb, roughness: 0.95 });
const mRockA = std({ color: 0xcdc4a6, flatShading: true, roughness: 1 });
const mRockB = std({ color: 0xb4ae92, flatShading: true, roughness: 1 });
const mRockM = std({ color: 0x7c8f58, flatShading: true, roughness: 1 });
const mRockM2 = std({ color: 0x5f7a45, flatShading: true, roughness: 1 });
const mRockCore = std({ color: 0xa8a28a, flatShading: true, roughness: 1 });
const mRockIn = std({ color: 0x5e5a4c, flatShading: true, roughness: 1 });

// ---------------------------------------------------------------- boardwalk
export function buildBoardwalk(scene, boxes) {
  const A = new Acc(), g = new THREE.Group(); scene.add(g);
  for (const b of boxes) {
    const { x0, x1, z0, z1, top } = b, rails = b.rails || '';
    const dx = x1 - x0, dz = z1 - z0, alongX = dx >= dz;
    // deck: planks (~0.3 m, 8 stripes per 2.4 m tile) run across the shorter side
    const dg = new THREE.BoxGeometry(dx, 0.12, dz);
    dg.translate((x0 + x1) / 2, top - 0.06, (z0 + z1) / 2);
    const pos = dg.attributes.position, nor = dg.attributes.normal, uv = dg.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      const px = pos.getX(i), py = pos.getY(i), pz = pos.getZ(i);
      let u, v;
      if (Math.abs(nor.getY(i)) > 0.5) { if (alongX) { u = pz; v = px; } else { u = px; v = pz; } }
      else if (Math.abs(nor.getX(i)) > 0.5) { u = pz; v = py; }
      else { u = px; v = py; }
      uv.setXY(i, u / 2.4, v / 2.4);
    }
    A.add(dg, mWood);
    // stringers along the long side
    if (alongX) for (const f of [0.25, 0.75]) { const zz = z0 + dz * f; bx(A, mWoodPost, null, x0, top - 0.32, zz - 0.07, x1, top - 0.12, zz + 0.07); }
    else for (const f of [0.25, 0.75]) { const xx = x0 + dx * f; bx(A, mWoodPost, null, xx - 0.07, top - 0.32, z0, xx + 0.07, top - 0.12, z1); }
    // support posts: corners + every <= 4 m along both long edges
    const L = alongX ? dx : dz, nseg = Math.max(1, Math.ceil(L / 4));
    for (let i = 0; i <= nseg; i++) for (const s of [0, 1]) {
      const px = alongX ? x0 + 0.15 + (dx - 0.3) * i / nseg : (s ? x1 - 0.15 : x0 + 0.15);
      const pz = alongX ? (s ? z1 - 0.15 : z0 + 0.15) : z0 + 0.15 + (dz - 0.3) * i / nseg;
      const yb = Math.min(heightAt(px, pz), top) - 1.5;
      cyl(A, mWoodPost, px, yb, pz, 0.11, 0.11, (top - 0.12) - yb, 6);
    }
    // rails
    for (const c of rails) {
      const onX = c === 'n' || c === 's';            // edge runs along x
      const fixed = c === 'n' ? z0 + 0.06 : c === 's' ? z1 - 0.06 : c === 'w' ? x0 + 0.06 : c === 'e' ? x1 - 0.06 : null;
      if (fixed === null) continue;
      const a0 = onX ? x0 : z0, a1 = onX ? x1 : z1, n = Math.max(1, Math.ceil((a1 - a0) / 2));
      const box = (pa, ya, pb, yb2, hw) => onX
        ? bx(A, mWoodPost, null, pa, ya, fixed - hw, pb, yb2, fixed + hw)
        : bx(A, mWoodPost, null, fixed - hw, ya, pa, fixed + hw, yb2, pb);
      for (let i = 0; i <= n; i++) {
        const p = a0 + 0.06 + (a1 - a0 - 0.12) * i / n;
        box(p - 0.05, top, p + 0.05, top + 1.05, 0.05);
      }
      box(a0, top + 1.0, a1, top + 1.07, 0.045);
      box(a0, top + 0.5, a1, top + 0.54, 0.025);
    }
    decks.push({ x0, x1, z0, z1, top });
  }
  A.flush(g);
}

// ---------------------------------------------------------------- watermill
export function buildMill(scene, x0, x1, z0, z1, y) {
  const A = new Acc(), g = new THREE.Group(); scene.add(g);
  const zc = (z0 + z1) / 2, xc = (x0 + x1) / 2, H = 3.6;
  wallBox(A, x0, x1, z0, z1, y, H, mStone);
  gableRoof(A, xc, zc, y + H, (x1 - x0) + 0.1, (z1 - z0), (x1 - x0) * 0.36, 'z', 0.45, mStone);
  door(A, 'W', x0, y, zc, 1.3, 2.3);
  bx(A, mStone, null, x0 - 0.9, y - 0.5, zc - 0.9, x0 - 0.3, y - 0.12, zc + 0.9);   // threshold step
  win(A, 'N', xc, y + 1.4, z0, 0.7, 0.9, mGreen);
  win(A, 'S', xc, y + 1.4, z1, 0.7, 0.9, mGreen);
  bx(A, mWoodDark, null, x1 - 0.05, y + 0.6, zc - 0.35, x1 + 0.12, y + 1.4, zc - 0.15);   // axle bearing blocks
  bx(A, mWoodDark, null, x1 - 0.05, y + 0.6, zc + 0.15, x1 + 0.12, y + 1.4, zc + 0.35);

  // millstone on a plinth outside the door
  const mx = x0 - 1.5, mz = zc + 2.4;
  bx(A, mStone, null, mx - 0.9, y - 0.6, mz - 0.9, mx + 0.9, y + 0.25, mz + 0.9);
  const ms = new THREE.CylinderGeometry(0.7, 0.7, 0.28, 20); ms.translate(mx, y + 0.25 + 0.14, mz); A.add(ms, mMillstone);
  const hole = new THREE.CircleGeometry(0.14, 12); hole.rotateX(-Math.PI / 2); hole.translate(mx, y + 0.25 + 0.285, mz); A.add(hole, mDarkInner);
  A.flush(g);

  // waterwheel (axis along x, spins in the y-z plane)
  const W = new THREE.Group(), WA = new Acc();
  W.position.set(x1 + 0.9, y + 1.0, zc); g.add(W);
  for (const sx of [-0.45, 0.45]) {
    const rim = new THREE.TorusGeometry(2.0, 0.09, 4, 28); rim.rotateY(Math.PI / 2); rim.translate(sx, 0, 0); WA.add(rim, mWoodDark);
  }
  for (const sx of [-0.4, 0.4]) for (let k = 0; k < 8; k++)
    bx(WA, mWoodDark, RX(k * Math.PI / 4), sx - 0.06, 0.3, -0.05, sx + 0.06, 2.0, 0.05);
  for (let k = 0; k < 12; k++) bx(WA, mWood, RX(k * Math.PI / 6), -0.5, 1.8, -0.04, 0.5, 2.1, 0.04);
  const hub = new THREE.CylinderGeometry(0.35, 0.35, 1.0, 10); hub.rotateZ(Math.PI / 2); WA.add(hub, mWoodDark);
  const axle = new THREE.CylinderGeometry(0.12, 0.12, 1.9, 8); axle.rotateZ(Math.PI / 2); axle.translate(-0.35, 0, 0); WA.add(axle, mWoodDark);
  WA.flush(W);

  colliders.push({ x0, x1, z0, z1 });
  colliders.push({ x0: x1, x1: x1 + 1.6, z0: zc - 2.2, z1: zc + 2.2 });
  colliders.push({ x: mx, z: mz, r: 0.8 });
  return { footprint: { x0, x1, z0, z1 }, wheel: W, millstone: { x: mx, z: mz } };
}

// ---------------------------------------------------------------- sluice gate
export function buildSluice(scene, x, z, y, label) {
  const A = new Acc(), g = new THREE.Group(); scene.add(g);
  for (const s of [-1, 1]) bx(A, mWoodPost, null, x - 0.1, y - 0.2, z + s * 0.7 - 0.1, x + 0.1, y + 2.3, z + s * 0.7 + 0.1);
  bx(A, mWoodDark, null, x - 0.15, y + 2.3, z - 0.85, x + 0.15, y + 2.5, z + 0.85);
  bx(A, mWoodDark, null, x - 0.16, y + 1.69, z - 0.31, x - 0.12, y + 2.31, z + 0.31);   // plaque backing
  A.flush(g);

  const gg = new THREE.BoxGeometry(0.08, 1.1, 1.2), guv = gg.attributes.uv, gn = gg.attributes.normal;
  for (let i = 0; i < guv.count; i++) if (Math.abs(gn.getX(i)) > 0.5) guv.setXY(i, guv.getY(i), guv.getX(i));   // vertical planks
  const gate = new THREE.Mesh(gg, mWood);
  gate.position.set(x, y + 1.45, z); gate.castShadow = gate.receiveShadow = true; g.add(gate);

  // iron handwheel on the west side of the north post, axis along x
  const wheel = new THREE.Group(), WA = new Acc();
  wheel.position.set(x - 0.4, y + 1.2, z - 0.7); g.add(wheel);
  const ring = new THREE.TorusGeometry(0.36, 0.03, 5, 20); ring.rotateY(Math.PI / 2); WA.add(ring, mIron);
  bx(WA, mIron, null, -0.015, -0.36, -0.015, 0.015, 0.36, 0.015);
  bx(WA, mIron, null, -0.015, -0.015, -0.36, 0.015, 0.015, 0.36);
  const hub = new THREE.CylinderGeometry(0.06, 0.06, 0.08, 8); hub.rotateZ(Math.PI / 2); WA.add(hub, mIron);
  const shaft = new THREE.CylinderGeometry(0.025, 0.025, 0.3, 6); shaft.rotateZ(Math.PI / 2); shaft.translate(0.15, 0, 0); WA.add(shaft, mIron);
  bx(WA, mIron, null, -0.03, 0.34, -0.1, 0.03, 0.4, -0.04);   // handle knob
  WA.flush(wheel);

  // plaque with a Glagolitic letter, facing west
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const ctx = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const draw = () => {
    ctx.fillStyle = '#d9d2bc'; ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = '#8c846c'; ctx.lineWidth = 5; ctx.strokeRect(5, 5, 118, 118);
    ctx.font = '96px "Noto Sans Glagolitic", serif'; ctx.fillStyle = '#7a2e1e';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(label, 64, 68);
  };
  draw();
  try {
    const p = document.fonts && document.fonts.load('96px "Noto Sans Glagolitic"', label);
    if (p && p.then) p.then(() => { draw(); tex.needsUpdate = true; }).catch(() => {});
  } catch (e) { /* font API unavailable */ }
  const plaque = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.55), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 }));
  plaque.rotation.y = -Math.PI / 2; plaque.position.set(x - 0.17, y + 2.0, z); plaque.castShadow = true; g.add(plaque);

  colliders.push({ x, z, r: 0.85 });
  return { gate, wheel, x, z };
}

// ---------------------------------------------------------------- travertine grotto
export function buildGrotto(scene, x0, x1, z0, z1, y, height) {
  const A = new Acc(), g = new THREE.Group(); scene.add(g);
  const cx = (x0 + x1) / 2, xr0 = x0 + 1.3, xr1 = x1 - 1.3, zr0 = z0 + 1.3, zs = z1 - 1.3;
  const ceil = y + 3, top = y + height, b0 = y - 1, mj0 = cx - 1.5, mj1 = cx + 1.5;

  // solid cores
  bx(A, mRockCore, null, x0, b0, z0, xr0, ceil, z1);          // west
  bx(A, mRockCore, null, xr1, b0, z0, x1, ceil, z1);          // east
  bx(A, mRockCore, null, xr0, b0, z0, xr1, ceil, zr0);        // north
  bx(A, mRockCore, null, xr0, b0, zs, mj0, ceil, z1);         // south, west of mouth
  bx(A, mRockCore, null, mj1, b0, zs, xr1, ceil, z1);         // south, east of mouth
  bx(A, mRockCore, null, x0, ceil, z0, x1, top, z1);          // roof mass
  // dark interior liners (thin slabs on the room-side faces) and floor
  const t = 0.03;
  bx(A, mRockIn, null, xr0, y, zr0, xr0 + t, ceil, zs);
  bx(A, mRockIn, null, xr1 - t, y, zr0, xr1, ceil, zs);
  bx(A, mRockIn, null, xr0, y, zr0, xr1, ceil, zr0 + t);
  bx(A, mRockIn, null, xr0, y, zs - t, mj0, ceil, zs);
  bx(A, mRockIn, null, mj1, y, zs - t, xr1, ceil, zs);
  bx(A, mRockIn, null, mj0, y, zs, mj0 + t, ceil, z1);
  bx(A, mRockIn, null, mj1 - t, y, zs, mj1, ceil, z1);
  bx(A, mRockIn, null, xr0, ceil - t, zr0, xr1, ceil, z1);
  bx(A, mRockIn, null, xr0, y - 0.3, zr0, xr1, y + 0.02, z1);
  // stalactites
  { const r = lcg(31);
    for (let i = 0; i < 7; i++) {
      const h = 0.5 + r() * 0.5, rad = 0.12 + r() * 0.1;
      const c = new THREE.ConeGeometry(rad, h, 6, 1, true); c.rotateX(Math.PI);
      c.translate(xr0 + 0.8 + r() * (xr1 - xr0 - 1.6), ceil - t - h / 2, zr0 + 0.8 + r() * (zs - zr0 - 1.6)); A.add(c, mRockIn);
    }
  }
  // pedestal
  const pz = z0 + 2.4;
  bx(A, mRockA, null, cx - 0.25, y, pz - 0.25, cx + 0.25, y + 0.9, pz + 0.25);

  // boulder cladding (deterministic), thinned until it fits the triangle budget
  const gen = k => {
    const r = lcg(777), out = [], sh = 2.2 * k, sv = 1.8 * k;
    const rock = (px, py, pz, rad, flat, moss, face) => {
      const s = [rad * (0.85 + r() * 0.35), rad * flat * (0.8 + r() * 0.4), rad * (0.85 + r() * 0.35)];
      const m = r() + moss, mat = m < 0.35 ? mRockA : m < 0.65 ? mRockB : m < 0.95 ? mRockM : mRockM2;
      if (face === 'S' && py - s[1] < ceil && Math.abs(px - cx) < 1.5 + s[0] * 1.05) px = cx + (px >= cx ? 1 : -1) * (1.5 + s[0] * 1.05);
      out.push({ px, py, pz, s, ry: r() * 6.283, rx: (r() - 0.5) * 0.6, dod: r() < 0.4, mat });
    };
    const rows = [];
    for (let yy = y - 0.5; yy <= top - 0.8; yy += sv) rows.push(yy);
    rows.forEach((yy, ri) => {
      const off = (ri % 2) * sh / 2;
      for (let z = z0 - 0.4 + off; z <= z1 + 0.2; z += sh) {
        rock(x0 + (r() - 0.7) * 0.4, yy + (r() - 0.5) * 0.6, z + (r() - 0.5) * 0.6, 0.75 + r() * 0.2, 1, 0, 'W');
        rock(x1 - (r() - 0.7) * 0.4, yy + (r() - 0.5) * 0.6, z + (r() - 0.5) * 0.6, 0.75 + r() * 0.2, 1, 0, 'E');
      }
      for (let x = x0 - 0.4 + off; x <= x1 + 0.4; x += sh) {
        rock(x + (r() - 0.5) * 0.6, yy + (r() - 0.5) * 0.6, z0 + (r() - 0.7) * 0.4, 0.75 + r() * 0.2, 1, 0, 'N');
        rock(x + (r() - 0.5) * 0.6, yy + (r() - 0.5) * 0.6, z1 - (r() - 0.7) * 0.4, 0.75 + r() * 0.2, 1, 0, 'S');
      }
    });
    for (let x = x0 + 0.5; x <= x1 - 0.3; x += sh) for (let z = z0 + 0.5; z <= z1; z += sh)
      rock(x + (r() - 0.5) * 0.8, top - 0.45 + (r() - 0.5) * 0.4, z + (r() - 0.5) * 0.8, 0.95 + r() * 0.35, 0.55, 0.3, 'T');
    return out;
  };
  let k = 1, list = gen(k);
  while (list.length > 150 && k < 4) { k *= 1.12; list = gen(k); }
  const q = new THREE.Quaternion(), e = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3();
  for (const b of list) {
    const geo = b.dod ? new THREE.DodecahedronGeometry(1, 0) : new THREE.IcosahedronGeometry(1, 0);
    e.set(b.rx, b.ry, 0); q.setFromEuler(e); P.set(b.px, b.py, b.pz); S.set(b.s[0], b.s[1], b.s[2]);
    A.add(geo, b.mat, new THREE.Matrix4().compose(P, q, S));
  }
  A.flush(g);

  colliders.push({ x0, x1: xr0, z0, z1 });
  colliders.push({ x0: xr1, x1, z0, z1 });
  colliders.push({ x0: xr0, x1: xr1, z0, z1: zr0 });
  colliders.push({ x0: xr0, x1: mj0, z0: zs, z1 });
  colliders.push({ x0: mj1, x1: xr1, z0: zs, z1 });
  colliders.push({ x: cx, z: pz, r: 0.45 });
  return {
    footprint: { x0, x1, z0, z1 },
    pedestal: { x: cx, y: y + 0.9, z: pz },
    mouth: { x: cx, z: z1, y, w: 3, h: 3 },
  };
}
