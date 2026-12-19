// Split outside the walls of Diocletian's Palace: Riva promenade, quay, moored boats, roads, houses,
// market, park statue of Grgur Ninski and distant islands. Self-contained; all geometry is built in code.
// LOCAL coordinates: u = east, v = south, y up. World x = ox + u, world z = oz + v.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { colliders, decks, riverRocks, rng } from './world.js';

// ---------------------------------------------------------------- canvas textures
function mkTex(w, h, draw, rx = 1, ry = 1) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  t.repeat.set(rx, ry);
  return t;
}
function speckle(g, S, n, r, a) {
  for (let i = 0; i < n; i++) {
    g.fillStyle = r() < 0.5 ? `rgba(70,60,45,${a})` : `rgba(255,255,255,${a * 1.2})`;
    g.fillRect(r() * S, r() * S, 1 + r() * 2, 1 + r() * 2);
  }
}

// ---------------------------------------------------------------- accumulating triangle soup (non-indexed, vertex colours)
class Acc {
  constructor(mode = 'w', s = 0.25, fs = s) { this.p = []; this.c = []; this.t = []; this.mode = mode; this.s = s; this.fs = fs; }
  uvOf(q) { return this.mode === 'w' ? [(q[0] + q[2]) * this.s, q[1] * this.s] : [q[0] * this.s, q[2] * this.s]; }
  tri(a, b, c, col, cen, ua, ub, uc) {
    let A = [a, ua || this.uvOf(a)], B = [b, ub || this.uvOf(b)], C = [c, uc || this.uvOf(c)];
    if (cen) {
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const d = nx * ((a[0] + b[0] + c[0]) / 3 - cen[0]) + ny * ((a[1] + b[1] + c[1]) / 3 - cen[1]) + nz * ((a[2] + b[2] + c[2]) / 3 - cen[2]);
      if (d < 0) { const tmp = B; B = C; C = tmp; }
    }
    for (const V of [A, B, C]) { this.p.push(V[0][0], V[0][1], V[0][2]); this.c.push(col.r, col.g, col.b); this.t.push(V[1][0], V[1][1]); }
  }
  quad(a, b, c, d, col, cen, uvs) {
    this.tri(a, b, c, col, cen, uvs && uvs[0], uvs && uvs[1], uvs && uvs[2]);
    this.tri(a, c, d, col, cen, uvs && uvs[0], uvs && uvs[2], uvs && uvs[3]);
  }
  // horizontal upward-facing rectangle with flat uv
  rect(x0, x1, z0, z1, y, col) {
    const s = this.fs;
    this.quad([x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], col, [(x0 + x1) / 2, y - 1, (z0 + z1) / 2],
      [[x0 * s, z0 * s], [x1 * s, z0 * s], [x1 * s, z1 * s], [x0 * s, z1 * s]]);
  }
  box(x0, x1, y0, y1, z0, z1, col, noTop = false, noBottom = false, P = null) {
    const K = P || ((x, y, z) => [x, y, z]);
    const cen = K((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    this.quad(K(x1, y0, z0), K(x1, y1, z0), K(x1, y1, z1), K(x1, y0, z1), col, cen);
    this.quad(K(x0, y0, z0), K(x0, y0, z1), K(x0, y1, z1), K(x0, y1, z0), col, cen);
    this.quad(K(x0, y0, z1), K(x1, y0, z1), K(x1, y1, z1), K(x0, y1, z1), col, cen);
    this.quad(K(x0, y0, z0), K(x0, y1, z0), K(x1, y1, z0), K(x1, y0, z0), col, cen);
    if (!noTop) this.quad(K(x0, y1, z0), K(x0, y1, z1), K(x1, y1, z1), K(x1, y1, z0), col, cen);
    if (!noBottom) this.quad(K(x0, y0, z0), K(x1, y0, z0), K(x1, y0, z1), K(x0, y0, z1), col, cen);
  }
  geo() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.t, 2));
    g.computeVertexNormals();
    g.computeBoundingSphere();
    return g;
  }
  get empty() { return this.p.length === 0; }
}
const C = h => new THREE.Color(h);

const _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);
const M = (x, y, z, ry = 0, sx = 1, sy = sx, sz = sx) =>
  new THREE.Matrix4().compose(_p.set(x, y, z), _q.setFromAxisAngle(_up, ry), _s.set(sx, sy, sz));

function limb(a, b, r0, r1, seg = 8) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b);
  const d = B.clone().sub(A), len = d.length();
  const geo = new THREE.CylinderGeometry(r1, r0, len, seg, 1);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  geo.applyMatrix4(new THREE.Matrix4().compose(A.clone().add(B).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1)));
  return geo;
}

// hip roof over rectangle [x0,x1]x[z0,z1], eaves at y0, ridge at y0+hh
function hipRoof(acc, x0, x1, z0, z1, y0, hh, col) {
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, hw = (x1 - x0) / 2, hd = (z1 - z0) / 2;
  const A = [x0, y0, z0], B = [x1, y0, z0], Cc = [x1, y0, z1], D = [x0, y0, z1];
  const cen = [cx, y0 + hh * 0.3, cz];
  if (hw >= hd) {
    const e = Math.max(hw - hd, 0.05), P = [cx - e, y0 + hh, cz], Q = [cx + e, y0 + hh, cz];
    acc.quad(A, B, Q, P, col, cen); acc.quad(Cc, D, P, Q, col, cen); acc.tri(D, A, P, col, cen); acc.tri(B, Cc, Q, col, cen);
  } else {
    const e = Math.max(hd - hw, 0.05), P = [cx, y0 + hh, cz - e], Q = [cx, y0 + hh, cz + e];
    acc.tri(A, B, P, col, cen); acc.tri(Cc, D, Q, col, cen); acc.quad(B, Cc, Q, P, col, cen); acc.quad(D, A, P, Q, col, cen);
  }
}

// small wooden boat (or tour boat) built straight into an Acc. Bow points along +z rotated by yaw.
function addBoat(acc, cx, cz, L, B, yaw, hull, tour) {
  const sn = Math.sin(yaw), cs = Math.cos(yaw);
  const P = (x, y, z) => [cx + x * cs + z * sn, y, cz - x * sn + z * cs];
  const NS = 7, st = [];
  for (let i = 0; i <= NS; i++) {
    const t = i / NS, z = -L / 2 + t * L;
    const b = (B / 2) * (t < 0.6 ? 0.82 + 0.18 * t / 0.6 : Math.pow(Math.max(Math.cos((t - 0.6) / 0.4 * Math.PI / 2), 0), 0.8));
    st.push({ z, b, yt: 0.5 + 0.012 * L + 0.3 * t * t });
  }
  const anti = C('#6a3d2e'), floor = C('#b89a6a'), thw = C('#8f6f45');
  for (let i = 0; i < NS; i++) {
    const a = st[i], n = st[i + 1], cen = P(0, 0.1, (a.z + n.z) / 2);
    for (const sg of [-1, 1]) {
      acc.quad(P(0, -0.4, a.z), P(sg * a.b * 0.78, -0.12, a.z), P(sg * n.b * 0.78, -0.12, n.z), P(0, -0.4, n.z), anti, cen);
      acc.quad(P(sg * a.b * 0.78, -0.12, a.z), P(sg * a.b, a.yt, a.z), P(sg * n.b, n.yt, n.z), P(sg * n.b * 0.78, -0.12, n.z), hull, cen);
    }
    acc.quad(P(-a.b * 0.72, 0.12, a.z), P(a.b * 0.72, 0.12, a.z), P(n.b * 0.72, 0.12, n.z), P(-n.b * 0.72, 0.12, n.z), floor, P(0, -1, (a.z + n.z) / 2));
  }
  const s0 = st[0], cs0 = P(0, 0.1, s0.z + 1);
  acc.quad(P(-s0.b, s0.yt, s0.z), P(s0.b, s0.yt, s0.z), P(s0.b * 0.78, -0.12, s0.z), P(-s0.b * 0.78, -0.12, s0.z), hull, cs0);
  acc.tri(P(-s0.b * 0.78, -0.12, s0.z), P(s0.b * 0.78, -0.12, s0.z), P(0, -0.4, s0.z), anti, cs0);
  if (tour) {
    const yt = 0.7;
    acc.box(-B * 0.36, B * 0.36, yt, yt + 2.2, -L * 0.3, L * 0.22, C('#f4f2ec'), false, true, P);
    acc.box(-B * 0.365, B * 0.365, yt + 0.85, yt + 1.55, -L * 0.28, L * 0.2, C('#26343f'), true, true, P);
    acc.box(-B * 0.42, B * 0.42, yt + 2.2, yt + 2.35, -L * 0.33, L * 0.25, C('#2f5f8f'), false, true, P);
    acc.box(-B * 0.5, B * 0.5, yt, yt + 0.12, L * 0.3, L * 0.42, C('#2f5f8f'), false, true, P);
  } else {
    acc.box(-B * 0.42, B * 0.42, 0.1, 0.17, -L * 0.1, -L * 0.1 + 0.4, thw, false, true, P);
    acc.box(-B * 0.42, B * 0.42, 0.1, 0.17, L * 0.12, L * 0.12 + 0.4, thw, false, true, P);
    if (hull.getHexString() !== 'c8a070' && hull.r > 0.2 && Math.abs(cx * 7 % 3) < 1.5) {
      acc.box(-B * 0.32, B * 0.32, 0.5, 1.45, L * 0.18, L * 0.38, C('#f4f2ec'), false, true, P);
      acc.box(-B * 0.33, B * 0.33, 0.95, 1.2, L * 0.2, L * 0.36, C('#26343f'), true, true, P);
    }
  }
}

export function buildRiva(scene, ox, oz, gy) {
  const g = new THREE.Group(); g.name = 'riva'; g.position.set(ox, 0, oz); scene.add(g);
  const footprints = [], roads = [];

  // ------------------------------------------------------------ textures & materials
  const rt = rng(77);
  const pavingTex = mkTex(256, 256, (c, S) => {
    c.fillStyle = '#efe9da'; c.fillRect(0, 0, S, S);
    for (let i = 0; i < 4; i++) {
      const x = (i % 2) * S / 2, y = Math.floor(i / 2) * S / 2, v = 232 + rt() * 20;
      c.fillStyle = `rgb(${v},${v - 4},${v - 14})`; c.fillRect(x + 2, y + 2, S / 2 - 4, S / 2 - 4);
    }
    c.strokeStyle = 'rgba(120,108,88,0.38)'; c.lineWidth = 3;
    c.strokeRect(1, 1, S - 2, S - 2); c.beginPath(); c.moveTo(S / 2, 0); c.lineTo(S / 2, S); c.moveTo(0, S / 2); c.lineTo(S, S / 2); c.stroke();
    speckle(c, S, 900, rt, 0.06);
  });
  const asphaltTex = mkTex(128, 128, (c, S) => { c.fillStyle = '#e4e4e4'; c.fillRect(0, 0, S, S); speckle(c, S, 1400, rt, 0.12); });
  const stuccoTex = mkTex(128, 128, (c, S) => { c.fillStyle = '#f6f2ea'; c.fillRect(0, 0, S, S); speckle(c, S, 900, rt, 0.05); });
  const roofTex = mkTex(128, 128, (c, S) => {
    const n = 12, sw = S / n;
    for (let i = 0; i < n; i++) {
      const gr = c.createLinearGradient(i * sw, 0, (i + 1) * sw, 0);
      const a = i % 2 ? 205 : 245, b = i % 2 ? 250 : 215;
      gr.addColorStop(0, `rgb(${a},${a},${a})`); gr.addColorStop(0.5, `rgb(${b},${b},${b})`); gr.addColorStop(1, `rgb(${a},${a},${a})`);
      c.fillStyle = gr; c.fillRect(i * sw, 0, sw, S);
    }
    c.fillStyle = 'rgba(40,20,10,0.32)'; for (let y = 0; y < 4; y++) c.fillRect(0, y * S / 4 + S / 4 - 4, S, 4);
  });
  const blockTex = mkTex(256, 256, (c, S) => {
    c.fillStyle = '#d8d2c2'; c.fillRect(0, 0, S, S);
    const rows = 4, rh = S / rows, bw = S / 2;
    for (let r = 0; r < rows; r++) for (let k = -1; k < 3; k++) {
      const x = (r % 2) * bw / 2 + k * bw, v = 226 + rt() * 28;
      c.fillStyle = `rgb(${v},${v - 3},${v - 12})`; c.fillRect(x + 2, r * rh + 2, bw - 4, rh - 4);
    }
    speckle(c, S, 900, rt, 0.07);
  });
  const trunkTex = mkTex(64, 256, (c, w, h) => {
    c.fillStyle = '#a58968'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 8; i++) {
      c.fillStyle = 'rgba(60,40,25,0.55)'; c.fillRect(0, i * 32 + 24, w, 6);
      c.fillStyle = 'rgba(210,190,150,0.25)'; c.fillRect(0, i * 32 + 6, w, 8);
    }
    speckle(c, 64, 300, rt, 0.12);
  }, 2, 6);
  const awnTex = mkTex(64, 64, (c, S) => { c.fillStyle = '#fff'; c.fillRect(0, 0, S / 2, S); c.fillStyle = '#8c8c8c'; c.fillRect(S / 2, 0, S / 2, S); });

  const vc = (map, o = {}) => new THREE.MeshStandardMaterial({ vertexColors: true, map, roughness: 0.9, metalness: 0, ...o });
  const pavingMat = vc(pavingTex, { roughness: 0.42, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  const asphaltMat = vc(asphaltTex, { roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  const lineMat = vc(null, { roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  const gravelMat = vc(stuccoTex, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const stoneMat = vc(blockTex, { roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  const wallMat = vc(stuccoTex);
  const roofMat = vc(roofTex, { roughness: 0.8 });
  const detailMat = vc(null, { roughness: 0.8 });
  const boatMat = vc(null, { roughness: 0.55, side: THREE.DoubleSide });
  const woodMat = vc(null, { roughness: 0.8 });
  const awnMat = vc(awnTex, { roughness: 0.85, side: THREE.DoubleSide });
  const bronzeMat = new THREE.MeshStandardMaterial({ color: 0x4a3a26, roughness: 0.42, metalness: 0.75 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xffd24a, roughness: 0.18, metalness: 1, emissive: 0x7a5200, emissiveIntensity: 0.7 });
  const trunkMat = new THREE.MeshStandardMaterial({ map: trunkTex, roughness: 0.95 });
  const frondMat = new THREE.MeshStandardMaterial({ color: 0x4f7d3a, roughness: 0.8, side: THREE.DoubleSide });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf2f1ec, roughness: 0.6 });
  const globeMat = new THREE.MeshStandardMaterial({ color: 0xfff6dc, emissive: 0xffe9b0, emissiveIntensity: 0.7, roughness: 0.3 });
  const parasolMat = new THREE.MeshStandardMaterial({ color: 0xf6f4ee, roughness: 0.85, side: THREE.DoubleSide });
  const furnMat = new THREE.MeshStandardMaterial({ color: 0x4a3f35, roughness: 0.7 });
  const benchMat = new THREE.MeshStandardMaterial({ color: 0x7a5a3a, roughness: 0.8 });
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x2a2c30, roughness: 0.6, metalness: 0.5 });
  const islandMat = new THREE.MeshBasicMaterial({ vertexColors: true, fog: true, side: THREE.DoubleSide });

  const addMesh = (acc, mat, cast, recv) => {
    if (acc.empty) return null;
    const m = new THREE.Mesh(acc.geo(), mat); m.castShadow = cast; m.receiveShadow = recv; g.add(m); return m;
  };
  const addInst = (geo, mat, mats, cast, recv, colors) => {
    if (!mats.length) return null;
    const m = new THREE.InstancedMesh(geo, mat, mats.length);
    mats.forEach((mx, i) => m.setMatrixAt(i, mx));
    m.instanceMatrix.needsUpdate = true;
    if (colors) { colors.forEach((c, i) => m.setColorAt(i, c)); m.instanceColor.needsUpdate = true; }
    m.computeBoundingSphere();
    m.castShadow = cast; m.receiveShadow = recv; g.add(m); return m;
  };

  // ------------------------------------------------------------ 1. Riva paving
  const pav = new Acc('f', 1 / 8);
  pav.rect(-280, 270, 22, 59, gy + 0.03, C('#e6dfce'));
  addMesh(pav, pavingMat, false, true);

  // ------------------------------------------------------------ 4. roads
  const roadDefs = [
    { u0: -300, u1: 300, v0: -246, v1: -234 },
    { u0: -215, u1: -203, v0: -246, v1: 22 },
    { u0: 105, u1: 117, v0: -246, v1: 22 },
  ];
  const asph = new Acc('f', 1 / 6), lines = new Acc('f', 1);
  const asCol = C('#4a4c51'), lnCol = C('#ecebe4');
  for (const r of roadDefs) {
    asph.rect(r.u0, r.u1, r.v0, r.v1, gy + 0.03, asCol);
    roads.push({ x0: ox + r.u0, x1: ox + r.u1, z0: oz + r.v0, z1: oz + r.v1 });
  }
  for (let u = -300; u < 298; u += 6) {
    const e = u + 2.5;
    if ((e > -217 && u < -201) || (e > 103 && u < 119)) continue;
    lines.rect(u, e, -240.09, -239.91, gy + 0.05, lnCol);
  }
  for (let v = -230; v + 2.5 < 22; v += 6) {
    lines.rect(-209.09, -208.91, v, v + 2.5, gy + 0.05, lnCol);
    lines.rect(110.91, 111.09, v, v + 2.5, gy + 0.05, lnCol);
  }
  addMesh(asph, asphaltMat, false, true);
  addMesh(lines, lineMat, false, true);

  // ------------------------------------------------------------ 5. park gravel path
  const grav = new Acc('f', 0.4);
  grav.rect(-1.5, 1.5, -234, -198, gy + 0.04, C('#c9b790'));
  addMesh(grav, gravelMat, false, true);

  // ------------------------------------------------------------ 2. quay (+ statue plinth share the stone material)
  const stone = new Acc('w', 0.25, 0.25);
  const QX0 = -280, QX1 = 270, QZ0 = 59, QZ1 = 66, qTop = gy + 0.02, qCol = C('#cfc7b3');
  stone.rect(QX0, QX1, QZ0, QZ1, qTop, qCol);
  stone.quad([QX0, -3, QZ1], [QX1, -3, QZ1], [QX1, qTop, QZ1], [QX0, qTop, QZ1], qCol, [0, 0, 60]);
  stone.quad([QX0, -3, QZ0], [QX0, -3, QZ1], [QX0, qTop, QZ1], [QX0, qTop, QZ0], qCol, [0, 0, 62]);
  stone.quad([QX1, -3, QZ0], [QX1, -3, QZ1], [QX1, qTop, QZ1], [QX1, qTop, QZ0], qCol, [0, 0, 62]);
  stone.box(QX0, QX1, qTop, qTop + 0.05, 65.4, QZ1, C('#8d867a'), false, true);
  decks.push({ x0: ox + QX0, x1: ox + QX1, z0: oz + QZ0, z1: oz + QZ1, top: gy + 0.02 });
  riverRocks.push({ x0: ox + QX0, x1: ox + QX1, z0: oz + QZ0, z1: oz + QZ1 });

  const bolGeo = new THREE.CylinderGeometry(0.15, 0.2, 0.6, 8).translate(0, 0.3, 0);
  const bolM = [];
  for (let u = -270; u <= 270; u += 20) bolM.push(M(u, gy + 0.02, 64.8));
  addInst(bolGeo, ironMat, bolM, true, false);

  // ------------------------------------------------------------ palms
  const rp = rng(301);
  function frond(len, w, rise, droop, az, pitch) {
    const N = 6, pos = [], idx = [];
    for (let k = 0; k <= N; k++) {
      const t = k / N, x = len * t, y = rise * len * t - droop * len * t * t, hw = w * Math.sin(Math.PI * Math.pow(t, 0.7));
      pos.push(x, y, -hw, x, y + 0.12 * hw, 0, x, y, hw);
    }
    for (let k = 0; k < N; k++) {
      const a = k * 3, b = (k + 1) * 3;
      idx.push(a, b, a + 1, a + 1, b, b + 1, a + 1, b + 1, a + 2, a + 2, b + 1, b + 2);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    geo.rotateZ(pitch); geo.rotateY(az);
    geo.computeVertexNormals();
    return geo;
  }
  const fronds = [];
  for (let i = 0; i < 10; i++) {
    fronds.push(frond(3.4 + rp() * 1.0, 0.55 + rp() * 0.2, 0.5 + rp() * 0.15, 0.85 + rp() * 0.2, i * Math.PI * 2 / 10 + (rp() - 0.5) * 0.4, (rp() - 0.3) * 0.3));
  }
  const crownGeo = mergeGeometries(fronds);
  const trunkGeo = new THREE.CylinderGeometry(0.2, 0.34, 1, 8, 1, true).translate(0, 0.5, 0);
  const trunkM = [], crownM = [], crownC = [];
  const addPalm = (u, v) => {
    const h = 6 + rp() * 2, s = 0.9 + rp() * 0.25, ry = rp() * Math.PI * 2, cs = 0.85 + rp() * 0.35;
    trunkM.push(M(u, gy, v, ry, s, h, s));
    crownM.push(M(u, gy + h - 0.1, v, rp() * Math.PI * 2, cs));
    crownC.push(new THREE.Color().setRGB(0.85 + rp() * 0.3, 0.9 + rp() * 0.2, 0.8 + rp() * 0.2));
    colliders.push({ x: ox + u, z: oz + v, r: 0.35 });
  };
  for (let u = -273; u <= 270; u += 14) addPalm(u, 34);
  for (let u = -280; u <= 270; u += 14) addPalm(u, 48);
  addInst(trunkGeo, trunkMat, trunkM, true, false);
  addInst(crownGeo, frondMat, crownM, true, false, crownC);

  // ------------------------------------------------------------ lamps
  const lampGeo = mergeGeometries([
    new THREE.CylinderGeometry(0.22, 0.26, 0.3, 8).translate(0, 0.15, 0),
    new THREE.CylinderGeometry(0.07, 0.1, 4.2, 8).translate(0, 2.2, 0),
    new THREE.BoxGeometry(1.4, 0.07, 0.07).translate(0, 4.2, 0),
    new THREE.SphereGeometry(0.1, 6, 4).translate(0, 4.35, 0),
  ]);
  const globeGeo = mergeGeometries([
    new THREE.SphereGeometry(0.27, 10, 8).translate(-0.7, 4.5, 0),
    new THREE.SphereGeometry(0.27, 10, 8).translate(0.7, 4.5, 0),
  ]);
  const lampM = [];
  for (let u = -266; u <= 270; u += 28) {
    lampM.push(M(u, gy + 0.03, 41));
    colliders.push({ x: ox + u, z: oz + 41, r: 0.35 });
  }
  addInst(lampGeo, whiteMat, lampM, true, false);
  addInst(globeGeo, globeMat, lampM, false, false);

  // ------------------------------------------------------------ benches (face +z = south, instance rotation turns them)
  const benchGeo = mergeGeometries([
    new THREE.BoxGeometry(1.8, 0.07, 0.5).translate(0, 0.46, 0),
    new THREE.BoxGeometry(1.8, 0.4, 0.06).translate(0, 0.78, -0.26),
    new THREE.BoxGeometry(0.09, 0.46, 0.5).translate(-0.8, 0.23, 0),
    new THREE.BoxGeometry(0.09, 0.46, 0.5).translate(0.8, 0.23, 0),
  ]);
  const benchM = [];
  for (let u = -268; u <= 266; u += 10) benchM.push(M(u + (rp() - 0.5) * 1.5, gy + 0.03, 54));
  for (const [u, v, ry] of [[-4, -205, Math.PI / 2], [4, -205, -Math.PI / 2], [-4, -222, Math.PI / 2], [4, -218, -Math.PI / 2], [-22, -213, 0], [-34, -224, Math.PI / 2], [30, -205, Math.PI]])
    benchM.push(M(u, gy + 0.04, v, ry));
  addInst(benchGeo, benchMat, benchM, true, false);

  // ------------------------------------------------------------ cafe terraces
  const parasolGeo = mergeGeometries([
    new THREE.CylinderGeometry(0.04, 0.04, 2.6, 6).translate(0, 1.3, 0),
    new THREE.ConeGeometry(2.1, 0.55, 4).rotateY(Math.PI / 4).translate(0, 2.65, 0),
  ]);
  const chairParts = [
    new THREE.CylinderGeometry(0.5, 0.5, 0.04, 12).translate(0, 0.72, 0),
    new THREE.CylinderGeometry(0.04, 0.06, 0.72, 6).translate(0, 0.36, 0),
    new THREE.CylinderGeometry(0.2, 0.2, 0.03, 8).translate(0, 0.015, 0),
  ];
  for (let k = 0; k < 3; k++) {
    const a = k * Math.PI * 2 / 3 + 0.4, cx = Math.sin(a) * 0.9, cz = Math.cos(a) * 0.9;
    const seat = new THREE.BoxGeometry(0.42, 0.04, 0.42).translate(0, 0.46, 0);
    const back = new THREE.BoxGeometry(0.42, 0.42, 0.04).translate(0, 0.68, 0.2);
    const leg = new THREE.BoxGeometry(0.06, 0.45, 0.06).translate(0, 0.22, 0);
    const parts = [seat, back, leg];
    const mg = mergeGeometries(parts);
    mg.rotateY(a); mg.translate(cx, 0, cz);   // chair back toward the outside
    chairParts.push(mg);
  }
  const furnGeo = mergeGeometries(chairParts);
  const parM = [], furM = [];
  {
    let u = -276;
    while (u < 266) {
      const n = 3 + Math.floor(rp() * 3);
      for (let k = 0; k < n && u < 266; k++, u += 6.4) {
        if (Math.abs(u) < 5.2) continue;
        const x = u + (rp() - 0.5) * 0.6, z = 25.6 + rp() * 2.8, ry = rp() * Math.PI * 2;
        parM.push(M(x, gy + 0.03, z, ry)); furM.push(M(x, gy + 0.03, z, ry));
        colliders.push({ x: ox + x, z: oz + z, r: 1.6 });
      }
      u += 8 + rp() * 8;
    }
  }
  addInst(parasolGeo, parasolMat, parM, true, false);
  addInst(furnGeo, furnMat, furM, true, false);

  // ------------------------------------------------------------ 3. boats
  const boats = new Acc('w', 1);
  const hulls = ['#f2f0ea', '#2f5f8f', '#3c7d55', '#f2f0ea', '#2f5f8f', '#3c7d55', '#d9d4c4', '#2f5f8f', '#f2f0ea', '#3c7d55'].map(C);
  const boatU = [-250, -212, -170, -128, -95, -12, 28, 72, 118, 225];
  boatU.forEach((u, i) => {
    const L = 5 + rp(), v = 69.6 + rp() * 1.4, yaw = (rp() - 0.5) * 0.25;
    addBoat(boats, u, v, L, 2.0, yaw, hulls[i], false);
    riverRocks.push({ x: ox + u, z: oz + v, r: 1.9 });
  });
  addBoat(boats, 180, 71.8, 16, 4.2, Math.PI / 2, C('#f4f2ec'), true);
  for (const du of [-5.5, 0, 5.5]) riverRocks.push({ x: ox + 180 + du, z: oz + 71.8, r: 2.6 });
  addMesh(boats, boatMat, true, false);

  // ------------------------------------------------------------ houses
  const excl = [
    [-93, 93, -198, 23],                 // palace + 3 m
    [-300, 300, -248, -232],             // north road + 2 m
    [-217, -201, -248, 24],              // west road
    [103, 119, -248, 24],                // east road
    [-150, -100, -105, -70],             // Pjaca
    [-105, -90, -93, -83],               // street from west gate to Pjaca
    [120, 170, -110, -66],               // market square
    [-80, 80, -232, -198],               // park
    [-300, 300, 20, 80],                 // Riva
  ];
  const blocked = (a, b, c, d) => excl.some(e => a < e[1] && b > e[0] && c < e[3] && d > e[2]);
  const rh = rng(4242);
  const walls = new Acc('w', 0.2), roofs = new Acc('f', 0.3), dets = new Acc('w', 1);
  const WALLS = ['#d9cfb8', '#e6dcc4', '#e0cfa6', '#dcc7b0', '#d2cab8', '#e8e0cd', '#cfc2a4'].map(C);
  const ROOFS = ['#b5553a', '#bf6040', '#a94d34', '#b8603f', '#9c4a32'].map(C);
  const SHUT = ['#4f6b4a', '#6b4a32', '#3c5f7a', '#8a7a5a', '#5a6b3a', '#7a3f35'].map(C);
  const WIN = ['#2b2f36', '#35414a', '#272a30'].map(C);

  function house(x0, x1, z0, z1, H) {
    const w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    const wc = WALLS[(rh() * WALLS.length) | 0].clone().multiplyScalar(0.93 + rh() * 0.12);
    walls.box(x0, x1, 0, H, z0, z1, wc, true, true);
    walls.box(x0 - 0.05, x1 + 0.05, 0, 0.5, z0 - 0.05, z1 + 0.05, wc.clone().multiplyScalar(0.82), false, true);
    const rc = ROOFS[(rh() * ROOFS.length) | 0].clone().offsetHSL((rh() - 0.5) * 0.02, (rh() - 0.5) * 0.1, (rh() - 0.5) * 0.08);
    const ov = 0.35;
    hipRoof(roofs, x0 - ov, x1 + ov, z0 - ov, z1 + ov, H, Math.min(w, d) * 0.28 + 0.6, rc);
    const n = Math.max(2, Math.round(H / 3.2)), fh = H / n, cen = [cx, H / 2, cz];
    const sh = SHUT[(rh() * SHUT.length) | 0];
    const win = (fixed, along, y, onZ, sign) => {   // onZ: face normal along z (fixed = z)
      const sp = fixed + sign * 0.02, wp = fixed + sign * 0.04;
      const Q = (a, hw, hh, p) => onZ
        ? [[a - hw, y - hh, p], [a + hw, y - hh, p], [a + hw, y + hh, p], [a - hw, y + hh, p]]
        : [[p, y - hh, a - hw], [p, y - hh, a + hw], [p, y + hh, a + hw], [p, y + hh, a - hw]];
      const s = Q(along, 0.85, 0.8, sp), wq = Q(along, 0.45, 0.7, wp);
      dets.quad(s[0], s[1], s[2], s[3], sh, cen);
      dets.quad(wq[0], wq[1], wq[2], wq[3], WIN[(rh() * WIN.length) | 0], cen);
    };
    const cols = Math.max(1, Math.floor((w - 1.2) / 3.4));
    for (let i = 0; i < cols; i++) for (let s = 0; s < n; s++) win(z1, x0 + (i + 0.5) * w / cols, s * fh + fh * 0.5, true, 1);
    const colsD = Math.max(1, Math.floor((d - 1.2) / 3.4)), east = rh() < 0.5;
    for (let i = 0; i < colsD; i++) for (let s = 0; s < n; s++) win(east ? x1 : x0, z0 + (i + 0.5) * d / colsD, s * fh + fh * 0.5, false, east ? 1 : -1);
    colliders.push({ x0: ox + x0, x1: ox + x1, z0: oz + z0, z1: oz + z1 });
    footprints.push({ x0: ox + x0, x1: ox + x1, z0: oz + z0, z1: oz + z1 });
  }

  function blockGrid(zone, bwR, bdR, alleyR, cb) {
    for (let v = zone[2]; v < zone[3] - 10;) {
      let bd = bdR[0] + rh() * (bdR[1] - bdR[0]); if (zone[3] - (v + bd) < 12) bd = zone[3] - v;
      for (let u = zone[0]; u < zone[1] - 10;) {
        let bw = bwR[0] + rh() * (bwR[1] - bwR[0]); if (zone[1] - (u + bw) < 12) bw = zone[1] - u;
        cb(u, u + bw, v, v + bd);
        u += bw + alleyR[0] + rh() * (alleyR[1] - alleyR[0]);
      }
      v += bd + alleyR[0] + rh() * (alleyR[1] - alleyR[0]);
    }
  }
  function lotsOf(b, minW, maxW, minD, maxD) {
    const out = [];
    for (let z = b[2]; z < b[3] - 0.5;) {
      let d = minD + rh() * (maxD - minD); if (b[3] - (z + d) < minD * 0.7) d = b[3] - z;
      for (let x = b[0]; x < b[1] - 0.5;) {
        let w = minW + rh() * (maxW - minW); if (b[1] - (x + w) < minW * 0.7) w = b[1] - x;
        out.push([x, x + w, z, z + d]); x += w;
      }
      z += d;
    }
    return out;
  }
  const dense = (x0, x1, z0, z1) => {
    for (const l of lotsOf([x0, x1, z0, z1], 8, 14, 10, 15)) {
      if (l[1] - l[0] < 5 || l[3] - l[2] < 5) continue;
      if (blocked(l[0], l[1], l[2], l[3])) continue;
      house(l[0] + 0.15, l[1] - 0.15, l[2] + 0.15, l[3] - 0.15, 7 + Math.pow(rh(), 1.2) * 9);
    }
  };
  const loose = (x0, x1, z0, z1) => {
    for (const l of lotsOf([x0, x1, z0, z1], 10, 16, 11, 16)) {
      if (rh() < 0.18) continue;
      const m = 1 + rh() * 2.5, a = l[0] + m, b = l[1] - m, c = l[2] + m, d = l[3] - m;
      if (b - a < 6 || d - c < 6) continue;
      if (blocked(a, b, c, d)) continue;
      house(a, b, c, d, 7 + Math.pow(rh(), 1.3) * 8);
    }
  };
  blockGrid([-200, -96, -230, 18], [25, 30], [22, 28], [3, 3], dense);          // old town (alleys 3 m)
  blockGrid([120, 300, -230, 18], [20, 26], [20, 26], [7, 10], loose);          // east, looser
  blockGrid([-280, -218, -230, 18], [20, 26], [20, 26], [7, 10], loose);        // west strip
  for (let u = -300; u < 290;) {                                                  // north row of larger houses
    if (rh() < 0.16) { u += 8 + rh() * 8; continue; }
    const w = 16 + rh() * 12, d = 18 + rh() * 12, x1 = Math.min(u + w, 300);
    if (x1 - u > 10) house(u, x1, -250 - d, -250, 10 + rh() * 6);
    u += w + 1 + rh() * 2;
  }
  addMesh(walls, wallMat, true, true);
  addMesh(roofs, roofMat, true, true);
  addMesh(dets, detailMat, false, false);

  // ------------------------------------------------------------ market stalls
  const stW = new Acc('w', 1), stA = new Acc('f', 1);
  const AW = ['#c8382e', '#2f6fb0', '#3c9a55', '#e08a24', '#e0c030', '#8a3fa0', '#d85a8a'].map(C);
  const GOODS = ['#c0392b', '#e67e22', '#5a9a3a', '#e8c030'].map(C);
  const wood = C('#7a5a3a'), post = C('#5a4430');
  let si = 0;
  for (let row = 0; row < 2; row++) for (let i = 0; i < 7; i++, si++) {
    const cx = 126.5 + i * 6.3 + (rh() - 0.5) * 0.8, cz = (row ? -78 : -99) + (rh() - 0.5) * 1.2;
    const col = AW[si % AW.length], hw = 1.7;
    stW.box(cx - 1.5, cx + 1.5, 0, 0.9, cz + 0.1, cz + 1.1, wood, false, true);
    for (let k = 0; k < 3; k++) stW.box(cx - 1.2 + k * 0.95, cx - 0.7 + k * 0.95, 0.9, 1.15, cz + 0.25, cz + 0.85, GOODS[(si + k) % 4], false, true);
    for (const px of [-hw, hw]) {
      stW.box(cx + px - 0.04, cx + px + 0.04, 0, 2.8, cz - 1.3, cz - 1.22, post, false, true);
      stW.box(cx + px - 0.04, cx + px + 0.04, 0, 2.3, cz + 1.42, cz + 1.5, post, false, true);
    }
    const uv = [[0, 0], [3, 0], [3, 1], [0, 1]];
    stA.quad([cx - hw - 0.1, 2.8, cz - 1.35], [cx + hw + 0.1, 2.8, cz - 1.35], [cx + hw + 0.1, 2.3, cz + 1.55], [cx - hw - 0.1, 2.3, cz + 1.55], col, null, uv);
    stA.quad([cx - hw - 0.1, 2.3, cz + 1.55], [cx + hw + 0.1, 2.3, cz + 1.55], [cx + hw + 0.1, 2.0, cz + 1.55], [cx - hw - 0.1, 2.0, cz + 1.55], col, null, uv);
    colliders.push({ x: ox + cx, z: oz + cz + 0.4, r: 1.6 });
  }
  addMesh(stW, woodMat, true, true);
  addMesh(stA, awnMat, true, false);

  // ------------------------------------------------------------ 6. statue of Grgur Ninski
  const SX = 12, SZ = -222, TOP = gy + 3.0;
  const plC = C('#d8d0bd');
  stone.box(SX - 1.9, SX + 1.9, gy, gy + 0.35, SZ - 1.9, SZ + 1.9, plC, false, true);
  stone.box(SX - 1.5, SX + 1.5, gy + 0.35, TOP, SZ - 1.5, SZ + 1.5, plC, false, true);
  addMesh(stone, stoneMat, true, true);
  const parts = [];
  parts.push(new THREE.LatheGeometry([[0.001, 0.1], [1.08, 0.1], [1.05, 0.6], [0.95, 1.5], [0.8, 2.5], [0.66, 3.4], [0.62, 4.0], [0.72, 4.8], [0.82, 5.3], [0.55, 5.65], [0.22, 5.85], [0.22, 6.0], [0.001, 6.0]].map(p => new THREE.Vector2(p[0], p[1])), 18));
  parts.push(new THREE.SphereGeometry(0.43, 12, 10).translate(0, 6.3, 0.03));
  parts.push(new THREE.ConeGeometry(0.46, 1.4, 4).rotateY(Math.PI / 4).scale(1, 1, 0.5).translate(0, 7.25, 0));
  parts.push(new THREE.BoxGeometry(0.42, 0.24, 0.7).translate(-0.32, 0.12, 0.9));
  parts.push(new THREE.BoxGeometry(0.42, 0.24, 0.7).translate(0.32, 0.12, 0.9));
  // right arm (west side), raised, index finger pointing up
  parts.push(limb([-0.78, 5.1, 0.05], [-1.55, 6.2, 0.1], 0.3, 0.26));
  parts.push(limb([-1.55, 6.2, 0.1], [-1.6, 7.35, 0.2], 0.26, 0.17));
  parts.push(new THREE.SphereGeometry(0.21, 8, 6).translate(-1.6, 7.45, 0.2));
  parts.push(limb([-1.6, 7.5, 0.2], [-1.6, 8.5, 0.2], 0.075, 0.045, 6));
  // left arm (east side), holding a book
  parts.push(limb([0.8, 5.1, 0.05], [0.95, 4.0, 0.35], 0.3, 0.25));
  parts.push(limb([0.95, 4.0, 0.35], [0.55, 4.5, 1.0], 0.25, 0.17));
  parts.push(new THREE.BoxGeometry(0.85, 1.05, 0.22).rotateX(-0.3).translate(0.45, 5.0, 1.1));
  const statueGeo = mergeGeometries(parts);
  const statue = new THREE.Mesh(statueGeo, bronzeMat);
  statue.position.set(SX, TOP, SZ); statue.castShadow = true; statue.receiveShadow = true; g.add(statue);
  const toe = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 10), goldMat);
  toe.position.set(SX + 0.34, TOP + 0.22, SZ + 1.3); g.add(toe);
  colliders.push({ x: ox + SX, z: oz + SZ, r: 2.6 });
  footprints.push({ x0: ox + SX - 1.5, x1: ox + SX + 1.5, z0: oz + SZ - 1.5, z1: oz + SZ + 1.5 });

  // ------------------------------------------------------------ 8. islands on the horizon (backdrop only)
  const isl = new Acc('w', 1);
  const ri = rng(909);
  const baseC = C('#a9bbc9'), peakC = C('#7f93a8');
  const island = (cu, cv, len, H, wid) => {
    const N = 16, st = [];
    for (let i = 0; i <= N; i++) {
      const t = i / N, env = Math.pow(Math.sin(Math.PI * t), 0.7), h = H * env * (0.65 + 0.35 * ri());
      const w = wid * (0.45 + 0.55 * env) * (0.8 + 0.2 * ri()), u = cu - len / 2 + t * len, vv = cv + (ri() - 0.5) * 60;
      st.push([[u, -6, vv - w], [u, h * 0.55, vv - w * 0.5], [u, h, vv + (ri() - 0.5) * 20], [u, h * 0.5, vv + w * 0.5], [u, -6, vv + w]]);
    }
    for (let i = 0; i < N; i++) for (let j = 0; j < 4; j++) {
      const a = st[i][j], b = st[i + 1][j], c = st[i + 1][j + 1], d = st[i][j + 1];
      const k = Math.min(1, ((a[1] + b[1] + c[1] + d[1]) / 4) / H * 1.4);
      isl.quad(a, b, c, d, baseC.clone().lerp(peakC, k), null);
    }
  };
  island(-650, 2750, 2300, 180, 330);
  island(250, 3150, 1600, 120, 260);
  island(950, 3450, 2900, 250, 400);
  addMesh(isl, islandMat, false, false);

  // ------------------------------------------------------------ result
  const at = (u, v) => ({ x: ox + u, z: oz + v });
  return {
    footprints,
    points: {
      toe: at(SX + 0.34, SZ + 1.3),
      statue: at(SX, SZ),
      pjaca: at(-125, -87.5),
      market: at(145, -88),
    },
    roads,
  };
}
