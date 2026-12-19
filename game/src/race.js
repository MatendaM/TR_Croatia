// The Buk Run: a canoe race from the lake outlet down eight travertine cascades.
// Slalom gates sit on the safe side of each boulder; three club paddlers race you.
import * as THREE from 'three';
import { CHUTES, RACE, centerX, halfW, waterLevel, flowSpeed, riverRocks, clamp } from './world.js';
import { canoeModel } from './models.js';
import { animatePaddle } from './actors.js';

const MISS = 3;                                                   // seconds added for a missed gate
const fmt = s => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;
const PLACE = ['1st', '2nd', '3rd', '4th'];

function banner(text, color) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 128; const x = c.getContext('2d');
  x.fillStyle = color; x.fillRect(0, 0, 1024, 128); x.fillStyle = '#fff'; x.font = '700 84px Georgia, serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, 512, 68);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function createRace(scene, ui, game, kit) {
  const race = { state: 'idle', time: 0, penalty: 0, gateIdx: 0, missed: 0, gates: [], count: 0, best: null };
  try { race.best = JSON.parse(localStorage.getItem('kairos.bukrun.best')); } catch { /* no storage here */ }

  // ---------- course: one boulder and one gate in every pool ----------
  const poleGeo = new THREE.CylinderGeometry(0.09, 0.09, 3.4, 8).translate(0, 1.5, 0);
  const red = new THREE.MeshStandardMaterial({ color: 0xd8402c, roughness: 0.6 }), green = new THREE.MeshStandardMaterial({ color: 0x2f9a58, roughness: 0.6 }), white = new THREE.MeshStandardMaterial({ color: 0xf3f0e8, roughness: 0.6 });
  const marks = [];                                               // [z, side] of each boulder, for the rivals' line
  const zs = [985]; for (let i = 0; i < 8; i++) zs.push((CHUTES[i][0] + (i < 7 ? CHUTES[i + 1][0] : 2090)) / 2 + (i % 2 ? 14 : -10));
  zs.forEach((z, i) => {
    const side = i % 2 ? 1 : -1, w = halfW(z), cx = centerX(z), L = waterLevel(z);
    const rock = new THREE.Mesh(kit.rock.geometry, kit.material); rock.position.set(cx + side * 0.45 * w, L - 0.5, z); rock.scale.setScalar(3.1); rock.rotation.y = i * 1.7; rock.castShadow = true; scene.add(rock);
    riverRocks.push({ x: rock.position.x, z, r: 2.1 }); marks.push([z, side]);
    const gx = cx - side * 0.36 * w, g = { x: gx, z, half: 3.7, state: 0, poles: [] };
    for (const s of [1, -1]) {
      const p = new THREE.Mesh(poleGeo, s > 0 ? red : green); p.position.set(gx + s * g.half, L - 0.4, z); p.castShadow = true; scene.add(p);
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.5, 8), white); band.position.y = 2.1; p.add(band); g.poles.push(p);
    }
    race.gates.push(g);
  });
  const lineSide = z => clamp(marks.reduce((a, [mz, s]) => a + s * Math.exp(-(((z - mz) / 45) ** 2)), 0), -1, 1);

  for (const [z, text, color] of [[RACE.startZ, 'START  ·  BUK RUN', '#c8402f'], [RACE.finishZ, 'CILJ  ·  FINISH', '#1f6f9a']]) {
    const w = halfW(z) + 2, cx = centerX(z), L = waterLevel(z);
    for (const s of [1, -1]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 9, 8), white); p.position.set(cx + s * w, L + 3.5, z); p.castShadow = true; scene.add(p); }
    const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, w * 2, 5).rotateZ(Math.PI / 2), white); rope.position.set(cx, L + 7.6, z); scene.add(rope);
    const b = new THREE.Mesh(new THREE.PlaneGeometry(24, 3), new THREE.MeshBasicMaterial({ map: banner(text, color), side: THREE.DoubleSide })); b.position.set(cx, L + 6.1, z); b.rotation.y = Math.PI; scene.add(b);
  }
  {                                                               // buoy line above the great falls
    const z = RACE.barrierZ, n = 14, buoys = new THREE.InstancedMesh(new THREE.SphereGeometry(0.45, 10, 8), new THREE.MeshStandardMaterial({ color: 0xf08a24, roughness: 0.5 }), n), o = new THREE.Object3D();
    for (let i = 0; i < n; i++) { o.position.set(centerX(z) + (i / (n - 1) * 2 - 1) * (halfW(z) - 1), waterLevel(z) + 0.1, z); o.updateMatrix(); buoys.setMatrixAt(i, o.matrix); }
    scene.add(buoys);
  }

  // ---------- rivals ----------
  const rivals = [[0x2f7fb8, 4.0, 'Ante'], [0xe0b23a, 4.35, 'Mare'], [0x4a9a5a, 4.7, 'Šime']].map(([color, base, name], i) => {
    const m = canoeModel(color); m.group.rotation.order = 'YXZ'; m.rider.visible = true; m.paddle.visible = true; scene.add(m.group);
    return { ...m, name, base, lane: i - 1, z: 0, x: 0, done: null, stroke: i * 0.3, side: 1 };
  });
  const laneX = (r, z) => centerX(z) + (-lineSide(z) * 0.38 + r.lane * 0.17) * halfW(z);
  function placeRival(r, z, dt, t, moving) {
    r.z = z; r.x = laneX(r, z);
    const slope = (waterLevel(z + 1.5) - waterLevel(z - 1.5)) / 3;
    r.group.position.set(r.x, waterLevel(z) + Math.sin(t * 1.6 + r.lane) * 0.04, z);
    r.group.rotation.set(-Math.atan(slope), Math.atan2(laneX(r, z + 2) - laneX(r, z - 2), 4), 0);
    r.stroke += dt; if (r.stroke > 0.8) { r.stroke = 0; r.side = -r.side; }
    animatePaddle(r.paddle, moving && r.stroke < 0.42, r.side, r.stroke / 0.42, dt);
  }
  const lineUp = () => rivals.forEach(r => { r.done = null; placeRival(r, RACE.startZ - 4, 0, 0, false); });
  lineUp();

  const canoe = () => (game.ride && game.ride.type === 'canoe' ? game.ride : null);
  function reset() {
    race.state = 'idle'; game.freeze = false; ui.raceHud(null); ui.countdown(''); lineUp();
    for (const g of race.gates) { g.state = 0; g.poles.forEach(p => p.scale.setScalar(1)); }
  }
  function start() {
    const v = canoe(); if (!v) return;
    reset();
    Object.assign(v, { x: centerX(RACE.startZ - 4) + 0.62 * halfW(RACE.startZ - 4), z: RACE.startZ - 4, heading: 0, speed: 0, stamina: 1, tired: false });
    Object.assign(race, { state: 'count', count: 3.6, time: 0, penalty: 0, gateIdx: 0, missed: 0 });
    game.freeze = true; game.cam.yaw = 0; game.cam.idle = 9;
    ui.say(['Kanu Klub Krka: eight cascades, nine gates. Red pole on your left, green on your right. Shift is a power stroke.']);
  }
  race.backToLake = () => { const v = canoe(); reset(); if (v) Object.assign(v, { x: 3, z: 888.6, heading: Math.PI / 2, speed: 0 }); };
  race.start = start;
  race.stay = reset;                                              // leave the canoe where it finished

  race.interaction = () => {
    const v = canoe();
    if (race.state === 'idle' && v && v.z > RACE.startZ - 60 && v.z < RACE.startZ + 6) return { label: 'Start the Buk Run', run: start };
    return null;
  };

  race.update = (dt, t) => {
    const v = canoe();
    if (race.state !== 'idle' && !v) { reset(); return; }                       // the paddler left the canoe
    if (race.state === 'idle') { rivals.forEach(r => placeRival(r, r.z, dt, t, false)); return; }
    if (race.state === 'count') {
      race.count -= dt; v.z = RACE.startZ - 4; v.x = centerX(v.z) + 0.62 * halfW(v.z); v.speed = 0;      // hold on the line
      ui.countdown(race.count > 0.6 ? String(Math.ceil(race.count - 0.6)) : 'GO!');
      rivals.forEach(r => placeRival(r, r.z, dt, t, false));
      if (race.count <= 0.6) { race.state = 'run'; game.freeze = false; }
      return;
    }
    if (race.state === 'run') { race.time += dt; if (race.time > 1) ui.countdown(''); }
    for (const r of rivals) {
      if (r.done !== null && r.z > RACE.finishZ + 14 + r.lane * 5) { placeRival(r, r.z, dt, t, false); continue; }
      const sp = r.base * (0.93 + 0.14 * Math.sin(t * 0.31 + r.lane * 2)) + flowSpeed(r.z);
      placeRival(r, r.z + sp * dt, dt, t, true);
      if (r.done === null && r.z >= RACE.finishZ) r.done = race.time;
    }
    if (race.state !== 'run') return;
    const g = race.gates[race.gateIdx];
    if (g && v.z >= g.z) {
      const hit = Math.abs(v.x - g.x) < g.half; g.state = hit ? 1 : -1; race.gateIdx++;
      if (!hit) { race.penalty += MISS; race.missed++; ui.flash(`Missed gate  +${MISS} s`); } else ui.flash('Gate!');
      g.poles.forEach(p => p.scale.set(1, hit ? 0.55 : 1, 1));
    }
    const ahead = rivals.filter(r => r.done !== null || r.z > v.z).length;
    ui.raceHud({ time: fmt(race.time + race.penalty), place: PLACE[ahead], gates: `${race.gateIdx - race.missed}/${race.gates.length}`, stamina: v.stamina, tired: v.tired });
    if (v.z >= RACE.finishZ) {
      const total = race.time + race.penalty, place = rivals.filter(r => r.done !== null && r.done < total).length;
      const record = !race.best || total < race.best; if (record) { race.best = total; try { localStorage.setItem('kairos.bukrun.best', JSON.stringify(total)); } catch { /* fine */ } }
      race.state = 'done'; ui.raceHud(null);
      ui.results({ place: PLACE[place], medal: ['Gold', 'Silver', 'Bronze', 'No medal'][place], time: fmt(total), raw: fmt(race.time), missed: race.missed, penalty: race.penalty, best: fmt(race.best), record,
        board: [...rivals.map(r => [r.name, r.done ?? race.time + (RACE.finishZ - r.z) / (r.base + 1)]), ['Nika (you)', total]].sort((a, b) => a[1] - b[1]).map(([n, s]) => [n, fmt(s)]) },
        start, race.backToLake, race.stay);
      game.onRaceFinished?.(place);
    }
  };
  return race;
}
