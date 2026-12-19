// Skradinski buk as a place: boardwalk down the staircase of falls, two old mills, three sluices,
// the wooden mill race, the grotto behind its veil of water, the viewing pier and the mist.
import * as THREE from 'three';
import { BUK, CHUTES, RACE, colliders, waterLevel, benchLevel, centerX, halfW, rng } from './world.js';
import { buildBoardwalk, buildMill, buildSluice, buildGrotto, buildJetty } from './buildings.js';

const BX0 = -11, BX1 = -8;                                   // the boardwalk runs north-south between these
const DECK = 0.5;                                            // deck height above the bench
const shoreW = z => centerX(z) - halfW(z);

function softDot() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 2, 32, 32, 31);
  g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(0.5, 'rgba(255,255,255,0.35)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c);
}
function streaks() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 256; const x = c.getContext('2d'), R = rng(5);
  x.fillStyle = 'rgba(235,246,248,0.55)'; x.fillRect(0, 0, 128, 256);
  for (let i = 0; i < 90; i++) { x.fillStyle = `rgba(255,255,255,${0.25 + R() * 0.6})`; const w = 1 + R() * 5, h = 40 + R() * 150, px = R() * 128, py = R() * 256; x.fillRect(px, py, w, h); x.fillRect(px, py - 256, w, h); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function createBuk(scene) {
  const falls = CHUTES.slice(8).map(c => c[0]), last = falls[falls.length - 1];
  const Lr = waterLevel(RACE.barrierZ), Lb = waterLevel(last + 4);
  const buk = { footprints: [], sluices: [], dry: 0, taken: false };

  // ---------- boardwalk: a flat terrace beside every pool, three or nine steps down beside every fall ----------
  const boxes = [], feature = new Set([0, 1, 2, 3, 5]);      // pools with a sluice or a mill keep their river side open
  let top = benchLevel(2170) + DECK, z = 2150;
  falls.forEach((c, i) => {
    boxes.push({ x0: BX0, x1: BX1, z0: z, z1: c + 3, top, rails: i === 0 ? 'w' : feature.has(i - 1) ? 'w' : 'we' });
    const next = benchLevel(c + 8) + DECK, n = Math.round((top - next) / 0.5);
    for (let k = 1; k < n; k++) boxes.push({ x0: BX0, x1: BX1, z0: c + 2 + k, z1: c + 3 + k, top: top - k * 0.5, rails: 'w' });
    z = c + 2 + n; top = next;
  });
  boxes.push({ x0: BX0, x1: BX1, z0: z, z1: 2347, top, rails: 'ws' });
  boxes.push({ x0: BX1, x1: 40, z0: 2343, z1: 2346, top, rails: 'ns' }, { x0: 40, x1: 48, z0: 2340.5, z1: 2348.5, top, rails: 'nes' });   // the pier
  buildBoardwalk(scene, boxes);
  buk.view = { x: 44, z: 2344.5, y: top };

  // ---------- landing jetty below the finish line ----------
  const jx = shoreW(2130);
  buildJetty(scene, jx - 3, jx + 10, 2130, Lr + 0.55);
  buk.landing = { x: jx - 1, z: 2130, y: Lr + 0.55 };

  // ---------- mills, sluices, grotto ----------
  const wheels = [];
  for (const [z0, z1] of [[2206, 2214], [2270, 2278]]) {
    const zc = (z0 + z1) / 2, x1 = shoreW(zc) + 0.8, m = buildMill(scene, x1 - 6.7, x1, z0, z1, benchLevel(zc));
    buk.footprints.push(m.footprint); wheels.push(m.wheel);
    if (!buk.millstone) buk.millstone = { ...m.millstone, y: benchLevel(zc) };
  }
  [['Ⰰ', 2194], ['Ⰱ', 2226], ['Ⰲ', 2242]].forEach(([label, sz]) => {
    const y = benchLevel(sz), s = buildSluice(scene, -6.3, sz, y, label);
    buk.sluices.push({ ...s, label, y, closed: false, drop: 0, spin: 0 });
  });
  const gy = benchLevel(2325), GH = 4.65, gx1 = Math.min(0.5, shoreW(2325) - 0.4);
  const grotto = buildGrotto(scene, gx1 - 7.5, gx1, 2320.5, 2329, gy, GH);
  buk.footprints.push(grotto.footprint); buk.mouth = { ...grotto.mouth }; buk.pedestal = grotto.pedestal;
  const gate = { x0: grotto.mouth.x - 1.6, x1: grotto.mouth.x + 1.6, z0: grotto.mouth.z - 0.5, z1: grotto.mouth.z + 0.4 };
  colliders.push(gate);                                      // the veil: no way through until the mill race is dry

  // ---------- the mill race: a wooden flume from the pool above the big fall to the top of the grotto ----------
  const wood = new THREE.MeshStandardMaterial({ color: 0x6b4a2e, roughness: 0.9 }), wet = new THREE.MeshBasicMaterial({ color: 0xcfeaf0, transparent: true, opacity: 0.85 });
  const fz0 = last - 7, fz1 = 2320.8, fx = grotto.mouth.x, fy = gy + GH, len = fz1 - fz0;
  const flume = new THREE.Group(); flume.position.set(fx, fy, (fz0 + fz1) / 2);
  for (const [w, h, x, y] of [[1.3, 0.08, 0, 0], [0.08, 0.5, -0.65, 0.25], [0.08, 0.5, 0.65, 0.25]]) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, len), wood); m.position.set(x, y, 0); m.castShadow = true; flume.add(m); }
  for (let k = 0; k < 4; k++) { const pz = -len / 2 + 0.8 + k * (len - 1.6) / 3, h = GH + 1.6; for (const s of [-0.6, 0.6]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, h, 6), wood); p.position.set(s, -h / 2, pz); p.castShadow = true; flume.add(p); } }
  const raceWater = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.05, len), wet); raceWater.position.y = 0.33; flume.add(raceWater);
  scene.add(flume);

  // ---------- the veil over the grotto mouth ----------
  const veilTex = streaks(); veilTex.repeat.set(1, 0.6);
  const veilMat = new THREE.MeshBasicMaterial({ map: veilTex, transparent: true, opacity: 0.94, side: THREE.DoubleSide, depthWrite: false });
  const veil = new THREE.Mesh(new THREE.PlaneGeometry(3.5, GH + 0.5), veilMat); veil.position.set(grotto.mouth.x, gy + (GH + 0.5) / 2 - 0.1, grotto.mouth.z + 0.75); veil.renderOrder = 3; scene.add(veil);

  // ---------- the seal ----------
  const seal = new THREE.Group(); seal.position.set(grotto.pedestal.x, grotto.pedestal.y + 0.26, grotto.pedestal.z);
  const bronze = new THREE.MeshStandardMaterial({ color: 0xc9a14a, metalness: 0.7, roughness: 0.35, emissive: 0x8a5a10, emissiveIntensity: 0.9 });
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.045, 24).rotateX(Math.PI / 2), bronze), rim = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.022, 8, 24), bronze);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: softDot(), color: 0xffd27a, transparent: true, opacity: 0.55, depthWrite: false })); glow.scale.setScalar(1.5);
  seal.add(disc, rim, glow); scene.add(seal);

  // ---------- mist at the foot of every fall ----------
  const R = rng(77), N = 260, pos = new Float32Array(N * 3), seed = [];
  for (let i = 0; i < N; i++) {
    const big = i >= 120, c = big ? last : falls[i % (falls.length - 1)], fz = c + 1.5 + R() * (big ? 7 : 2.5), u = (R() * 2 - 1) * 0.92;
    seed.push({ x: centerX(fz) + u * halfW(fz), y: waterLevel(c + 3), z: fz, rise: big ? 5 + R() * 6 : 1.5 + R() * 2.2, speed: 0.12 + R() * 0.16, ph: R() });
  }
  seed.push(...Array.from({ length: 14 }, () => ({ x: grotto.mouth.x + (R() * 2 - 1) * 1.5, y: gy, z: grotto.mouth.z + 0.9 + R(), rise: 1.6, speed: 0.3, ph: R(), veil: true })));
  const mpos = new Float32Array(seed.length * 3), mgeo = new THREE.BufferGeometry(); mgeo.setAttribute('position', new THREE.BufferAttribute(mpos, 3));
  const mist = new THREE.Points(mgeo, new THREE.PointsMaterial({ map: softDot(), size: 7, sizeAttenuation: true, transparent: true, opacity: 0.2, depthWrite: false, color: 0xffffff }));
  mist.frustumCulled = false; mist.renderOrder = 4; scene.add(mist);

  buk.start = { x: buk.landing.x - 3, z: 2130, y: Lr + 0.55 };
  buk.setSluice = (i, closed) => { buk.sluices[i].closed = closed; };
  buk.openVeil = () => { buk.dry = 0.0001; const k = colliders.indexOf(gate); if (k >= 0) colliders.splice(k, 1); };
  buk.takeSeal = () => { buk.taken = true; seal.visible = false; };

  buk.update = (dt, t) => {
    for (const w of wheels) w.rotation.x += dt * 0.8;
    for (const s of buk.sluices) {
      const want = s.closed ? 1 : 0;
      if (s.drop !== want) { s.drop = THREE.MathUtils.clamp(s.drop + Math.sign(want - s.drop) * dt * 0.7, 0, 1); s.wheel.rotation.x += dt * 5 * Math.sign(want - s.drop || 1); }
      s.gate.position.y = s.y + 1.45 - 0.9 * s.drop;
    }
    if (buk.dry > 0 && buk.dry < 1) buk.dry = Math.min(1, buk.dry + dt / 4);
    veilTex.offset.y = (t * 0.9) % 1; veilMat.opacity = 0.94 * (1 - buk.dry); veil.visible = buk.dry < 1; raceWater.visible = buk.dry < 0.5;
    if (!buk.taken) { seal.rotation.y = t * 0.9; seal.position.y = grotto.pedestal.y + 0.26 + Math.sin(t * 2) * 0.03; }
    for (let i = 0; i < seed.length; i++) {
      const s = seed[i], k = (t * s.speed + s.ph) % 1, o = i * 3;
      mpos[o] = s.x + Math.sin(k * 6 + s.ph * 20) * 0.8; mpos[o + 1] = s.veil && buk.dry >= 1 ? -999 : s.y + 0.2 + k * s.rise; mpos[o + 2] = s.z + k * 2.5;
    }
    mgeo.attributes.position.needsUpdate = true;
  };
  buk.update(0, 0);
  return buk;
}
