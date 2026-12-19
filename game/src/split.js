// The Split zone: a flat city shelf on a closed bay, Marjan hill to the west, hills behind, open sea to the south.
// It lives far east of the Krka in the same scene and registers itself with world.js so physics, camera and sound work.
// Local coordinates: u = east, v = south of the zone origin; the palace sits at u -90..90, v -195..20.
import * as THREE from 'three';
import { zones, clamp, smooth, rng, fbm, groundMaterial } from './world.js';
import { buildPalace } from './palace.js';
import { buildRiva } from './riva.js';
import { createRival } from './rival.js';

export const SPLIT = { ox: 3600, oz: 0, gy: 1.6, hw: 650, hd: 550, cell: 5 };
const { ox, oz, gy: GY, hw, hd, cell: CELL } = SPLIT;
const NX = 2 * hw / CELL, NZ = 2 * hd / CELL, SX = NX + 1;
const PARK = { u0: -80, u1: 80, v0: -232, v1: -198 };

// waterline: straight along the Riva, swinging south into two headlands that close the bay
const coast = u => 60 + 230 * smooth(-290, -560, u) + 300 * smooth(-560, -650, u) + 170 * smooth(280, 520, u) + 380 * smooth(520, 650, u);
function height(u, v) {
  const d = coast(u) - v;                                              // metres inland
  if (d < 0) return Math.max(-16, -2 + d * 0.11);
  const marjan = 95 * Math.exp(-(((u + 590) / 190) ** 2) - (((v + 60) / 300) ** 2)) * smooth(-320, -430, u);
  const rim = 85 * smooth(335, 545, -v) + 70 * smooth(335, 620, u), hills = marjan + rim;
  return GY + (hills + (fbm(u + 4000, v) - 0.5) * 18 * clamp(hills / 30, 0, 1)) * smooth(0, 150, d);
}
const H = new Float32Array(SX * (NZ + 1));
for (let iz = 0; iz <= NZ; iz++) for (let ix = 0; ix <= NX; ix++) H[iz * SX + ix] = height(-hw + ix * CELL, -hd + iz * CELL);
function heightAt(x, z) {
  const gx = clamp((x - ox + hw) / CELL, 0, NX - 1e-4), gz = clamp((z - oz + hd) / CELL, 0, NZ - 1e-4);
  const ix = gx | 0, iz = gz | 0, fx = gx - ix, fz = gz - iz, i = iz * SX + ix;
  const h00 = H[i], h10 = H[i + 1], h01 = H[i + SX], h11 = H[i + SX + 1];
  return fx + fz <= 1 ? h00 + (h10 - h00) * fx + (h01 - h00) * fz : h11 + (h01 - h11) * (1 - fx) + (h10 - h11) * (1 - fz);
}
const paved = (u, v) => Math.abs(u) < 322 && v > -332 && v < 60;

const mapCanvas = document.createElement('canvas');
zones.push({ name: 'split', x0: ox - hw, x1: ox + hw, z0: oz - hd, z1: oz + hd, heightAt,
  shoreDist: (x, z) => coast(x - ox) - (z - oz), roadDist: (x, z) => (paved(x - ox, z - oz) ? 0 : 1e9),
  map: { canvas: mapCanvas, x0: ox - hw, z0: oz - hd, cell: CELL } });

function ground(root) {
  const n = SX * (NZ + 1), pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3), idx = new Uint32Array(NX * NZ * 6);
  const C = h => new THREE.Color(h), tmp = new THREE.Color();
  const sand = C(0xe2d8ae), deep = C(0x2f6f78), stone = C(0xcbc2aa), dust = C(0xbdb08c), lawn = C(0x6f9a46), green = C(0x5f8238), dry = C(0xa9a25c), pine = C(0x486b34);
  for (let iz = 0; iz <= NZ; iz++) for (let ix = 0; ix <= NX; ix++) {
    const i = iz * SX + ix, o = i * 3, u = -hw + ix * CELL, v = -hd + iz * CELL, h = H[i];
    pos[o] = ox + u; pos[o + 1] = h; pos[o + 2] = oz + v;
    const sx = (H[iz * SX + Math.min(NX, ix + 1)] - H[iz * SX + Math.max(0, ix - 1)]) / (2 * CELL), sz = (H[Math.min(NZ, iz + 1) * SX + ix] - H[Math.max(0, iz - 1) * SX + ix]) / (2 * CELL), l = Math.hypot(sx, 1, sz);
    nor[o] = -sx / l; nor[o + 1] = 1 / l; nor[o + 2] = -sz / l;
    const f = fbm(u * 2.1 + 900, v * 2.1);
    if (h < 0) tmp.copy(sand).lerp(deep, clamp(-h / 7, 0, 1));
    else if (u > PARK.u0 && u < PARK.u1 && v > PARK.v0 && v < PARK.v1) tmp.copy(lawn).lerp(green, f);
    else if (paved(u, v)) tmp.copy(stone).lerp(dust, smooth(0.35, 0.7, f));
    else tmp.copy(green).lerp(dry, smooth(0.3, 0.7, f)).lerp(pine, u < -330 ? 0.55 : 0.15).lerp(dust, 1 - smooth(GY + 0.5, GY + 9, h));
    col[o] = tmp.r; col[o + 1] = tmp.g; col[o + 2] = tmp.b;
  }
  let q = 0;
  for (let iz = 0; iz < NZ; iz++) for (let ix = 0; ix < NX; ix++) { const a = iz * SX + ix, b = a + SX, c = b + 1, d = a + 1; idx[q++] = a; idx[q++] = b; idx[q++] = d; idx[q++] = b; idx[q++] = c; idx[q++] = d; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(new THREE.BufferAttribute(idx, 1));
  const m = new THREE.Mesh(g, groundMaterial()); m.receiveShadow = true; root.add(m);
}

function sea(root, world) {
  const data = new Uint8Array(SX * (NZ + 1));
  for (let i = 0; i < data.length; i++) data[i] = (clamp(-H[i], -1, 8) + 1) / 9 * 255;
  const tex = new THREE.DataTexture(data, SX, NZ + 1, THREE.RedFormat); tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.unpackAlignment = 1; tex.needsUpdate = true;
  const mat = world.water(new THREE.Vector4(ox - hw, oz - hd, 1 / (2 * hw), 1 / (2 * hd)), tex);
  for (const [w, d, cu, cv] of [[2 * hw, hd - 40, 0, (hd + 40) / 2], [12000, 6000, 0, hd + 2995]]) {       // the bay, then open sea to the horizon
    const g = new THREE.PlaneGeometry(w, d, 1, 1).rotateX(-Math.PI / 2).translate(ox + cu, 0, oz + cv);
    for (const a of ['aFlow', 'aRapid']) g.setAttribute(a, new THREE.BufferAttribute(new Float32Array(4), 1));
    const m = new THREE.Mesh(g, mat); m.renderOrder = 2; root.add(m);
  }
}

function plants(root, kit) {
  const R = rng(31), lists = {}, put = (kind, u, v, sc) => (lists[kind] ||= []).push(ox + u, heightAt(ox + u, oz + v), oz + v, sc, R() * 6.283);
  for (let i = 0; i < 5200; i++) {                                     // Marjan's pine wood and the hills behind the city
    const u = -hw + 12 + R() * (2 * hw - 24), v = -hd + 12 + R() * (2 * hd - 24), t = R();
    if (paved(u, v) || coast(u) - v < 4) continue;
    if (t < (u < -330 ? 0.62 : 0.3)) put('pine', u, v, 0.8 + R() * 0.8); else if (t < 0.72) put('bush', u, v, 0.6 + R()); else if (t < 0.8) put('cypress', u, v, 0.7 + R() * 0.6); else if (t < 0.9) put('rock', u, v, 0.5 + R() * 1.4);
  }
  for (let i = 0; i < 46; i++) {                                       // the park in front of the Golden Gate
    const u = PARK.u0 + 4 + R() * (PARK.u1 - PARK.u0 - 8), v = PARK.v0 + 3 + R() * (PARK.v1 - PARK.v0 - 6);
    if (Math.abs(u) < 5 || (u > -3 && u < 27)) continue;                // keep the statue and the path to the gate in view
    put(R() < 0.45 ? 'pine' : R() < 0.5 ? 'cypress' : 'bush', u, v, 0.6 + R() * 0.4);
  }
  const o = new THREE.Object3D();
  for (const [kind, list] of Object.entries(lists)) {
    const n = list.length / 5, m = new THREE.InstancedMesh(kit[kind].geometry, kit.material, n);
    for (let i = 0; i < n; i++) { o.position.set(list[i * 5], list[i * 5 + 1] - 0.12, list[i * 5 + 2]); o.scale.setScalar(list[i * 5 + 3]); o.rotation.y = list[i * 5 + 4]; o.updateMatrix(); m.setMatrixAt(i, o.matrix); }
    m.castShadow = m.receiveShadow = true; m.computeBoundingSphere(); root.add(m);
  }
}

function paintMap(footprints, roads) {
  mapCanvas.width = SX; mapCanvas.height = NZ + 1;
  const ctx = mapCanvas.getContext('2d'), img = ctx.createImageData(SX, NZ + 1), d = img.data;
  for (let iz = 0; iz <= NZ; iz++) for (let ix = 0; ix <= NX; ix++) {
    const i = iz * SX + ix, o = i * 4, h = H[i], u = -hw + ix * CELL, v = -hd + iz * CELL;
    if (h < 0) { const t = clamp(-h / 7, 0, 1); d[o] = 96 - 60 * t; d[o + 1] = 190 - 70 * t; d[o + 2] = 200 - 40 * t; }
    else if (paved(u, v)) { d[o] = 226; d[o + 1] = 219; d[o + 2] = 198; }
    else { const t = clamp(h / 90, 0, 1); d[o] = 150 + 50 * t; d[o + 1] = 172 + 26 * t; d[o + 2] = 118 + 50 * t; }
    d[o + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const px = x => (x - ox + hw) / CELL, pz = z => (z - oz + hd) / CELL, box = b => ctx.fillRect(px(b.x0), pz(b.z0), Math.max(1, (b.x1 - b.x0) / CELL), Math.max(1, (b.z1 - b.z0) / CELL));
  ctx.fillStyle = '#8fb86a'; box({ x0: ox + PARK.u0, x1: ox + PARK.u1, z0: oz + PARK.v0, z1: oz + PARK.v1 });
  ctx.fillStyle = '#fffdf2'; roads.forEach(box);
  ctx.fillStyle = '#a4442e'; footprints.forEach(box);
}

// A wooden signpost with a painted board: marks a place where the hero can travel between zones.
export function signpost(scene, x, y, z, text, face = 0) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 160; const k = c.getContext('2d');
  k.fillStyle = '#f3ead2'; k.fillRect(0, 0, 512, 160); k.strokeStyle = '#7a2e1e'; k.lineWidth = 10; k.strokeRect(5, 5, 502, 150);
  k.fillStyle = '#7a2e1e'; k.font = '700 64px Georgia, serif'; k.textAlign = 'center'; k.textBaseline = 'middle'; k.fillText(text, 256, 84);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const g = new THREE.Group(), wood = new THREE.MeshStandardMaterial({ color: 0x6b4a2e, roughness: 0.9 });
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 2.6, 8), wood); post.position.y = 1.3; post.castShadow = true;
  const board = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.55, 0.06), [wood, wood, wood, wood, new THREE.MeshBasicMaterial({ map: tex }), new THREE.MeshBasicMaterial({ map: tex })]); board.position.y = 2.25; board.castShadow = true;
  g.add(post, board); g.position.set(x, y, z); g.rotation.y = face; scene.add(g);
  return g;
}

export function createSplit(scene, world, kit) {
  const root = new THREE.Group(); scene.add(root);
  ground(root); sea(root, world); plants(root, kit);
  const palace = buildPalace(root, ox, oz, GY), riva = buildRiva(root, ox, oz, GY);
  paintMap([...palace.footprints, ...riva.footprints], riva.roads || []);
  const cellars = palace.cellars, rival = createRival(root, ox, oz, GY), { hemi, sun } = world.lights, fog = scene.fog;
  cellars.env = { hemi, sun, fog, hemi0: hemi.intensity, sun0: sun.intensity, fog0: fog.color.clone(), dens0: fog.density };   // daylight, to dim inside and restore outside
  const at = (u, v) => ({ x: ox + u, z: oz + v, y: GY });
  const split = { root, cellars, rival, points: { ...riva.points, ...palace.points }, arrival: at(-22, 44), sign: at(-28, 52), car: at(111, -30), moto: at(-209, -30), boat: { x: ox - 50, z: oz + 68.4 } };
  for (const p of Object.values(split.points)) p.y = GY;
  signpost(root, split.sign.x, GY, split.sign.z, 'Krka  ⟶', Math.PI);
  split.update = (px, p, dt, t, yaw) => {
    root.visible = px > ox - hw - 600;                                  // nothing of Split is drawn while playing on the Krka
    if (p) { cellars.update(p, dt, t, yaw); rival.update(dt, t, p); }
  };
  return split;
}
