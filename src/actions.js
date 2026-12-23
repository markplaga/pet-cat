// What the kitten can do. Each action is a function of time that sets pose targets; it returns true when finished.
// a = { t, dt, rig, mind, first, side, mem } -- `mem` is private to one run of the action.
import { REST } from './rig.js';
const { sin, cos, PI, max, min, abs } = Math;
const ss = (a, b, x) => { const t = min(1, max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const bump = (x, a, b, f = .2) => ss(a, a + f, x) * ss(b, b - f, x);
const legs = (o) => { const r = {}; for (const [k, v] of Object.entries(o)) for (const [i, n] of ['x', 'y', 'z', 'p', 'g', 'b'].entries()) if (v[i] !== undefined) r[k + n] = v[i]; return r; };

export const POSE = {
  stand: {},
  sit: { hipY: .44, chestY: 1.10, z: .22, arch: -.10, neckP: .1, tailP: -.2, tailC: .2, tailY: .9, tailYC: 3.3, tailW: .10, ...legs({ FL: [.17, 0, .42], FR: [-.17, 0, .42], HL: [.32, 0, .02, -.95], HR: [-.32, 0, .02, -.95] }) },
  crouch: { hipY: .72, chestY: .60, arch: .25, z: -.05, neckF: .05, tailP: .1, tailC: -.2, tailW: .25, tailF: 3.2, ...legs({ FL: [.23, 0, -.95], FR: [-.23, 0, -.95], HL: [.26, 0, -.36, -.40], HR: [-.26, 0, -.36, -.40] }) },
  lie: { hipY: .42, chestY: .48, arch: .0, tailP: -.1, tailC: .1, tailY: .4, tailYC: 1.2, tailW: .12, ...legs({ FL: [.20, 0, 1.02], FR: [-.20, 0, 1.02], HL: [.40, 0, -.22, -.95], HR: [-.40, 0, -.22, -.95] }) },
  loaf: { hipY: .38, chestY: .40, arch: .30, z: .02, tailP: -.1, tailC: .1, tailY: .7, tailYC: 2.0, tailW: .05, ...legs({ FL: [.12, 0, .50], FR: [-.12, 0, .50], HL: [.36, 0, -.28, -.95], HR: [-.36, 0, -.28, -.95] }) },
  curl: { hipY: .37, chestY: .38, roll: .55, bendY: 1.9, arch: .5, headFree: 1, headP: -.75, headY: .75, headR: .35, neckP: -.4, tailP: -.1, tailC: 0, tailY: -.9, tailYC: -2.6, tailW: .02, lidL: 0, lidR: 0,
    ...legs({ FL: [.20, .78, .72, .6, 0, 1], FR: [-.12, .74, .74, .6, 0, 1], HL: [.24, .72, -.22, .4, 0, 1], HR: [-.10, .72, -.20, .4, 0, 1] }) },
  back: { hipY: .40, chestY: .42, roll: PI * .94, arch: .30, headFree: 1, headP: -.35, tailP: -.6, tailC: .5, tailW: .25,
    ...legs({ FL: [.24, .66, .60, 1.0, 0, 1], FR: [-.24, .66, .60, 1.0, 0, 1], HL: [.36, .55, -.44, .7, 0, 1], HR: [-.36, .55, -.44, .7, 0, 1] }) },
  tall: { hipY: 1.02, chestY: 1.98, z: .30, arch: .05, tailP: -.5, tailC: 1.2, tailW: .15, ...legs({ HL: [.26, 0, -.22, -.2], HR: [-.26, 0, -.22, -.2], FL: [.17, 1.95, .62, .7, 0, 0], FR: [-.17, 1.95, .62, .7, 0, 0] }) },
};
export const pose = n => ({ ...REST, ...POSE[n] });
const base = (rig, n, o) => { const lidL = rig.t.lidL, lidR = rig.t.lidR; rig.set({ ...REST, ...POSE[n], ...o }); };
const L = (s, o) => { const r = {}; for (const k in o) r[s + k] = o[k]; return r; };

export const ACTIONS = {
  stand: { label: 'Stand', idle: true, run: a => { base(a.rig, 'stand'); return a.t > (a.dur ??= 3 + Math.random() * 3); } },
  sit: { label: 'Sit', idle: true, look: 1, run: a => { base(a.rig, 'sit', { headR: .10 * sin(a.t * .5) }); return a.t > (a.dur ??= 7 + Math.random() * 6); } },
  lie: { label: 'Lie down', idle: true, look: 1, run: a => { base(a.rig, 'lie', { lidL: .68, lidR: .68 }); return a.t > (a.dur ??= 9 + Math.random() * 6); } },
  loaf: { label: 'Loaf', idle: true, look: .7, run: a => { base(a.rig, 'loaf', { lidL: .45 + .15 * sin(a.t * .4), lidR: .45 + .15 * sin(a.t * .4), headP: .02 }); return a.t > (a.dur ??= 11 + Math.random() * 6); } },
  sleep: { label: 'Sleep', idle: true, look: 0, run: a => { base(a.rig, a.t < 1.1 ? 'lie' : 'curl', a.t < 1.1 ? { lidL: .3, lidR: .3 } : {}); a.rig.breathRate = .55; if (a.t > 6 && sin(a.t * .7) > .985) a.rig.twL = 1; return a.t > (a.dur ??= 26); } },

  stretch: { label: 'Stretch', look: 0, run: a => {
    const t = a.t; // front down, then hind legs one at a time
    if (t < 3.1) { const k = ss(0, 1.3, t) * ss(3.1, 2.5, t); base(a.rig, 'stand', { hipY: 1.12 + .10 * k, chestY: 1.17 - .68 * k, arch: -.34 * k, z: -.25 * k, headP: .45 * k, neckP: .2 * k, tailP: .5 + .5 * k, tailC: .9 + .5 * k, lidL: .82 - .8 * k, lidR: .82 - .8 * k, earB: .7 * k, jaw: .9 * bump(t, 1.2, 2.6, .4), tongue: .5 * bump(t, 1.4, 2.4, .3), ...L('FL', { z: .56 + .50 * k, p: 0 }), ...L('FR', { z: .56 + .50 * k }) }); }
    else { const u = t - 3.1, k = bump(u, 0, 2.6, .8), s = a.side > 0 ? 'HL' : 'HR'; base(a.rig, 'stand', { z: .28 * k, hipY: 1.12 - .06 * k, chestY: 1.17 + .08 * k, arch: -.32 * k, headP: .3 * k, lidL: .82 - .5 * k, lidR: .82 - .5 * k, tailP: .5 - .3 * k, ...L(s, { z: -.64 - .62 * k, y: .10 * k + .06 * k * sin(u * 26), p: .9 * k, g: k > .3 ? 0 : 1 }) }); }
    return t > 6; } },

  roll: { label: 'Roll over', look: .35, run: a => {
    const t = a.t, D = a.dur ??= 9, s = a.side;
    if (t < .9) base(a.rig, 'lie');
    else if (t < D - 1.3) {
      const w = sin((t - .9) * 2.3) * ss(1.6, 2.4, t), pw = (o) => sin(t * 5 + o) * .06; base(a.rig, 'back', { roll: s * (PI * .94 + w * .30), bendY: w * .45, twist: -w * .3, x: -s * .55 * ss(.9, 2, t), headR: w * .3, headY: w * .3, lidL: .6 + .2 * w, lidR: .6 + .2 * w, earB: .25,
        FLy: .66 + pw(0), FRy: .66 + pw(2), HLy: .52 + pw(4), HRy: .52 + pw(1), FLz: .60 + pw(1) , FRz: .60 - pw(1), HLz: -.42 + pw(3), HRz: -.42 - pw(3), jaw: .12 * ss(2, 3, t) });
    } else base(a.rig, 'lie', { x: -s * .55 });
    return t > D; } },

  groom: { label: 'Wash face', look: 0, run: a => {
    const t = a.t, D = a.dur ??= 9.5, s = a.side > 0 ? 'L' : 'R', k = a.side, on = ss(.7, 1.3, t) * ss(D - .2, D - .9, t);
    const ph = max(0, t - 1.3) % 3.2, wipe = ss(1.45, 1.8, ph) * ss(3.15, 2.85, ph), lick = 1 - wipe, c = sin(t * 9.5), w = sin((ph - 1.5) * 5.2);
    const o = {}; // the paw comes to the mouth, is licked, then sweeps over ear and cheek
    if (on > .1) Object.assign(o, L('F' + s, { g: 0, x: k * (.09 + .15 * wipe), y: 1.17 + .025 * c * lick + wipe * (.24 + .15 * w), z: .92 - .07 * wipe, p: -.55 * lick + .55 * wipe }));
    base(a.rig, 'sit', { ...o, headP: (-.42 - .05 * c * lick - .12 * wipe) * on, headY: k * (.14 * lick - .10 * wipe) * on, headR: k * (.10 * lick + (.34 + .10 * w) * wipe) * on, jaw: on * lick * (.30 + .10 * c), tongue: on * lick * max(0, .5 + .6 * c), lidL: .82 - on * (.5 + .3 * wipe), lidR: .82 - on * (.5 + .3 * wipe), earB: on * wipe * .5 });
    return t > D; } },

  washside: { label: 'Wash flank', look: 0, run: a => {
    const t = a.t, D = a.dur ??= 7, k = a.side, on = ss(.8, 1.7, t) * ss(D, D - .9, t), c = sin(t * 8.5);
    base(a.rig, 'sit', { bendY: k * .75 * on, headFree: on, headY: k * 1.15 * on, headP: (-.52 + .13 * c) * on, headR: k * .30 * on, neckP: -.3 * on, jaw: on * (.26 + .1 * c), tongue: on * max(0, .5 - .6 * c), lidL: .82 - .55 * on, lidR: .82 - .55 * on, earB: .2 * on });
    return t > D; } },

  scratch: { label: 'Scratch ear', look: 0, run: a => {
    const t = a.t, D = a.dur ??= 4.6, k = a.side, s = k > 0 ? 'L' : 'R', on = ss(.6, 1.1, t) * ss(D, D - .6, t), f = sin(t * 34);
    base(a.rig, 'sit', { bendY: k * .5 * on, chestY: 1.10 - .16 * on, headR: k * .75 * on, headP: -.15 * on, headY: k * .30 * on, lidL: .82 - .75 * on, lidR: .82 - .75 * on, earB: .6 * on, ...(on > .3 ? L('H' + s, { g: 0, x: k * (.42 + .03 * f), y: .92 + .10 * f, z: .34, p: .1 }) : {}) });
    a.rig.rate[`H${s}y`] = on > .3 ? 34 : undefined; return t > D && !(a.rig.rate[`H${s}y`] = undefined); } },

  shake: { label: 'Shake off', look: 0, run: a => {
    const t = a.t, e = bump(t, .3, 1.7, .4), w = sin(t * 31), w2 = sin(t * 31 - 1.3), w3 = sin(t * 31 - 2.6); for (const q of ['headR', 'roll', 'twist', 'earL', 'earR']) a.rig.rate[q] = t > 2.0 ? undefined : 38;
    base(a.rig, 'stand', { headR: .62 * w * e, twist: .30 * w2 * e, roll: .13 * w3 * e, lidL: .82 - .8 * e, lidR: .82 - .8 * e, earL: w2 * e, earR: -w2 * e, tailW: .16 + .4 * e, tailF: 1.6 + 14 * e, fluff: .35 * ss(.4, 1.4, t), headP: -.1 * e }); return t > 2.4; } },

  yawn: { label: 'Yawn', look: .3, run: a => {
    const t = a.t, k = ss(.4, 1.3, t) * ss(2.9, 2.3, t); base(a.rig, a.mem.p ??= a.from === 'lie' || a.from === 'loaf' ? 'lie' : 'sit', { jaw: 1 * k, tongue: .55 * k, headP: .38 * k, lidL: .82 - .82 * k, lidR: .82 - .82 * k, earB: .75 * k }); return t > 3.6; } },

  meow: { label: 'Meow', look: 1, run: a => {
    const t = a.t; if (a.first) a.mind.say('meow'); const k = bump(t, .06, .72, .16); base(a.rig, a.mem.p ??= ['sit', 'lie', 'loaf'].includes(a.from) ? a.from : 'stand', { jaw: .62 * k, headP: .14 * k, tongue: .1 * k, tailP: a.from === 'stand' ? .95 : undefined ?? -.1 }); return t > 1.4; } },

  knead: { label: 'Make biscuits', look: .4, run: a => {
    const t = a.t, D = a.dur ??= 10, w = sin(t * 4.2), o = {}; if (a.first) a.mind.purr(1);
    for (const [s, k] of [['FL', 1], ['FR', -1]]) { const u = max(0, w * k); Object.assign(o, L(s, { x: .15 * k, z: .80 - u * .04, y: u * .13, p: .5 * u, g: 1 })); }
    base(a.rig, 'crouch', { hipY: .52, chestY: .86, z: .12, arch: -.08, ...o, HLz: -.12, HRz: -.12, HLp: -.95, HRp: -.95, HLx: .34, HRx: -.34, chestY_: 0, twist: .05 * w, headP: -.10, headR: .05 * w, lidL: .26, lidR: .26, earB: .1, tailC: 1, tailP: 0, tailW: .1, tailF: 1.2 }); return t > D; } },

  pounce: { label: 'Pounce', look: 1, run: a => {
    const { t, rig, mind } = a; // hunker, wiggle, spring, land on it
    if (t < 1.5) { const w = sin(t * 15) * ss(.5, .9, t); base(rig, 'crouch', { hipY: .74, chestY: .50, x: .05 * w, yaw: .07 * w, headP: .05, earB: -.15, tailW: .35, tailF: 6, lidL: 1, lidR: 1 }); rig.pupilT = 1; mind.face(4); a.mem.hit = false; }
    else { const u = (t - 1.5) / .46; if (a.mem.d === undefined) { a.mem.d = min(2.6, max(1.1, mind.toyDist() - .55)); a.mem.h = min(1.5, max(.45, mind.toyHigh() * .7)); }
      if (u < 1) { mind.slide(a.mem.d / .46 * a.dt); const o = legs({ FL: [.16, .95, 1.25, .2, 0, 1], FR: [-.16, .95, 1.25, .2, 0, 1], HL: [.24, .62, -1.25, .5, 0, 1], HR: [-.24, .62, -1.25, .5, 0, 1] }); base(rig, 'stand', { ...o, jump: a.mem.h * 4 * u * (1 - u), hipY: .95, chestY: 1.2 - .5 * u, arch: -.2, lidL: 1, lidR: 1, tailP: .2, tailC: -.2 }); if (u > .45 && !a.mem.hit) a.mem.hit = mind.hitToy(1.5); }
      else { const e = t - 1.96; base(rig, 'crouch', { jump: 0, chestY: .50, hipY: .82, headP: -.35 * ss(.8, .1, e), FLz: .95, FRz: .95, FLx: .12, FRx: -.12, lidL: 1, lidR: 1 }); if (e > .05 && !a.mem.hit) a.mem.hit = mind.hitToy(1.3) || 1; } }
    return t > 3.1; } },

  swat: { label: 'Swat', look: 1, run: a => {
    const { t, rig, mind } = a, tgt = mind.toyLocal(), high = tgt.y > 1.55, k = a.mem.k ??= tgt.x > 0 ? 1 : -1, s = k > 0 ? 'FL' : 'FR';
    const u = t % .62, wind = ss(0, .16, u) * ss(.24, .17, u), hit = ss(.17, .24, u) * ss(.52, .34, u); const o = {};
    const p = a.mem.p ??= high ? 'tall' : a.from === 'sit' || Math.random() < .5 ? 'sit' : 'stand', reach = { x: max(-.55, min(.55, tgt.x)), y: max(.12, min(high ? 2.75 : 1.65, tgt.y)), z: max(.55, min(1.30, tgt.z)) };
    if (t < 1.86) { Object.assign(o, L(s, { g: 0, x: k * .26 * wind + reach.x * hit + (1 - wind - hit) * k * .18, y: wind * (reach.y * .7 + .35) + reach.y * hit + (1 - wind - hit) * (p === 'tall' ? 1.7 : .6), z: .62 * wind + reach.z * hit + (1 - wind - hit) * .65, p: .9 * wind - .5 * hit })); for (const q of 'xyzp') rig.rate[s + q] = 30; if (hit > .7) mind.hitToy(.55, k); }
    else for (const q of 'xyzp') rig.rate[s + q] = undefined;
    base(rig, p, { ...o, lidL: 1, lidR: 1, earB: -.1, twist: -k * .12 * hit, roll: 0, tailW: .28, tailF: 5, ...(p === 'tall' ? {} : { z: (p === 'sit' ? .22 : 0) + .10 * hit }) }); rig.pupilT = 1; mind.face(3);
    return t > 2.05; } },

  beg: { label: 'Stand tall', look: 1, run: a => { const t = a.t, D = a.dur ??= 4.5, w = sin(t * 7) * .05; base(a.rig, t < D - .7 && t > .35 ? 'tall' : 'sit', t < D - .7 && t > .35 ? { FLy: 1.55 + w, FRy: 1.55 - w, FLz: .72, FRz: .72, hipY: 1.0, chestY: 1.93, lidL: .95, lidR: .95 } : {}); return t > D; } },

  arch: { label: 'Arch back', look: 1, run: a => { const t = a.t, D = a.dur ??= 3.6, k = ss(.1, .5, t) * ss(D, D - .7, t); if (a.first) a.mind.say('hiss'); base(a.rig, 'stand', { hipY: 1.12 + .10 * k, chestY: 1.17 + .04 * k, arch: 1.25 * k, neckP: .5 * k, fluff: .85 * k, earB: 1 * k, jaw: .35 * bump(t, .3, 1.6), tailP: .5 + .5 * k, tailC: .9 - .7 * k, tailW: .06, FLz: .56 - .22 * k, FRz: .56 - .22 * k, HLz: -.64 + .22 * k, HRz: -.64 + .22 * k, x: .12 * sin(t * 2) * k, lidL: 1, lidR: 1 }); a.rig.pupilT = .95; return t > D; } },

  chase: { label: 'Chase tail', look: 0, move: true, run: a => { const t = a.t, D = a.dur ??= 4.2, k = a.side, on = ss(.1, .6, t) * ss(D, D - .5, t); a.mind.gait('trot', .8 * on + .01); a.rig.heading += k * a.dt * 5.0 * on; a.mind.slide(.75 * a.dt * on); a.rig.set({ bendY: k * 1.15 * on, headFree: on, headY: k * .75 * on, headP: -.1 * on, tailP: .1, tailC: 0, tailY: -k * 1.0 * on, tailYC: -k * 1.5 * on, lidL: 1, lidR: 1 }); return t > D; } },

  nuzzle: { label: 'Head bump', look: 1, run: a => { const t = a.t, D = a.dur ??= 5, w = sin(t * 2.4), on = ss(.2, .8, t) * ss(D, D - .7, t); if (a.first) a.mind.purr(1); base(a.rig, 'stand', { headR: .42 * w * on, headP: .22 * on, headY: .18 * w * on, chestY: 1.17 + .06 * on, neckF: .12 * on, lidL: .82 - .7 * on, lidR: .82 - .7 * on, roll: .08 * w * on, tailP: 1.0, tailC: .3, earB: .25 * on, x: .10 * w * on }); return t > D; } },

  sniff: { label: 'Sniff', look: 0, run: a => { const t = a.t, D = a.dur ??= 4, on = ss(0, .7, t) * ss(D, D - .6, t), c = sin(t * 13); base(a.rig, 'stand', { chestY: 1.17 - .30 * on, headP: (-.62 + .02 * c) * on, neckP: -.75 * on, neckF: .08 * on, headY: .35 * sin(t * 1.3) * on, FLz: .56 + .08 * on, tailP: .3, earB: -.1 }); return t > D; } },

  hop: { label: 'Zoomies', look: 0, move: true, run: a => a.mind.zoom(a) },
  walk: { label: 'Walk', look: .5, move: true, run: a => a.mind.stroll(a) },
};
