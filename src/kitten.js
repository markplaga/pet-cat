// Builds a kitten: one skinned skin mesh, up to 170,000 strands of fur, eyes with lids, whiskers, tongue and teeth.
import * as THREE from 'three';
import { JOINTS, BONES, B, TAIL_END, JAW_OPEN } from './skeleton.js';
import { ell, cone, dist, smin, mesh } from './sdf.js';
import { furMaterial, skinMaterial, eyeMaterial, lidMaterial, depthMaterial } from './fur.js';

const { sin, cos, abs, min, max, sqrt, hypot, exp, PI } = Math;
const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
const ss = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
const mix3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
const rng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const hash = (x, y, z) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 1274126177) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
function noise(x, y, z) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z); x -= i; y -= j; z -= k;
  x = x * x * (3 - 2 * x); y = y * y * (3 - 2 * y); z = z * z * (3 - 2 * z);
  const l = (a, b, c) => mix(mix(hash(a, b, c), hash(a + 1, b, c), x), mix(hash(a, b + 1, c), hash(a + 1, b + 1, c), x), y);
  return mix(l(i, j, k), l(i, j, k + 1), z);
}
const lin = c => c.map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4);

export const EYE = { x: .166, y: 1.672, z: 1.300, r: .118 };

/* ---------- shape ---------- */
function solid(o) {
  const G = [], g = (k, ...prims) => G.push({ k, prims });
  const f = o.face ?? 1;
  g(.16,
    ell('pelvis', [0, 1.07, -.66], [.29, .31, .32]), ell('spine1', [0, 1.05, -.32], [.32, .33, .38]),
    ell('spine2', [0, 1.03, .05], [.33, .35, .40]), ell('chest', [0, 1.05, .40], [.29, .35, .33]),
    cone('neck', [0, 1.20, .48], [0, 1.46, .86], .28, .25));
  g(.10,
    ell('head', [0, 1.70, 1.05], [.375 * f, .345, .37]),
    ell('head', [.185, 1.555, 1.13], [.19 * f, .17, .21]), ell('head', [-.185, 1.555, 1.13], [.19 * f, .17, .21]),
    ell('head', [0, 1.80, 1.20], [.23, .18, .2]),
    cone('head', [0, 1.72, 1.34], [0, 1.595, 1.475], .066, .056),
    ell('head', [.066, 1.525, 1.445], [.088, .070, .088], { kk: .022 }), ell('head', [-.066, 1.525, 1.445], [.088, .070, .088], { kk: .022 }));
  const jr = (y, z) => { const c = cos(JAW_OPEN), s = sin(JAW_OPEN), J = JOINTS.jaw; y -= J[1]; z -= J[2]; return [0, J[1] + c * y - s * z, J[2] + s * y + c * z]; };
  g(.05, cone('jaw', jr(1.45, 1.17), jr(1.445, 1.375), .125, .062), ell('jaw', jr(1.445, 1.415), [.075, .046, .07], { rx: JAW_OPEN }));
  for (const [s, k] of [['L', 1], ['R', -1]]) {
    const p = [];
    p.push(cone('hum' + s, [.165 * k, 1.08, .45], [.215 * k, .68, .37], .18, .125), cone('rad' + s, [.22 * k, .67, .365], [.205 * k, .26, .465], .120, .088),
      cone('paw' + s, [.21 * k, .2, .48], [.21 * k, .115, .56], .086, .092));
    [[-.066, .625], [-.024, .665], [.024, .665], [.066, .625]].forEach(([x, z]) => p.push(ell('paw' + s, [.21 * k + x, .076, z], [.036, .062, .062], { kk: .03 })));
    g(.09, ...p);
    const h = [];
    h.push(cone('fem' + s, [.165 * k, 1.0, -.60], [.245 * k, .69, -.40], .235, .15), cone('tib' + s, [.25 * k, .67, -.38], [.23 * k, .35, -.77], .14, .078),
      cone('met' + s, [.23 * k, .33, -.79], [.23 * k, .13, -.66], .072, .070), cone('toe' + s, [.23 * k, .105, -.64], [.23 * k, .095, -.56], .080, .084));
    [[-.063, -.485], [-.023, -.445], [.023, -.445], [.063, -.485]].forEach(([x, z]) => h.push(ell('toe' + s, [.23 * k + x, .072, z], [.035, .058, .060], { kk: .03 })));
    g(.09, ...h);
  }
  const t = [], T = i => i < 8 ? JOINTS['tail' + i] : TAIL_END;
  for (let i = 0; i < 8; i++) t.push(cone('tail' + i, T(i), T(i + 1), .098 - i * .004, .094 - i * .004));
  g(.05, ...t);
  for (const q of G) { // bounding balls, to skip far groups
    let lo = [9, 9, 9], hi = [-9, -9, -9];
    for (const p of q.prims) for (const [c, r] of p.t ? [[p.a, p.ra], [p.b, p.rb]] : [[p.c, max(...p.r)]]) for (let i = 0; i < 3; i++) { lo[i] = min(lo[i], c[i] - r); hi[i] = max(hi[i], c[i] + r); }
    q.c = lo.map((v, i) => (v + hi[i]) / 2); q.R = hypot(...hi.map((v, i) => (v - lo[i]) / 2));
  }
  const E2 = EYE.r * 1.03;
  const field = (x, y, z) => {
    let d = 9;
    for (const q of G) {
      const far = hypot(x - q.c[0], y - q.c[1], z - q.c[2]) - q.R; if (far > d + .1 && far > .05) { continue; }
      let e = 9; for (const p of q.prims) { const v = dist(p, x, y, z); e = e > 8 ? v : smin(e, v, p.kk ?? q.k); }
      d = d > 8 ? e : smin(d, e, .07);
    }
    if (z > 1.1 && y > 1.4) { const e = hypot(abs(x) - EYE.x, y - EYE.y, z - EYE.z) - E2; d = max(d, -e); }
    return d;
  };
  return { field, prims: G.flatMap(q => q.prims) };
}

function weights(prims, x, y, z) {
  const best = new Map();
  for (const p of prims) { const d = dist(p, x, y, z), i = B[p.bone]; if (!(best.get(i) <= d)) best.set(i, d); }
  const a = [...best].sort((u, v) => u[1] - v[1]).slice(0, 4), m = a[0][1], k = y > 1.35 && z > 1 ? .018 : .045;
  let s = 0; const w = a.map(([, d]) => { const e = exp(-(d - m) / k); s += e; return e; });
  return [a.map(q => q[0]), w.map(v => v / s)];
}

/* ---------- fur length, lie and colour ---------- */
const NOSE = [0, 1.60, 1.50];
function fur(bone, p, n, o) { // [length, lie direction]
  const [x, y, z] = p, F = o.fluff;
  if (bone === 'head' || bone === 'jaw') {
    const r = hypot(x, y - NOSE[1], z - NOSE[2]);
    let L = mix(.022, .055, ss(.10, .30, r)); L = mix(L, .11 * F, ss(.32, .5, r));
    L += .10 * F * ss(.22, .34, abs(x)) * ss(1.75, 1.55, y);
    if (bone === 'jaw') L = mix(.035, .12 * F, ss(1.40, 1.2, z));
    const e = hypot(abs(x) - EYE.x, y - EYE.y, z - EYE.z); L *= mix(.45, 1, ss(.14, .24, e));
    return [L, [x * 1.1, y - NOSE[1] + (bone === 'jaw' ? -.2 : 0), z - NOSE[2] - .02]];
  }
  if (bone === 'neck') return [.23 * F, [0, -.6, y < 1.25 ? -.1 : -.8]];
  if (bone[0] === 't' && bone[1] === 'a') return [mix(.15, .24, clamp((-z - .9) / .7)) * F * o.tail, [n[0] * .35, n[1] * .35, -1]];
  const s = bone.slice(0, 3);
  if (s === 'hum') return [.15 * F, [0, -1, -.2]];
  if (s === 'rad') return [mix(.055, .11 * F, ss(.35, .65, y)), [0, -1, -.1]];
  if (s === 'paw' || s === 'toe') return [y < .05 && n[1] < -.4 ? .012 : .035, [0, -.5, .8]];
  if (s === 'met') return [.05, [0, -1, .3]];
  if (s === 'fem') return [.18 * F, [0, -.8, -.6]];
  if (s === 'tib') return [mix(.06, .13 * F, ss(.45, .65, y)), [0, -1, -.3]];
  const belly = ss(-.2, -.8, n[1]), front = ss(.45, .7, z) * ss(1.3, 1.1, y);
  return [(.205 + .05 * belly + .10 * front) * F, [n[0] * .1, mix(-.35, -.6, front), mix(-1, -.1, front)]];
}

const C = {
  ginger: {
    name: 'Marmalade', fluff: 1, tail: 1, face: 1, eye: [[.72, .50, .10], [.36, .46, .14]], lid: [.30, .13, .08], nose: [.80, .43, .40], pad: [.86, .52, .48],
    base: [.79, .50, .26], light: [.93, .73, .50], dark: [.60, .31, .12], white: [.97, .95, .91], inner: [.90, .60, .52],
  },
  ragdoll: {
    name: 'Juniper', fluff: 1.28, tail: 1.35, face: 1.04, eye: [[.20, .48, .88], [.46, .72, .95]], lid: [.13, .085, .075], nose: [.42, .27, .26], pad: [.52, .36, .35],
    base: [.88, .81, .72], light: [.96, .93, .87], dark: [.27, .19, .155], white: [.985, .97, .94], inner: [.72, .52, .48],
  },
};
export const COATS = C;
const line = (v, w) => ss(w, w * .35, abs(v));

function paint(kind, bone, p, n, rnd) {
  const c = C[kind], [x, y, z] = p, ax = abs(x), w = (noise(x * 7 + 5, y * 7, z * 7) - .5), s = bone.slice(0, 3);
  const X = ax + w * .05, Y = y + w * .05, Z = z + w * .07;
  let col = mix3(c.base, c.light, clamp(.25 + w * .8 + ss(.1, -.9, n[1]) * .8));
  const head = bone === 'head' || bone === 'jaw';
  if (kind === 'ginger') {
    let d = 0, wh = 0;
    if (head) {
      const u = y - 1.66;
      if (u > .06 && z > .9) d = max(line(X - .035, .022), line(X - .105 - (u - .1) * .12, .024), line(X - .185 - (u - .1) * .25, .022)) * ss(.07, .14, u) * .95;
      if (z <= 1.02 && u > 0) d = max(d, line(X - .06, .035), line(X - .20, .04)) * .9;
      const side = ss(.24, .3, X) * ss(1.36, 1.24, z);
      d = max(d, side * max(line(u + .02 - (1.3 - z) * .18, .022), line(u + .115 - (1.3 - z) * .10, .024), line(u + .215, .02)) * .9);
      const e = hypot(ax - EYE.x, y - EYE.y, z - EYE.z); col = mix3(col, c.light, ss(.20, .14, e) * .75);
      const m = hypot(x * .85, (y - 1.50) * 1.0, (z - 1.46) * .9); wh = ss(.20, .13, m + w * .05);
      wh = max(wh, line(x, .035 + .02 * ss(1.78, 1.6, y)) * ss(1.86, 1.74, y) * ss(1.3, 1.36, z) * .9);
      if (bone === 'jaw' || y < 1.44) wh = 1;
    } else if (s === 'tai') d = ss(.15, .55, sin((Z + .9) * 19)) * .9 + ss(-2.05, -2.2, z) * .4;
    else if (s === 'rad' || s === 'tib' || s === 'hum') { d = ss(.35, .75, sin(Y * 30)) * .75 * ss(.1, .22, y); }
    else if (s === 'fem') d = ss(.3, .7, sin((Z * .8 + Y) * 21)) * .8;
    else if (bone === 'neck') { d = ss(.3, .7, sin((Y - Z * .9) * 22)) * .7; wh = ss(-.05, -.5, n[1] - n[2] * .45); }
    else {
      d = ss(.05, .6, sin(Z * 21 + Y * 3.2 + w * 3)) * ss(.78, 1.0, y) * .85;
      d = max(d, line(X, .06) * ss(.7, .95, n[1]));
      wh = max(ss(-.45, -.85, n[1]), ss(.42, .62, z) * ss(1.32, 1.12, y) * ss(.26, .12, ax + w * .1));
    }
    if (s === 'paw') wh = ss(.30, .20, y + w * .1); if (s === 'rad') wh = ss(.40, .28, y + w * .16);
    if (s === 'toe') wh = 1; if (s === 'met') wh = ss(.34, .24, y);
    col = mix3(col, c.dark, clamp(d) * (.75 + rnd * .25)); col = mix3(col, c.white, clamp(wh));
  } else {
    let d = 0, wh = 0;
    if (head) {
      const m = hypot(x * .9, y - 1.62, (z - 1.48) * .8); d = ss(.40, .13, m + w * .10) * .96;
      if (y > 1.8 && ax > .1) d = max(d, ss(.12, .24, ax) * ss(1.86, 1.95, y));
      wh = max(line(x, .020 + .06 * ss(1.64, 1.54, y) + .035 * ss(1.72, 1.9, y)) * ss(1.3, 1.34, z), ss(.115, .075, hypot(ax - .055, y - 1.50, (z - 1.48) * .8)) * .95);
      if (bone === 'jaw' || y < 1.445) wh = max(wh, .95);
    } else if (s === 'tai') d = ss(-.85, -1.15, z) * .95;
    else if (s === 'rad' || s === 'tib') d = ss(.75, .5, y) * .8; else if (s === 'fem') d = ss(.85, .6, y) * .4;
    else { d = ss(.6, 1, n[1]) * .12 + ss(.2, -.7, z) * .12; wh = ss(.4, .6, z) * .8 + ss(-.3, -.8, n[1]) * .7; }
    if (s === 'paw') wh = 1; if (s === 'rad') wh = ss(.42, .32, y + w * .12); if (s === 'toe' || s === 'met') wh = 1; if (s === 'tib') wh = ss(.42, .32, y + w * .1);
    if (bone === 'neck') { wh = .85 * ss(.3, -.55, n[1] - n[2] * .6); d = 0; }
    col = mix3(col, c.dark, clamp(d)); col = mix3(col, c.white, clamp(wh));
  }
  return col;
}

/* ---------- build ---------- */
export function buildKitten(kind, { strands = 160000, cell = .021 } = {}) {
  const o = C[kind], { field, prims } = solid(o), R = rng(7);
  const pos = [], nor = [], idx = [], col = [], fl = [], kinds = [], si = [], sw = [], domin = [];
  const add = (p, n, c, len, k, ids, w) => {
    pos.push(...p); nor.push(...n); col.push(...lin(c)); fl.push(len); kinds.push(k);
    for (let i = 0; i < 4; i++) { si.push(ids[i] ?? 0); sw.push(w[i] ?? 0); } domin.push(BONES[ids[0]]); return pos.length / 3 - 1;
  };
  const m = mesh(field, [-.62, -.02, -2.5], [.62, 2.15, 1.66], cell);
  const J = JOINTS.jaw;
  for (let i = 0; i < m.pos.length; i += 3) {
    const p = [m.pos[i], m.pos[i + 1], m.pos[i + 2]], n = [m.nor[i], m.nor[i + 1], m.nor[i + 2]];
    const [ids, w] = weights(prims, ...p), b = BONES[ids[0]], s = b.slice(0, 3);
    let k = 0, c = paint(kind, b, p, n, .5), [L] = fur(b, p, n, o);
    const eye = hypot(abs(p[0]) - EYE.x, p[1] - EYE.y, p[2] - EYE.z);
    if (eye < EYE.r * 1.09) { k = 1; c = mix3(c, o.lid, .25); L = 0; }
    // the surfaces that face each other between the lips are the inside of the mouth
    if ((b === 'head' && n[1] < -.75 && p[2] > 1.17 && p[2] < 1.47 && abs(p[0]) < .13 && p[1] < 1.50) || (b === 'jaw' && n[1] > .55 && p[2] > 1.15 && abs(p[0]) < .075)) { k = 1; c = [.62, .30, .30]; L = 0; }
    if ((s === 'paw' || s === 'toe') && n[1] < -.35 && p[1] < .07) {
      const cx = abs(p[0]) - (s === 'paw' ? .21 : .23), z0 = s === 'paw' ? 0 : -1.11, z = p[2] - z0;
      const a = min(...[[-.066, .635], [-.024, .672], [.024, .672], [.066, .635]].map(([u, v]) => hypot((cx - u) / .024, (z - v) / .031)), hypot(cx / .055, (z - .555) / .042));
      if (a < 1.12) { k = 1; c = mix3(o.pad, [.5, .3, .28], ss(.75, 1.12, a) * .6); L = 0; }
    }
    add(p, n, c, L, k, ids, w);
  }
  for (const i of m.idx) idx.push(i);
  const bodyTris = idx.length / 3;

  // ears: a cupped leaf, fur outside, bare pink skin inside
  const earStart = idx.length / 3;
  for (const [bone, k] of [['earL', 1], ['earR', -1]]) {
    const O = JOINTS[bone], U = 14, V = 14, q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-.06, .30 * k, -.20 * k, 'YZX')), v3 = new THREE.Vector3();
    const P = (u, v, back) => {
      const w = .215 * (1 - v) ** .72 * (1 + .55 * v) * (1 - .1 * v), t = back * (.026 * (1 - u ** 4) * (1 - v ** 3) + .001);
      v3.set(u * w * (.70 + .30 * ss(0, .28, v)) + .02 * v * -k, v * .47 - .125 + .05 * u * u * (1 - v) ** 3, u * u * w * .85 - .05 * sin(v * PI) - t - .02).applyQuaternion(q); return [O[0] + v3.x, O[1] + v3.y, O[2] + v3.z];
    };
    for (const back of [0, 1]) {
      const st = pos.length / 3;
      for (let j = 0; j <= V; j++) for (let i = 0; i <= U; i++) {
        const u = i / U * 2 - 1, v = j / V, e = .01, p = P(u, v, back), vv = min(v, .97);
        const a = P(u + e, vv, back), b = P(u - e, vv, back), c = P(u, vv + e, back), d = P(u, vv - e, back);
        const t1 = a.map((x, i) => x - b[i]), t2 = c.map((x, i) => x - d[i]);
        let n = [t1[1] * t2[2] - t1[2] * t2[1], t1[2] * t2[0] - t1[0] * t2[2], t1[0] * t2[1] - t1[1] * t2[0]], l = hypot(...n) * (back ? -1 : 1) || 1; n = n.map(x => x / l);
        const edge = max(abs(u), v), base = ss(.0, .32, v), w = [mix(.15, 1, base), 1 - mix(.15, 1, base)];
        const outer = kind === 'ginger' ? mix3(o.base, o.dark, .25 + .45 * ss(.45, 1, v)) : o.dark;
        const cc = back ? outer : mix3(mix3(o.inner, [.55, .28, .25], ss(.5, 0, v) * .55), outer, ss(.82, 1, edge) * .8);
        add(p, n, cc, back ? .045 : .02, back ? 0 : 2, [B[bone], B.head], w); domin[domin.length - 1] = back ? 'earBack' : 'earIn';
      }
      for (let j = 0; j < V; j++) for (let i = 0; i < U; i++) { const a = st + j * (U + 1) + i, b = a + 1, c = a + U + 1, d = c + 1; back ? idx.push(a, c, b, b, c, d) : idx.push(a, b, c, b, d, c); }
    }
  }
  // nose leather, meshed finely on its own
  {
    const [nx, ny, nz] = [0, 1.592, 1.520], N = [ell('head', [0, ny + .006, nz], [.036, .020, .026]), ell('head', [.020, ny + .003, nz - .008], [.020, .019, .022]), ell('head', [-.020, ny + .003, nz - .008], [.020, .019, .022]), cone('head', [0, ny, nz + .006], [0, ny - .030, nz - .006], .017, .007)];
    const f = (x, y, z) => { let d = 9; for (const p of N) d = d > 8 ? dist(p, x, y, z) : smin(d, dist(p, x, y, z), .012); const a = hypot((abs(x) - .0215) / 1.25, (y - ny + .003) / .8, z - nz - .017) - .0085; return max(d, -a); };
    const q = mesh(f, [-.06, ny - .06, nz - .05], [.06, ny + .05, nz + .05], .0042), st = pos.length / 3;
    for (let i = 0; i < q.pos.length; i += 3) { const p = [q.pos[i], q.pos[i + 1], q.pos[i + 2]], a = hypot(abs(p[0]) - .0215, p[1] - ny + .003, p[2] - nz - .014); add(p, [q.nor[i], q.nor[i + 1], q.nor[i + 2]], mix3([.16, .06, .06], o.nose, ss(.008, .015, a)), 0, 3, [B.head], [1]); }
    for (const i of q.idx) idx.push(st + i);
  }
  // mouth line under the nose, tongue, small teeth
  const tube = (pts, r, c, bone, k = 1, seg = 8) => {
    const cv = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))), g = new THREE.TubeGeometry(cv, 14, 1, seg), P = g.attributes.position, st = pos.length / 3;
    for (let i = 0; i < P.count; i++) { const t = Math.floor(i / (seg + 1)) / 14, ce = cv.getPointAt(t), rr = r(t), n = [g.attributes.normal.getX(i), g.attributes.normal.getY(i), g.attributes.normal.getZ(i)]; add([ce.x + n[0] * rr[0], ce.y + n[1] * rr[1], ce.z + n[2] * (rr[2] ?? rr[1])], n, c, 0, k, [B[bone]], [1]); }
    for (const i of g.index.array) idx.push(st + i);
  };
  const lip = kind === 'ginger' ? [.42, .20, .17] : [.22, .13, .12];
  tube([[0, 1.568, 1.522], [0, 1.545, 1.528], [0, 1.515, 1.522]], () => [.0035, .0035], lip, 'head');
  for (const k of [1, -1]) tube([[0, 1.518, 1.523], [.016 * k, 1.498, 1.528], [.040 * k, 1.487, 1.522], [.072 * k, 1.491, 1.496], [.104 * k, 1.512, 1.452]], t => [.0042 * (1 - t * .5), .0042 * (1 - t * .5)], lip, 'head');
  const jr = (x, y, z) => { const c = cos(JAW_OPEN), s = sin(JAW_OPEN); y -= J[1]; z -= J[2]; return [x, J[1] + c * y - s * z, J[2] + s * y + c * z]; };
  const tongueFrom = pos.length / 3;
  tube([jr(0, 1.470, 1.18), jr(0, 1.487, 1.27), jr(0, 1.487, 1.36), jr(0, 1.480, 1.44)], t => [.050 * sqrt(1 - t ** 6 * .98), .013 * sqrt(1 - t ** 4 * .95)], [.88, .47, .48], 'jaw', 1, 12);
  const tongueTo = pos.length / 3;
  for (const k of [1, -1]) {
    tube([[.045 * k, 1.485, 1.455], [.047 * k, 1.455, 1.463], [.046 * k, 1.425, 1.458]], t => [.011 * (1 - t * .95), .011 * (1 - t * .95)], [.97, .95, .90], 'head', 3);
    tube([jr(.036 * k, 1.470, 1.445), jr(.038 * k, 1.495, 1.455), jr(.038 * k, 1.512, 1.452)], t => [.008 * (1 - t * .95), .008 * (1 - t * .95)], [.97, .95, .90], 'jaw', 3);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.setAttribute('aFur', new THREE.Float32BufferAttribute(fl, 1)); geo.setAttribute('aKind', new THREE.Float32BufferAttribute(kinds, 1));
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4)); geo.setIndex(idx);

  /* fur */
  const tri = [], cum = []; let tot = 0;
  for (let t = 0; t < idx.length / 3; t++) {
    const [a, b, c] = [idx[t * 3], idx[t * 3 + 1], idx[t * 3 + 2]]; if (kinds[a] === 1 || kinds[a] === 3 || kinds[b] === 1 || kinds[c] === 1) continue;
    const L = fl[a]; if (L <= .001) continue; const A = a * 3, D = b * 3, E = c * 3;
    const u = [pos[D] - pos[A], pos[D + 1] - pos[A + 1], pos[D + 2] - pos[A + 2]], v = [pos[E] - pos[A], pos[E + 1] - pos[A + 1], pos[E + 2] - pos[A + 2]];
    const ar = hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 2;
    const face = pos[A + 1] > 1.35 && pos[A + 2] > .95, inn = kinds[a] === 2;
    tot += ar * (inn ? 1.2 : face ? mix(6.5, 2.4, ss(1.35, 1.1, pos[A + 2])) : 1); tri.push(t); cum.push(tot);
  }
  const whisk = 32, N = strands + whisk, root = new Float32Array(N * 3), nr = new Int8Array(N * 4), dr = new Int8Array(N * 4), par = new Float32Array(N * 4), sc = new Uint8Array(N * 4), sI = new Uint8Array(N * 4), sW = new Uint8Array(N * 4);
  const put = (i, p, n, d, L, w, k, c, tip, ids, ws) => {
    root.set(p, i * 3); let l = hypot(...n) || 1; nr.set([n[0] / l * 127, n[1] / l * 127, n[2] / l * 127, k * 40], i * 4); l = hypot(...d) || 1; dr.set([d[0] / l * 127, d[1] / l * 127, d[2] / l * 127, tip * 127], i * 4);
    par.set([L, R(), w, R()], i * 4); sc.set(lin(c).map(v => clamp(sqrt(v)) * 255), i * 4); sI.set(ids, i * 4); sW.set(ws.map(v => Math.round(v * 255)), i * 4);
  };
  for (let i = 0; i < strands; i++) {
    const r = R() * tot; let lo = 0, hi = cum.length - 1; while (lo < hi) { const h = lo + hi >> 1; cum[h] < r ? lo = h + 1 : hi = h; }
    const t = tri[lo] * 3, a = idx[t], b = idx[t + 1], c = idx[t + 2]; let u = R(), v = R(); if (u + v > 1) { u = 1 - u; v = 1 - v; } const w = 1 - u - v;
    const I = (arr, k) => arr[a * 3 + k] * w + arr[b * 3 + k] * u + arr[c * 3 + k] * v, p = [I(pos, 0), I(pos, 1), I(pos, 2)], n = [I(nor, 0), I(nor, 1), I(nor, 2)];
    const ids = si.slice(a * 4, a * 4 + 4), ws = sw.slice(a * 4, a * 4 + 4); let bone = domin[a], L, d, cc, wd = 1, tip = .5;
    if (bone === 'earBack' || bone === 'earIn') {
      const k = p[0] > 0 ? 1 : -1, y = p[1]; cc = [I(col, 0), I(col, 1), I(col, 2)].map(q => q <= .0031 ? q * 12.92 : 1.055 * q ** (1 / 2.4) - .055);
      if (bone === 'earBack') { L = mix(.10, .04, ss(1.86, 2.02, y)); d = [k * .2, 1, -.2]; }
      else { const near = ss(2.18, 1.92, y); L = mix(.03, .17 * o.fluff, near * R()); d = [k * .25, .9, .15]; cc = kind === 'ginger' ? [.96, .88, .78] : [.80, .73, .66]; wd = .5; if (R() < .55) L *= .35; }
    } else {
      [L, d] = fur(bone, p, n, o); cc = paint(kind, bone, p, n, R());
      const g = (noise(p[0] * 16, p[1] * 16, p[2] * 16) - .5) * .7, g2 = (noise(p[0] * 16 + 40, p[1] * 16, p[2] * 16) - .5) * .7, e = L > .1 ? 1 : .35; d = [d[0] + g * e, d[1] + g2 * e, d[2]];
      wd = mix(.42, 1, ss(.035, .14, L));
    }
    const dn = d[0] * n[0] + d[1] * n[1] + d[2] * n[2]; d = d.map((q, k) => q - n[k] * dn); // lie along the skin
    const guard = R() < .1 ? 1.25 : 1, sh = .9 + R() * .2; cc = cc.map(q => clamp(q * sh));
    put(whisk + i, p, n, d, L * (.62 + R() * .5) * guard, wd, 0, cc, tip, ids, ws);
  }
  for (let i = 0; i < whisk; i++) {
    const k = i % 2 ? 1 : -1, j = i >> 1, brow = j >= 13, row = j % 4, q = Math.floor(j / 4), W = [.96, .95, .93];
    if (brow) put(i, [k * (.13 + .02 * (j - 13)), 1.80, 1.345], [k * .2, .5, .8], [k * (.5 + .1 * (j - 13)), 1, .25], .30 + R() * .12, 1, 1, W, .5, [B.head, 0, 0, 0], [1, 0, 0, 0]);
    else put(i, [k * (.075 + .017 * q), 1.555 - row * .017, 1.512 - q * .024], [k * .7, .1, .7], [k, .24 - row * .17 + (R() - .5) * .1, -.10 - q * .10], .50 + R() * .26, 1, 1, W, .5, [B.head, 0, 0, 0], [1, 0, 0, 0]);
  }
  const fg = new THREE.InstancedBufferGeometry(), SEG = 4, vp = [], vi = [];
  for (let j = 0; j <= SEG; j++) { vp.push(-1, j / SEG, 0, 1, j / SEG, 0); if (j < SEG) { const a = j * 2; vi.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
  fg.setAttribute('position', new THREE.Float32BufferAttribute(vp, 3)); fg.setAttribute('normal', new THREE.Float32BufferAttribute(vp, 3)); fg.setIndex(vi);
  const ia = (n, a, s, norm) => fg.setAttribute(n, new THREE.InstancedBufferAttribute(a, s, norm));
  ia('aRoot', root, 3); ia('aN', nr, 4, true); ia('aD', dr, 4, true); ia('aP', par, 4); ia('aC', sc, 4, true); ia('skinIndex', sI, 4, false); ia('skinWeight', sW, 4, true); fg.instanceCount = N;

  /* bones, objects */
  const bones = BONES.map(() => { const b = new THREE.Bone(); b.matrixAutoUpdate = b.matrixWorldAutoUpdate = false; return b; });
  const inv = BONES.map(n => new THREE.Matrix4().makeTranslation(...JOINTS[n].map(v => -v))), skeleton = new THREE.Skeleton(bones, inv);
  const U = { uTime: { value: 0 }, uTouch: { value: new THREE.Vector4(0, -9, 0, 0) }, uStroke: { value: new THREE.Vector3() }, uWind: { value: new THREE.Vector3() }, uPix: { value: .001 }, uSwell: { value: 0 }, uTongue: { value: 0 }, uWide: { value: sqrt(130000 / strands) } };
  const group = new THREE.Group(); group.name = kind;
  const skin = new THREE.SkinnedMesh(geo, skinMaterial(U)); skin.bind(skeleton, new THREE.Matrix4()); skin.castShadow = true; skin.receiveShadow = true; skin.customDepthMaterial = depthMaterial(U); skin.frustumCulled = false;
  const hair = new THREE.SkinnedMesh(fg, furMaterial(U)); hair.bind(skeleton, new THREE.Matrix4()); hair.receiveShadow = true; hair.frustumCulled = false; hair.renderOrder = 1;
  group.add(skin, hair);
  const tg = new Float32Array(pos.length / 3).fill(0); for (let i = tongueFrom; i < tongueTo; i++) tg[i] = clamp((pos[i * 3 + 2] - 1.2) / .22); geo.setAttribute('aTongue', new THREE.BufferAttribute(tg, 1));

  const eyes = [1, -1].map(k => {
    const pivot = new THREE.Group(); pivot.matrixAutoUpdate = false; group.add(pivot);
    const socket = new THREE.Group(); socket.position.set(EYE.x * k - 0, EYE.y - JOINTS.head[1], EYE.z - JOINTS.head[2]); socket.rotation.set(-.07, .30 * k, .02 * k, 'YXZ'); pivot.add(socket);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(EYE.r, 40, 28), eyeMaterial(o.eye)); socket.add(ball); ball.receiveShadow = true;
    const NU = 28, NV = 7, lids = [1, -1].map(up => {
      const g = new THREE.BufferGeometry(), n = (NU + 1) * (NV + 1); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
      const cc = new Float32Array(n * 3), ix = [], rim = lin(o.lid), out = lin(paint(kind, 'head', [EYE.x * k, EYE.y + up * .13, EYE.z + .1], [0, 0, 1], .5).map(v => v * .97));
      for (let j = 0; j <= NV; j++) for (let i = 0; i <= NU; i++) { cc.set(mix3(rim, out, ss(.02, .2, j / NV)), (j * (NU + 1) + i) * 3); if (j < NV && i < NU) { const a = j * (NU + 1) + i, b = a + 1, c = a + NU + 1, d = c + 1; up > 0 ? ix.push(a, b, c, b, d, c) : ix.push(a, c, b, b, c, d); } }
      g.setAttribute('color', new THREE.BufferAttribute(cc, 3)); g.setIndex(ix); const me = new THREE.Mesh(g, lidMaterial()); me.receiveShadow = true; me.frustumCulled = false; socket.add(me); return { me, up };
    });
    let last = -1;
    const setLid = open => { // 0 closed .. 1 wide
      open = Math.round(open * 200) / 200; if (open === last) return; last = open;
      for (const { me, up } of lids) {
        const P = me.geometry.attributes.position.array, Nn = me.geometry.attributes.normal.array;
        for (let j = 0; j <= NV; j++) for (let i = 0; i <= NU; i++) {
          const a = (i / NU * 2 - 1), A = 1.16, az = a * A, arc = max(0, 1 - a * a), ed = up > 0 ? mix(-.20 * arc, .93 * arc ** .5 - .02, open) : mix(-.22 * arc, -.86 * arc ** .55, open);
          const t = j / NV, el = mix(ed, up * 1.45, t ** 1.2), az2 = az, r = EYE.r * (1.022 + .13 * ss(.05, .5, t) * ss(1.2, .55, t)), q = (j * (NU + 1) + i) * 3;
          const nx = sin(az2) * cos(el), ny = sin(el), nz = cos(az2) * cos(el); P[q] = nx * r; P[q + 1] = ny * r; P[q + 2] = nz * r; const rl = j === 0 ? .8 : 0; Nn[q] = nx; Nn[q + 1] = ny - up * rl; Nn[q + 2] = nz;
        }
        me.geometry.attributes.position.needsUpdate = me.geometry.attributes.normal.needsUpdate = true;
      }
    };
    setLid(1); return { pivot, socket, ball, setLid, k };
  });
  return { kind, group, skin, hair, bones, eyes, uniforms: U, strands, whisk, setDensity(f) { f = clamp(f, .1, 1); fg.instanceCount = whisk + Math.floor(strands * f); U.uWide.value = sqrt(130000 / (strands * f)); }, dispose() { geo.dispose(); fg.dispose(); } };
}
