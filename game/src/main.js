// Boot, input, camera, HUD and the main loop.
import * as THREE from 'three';
import { buildWorld, scatterFlora, paintMap, heightAt, waterLevel, insideBuilding, X0, Z0, CELL, mapCanvas, START, QUAY, CLUB, BUK, CHUTES, clamp, shoreDist, deckAt, zoneAt } from './world.js';
import { makePlayer, updatePlayer, makeVehicle, updateVehicle, setOccupied, exitSpot } from './actors.js';
import { buildMonastery, buildVillage, buildJetty, buildCanoeClub } from './buildings.js';
import { floraKit } from './flora.js';
import { createMission, GLYPHS, ANSWER } from './mission.js';
import { createRace } from './race.js';
import { createBuk } from './buk.js';
import { createAudio } from './audio.js';
import { createSplit, signpost, SPLIT } from './split.js';

const $ = id => document.getElementById(id);
const canvas = $('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(58, 1, 0.3, 14000);
const world = buildWorld(scene);
const footprints = [buildMonastery(scene), buildVillage(scene), buildJetty(scene, -286, -262, QUAY.z, 0.55),
  buildJetty(scene, CLUB.jetty.x0, CLUB.jetty.x1, CLUB.jetty.z, 0.55), buildCanoeClub(scene, CLUB.x, CLUB.z)].flat().filter(Boolean);
const buk = createBuk(scene); footprints.push(...buk.footprints);
paintMap(footprints);
const kit = floraKit();
scatterFlora(scene, kit, footprints);
const split = createSplit(scene, world, kit);

// ---------- actors ----------
const player = makePlayer(); scene.add(player.group);
Object.assign(player, { x: START.x + 1, z: START.z - 4, facing: 1.95 }); player.y = heightAt(player.x, player.z);
const vehicles = {
  car: makeVehicle(scene, 'car', START.x + 20.5, START.z - 2.5, 1.95),
  moto: makeVehicle(scene, 'moto', START.x + 6.5, START.z - 8, 1.95),
  canoe: makeVehicle(scene, 'canoe', -263, QUAY.z + 3.2, Math.PI / 2),
  boat: makeVehicle(scene, 'boat', -95, 12.7, -Math.PI / 2),
  raceCanoe: makeVehicle(scene, 'canoe', 3, CLUB.jetty.z + 2.6, Math.PI / 2, 0xd9482b),
  splitCar: makeVehicle(scene, 'car', split.car.x, split.car.z, Math.PI),
  splitMoto: makeVehicle(scene, 'moto', split.moto.x, split.moto.z, Math.PI),
  splitBoat: makeVehicle(scene, 'boat', split.boat.x, split.boat.z, Math.PI / 2),
};
vehicles.boat.locked = true;
let started = false, modal = false;
const cam = { yaw: 1.95, pitch: 0.3, idle: 9 };
const game = { vehicles, player, cam, buk, split, ride: null, freeze: false };
const audio = createAudio(); game.audio = audio; game.sfx = (name, opts) => audio.play(name, opts);
window.__game = game;                     // handle for testing from the console

// ---------- HUD ----------
const ui = {
  objective: text => { if (started && $('objText').textContent !== text) audio.play('objective'); $('objText').textContent = text; },
  title: text => { $('objTitle').textContent = text; },
  letters: list => { $('letters').textContent = list.join('   '); },
  queue: [], until: 0, flashUntil: 0,
  say(lines) { this.queue = [...lines]; this.until = 0; },      // a new line replaces what was still waiting
  tick(now) {
    if (this.flashUntil && now > this.flashUntil) { $('flash').hidden = true; this.flashUntil = 0; }
    if (now < this.until) return;
    const line = this.queue.shift(), el = $('sub');
    if (line) { el.textContent = line; el.hidden = false; this.until = now + Math.max(3.8, line.length * 0.06); } else el.hidden = true;
  },
  flash(text) { audio.play(text.startsWith('Missed') ? 'miss' : 'gate'); $('flash').textContent = text; $('flash').hidden = false; this.flashUntil = time + 1.3; },
  countdown(text) {
    if (text !== this.lastCount) { this.lastCount = text; if (text) audio.play(text === 'GO!' ? 'go' : 'beep'); }
    $('count').textContent = text; $('count').hidden = !text;
  },
  raceHud(d) {
    $('race').hidden = !d; if (!d) return;
    $('rTime').textContent = d.time; $('rPlace').textContent = d.place; $('rGates').textContent = d.gates;
  },
  results(d, again, back, stay) {
    modal = true; document.exitPointerLock?.(); $('results').hidden = false;
    audio.play('finish'); if (d.medal !== 'No medal') audio.music('fanfare');
    $('resTitle').textContent = `${d.place} place · ${d.medal}`;
    $('resLine').textContent = `Time ${d.time}` + (d.missed ? ` (paddled ${d.raw}, ${d.missed} missed gate${d.missed > 1 ? 's' : ''} +${d.penalty} s)` : ', every gate clean') + `. Best ${d.best}${d.record ? ', a new record' : ''}.`;
    $('resBoard').innerHTML = d.board.map(([n, t], i) => `<span>${i + 1}.</span><span>${n}</span><span>${t}</span>`).join('');
    const close = fn => () => { $('results').hidden = true; modal = false; fn(); };
    $('resAgain').onclick = close(again); $('resBack').onclick = close(back); $('resStay').onclick = close(stay);
  },
  puzzle(onSolve) {
    modal = true; document.exitPointerLock?.(); $('puzzle').hidden = false; $('puzzleMsg').textContent = '';
    $('known').textContent = mission.letters.join('   ');
    const rings = [...document.querySelectorAll('.ring')];
    $('tryLock').onclick = () => {
      if (rings.map(r => r.textContent).join('') === ANSWER) { $('puzzle').hidden = true; modal = false; audio.play('success'); onSolve(); }
      else { audio.play('jam'); $('puzzleMsg').textContent = 'The rings do not move.'; }
    };
    $('leaveLock').onclick = () => { $('puzzle').hidden = true; modal = false; };
  },
};
document.querySelectorAll('.ring').forEach(r => { r.textContent = GLYPHS[0]; r.onclick = () => { audio.play('click'); r.textContent = GLYPHS[(GLYPHS.indexOf(r.textContent) + 1) % GLYPHS.length]; }; });
const mission = createMission(scene, ui, game);
const race = createRace(scene, ui, game, kit);
game.mission = mission; game.race = race; game.onRaceFinished = () => mission.raceFinished();

function begin(mode) {
  started = true; $('start').hidden = true; $('hud').hidden = false;
  audio.unlock(); audio.music('theme');
  if (mode !== 'mission') Object.assign(vehicles.boat, { x: -263, z: QUAY.z - 3.4, heading: Math.PI / 2 });
  if (mode === 'race') { Object.assign(player, { x: 1, z: CLUB.jetty.z, y: 0.55, facing: 1.57 }); cam.yaw = 1.2; }
  if (mode === 'buk') { Object.assign(player, { ...buk.start, facing: 0 }); cam.yaw = -0.5; }
  if (mode === 'split') travel('split', true);
  mission.start(mode);
}
$('btnMission').onclick = () => begin('mission');
$('btnFree').onclick = () => begin('free');
$('btnRace').onclick = () => begin('race');
$('btnBuk').onclick = () => begin('buk');
$('btnSplit').onclick = () => begin('split');

// ---------- travel between zones ----------
const spots = [
  { x: START.x + 7, z: START.z + 9, y: heightAt(START.x + 7, START.z + 9), to: 'split', label: 'Travel to Split', text: 'Split  ⟶', face: 2 },
  { x: buk.view.x + 2.6, z: buk.view.z, y: buk.view.y, to: 'split', label: 'Travel to Split', text: 'Split  ⟶', face: -Math.PI / 2 },
  { x: split.sign.x, z: split.sign.z, to: 'krka', label: 'Travel back to the Krka' },
];
for (const s of spots) if (s.text) signpost(scene, s.x, s.y, s.z, s.text, s.face);
function travel(to, quick) {
  const arrive = () => {
    if (to === 'split') { Object.assign(player, { x: split.arrival.x, z: split.arrival.z, y: SPLIT.gy, vy: 0, facing: Math.PI }); cam.yaw = Math.PI; }
    else { Object.assign(player, { x: START.x + 1, z: START.z - 4, vy: 0, facing: 1.95 }); player.y = heightAt(player.x, player.z); cam.yaw = 1.95; }
    cam.pitch = 0.25; first = true; mission.arrived(to);
  };
  if (quick) return arrive();
  modal = true; $('fade').textContent = to === 'split' ? 'Split' : 'Krka'; $('fade').classList.add('on');
  setTimeout(() => { arrive(); $('fade').classList.remove('on'); modal = false; }, 1000);
}

// ---------- input ----------
const keys = new Set(); let act = null, act2 = null;
const down = (...c) => c.some(k => keys.has(k));
addEventListener('keydown', e => {
  if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
  if (!e.repeat && started && !modal) { if (e.code === 'KeyE' && act) act.run(); if (e.code === 'KeyR' && act2) act2.run(); }
  if (!e.repeat && e.code === 'KeyM') { audio.setMuted(!audio.muted); $('muted').hidden = !audio.muted; }
  keys.add(e.code);
});
addEventListener('keyup', e => keys.delete(e.code));
addEventListener('blur', () => keys.clear());
let dragging = false;
canvas.addEventListener('mousedown', () => { dragging = true; if (started && !modal) { try { canvas.requestPointerLock?.()?.catch?.(() => {}); } catch { /* frame may refuse */ } } });
addEventListener('mouseup', () => { dragging = false; });
addEventListener('mousemove', e => {
  if (!(dragging || document.pointerLockElement === canvas) || modal) return;
  cam.yaw -= e.movementX * 0.0032; cam.pitch = clamp(cam.pitch + e.movementY * 0.0025, -0.15, 1.2); cam.idle = 0;
});
function input() {
  return { fwd: down('KeyW', 'ArrowUp'), back: down('KeyS', 'ArrowDown'), left: down('KeyA', 'ArrowLeft'), right: down('KeyD', 'ArrowRight'),
    boost: down('ShiftLeft', 'ShiftRight'), jump: down('Space') };
}

// ---------- getting in and out ----------
function findAction() {
  const ride = game.ride;
  if (ride) return { label: 'Get out', run() {
    const s = exitSpot(ride); Object.assign(player, { x: s.x, z: s.z, y: s.y, vy: 0, facing: ride.heading, grounded: true });
    setOccupied(ride, false); game.ride = null; player.group.visible = true; audio.play(ride.spec.land ? 'door' : 'swim'); } };
  const m = mission.interaction(player); if (m) return m;
  for (const s of spots) if (Math.hypot(s.x - player.x, s.z - player.z) < 3.6)
    return mission.step < 0 || mission.step >= 9 ? { label: s.label, run: () => travel(s.to) } : { label: 'The road to Split can wait until this is finished', run() {}, passive: true };
  let best = null, bd = 4.6;
  for (const v of Object.values(vehicles)) { const d = Math.hypot(v.x - player.x, v.z - player.z); if (d < bd) { bd = d; best = v; } }
  if (!best) return null;
  if (best.locked) return { label: "Fra Luka's pasara. Finish the library first", run() {}, passive: true };
  return { label: best.spec.label, run() { game.ride = best; setOccupied(best, true); player.group.visible = false; cam.idle = 9; audio.play(best.spec.land ? 'door' : 'swim'); } };
}

// ---------- minimap ----------
const mctx = $('map').getContext('2d'), MW = 176, SPAN = 280;
function drawMap(p, heading) {
  const zm = zoneAt(p.x)?.map ?? { canvas: mapCanvas, x0: X0, z0: Z0, cell: CELL };
  const R = SPAN / zm.cell, px = (p.x - zm.x0) / zm.cell, pz = (p.z - zm.z0) / zm.cell;
  mctx.fillStyle = '#c3cba6'; mctx.fillRect(0, 0, MW, MW);
  mctx.drawImage(zm.canvas, px - R, pz - R, 2 * R, 2 * R, 0, 0, MW, MW);
  const at = (x, z) => { let dx = (x - p.x) / SPAN, dz = (z - p.z) / SPAN; const l = Math.hypot(dx, dz); if (l > 0.92) { dx *= 0.92 / l; dz *= 0.92 / l; } return [MW / 2 + dx * MW / 2, MW / 2 + dz * MW / 2]; };
  for (const v of Object.values(vehicles)) if (v !== game.ride && Math.abs(v.x - p.x) < 1500) { const [x, y] = at(v.x, v.z); mctx.fillStyle = v.spec.land ? '#222' : '#fff'; mctx.fillRect(x - 2.5, y - 2.5, 5, 5); }
  const targets = race.state === 'run' ? race.gates.slice(race.gateIdx, race.gateIdx + 1) : mission.targets;
  for (const t of targets) { const [x, y] = at(t.x, t.z); mctx.fillStyle = '#ffc65a'; mctx.strokeStyle = '#5a3a00'; mctx.lineWidth = 1; mctx.beginPath(); mctx.moveTo(x, y - 6); mctx.lineTo(x + 5, y); mctx.lineTo(x, y + 6); mctx.lineTo(x - 5, y); mctx.closePath(); mctx.fill(); mctx.stroke(); }
  mctx.save(); mctx.translate(MW / 2, MW / 2); mctx.rotate(-heading);
  mctx.fillStyle = '#c8402f'; mctx.strokeStyle = '#fff'; mctx.lineWidth = 1.5; mctx.beginPath(); mctx.moveTo(0, 8); mctx.lineTo(5.5, -6); mctx.lineTo(0, -3); mctx.lineTo(-5.5, -6); mctx.closePath(); mctx.fill(); mctx.stroke(); mctx.restore();
}

// ---------- sound: what you hear depends on where you are and what you ride ----------
const snd = { step: 0, stroke: 0, bump: 0, rapids: 0 };
function sound(dt, ride, p, inp) {
  if (!ride) {
    const st = Math.floor(player.phase / Math.PI);
    if (st !== snd.step) { snd.step = st; if (player.swimming) audio.play('swim'); else if (player.grounded && player.swing > 0.3) audio.play(deckAt(player.x, player.z) !== null ? 'stepWood' : 'step'); }
  } else {
    if (ride.type === 'canoe' && ride.stroke < 0.1 && snd.stroke > 0.5 && inp.fwd) audio.play('paddle');
    if (ride.bumped > snd.bump + 0.05) audio.play('bump');
    snd.stroke = ride.stroke; snd.bump = ride.bumped;
  }
  const sd = Math.max(0, shoreDist(p.x, p.z)), near = clamp(1 - sd / 45, 0, 1), end = BUK.top + BUK.step * BUK.n, open = 1 - 0.9 * split.cellars.dark;   // stone overhead shuts the town out
  let rush = p.z > 960 && p.z < BUK.top ? 0.2 : 0;                    // the river always murmurs; each cascade roars as you near it
  for (let i = 0; i < 8; i++) rush = Math.max(rush, 1 - Math.abs(p.z - CHUTES[i][0]) / 60);
  snd.rapids += (rush * near - snd.rapids) * Math.min(1, dt * 2);
  const falls = clamp(1 - Math.max(0, BUK.top - p.z, p.z - end) / 220, 0, 1) ** 2 * clamp(1 - sd / 160, 0, 1);
  audio.update(dt, { mode: ride ? ride.type : 'foot', speed: ride ? Math.abs(ride.speed) : 0, throttle: inp.fwd ? 1 : 0,
    water: near * (1 - 0.5 * snd.rapids) * (1 - 0.6 * falls) * open, rapids: snd.rapids, falls, nature: (1 - 0.75 * falls) * (1 - 0.5 * snd.rapids) * (ride && ride.spec.land ? 0.5 : 1) * open });
}

// ---------- loop ----------
const clock = new THREE.Clock(), focus = new THREE.Vector3(), want = new THREE.Vector3();
let time = 0, first = true;
function resize() { const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
addEventListener('resize', resize); resize();

function frame() {
  const dt = Math.min(clock.getDelta(), 0.05);
  let inp = {};
  for (let s = 0; s < (game.speed || 1); s++) {            // game.speed > 1 fast-forwards, for testing
    time += dt;
    inp = started && !modal && !game.freeze ? input() : {};
    if (game.ride) updateVehicle(game.ride, dt, inp, time); else updatePlayer(player, dt, inp, cam.yaw);
    for (const v of Object.values(vehicles)) if (v !== game.ride) updateVehicle(v, dt, {}, time);
    if (started) race.update(dt, time);
    buk.update(dt, time);
  }
  const ride = game.ride, p = ride || player, heading = ride ? ride.heading : player.facing;
  if (started) sound(dt, ride, p, inp);
  split.update(p.x, p, dt * (game.speed || 1), time, cam.yaw);

  if (started) {
    mission.update(p, !ride); ui.tick(time);
    act = modal ? null : findAction(); act2 = modal ? null : race.interaction();
    $('prompt').hidden = !(act || act2);
    $('prompt').innerHTML = [act && (act.passive ? act.label : `<b>E</b> ${act.label}`), act2 && `<b>R</b> ${act2.label}`].filter(Boolean).join(' &nbsp; ');
    $('obj').hidden = race.state !== 'idle';
    $('speed').hidden = !ride; if (ride) $('speedText').textContent = `${Math.round(Math.abs(ride.speed) * 3.6)} km/h`;
    const canoe = ride && ride.type === 'canoe';
    $('stam').hidden = !canoe; if (canoe) { $('stamFill').style.width = `${ride.stamina * 100}%`; $('stamFill').style.background = ride.tired ? '#c8402f' : '#ffc65a'; }
    const t = mission.targets[0];
    $('dist').textContent = t && race.state === 'idle' ? `${Math.round(Math.hypot(t.x - p.x, t.z - p.z))} m` : '';
    drawMap(p, heading);
  }

  // third-person camera: mouse orbits; in a vehicle it swings back behind after a moment
  if (down('KeyZ')) { cam.yaw += dt * 1.8; cam.idle = 0; } if (down('KeyC')) { cam.yaw -= dt * 1.8; cam.idle = 0; }
  cam.idle += dt;
  if (!started) cam.yaw += dt * 0.05;
  else if (ride && cam.idle > 1.2 && Math.abs(ride.speed) > 1) cam.yaw += Math.atan2(Math.sin(ride.heading - cam.yaw), Math.cos(ride.heading - cam.yaw)) * Math.min(1, dt * 2.5);
  const dist = ride ? ride.spec.cam : 6.2, cp = Math.cos(cam.pitch);
  focus.set(p.x, p.y + (ride ? 1.3 : 1.5), p.z);
  want.set(focus.x - Math.sin(cam.yaw) * cp * dist, focus.y + Math.sin(cam.pitch) * dist, focus.z - Math.cos(cam.yaw) * cp * dist);
  for (let s = 0.15; s <= 1.001; s += 0.085) {             // stop the camera in front of a wall
    const x = focus.x + (want.x - focus.x) * s, z = focus.z + (want.z - focus.z) * s;
    if (insideBuilding(x, z, 0.5)) { want.lerpVectors(focus, want, Math.max(0.1, s - 0.12)); break; }
  }
  want.y = Math.max(want.y, heightAt(want.x, want.z) + 0.6, waterLevel(want.z) + 0.5);
  const roof = split.cellars.ceiling(p.x, p.z); if (roof !== null) want.y = Math.min(want.y, roof);
  if (first) { camera.position.copy(want); first = false; } else camera.position.lerp(want, 1 - Math.exp(-dt * 9));
  camera.lookAt(focus);
  world.update(time, focus, camera.position);
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
frame();
