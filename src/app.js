import * as THREE from 'three';
import { buildKitten, COATS } from './kitten.js';
import { Rig } from './rig.js';
import { Mind } from './mind.js';
import { ACTIONS } from './actions.js';
import { Voice } from './voice.js';
import { Toy } from './toy.js';
import { World, PLACES, MOODS } from './world.js';
import { Lens } from './lens.js';
import { reply, prompt, ACTS, THOUGHTS } from './talk.js';
import { B } from './skeleton.js';

const $ = id => document.getElementById(id), V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = (x, a, b) => Math.min(b, Math.max(a, x)), pick = a => a[Math.random() * a.length | 0];
const store = { get: () => { try { return JSON.parse(localStorage.kitten || '{}'); } catch { return {}; } }, set: o => { try { localStorage.kitten = JSON.stringify({ ...store.get(), ...o }); } catch {} } };
const boot = d => main({ ...store.get(), ...d }).catch(e => { console.error(e); $('veilText').textContent = 'This device could not show the kitten (3D graphics are unavailable).'; $('bar').parentNode.remove(); });
const hot = window.claude?.hot; hot?.ready ? hot.ready(d => boot(d || {})) : boot(hot?.data || {});

async function main(S) {
  const Q = new URLSearchParams(location.search), canvas = $('view'), small = matchMedia('(pointer:coarse)').matches;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(30, 1, .1, 400), world = new World(scene, renderer, small), voice = new Voice(), lens = new Lens(renderer), toy = new Toy(scene);
  const progress = (p, t) => { $('bar').style.transform = `scaleX(${p})`; if (t) $('veilText').textContent = t; }, rest = ms => new Promise(r => setTimeout(r, ms));
  let state = { cat: COATS[S.cat] ? S.cat : 'ginger', place: PLACES.some(p => p.id === S.place) ? S.place : PLACES[0].id, person: S.person || '', light: S.light || {}, sound: S.sound !== false }, cat, rig, mind; const cats = {}, log = [];
  const save = () => { store.set(state); }; hot?.snapshot(() => ({ ...state, draft: $('say').value })); if (S.draft) $('say').value = S.draft;

  /* thoughts */
  let bubbleT = 0, thinking = false;
  const think = (t, hold) => { thinking = false; $('think').textContent = t; $('bubble').hidden = false; $('bubble').offsetWidth; $('bubble').classList.add('show'); bubbleT = hold ?? 3.2 + t.length * .055; };
  const TH = k => think(pick(THOUGHTS[k]));

  let density = 1; const strands = +Q.get('n') || (small ? 95000 : 170000);
  async function useCat(k) {
    if (!cats[k]) { const c = buildKitten(k, { strands }); c.rig = new Rig(c); c.mind = new Mind(c.rig, voice, toy, camera, t => { if (bubbleT <= 0 && !thinking) think(t); }); c.mind.onstart = mark; cats[k] = c; }
    const old = cat; if (old) scene.remove(old.group); cat = cats[k]; ({ rig, mind } = cat); if (old) { rig.pos.copy(old.rig.pos); rig.heading = rig.lastHeading = old.rig.heading; rig.t = { ...old.rig.t }; rig.snap(); mind.start('sit'); } else { rig.heading = rig.lastHeading = world.yaw + .35; rig.set({ ...rig.t }); mind.update(.016); rig.snap(); }
    scene.add(cat.group); mind.radius = world.radius; mind.blocks = world.blocks; cat.setDensity(density); state.cat = k; $('name').textContent = COATS[k].name; document.title = COATS[k].name; save();
  }
  
  async function usePlace(id, first) { state.place = id; await world.load(id, p => first && progress(.35 + p * .6)); cam.yaw = world.yaw; if (mind) { mind.radius = world.radius; mind.blocks = world.blocks; for (const c of Object.values(cats)) { c.rig.pos.set(0, 0, 0); c.rig.heading = c.rig.lastHeading = world.yaw + .35; c.rig.snap(); } } save(); }

  /* view */
  const cam = { yaw: world.yaw ?? .5, pitch: .08, dist: 7.4, tgt: V(0, .95, 0), y: .95, want: 0 }; let W = 1, H = 1, ratio = Math.min(devicePixelRatio || 1, small ? 2 : 2);
  let off = 0; const wide = () => W >= 1000, shift = k => { const s = tab && !wide() ? $('sheet').offsetHeight * .5 : 0, want = Math.min(80, H * .08) + Math.min(s, H * .22); if (Math.abs(want - off) < .4 && k < 1) return; off += (want - off) * k; camera.setViewOffset(W, H, 0, off, W, H); camera.updateProjectionMatrix(); };
  let tab = null; const size = () => { W = innerWidth; H = innerHeight; renderer.setPixelRatio(ratio); renderer.setSize(W, H, false); camera.aspect = W / H; camera.fov = W < H ? 38 : 30; shift(1); }; addEventListener('resize', size);
  const place = dt => {
    shift(1 - Math.exp(-dt * 6));
    const c = V(rig.w[B.spine2].x, clamp(rig.w[B.chest].y * .45 + .55, .65, 1.5), rig.w[B.spine2].z); c.lerp(rig.headPoint(0, .12, 0), clamp((6 - cam.dist) / 3, 0, 1)); if (toy.on) { c.lerp(V(toy.pos.x, clamp(toy.pos.y, .3, 2.4), toy.pos.z), .25); c.y += .15; }
    cam.tgt.lerp(c, 1 - Math.exp(-dt * 2.6)); const d = cam.dist * (W < H ? 1.12 : 1.2), cp = Math.cos(cam.pitch); camera.position.set(cam.tgt.x + Math.sin(cam.yaw) * cp * d, Math.max(.22, cam.tgt.y + Math.sin(cam.pitch) * d), cam.tgt.z + Math.cos(cam.yaw) * cp * d); world.keepIn(camera.position, cam.tgt, dt > 1); camera.lookAt(cam.tgt); camera.updateMatrixWorld();
  };

  /* touch: stroke the kitten, steer the wand, or look around */
  const ray = new THREE.Raycaster(), ptr = new THREE.Vector2(), pts = new Map(), balls = [['head', .42, 0, .17, .18], ['neck', .3], ['chest', .40, 0, -.1, .05], ['spine2', .40, 0, -.12], ['spine1', .38, 0, -.12], ['pelvis', .38, 0, -.05, -.04], ['tail2', .2], ['tail5', .2], ['pawL', .16], ['pawR', .16], ['radL', .17], ['radR', .17], ['tibL', .22], ['tibR', .22], ['toeL', .16], ['toeR', .16]];
  const sph = new THREE.Sphere(), aim = e => { ptr.set(e.clientX / W * 2 - 1, 1 - e.clientY / H * 2); ray.setFromCamera(ptr, camera); };
  const onCat = e => { aim(e); let best = null, bd = 1e9; for (const [n, r, x = 0, y = 0, z = 0] of balls) { sph.set(V(x, y, z).applyQuaternion(rig.q[B[n]]).add(rig.w[B[n]]), r); const p = ray.ray.intersectSphere(sph, V()); if (p) { const d = p.distanceTo(camera.position); if (d < bd) { bd = d; best = { p, n }; } } } return best; };
  let mode = null, pinch = 0, petSpeed = 0, lastPet = null, strokes = 0, toyMoved = 0;
  const steer = e => { aim(e); const f = camera.getWorldDirection(V()); f.y = 0; f.normalize(); const pl = new THREE.Plane().setFromNormalAndCoplanarPoint(f, V(rig.pos.x, 0, rig.pos.z).addScaledVector(f, -.95)), p = ray.ray.intersectPlane(pl, V()); if (!p) return; if (p.y < .1) { const g = ray.ray.intersectPlane(new THREE.Plane(V(0, 1, 0), -.1), V()); if (g) p.copy(g); } const l = Math.hypot(p.x, p.z), R = world.radius + 1.2; if (l > R) { p.x *= R / l; p.z *= R / l; } p.y = clamp(p.y, .1, 3.4); toy.aim.set(p.x, p.y + toy.seg * (toy.N - 1), p.z); toyMoved = 99; };
  canvas.addEventListener('pointerdown', e => {
    voice.wake(); $('say').blur(); pts.set(e.pointerId, e); try { canvas.setPointerCapture(e.pointerId); } catch {} if (pts.size === 2) { mode = 'pinch'; endPet(); const [a, b] = [...pts.values()]; pinch = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); return; }
    if (toy.on && e.button === 0) { mode = 'toy'; steer(e); return; } const h = e.button === 0 && onCat(e); if (h) { mode = 'pet'; pet(h, e); } else { mode = 'look'; if (!$('sheet').hidden) openTab(null); }
  });
  canvas.addEventListener('pointermove', e => {
    const o = pts.get(e.pointerId); if (!o) { if (toy.on) steer(e); else canvas.classList.toggle('pet', !!onCat(e)); return; } const dx = e.clientX - o.clientX, dy = e.clientY - o.clientY; pts.set(e.pointerId, e);
    if (mode === 'pinch' && pts.size > 1) { const [a, b] = [...pts.values()], q = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); cam.dist = clamp(cam.dist * pinch / q, 2.4, 13); pinch = q; turn(dx * .5, dy * .5); } else if (mode === 'toy') steer(e); else if (mode === 'pet') { const h = onCat(e); h ? pet(h, e) : endPet(true); } else if (mode === 'look') turn(dx, dy);
  });
  const turn = (dx, dy) => { cam.yaw -= dx * .0065; cam.pitch = clamp(cam.pitch + dy * .005, -.08, 1.25); }, up = e => { pts.delete(e.pointerId); if (!pts.size) { endPet(); mode = null; } else mode = 'look'; };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up); canvas.addEventListener('contextmenu', e => e.preventDefault()); canvas.addEventListener('wheel', e => { e.preventDefault(); cam.dist = clamp(cam.dist * Math.exp(e.deltaY * .0012), 2.4, 13); }, { passive: false });
  function pet(h) { const U = cat.uniforms; if (lastPet) { const d = h.p.clone().sub(lastPet); if (d.length() > .004) { U.uStroke.value.lerp(d.normalize(), .4); strokes++; } } lastPet = h.p; U.uTouch.value.set(h.p.x, h.p.y, h.p.z, U.uTouch.value.w); mind.petting = true; mind.petAt = h.p; petSpeed = 1; if (strokes === 14) { bubbleT = 0; TH('pet'); if (mind.a.name === 'sleep') mind.ask('stretch'); else if (mind.love > .75 && ['lie', 'loaf'].includes(mind.a.name)) mind.ask('roll', { dur: 8 }); } $('hint').hidden = true; }
  function endPet(soft) { lastPet = null; if (mind) mind.petting = false; petSpeed = 0; if (!soft) strokes = 0; }

  /* panels */
  const TRICKS = ['come', 'walk', 'hop', 'sit', 'lie', 'loaf', 'roll', 'stretch', 'groom', 'washside', 'scratch', 'shake', 'yawn', 'meow', 'knead', 'pounce', 'swat', 'beg', 'arch', 'chase', 'nuzzle', 'sniff', 'sleep'];
  const label = k => k === 'come' ? 'Come here' : ACTIONS[k].label, act = k => { if (k === 'come') mind.come(); else mind.ask(k); bubbleT = Math.min(bubbleT, .1); mind.thoughtT = .7; };
  const DOING = { stand: 'Looking around', sit: 'Sitting', lie: 'Lying down', loaf: 'Being a loaf', sleep: 'Fast asleep', walk: 'Exploring', trot: 'Coming to you', hop: 'Zoomies', stalk: 'Stalking', swatturn: 'On the hunt', pounce: 'Pouncing', swat: 'Swatting', groom: 'Washing', washside: 'Washing', knead: 'Making biscuits', nuzzle: 'Bumping heads', beg: 'Standing tall', arch: 'Being enormous', chase: 'Chasing a tail', meow: 'Talking', sniff: 'Sniffing', roll: 'Showing belly', scratch: 'Scratching', shake: 'Shaking off', yawn: 'Yawning', stretch: 'Stretching' };
  function mark(n) { $('mood').textContent = DOING[n] || ''; document.querySelectorAll('.tricks button').forEach(b => b.classList.toggle('on', b.dataset.k === n)); }
  const el = (t, o = {}, ...c) => { const e = document.createElement(t); for (const k in o) k === 'on' ? e.classList.toggle('on', o.on) : k.startsWith('data') || k.startsWith('aria') || k === 'role' || k === 'style' ? e.setAttribute(k, o[k]) : e[k] = o[k]; e.append(...c); return e; };
  function openTab(n) {
    tab = tab === n ? null : n; const s = $('sheet'); s.hidden = !tab; if (tab) $('hint').hidden = true; s.replaceChildren(); document.querySelectorAll('[data-tab]').forEach(b => b.setAttribute('aria-expanded', b.dataset.tab === tab)); if (!tab) return;
    if (tab === 'acts') { const g = el('div', { className: 'tricks' }); TRICKS.forEach(k => g.append(el('button', { 'data-k': k, textContent: label(k), on: mind.a.name === k, onclick: () => { voice.wake(); act(k); } }))); s.append(g); const f = el("button", { className: "switch", role: "switch", "aria-checked": mind.auto }, "Does things on its own", el("i")); f.onclick = () => { const v = !mind.auto; for (const c of Object.values(cats)) c.mind.auto = v; f.setAttribute('aria-checked', v); }; s.append(f); }
    if (tab === 'cats') { const g = el('div', { className: 'cards two' }); for (const k in COATS) g.append(el('button', { on: state.cat === k, style: `background-image:url(assets/${k}.webp)`, onclick: async e => { if (state.cat === k) return; const n = e.currentTarget.firstChild; n.textContent = 'Coming…'; await rest(40); await useCat(k); TH('swap'); voice.trill(); tab = null; openTab('cats'); } }, el('span', { textContent: COATS[k].name }))); s.append(g); }
    if (tab === 'places') { const g = el('div', { className: 'cards' }); for (const p of PLACES) g.append(el('button', { on: state.place === p.id, style: `background-image:url(assets/${p.id}.webp)`, onclick: async e => { if (state.place === p.id) return; e.currentTarget.firstChild.textContent = 'Going…'; await rest(40); await usePlace(p.id); state.light = {}; TH('place'); tab = null; openTab('places'); } }, el('span', { textContent: p.name }))); s.append(g); }
    if (tab === 'light') {
      const L = world.light, m = el('div', { className: 'moods' }), rows = []; for (const k in MOODS) m.append(el('button', { textContent: k, on: L.mood === k, onclick: e => { world.setLight({ ...MOODS[k], ...(k === 'Night' && world.P.start.mood === k ? world.P.start : {}), mood: k }); sync(); TH(k === 'Night' ? 'dark' : 'light'); } })); s.append(m);
      const G = { sun: 'linear-gradient(90deg,#34406b,#f0a25c,#ffe9b8,#f0a25c,#34406b)', warm: 'linear-gradient(90deg,#8fb8ff,#fff4e6,#ff9a4a)', power: 'linear-gradient(90deg,#120c10,#fff)', lamp: 'linear-gradient(90deg,#43303a,#ffbe6b)' };
      for (const [k, n, a, b] of [['power', 'Brightness', .15, 1.6], ['sun', 'Sun position', 0, 1], ['warm', 'Warmth', -1, 1], ['lamp', world.lampName, 0, 1]]) { const i = el('input', { type: 'range', id: 'l-' + k, min: a, max: b, step: .01, value: L[k], 'aria-label': n, style: `--g:${G[k]}`, oninput: () => { world.setLight({ [k]: +i.value, mood: '' }); sync(1); } }); rows.push([k, i]); s.append(el('label', { className: 'row' }, el('span', { textContent: n }), i)); }
      const sync = from => { if (!from) for (const [k, i] of rows) i.value = world.light[k]; [...m.children].forEach(b => b.classList.toggle('on', b.textContent === world.light.mood)); state.light = { ...world.light }; save(); };
    }
  }
  document.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { voice.wake(); openTab(b.dataset.tab); });
  $('wand').onclick = () => { voice.wake(); const v = !toy.on; toy.show(v, rig.local(.9, 2.4, 1.5)); toyMoved = 0; $('wand').setAttribute('aria-pressed', v); canvas.classList.toggle('toy', v); openTab(null); hint(v ? (small ? 'Drag the feather around. Two fingers to look around.' : 'Move the mouse to wave the feather') : ''); if (v) { if (['sleep', 'roll'].includes(mind.a.name)) mind.ask('stand', { dur: .3 }); bubbleT = 0; TH('toy'); } };
  $('sound').onclick = () => { voice.wake(); state.sound = !state.sound; voice.mute(!state.sound); $('sound').setAttribute('aria-pressed', state.sound); save(); }; voice.on = state.sound; $('sound').setAttribute('aria-pressed', state.sound);
  let hintT = 0; const hint = t => { $('hint').textContent = t; $('hint').hidden = !t; hintT = 6; };

  /* talking: an instant reaction from the kitten itself, and Claude's idea of its thoughts where the page can ask */
  let sample = null, asked = 0; window.claude?.use?.('sample').then(s => sample = s).catch(() => {});
  const react = r => { mind.love = clamp(mind.love + (r.love || 0), 0, 1); if (r.sound === 'purr') { mind.purr(1.2); voice.trill(); } else if (r.sound && r.sound !== 'none') voice[r.sound]?.(); if (r.act === 'come') mind.come(); else if (ACTIONS[r.act]) mind.ask(r.act); };
  async function hear(text) {
    text = text.trim(); if (!text) return; voice.wake(); rig.twL = rig.twR = 1; mind.watch = 'you'; mind.watchT = 8; const r = reply(text, COATS[state.cat].name); if (r.name) { state.person = r.name; save(); } if (/\b(what('?s| is) my name|who am i|remember me|know my name)\b/i.test(text) && state.person) Object.assign(r, { thought: `${state.person}. You’re ${state.person}. I keep it next to the fish thoughts.`, act: 'nuzzle', sound: 'trill' }); mind.purr(.9); mind.thoughtT = 14;
    const local = () => { react(r); think(r.thought, 6); }; if (!sample) { local(); log.push([text, r.thought]); log.splice(0, log.length - 5); return; }
    const first = asked++ === 0; let done = false; if (first) { local(); done = true; } else { think('…', 9); thinking = true; voice.trill(); } const late = first ? 0 : setTimeout(() => { if (!done) { done = true; local(); } }, 7000);
    try {
      const j = await sample.json(prompt(text, { cat: COATS[state.cat].name, kind: state.cat === 'ginger' ? 'an orange tabby with white socks and amber-green eyes' : 'a fluffy ragdoll with blue eyes', place: PLACES.find(p => p.id === state.place).name, light: world.light.mood || 'soft', doing: DOING[mind.a.name], love: Math.round(mind.love * 10), play: Math.round(mind.play * 10), energy: Math.round(mind.energy * 10), name: state.person, log }), { cache: false });
      clearTimeout(late); const t = String(j?.thought || '').slice(0, 170); if (!t) throw 0; if (!done) react({ act: ACTS.includes(j.action) ? j.action : null, sound: ['purr', 'meow', 'trill', 'hiss'].includes(j.sound) ? j.sound : null, love: .05 }); done = true; think(t, 7); log.push([text, t]);
    } catch (e) { clearTimeout(late); if (!done) { done = true; local(); } if (e?.code === 'not_granted') sample = null; log.push([text, r.thought]); } log.splice(0, log.length - 5);
  }
  $('talk').onsubmit = e => { e.preventDefault(); const t = $('say').value; $('say').value = ''; hear(t); if (small) $('say').blur(); };
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition; if (SR) {
    const m = $('mic'); m.hidden = false; let rec = null; m.onclick = () => { voice.wake(); if (rec) { rec.stop(); return; } try { rec = new SR(); rec.lang = navigator.language || 'en-US'; rec.interimResults = true; let last = ''; rec.onresult = e => { last = [...e.results].map(r => r[0].transcript).join(' '); $('say').value = last; }; rec.onerror = e => { if (['not-allowed', 'service-not-allowed', 'audio-capture'].includes(e.error)) { m.hidden = true; hint('Voice isn’t available here, so type to the kitten instead.'); } }; rec.onend = () => { rec = null; m.classList.remove('on'); $('say').placeholder = 'Say something to the kitten'; if (last) { $('say').value = ''; hear(last); } }; rec.start(); m.classList.add('on'); $('say').placeholder = 'Listening…'; mind.watch = 'you'; mind.watchT = 9; } catch { rec = null; m.hidden = true; } };
  }
  addEventListener('keydown', e => { if (e.target === $('say')) return; if (e.key === 'Escape') openTab(null); if (e.key === 'ArrowLeft') turn(-30, 0); if (e.key === 'ArrowRight') turn(30, 0); if (e.key === 'ArrowUp') turn(0, 24); if (e.key === 'ArrowDown') turn(0, -24); });

  /* go */
  size(); progress(.12); await rest(30); await usePlace(state.place, true); if (Object.keys(state.light).length) world.setLight(state.light); cam.yaw = world.yaw; progress(.85, 'Fluffing the fur'); await rest(30); await useCat(state.cat); place(9); progress(1);
  let prev = performance.now(), slow = 0, frames = 0, acc = 0, T = 0; const head = V();
  function step(dt) {
    T += dt; mind.bright = world.bright; mind.update(dt); rig.update(dt); rig.solve(camera); voice.tick(mind.purring, rig.breath);
    if (toy.on && toyMoved < 1) { const t = T * 1.5, p = rig.local(Math.sin(t) * .8, 2.35 + Math.sin(t * 1.7) * .3, 1.35 + Math.cos(t * .8) * .2); toy.aim.copy(p); }
    place(dt); toy.update(dt, camera); world.update(dt, T, camera, rig);
    const U = cat.uniforms, tw = U.uTouch.value; tw.w += ((mode === 'pet' && petSpeed ? .46 : 0) - tw.w) * Math.min(1, dt * 7); U.uPix.value = 2 * Math.tan(camera.fov * Math.PI / 360) / (H * ratio); U.uWind.value.copy(world.wind);
    if (mind.purring > .15) { const q = Math.sin(T * 160) * .0035 * mind.purring; rig.w[B.chest].y += q; } $('wave').classList.toggle('on', mind.purring > .2);
    if ((bubbleT -= dt) < 0) $('bubble').classList.remove('show'); if (hintT > 0 && (hintT -= dt) <= 0) $('hint').hidden = true;
    head.copy(rig.w[B.head]); head.y += .82; const far = camera.position.distanceTo(head); head.project(camera); const b = $('bubble'), bw = b.offsetWidth, bh = b.offsetHeight, hx = (head.x * .5 + .5) * W, hy = (.5 - head.y * .5) * H, right = hx > W * .56; let x = right ? hx - bw * .82 : hx - bw * .18, y = hy - bh - 48; { const low = 22 - y, k = clamp(low / 40, 0, 1), s = H / (2 * Math.tan(camera.fov * Math.PI / 360) * far); if (k > 0) { x += (right ? hx - .95 * s - bw - x : hx + .95 * s - x) * k; y = Math.max(y, 22); } } x = clamp(x, 12, W - bw - 12); y = clamp(y, W < 700 ? 84 : 22, H - bh - 200); b.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; b.style.setProperty('--tail', clamp((hx - x) / bw * 100, 12, 86) + '%'); b.classList.toggle('right', right);
  }
  const draw = () => { lens.m.uniforms.tint.value.copy(world.gradeV); lens.render(scene, camera, camera.position.distanceTo(rig.w[B.head]) * .75 + camera.position.distanceTo(rig.w[B.spine2]) * .25); };
  function frame(now) {
    const real = (now - prev) / 1000, dt = Math.min(.05, real); prev = now; if (dt > 0 && !paused) { step(dt); draw(); } requestAnimationFrame(frame);
    frames++; acc += real; if (acc > 1.6 && !Q.has('fixed')) { const fps = frames / acc; frames = acc = 0; if (document.hidden) return; if (fps < 34) { slow++; if (density > .36) { density = Math.max(.35, density * (fps < 18 ? .5 : .75)); cat.setDensity(density); } else if (ratio > 1) { ratio = Math.max(1, ratio - .35); size(); } world.lower(fps); if (slow > 1) lens.quality(slow > 3 ? 0 : 16); } }
  }
  let paused = false; window.kitten = { state, world, toy, cam, voice, scene, camera, renderer, step, get mind() { return mind; }, get rig() { return rig; }, get cat() { return cat; }, useCat, usePlace, think, hear, render: draw, lens, pause: v => paused = v, ACTIONS };
  requestAnimationFrame(frame); $('veil').classList.add('out'); setTimeout(() => $('veil')?.remove(), 1000);
  setTimeout(() => { think(state.person ? `${state.person}! You came back!` : pick(THOUGHTS.greet), 5); hint(small ? 'Stroke the kitten with a finger, or say hello' : 'Drag on the kitten to stroke it, or say hello'); }, 900);
}
