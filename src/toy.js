// A wand toy: a stick you steer, a string that swings, feathers and a bell on the end.
import * as THREE from 'three';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export class Toy {
  constructor(scene) {
    this.on = false; this.N = 11; this.seg = .125; this.tip = V(1, 2.6, 1); this.aim = V(1, 2.6, 1); this.pts = Array.from({ length: this.N }, (_, i) => V(1, 2.6 - i * this.seg, 1)); this.old = this.pts.map(p => p.clone()); this.pos = this.pts[this.N - 1]; this.speed = 0; this.cool = 0;
    const g = this.group = new THREE.Group(); scene.add(g); g.visible = false; const std = (c, r = .6, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: r, ...o });
    this.stick = new THREE.Mesh(new THREE.CylinderGeometry(.022, .045, 1, 12).translate(0, -.5, 0), std(0xb98a55, .45)); this.stick.castShadow = true; g.add(this.stick);
    this.grip = new THREE.Mesh(new THREE.CylinderGeometry(.062, .062, .14, 14).translate(0, -.93, 0), std(0xc4442f, .7)); g.add(this.grip);
    this.line = new THREE.Mesh(new THREE.BufferGeometry(), std(0xe9e2d2, .9)); this.line.frustumCulled = false; this.line.castShadow = true; g.add(this.line);
    const L = this.lure = new THREE.Group(); g.add(L); const bell = new THREE.Mesh(new THREE.SphereGeometry(.062, 20, 14), std(0xe2b04a, .22, { metalness: 1 })); L.add(bell); bell.castShadow = true;
    const leaf = (len, w) => { const p = [], c = [], ix = [], n = 14, a = new THREE.Color(); for (let i = 0; i <= n; i++) { const t = i / n, ww = w * Math.sin(Math.PI * Math.pow(t, .7)) + .003, z = -.12 * t * t * len; for (const s of [-1, 0, 1]) { p.push(s * ww * (1 + .12 * Math.sin(i * 7 + s)), -t * len, z + Math.abs(s) * ww * .35); a.set(this.cols[this.k % 4]).multiplyScalar(s ? 1 : .55).offsetHSL(0, 0, .05 * Math.sin(i * 5)); c.push(a.r, a.g, a.b); } if (i < n) { const q = i * 3; ix.push(q, q + 1, q + 3, q + 1, q + 4, q + 3, q + 1, q + 2, q + 4, q + 2, q + 5, q + 4); } } this.k++; const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); b.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); b.setIndex(ix); b.computeVertexNormals(); return b; };
    this.cols = [0xd8412f, 0x1f8f8b, 0xf0b23a, 0xe9e4d6]; this.k = 0; const fm = std(0xffffff, .75, { vertexColors: true, side: THREE.DoubleSide }); this.leaves = [];
    for (let i = 0; i < 9; i++) { const m = new THREE.Mesh(leaf(.42 + (i % 3) * .09, .055 + (i % 2) * .015), fm); m.rotation.set(.24 + (i % 3) * .12, i / 9 * 6.283, 0, 'YXZ'); m.castShadow = true; L.add(m); this.leaves.push(m); }
  }
  show(v, at) { this.on = v; this.group.visible = v; if (v && at) { this.aim.copy(at); this.tip.copy(at); this.pts.forEach((p, i) => { p.set(at.x, Math.max(.1, at.y - i * this.seg), at.z); this.old[i].copy(p); }); } }
  hit(v) { this.cool = .22; const n = this.N; for (let i = n - 3; i < n; i++) this.old[i].copy(this.pts[i]).addScaledVector(v, -.011); }
  update(dt, cam) {
    if (!this.on) return; this.cool -= dt; const n = this.N, b4 = this.pos.clone(), S = Math.max(1, Math.ceil(dt / .008)), h = dt / S;
    for (let s = 0; s < S; s++) { this.tip.lerp(this.aim, 1 - Math.exp(-h * 16)); for (let i = 1; i < n; i++) { const p = this.pts[i], o = this.old[i], d = i === n - 1 ? .995 : .985, x = p.clone(); p.add(p.clone().sub(o).multiplyScalar(d)); p.y -= 19 * h * h * (i === n - 1 ? 1 : .8); o.copy(x); } this.pts[0].copy(this.tip);
      for (let k = 0; k < 10; k++) for (let i = 0; i < n - 1; i++) { const a = this.pts[i], b = this.pts[i + 1], d = b.clone().sub(a), l = d.length() || 1e-4, e = (l - this.seg) / l; if (i) { a.addScaledVector(d, e * .5); b.addScaledVector(d, -e * .5); } else b.addScaledVector(d, -e); } for (const p of this.pts) if (p.y < .09) p.y = .09; }
    this.speed += (b4.distanceTo(this.pos) / Math.max(dt, .001) - this.speed) * Math.min(1, dt * 10);
    // the hand is somewhere near the lower corner of the view
    const hand = V(.95, .02, -1).applyMatrix4(cam.matrixWorld).sub(cam.position).normalize().multiplyScalar(cam.position.distanceTo(this.tip) * .55).add(cam.position); hand.y = Math.max(.5, hand.y); const d = this.tip.clone().sub(hand), l = Math.min(d.length(), 7); d.normalize();
    this.stick.position.copy(this.tip); this.stick.quaternion.setFromUnitVectors(V(0, 1, 0), d); this.stick.scale.set(1, l, 1); this.grip.position.copy(this.tip); this.grip.quaternion.copy(this.stick.quaternion); this.grip.scale.set(1, l, 1);
    this.line.geometry.dispose(); this.line.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(this.pts), 24, .0085, 5);
    const dn = this.pos.clone().sub(this.pts[n - 2]).normalize(), vel = this.pos.clone().sub(b4).multiplyScalar(1 / Math.max(dt, .001)); dn.addScaledVector(vel, -.06).normalize(); this.lure.position.copy(this.pos); this.lure.quaternion.slerp(new THREE.Quaternion().setFromUnitVectors(V(0, -1, 0), dn), Math.min(1, dt * 14)); this.leaves.forEach((m, i) => m.rotation.x = .24 + (i % 3) * .12 + Math.min(.5, this.speed * .03) + .04 * Math.sin(performance.now() * .006 + i)); if (this.pos.y < .6) this.lure.quaternion.slerp(new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), -1.35), .6);
  }
}
