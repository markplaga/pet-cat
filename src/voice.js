// The kitten's voice, made from scratch with Web Audio: purring that follows the breath, meows with moving formants, chirps.
export class Voice {
  constructor() { this.on = true; this.level = 0; }
  wake() {
    if (this.c) { if (this.c.state === 'suspended') this.c.resume(); return; }
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return; let c; try { c = this.c = new C(); } catch { return; }
    this.out = c.createGain(); this.out.gain.value = this.on ? .9 : 0; const comp = c.createDynamicsCompressor(); this.out.connect(comp).connect(c.destination);
    const n = c.sampleRate * 2, b = this.noise = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0); let l = 0; for (let i = 0; i < n; i++) { l = l * .96 + (Math.random() * 2 - 1) * .04; d[i] = l * 9; }
    // one second of purr: 26 soft glottal thumps, each slightly different
    const f = 26, len = c.sampleRate * 2, pb = c.createBuffer(1, len, c.sampleRate), p = pb.getChannelData(0);
    for (let k = 0; k < f * 2; k++) { const st = (k + (Math.random() - .5) * .10) / f * c.sampleRate, a = .75 + Math.random() * .4; for (let i = 0; i < c.sampleRate / f * 1.4; i++) { const t = i / c.sampleRate, q = (Math.floor(st + i) + len) % len; p[q] += a * Math.exp(-t * 95) * (Math.sin(2 * Math.PI * 88 * t) * .7 + Math.sin(2 * Math.PI * 172 * t + 1) * .32 + Math.sin(2 * Math.PI * 340 * t) * .10 + (Math.random() - .5) * .30) * Math.min(1, t * 400); } }
    const s = c.createBufferSource(); s.buffer = pb; s.loop = true; const lp = this.lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 520; this.pg = c.createGain(); this.pg.gain.value = 0; s.connect(lp).connect(this.pg).connect(this.out); s.start(); this.ps = s;
  }
  mute(m) { this.on = !m; if (this.c) this.out.gain.setTargetAtTime(m ? 0 : .9, this.c.currentTime, .05); }
  tick(purring, breath) { this.level = purring; if (!this.c) return; const inh = Math.sin(breath) , v = purring * (inh > 0 ? .75 : 1.0) * (.35 + .65 * Math.abs(inh)); this.pg.gain.setTargetAtTime(v * .85, this.c.currentTime, .07); this.ps.playbackRate.setTargetAtTime(inh > 0 ? 1.08 : .94, this.c.currentTime, .12); this.lp.frequency.setTargetAtTime(inh > 0 ? 640 : 440, this.c.currentTime, .1); }
  cry(f0, dur, vol, vow, breathy = .12) { // f0: pitch points, vow: two formant tracks
    const c = this.c; if (!c) return; const t = c.currentTime + .02, o = c.createOscillator(), o2 = c.createOscillator(), g = c.createGain(), mix = c.createGain(); o.type = 'sawtooth'; o2.type = 'triangle';
    f0.forEach(([u, f], i) => { for (const x of [o, o2]) i ? x.frequency.exponentialRampToValueAtTime(f, t + u * dur) : x.frequency.setValueAtTime(f, t); });
    const vib = c.createOscillator(), vg = c.createGain(); vib.frequency.value = 7; vg.gain.value = 9; vib.connect(vg); vg.connect(o.frequency); vib.start(t); vib.stop(t + dur + .1);
    const nz = c.createBufferSource(); nz.buffer = this.noise; nz.loop = true; const ng = c.createGain(); ng.gain.value = breathy; nz.connect(ng).connect(mix); const og = c.createGain(); og.gain.value = .5; o.connect(og).connect(mix); o2.connect(mix);
    vow.forEach(([q, amp, pts]) => { const b = c.createBiquadFilter(), a = c.createGain(); b.type = 'bandpass'; b.Q.value = q; a.gain.value = amp; pts.forEach(([u, f], i) => i ? b.frequency.linearRampToValueAtTime(f, t + u * dur) : b.frequency.setValueAtTime(f, t)); mix.connect(b).connect(a).connect(g); });
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + dur * .16); g.gain.setTargetAtTime(vol * .7, t + dur * .3, dur * .2); g.gain.linearRampToValueAtTime(0.0001, t + dur); g.connect(this.out); for (const x of [o, o2, nz]) { x.start(t); x.stop(t + dur + .1); }
  }
  meow() { const p = 1 + Math.random() * .22, d = .55 + Math.random() * .25; this.cry([[0, 620 * p], [.25, 900 * p], [.6, 820 * p], [1, 520 * p]], d, .42, [[4, 1, [[0, 700], [.35, 1500], [.7, 1250], [1, 700]]], [7, .7, [[0, 2300], [.35, 2900], [1, 1500]]], [9, .28, [[0, 4200], [1, 3900]]]]); }
  trill() { const c = this.c; if (!c) return; const p = 1 + Math.random() * .2; this.cry([[0, 480 * p], [.4, 560 * p], [1, 980 * p]], .34, .30, [[3, 1, [[0, 800], [1, 1400]]], [6, .5, [[0, 2200], [1, 2900]]]], .05); }
  hiss() { const c = this.c; if (!c) return; const t = c.currentTime, s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); const wn = c.createBuffer(1, c.sampleRate, c.sampleRate), d = wn.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; s.buffer = wn; b.type = 'bandpass'; b.frequency.value = 5200; b.Q.value = .7; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.13, t + .08); g.gain.setTargetAtTime(0, t + .45, .14); s.connect(b).connect(g).connect(this.out); s.start(t); s.stop(t + 1); }
  tap() { const c = this.c; if (!c) return; const t = c.currentTime, o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(210, t); o.frequency.exponentialRampToValueAtTime(70, t + .07); g.gain.setValueAtTime(.22, t); g.gain.exponentialRampToValueAtTime(.001, t + .1); o.connect(g).connect(this.out); o.start(t); o.stop(t + .12); const b = c.createOscillator(), h = c.createGain(); b.type = 'sine'; b.frequency.value = 4200 + Math.random() * 500; h.gain.setValueAtTime(.035, t); h.gain.exponentialRampToValueAtTime(.0005, t + .5); b.connect(h).connect(this.out); b.start(t); b.stop(t + .5); }
  purr() {}
}
