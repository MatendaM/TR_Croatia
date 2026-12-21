// The cellars of Diocletian's Palace: ground-level vaulted halls west of the passage behind the Bronze Gate.
// An entry hall, a long hall with two arcades, four side chambers with a brazier each, and a niche behind a sliding slab.
// Static stone goes into the palace buckets (no extra draw calls); flames, slab, seal and four point lights are separate.
// LOCAL coordinates like palace.js: u = east, v = south, y = up from the city ground.
import * as THREE from 'three';
import { colliders, smooth, lerp } from './world.js';

export const CELLAR = { u0: -56, u1: -4, v0: -27, v1: 14.8, door: -6 };      // outer block; door = v of the doorway and of the hall axis
// one chamber per gate: s = -1 north of the long hall, +1 south of it
const GATES = [
  { id: 'iron', name: 'Iron', u: -40.8, s: -1, col: 0x4b5057 }, { id: 'golden', name: 'Golden', u: -27.2, s: -1, col: 0xd8a838 },
  { id: 'silver', name: 'Silver', u: -40.8, s: 1, col: 0xe4ebf2 }, { id: 'bronze', name: 'Bronze', u: -27.2, s: 1, col: 0x9c5f2a },
];
const NIGHT = new THREE.Color(0x140c06);

function dot() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.4, 'rgba(255,255,255,0.35)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
// The face of the slab: a carved sun and the line the puzzle hangs on.
function sunTexture() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 640; const g = c.getContext('2d');
  g.fillStyle = '#cbbfa4'; g.fillRect(0, 0, 512, 640);
  for (let i = 0; i < 2600; i++) { g.fillStyle = i % 2 ? 'rgba(90,75,50,0.10)' : 'rgba(255,250,235,0.12)'; g.fillRect((i * 193) % 512, (i * 331) % 640, 2, 2); }
  g.strokeStyle = '#6a5c44'; g.lineWidth = 8; g.strokeRect(14, 14, 484, 612);
  const cut = (draw, w) => { for (const [dx, col] of [[2, 'rgba(255,248,225,0.7)'], [0, '#5d4f39']]) { g.save(); g.translate(dx, dx); g.strokeStyle = g.fillStyle = col; g.lineWidth = w; draw(); g.restore(); } };
  cut(() => { g.beginPath(); g.arc(256, 230, 74, 0, Math.PI * 2); g.stroke(); g.beginPath(); g.arc(256, 230, 52, 0, Math.PI * 2); g.stroke(); }, 7);
  cut(() => { for (let k = 0; k < 16; k++) { const a = k * Math.PI / 8, r1 = k % 2 ? 150 : 178; g.beginPath(); g.moveTo(256 + Math.cos(a) * 92, 230 + Math.sin(a) * 92); g.lineTo(256 + Math.cos(a) * r1, 230 + Math.sin(a) * r1); g.stroke(); } }, 7);
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '600 31px Georgia, "Times New Roman", serif';
  cut(() => { ['FOLLOW THE EMPEROR\u2019S SUN', 'IT RISES \u00b7 IT STANDS', 'IT SETS \u00b7 IT SLEEPS'].forEach((s, i) => g.fillText(s, 256, 462 + i * 48)); }, 1);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

export function buildCellars(K) {
  const { grp, ox, oz, gy, stone, pave, plain, boxW, circW } = K, { u0: U0, u1: U1, v0: V0, v1: V1, door: DV } = CELLAR;
  const col = h => new THREE.Color(h), WHITE = col(0xffffff), TRIM = col('#f3ecd9'), LIGHT = col('#ebe3cf'), DARK = col('#232b31'), VAULT = col('#d8c9ad'), BRZ = col('#8a5a2a'), COAL = col('#1c1613'), BLIND = col('#a39a84');
  const H = 6.6, SPR = 4.4;                                   // wall height (underside of the terrace) and the springing of every vault
  const HN = -14, HS = 2, HW = -51, HE = -17;                 // the long hall: v HN..HS, u HW..HE

  // a wall along u (f = v range) or along v (f = u range), with arched openings; the openings stay free of colliders
  const wall = (alongU, f0, f1, a0, a1, gates = [], solid = true) => {
    if (gates.length) stone.addGeo(K.placeWall(K.extrude(K.wallShape(a0, a1, H, gates), f1 - f0), alongU, f0, f1), WHITE, 0.5, 0.5);
    else if (alongU) stone.box(a0, a1, 0, H, f0, f1, WHITE); else stone.box(f0, f1, 0, H, a0, a1, WHITE);
    if (solid) for (const [s, e] of K.segments(a0, a1, gates, 0)) { if (alongU) boxW(s, e, f0, f1); else boxW(f0, f1, s, e); }
  };
  // a segmental barrel vault, smooth shaded and facing down: axis along u (a = u, c = v) or along v
  const vault = (alongU, a0, a1, c0, c1, rise, seg = 12) => {
    const span = c1 - c0, R = (span * span / 4 + rise * rise) / (2 * rise), A = Math.asin(span / (2 * R)), cy = SPR + rise - R, cc = (c0 + c1) / 2, pos = [], nor = [], uv = [];
    const pt = (a, t) => { const s = Math.sin(t), c = Math.cos(t); return alongU ? { p: [a, cy + R * c, cc + R * s], n: [0, -c, -s], w: [a / 2, R * t / 2] } : { p: [cc + R * s, cy + R * c, a], n: [-s, -c, 0], w: [a / 2, R * t / 2] }; };
    for (let i = 0; i < seg; i++) {
      const t0 = -A + 2 * A * i / seg, t1 = -A + 2 * A * (i + 1) / seg, q = [pt(a0, t0), pt(a1, t0), pt(a1, t1), pt(a0, t1)];
      const e1 = q[1].p.map((x, k) => x - q[0].p[k]), e2 = q[2].p.map((x, k) => x - q[0].p[k]), n = q[0].n;
      const front = (e1[1] * e2[2] - e1[2] * e2[1]) * n[0] + (e1[2] * e2[0] - e1[0] * e2[2]) * n[1] + (e1[0] * e2[1] - e1[1] * e2[0]) * n[2] > 0;
      for (const k of front ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) { pos.push(...q[k].p); nor.push(...q[k].n); uv.push(...q[k].w); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    stone.addGeo(g, VAULT);
  };

  // ------------------------------------------------------------ outer block
  wall(false, U0, U0 + 2, V0, V1);
  wall(true, V0, V0 + 2, U0 + 2, U1 - 1);
  wall(true, V1 - 1.8, V1, U0 + 2, U1 - 1);
  wall(false, U1 - 1, U1, V0, V1, [{ c: DV, w: 3, h: 3.9 }]);                 // behind the passage wall: the same doorway
  K.foot(U0, U1, V0, V1);

  // ------------------------------------------------------------ the long hall
  const doors = [-40.8, -27.2].map(c => ({ c, w: 3, h: 3.9 }));
  wall(false, U0 + 2, HW, V0 + 2, V1 - 1.8, [{ c: DV, w: 2.2, h: 3 }]);       // 3 m of wall at the west end; the opening in it is the niche
  wall(true, HN - 1, HN, HW, HE, doors);
  wall(true, HS, HS + 1, HW, HE, doors);
  wall(false, HE, HE + 1, HN - 1, HS + 1, [{ c: DV, w: 4.4, h: 4.3 }]);
  const bays = [0, 1, 2, 3, 4].map(k => ({ c: HW + 3.4 + 6.8 * k, w: 5.4, h: 4.2 }));
  for (const v of [DV - 4, DV + 4]) {                                         // two arcades: piers 1.4 x 1.2 m
    wall(true, v - 0.6, v + 0.6, HW, HE, bays, false);
    for (let k = 1; k < 5; k++) circW(HW + 6.8 * k, v, 0.85);
    boxW(HW, HW + 0.7, v - 0.6, v + 0.6); boxW(HE - 0.7, HE, v - 0.6, v + 0.6);
  }
  vault(true, HW, HE, DV - 3.4, DV + 3.4, 1.8);
  vault(true, HW, HE, HN, DV - 4.6, 1.0);
  vault(true, HW, HE, DV + 4.6, HS, 1.0);

  // ------------------------------------------------------------ entry hall
  wall(true, DV - 5.5, DV - 4.5, HE + 1, U1 - 1);
  wall(true, DV + 4.5, DV + 5.5, HE + 1, U1 - 1);
  vault(true, HE + 1, U1 - 1, DV - 4.5, DV + 4.5, 1.8);

  // ------------------------------------------------------------ four side chambers, each with an emblem and a brazier
  const braziers = [];
  for (const g of GATES) {
    const a = g.s < 0 ? V0 + 2 : HS + 1, b = g.s < 0 ? HN - 1 : V1 - 1.8, fv = g.s < 0 ? a : b, n = -g.s, bv = fv + n * 3;
    wall(false, g.u - 5.5, g.u - 4.5, a, b); wall(false, g.u + 4.5, g.u + 5.5, a, b);
    vault(false, a, b, g.u - 4.5, g.u + 4.5, 1.8);
    plain.addGeo(K.placeFlat(K.archGeo(2.4, 3.0, 10), 0, n, g.u, 1.5, fv, 0.02), LIGHT);          // carved frame
    plain.addGeo(K.placeFlat(new THREE.CircleGeometry(0.8, 28), 0, n, g.u, 3.1, fv, 0.04), col(g.col));   // a disc in the gate's metal
    plain.addGeo(K.placeFlat(K.archGeo(0.56, 0.9, 6), 0, n, g.u, 2.65, fv, 0.06), DARK);          // and the gate in it
    K.cyl(plain, g.u, 0, 0.1, bv, 0.5, 0.42, 14, BRZ); K.cyl(plain, g.u, 0.1, 0.85, bv, 0.11, 0.08, 10, BRZ);
    K.cyl(plain, g.u, 0.85, 1.2, bv, 0.28, 0.62, 16, BRZ); K.cyl(plain, g.u, 1.2, 1.23, bv, 0.55, 0.55, 16, COAL);
    circW(g.u, bv, 0.65);
    braziers.push({ id: g.id, name: g.name, u: g.u, v: bv, x: ox + g.u, z: oz + bv, lit: false, fire: 0, flick: 1, d: 0 });
  }

  // ------------------------------------------------------------ floor, terrace, outside
  pave.box(U0 + 2, -3, 0, 0.03, V0 + 2, V1 - 1.8, WHITE, false);
  pave.box(U0, U1, H, H + 0.4, V0, V1, WHITE);
  const T = H + 0.4;
  for (const [a, b, c, d] of [[U0 - 0.15, U1, V0 - 0.15, V0 + 0.1], [U0 - 0.15, U1, V1 - 0.1, V1 + 0.15], [U0 - 0.15, U0 + 0.1, V0, V1]]) stone.box(a, b, 6.15, T + 0.05, c, d, TRIM);
  for (const [a, b, c, d] of [[U0, U1, V0, V0 + 0.4], [U0, U1, V1 - 0.4, V1], [U0, U0 + 0.4, V0, V1], [U1 - 0.4, U1, V0, V1]]) stone.box(a, b, T, T + 0.85, c, d, LIGHT);
  // stumps of the walls that once stood on the vaults: the vanished rooms had the same plan as the halls
  for (const [a, b, c, d, h] of [[-51, -30, -15, -14.3, 1.3], [-40, -17, 2, 2.7, 0.9], [-17, -16.3, -12, 0, 1.6], [-36.3, -35.6, -24, -17, 0.8], [-46, -45.3, 4, 11, 1.1]]) stone.box(a, b, T, T + h, c, d, LIGHT);
  const blind = (nx, nz, pu, pv) => {
    plain.addGeo(K.placeFlat(K.archGeo(2.2, 3.8, 8), nx, nz, pu, 0.5, pv, 0.02), LIGHT);
    plain.addGeo(K.placeFlat(K.archGeo(1.7, 3.4, 8), nx, nz, pu, 0.6, pv, 0.04), BLIND);
  };
  for (let u = U0 + 4.4; u < U1 - 2; u += 6.4) { blind(0, -1, u, V0); blind(0, 1, u, V1); }
  for (let v = V0 + 4.3; v < V1 - 2; v += 6.6) blind(-1, 0, U0, v);

  // ------------------------------------------------------------ things that move or glow
  const dyn = new THREE.Group(); dyn.name = 'cellars'; grp.add(dyn);
  const glowTex = dot(), prof = [];
  for (let i = 0; i <= 8; i++) { const t = i / 8; prof.push(new THREE.Vector2(0.34 * Math.sin(Math.PI * t) * (1 - 0.55 * t) + 0.01, t * 1.1)); }
  const flameGeo = new THREE.LatheGeometry(prof, 10);
  {
    const P = flameGeo.attributes.position, c = [];
    for (let i = 0; i < P.count; i++) { const t = P.getY(i) / 1.1; c.push(1, 0.62 - 0.42 * t, 0.16 - 0.14 * t); }
    flameGeo.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  }
  const flameMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  const glowMat = new THREE.SpriteMaterial({ map: glowTex, color: 0xffa040, transparent: true, opacity: 0.7, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
  for (const b of braziers) {
    b.flame = new THREE.Group(); b.flame.position.set(b.u, 1.22, b.v); b.flame.visible = false;
    b.mesh = new THREE.Mesh(flameGeo, flameMat); const glow = new THREE.Sprite(glowMat); glow.position.y = 0.5; glow.scale.setScalar(2.6);
    b.flame.add(b.mesh, glow); dyn.add(b.flame);
  }
  // the slab over the niche, and the seal behind it
  const slab = new THREE.Group(); slab.position.set(HW + 0.15, 0, DV);
  const slabBody = new THREE.Mesh(new THREE.BoxGeometry(0.3, 3.3, 2.8), new THREE.MeshStandardMaterial({ map: K.tex.stone, color: 0xd9cfb8, roughness: 0.92 })); slabBody.position.y = 1.65; slabBody.castShadow = slabBody.receiveShadow = true;
  const face = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 3.0), new THREE.MeshStandardMaterial({ map: sunTexture(), roughness: 0.9 })); face.rotation.y = Math.PI / 2; face.position.set(0.16, 1.6, 0);
  slab.add(slabBody, face); dyn.add(slab);
  const slabBox = { x0: ox + HW, x1: ox + HW + 0.45, z0: oz + DV - 1.4, z1: oz + DV + 1.4 }; colliders.push(slabBox);
  const NU = U0 + 2.85;                                                        // the pedestal stands at the back of the niche
  stone.box(NU - 0.35, NU + 0.35, 0, 1.0, DV - 0.35, DV + 0.35, TRIM); circW(NU, DV, 0.55);
  const seal = new THREE.Group(); seal.position.set(NU, 1.3, DV);
  const bronze = new THREE.MeshStandardMaterial({ color: 0xc9a14a, metalness: 0.7, roughness: 0.35, emissive: 0x8a5a10, emissiveIntensity: 0.9 });
  const sealGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffd27a, transparent: true, opacity: 0.55, depthWrite: false })); sealGlow.scale.setScalar(1.5);
  seal.add(new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.045, 24).rotateX(Math.PI / 2), bronze), new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.022, 8, 24), bronze), sealGlow); dyn.add(seal);
  // four point lights in all: the hero's lantern, and three that sit on the lit braziers nearest to her
  const lantern = new THREE.PointLight(0xffc98a, 0, 24, 1.3), fires = [0, 1, 2].map(() => new THREE.PointLight(0xff8a3c, 0, 16, 1.5));    // soft falloff: no white-hot walls close by
  dyn.add(lantern, ...fires);

  const P = (u, v) => ({ x: ox + u, z: oz + v });
  const api = { braziers, dark: 0, env: null, open: 0, taken: false,
    points: { cellarDoor: P(-1.2, DV), cellarHall: P(-10.5, DV), cellarLine: P(HW + 1.8, DV), cellarNiche: P(NU, DV) } };
  for (const b of braziers) api.points['brazier' + b.name] = P(b.u, b.v);
  const within = (x, z, edge) => { const u = x - ox, v = z - oz; return u > U0 && u < edge && v > V0 && v < V1; };
  api.inside = (x, z) => within(x, z, U1 - 0.6);
  api.ceiling = (x, z) => (within(x, z, -3) ? gy + 4.1 : null);               // the camera stays under the vaults
  api.light = id => { braziers.find(b => b.id === id).lit = true; };
  api.douse = () => { for (const b of braziers) b.lit = false; };
  api.openNiche = () => { if (api.open) return; api.open = 0.0001; const k = colliders.indexOf(slabBox); if (k >= 0) colliders.splice(k, 1); };
  api.takeSeal = () => { api.taken = true; seal.visible = false; };

  // p = the hero (on foot or riding), yaw = where the camera looks. Inside, daylight fades to a warm dark and the lantern comes on;
  // outside nothing is touched. The lantern hangs a little toward the camera, so the side of the hero that the player sees is lit.
  api.update = (p, dt, t, yaw = 0) => {
    const u = p.x - ox, v = p.z - oz, k = within(p.x, p.z, -3) ? smooth(-3.3, -8.5, u) : 0, e = api.env;
    if (!k && !api.dark && Math.abs(u + 30) > 150 && !(api.open > 0 && api.open < 1)) return;   // far from the halls: nothing to animate
    if (k !== api.dark && e) {
      api.dark = k; e.hemi.intensity = lerp(e.hemi0, 0.16, k); e.sun.intensity = lerp(e.sun0, 0, k);
      e.fog.color.copy(e.fog0).lerp(NIGHT, k); e.fog.density = lerp(e.dens0, 0.028, k);
    }
    lantern.intensity = 12 * k;
    if (k) lantern.position.set(u - Math.sin(yaw) * 1.7, Math.min(p.y - gy + 2.3, 3.9), v - Math.cos(yaw) * 1.7);
    let burning = 0;
    for (const b of braziers) {
      b.fire += ((b.lit ? 1 : 0) - b.fire) * Math.min(1, dt * (b.lit ? 3 : 7)); if (!b.lit && b.fire < 0.02) b.fire = 0;
      b.flame.visible = b.fire > 0; if (!b.fire) continue;
      b.flick = 1 + 0.12 * Math.sin(t * 13 + b.u) + 0.08 * Math.sin(t * 29 + b.v); b.d = Math.hypot(u - b.u, v - b.v); burning++;
      b.flame.scale.set(b.fire * (2 - b.flick), b.fire * b.flick, b.fire * (2 - b.flick)); b.mesh.rotation.y = t * 2.5;
    }
    if (burning || fires[0].intensity) {
      const near = braziers.filter(b => b.fire > 0).sort((a, b) => a.d - b.d);
      fires.forEach((L, i) => { const b = near[i]; L.intensity = b ? 15 * b.fire * b.flick * k : 0; if (b) L.position.set(b.u, 2.1, b.v); });
    }
    if (api.open > 0 && api.open < 1) { api.open = Math.min(1, api.open + dt / 3.2); slab.position.z = DV - 3 * smooth(0, 1, api.open); }
    if (!api.taken) { seal.rotation.y = t * 0.9; seal.position.y = 1.3 + Math.sin(t * 2) * 0.03; }
  };
  return api;
}
