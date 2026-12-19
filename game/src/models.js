// Stylised, rounded, smooth-shaded models built in code: hero, seated rider, car, motorcycle, pasara boat, canoe.
// Units metres, y up, forward = +Z, left = +X. Fresh meshes per call; materials shared at module level.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const std = (color, rough = 0.8, metal = 0, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...extra });
const DS = THREE.DoubleSide;

const M = {
  skin: std(0xe3b490, 0.7), jacket: std(0xc8402f, 0.65), pants: std(0x3a424e, 0.85), hair: std(0x241a16, 0.6, 0, { side: DS }),
  pack: std(0xd9a230, 0.8), packDark: std(0xb78624, 0.85), boot: std(0x5a3d28, 0.8), eye: std(0x15110f, 0.4), strap: std(0x1c1c1c, 0.9),
  lamp: std(0xf6eeb4, 0.4, 0, { emissive: 0xffe9a0, emissiveIntensity: 0.6 }), lampBody: std(0x2b2f33, 0.6),
  tyre: std(0x1b1b1b, 0.95), steel: std(0xb9bec4, 0.35, 0.7), dark: std(0x26282b, 0.7, 0.2), black: std(0x151515, 0.8),
  glass: std(0x23323d, 0.15, 0.3), carRed: std(0xc2362c, 0.45, 0.1), bumper: std(0x3a3b3d, 0.8),
  tail: std(0xd01818, 0.4, 0, { emissive: 0x801010, emissiveIntensity: 0.5 }), plate: std(0xe8e6dc, 0.7),
  motoGreen: std(0x23573f, 0.4, 0.1), seat: std(0x1b1b1b, 0.9), engine: std(0x8a8f95, 0.5, 0.6),
  hullWhite: std(0xf3eee2, 0.55, 0, { side: DS }), stripe: std(0x2a6aa8, 0.55, 0, { side: DS }),
  wood: std(0xa4703f, 0.8, 0, { side: DS }), woodDark: std(0x6e4624, 0.85, 0, { side: DS }), woodLight: std(0xc08a52, 0.8),
  motor: std(0xc9ccd0, 0.45, 0.3), motorDark: std(0x2d3135, 0.6, 0.2),
};

const X_AXIS = new THREE.Vector3(1, 0, 0), Y_AXIS = new THREE.Vector3(0, 1, 0);
const V = (x, y, z) => new THREE.Vector3(x, y, z);

function mesh(geo, mat, x = 0, y = 0, z = 0) {
  const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.castShadow = true; return o;
}
const RB = (w, h, d, r = 0.03, seg = 3) => new RoundedBoxGeometry(w, h, d, seg, r);
// capsule or cylinder spanning two points
function between(a, b, r, mat, tube = false) {
  const d = new THREE.Vector3().subVectors(b, a), len = d.length();
  const geo = tube ? new THREE.CylinderGeometry(r, r, len, 8) : new THREE.CapsuleGeometry(r, Math.max(0.001, len - 2 * r), 4, 8);
  const m = mesh(geo, mat);
  m.position.copy(a).addScaledVector(d, 0.5);
  m.quaternion.setFromUnitVectors(Y_AXIS, d.normalize());
  return m;
}

// ---------------------------------------------------------------- person
// Upper body, pivot at the hips (y = 0 local; the hero's hips are at y = 0.9).
function upper() {
  const u = new THREE.Group();
  u.add(
    mesh(new THREE.CapsuleGeometry(0.15, 0.28, 6, 14).scale(1.15, 1, 0.8), M.jacket, 0, 0.3, 0),
    mesh(new THREE.SphereGeometry(0.1, 14, 10).scale(1.9, 1.1, 1.35), M.pants, 0, 0.0, 0),
    mesh(new THREE.TorusGeometry(0.065, 0.026, 6, 14).rotateX(Math.PI / 2), M.jacket, 0, 0.57, 0),
    mesh(new THREE.CylinderGeometry(0.04, 0.045, 0.1, 10), M.skin, 0, 0.63, 0),
    mesh(new THREE.SphereGeometry(0.105, 20, 14).scale(0.95, 1.1, 1.0), M.skin, 0, 0.69, 0),
    mesh(new THREE.SphereGeometry(0.014, 8, 6).scale(1, 1, 0.8), M.skin, 0, 0.675, 0.104),
    mesh(new THREE.SphereGeometry(0.012, 8, 6), M.eye, 0.038, 0.7, 0.097),
    mesh(new THREE.SphereGeometry(0.012, 8, 6), M.eye, -0.038, 0.7, 0.097),
    // short dark bob: top cap + back half-shell
    mesh(new THREE.SphereGeometry(0.118, 20, 12, 0, Math.PI * 2, 0, 1.3).scale(1, 1.08, 1.04), M.hair, 0, 0.7, -0.008),
    mesh(new THREE.SphereGeometry(0.122, 18, 14, Math.PI, Math.PI, 0, 2.2).scale(1.02, 1.1, 1.0), M.hair, 0, 0.7, -0.008),
    // headlamp on a strap
    mesh(new THREE.TorusGeometry(0.12, 0.007, 6, 22).rotateX(Math.PI / 2), M.strap, 0, 0.75, -0.005),
    mesh(RB(0.06, 0.04, 0.035, 0.012, 2), M.lampBody, 0, 0.752, 0.117),
    mesh(new THREE.SphereGeometry(0.014, 8, 6), M.lamp, 0, 0.752, 0.136),
    // mustard backpack
    mesh(RB(0.34, 0.44, 0.17, 0.06), M.pack, 0, 0.33, -0.2),
    mesh(RB(0.26, 0.17, 0.08, 0.035), M.packDark, 0, 0.2, -0.3),
    mesh(new THREE.CapsuleGeometry(0.06, 0.2, 4, 8).rotateZ(Math.PI / 2), M.packDark, 0, 0.58, -0.2),
  );
  return u;
}

export function heroModel() {
  const group = new THREE.Group();
  const u = upper(); u.position.y = 0.9; group.add(u);
  const leg = sx => {
    const p = new THREE.Group(); p.position.set(sx, 0.9, 0);
    p.add(
      mesh(new THREE.CapsuleGeometry(0.08, 0.56, 4, 10), M.pants, 0, -0.37, 0),
      mesh(new THREE.CylinderGeometry(0.088, 0.092, 0.12, 10), M.boot, 0, -0.74, 0),
      mesh(RB(0.16, 0.17, 0.3, 0.06), M.boot, 0, -0.815, 0.04),
    );
    group.add(p); return p;
  };
  const arm = sx => {
    const p = new THREE.Group(); p.position.set(sx, 1.42, 0);
    p.add(
      mesh(new THREE.SphereGeometry(0.064, 10, 8), M.jacket, 0, 0, 0),
      mesh(new THREE.CapsuleGeometry(0.052, 0.34, 4, 10), M.jacket, 0, -0.25, 0),
      mesh(new THREE.SphereGeometry(0.05, 10, 8), M.skin, 0, -0.5, 0.01),
    );
    group.add(p); return p;
  };
  const legL = leg(0.11), legR = leg(-0.11), armL = arm(0.232), armR = arm(-0.232);
  return { group, legL, legR, armL, armR };
}

// Seated person, origin at the hips. opts.hand = hand target [x,y,z] (mirrored), opts.footY / footZ = foot placement.
export function riderModel(opts = {}) {
  const hand = opts.hand || [0.3, 0.28, 0.62], footY = opts.footY ?? -0.34, footZ = opts.footZ ?? 0.65, lean = 0.18;
  const g = new THREE.Group(); g.visible = false;
  const u = upper(); u.rotation.x = lean; g.add(u);
  for (const sx of [1, -1]) {
    // arms live in the leaning torso frame
    const sh = V(sx * 0.26, 0.52, 0);
    const hd = V(sx * hand[0], hand[1], hand[2]).applyAxisAngle(X_AXIS, -lean);
    const el = sh.clone().lerp(hd, 0.5).add(V(sx * 0.07, -0.08, -0.03));
    u.add(
      mesh(new THREE.SphereGeometry(0.064, 10, 8), M.jacket, sh.x, sh.y, sh.z),
      between(sh, el, 0.055, M.jacket), between(el, hd, 0.048, M.jacket),
      mesh(new THREE.SphereGeometry(0.052, 10, 8), M.skin, hd.x, hd.y, hd.z),
    );
    // legs: thigh forward, shin down to the boot
    const hip = V(sx * 0.11, 0, 0.04), knee = V(sx * 0.11, 0.06, 0.42), ank = V(sx * 0.12, footY + 0.05, footZ - 0.06);
    g.add(between(hip, knee, 0.088, M.pants), between(knee, ank, 0.074, M.pants),
      mesh(RB(0.15, 0.14, 0.28, 0.05), M.boot, sx * 0.12, footY, footZ));
  }
  return g;
}

// ---------------------------------------------------------------- car
function slab(w, A, B, off, mat) {
  const dz = B[0] - A[0], dy = B[1] - A[1], len = Math.hypot(dz, dy), a = Math.atan2(-dy, dz);
  const m = mesh(RB(w, 0.02, len, 0.008, 2), mat, 0, (A[1] + B[1]) / 2 + Math.cos(a) * off, (A[0] + B[0]) / 2 + Math.sin(a) * off);
  m.rotation.x = a; return m;
}

function carWheel() {
  const w = new THREE.Group();
  w.add(
    mesh(new THREE.CylinderGeometry(0.33, 0.33, 0.22, 22).rotateZ(Math.PI / 2), M.tyre),
    mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.235, 18).rotateZ(Math.PI / 2), M.steel),
    mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.25, 10).rotateZ(Math.PI / 2), M.dark),
    mesh(RB(0.245, 0.035, 0.3, 0.012, 2), M.dark),
    mesh(RB(0.245, 0.3, 0.035, 0.012, 2), M.dark),
  );
  return w;
}

export function carModel() {
  const group = new THREE.Group(), wheels = [];
  // side profile in (z, y); extruded across the width
  const s = new THREE.Shape();
  s.moveTo(-1.86, 0.30); s.lineTo(-1.86, 0.80); s.quadraticCurveTo(-1.86, 0.92, -1.74, 0.96);
  s.lineTo(-1.18, 1.31); s.quadraticCurveTo(-1.1, 1.36, -0.98, 1.36);
  s.lineTo(0.15, 1.36); s.quadraticCurveTo(0.3, 1.36, 0.38, 1.29);
  s.lineTo(0.84, 0.97); s.quadraticCurveTo(0.9, 0.93, 1.0, 0.92);
  s.lineTo(1.74, 0.86); s.quadraticCurveTo(1.86, 0.84, 1.86, 0.72);
  s.lineTo(1.86, 0.30); s.lineTo(-1.86, 0.30);
  const body = new THREE.ExtrudeGeometry(s, { depth: 1.54, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.06, bevelOffset: 0, bevelSegments: 3, curveSegments: 10 });
  body.translate(0, 0, -0.77); body.rotateY(-Math.PI / 2);
  group.add(mesh(body, M.carRed));
  group.add(mesh(RB(1.5, 0.14, 3.6, 0.04), M.dark, 0, 0.24, 0));

  // glass
  group.add(slab(1.4, [0.42, 1.27], [0.8, 1.0], 0.07, M.glass), slab(1.34, [-1.68, 0.997], [-1.22, 1.285], 0.07, M.glass));
  const win = pts => { const sh = new THREE.Shape(); sh.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) sh.lineTo(pts[i][0], pts[i][1]); sh.closePath(); return new THREE.ExtrudeGeometry(sh, { depth: 0.02, bevelEnabled: false }).rotateY(-Math.PI / 2); };
  const wf = win([[-0.22, 1.0], [-0.22, 1.28], [0.28, 1.28], [0.78, 1.0]]), wr = win([[-1.62, 1.0], [-1.15, 1.28], [-0.38, 1.28], [-0.38, 1.0]]);
  group.add(mesh(wf, M.glass, 0.85 + 0.02, 0, 0), mesh(wr, M.glass, 0.87, 0, 0), mesh(wf, M.glass, -0.85, 0, 0), mesh(wr, M.glass, -0.85, 0, 0));

  // bumpers, lights, details
  group.add(
    mesh(RB(1.76, 0.17, 0.13, 0.06), M.bumper, 0, 0.4, 1.9), mesh(RB(1.76, 0.17, 0.13, 0.06), M.bumper, 0, 0.4, -1.9),
    mesh(RB(0.5, 0.1, 0.04, 0.02), M.black, 0, 0.62, 1.925),
    mesh(RB(0.5, 0.12, 0.02, 0.01, 2), M.plate, 0, 0.58, -1.95),
  );
  for (const sx of [1, -1]) {
    group.add(
      mesh(RB(0.36, 0.16, 0.07, 0.04), M.lamp, sx * 0.58, 0.68, 1.9),
      mesh(RB(0.3, 0.15, 0.06, 0.03), M.tail, sx * 0.62, 0.72, -1.92),
      mesh(RB(0.1, 0.08, 0.15, 0.03), M.carRed, sx * 0.93, 1.02, 0.42),
      mesh(RB(0.012, 0.64, 0.012, 0.004, 2), M.dark, sx * 0.855, 0.65, -0.3),
      mesh(RB(0.012, 0.6, 0.012, 0.004, 2), M.dark, sx * 0.855, 0.63, 0.82),
      mesh(RB(0.02, 0.03, 0.14, 0.01, 2), M.steel, sx * 0.86, 0.9, 0.5),
    );
  }
  for (const x of [0.8, -0.8]) for (const z of [1.25, -1.25]) {
    const w = carWheel(); w.position.set(x, 0.33, z); group.add(w); wheels.push(w);
  }
  return { group, wheels };
}

// ---------------------------------------------------------------- motorcycle
function motoWheel() {
  const w = new THREE.Group();
  w.add(
    mesh(new THREE.TorusGeometry(0.28, 0.06, 8, 26).rotateY(Math.PI / 2), M.tyre),
    mesh(new THREE.TorusGeometry(0.225, 0.012, 6, 22).rotateY(Math.PI / 2), M.steel),
    mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.16, 10).rotateZ(Math.PI / 2), M.steel),
  );
  for (const a of [0, Math.PI / 4]) {
    const s1 = mesh(RB(0.016, 0.45, 0.01, 0.004, 2), M.steel), s2 = mesh(RB(0.016, 0.01, 0.45, 0.004, 2), M.steel);
    s1.rotation.x = a; s2.rotation.x = a; w.add(s1, s2);
  }
  return w;
}

export function motoModel() {
  const group = new THREE.Group(), wheels = [];
  for (const z of [0.72, -0.72]) { const w = motoWheel(); w.position.set(0, 0.34, z); group.add(w); wheels.push(w); }
  group.add(
    mesh(new THREE.SphereGeometry(1, 18, 12).scale(0.19, 0.17, 0.34), M.motoGreen, 0, 0.95, 0.08),
    mesh(RB(0.3, 0.08, 0.62, 0.035), M.seat, 0, 0.86, -0.42),
    mesh(RB(0.22, 0.1, 0.36, 0.04), M.motoGreen, 0, 0.87, -0.88).rotateX(0.2),
    mesh(RB(0.16, 0.03, 0.6, 0.012, 2), M.motoGreen, 0, 0.77, -0.82).rotateX(0.15),
    mesh(RB(0.13, 0.03, 0.5, 0.012, 2), M.motoGreen, 0, 0.76, 0.8).rotateX(-0.15),
    mesh(RB(0.24, 0.3, 0.42, 0.06), M.engine, 0, 0.52, 0.02),
    mesh(new THREE.CylinderGeometry(0.09, 0.1, 0.22, 12), M.motorDark, 0, 0.72, 0.12).rotateX(-0.3),
    mesh(RB(0.3, 0.05, 0.08, 0.02, 2), M.dark, 0, 1.07, 0.37),
    mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.64, 8).rotateZ(Math.PI / 2), M.dark, 0, 1.16, 0.32),
    between(V(0, 1.07, 0.36), V(0, 1.16, 0.32), 0.014, M.dark, true),
    mesh(new THREE.SphereGeometry(1, 14, 10).scale(0.11, 0.11, 0.07), M.lamp, 0, 1.0, 0.5),
    mesh(RB(0.2, 0.2, 0.05, 0.05), M.motoGreen, 0, 1.0, 0.46),
    between(V(0, 1.0, 0.34), V(0, 0.55, -0.2), 0.022, M.dark, true),
    between(V(0, 0.48, 0.3), V(0, 0.5, -0.2), 0.022, M.dark, true),
    // exhaust
    between(V(0.16, 0.45, 0.25), V(0.18, 0.66, -0.35), 0.028, M.steel, true),
    mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.4, 12).rotateX(Math.PI / 2), M.steel, 0.18, 0.72, -0.62),
    mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.03, 10).rotateX(Math.PI / 2), M.dark, 0.18, 0.72, -0.83),
  );
  for (const sx of [1, -1]) {
    group.add(
      between(V(sx * 0.1, 1.06, 0.36), V(sx * 0.09, 0.34, 0.72), 0.03, M.steel, true),
      between(V(sx * 0.1, 0.45, -0.2), V(sx * 0.1, 0.34, -0.72), 0.03, M.dark, true),
      mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.1, 8).rotateZ(Math.PI / 2), M.black, sx * 0.3, 1.16, 0.32),
      mesh(RB(0.14, 0.03, 0.08, 0.012, 2), M.dark, sx * 0.19, 0.44, 0.34),
    );
  }
  const rider = riderModel({ hand: [0.3, 0.28, 0.62] }); rider.position.set(0, 0.88, -0.3); group.add(rider);
  return { group, wheels, rider };
}

// ---------------------------------------------------------------- hull lofting (boat + canoe)
// station = { z, w (half beam), yk (keel y), yg (gunwale y) }
function resample(st, n) {
  const cr = (p0, p1, p2, p3, f) => 0.5 * (2 * p1 + (-p0 + p2) * f + (2 * p0 - 5 * p1 + 4 * p2 - p3) * f * f + (-p0 + 3 * p1 - 3 * p2 + p3) * f * f * f);
  const out = [];
  for (let k = 0; k < n; k++) {
    const u = k / (n - 1) * (st.length - 1), i = Math.min(Math.floor(u), st.length - 2), f = u - i;
    const p0 = st[Math.max(i - 1, 0)], p1 = st[i], p2 = st[i + 1], p3 = st[Math.min(i + 2, st.length - 1)];
    out.push({ z: cr(p0.z, p1.z, p2.z, p3.z, f), w: Math.max(0.004, cr(p0.w, p1.w, p2.w, p3.w, f)), yk: cr(p0.yk, p1.yk, p2.yk, p3.yk, f), yg: cr(p0.yg, p1.yg, p2.yg, p3.yg, f) });
  }
  return out;
}
// point on a cross-section; s in [-1,1] runs from the -X gunwale, under the keel, to the +X gunwale
function ringPt(p, s, inset, out) {
  const a = Math.abs(s) * Math.PI / 2, h = 1 - Math.cos(a), w = Math.max(0.004, p.w - inset), yk = p.yk + inset;
  out.push(Math.sign(s) * w * Math.sin(a), yk + (p.yg - yk) * h, p.z);
}
const sAt = h => 2 * Math.acos(1 - h) / Math.PI;
function loft(st, ranges, inset, seg) {
  const pos = [], idx = [], n = seg + 1; let base = 0;
  for (const [sa, sb] of ranges) {
    for (const p of st) for (let j = 0; j <= seg; j++) ringPt(p, sa + (sb - sa) * j / seg, inset, pos);
    for (let i = 0; i < st.length - 1; i++) for (let j = 0; j < seg; j++) { const a = base + i * n + j; idx.push(a, a + 1, a + n, a + 1, a + n + 1, a + n); }
    base += st.length * n;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
function rimGeo(st, width) {
  const pos = [], idx = [];
  for (const side of [1, -1]) {
    const base = pos.length / 3;
    for (const p of st) pos.push(side * p.w, p.yg + 0.004, p.z, side * Math.max(0.003, p.w - width), p.yg + 0.004, p.z);
    for (let i = 0; i < st.length - 1; i++) { const a = base + i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
function transomMesh(p, inset, z, mat) {
  const t = [], sh = new THREE.Shape();
  for (let j = 0; j <= 16; j++) ringPt(p, -1 + 2 * j / 16, inset, t);
  sh.moveTo(t[0], t[1]); for (let j = 1; j <= 16; j++) sh.lineTo(t[j * 3], t[j * 3 + 1]); sh.closePath();
  return mesh(new THREE.ShapeGeometry(sh), mat, 0, 0, z);
}

// ---------------------------------------------------------------- pasara boat
export function boatModel() {
  const group = new THREE.Group();
  const st = resample([
    { z: -2.4, w: 0.80, yk: -0.20, yg: 0.50 }, { z: -1.8, w: 0.90, yk: -0.25, yg: 0.48 }, { z: -0.6, w: 0.95, yk: -0.25, yg: 0.46 },
    { z: 0.8, w: 0.90, yk: -0.25, yg: 0.48 }, { z: 1.8, w: 0.68, yk: -0.20, yg: 0.56 }, { z: 2.5, w: 0.38, yk: -0.05, yg: 0.72 },
    { z: 3.0, w: 0.15, yk: 0.20, yg: 0.88 }, { z: 3.4, w: 0.01, yk: 0.50, yg: 1.0 },
  ], 28);
  const a = sAt(0.68), b = sAt(0.84);
  group.add(
    mesh(loft(st, [[-a, a]], 0, 16), M.hullWhite),
    mesh(loft(st, [[a, b], [-b, -a]], 0, 3), M.stripe),
    mesh(loft(st, [[b, 1], [-1, -b]], 0, 2), M.hullWhite),
    mesh(loft(st, [[-1, 1]], 0.05, 16), M.wood),
    mesh(rimGeo(st, 0.08), M.woodDark),
    transomMesh(st[0], 0, st[0].z, M.hullWhite), transomMesh(st[0], 0.05, st[0].z + 0.05, M.wood),
    mesh(RB(1.2, 0.04, 3.5, 0.015, 2), M.woodLight, 0, 0.04, -0.55),
    mesh(RB(1.66, 0.05, 0.28, 0.02, 2), M.woodLight, 0, 0.345, -1.4),
    mesh(RB(1.6, 0.05, 0.28, 0.02, 2), M.woodLight, 0, 0.345, 0.6),
    mesh(RB(0.24, 0.12, 0.1, 0.03), M.motorDark, 0, 0.42, -2.47),
    mesh(RB(0.28, 0.34, 0.4, 0.09), M.motor, 0, 0.62, -2.66),
    mesh(RB(0.3, 0.1, 0.3, 0.04), M.motorDark, 0, 0.42, -2.66),
    mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.75, 10), M.motor, 0, 0.05, -2.66),
    mesh(new THREE.CapsuleGeometry(0.065, 0.16, 4, 10).rotateX(Math.PI / 2), M.motor, 0, -0.32, -2.62),
    mesh(RB(0.34, 0.03, 0.06, 0.012, 2), M.motorDark, 0, -0.32, -2.8),
    between(V(0, 0.62, -2.5), V(0, 0.55, -1.95), 0.016, M.motorDark, true),
  );
  const rider = riderModel(); rider.position.set(0, 0.45, -1.4); group.add(rider);
  return { group, rider };
}

// ---------------------------------------------------------------- canoe
export function canoeModel(color = 0xc46a2b) {
  const group = new THREE.Group();
  const outer = std(color, 0.55, 0, { side: DS }), inner = std(new THREE.Color(color).multiplyScalar(0.5), 0.7, 0, { side: DS });
  const st = resample([
    { z: -2.5, w: 0.01, yk: 0.20, yg: 0.48 }, { z: -2.0, w: 0.26, yk: -0.04, yg: 0.36 }, { z: -1.0, w: 0.42, yk: -0.12, yg: 0.30 },
    { z: 0.0, w: 0.45, yk: -0.13, yg: 0.29 }, { z: 1.0, w: 0.42, yk: -0.12, yg: 0.30 }, { z: 2.0, w: 0.26, yk: -0.04, yg: 0.36 },
    { z: 2.5, w: 0.01, yk: 0.20, yg: 0.48 },
  ], 26);
  group.add(
    mesh(loft(st, [[-1, 1]], 0, 16), outer),
    mesh(loft(st, [[-1, 1]], 0.03, 16), inner),
    mesh(rimGeo(st, 0.06), M.wood),
    mesh(RB(0.74, 0.05, 0.3, 0.02, 2), M.wood, 0, 0.075, -0.25),
    mesh(RB(0.86, 0.04, 0.08, 0.015, 2), M.wood, 0, 0.27, 0.95),
    mesh(RB(0.86, 0.04, 0.08, 0.015, 2), M.wood, 0, 0.27, -1.2),
  );
  const rider = riderModel({ hand: [0.3, 0.65, 0.45], footY: -0.16, footZ: 0.62 }); rider.position.set(0, 0.18, -0.25); group.add(rider);
  const paddle = new THREE.Group(); paddle.position.set(0, 0.85, 0.2); paddle.visible = false;
  paddle.add(
    mesh(new THREE.CylinderGeometry(0.025, 0.025, 2.0, 8).rotateZ(Math.PI / 2), M.woodDark),
    mesh(new THREE.SphereGeometry(1, 12, 8).scale(0.2, 0.1, 0.014), M.wood, 0.95, 0, 0),
    mesh(new THREE.SphereGeometry(1, 12, 8).scale(0.2, 0.1, 0.014), M.wood, -0.95, 0, 0),
  );
  group.add(paddle);
  return { group, rider, paddle };
}

// ---------------------------------------------------------------- rival diver (Porphyry Circle field agent)
const RV = {
  jacket: std(0x5b1a2e, 0.65), pants: std(0x17181b, 0.85), boot: std(0x0c0c0d, 0.7), cap: std(0x14161a, 0.95),
  beard: std(0x8d8d8a, 0.9), skin: std(0xc99a78, 0.7), shades: std(0x0a0a0c, 0.25, 0.3), belt: std(0x0f0f10, 0.6),
};

export function rivalModel() {
  const group = new THREE.Group();
  const t = new THREE.Group(); t.position.y = 1.0; group.add(t);   // torso pivot at the hips
  t.add(
    mesh(new THREE.CapsuleGeometry(0.2, 0.32, 6, 14).scale(1.4, 1, 0.82), RV.jacket, 0, 0.3, 0),               // wide chest, y 0.95..1.65
    mesh(new THREE.SphereGeometry(0.12, 14, 10).scale(1.9, 0.9, 1.3), RV.pants, 0, 0.0, 0),
    mesh(new THREE.CylinderGeometry(0.255, 0.25, 0.07, 14).scale(1, 1, 0.68), RV.belt, 0, 0.1, 0),
    mesh(new THREE.TorusGeometry(0.11, 0.045, 8, 16).rotateX(Math.PI / 2), RV.jacket, 0, 0.6, -0.01),          // raised collar
    mesh(new THREE.CylinderGeometry(0.058, 0.065, 0.1, 10), RV.skin, 0, 0.64, 0),
    mesh(new THREE.SphereGeometry(0.112, 20, 14).scale(0.95, 1.12, 1.02), RV.skin, 0, 0.74, 0),                // head, y ~1.74
    mesh(new THREE.SphereGeometry(0.118, 16, 10, 0, Math.PI * 2, 0.9, 1.0).scale(0.97, 0.8, 1.04), RV.beard, 0, 0.7, 0.012),
    mesh(new THREE.SphereGeometry(0.016, 8, 6).scale(1, 1, 0.8), RV.skin, 0, 0.725, 0.113),
    mesh(RB(0.205, 0.026, 0.03, 0.01, 2), RV.shades, 0, 0.752, 0.1),                                          // sunglasses bar
    mesh(new THREE.SphereGeometry(0.124, 20, 12, 0, Math.PI * 2, 0, 1.75).scale(1, 1.1, 1.06), RV.cap, 0, 0.775, -0.005), // low watch cap
    mesh(new THREE.TorusGeometry(0.122, 0.018, 6, 22).rotateX(Math.PI / 2), RV.cap, 0, 0.8, -0.003),
  );
  const leg = sx => {
    const p = new THREE.Group(); p.position.set(sx, 1.0, 0);
    p.add(
      mesh(new THREE.CapsuleGeometry(0.093, 0.62, 4, 10), RV.pants, 0, -0.42, 0),
      mesh(new THREE.CylinderGeometry(0.1, 0.105, 0.2, 10), RV.boot, 0, -0.84, 0),
      mesh(RB(0.17, 0.12, 0.34, 0.05), RV.boot, 0, -0.94, 0.05),
    );
    group.add(p); return p;
  };
  const arm = sx => {
    const p = new THREE.Group(); p.position.set(sx, 1.55, 0);
    p.add(
      mesh(new THREE.SphereGeometry(0.095, 10, 8), RV.jacket, 0, 0, 0),
      mesh(new THREE.CapsuleGeometry(0.07, 0.4, 4, 10), RV.jacket, 0, -0.3, 0),
      mesh(new THREE.SphereGeometry(0.06, 10, 8), RV.skin, 0, -0.62, 0.01),
    );
    group.add(p); return p;
  };
  const legL = leg(0.14), legR = leg(-0.14), armL = arm(0.34), armR = arm(-0.34);
  return { group, legL, legR, armL, armR };
}

// ---------------------------------------------------------------- speedboat (dark, sharp, ~8 m)
const SB = {
  hull: std(0x1c1f24, 0.35, 0.1, { side: DS }), stripe: std(0x5b1a2e, 0.45, 0, { side: DS }), deck: std(0x3a3d42, 0.8, 0, { side: DS }),
  inner: std(0x2a2d32, 0.7, 0, { side: DS }), glass: std(0x10181f, 0.1, 0.4, { transparent: true, opacity: 0.78 }), eng: std(0x0e0f11, 0.5, 0.2),
};

export function speedboatModel() {
  const group = new THREE.Group();
  const st = resample([
    { z: -3.4, w: 1.10, yk: -0.30, yg: 0.62 }, { z: -2.2, w: 1.15, yk: -0.42, yg: 0.64 }, { z: -0.5, w: 1.12, yk: -0.50, yg: 0.66 },
    { z: 1.2, w: 0.95, yk: -0.42, yg: 0.72 }, { z: 2.8, w: 0.60, yk: -0.20, yg: 0.80 }, { z: 3.9, w: 0.22, yk: 0.10, yg: 0.88 },
    { z: 4.6, w: 0.01, yk: 0.45, yg: 0.94 },
  ], 30);
  const a = sAt(0.7), b = sAt(0.84), DECK = 0.3;
  // flat deck outline follows the hull width at deck height
  const sh = new THREE.Shape(), half = st.map(p => { const h = Math.min(1, Math.max(0, (DECK - p.yk) / (p.yg - p.yk))); return Math.max(0.01, p.w * Math.sin(Math.acos(1 - h)) - 0.03); });
  sh.moveTo(-half[0], -st[0].z); for (let i = 1; i < st.length; i++) sh.lineTo(-half[i], -st[i].z);
  for (let i = st.length - 1; i >= 0; i--) sh.lineTo(half[i], -st[i].z); sh.closePath();
  const deck = mesh(new THREE.ShapeGeometry(sh).rotateX(-Math.PI / 2), SB.deck, 0, DECK, 0);
  const wheel = mesh(new THREE.TorusGeometry(0.14, 0.018, 8, 18).rotateX(0.5), RV.boot, 0, 1.0, 0.0);
  group.add(
    mesh(loft(st, [[-a, a]], 0, 16), SB.hull),
    mesh(loft(st, [[a, b], [-b, -a]], 0, 3), SB.stripe),
    mesh(loft(st, [[b, 1], [-1, -b]], 0, 2), SB.hull),
    mesh(loft(st, [[-1, 1]], 0.04, 16), SB.inner),
    mesh(rimGeo(st, 0.07), SB.hull),
    transomMesh(st[0], 0, st[0].z, SB.hull), transomMesh(st[0], 0.04, st[0].z + 0.04, SB.inner),
    deck,
    mesh(RB(0.8, 0.7, 0.9, 0.12), SB.hull, 0, DECK + 0.35, 0.5),                       // centre console
    mesh(RB(0.74, 0.46, 0.03, 0.012, 2), SB.glass, 0, DECK + 0.95, 0.9).rotateX(-0.5), // raked windscreen
    wheel,
    mesh(RB(1.5, 0.3, 0.4, 0.08), SB.inner, 0, DECK + 0.15, -2.55),                    // rear bench
  );
  for (const sx of [0.4, -0.4]) group.add(
    mesh(RB(0.34, 0.6, 0.45, 0.1), SB.eng, sx, 0.9, -3.72),
    mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.95, 10), SB.eng, sx, 0.2, -3.7),
    mesh(new THREE.CapsuleGeometry(0.075, 0.25, 4, 10).rotateX(Math.PI / 2), SB.eng, sx, -0.32, -3.65),
  );
  return { group, helm: V(0, DECK, -0.5) };
}
