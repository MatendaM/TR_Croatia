// How the hero and the vehicles move. Their looks live in models.js.
// Forward is local +Z; heading h means forward = (sin h, cos h).
import { heightAt, roadDist, collide, deckAt, clamp, inBounds, waterLevel, depthAt, flowSpeed, centerX, riverRocks, RACE } from './world.js';
import { heroModel, carModel, motoModel, boatModel, canoeModel } from './models.js';

const lerpAngle = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;
const bend = z => (centerX(z + 1) - centerX(z - 1)) / 2;          // sideways drift of the channel per metre downstream

// ---------- hero ----------
export function makePlayer() {
  const m = heroModel(); m.group.rotation.order = 'YXZ';
  return { ...m, x: 0, y: 0, z: 0, vy: 0, facing: 0, phase: 0, swing: 0, swimming: false, grounded: true };
}

export function updatePlayer(p, dt, inp, camYaw) {
  const mx = (inp.right ? 1 : 0) - (inp.left ? 1 : 0), mz = (inp.fwd ? 1 : 0) - (inp.back ? 1 : 0);
  const deck = deckAt(p.x, p.z), onDeck = deck !== null && p.y >= deck - 0.7;
  const raw = heightAt(p.x, p.z), ground = onDeck ? Math.max(raw, deck) : raw, lvl = waterLevel(p.z);
  p.swimming = !onDeck && lvl - raw > 1.25;
  let speed = 0, nx = p.x, nz = p.z;
  if (mx || mz) {
    const fx = Math.sin(camYaw), fz = Math.cos(camYaw);
    let dx = fx * mz - fz * mx, dz = fz * mz + fx * mx; const l = Math.hypot(dx, dz); dx /= l; dz /= l;
    speed = p.swimming ? (inp.boost ? 3.2 : 2.1) : (inp.boost ? 7.5 : 3.6) * (lvl - ground > 0.4 ? 0.6 : 1);
    nx += dx * speed * dt; nz += dz * speed * dt;
    p.facing = lerpAngle(p.facing, Math.atan2(dx, dz), Math.min(1, dt * 12));
  }
  if (p.swimming) { const f = flowSpeed(p.z) * 0.9; nz += f * dt; nx += bend(p.z) * f * dt; }     // the river carries a swimmer
  if (nx !== p.x || nz !== p.z) { const [cx, cz] = collide(nx, nz, 0.4); if (inBounds(cx, cz, 12)) { p.x = cx; p.z = cz; } }
  if (p.swimming) { p.y += (lvl - 0.45 - p.y) * Math.min(1, dt * 6); p.vy = 0; p.grounded = false; }
  else {
    if (p.grounded && inp.jump) { p.vy = 6; p.grounded = false; }
    if (!p.grounded || p.y > ground + 0.5) {
      p.vy -= 18 * dt; p.y += p.vy * dt;
      if (p.y <= ground) { p.y = ground; p.vy = 0; p.grounded = true; } else p.grounded = false;
    } else { p.y += (ground - p.y) * Math.min(1, dt * 18); p.grounded = true; }
  }
  p.phase += (speed || (p.swimming ? 1 : 0)) * dt * 2.3;
  p.swing += ((speed ? 1 : 0) - p.swing) * Math.min(1, dt * 10);
  const s = Math.sin(p.phase) * 0.75 * (p.swimming ? 0.6 : p.swing);
  p.legL.rotation.x = s; p.legR.rotation.x = -s;
  p.armL.rotation.x = p.swimming ? -2.6 + s : -s; p.armR.rotation.x = p.swimming ? -2.6 - s : s;
  const g = p.group; g.position.set(p.x, p.y, p.z); g.rotation.y = p.facing;
  g.rotation.x += ((p.swimming ? 1.2 : 0) - g.rotation.x) * Math.min(1, dt * 8);
}

// ---------- vehicles ----------
const SPECS = {
  car:   { label: 'Drive the car', land: true, max: 27, accel: 7.5, brake: 18, rev: 7, turn: 1.9, drag: 2.2, offroad: 0.55, wb: 2.5, track: 1.5, cam: 9.5, rad: 1.5 },
  moto:  { label: 'Ride the motorcycle', land: true, max: 34, accel: 11, brake: 20, rev: 3, turn: 2.2, drag: 2, offroad: 0.75, wb: 1.4, track: 0.7, cam: 7.5, rad: 0.9 },
  boat:  { label: 'Take the pasara', land: false, max: 13, accel: 5, turn: 1.1, cam: 11, draft: 0.8 },
  canoe: { label: 'Paddle the canoe', land: false, max: 6.2, turn: 1.05, cam: 8, draft: 0.3 },
};
const BUILD = { car: carModel, moto: motoModel, boat: boatModel, canoe: canoeModel };

export function makeVehicle(scene, type, x, z, heading, color) {
  const m = BUILD[type](color);
  const v = { type, spec: SPECS[type], group: m.group, wheels: m.wheels || [], rider: m.rider, paddle: m.paddle,
    x, z, y: 0, heading, speed: 0, steer: 0, pitch: 0, roll: 0, occupied: false, locked: false, stroke: 0.5, side: 1, stamina: 1, tired: false, bumped: 0 };
  v.group.rotation.order = 'YXZ'; scene.add(v.group);
  if (v.rider) v.rider.visible = false;
  if (v.paddle) v.paddle.visible = false;
  updateVehicle(v, 0, {}, 0);
  return v;
}

export function setOccupied(v, on) {
  v.occupied = on; if (!on) v.speed = 0;
  if (v.rider) v.rider.visible = on;
  if (v.paddle) v.paddle.visible = on;
}

// Paddle pose shared by the player's canoe and the rival canoes.
export function animatePaddle(paddle, pulling, side, a, dt) {
  const k = Math.min(1, dt * 12);
  paddle.rotation.z += ((pulling ? -side * 0.6 : 0) - paddle.rotation.z) * k;
  paddle.rotation.y += ((pulling ? side * (0.5 - a) : 0) - paddle.rotation.y) * k;
}

export function updateVehicle(v, dt, inp, t) {
  const S = v.spec, k = dt ? Math.min(1, dt * 10) : 1;
  const steer = v.occupied ? (inp.left ? 1 : 0) - (inp.right ? 1 : 0) : 0, thr = v.occupied ? (inp.fwd ? 1 : 0) - (inp.back ? 1 : 0) : 0;
  v.steer += (steer - v.steer) * Math.min(1, dt * 8);
  const sn = Math.sin(v.heading), cs = Math.cos(v.heading);
  let lean = 0;
  if (S.land) {
    if (v.occupied) {
      if (thr > 0) v.speed += S.accel * dt * (v.speed < 0 ? 2.5 : 1);
      else if (thr < 0) v.speed -= (v.speed > 0.5 ? S.brake : S.accel * 0.6) * dt;
      else v.speed -= Math.sign(v.speed) * Math.min(Math.abs(v.speed), S.drag * dt);
      if (inp.jump) v.speed -= Math.sign(v.speed) * Math.min(Math.abs(v.speed), S.brake * 1.3 * dt);
      v.speed += 9.8 * Math.sin(v.pitch) * dt * 0.45;                    // pitch < 0 when climbing
      const max = S.max * (roadDist(v.x, v.z) > 6 ? S.offroad : 1);
      if (v.speed > max) v.speed -= Math.min(v.speed - max, 14 * dt);
      if (v.speed < -S.rev) v.speed = -S.rev;
      v.heading += v.steer * S.turn * clamp(v.speed / 7, -1, 1) * (1 - 0.5 * Math.min(Math.abs(v.speed) / S.max, 1)) * dt;
      const nx = v.x + sn * v.speed * dt, nz = v.z + cs * v.speed * dt;
      if (depthAt(nx, nz) > 0.5 || !inBounds(nx, nz, 15)) v.speed *= -0.2;
      else { const [cx, cz, hit] = collide(nx, nz, S.rad); v.x = cx; v.z = cz; if (hit) v.speed *= 0.5; }
    }
    const hf = heightAt(v.x + sn * S.wb / 2, v.z + cs * S.wb / 2), hb = heightAt(v.x - sn * S.wb / 2, v.z - cs * S.wb / 2);
    const hl = heightAt(v.x + cs * S.track / 2, v.z - sn * S.track / 2), hr = heightAt(v.x - cs * S.track / 2, v.z + sn * S.track / 2);
    v.y += ((hf + hb) / 2 - v.y) * k;
    v.pitch += (-Math.atan2(hf - hb, S.wb) - v.pitch) * k; v.roll += (Math.atan2(hl - hr, S.track) - v.roll) * k;
    for (const w of v.wheels) w.rotation.x += v.speed * dt / 0.33;
    if (v.type === 'moto') lean = -v.steer * Math.min(Math.abs(v.speed) / 18, 1) * 0.45;
  } else {
    let pulling = false;
    if (v.occupied) {
      if (v.type === 'boat') {
        v.speed = clamp(v.speed + thr * S.accel * dt - v.speed * 0.45 * dt, -3, S.max);
        v.heading += v.steer * S.turn * clamp(v.speed / 4, -1, 1) * dt;
      } else {
        const sprint = inp.boost && inp.fwd && !v.tired;                 // power strokes drain stamina
        v.stamina = clamp(v.stamina + (sprint ? -dt / 6 : dt / 9), 0, 1);
        if (v.stamina <= 0) v.tired = true; else if (v.stamina > 0.3) v.tired = false;
        if (inp.fwd) {
          v.stroke += dt * (sprint ? 1.35 : 1);
          if (v.stroke > 0.85) { v.stroke = 0; v.side = -v.side; }
          pulling = v.stroke < 0.45;
          if (pulling) v.speed += (sprint ? 5.4 : 3.6) * dt;
        } else v.stroke = 0.5;
        if (inp.back) v.speed -= 2.6 * dt;
        v.speed = clamp(v.speed - v.speed * (0.42 + 0.2 * Math.abs(steer)) * dt, -1.6, S.max);
        v.heading += v.steer * S.turn * (0.45 + 0.55 * Math.min(Math.abs(v.speed) / 2, 1)) * dt;
      }
      const f = flowSpeed(v.z);                                          // the current pushes downstream along the channel
      let nx = v.x + (sn * v.speed + bend(v.z) * f) * dt, nz = v.z + (cs * v.speed + f) * dt;
      const [rx, rz, hit] = collide(nx, nz, 0.9, riverRocks); nx = rx; nz = rz;
      if (hit) { v.speed = Math.min(v.speed, 1.2); v.bumped = 0.4; }
      const ok = (x, z) => depthAt(x, z) >= S.draft && inBounds(x, z, 15) && z < RACE.barrierZ - 3;
      if (ok(nx, nz)) { v.x = nx; v.z = nz; }
      else { v.speed *= 1 - Math.min(1, dt * 6); if (ok(v.x, nz)) v.z = nz; else if (ok(nx, v.z)) v.x = nx; }   // slide along the bank
    }
    v.bumped = Math.max(0, v.bumped - dt);
    const slope = (waterLevel(v.z + cs * 1.5) - waterLevel(v.z - cs * 1.5)) / 3;
    v.y = waterLevel(v.z) + Math.sin(t * 1.6 + v.x) * 0.04;
    v.pitch += (-Math.atan(slope) + Math.sin(t * 1.3 + v.z) * 0.015 - v.speed * 0.006 - v.pitch) * k;
    v.roll = Math.sin(t * 1.1 + v.x) * 0.02 + Math.sin(v.bumped * 30) * v.bumped * 0.4; lean = -v.steer * 0.08 * Math.min(Math.abs(v.speed) / 5, 1);
    if (v.paddle) animatePaddle(v.paddle, pulling, v.side, v.stroke / 0.45, dt);
  }
  v.group.position.set(v.x, v.y, v.z);
  v.group.rotation.set(v.pitch, v.heading, v.roll + lean);
}

// Where the hero stands after getting out: dry land or a jetty if any is close, else in the water beside the vessel.
export function exitSpot(v) {
  for (let r = 1.8; r <= 9; r += 0.9) for (let i = 0; i < 16; i++) {
    const a = v.heading + Math.PI / 2 + i * Math.PI / 8, x = v.x + Math.sin(a) * r, z = v.z + Math.cos(a) * r, d = deckAt(x, z);
    if (d !== null) return { x, z, y: d };
    if (depthAt(x, z) < (v.spec.land ? 0.3 : 0.9) && !collide(x, z, 0.4)[2]) return { x, z, y: heightAt(x, z) };
  }
  return { x: v.x + Math.cos(v.heading) * 1.6, z: v.z - Math.sin(v.heading) * 1.6, y: waterLevel(v.z) - 0.45 };
}
