// Opens the real page in a headless browser and checks every trick, free play, the toy and talking. Needs Playwright.
// Run: npm test
import { createRequire } from 'module'; import http from 'http'; import fs from 'fs'; import path from 'path'; import { execSync } from 'child_process';
const root = path.resolve(import.meta.dirname, '..'); let pw; try { pw = createRequire(import.meta.url)('playwright'); } catch { pw = createRequire(execSync('npm root -g').toString().trim() + '/')('playwright'); }
const M = { html: 'text/html', js: 'text/javascript', css: 'text/css', webp: 'image/webp' }, srv = http.createServer((q, s) => fs.readFile(path.join(root, q.url.split('?')[0]), (e, d) => { s.writeHead(e ? 404 : 200, { 'content-type': M[q.url.split('?')[0].split('.').pop()] || 'application/octet-stream' }); s.end(d); })); await new Promise(r => srv.listen(0, r));
const b = await pw.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }); const bad = [];
const page = async f => { const g = await b.newPage({ viewport: { width: 400, height: 400 } }); g.on('pageerror', e => bad.push(e.message)); g.on('console', m => m.type() === 'error' && bad.push(m.text())); g.on('response', r => r.status() >= 400 && bad.push(r.url())); await g.goto(`http://localhost:${srv.address().port}/index.html?fixed&n=1500`); await g.waitForFunction('window.kitten', null, { timeout: 90000 }); await g.evaluate(() => kitten.pause(true)); bad.push(...await g.evaluate(f)); };
await Promise.all([
  page(() => { // every trick ends, stays finite and above the floor
    const k = kitten, out = [], hold = ['stand', 'sit', 'lie', 'loaf', 'sleep']; k.mind.auto = false;
    for (const n of Object.keys(k.ACTIONS)) { k.mind.start('stand'); for (let i = 0; i < 20; i++) k.step(1 / 30); k.mind.start(n); let t = 0, low = 0; while (k.mind.a.name === n && t < 14) { k.step(1 / 30); t += 1 / 30; for (const w of k.rig.w) { if (!isFinite(w.x + w.y + w.z)) return [n + ': not a number']; low = Math.min(low, w.y); } } if (low < -.12) out.push(n + ' sinks to ' + low.toFixed(2)); if (t >= 14 && !hold.includes(n)) out.push(n + ' never ends'); } return out; }),
  page(() => { // five minutes alone, then thirty seconds with the feather
    const k = kitten, seen = new Set(); let far = 0; for (let i = 0; i < 9000; i++) { k.step(1 / 30); seen.add(k.mind.a.name); far = Math.max(far, Math.hypot(k.rig.pos.x, k.rig.pos.z)); } document.getElementById('wand').click(); k.mind.hits = 0; for (let i = 0; i < 900; i++) k.step(1 / 30);
    return [seen.size < 8 && 'only did ' + [...seen], far > 6 && 'wandered off', k.mind.hits < 4 && 'missed the feather: ' + k.mind.hits].filter(Boolean); }),
  page(async () => { // talking
    const k = kitten, out = []; for (const [t, a] of [['roll over please', 'roll'], ['go to sleep', 'sleep'], ['come here', 'trot']]) { await k.hear(t); k.step(1 / 30); if (k.mind.a.name !== a && a !== 'trot') out.push(`"${t}" gave ${k.mind.a.name}`); if (!document.getElementById('think').textContent) out.push('no thought'); } return out; }),
  page(async () => { const k = kitten, out = []; for (const p of ['fireside', 'meadow', 'loft', 'terrace', 'lounge']) { await k.usePlace(p); k.step(1 / 30); } await k.useCat('ragdoll'); k.step(1 / 30); if (k.state.cat !== 'ragdoll') out.push('no second cat'); return out; }),
]);
await b.close(); srv.close(); console.log(bad.length ? 'FAIL\n' + bad.join('\n') : 'All checks passed'); process.exit(bad.length ? 1 : 0);
