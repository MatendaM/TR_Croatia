// Mission 1, "The Silent Island": drive to the jetty, paddle to Visovac, learn three Glagolitic letters, open the library.
// Mission 2, "The Seventeen Steps": land below the race, read the millstone, turn three sluices in order, take the seal.
// Mission 3, "Where the Emperor Came Home": the four gates of the palace in Split, the golden toe, then the cellars:
// light four braziers in the order of the sun, take the third seal, and see who else is following.
import * as THREE from 'three';
import { heightAt, waterLevel, ISLAND, QUAY, CLUB } from './world.js';

const STONES = [
  { x: -12, z: -30, g: 'Ⰱ', l: 'B', n: 'buky' },
  { x: 5, z: -80, g: 'Ⱆ', l: 'U', n: 'uku' },
  { x: -20, z: 70, g: 'Ⰽ', l: 'K', n: 'kako' },
];
const DOOR = { x: 10.6, z: 10 }, LANDING = { x: -80, z: 10 };
export const GLYPHS = ['Ⰰ', 'Ⰱ', 'Ⰲ', 'Ⰽ', 'Ⱁ', 'Ⱆ', 'Ⱄ'];
export const ANSWER = 'ⰁⰖⰍ';
const ORDER = [2, 0, 1];                                     // sluices Ⰲ, Ⰰ, Ⰱ: three, one, two
const SUN = ['silver', 'bronze', 'iron', 'golden'];          // braziers: the sun rises east, stands south, sets west, sleeps north

function glyphTexture(ch) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const draw = () => {
    const x = c.getContext('2d'); x.clearRect(0, 0, 128, 128); x.fillStyle = '#7a2e1e';
    x.font = '96px "Noto Sans Glagolitic", serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(ch, 64, 70); tex.needsUpdate = true;
  };
  draw(); document.fonts?.load('96px "Noto Sans Glagolitic"', ch).then(draw).catch(() => {});
  return tex;
}

export function createMission(scene, ui, game) {
  const m = { step: -2, found: 0, targets: [], letters: [], turned: 0, lit: 0, fails: 0 };
  const buk = game.buk, sp = game.split.points, cel = game.split.cellars, rival = game.split.rival;
  const GATES = [
    { id: 'golden', name: 'Golden Gate', say: ['The Golden Gate faced north, toward Salona, where Diocletian was born. It was the emperor\'s ceremonial entrance.', 'Low on the left pier, almost worn away: a keeper\'s mark, and an arrow.'] },
    { id: 'silver', name: 'Silver Gate', say: ['The Silver Gate opens east, onto the green market that has traded under these walls for centuries.', 'Behind a drainpipe: the same mark, the same arrow.'] },
    { id: 'iron', name: 'Iron Gate', say: ['The Iron Gate opens west onto Pjaca, the People\'s Square. The old town clock above it shows all 24 hours on one dial.', 'On the inner arch: the keeper\'s mark again.'] },
    { id: 'bronze', name: 'Bronze Gate', say: ['The Bronze Gate was the plain sea gate, the back door for boats and supplies.', 'Inside the arch, at knee height: the mark, and its arrow.'] },
  ];
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0xd8d2c0, roughness: 1, flatShading: true });
  for (const s of STONES) {
    const g = new THREE.Group(); g.position.set(s.x, heightAt(s.x, s.z), s.z); g.rotation.y = Math.atan2(-s.x, -s.z + 10);
    const slab = new THREE.Mesh(new THREE.BoxGeometry(1, 1.5, 0.36), stoneMat); slab.position.y = 0.7; slab.castShadow = true; g.add(slab);
    const face = new THREE.MeshBasicMaterial({ map: glyphTexture(s.g), transparent: true });
    for (const side of [1, -1]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.9), face); p.position.set(0, 0.85, 0.19 * side); if (side < 0) p.rotation.y = Math.PI; g.add(p); }
    scene.add(g);
  }
  const beamMat = new THREE.MeshBasicMaterial({ color: 0xffc65a, transparent: true, opacity: 0.32, depthWrite: false, fog: false });
  const beams = [0, 1, 2, 3].map(() => { const b = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 70, 12, 1, true), beamMat); b.visible = false; scene.add(b); return b; });
  const setTargets = list => {
    m.targets = list;
    beams.forEach((b, i) => { const t = list[i]; b.visible = !!t; if (t) b.position.set(t.x, (t.y ?? Math.max(heightAt(t.x, t.z), waterLevel(t.z))) + 35, t.z); });
  };
  const near = (p, x, z, r) => Math.hypot(p.x - x, p.z - z) < r;
  const stonesLeft = () => STONES.filter(s => !s.done);

  function go(step) {
    m.step = step;
    if (step === 0) {
      ui.objective('Drive down to the Stinice jetty'); setTargets([QUAY]);
      ui.say(['Fra Luka phoned at dawn: someone tried to force the library door on Visovac last night.',
        'The monastery stands on an island in the lake below. Take the car or the motorcycle down to the Stinice jetty.']);
    } else if (step === 1) {
      ui.objective('Paddle the canoe to Visovac island'); setTargets([LANDING]);
      ui.say(['The tour boat is not running today. The canoe at the end of the jetty will do, and it is quiet.']);
    } else if (step === 2) {
      ui.objective('Find the three Glagolitic stones (0/3)'); setTargets(stonesLeft());
      ui.say(['Franciscans have lived on Visovac since 1445.', 'Fra Luka left a note at the jetty: "Three stones in the garden teach the old letters."']);
    } else if (step === 3) {
      ui.objective('Open the library door in the cloister'); setTargets([DOOR]);
      ui.say(['Three letters learned. The library is in the east wing of the cloister; walk in through the south gate.']);
    } else if (step === 4) {
      ui.objective('Take the pasara south to the Kanu Klub Krka and enter the Buk Run'); setTargets([{ x: CLUB.jetty.x1, z: CLUB.jetty.z }]);
      game.vehicles.boat.locked = false;
      ui.say(['Inside lies a 15th-century page with a seal pressed in its margin: a river falling in seventeen steps.',
        'That is Skradinski buk. Fra Luka says to take his pasara to the canoe club where the lake ends: today they race down the cascades.']);
    } else if (step === 5) {
      ui.title('The Seventeen Steps'); ui.letters([]);
      ui.objective('Land at the jetty on your right, just below the finish line'); setTargets([buk.landing]);
      ui.say(['Mission 1 complete. Past the buoys the river drops again: Skradinski buk.', 'The second seal is somewhere under that roar. Land at the jetty on the right bank.']);
    } else if (step === 6) {
      ui.title('The Seventeen Steps'); ui.letters([]);
      ui.objective('Follow the boardwalk down to the old mill'); setTargets([buk.millstone]);
      ui.say(['Skradinski buk: the Krka falls over seventeen steps of travertine, which people here call sedra. The race took the first eight.',
        'Mills have ground corn and washed wool on these falls for centuries. In 1895 the Jaruga power plant just below them lit the streets of Šibenik.',
        'The page from Visovac shows a mill wheel beside falling water. Follow the boardwalk down.']);
    } else if (step === 7) {
      m.turned = 0; ui.letters(['Sluice order:', 'Ⰲ', 'Ⰰ', 'Ⰱ']);
      ui.objective('Turn the three sluice wheels in the order Ⰲ Ⰰ Ⰱ (0/3)'); setTargets(buk.sluices);
      ui.say(['Around the millstone someone has carved three letters: Ⰲ Ⰰ Ⰱ.', 'In Glagolitic every letter is also a number. Ⰰ is 1, Ⰱ is 2, Ⰲ is 3. So: three, one, two.',
        'Three sluice wheels stand along the boardwalk, each under its letter. They feed the wooden mill race.']);
    } else if (step === 8) {
      buk.openVeil(); ui.letters([]); game.sfx?.('veil');
      ui.objective('The veil of water at the foot of the great fall has run dry. See what it was hiding'); setTargets([buk.mouth]);
      ui.say(['The mill race runs dry, and at the foot of the great fall a curtain of water thins to a trickle.', 'There is a hollow in the rock behind it.']);
    } else if (step === 9) {
      buk.takeSeal(); ui.letters(['Keeper seals  2 / 7']); game.audio?.music('seal');
      ui.objective('Mission complete: the second Keeper seal. Walk out on the pier for the view.'); setTargets([buk.view]);
      ui.say(['A bronze seal, green with age: a river falling in seventeen steps, and a keeper\'s mark on the back.',
        'Beneath it, one scratched line: "The third sleeps where the emperor came home." Diocletian\'s Palace, in Split.', 'To be continued.']);
    } else if (step === 10) {
      ui.title('Where the Emperor Came Home'); ui.letters(['Keeper seals  2 / 7']);
      ui.objective('Enter the palace through the Bronze Gate, straight ahead'); setTargets([sp.bronze]);
      ui.say(['Split. Around the year 300 the emperor Diocletian built his retirement palace here, a short ride from Salona, where he was born.',
        'He is the only Roman emperor who gave up the throne of his own will. Asked to come back, he is said to have answered that they should see the cabbages he grew.',
        'The seal says the third one sleeps "where the emperor came home". The sea gate is straight ahead.']);
    } else if (step === 11) {
      ui.objective('Walk up through the cellar passage to the Peristyle'); setTargets([sp.peristyle]);
      ui.say(['The sea once reached this wall, so a ship could tie up at the emperor\'s cellar door.', 'The vaults here carried his apartments above. Go on, up to the Peristyle.']);
    } else if (step === 12) {
      GATES.forEach(q => { q.done = false; });
      ui.objective('Find the keeper\'s mark at each of the four gates (0/4)'); setTargets(GATES.map(q => sp[q.id]));
      ui.say(['The Peristyle, the heart of the palace. The cathedral beside it was built as Diocletian\'s own mausoleum, and the black sphinx was already ancient when he had it shipped from Egypt.',
        'The rim of the bronze seal carries four small marks: gold, silver, iron, bronze. The four gates of the palace.']);
    } else if (step === 13) {
      ui.objective('Go out through the Golden Gate to the statue of Grgur Ninski'); setTargets([sp.toe]);
      ui.say(['All four arrows point the same way: north, out through the Golden Gate.',
        'There stands Grgur Ninski, the bishop of Nin who a thousand years ago defended the Slavic liturgy and its Glagolitic books. Ivan Meštrović cast him in bronze in 1929.']);
    } else if (step === 14) {
      ui.objective('Go down to the cellars: the door is in the passage behind the Bronze Gate'); setTargets([sp.cellarDoor]);
      ui.say(['Everyone rubs the toe for luck. That is why it shines.', 'Under it, where no hand reaches: a keeper\'s mark, and an arrow pointing straight down. Not at the ground: under the palace.',
        'The cellars. A door opens off the passage between the Vestibule and the Bronze Gate.']);
    } else if (step === 15) {
      ui.objective('Find the carved sun at the far end of the long hall'); setTargets([sp.cellarLine]);
      ui.say(['The cellars: vaulted halls that carried the emperor\'s apartments. The rooms above are gone, but they had the same plan as the halls below.',
        'For centuries the people who lived overhead threw their rubbish down here. That is what kept these western halls whole.']);
    } else if (step === 16) {
      m.lit = 0; cel.douse(); ui.letters(['"It rises, it stands, it sets, it sleeps."']);
      ui.objective('Light the four braziers in the order of the emperor\'s sun (0/4)'); setTargets(cel.braziers);
      ui.say(['A sun is carved on the slab, and under it one line: "Follow the emperor\'s sun: it rises, it stands, it sets, it sleeps."',
        'Four chambers open off this hall. In each one a bronze brazier stands under the emblem of a gate.']);
    } else if (step === 17) {
      cel.openNiche(); ui.letters([]); game.sfx?.('slab');
      ui.objective('The slab with the carved sun has moved. See what was behind it'); setTargets([sp.cellarNiche]);
      ui.say(['North, where the sun sleeps. Four flames burn, and at the end of the long hall stone grinds on stone.']);
    } else if (step === 18) {
      cel.takeSeal(); ui.letters(['Keeper seals  3 / 7']); game.audio?.music('seal');
      ui.objective('Take the seal back out to the cellar passage'); setTargets([sp.cellarDoor]);
      ui.say(['The third seal: a walled city with its gate open, and people walking out of it.',
        'Salona. When their city fell in the seventh century, its people took shelter inside these walls. The seal says they carried the emperor\'s sarcophagus out with them.',
        'On the back, one scratched line: "The fourth is knotted in stone, in the bishop\'s own town."',
        'Knotted in stone: that is pleter, the stone interlace of the early Croatian dukes. And the bishop\'s own town is Nin. Grgur of Nin stood over the first arrow for a reason.']);
    } else if (step === 19) {
      rival.watch(); ui.objective('Someone is watching from the Bronze Gate. Follow him out to the Riva'); setTargets([sp.bronze]);
      ui.say(['Someone stands at the end of the passage, in the light of the Bronze Gate. A dark red jacket: the red of porphyry.',
        'He was watching the cellar door. Now he turns and goes out to the sea, and he does not look back.']);
    } else if (step === 20) {
      rival.depart(); m.boatHeard = false; ui.objective('Watch the dark speedboat leave the quay'); setTargets([]);
      ui.say(['A dark speedboat with no name on its hull. It pulls away from the quay and turns for the open sea.',
        'Porphyry: the purple stone that Rome kept for its emperors. Someone who wears its colour wants what the emperor left behind.',
        'So I am not the only one who follows the seals. They let me do the finding, and they watched.']);
    } else if (step === 21) {
      game.vehicles.boat.locked = false;
      ui.objective('Mission complete: the third Keeper seal. Explore Split, or travel back to the Krka from the signpost on the Riva.'); setTargets([]);
      ui.say(['The boat is gone. The fourth seal waits in Nin, knotted in stone. To be continued.']);
    } else {
      ui.objective(step === -3 ? 'Canoe race: take the red canoe, paddle to the START banner and press R.' : 'Free roam: every vehicle is unlocked. The canoe race starts at the south end of the lake.');
      setTargets(step === -3 ? [{ x: CLUB.jetty.x1, z: CLUB.jetty.z + 44 }] : []); game.vehicles.boat.locked = false;
    }
  }
  m.start = mode => go(mode === 'mission' ? 0 : mode === 'race' ? -3 : mode === 'buk' ? 6 : mode === 'split' ? 10 : -1);
  m.arrived = to => { if (to === 'split' && (m.step === 9 || m.step === -1 || m.step === -3)) go(10); };
  m.raceFinished = () => { if (m.step === 4) go(5); };
  m.go = go;                                                 // jump to a step from the console, for testing

  // p = where the hero is (on foot or in a vehicle)
  m.update = (p, onFoot) => {
    if (m.step === 0 && (near(p, QUAY.x, QUAY.z, 34) || (p.x > QUAY.x && Math.abs(p.z - QUAY.z) < 150))) go(1);
    else if (m.step <= 1 && m.step >= 0 && onFoot && Math.hypot(p.x / ISLAND.rx, p.z / ISLAND.rz) < 1.04) go(2);
    else if ((m.step === 5 || m.step === -1 || m.step === -3) && onFoot && near(p, buk.landing.x, buk.landing.z, 16)) go(6);
    else if (m.step === 10 && near(p, sp.bronze.x, sp.bronze.z, 7)) go(11);
    else if (m.step === 11 && near(p, sp.peristyle.x, sp.peristyle.z, 10)) go(12);
    else if (m.step === 14 && cel.inside(p.x, p.z)) go(15);
    else if (m.step === 18 && near(p, sp.cellarDoor.x, sp.cellarDoor.z, 2.6)) go(19);
    else if (m.step === 19 && p.z > sp.bronze.z + 3 && Math.abs(p.x - sp.bronze.x) < 400) go(20);   // out of the gate, on the Riva
    else if (m.step === 20 && rival.state === 'gone') go(21);
    if (m.step === 20 && rival.state === 'run' && !m.boatHeard) { m.boatHeard = true; game.sfx?.('speedboat'); }   // the engine starts when the boat moves
  };

  // What E does here, if anything: { label, run }
  m.interaction = p => {
    if (m.step === 2) for (const s of stonesLeft()) if (near(p, s.x, s.z, 3)) return {
      label: 'Read the carved stone', run() {
        s.done = true; m.found++; game.sfx?.('stone'); m.letters.push(`${s.g} = ${s.l}`); ui.letters(m.letters);
        ui.say([`${s.g} is "${s.n}", the letter ${s.l}.`]);
        if (m.found === 3) go(3); else { ui.objective(`Find the three Glagolitic stones (${m.found}/3)`); setTargets(stonesLeft()); }
      } };
    if (m.step === 3 && near(p, DOOR.x, DOOR.z, 3.2)) return { label: 'Examine the library lock', run: () => ui.puzzle(() => go(4)) };
    if (m.step === 6 && near(p, buk.millstone.x, buk.millstone.z, 5.6)) return { label: 'Read the millstone', run: () => { game.sfx?.('stone'); go(7); } };
    if (m.step === 7) for (const [i, s] of buk.sluices.entries()) if (!s.closed && near(p, s.x, s.z, 5.2)) return {
      label: `Turn the sluice wheel ${s.label}`, run() {
        if (i !== ORDER[m.turned]) {
          buk.sluices.forEach((_, k) => buk.setSluice(k, false)); m.turned = 0; game.sfx?.('jam');
          ui.say(['The wheel jams, and the gates you closed spring back open. Start again: Ⰲ, then Ⰰ, then Ⰱ.']);
        } else {
          buk.setSluice(i, true); m.turned++; game.sfx?.('sluice');
          if (m.turned === 3) return go(8);
          ui.say([`The gate under ${s.label} drops and the mill race runs lower.`]);
        }
        ui.objective(`Turn the three sluice wheels in the order Ⰲ Ⰰ Ⰱ (${m.turned}/3)`); setTargets(buk.sluices.filter(q => !q.closed));
      } };
    if (m.step < 8 && near(p, buk.mouth.x, buk.mouth.z + 1, 3.2)) return { label: 'A curtain of water hides the rock. It is far too strong to walk through', run() {}, passive: true };
    if (m.step === 8 && near(p, buk.pedestal.x, buk.pedestal.z, 2.4)) return { label: 'Take the bronze seal', run: () => go(9) };
    if (m.step === 12) for (const q of GATES) if (!q.done && near(p, sp[q.id].x, sp[q.id].z, 7)) return {
      label: `Examine the ${q.name}`, run() {
        q.done = true; game.sfx?.('stone'); const n = GATES.filter(k => k.done).length;
        if (n === 4) return go(13);
        ui.say(q.say); ui.objective(`Find the keeper's mark at each of the four gates (${n}/4)`); setTargets(GATES.filter(k => !k.done).map(k => sp[k.id]));
      } };
    if (m.step === 13 && near(p, sp.toe.x, sp.toe.z, 8)) return { label: 'Rub the golden toe', run() { game.sfx?.('success'); go(14); } };
    if (m.step === 15 && near(p, sp.cellarLine.x, sp.cellarLine.z, 4.5)) return { label: 'Read the carved line', run() { game.sfx?.('stone'); go(16); } };
    if (m.step === 15 || m.step === 16) for (const b of cel.braziers) if (!b.lit && near(p, b.x, b.z, 3.2)) {
      if (m.step === 15) return { label: `A cold bronze brazier, under the emblem of the ${b.name} Gate`, run() {}, passive: true };
      return {
        label: `Light the ${b.name} brazier`, run() {
          if (b.id !== SUN[m.lit]) {
            cel.douse(); m.lit = 0; m.fails++; game.sfx?.('jam');
            ui.say(m.fails < 2 ? ['The flame gutters. A cold draught runs through the halls and every brazier goes dark. That was not the order of the sun.']
              : ['Dark again. Think, Nika: what did the four gates say?', 'The Golden Gate faces north. The Silver Gate opens east. The Iron Gate opens west. The Bronze Gate faces south, to the sea.']);
          } else {
            cel.light(b.id); m.lit++; game.sfx?.('flame');
            if (m.lit === 4) return go(17);
            ui.say([`The oil catches, and the emblem of the ${b.name} Gate glows above the flame.`]);
          }
          ui.objective(`Light the four braziers in the order of the emperor's sun (${m.lit}/4)`); setTargets(cel.braziers.filter(q => !q.lit));
        } };
    }
    if (m.step === 17 && cel.open >= 1 && near(p, sp.cellarNiche.x, sp.cellarNiche.z, 3.4)) return { label: 'Take the bronze seal', run: () => go(18) };
    return null;
  };
  return m;
}
