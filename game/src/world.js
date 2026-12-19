// Krka zone: Visovac lake with its island, the road down to the Stinice jetty, and the river
// that leaves the lake to the south and steps down travertine cascades toward Skradinski buk.
// x = east, z = south, y = up. The lake surface is y = 0; the river surface is waterLevel(z).
import * as THREE from 'three';

export const X0 = -1000, X1 = 700, Z0 = -1000, Z1 = 2740, CELL = 5;
export const NX = (X1 - X0) / CELL, NZ = (Z1 - Z0) / CELL, SX = NX + 1;
export const ISLAND = { x: 0, z: 0, rx: 85, rz: 115, top: 2.2 };
export const QUAY = { x: -312, z: 40 };
export const START = { x: -930, z: 300 };
export const CLUB = { x: -38, z: 880, jetty: { x0: -16, x1: 6, z: 886 } };
export const RACE = { startZ: 930, finishZ: 2110, barrierZ: 2150 };
// Skradinski buk: nine falls 16 m apart below the race, with a flat bench for the boardwalk on the west bank.
export const BUK = { top: 2185, step: 16, n: 9, z0: 2112, z1: 2372, xw: -18 };
export const colliders = [];    // circles {x,z,r} or boxes {x0,x1,z0,z1}
export const decks = [];        // walkable platforms {x0,x1,z0,z1,top}
export const riverRocks = [];   // circles {x,z,r} that only boats hit
// Other playable areas, each well east of the Krka: { x0, x1, z0, z1, heightAt, shoreDist, roadDist, map }.
export const zones = [];
export const zoneAt = x => { if (x > X1 + 500) for (const q of zones) if (x > q.x0 && x < q.x1) return q; return null; };

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export function rng(seed) { let s = seed >>> 0; return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296; }

// ---------- noise ----------
function hash(ix, iz) {
  let n = (Math.imul(ix, 374761393) + Math.imul(iz, 668265263)) | 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}
function vnoise(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz;
  const u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  const a = hash(ix, iz), b = hash(ix + 1, iz), c = hash(ix, iz + 1), d = hash(ix + 1, iz + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export const fbm = (x, z) => vnoise(x / 180, z / 180) * 0.6 + vnoise(x / 60, z / 60) * 0.28 + vnoise(x / 22, z / 22) * 0.12;

// ---------- lake and river shape ----------
// Each cascade: [z of its middle, drop in metres, half length]. Eight long race cascades, then the nine short, steep
// falls of the staircase: seventeen steps in all, the last one the big fall.
export const CHUTES = [[1040, 1.6, 8], [1180, 2.0, 8], [1310, 1.4, 8], [1450, 2.4, 8], [1580, 1.8, 8], [1720, 2.2, 8], [1860, 1.6, 8], [2000, 2.6, 8]];
for (let i = 0; i < BUK.n; i++) CHUTES.push([BUK.top + BUK.step * i, i < BUK.n - 1 ? 2 : 5, 1]);
export function waterLevel(z) { let l = 0; for (const [c, d, h] of CHUTES) l -= d * smooth(c - h, c + h, z); return l; }
export function rapid(z) { let r = 0; for (const [c, , h] of CHUTES) r = Math.max(r, 1 - Math.abs(z - c) / (h + 6)); return r; }   // 0 calm .. 1 white water
export const benchLevel = z => waterLevel(z - 2) + 0.35;        // ground height of the boardwalk bench
const riverK = z => smooth(820, 980, z);                         // 0 on the lake, 1 on the river
export const centerX = z => 50 * Math.sin(z / 380) + 70 * Math.sin((z - 900) / 170) * smooth(900, 1100, z);
export const halfW = z => (lerp(55 + 245 * Math.exp(-((z / 520) ** 2)), 22 + 5 * Math.sin(z / 90), riverK(z)) + 26 * smooth(2150, 2200, z) + 45 * smooth(2350, 2440, z) - 50 * smooth(2600, 2700, z)) * smooth(-960, -820, z);
export const shoreDist = (x, z) => { const q = zoneAt(x); return q ? q.shoreDist(x, z) : Math.abs(x - centerX(z)) - halfW(z); };   // < 0 on the water
export const flowSpeed = z => riverK(z) * (0.9 + 4.2 * rapid(z));             // current, metres per second, downstream

function baseHeight(x, z) {
  const s = shoreDist(x, z), k = riverK(z), L = waterLevel(z);
  let h;
  if (s < 0) {
    let off = lerp(Math.max(-12, s * 0.09), Math.max(-(1.9 - 1.3 * rapid(z)), s * 0.3), k);
    if (z > 2160) off = Math.min(off, -1.6 * smooth(-1, -7, s) * smooth(2160, 2180, z), -7 * smooth(-3, -45, s) * smooth(2318, 2345, z));   // deeper under the falls, a real pool below
    h = L + off;
  } else {
    const lake = 75 * (1 - Math.exp(-s / 240)), canyon = 30 * (1 - Math.exp(-s / 28)) + 45 * (1 - Math.exp(-s / 380));
    const big = (vnoise(x / 520 + 9, z / 520) - 0.5) * 50 * smooth(120, 600, s);
    h = L + lerp(lake, canyon, k) + ((fbm(x, z) - 0.5) * 36 + big) * smooth(0, 160 - 100 * k, s);
  }
  const r = Math.hypot((x - ISLAND.x) / ISLAND.rx, (z - ISLAND.z) / ISLAND.rz);
  if (r < 1.3) h += (ISLAND.top - h) * smooth(1.25, 0.9, r);
  if (z > BUK.z0 - 12 && z < BUK.z1 + 13 && x < centerX(z) && s > -1)                     // the bench along the west bank
    h = lerp(h, benchLevel(z), smooth(BUK.xw - 14, BUK.xw, x) * smooth(BUK.z0 - 12, BUK.z0 + 2, z) * smooth(BUK.z1 + 13, BUK.z1 - 2, z) * smooth(-1, 0.5, s));
  return h;
}

// ---------- road: village -> Stinice quay ----------
const ROAD_PTS = [[START.x, START.z], [-820, 255], [-730, 140], [-640, 190], [-540, 80], [-440, 120], [-372, 52], [QUAY.x, QUAY.z]];
const RS = 260;
export const road = { n: RS + 1, x: new Float32Array(RS + 1), z: new Float32Array(RS + 1), h: new Float32Array(RS + 1) };
{
  const pts = new THREE.CatmullRomCurve3(ROAD_PTS.map(p => new THREE.Vector3(p[0], 0, p[1]))).getSpacedPoints(RS), raw = pts.map(p => baseHeight(p.x, p.z));
  for (let i = 0; i <= RS; i++) {
    let sum = 0, c = 0;
    for (let k = Math.max(0, i - 16); k <= Math.min(RS, i + 16); k++) { sum += raw[k]; c++; }
    road.x[i] = pts[i].x; road.z[i] = pts[i].z; road.h[i] = lerp(sum / c, 1.3, smooth(0.7, 1, i / RS));
  }
}
let roadIdx = 0;
export function roadDist(x, z) {
  if (x > X1) { const q = zoneAt(x); return q ? q.roadDist(x, z) : 1e9; }
  if (x > -250 || z < -40 || z > 390) return 1e9;
  let best = 1e18;
  for (let i = 0; i < road.n; i++) { const dx = x - road.x[i], dz = z - road.z[i], q = dx * dx + dz * dz; if (q < best) { best = q; roadIdx = i; } }
  return Math.sqrt(best);
}
function fullHeight(x, z) {
  let h = baseHeight(x, z);
  const d = roadDist(x, z);
  if (d < 70) {
    const e = road.n - 1;
    const w = Math.max(1 - smooth(11, 34, d), 1 - smooth(24, 48, Math.hypot(x - road.x[0], z - road.z[0])), 1 - smooth(20, 42, Math.hypot(x - road.x[e], z - road.z[e])));
    h += (road.h[roadIdx] - h) * w;
  }
  const dc = Math.hypot(x - CLUB.x, z - CLUB.z);
  if (dc < 28) h += (1.6 - h) * (1 - smooth(12, 27, dc));
  return h;
}

export const H = new Float32Array(SX * (NZ + 1));
for (let iz = 0; iz <= NZ; iz++) for (let ix = 0; ix <= NX; ix++) H[iz * SX + ix] = fullHeight(X0 + ix * CELL, Z0 + iz * CELL);

// Exact height of the terrain mesh (same two triangles per cell as the geometry below).
export function heightAt(x, z) {
  if (x > X1 + 500) { const q = zoneAt(x); if (q) return q.heightAt(x, z); }
  const gx = clamp((x - X0) / CELL, 0, NX - 1e-4), gz = clamp((z - Z0) / CELL, 0, NZ - 1e-4);
  const ix = gx | 0, iz = gz | 0, fx = gx - ix, fz = gz - iz, i = iz * SX + ix;
  const h00 = H[i], h10 = H[i + 1], h01 = H[i + SX], h11 = H[i + SX + 1];
  return fx + fz <= 1 ? h00 + (h10 - h00) * fx + (h01 - h00) * fz : h11 + (h01 - h11) * (1 - fx) + (h10 - h11) * (1 - fz);
}
export const depthAt = (x, z) => waterLevel(z) - heightAt(x, z);             // > 0 under water
export const slopeAt = (x, z) => Math.hypot(heightAt(x + 2, z) - heightAt(x - 2, z), heightAt(x, z + 2) - heightAt(x, z - 2)) / 4;
export const inBounds = (x, z, pad) => { const q = zoneAt(x) || { x0: X0, x1: X1, z0: Z0, z1: Z1 }; return x > q.x0 + pad && x < q.x1 - pad && z > q.z0 + pad && z < q.z1 - pad; };
export function deckAt(x, z) {
  for (const d of decks) if (x > d.x0 && x < d.x1 && z > d.z0 && z < d.z1) return d.top;
  return null;
}
export function insideBuilding(x, z, pad) {
  for (const c of colliders) if (c.r === undefined && x > c.x0 - pad && x < c.x1 + pad && z > c.z0 - pad && z < c.z1 + pad) return true;
  return false;
}
export function collide(x, z, rad, list = colliders) {
  let hit = false;
  for (const c of list) {
    if (c.r !== undefined) {
      const dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz), m = c.r + rad;
      if (d < m && d > 1e-4) { x = c.x + dx / d * m; z = c.z + dz / d * m; hit = true; }
    } else if (x > c.x0 - rad && x < c.x1 + rad && z > c.z0 - rad && z < c.z1 + rad) {
      const l = x - (c.x0 - rad), r = c.x1 + rad - x, t = z - (c.z0 - rad), b = c.z1 + rad - z, m = Math.min(l, r, t, b);
      if (m === l) x = c.x0 - rad; else if (m === r) x = c.x1 + rad; else if (m === t) z = c.z0 - rad; else z = c.z1 + rad;
      hit = true;
    }
  }
  return [x, z, hit];
}

// ---------- minimap base image (1 px per terrain cell) ----------
export const mapCanvas = document.createElement('canvas');
export function paintMap(buildings) {
  mapCanvas.width = SX; mapCanvas.height = NZ + 1;
  const ctx = mapCanvas.getContext('2d'), img = ctx.createImageData(SX, NZ + 1), d = img.data;
  for (let iz = 0; iz <= NZ; iz++) {
    const L = waterLevel(Z0 + iz * CELL), rp = rapid(Z0 + iz * CELL);
    for (let ix = 0; ix <= NX; ix++) {
      const i = iz * SX + ix, dep = L - H[i], o = i * 4;
      if (dep > 0) { const t = clamp(dep / 7, 0, 1), w = rp > 0.3 ? 70 * rp : 0; d[o] = 96 - 66 * t + w; d[o + 1] = 196 - 70 * t + w * 0.6; d[o + 2] = 190 - 48 * t + w * 0.6; }
      else { const t = clamp(-dep / 80, 0, 1); d[o] = 152 + 58 * t; d[o + 1] = 172 + 30 * t; d[o + 2] = 120 + 58 * t; }
      d[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const px = v => (v - X0) / CELL, pz = v => (v - Z0) / CELL;
  ctx.strokeStyle = '#fffdf2'; ctx.lineWidth = 1.8; ctx.beginPath();
  for (let i = 0; i < road.n; i++) ctx.lineTo(px(road.x[i]), pz(road.z[i]));
  ctx.stroke();
  ctx.fillStyle = '#a4442e';
  for (const b of buildings) ctx.fillRect(px(b.x0), pz(b.z0), Math.max(1.5, (b.x1 - b.x0) / CELL), Math.max(1.5, (b.z1 - b.z0) / CELL));
}

// ---------- procedural textures ----------
function tileNoise(size, cells, seed) {            // tileable fbm, values 0..1
  const out = new Float32Array(size * size);
  for (let o = 0, amp = 0.5, c = cells; o < 4; o++, amp *= 0.5, c *= 2) for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const fx = x / size * c, fy = y / size * c, ix = Math.floor(fx), iy = Math.floor(fy), tx = fx - ix, ty = fy - iy;
    const u = tx * tx * (3 - 2 * tx), v = ty * ty * (3 - 2 * ty), hh = (a, b) => hash((a % c) + seed * 131 + o * 17, (b % c) + seed * 71);
    const a = hh(ix, iy), b = hh(ix + 1, iy), cc = hh(ix, iy + 1), d = hh(ix + 1, iy + 1);
    out[y * size + x] += amp * (a + (b - a) * u + (cc - a) * v + (a - b - cc + d) * u * v) / 0.9375;
  }
  return out;
}
function dataTex(size, fill) {
  const data = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) fill(i, data, i * 4);
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}
function detailTexture() {
  const S = 256, a = tileNoise(S, 8, 1), b = tileNoise(S, 5, 2), c = tileNoise(S, 3, 3);
  return dataTex(S, (i, d, o) => { d[o] = a[i] * 255; d[o + 1] = b[i] * 255; d[o + 2] = c[i] * 255; d[o + 3] = 255; });
}
function waterNormalTexture() {                    // rgb = normal, a = height
  const S = 256, h = tileNoise(S, 6, 5), at = (x, y) => h[((y + S) % S) * S + ((x + S) % S)];
  return dataTex(S, (i, d, o) => {
    const x = i % S, y = (i / S) | 0, dx = (at(x + 1, y) - at(x - 1, y)) * 6, dy = (at(x, y + 1) - at(x, y - 1)) * 6, l = Math.hypot(dx, dy, 1);
    d[o] = (-dx / l * 0.5 + 0.5) * 255; d[o + 1] = (-dy / l * 0.5 + 0.5) * 255; d[o + 2] = (1 / l * 0.5 + 0.5) * 255; d[o + 3] = h[i] * 255;
  });
}
function depthTexture() {                          // metres of water above the ground, -1..8 packed into a byte
  const data = new Uint8Array(SX * (NZ + 1));
  for (let iz = 0; iz <= NZ; iz++) { const L = waterLevel(Z0 + iz * CELL); for (let ix = 0; ix <= NX; ix++) data[iz * SX + ix] = (clamp(L - H[iz * SX + ix], -1, 8) + 1) / 9 * 255; }
  const t = new THREE.DataTexture(data, SX, NZ + 1, THREE.RedFormat); t.magFilter = t.minFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true;
  return t;
}

// ---------- terrain ----------
const TERRAIN_GLSL = `{
  vec3 d1 = texture2D(tDetail, vWP.xz * 0.21).rgb, d2 = texture2D(tDetail, vWP.xz * 0.023).rgb, d3 = texture2D(tDetail, vWP.xz * 0.0031 + 0.37).rgb;
  float slope = 1.0 - normalize(vWN).y;
  vec3 base = vColor.rgb * (0.7 + 0.6 * d3.g) * (0.7 + 0.6 * mix(d1.r, d2.g, 0.45));
  float rk = smoothstep(0.15, 0.29, slope + (d2.b - 0.5) * 0.14);
  float strata = 0.78 + 0.36 * texture2D(tDetail, vec2(vWP.y * 0.07 + d2.r * 0.2, 0.5 + vWP.x * 0.003)).r;
  vec3 rock = vec3(0.60, 0.57, 0.50) * strata * (0.72 + 0.56 * d1.g);
  diffuseColor.rgb *= mix(base, rock, rk);
}`;
let groundMat = null;
export function groundMaterial() {                 // shared by every zone: vertex colours, detail noise, rock on steep slopes
  if (groundMat) return groundMat;
  const detail = detailTexture(); groundMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96 });
  groundMat.onBeforeCompile = sh => {
    sh.uniforms.tDetail = { value: detail };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP; varying vec3 vWN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWP = position; vWN = normal;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tDetail; varying vec3 vWP; varying vec3 vWN;').replace('#include <color_fragment>', TERRAIN_GLSL);
  };
  return groundMat;
}
function terrain(scene) {
  const n = SX * (NZ + 1), pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3);
  const C = h => new THREE.Color(h), tmp = new THREE.Color(), t2 = new THREE.Color();
  const sand = C(0xe6dcae), bedDark = C(0x3f7f74), cream = C(0xefe6c0), moss = C(0x7d9a4a), pebble = C(0xd9d0b0), green = C(0x6f8c3c), dry = C(0xb0a65a), olive = C(0x8a9550);
  for (let iz = 0; iz <= NZ; iz++) {
    const z = Z0 + iz * CELL, L = waterLevel(z), k = riverK(z), rp = rapid(z);
    for (let ix = 0; ix <= NX; ix++) {
      const i = iz * SX + ix, x = X0 + ix * CELL, h = H[i], o = i * 3;
      pos[o] = x; pos[o + 1] = h; pos[o + 2] = z;
      const sx = (H[iz * SX + Math.min(NX, ix + 1)] - H[iz * SX + Math.max(0, ix - 1)]) / (2 * CELL), sz = (H[Math.min(NZ, iz + 1) * SX + ix] - H[Math.max(0, iz - 1) * SX + ix]) / (2 * CELL), l = Math.hypot(sx, 1, sz);
      nor[o] = -sx / l; nor[o + 1] = 1 / l; nor[o + 2] = -sz / l;
      const dep = L - h, f = fbm(x * 2.3 + 500, z * 2.3);
      if (dep > 0.15) { tmp.copy(sand).lerp(bedDark, clamp(dep / 6, 0, 1)); t2.copy(cream).lerp(moss, clamp(dep / 5, 0, 0.5) + rp * 0.25); tmp.lerp(t2, k); }
      else if (dep > -0.8) {
        tmp.copy(pebble).lerp(cream, k);
        if (z > BUK.z0 - 10 && z < BUK.z1 + 12 && x < centerX(z)) tmp.lerp(green, 0.3 + 0.5 * smooth(0.35, 0.65, f));   // moss and grass on the boardwalk bench
      }
      else {
        tmp.copy(green).lerp(dry, smooth(0.3, 0.7, f)).lerp(olive, smooth(0.45, 0.6, fbm(x * 0.7, z * 0.7 + 90)) * 0.6);
        if (k > 0 && dep > -6) tmp.lerp(t2.copy(cream).lerp(moss, 0.45), k * smooth(-6, -0.8, dep) * 0.7);
      }
      col[o] = tmp.r; col[o + 1] = tmp.g; col[o + 2] = tmp.b;
    }
  }
  const aPos = new THREE.BufferAttribute(pos, 3), aNor = new THREE.BufferAttribute(nor, 3), aCol = new THREE.BufferAttribute(col, 3);
  const mat = groundMaterial();
  const CS = 68;                                     // cells per chunk, so off-screen ground is skipped
  for (let cz = 0; cz < NZ; cz += CS) for (let cx = 0; cx < NX; cx += CS) {
    const idx = new Uint32Array(CS * CS * 6); let q = 0, lo = 1e9, hi = -1e9;
    for (let iz = cz; iz < cz + CS; iz++) for (let ix = cx; ix < cx + CS; ix++) {
      const a = iz * SX + ix, b = a + SX, c = b + 1, d = a + 1;
      idx[q++] = a; idx[q++] = b; idx[q++] = d; idx[q++] = b; idx[q++] = c; idx[q++] = d;
      lo = Math.min(lo, H[a]); hi = Math.max(hi, H[a]);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', aPos); g.setAttribute('normal', aNor); g.setAttribute('color', aCol); g.setIndex(new THREE.BufferAttribute(idx, 1));
    const w = CS * CELL, mid = new THREE.Vector3(X0 + cx * CELL + w / 2, (lo + hi) / 2, Z0 + cz * CELL + w / 2);
    g.boundingSphere = new THREE.Sphere(mid, Math.hypot(w / 2, w / 2, (hi - lo) / 2) + 12);
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true; scene.add(m);
  }
}

function roadMesh(scene) {
  const pos = [], uv = [], idx = [], U = [0, 0.16, 0.84, 1], OFF = [5.4, 3.7, -3.7, -5.4];
  for (let i = 0; i < road.n; i++) {
    const a = Math.max(0, i - 1), b = Math.min(road.n - 1, i + 1);
    let tx = road.x[b] - road.x[a], tz = road.z[b] - road.z[a]; const l = Math.hypot(tx, tz); tx /= l; tz /= l;
    for (let j = 0; j < 4; j++) { pos.push(road.x[i] + tz * OFF[j], road.h[i] + (j === 0 || j === 3 ? -0.04 : 0.07), road.z[i] - tx * OFF[j]); uv.push(U[j], i * 0.33); }
    if (i < road.n - 1) for (let j = 0; j < 3; j++) { const p = i * 4 + j; idx.push(p, p + 1, p + 4, p + 1, p + 5, p + 4); }
  }
  const c = document.createElement('canvas'); c.width = 256; c.height = 256; const x = c.getContext('2d'), R = rng(3);
  x.fillStyle = '#a79f88'; x.fillRect(0, 0, 256, 256);                                   // gravel shoulders
  for (let i = 0; i < 2600; i++) { x.fillStyle = R() < 0.5 ? '#8f8873' : '#c2baa2'; x.fillRect(R() * 256, R() * 256, 2, 2); }
  x.fillStyle = '#4b4a48'; x.fillRect(41, 0, 174, 256);                                   // asphalt
  for (let i = 0; i < 5000; i++) { x.fillStyle = R() < 0.5 ? '#434240' : '#5a5957'; x.fillRect(41 + R() * 172, R() * 256, 1.5, 1.5); }
  x.fillStyle = '#ece7d6'; x.fillRect(47, 0, 4, 256); x.fillRect(205, 0, 4, 256); x.fillRect(126, 0, 4, 120);
  const tex = new THREE.CanvasTexture(c); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.92, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
  m.receiveShadow = true; scene.add(m);
  // roadside marker posts
  const posts = new THREE.InstancedMesh(new THREE.BoxGeometry(0.14, 0.9, 0.14).translate(0, 0.45, 0), new THREE.MeshStandardMaterial({ color: 0xf2f0ea, roughness: 0.7 }), Math.floor(road.n / 7) * 2), o = new THREE.Object3D();
  for (let i = 3, k = 0; i < road.n - 4 && k < posts.count; i += 7) {
    const tx = road.x[i + 1] - road.x[i - 1], tz = road.z[i + 1] - road.z[i - 1], l = Math.hypot(tx, tz);
    for (const s of [1, -1]) { o.position.set(road.x[i] + tz / l * 4.9 * s, road.h[i], road.z[i] - tx / l * 4.9 * s); o.updateMatrix(); posts.setMatrixAt(k++, o.matrix); }
  }
  posts.castShadow = true; scene.add(posts);
}

// ---------- water, sky, far scenery ----------
const WATER_VS = `attribute float aFlow; attribute float aRapid; varying vec3 vW; varying float vFlow; varying float vRapid;
#include <fog_pars_vertex>
void main(){ vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; vFlow = aFlow; vRapid = aRapid;
  vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const WATER_FS = `uniform float t; uniform vec3 sunDir; uniform sampler2D tDepth; uniform sampler2D tNorm; uniform vec4 rect;
varying vec3 vW; varying float vFlow; varying float vRapid;
#include <common>
#include <fog_pars_fragment>
vec4 flowSample(vec2 p, float scale, vec2 drift){      // two offset layers hide the stretching of moving water
  float a = fract(t * 0.35), b = fract(t * 0.35 + 0.5); vec2 f = vec2(0., vFlow * 2.86);
  return mix(texture2D(tNorm, (p - f * a) * scale + drift), texture2D(tNorm, (p - f * b) * scale + drift + 0.37), abs(1. - 2. * a));
}
void main(){
  float depth = texture2D(tDepth, (vW.xz - rect.xy) * rect.zw).r * 9. - 1.;
  vec2 p = vW.xz;
  vec4 s1 = flowSample(p, 0.055, vec2(t * 0.006, t * 0.011)), s2 = flowSample(p, 0.19, vec2(-t * 0.014, t * 0.008));
  vec2 nn = (s1.xy * 2. - 1.) + (s2.xy * 2. - 1.) * 0.6;
  vec3 n = normalize(vec3(nn.x, 1., nn.y) * vec3(0.24 + vRapid * 0.9, 1., 0.24 + vRapid * 0.9));
  vec3 v = normalize(cameraPosition - vW);
  float fres = 0.02 + 0.98 * pow(1. - max(dot(n, v), 0.), 5.);
  float dz = clamp(depth, 0., 8.);
  vec3 body = mix(vec3(0.16, 0.60, 0.46), vec3(0.008, 0.12, 0.14), 1. - exp(-dz * 0.5));
  vec3 r = reflect(-v, n);
  vec3 col = mix(body, mix(vec3(0.62, 0.74, 0.86), vec3(0.16, 0.36, 0.72), clamp(r.y, 0., 1.)), fres);
  col += vec3(1., 0.93, 0.78) * pow(max(dot(r, sunDir), 0.), 220.) * 2.5;
  float fn = s2.a * 0.6 + s1.a * 0.4;
  float ff = texture2D(tNorm, p * 0.42 + vec2(t * 0.02, -t * 0.015)).a;
  float shore = smoothstep(0.26, 0.02, depth) * smoothstep(0.38, 0.62, ff + 0.2 * sin(t * 1.4 + p.x * 0.5 + p.y * 0.4));
  float white = clamp(vRapid * 1.7 - 0.25, 0., 1.) * smoothstep(0.3, 0.58, fn);
  float foam = clamp(shore * 0.8 + white, 0., 1.);
  col = mix(col, vec3(0.90, 0.95, 0.94), foam);
  float alpha = max(max(clamp(0.25 + dz * 0.5, 0., 0.94), fres), foam) * smoothstep(-0.3, 0., depth);
  gl_FragColor = vec4(col, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;
const SKY_FS = `uniform vec3 sunDir; uniform vec3 horizon; uniform float t; varying vec3 vDir;
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p){ float a = .5, s = 0.; for (int i = 0; i < 5; i++){ s += a * vn(p); p = p * 2.03 + vec2(17., 9.); a *= .5; } return s; }
void main(){ vec3 d = normalize(vDir); float h = max(d.y, 0.), sd = max(dot(d, sunDir), 0.);
  vec3 col = mix(horizon, vec3(0.22, 0.50, 0.86), pow(h, 0.5)) + vec3(1., 0.85, 0.6) * pow(sd, 8.) * 0.2;
  vec2 cp = d.xz / (d.y + 0.18) * 1.6 + vec2(t * 0.006, 0.);
  float c = smoothstep(0.50, 0.74, fbm(cp)) * smoothstep(0.03, 0.25, d.y);
  col = mix(col, mix(vec3(0.80, 0.83, 0.88), vec3(1., 0.98, 0.94), smoothstep(0.4, 0.9, fbm(cp + sunDir.xz * 0.15))), c * 0.9);
  col += vec3(1., 0.95, 0.8) * pow(sd, 900.) * 3.;
  gl_FragColor = vec4(d.y < 0. ? horizon : col, 1.); }`;

function waterMeshes(scene, uniforms) {
  const mat = new THREE.ShaderMaterial({ uniforms, vertexShader: WATER_VS, fragmentShader: WATER_FS, transparent: true, fog: true });
  const zero = n => new THREE.BufferAttribute(new Float32Array(n), 1);
  const lake = new THREE.PlaneGeometry(X1 - X0, 900 + 965, 1, 1).rotateX(-Math.PI / 2).translate((X0 + X1) / 2, 0, (900 - 965) / 2);
  lake.setAttribute('aFlow', zero(4)); lake.setAttribute('aRapid', zero(4));
  // the river: a ribbon that follows the channel and steps down with waterLevel
  const pos = [], fl = [], rp = [], idx = [], COLS = 9, STEP = 2, rows = (Z1 - 900) / STEP;
  for (let r = 0; r <= rows; r++) {
    const z = 900 + r * STEP, cx = centerX(z), w = halfW(z) + 8, L = waterLevel(z), f = flowSpeed(z), ra = rapid(z) * riverK(z);
    for (let c = 0; c < COLS; c++) { pos.push(cx + (c / (COLS - 1) * 2 - 1) * w, L, z); fl.push(f); rp.push(ra); }
    if (r < rows) for (let c = 0; c < COLS - 1; c++) { const a = r * COLS + c; idx.push(a, a + COLS, a + 1, a + 1, a + COLS, a + COLS + 1); }
  }
  const river = new THREE.BufferGeometry();
  river.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); river.setAttribute('aFlow', new THREE.Float32BufferAttribute(fl, 1)); river.setAttribute('aRapid', new THREE.Float32BufferAttribute(rp, 1)); river.setIndex(idx);
  for (const g of [lake, river]) { const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.renderOrder = 2; scene.add(m); }
}

function farScenery(scene, sky) {
  const R = rng(21), group = new THREE.Group();
  for (const [rad, lo, hi, color] of [[4300, 260, 620, 0xb4c6d8], [3400, 120, 380, 0x9db3c2]]) {
    const pos = [], idx = [], SEG = 120, prof = Array.from({ length: SEG }, () => R());
    for (let i = 0; i <= SEG; i++) {
      const a = i / SEG * Math.PI * 2, k = i % SEG, hgt = lo + (hi - lo) * (prof[k] * 0.5 + prof[(k + 1) % SEG] * 0.25 + prof[(k + SEG - 1) % SEG] * 0.25);
      pos.push(Math.cos(a) * rad, -300, Math.sin(a) * rad, Math.cos(a) * rad, hgt, Math.sin(a) * rad);
      if (i < SEG) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    group.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, fog: false, side: THREE.DoubleSide, toneMapped: false })));
  }
  group.add(sky); scene.add(group);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(40000, 40000).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x98a67c }));
  ground.position.y = -60; scene.add(ground);
  return group;
}

// ---------- plants and rocks, scattered from the flora kit ----------
export function scatterFlora(scene, kit, footprints) {
  const R = rng(11), CELLS = 340, buckets = new Map();
  const blocked = (x, z, pad) => footprints.some(b => x > b.x0 - pad && x < b.x1 + pad && z > b.z0 - pad && z < b.z1 + pad);
  const put = (kind, x, z, sc, y) => {
    const key = kind + ':' + Math.floor((x - X0) / CELLS) + ':' + Math.floor((z - Z0) / CELLS);
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(x, y ?? heightAt(x, z), z, sc, R() * 6.283);
  };
  const clearOf = (x, z) => roadDist(x, z) > 9 && !blocked(x, z, 4) && Math.hypot(x - START.x, z - START.z) > 16 && Math.hypot(x - QUAY.x, z - QUAY.z) > 18 && Math.hypot(x - CLUB.x, z - CLUB.z) > 15;
  const onIsland = (x, z) => Math.hypot(x / ISLAND.rx, z / ISLAND.rz) < 1.12;
  for (let i = 0; i < 17000; i++) {                                  // the hills
    const x = X0 + 15 + R() * (X1 - X0 - 30), z = Z0 + 15 + R() * (Z1 - Z0 - 30), s = shoreDist(x, z), t = R();
    if (s < 1.5 || onIsland(x, z) || (s > 420 && R() > 0.3) || !clearOf(x, z)) continue;
    if (z > BUK.z0 - 10 && z < BUK.z1 + 10 && x > BUK.xw - 3 && x < centerX(z)) continue;      // keep the boardwalk bench clear
    const sl = slopeAt(x, z);
    if (sl > 0.85) { if (t < 0.5) put('rock', x, z, 0.8 + R() * 1.8); }
    else if (t < 0.07) put('cypress', x, z, 0.7 + R() * 0.6);
    else if (t < 0.24 && s < 330) put('pine', x, z, 0.7 + R() * 0.7);
    else if (t < 0.32 && sl < 0.25 && s > 60) put('olive', x, z, 0.8 + R() * 0.5);
    else if (t < 0.8) put('bush', x, z, 0.6 + R());
    else put('rock', x, z, 0.5 + R() * 1.2);
  }
  const garden = (x, z) => onIsland(x, z) && !blocked(x, z, 3) && !(Math.abs(x) < 20 && z > -44 && z < 30) && Math.hypot(x + 80, z - 10) > 12;
  for (let k = 0; k < 70; k++) {                                     // the cypress ring Visovac is known for
    const a = k / 70 * 6.283 + R() * 0.05, r = 0.72 + R() * 0.17, x = ISLAND.rx * r * Math.cos(a), z = ISLAND.rz * r * Math.sin(a);
    if (garden(x, z)) put('cypress', x, z, 0.9 + R() * 0.5);
  }
  for (let k = 0; k < 60; k++) { const x = (R() * 2 - 1) * 60, z = (R() * 2 - 1) * 90; if (garden(x, z) && Math.hypot(x / 85, z / 115) < 0.7) put(R() < 0.25 ? 'olive' : 'bush', x, z, 0.5 + R() * 0.4); }
  for (let i = 0; i < 2600; i++) {                                   // reeds in the lake shallows
    const z = -900 + R() * 1780, x = centerX(z) + (R() < 0.5 ? -1 : 1) * (halfW(z) - 5 + R() * 6), d = depthAt(x, z);
    if (d > 0.05 && d < 0.6 && Math.hypot(x - QUAY.x, z - QUAY.z) > 34 && Math.abs(z - CLUB.jetty.z) > 14) put('reed', x, z, 0.7 + R() * 0.6);
  }
  for (let i = 0; i < 9000; i++) {                                   // grass where the player actually walks
    const m = R(); let x, z;
    if (m < 0.45) { const j = (R() * road.n) | 0, a = R() * 6.283, d = 6 + R() * 40; x = road.x[j] + Math.cos(a) * d; z = road.z[j] + Math.sin(a) * d; }
    else if (m < 0.65) { x = (R() * 2 - 1) * 80; z = (R() * 2 - 1) * 110; if (!onIsland(x, z)) continue; }
    else if (m < 0.8) { x = START.x + (R() * 2 - 1) * 90; z = START.z + (R() * 2 - 1) * 90; }
    else { z = -900 + R() * 1850; x = centerX(z) + (R() < 0.5 ? -1 : 1) * (halfW(z) + 2 + R() * 50); }
    if (!inBounds(x, z, 15) || depthAt(x, z) > -0.3 || roadDist(x, z) < 5.6 || blocked(x, z, 1) || slopeAt(x, z) > 0.6) continue;
    put('grass', x, z, 0.7 + R() * 0.9);
  }
  for (let i = 0; i < 900; i++) {                                    // greenery on the Skradinski buk bench, clear of the boardwalk
    const z = BUK.z0 + R() * (BUK.z1 - BUK.z0), sx = centerX(z) - halfW(z), x = BUK.xw - 6 + R() * (sx - BUK.xw + 7), t = R();
    if ((x > -12.6 && x < -5) || blocked(x, z, 2.5) || (Math.abs(z - 2130) < 5 && x > sx - 6) || depthAt(x, z) > 0.3) continue;
    if (x > sx - 1.5) put('reed', x, z, 0.6 + R() * 0.5); else if (t < 0.6) put('grass', x, z, 0.7 + R() * 0.8); else if (t < 0.85) put('bush', x, z, 0.35 + R() * 0.5); else put('rock', x, z, 0.3 + R() * 0.5);
  }
  for (const [c, , hl] of CHUTES) for (let u = -1; u <= 1.001; u += hl > 2 ? 0.11 : 0.05) {  // travertine ledges along each cascade lip
    const side = Math.abs(u) > 0.55; if (!side && R() > 0.4) continue;
    const z = c - hl * (0.62 - R() * 0.38), x = centerX(z) + u * halfW(z);
    put('slab', x, z, 0.8 + R() * 0.6, waterLevel(z - 3) - (side ? 0.2 : 0.62));
  }
  const o = new THREE.Object3D();
  for (const [key, list] of buckets) {
    const kind = key.split(':')[0], item = kit[kind], blade = kind === 'reed' || kind === 'grass', n = list.length / 5;
    const m = new THREE.InstancedMesh(item.geometry, blade ? kit.bladeMaterial : kit.material, n);
    for (let i = 0; i < n; i++) { o.position.set(list[i * 5], list[i * 5 + 1] - (kind === 'slab' ? 0 : 0.12), list[i * 5 + 2]); o.scale.setScalar(list[i * 5 + 3]); o.rotation.y = list[i * 5 + 4]; o.updateMatrix(); m.setMatrixAt(i, o.matrix); }
    m.castShadow = kind !== 'grass'; m.receiveShadow = true; m.computeBoundingSphere(); scene.add(m);
  }
}

export function buildWorld(scene) {
  const sunDir = new THREE.Vector3(0.62, 0.55, 0.42).normalize(), fogColor = 0xd6e4ec;
  const hemi = new THREE.HemisphereLight(0xc4dcff, 0x8a7f5c, 1.35), sun = new THREE.DirectionalLight(0xffe6c0, 3.4);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.35;
  const sc = sun.shadow.camera; sc.left = sc.bottom = -85; sc.right = sc.top = 85; sc.near = 1; sc.far = 700;
  scene.add(hemi, sun, sun.target);
  scene.fog = new THREE.FogExp2(fogColor, 0.0005);

  const sky = new THREE.Mesh(new THREE.SphereGeometry(5200, 32, 16), new THREE.ShaderMaterial({
    uniforms: { sunDir: { value: sunDir }, horizon: { value: new THREE.Color(fogColor).convertLinearToSRGB() }, t: { value: 0 } }, side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: 'varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: SKY_FS }));
  sky.renderOrder = -2;
  const far = farScenery(scene, sky);
  terrain(scene);
  roadMesh(scene);
  const wu = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { t: { value: 0 }, sunDir: { value: sunDir }, rect: { value: new THREE.Vector4(X0, Z0, 1 / (X1 - X0), 1 / (Z1 - Z0)) }, tDepth: { value: null }, tNorm: { value: null } }]);
  wu.tDepth.value = depthTexture(); wu.tNorm.value = waterNormalTexture();
  waterMeshes(scene, wu);

  return {
    sunDir, lights: { hemi, sun },
    // water for another zone: same shader and clock, its own depth map (rect = x0, z0, 1/width, 1/depth)
    water: (rect, depthTex) => new THREE.ShaderMaterial({ uniforms: { ...wu, rect: { value: rect }, tDepth: { value: depthTex } }, vertexShader: WATER_VS, fragmentShader: WATER_FS, transparent: true, fog: true }),
    update(t, focus, camPos) {
      wu.t.value = t; sky.material.uniforms.t.value = t; far.position.set(camPos.x, 0, camPos.z);
      sun.target.position.copy(focus); sun.position.copy(focus).addScaledVector(sunDir, 300);
    },
  };
}
