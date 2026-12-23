// Turns a pose (a few dozen readable numbers) into bone matrices: spine, head, legs by inverse kinematics, tail, ears, lids.
// Actions only move the *targets*. Every number is a critically damped spring, and grounded paws take real steps to follow.
import * as THREE from 'three';
import { JOINTS, BONES, B, TAIL_END, JAW_OPEN } from './skeleton.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion();
const J = Object.fromEntries(Object.entries(JOINTS).map(([k, v]) => [k, V(...v)]));
const off = (a, b) => J[b].clone().sub(J[a]);
const X = V(1), Y = V(0, 1), Z = V(0, 0, 1), clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const LEGS = ['FL', 'FR', 'HL', 'HR'];

// All angles in radians, lengths in dm. Positive pitch = nose up. bodyspace: 1 = the paw is held relative to the body, not the floor.
export const REST = {
  hipY: 1.10, chestY: 1.17, x: 0, z: 0, roll: 0, yaw: 0, arch: 0, bendY: 0, twist: 0, jump: 0,
  headP: 0, headY: 0, headR: 0, headFree: 0, neckP: 0, neckF: 0, jaw: 0, tongue: 0, lidL: .82, lidR: .82, earB: 0, earL: 0, earR: 0,
  tailP: .5, tailC: .9, tailY: 0, tailYC: 0, tailW: .16, tailF: 1.6, fluff: 0, squash: 0,
  FLx: .21, FLy: 0, FLz: .56, FLp: 0, FLg: 1, FLb: 0, FRx: -.21, FRy: 0, FRz: .56, FRp: 0, FRg: 1, FRb: 0,
  HLx: .23, HLy: 0, HLz: -.64, HLp: 0, HLg: 1, HLb: 0, HRx: -.23, HRy: 0, HRz: -.64, HRp: 0, HRg: 1, HRb: 0,
};
const KEYS = Object.keys(REST);
const RATE = k => /^(lid|jaw|tongue|ear)/.test(k) ? 22 : /^head/.test(k) ? 8 : /^(tail)/.test(k) ? 5 : /^[FH][LR]/.test(k) ? 13 : /jump/.test(k) ? 40 : 7.5;

const basis = (dir, pole) => { const y = dir.clone().normalize(), x = V().crossVectors(y, pole).normalize(), z = V().crossVectors(x, y); return new THREE.Matrix4().makeBasis(x, y, z); };
const bindInv = (a, b, pole) => new THREE.Matrix4().copy(basis(typeof b === 'string' ? off(a, b) : b, pole)).invert();

export class Rig {
  constructor(cat) {
    this.cat = cat; this.p = { ...REST }; this.t = { ...REST }; this.v = Object.fromEntries(KEYS.map(k => [k, 0])); this.rate = {};
    this.base = Object.fromEntries(KEYS.map(k => [k, RATE(k)]));
    this.pos = V(); this.heading = 0; this.time = 0; this.breath = 0; this.breathRate = 1; this.blink = 0; this.nextBlink = 2; this.pupil = .4; this.pupilT = .4; this.gaze = V(); this.gazeW = 0;
    this.q = BONES.map(Q); this.w = BONES.map(() => V()); this.scale = BONES.map(() => 1);
    this.feet = Object.fromEntries(LEGS.map(l => [l, { at: V(), from: V(), to: V(), s: 1, dur: .2, lift: .1, air: 0, vel: V() }]));
    this.gait = null; this.lag = 0; this.tailLag = 0; this.lastHeading = 0; this.twL = 0; this.twR = 0; this.nextTw = 1;
    this.bi = {};
    for (const s of ['L', 'R']) {
      const back = V(0, 0, -1), fwd = V(0, 0, 1);
      this.bi['hum' + s] = bindInv('hum' + s, 'rad' + s, back); this.bi['rad' + s] = bindInv('rad' + s, 'paw' + s, back);
      this.bi['fem' + s] = bindInv('fem' + s, 'tib' + s, fwd); this.bi['tib' + s] = bindInv('tib' + s, 'met' + s, fwd);
    }
    for (let i = 0; i < 8; i++) this.w[B['tail' + i]].copy(J['tail' + i]);
    this.snap();
  }
  get fwd() { return V(Math.sin(this.heading), 0, Math.cos(this.heading)); }
  local(x, y, z) { return V(x, y, z).applyAxisAngle(Y, this.heading).add(this.pos); }
  toLocal(v) { return v.clone().sub(this.pos).applyAxisAngle(Y, -this.heading); }
  snap() { for (const k of KEYS) { this.p[k] = this.t[k]; this.v[k] = 0; } for (const l of LEGS) { const f = this.feet[l]; f.at.copy(this.local(this.p[l + 'x'], this.p[l + 'y'], this.p[l + 'z'])); f.s = 1; f.vel.set(0, 0, 0); f.to.copy(f.at); } }
  set(o) { Object.assign(this.t, o); }

  update(dt, sub = true) {
    if (sub && dt > .02) { const n = Math.ceil(dt / .02); for (let i = 0; i < n; i++) this.update(dt / n, false); return; }
    this.time += dt; const { p, t, v } = this, T = this.time;
    for (const k of KEYS) { const w = this.rate[k] ?? this.base[k], e = Math.exp(-w * dt), x = p[k] - t[k], c = (v[k] + w * x) * dt; v[k] = (v[k] - w * c) * e; p[k] = t[k] + (x + c) * e; }
    // small life: breath, blinks, ear flicks
    this.breath += dt * (1.9 + .0) * this.breathRate * 2;
    this.nextBlink -= dt; if (this.nextBlink < 0) { this.blink = 1; this.nextBlink = 1.8 + Math.random() * 4.5; } this.blink = Math.max(0, this.blink - dt * 5.5);
    this.nextTw -= dt; if (this.nextTw < 0) { Math.random() < .5 ? this.twL = 1 : this.twR = 1; this.nextTw = .8 + Math.random() * 4; } this.twL *= Math.exp(-dt * 9); this.twR *= Math.exp(-dt * 9);
    this.pupil += (this.pupilT - this.pupil) * (1 - Math.exp(-dt * 4));
    this.stepFeet(dt);
  }

  stepFeet(dt) {
    const p = this.p, g = this.gait;
    for (const l of LEGS) {
      const f = this.feet[l], grounded = this.t[l + 'g'] > .5; f.air += ((grounded ? 0 : 1) - f.air) * (1 - Math.exp(-dt * 14));
      const home = this.local(p[l + 'x'], p[l + 'y'], p[l + 'z']); f.home = home;
      if (!grounded) { f.at.copy(home); f.s = 1; f.to.copy(home); continue; }
      if (g) {
        const ph = (g.phase + g.off[l]) % 1, sw = 1 - g.duty;
        if (ph < sw) { // swinging: aim for where the leg will be half a stance ahead
          if (!f.swing) { f.swing = true; f.from.copy(f.at); }
          const u = ph / sw, reach = g.speed * g.duty / g.freq * .5 + g.speed * (1 - u) * sw / g.freq;
          f.to.copy(home).addScaledVector(this.fwd, reach); f.to.y = 0; const e = u * u * (3 - 2 * u);
          f.at.lerpVectors(f.from, f.to, e); f.at.y = Math.sin(Math.PI * Math.min(1, u * 1.05)) * g.lift; f.s = u; f.bendy = Math.sin(u * Math.PI);
        } else { f.swing = false; f.at.y = 0; f.s = 1; f.bendy = 0; f.push = (ph - sw) / g.duty; }
      } else {
        f.swing = false; f.push = 0;
        if (f.s < 1) { f.s = Math.min(1, f.s + dt / f.dur); const e = f.s * f.s * (3 - 2 * f.s); f.at.lerpVectors(f.from, home, e); f.at.y = home.y * e + Math.sin(Math.PI * f.s) * f.lift; f.bendy = Math.sin(f.s * Math.PI); }
        else {
          f.bendy = 0; const d = Math.hypot(f.at.x - home.x, f.at.z - home.z), other = LEGS.filter(o => o !== l && this.feet[o].s < 1).length, still = Math.abs(this.v[l + 'x']) + Math.abs(this.v[l + 'z']) < .35;
          if ((d > .16 || (d > .035 && still)) && (other < 1 || d > .34)) { f.s = 0; f.from.copy(f.at); f.dur = .16 + Math.min(.12, d * .15); f.lift = .05 + Math.min(.12, d * .22); }
          else f.at.y += (home.y - f.at.y) * (1 - Math.exp(-dt * 20));
        }
      }
    }
  }

  solve(camera) {
    const { p, q, w } = this, T = this.time, H = Q().setFromAxisAngle(Y, this.heading + p.yaw), e = (x, y, z, o = 'YXZ') => Q().setFromEuler(new THREE.Euler(x, y, z, o));
    const br = Math.sin(this.breath) * .5 + .5;
    // spine
    const L = .99, rise = clamp((p.chestY - p.hipY - .05) / L, -.95, .95), pitch = Math.asin(rise);
    const q0 = q[B.pelvis].copy(H).multiply(e(0, 0, p.roll)).multiply(e(-pitch - p.arch * .5, -p.bendY * .5, 0));
    w[B.pelvis].copy(this.local(p.x, p.hipY + p.jump, -.62 + p.z));
    const inc = e(p.arch / 3, p.bendY / 3, p.twist / 3);
    const chain = (par, me, dq) => { q[B[me]].copy(q[B[par]]).multiply(dq); w[B[me]].copy(off(par, me)).applyQuaternion(q[B[par]]).add(w[B[par]]); };
    chain('pelvis', 'spine1', inc); chain('spine1', 'spine2', inc); chain('spine2', 'chest', inc);
    const chest = q[B.chest];
    // head: aimed in the room's frame (steady while the body moves), or held relative to the chest
    const room = Q().setFromAxisAngle(Y, this.heading).multiply(e(-p.headP, p.headY, p.headR)), held = chest.clone().multiply(e(-p.headP, p.headY, p.headR));
    const hq = room.slerp(held, clamp(p.headFree, 0, 1));
    const rel = chest.clone().invert().multiply(hq); // keep the neck within reach
    const ang = 2 * Math.acos(clamp(Math.abs(rel.w), 0, 1)); if (ang > 1.75) rel.copy(Q().slerp(rel, 1.75 / ang)); hq.copy(chest).multiply(rel);
    chain('chest', 'neck', Q().slerp(rel, .42).multiply(e(-p.neckP, 0, 0))); w[B.neck].add(V(0, 0, p.neckF * .3).applyQuaternion(chest));
    w[B.head].copy(off('neck', 'head')).add(V(0, 0, p.neckF)).applyQuaternion(q[B.neck]).add(w[B.neck]); q[B.head].copy(hq);
    const minHead = .46; if (w[B.head].y < minHead - .1 * Math.abs(p.headP)) w[B.head].y = minHead - .1 * Math.abs(p.headP);
    chain('head', 'jaw', e(-JAW_OPEN + .02 + clamp(p.jaw, 0, 1) * .98, 0, 0));
    for (const [s, k] of [['L', 1], ['R', -1]]) { const tw = this['tw' + s]; chain('head', 'ear' + s, e(-p.earB * .55 + p['ear' + s] * .3 - tw * .22, k * (-p.earB * 1.15 + p['ear' + s] * .5) - k * tw * .4, -k * p.earB * .75, 'YXZ')); }

    // legs
    const upC = V(0, 1, 0).applyQuaternion(chest), upP = V(0, 1, 0).applyQuaternion(q0);
    for (const [s, k] of [['L', 1], ['R', -1]]) {
      { const l = 'F' + s, f = this.feet[l], [a, b, c, d] = ['scap', 'hum', 'rad', 'paw'].map(n => B[n + s]);
        chain('chest', 'scap' + s, Q()); chain('scap' + s, 'hum' + s, Q());
        const bs = p[l + 'b'], at = f.at.clone(); at.y += p.jump * (p[l + 'g'] > .5 ? .92 : 1);
        if (bs > .001) at.lerp(V(p[l + 'x'], p[l + 'y'], p[l + 'z']).sub(J.chest).applyQuaternion(chest).add(w[B.chest]), bs);
        const air = f.air, fq = Q().setFromAxisAngle(Y, this.heading).multiply(e(p[l + 'p'] + (f.bendy || 0) * 1.0 + Math.max(0, (f.push || 0) - .7) * 1.6, 0, 0));
        const gw = V(0, .22, -.09).applyQuaternion(fq).add(at), wr = gw.lerp(at, air);
        this.leg('hum' + s, 'rad' + s, 'paw' + s, wr, V(k * .22, -.1, -1).applyQuaternion(chest), .13, b);
        const fore = q[c].clone().multiply(e(.18 + p[l + 'p'], 0, 0)); q[d].copy(fq).slerp(fore, air); w[d].copy(off('rad' + s, 'paw' + s)).applyQuaternion(q[c]).add(w[c]);
      }
      { const l = 'H' + s, f = this.feet[l], a = B['fem' + s], b = B['tib' + s], c = B['met' + s], d = B['toe' + s];
        chain('pelvis', 'fem' + s, Q());
        const bs = p[l + 'b'], at = f.at.clone(); at.y += p.jump * (p[l + 'g'] > .5 ? .92 : 1);
        if (bs > .001) at.lerp(V(p[l + 'x'], p[l + 'y'], p[l + 'z']).sub(J.pelvis).applyQuaternion(q0).add(w[B.pelvis]), bs);
        const air = f.air, hd = Q().setFromAxisAngle(Y, this.heading + clamp((Math.abs(p[l + 'x']) - .24) * 1.6, 0, .7) * k), push = Math.max(0, (f.push || 0) - .55) * 1.3 + (f.bendy || 0) * .7;
        const mq = hd.clone().multiply(e(p[l + 'p'] + push, 0, 0)), hk = V(0, .32, -.16).applyQuaternion(mq).add(at).lerp(at, air);
        this.leg('fem' + s, 'tib' + s, 'met' + s, hk, V(k * (.25 + clamp(Math.abs(p[l + 'x']) - .24, 0, .3) * 3), .0, 1).applyQuaternion(Q().setFromAxisAngle(Y, this.heading + p.yaw).slerp(q0, Math.max(air, bs))), .06, a);
        const shin = q[b].clone().multiply(e(.12 + p[l + 'p'], 0, 0)); q[c].copy(mq).slerp(shin, air); w[c].copy(off('tib' + s, 'met' + s)).applyQuaternion(q[b]).add(w[b]);
        w[d].copy(off('met' + s, 'toe' + s)).applyQuaternion(q[c]).add(w[c]); for (let i = 0; i < 6 && w[d].y < .05; i++) { q[c].premultiply(Q().setFromAxisAngle(V(0, w[c].y - w[d].y, 0).cross(w[d].clone().sub(w[c])).normalize().negate(), .16)); w[d].copy(off('met' + s, 'toe' + s)).applyQuaternion(q[c]).add(w[c]); } q[d].copy(hd).multiply(e(push * .55, 0, 0)).slerp(q[c].clone().multiply(e(.35, 0, 0)), air);
      }
    }
    // tail: a chain of bends with a travelling wave, that trails behind turns and never sinks into the floor
    let par = 'pelvis', tq = q0.clone();
    for (let i = 0; i < 8; i++) {
      const n = 'tail' + i, u = i / 7, wave = Math.sin(T * p.tailF - i * .55) * p.tailW * (.25 + u);
      const dq = i ? e(p.tailC / 8 + Math.sin(T * p.tailF * .63 - i * .4) * p.tailW * .18, -(p.tailYC / 8 + wave + this.tailLag * .1), 0) : e(p.tailP, -p.tailY - this.tailLag * .3, 0);
      w[B[n]].copy(off(par, n)).applyQuaternion(i ? q[B[par]] : q0).add(w[B[par]]); tq = tq.clone().multiply(dq);
      const nx = i < 7 ? off(n, 'tail' + (i + 1)) : V(...TAIL_END).sub(J.tail7), end = nx.clone().applyQuaternion(tq).add(w[B[n]]), fl = .11;
      if (end.y < fl) { const dir = end.clone().sub(w[B[n]]), l = dir.length(), y = clamp(fl - w[B[n]].y, -l * .98, l * .98), h = Math.hypot(dir.x, dir.z) || 1, r = Math.sqrt(l * l - y * y) / h; const nd = V(dir.x * r, y, dir.z * r); tq.premultiply(Q().setFromUnitVectors(dir.normalize(), nd.normalize())); }
      q[B[n]].copy(tq); par = n;
    }
    // matrices
    const S = this.scale; S[B.chest] = 1 + br * .012; S[B.spine2] = 1 + br * .026; S[B.spine1] = 1 + br * .02;
    const m = V(); BONES.forEach((n, i) => { const b = this.cat.bones[i]; b.matrixWorld.compose(w[i], q[i], m.setScalar(S[i])); });
    this.cat.skin.skeleton.update();
    // eyes
    const slow = Math.min(1, this.blink * 2.2) * (this.blink > 0 ? 1 : 0), hm = this.cat.bones[B.head].matrixWorld;
    for (const y of this.cat.eyes) {
      y.pivot.matrix.copy(hm); y.pivot.matrixWorldNeedsUpdate = true; y.pivot.updateMatrixWorld(true);
      y.setLid(clamp(p[y.k > 0 ? 'lidL' : 'lidR'] * (1 - slow), 0, 1)); y.ball.material.userData.u.uPupil.value = this.pupil;
      const g = y.socket.worldToLocal(this.gaze.clone()).normalize(), yaw = clamp(Math.atan2(g.x, g.z), -.42, .42), pt = clamp(Math.asin(clamp(g.y, -1, 1)), -.3, .3);
      y.ball.rotation.set(-pt * this.gazeW, (yaw * this.gazeW) + y.k * .19, 0, 'YXZ');
    }
    this.cat.uniforms.uTime.value = T; this.cat.uniforms.uSwell.value = p.fluff; this.cat.uniforms.uTongue.value = p.tongue * .16;
  }

  leg(a, b, c, target, pole, give, ia) {
    target.y = Math.max(target.y, .10); const { q, w } = this, l1 = off(a, b).length(), l2 = off(b, c).length(), A = w[ia], d = target.clone().sub(A); let D = d.length();
    const reach = (l1 + l2) * .985; if (D > reach) { A.addScaledVector(d.clone().normalize(), Math.min(give, D - reach)); d.copy(target).sub(A); D = d.length(); } // the shoulder blade slides
    D = clamp(D, Math.abs(l1 - l2) + .02, reach); d.normalize();
    const ca = clamp((l1 * l1 + D * D - l2 * l2) / (2 * l1 * D), -1, 1), pp = pole.clone().addScaledVector(d, -pole.dot(d)).normalize();
    const knee = () => A.clone().addScaledVector(d, l1 * ca).addScaledVector(pp, l1 * Math.sqrt(1 - ca * ca)); let mid = knee(); for (let i = 0; i < 6 && mid.y < .1; i++) { pp.y += .35; pp.addScaledVector(d, -pp.dot(d)).normalize(); mid = knee(); } // elbows and knees stay above the floor
    const end = A.clone().addScaledVector(d, D);
    q[B[a]].setFromRotationMatrix(basis(mid.clone().sub(A), pp).multiply(this.bi[a])); q[B[b]].setFromRotationMatrix(basis(end.clone().sub(mid), pp).multiply(this.bi[b])); w[B[b]].copy(mid);
  }
  headPoint(x = 0, y = .16, z = .2) { return V(x, y, z).applyQuaternion(this.q[B.head]).add(this.w[B.head]); }
}
