// The Porphyry Circle's field agent and his speedboat: one short scripted beat on the way out of the cellars.
// No physics and no contact: he watches from the Bronze Gate end of the passage, leaves, and the boat runs for the open sea.
// u = east, v = south of the Split origin, like palace.js and riva.js.
import { rivalModel, speedboatModel } from './models.js';

const PATH = [[0, 15], [0, 30], [5, 46], [7, 56], [8, 65.2]];              // passage -> gate -> across the Riva -> quay edge
const BERTH = { u: 8, v: 70.8 };

export function createRival(root, ox, oz, gy) {
  const man = rivalModel(), boat = speedboatModel();
  man.group.rotation.order = boat.group.rotation.order = 'YXZ';
  man.group.visible = boat.group.visible = false; root.add(man.group, boat.group);
  const r = { state: 'idle', t: 0, seg: 1, x: 0, z: 0, h: Math.PI, speed: 0, phase: 0, go: false, bx: ox + BERTH.u, bz: oz + BERTH.v, bh: 0, bs: 0, away: 0 };
  const pose = s => { man.legL.rotation.x = s; man.legR.rotation.x = -s; man.armL.rotation.x = -s * 0.8; man.armR.rotation.x = s * 0.8; };
  const turn = (to, k) => { r.h += Math.atan2(Math.sin(to - r.h), Math.cos(to - r.h)) * k; };

  r.watch = () => {                                                         // he appears in the passage; the boat waits at the quay
    if (r.state !== 'idle') return;
    r.state = 'watch'; r.t = 0; r.x = ox + PATH[0][0]; r.z = oz + PATH[0][1]; r.h = Math.PI;
    man.group.visible = boat.group.visible = true; pose(0);
  };
  r.depart = () => { r.go = true; };                                        // the hero has reached the Riva

  r.update = (dt, t, hero) => {
    if (r.state === 'idle' || r.state === 'gone') return;
    if (r.state === 'watch') {
      r.t += dt; turn(Math.atan2(hero.x - r.x, hero.z - r.z), Math.min(1, dt * 4));
      if (r.t > 2.6 || Math.hypot(hero.x - r.x, hero.z - r.z) < 10) r.state = 'leave';
    } else if (r.state === 'leave') {
      const tx = ox + PATH[r.seg][0], tz = oz + PATH[r.seg][1], d = Math.hypot(tx - r.x, tz - r.z);
      r.speed += (8.6 - r.speed) * Math.min(1, dt * 2.5); turn(Math.atan2(tx - r.x, tz - r.z), Math.min(1, dt * 7));
      const step = Math.min(d, r.speed * dt); if (d > 1e-3) { r.x += (tx - r.x) / d * step; r.z += (tz - r.z) / d * step; }
      r.phase += r.speed * dt * 1.25; pose(Math.sin(r.phase) * 0.8);
      if (d < 0.3 && ++r.seg >= PATH.length) {                              // down into the boat, at the wheel
        r.state = 'aboard'; pose(0); boat.group.add(man.group); man.group.position.copy(boat.helm); man.group.rotation.set(0, 0, 0);
      }
    } else if (r.state === 'aboard') { if (r.go) r.state = 'run'; }
    else if (r.state === 'run') {
      r.bs += (24 - r.bs) * Math.min(1, dt * 0.45); r.bh += (-0.3 - r.bh) * Math.min(1, dt * 0.25);     // out and a little west of south
      r.bx += Math.sin(r.bh) * r.bs * dt; r.bz += Math.cos(r.bh) * r.bs * dt;
      r.away = Math.hypot(r.bx - ox - BERTH.u, r.bz - oz - BERTH.v);
      if (r.away > 520) { r.state = 'gone'; boat.group.visible = false; return; }
    }
    if (r.state === 'watch' || r.state === 'leave') { man.group.position.set(r.x, gy, r.z); man.group.rotation.y = r.h; }
    boat.group.position.set(r.bx, Math.sin(t * 1.6) * 0.04 + r.bs * 0.004, r.bz);
    boat.group.rotation.set(-Math.min(0.1, r.bs * 0.005) + Math.sin(t * 1.3) * 0.012, r.bh, Math.sin(t * 1.1) * 0.02);
  };
  return r;
}
