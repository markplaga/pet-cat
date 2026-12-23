// Moods, attention and choices. Runs the current action, walks and trots, watches you or the toy, and decides what to do next.
import * as THREE from 'three';
import { ACTIONS, pose } from './actions.js';
import { REST } from './rig.js';
import { THOUGHTS } from './talk.js';
const { sin, cos, PI, max, min, abs, random, hypot, exp } = Math, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const wrap = a => { while (a > PI) a -= 2 * PI; while (a < -PI) a += 2 * PI; return a; }, pick = a => a[random() * a.length | 0], clamp = (x, a, b) => min(b, max(a, x));

export class Mind {
  constructor(rig, voice, toy, camera, think) {
    Object.assign(this, { rig, voice, toy, camera, think }); this.play = .6; this.love = .55; this.energy = .8; this.purring = 0; this.radius = 3.4; this.blocks = [];
    this.queue = []; this.petT = 0; this.sincePet = 99; this.thoughtT = 1.5; this.lookAt = V(0, 2, 6); this.watch = 'you'; this.watchT = 4; this.auto = true; this.bright = .6; this.start('sit');
  }
  start(name, o = {}) {
    const r = this.rig; r.rate = {}; r.breathRate = 1; r.gait = null; this.from = this.a?.name ?? 'sit';
    this.a = { name, def: ACTIONS[name], t: 0, dt: 0, rig: r, mind: this, first: true, side: random() < .5 ? 1 : -1, mem: {}, from: this.from, dur: undefined, ...o };
    if (name === 'walk' && !o.to) this.a.to = this.spot(); this.onstart?.(name);
  }
  // what the person asked for: finish neatly, then do it
  ask(name, o = {}) { this.queue = []; if (['jump'].includes(name)) return; const lying = ['sleep', 'roll'].includes(this.a.name) && !['sleep', 'roll'].includes(name); if (lying && this.a.t > 1) { this.start('lie', { dur: .8 }); this.queue = [[name, o]]; } else this.start(name, { asked: true, ...o }); this.thoughtT = max(this.thoughtT, 3); }
  spot() { for (let i = 0; i < 30; i++) { const a = random() * 2 * PI, r = this.radius * (.25 + .75 * random()), p = V(sin(a) * r, 0, cos(a) * r); if (p.distanceTo(this.rig.pos) > 1.2 && !this.blocks.some(b => hypot(p.x - b[0], p.z - b[1]) < b[2] + .9)) return p; } return V(); }
  say(k) { this.voice?.[k]?.(); } purr(x) { this.purring = max(this.purring, x); }

  /* toy, as the kitten sees it */
  get toyOn() { return !!this.toy?.on; }
  toyPos() { return this.toyOn ? this.toy.pos : this.rig.local(.15, 1.1, 1.3); }
  toyLocal() { return this.rig.toLocal(this.toyPos()); } toyDist() { const l = this.toyPos(); return hypot(l.x - this.rig.pos.x, l.z - this.rig.pos.z); } toyHigh() { return this.toyPos().y; }
  hitToy(r, k = 0) {
    if (!this.toyOn) return true; const paws = ['pawL', 'pawR'].map(n => this.rig.w[this.rig.cat.bones.length ? BI[n] : 0]);
    for (const p of paws) if (p.distanceTo(this.toy.pos) < r) { if (this.toy.cool > 0) return true; this.toy.hit(V(-k * (3 + random() * 3), 2 + random() * 3, 2 + random() * 3).applyAxisAngle(V(0, 1, 0), this.rig.heading)); this.voice?.tap(); this.play = max(.1, this.play - .015); this.hits = (this.hits || 0) + 1; this.onhit?.(this.hits); return true; }
    return false;
  }
  face(rate) { const t = this.toyOn ? this.toyPos() : this.lookAt, d = wrap(Math.atan2(t.x - this.rig.pos.x, t.z - this.rig.pos.z) - this.rig.heading); this.rig.heading += clamp(d, -1, 1) * min(1, rate * this.a.dt); }

  /* getting about */
  gait(kind, speed) {
    const G = kind === 'run' ? { duty: .42, off: { HL: 0, HR: .12, FL: .52, FR: .64 }, lift: .30, stride: 2.5 } : kind === 'trot' ? { duty: .5, off: { HL: 0, FR: 0, HR: .5, FL: .5 }, lift: .20, stride: 1.55 } : { duty: .66, off: { HL: 0, FL: .25, HR: .5, FR: .75 }, lift: .13, stride: 1.12 };
    const r = this.rig; if (!r.gait) { r.gait = { phase: 0 }; r.set({ ...REST }); } Object.assign(r.gait, G); r.gait.speed = speed; r.gait.freq = max(.5, speed / G.stride); r.gait.phase = (r.gait.phase + this.a.dt * r.gait.freq) % 1;
    const ph = r.gait.phase * 2 * PI, run = kind === 'run', trot = kind === 'trot';
    r.set({ hipY: 1.10 + (run ? .10 * sin(ph + 1) : trot ? .04 * sin(ph * 2) : .022 * sin(ph * 2)), chestY: 1.17 + (run ? .11 * sin(ph - 1.6) : trot ? .04 * sin(ph * 2 + .5) : .022 * sin(ph * 2 + 1.5)), arch: run ? .34 * sin(ph + 2.4) : 0, roll: run ? 0 : .045 * sin(ph), bendY: run ? 0 : .10 * sin(ph + .6), twist: run ? 0 : -.06 * sin(ph),
      jump: run ? max(0, sin(ph - .6)) * .10 : 0, tailP: run ? .25 : .62, tailC: run ? .1 : 1.0, tailW: .14, neckF: .04 + .02 * sin(ph * 2), headP: .02 * sin(ph * 2 + 1), headFree: 0, z: 0, x: 0 });
    for (const k of ['hipY', 'chestY', 'arch', 'roll', 'bendY', 'twist', 'jump']) r.rate[k] = 18;
  }
  slide(d) { const r = this.rig; r.pos.addScaledVector(r.fwd, d); const l = hypot(r.pos.x, r.pos.z), R = this.radius + .8; if (l > R) r.pos.multiplyScalar(R / l); for (const b of this.blocks) { const dx = r.pos.x - b[0], dz = r.pos.z - b[1], q = hypot(dx, dz) || 1, m = b[2] + .65; if (q < m) { r.pos.x = b[0] + dx / q * m; r.pos.z = b[1] + dz / q * m; } } }
  go(to, kind, top, a) { // returns the distance left
    const r = this.rig, d = V().subVectors(to, r.pos); d.y = 0; const dist = d.length(), want = Math.atan2(d.x, d.z);
    let off = wrap(want - r.heading); for (const b of this.blocks) { const f = r.toLocal(V(b[0], 0, b[1])); if (f.z > 0 && f.z < b[2] + 1.4 && abs(f.x) < b[2] + .5 && dist > f.z) off -= (f.x > 0 ? 1 : -1) * 1.1; }
    a.v = (a.v ?? 0) + (top * clamp(1.15 - abs(off) * .75, .22, 1) * clamp(dist * 1.6, .35, 1) - (a.v ?? 0)) * min(1, a.dt * 4); r.heading += clamp(off * 3.2, -3.2, 3.2) * a.dt * (kind === 'walk' ? .75 : 1.2);
    this.gait(kind, max(.35, a.v)); r.set({ bendY: r.t.bendY + clamp(off, -1, 1) * .5, headY: clamp(off * .6, -.6, .6) }); this.slide(a.v * a.dt); return dist;
  }
  stroll(a) { a.to ??= this.spot(); const d = this.go(a.to, 'walk', 1.35, a); return d < .3 || a.t > 9; }
  zoom(a) { if (a.first) { a.n = 0; a.to = this.spot(); } const d = this.go(a.to, 'run', 6, a); this.rig.pupilT = 1; if (d < .8 || a.t > (a.last ?? 0) + 2) { a.last = a.t; a.n++; a.to = this.spot(); } return a.t > (a.dur ?? 5); }

  /* one step */
  update(dt) {
    const r = this.rig, a = this.a; a.dt = dt; const d = a.def; this.sincePet += dt; this.purring = max(this.petting ? 1 : 0, this.purring - dt * .11); r.lag = 0;
    const turn = wrap(r.heading - r.lastHeading) / max(dt, .001); r.tailLag += (clamp(turn * .35, -.9, .9) - r.tailLag) * min(1, dt * 5); r.lastHeading = r.heading;
    if (!d.move && r.gait) { r.gait = null; r.rate = {}; }
    r.pupilT = clamp(1.05 - this.bright * .95 + this.play * .12, .08, 1);
    let done = d.run(a); a.first = false; a.t += dt;
    if (this.petting) this.petted(dt);
    this.attend(dt, a); if (done) this.next();
    if (this.toyOn && this.auto && d.idle && a.t > .5 && a.name !== 'sleep') this.hunt(dt); else this.huntT = 0;
    this.energy = clamp(this.energy + dt * (a.name === 'sleep' ? .03 : d.move ? -.006 : -.0012), .05, 1); this.play = clamp(this.play + dt * .003, 0, 1); this.love = clamp(this.love - dt * .0008, 0, 1);
    this.thoughtT -= dt; if (this.thoughtT < 0) { this.thoughtT = 9 + random() * 7; this.think(pick(THOUGHTS[this.petting ? 'pet' : this.toyOn ? 'toy' : a.name] ?? THOUGHTS.idle)); }
  }
  petted(dt) { this.sincePet = 0; this.purr(1); this.love = min(1, this.love + dt * .06); const r = this.rig, w = sin(r.time * 1.6); if (['stand', 'sit', 'lie', 'loaf'].includes(this.a.name)) { const c = r.toLocal(this.petAt ?? r.pos), side = clamp(c.x * 2, -1, 1); r.t.lidL = r.t.lidR = .10; r.t.headP = (r.t.headP || 0) + .20; r.t.headR = -side * .28 + .06 * w; r.t.neckF = .06; r.t.chestY += .04; r.t.tailP += .2; r.t.earB = .22; this.a.dur = max(this.a.dur ?? 0, this.a.t + 1.2); } }
  attend(dt, a) { // where the eyes and head go
    const r = this.rig; this.watchT -= dt; if (this.watchT < 0) { this.watchT = 1.6 + random() * 4; this.watch = random() < .62 ? 'you' : 'about'; if (this.watch === 'about') this.spotAt = r.local((random() - .5) * 7, .3 + random() * 2.4, 2 + random() * 4); }
    const tgt = this.toyOn && a.name !== 'sleep' ? this.toyPos() : this.watch === 'you' || !this.spotAt ? this.camera.position : this.spotAt; this.lookAt.lerp(tgt, 1 - exp(-dt * (this.toyOn ? 14 : 7)));
    r.gaze.copy(this.lookAt); const look = (d => d === undefined ? 1 : d)(a.def.look) * (this.petting ? .35 : 1); r.gazeW += ((a.def.look === 0 ? .25 : 1) - r.gazeW) * min(1, dt * 5);
    if (look > 0) {
      const h = r.headPoint(), v = this.lookAt.clone().sub(h); let yaw = wrap(Math.atan2(v.x, v.z) - r.heading), pit = Math.atan2(v.y, hypot(v.x, v.z)); if (abs(yaw) > 2.2) yaw = pit = 0;
      yaw = clamp(yaw, -1.25, 1.25) * look; pit = clamp(pit, -.8, .85) * look;
      if (a.name === 'roll') { const c = clamp(yaw, -.5, .5); r.t.headY += c * .5; } else { r.t.headY += yaw * .85; r.t.headP += pit * .85; r.t.neckP += pit * .15; }
      r.base.headY = r.base.headP = this.toyOn ? 14 : 8;
    }
  }
  hunt(dt) {
    const d = this.toyDist(), l = this.toyLocal(), h = this.toyHigh(), sp = this.toy.speed; this.huntT = (this.huntT || 0) + dt; const r = this.rig; r.pupilT = 1; r.t.lidL = r.t.lidR = 1;
    if (this.huntT < .35) return; const ahead = l.z > .2 && abs(Math.atan2(l.x, l.z)) < .8;
    if (d < 1.75 && ahead && h < 2.9) return this.start(h > 1.7 || random() < .82 ? 'swat' : 'pounce');
    if (d < 1.75) { this.start('swatturn'); return; }
    if (d < 3.4 && h < 1.5 && random() < dt * 2.2) return this.start(ahead ? 'pounce' : 'swatturn');
    if (d >= 1.75 && (random() < dt * 1.6 || sp > 7)) this.start('stalk');
  }
  next() {
    const n = this.a.name; if (this.queue.length) { const q = this.queue.shift(); return this.start(q[0], q[1]); }
    if (this.toyOn && this.auto) return this.start(['swat', 'pounce', 'stalk'].includes(n) ? 'stand' : 'sit', { dur: 6 });
    if (n === 'sleep') { this.queue = [['yawn'], ['stretch']]; return this.start('lie', { dur: 1.2 }); } if (n === 'roll') return this.start('lie', { dur: 3 });
    if (!this.auto) return this.start(['walk', 'hop', 'stand', 'chase', 'arch', 'shake'].includes(n) ? 'stand' : n === 'lie' || n === 'loaf' ? n : 'sit', { dur: 8 });
    const w = { sit: 2.4, stand: 1, walk: 3.2, lie: 1.1, loaf: 1, groom: 1.5, washside: .9, stretch: .8, yawn: .6 + (1 - this.energy), roll: .7 * this.love + .2, scratch: .5, shake: .3, meow: .5, knead: .6 * this.love, sniff: 1, chase: .45 * this.play, hop: .7 * this.play * this.energy, pounce: .4 * this.play, nuzzle: .9 * this.love, sleep: this.energy < .35 ? 4 : .12, beg: .3 };
    delete w[n]; if (['walk', 'hop', 'chase'].includes(n)) { delete w.walk; delete w.hop; w.sit *= 2; } if (['lie', 'loaf'].includes(n)) { w.stretch *= 2; w.roll *= 2; w.sleep *= 2; }
    let s = random() * Object.values(w).reduce((x, y) => x + y); for (const k in w) if ((s -= w[k]) < 0) { if (k === 'nuzzle') { this.queue = [['nuzzle']]; const c = this.camera.position.clone(); c.y = 0; return this.start('walk', { to: c.setLength(min(this.radius * .8, c.length())) }); } return this.start(k); }
    this.start('sit');
  }
  come() { const c = this.camera.position.clone(); c.y = 0; c.setLength(min(this.radius * .85, c.length() * .6)); this.ask('trot', { to: c }); this.queue = [['nuzzle']]; }
}
import { B as BI } from './skeleton.js';
// getting about with a purpose
ACTIONS.trot = { label: 'Come here', look: .6, move: true, run: a => a.mind.go(a.to ??= a.mind.spot(), 'trot', 3, a) < .35 || a.t > 5 };
ACTIONS.stalk = { label: 'Stalk', look: 1, move: true, run: a => {
  const m = a.mind; if (!m.toyOn) return true; const p = m.toyPos().clone(); p.y = 0; const d = m.toyDist(), low = d < 3.2 && m.toy.speed < 4; const left = m.go(p, low ? 'walk' : d > 4 ? 'run' : 'trot', low ? .9 : d > 4 ? 5 : 3, a);
  if (low) a.rig.set({ hipY: a.rig.t.hipY - .28, chestY: a.rig.t.chestY - .42, tailP: .05, tailC: -.1, tailW: .22, headP: 0, neckP: -.2 }); a.rig.pupilT = 1; a.rig.t.lidL = a.rig.t.lidR = 1; return left < 1.45 || a.t > 5 || (low && left < 2.6 && a.t > 1.2); } };
ACTIONS.swatturn = { label: 'Turn', look: 1, run: a => { a.rig.set({ ...pose('stand'), lidL: 1, lidR: 1, tailW: .3 }); const l = a.mind.toyLocal(), s = Math.atan2(l.x, l.z); a.rig.heading += clamp(s * 5, -4, 4) * a.dt; return abs(s) < .3 || a.t > 1.6; } };
