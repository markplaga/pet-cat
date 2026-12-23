// Smooth solids made from rounded cones and ellipsoids, and a mesher (surface nets) that only looks near the surface.
export const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * .25; };
export const ell = (bone, c, r, o = {}) => ({ t: 0, bone, c, r, ...o });
export const cone = (bone, a, b, ra, rb, o = {}) => ({ t: 1, bone, a, b, ra, rb, ...o });

export function dist(p, x, y, z) {
  if (p.t === 0) {
    let dx = x - p.c[0], dy = y - p.c[1], dz = z - p.c[2];
    if (p.rx) { const c = Math.cos(p.rx), s = Math.sin(p.rx), t = c * dy + s * dz; dz = -s * dy + c * dz; dy = t; }
    const ax = dx / p.r[0], ay = dy / p.r[1], az = dz / p.r[2];
    const k0 = Math.sqrt(ax * ax + ay * ay + az * az);
    const bx = ax / p.r[0], by = ay / p.r[1], bz = az / p.r[2];
    const k1 = Math.sqrt(bx * bx + by * by + bz * bz);
    return k1 < 1e-6 ? -Math.min(...p.r) : k0 * (k0 - 1) / k1;
  }
  const ux = p.b[0] - p.a[0], uy = p.b[1] - p.a[1], uz = p.b[2] - p.a[2];
  const vx = x - p.a[0], vy = y - p.a[1], vz = z - p.a[2];
  let h = (vx * ux + vy * uy + vz * uz) / (ux * ux + uy * uy + uz * uz); h = h < 0 ? 0 : h > 1 ? 1 : h;
  const ex = vx - ux * h, ey = vy - uy * h, ez = vz - uz * h;
  return Math.sqrt(ex * ex + ey * ey + ez * ez) - (p.ra + (p.rb - p.ra) * h);
}

export function mesh(f, lo, hi, cell) {
  const n = [0, 1, 2].map(i => Math.ceil((hi[i] - lo[i]) / cell) + 1), BL = 6;
  const [nx, ny, nz] = n, val = new Map();
  const key = (i, j, k) => i + nx * (j + ny * k);
  const at = (i, j, k) => { const q = key(i, j, k); let v = val.get(q); if (v === undefined) val.set(q, v = f(lo[0] + i * cell, lo[1] + j * cell, lo[2] + k * cell)); return v; };
  const verts = [], idx = [], vid = new Map(), cells = [];
  const reach = BL * cell * .9 + cell;
  for (let c = 0; c < nz - 1; c += BL) for (let b = 0; b < ny - 1; b += BL) for (let a = 0; a < nx - 1; a += BL) {
    const m = f(lo[0] + (a + BL / 2) * cell, lo[1] + (b + BL / 2) * cell, lo[2] + (c + BL / 2) * cell);
    if (Math.abs(m) > reach * 1.35) continue;
    for (let k = c; k < Math.min(c + BL, nz - 1); k++) for (let j = b; j < Math.min(b + BL, ny - 1); j++) for (let i = a; i < Math.min(a + BL, nx - 1); i++) {
      let s = 0, px = 0, py = 0, pz = 0, cnt = 0; const g = [];
      for (let q = 0; q < 8; q++) { const v = at(i + (q & 1), j + (q >> 1 & 1), k + (q >> 2 & 1)); g.push(v); if (v < 0) s |= 1 << q; }
      if (s === 0 || s === 255) continue;
      for (let q = 0; q < 8; q++) for (let ax = 1; ax < 8; ax <<= 1) if (!(q & ax)) {
        const w = q | ax; if ((g[q] < 0) === (g[w] < 0)) continue;
        const t = g[q] / (g[q] - g[w]);
        px += (q & 1) + (ax === 1 ? t : 0); py += (q >> 1 & 1) + (ax === 2 ? t : 0); pz += (q >> 2 & 1) + (ax === 4 ? t : 0); cnt++;
      }
      vid.set(key(i, j, k), verts.length / 3); cells.push(i, j, k);
      verts.push(lo[0] + (i + px / cnt) * cell, lo[1] + (j + py / cnt) * cell, lo[2] + (k + pz / cnt) * cell);
    }
  }
  const quad = (a, b, c, d, flip) => { if (a === undefined || b === undefined || c === undefined || d === undefined) return; flip ? idx.push(a, c, b, a, d, c) : idx.push(a, b, c, a, c, d); };
  for (let q = 0; q < cells.length; q += 3) {
    const i = cells[q], j = cells[q + 1], k = cells[q + 2], v0 = at(i, j, k) < 0, V = (a, b, c) => vid.get(key(a, b, c));
    if (j && k && v0 !== at(i + 1, j, k) < 0) quad(V(i, j - 1, k - 1), V(i, j, k - 1), V(i, j, k), V(i, j - 1, k), !v0);
    if (i && k && v0 !== at(i, j + 1, k) < 0) quad(V(i - 1, j, k - 1), V(i - 1, j, k), V(i, j, k), V(i, j, k - 1), !v0);
    if (i && j && v0 !== at(i, j, k + 1) < 0) quad(V(i - 1, j - 1, k), V(i, j - 1, k), V(i, j, k), V(i - 1, j, k), !v0);
  }
  const e = cell * .5, nor = new Float32Array(verts.length);
  for (let q = 0; q < verts.length; q += 3) {
    const x = verts[q], y = verts[q + 1], z = verts[q + 2];
    const a = f(x + e, y, z) - f(x - e, y, z), b = f(x, y + e, z) - f(x, y - e, z), c = f(x, y, z + e) - f(x, y, z - e), l = Math.hypot(a, b, c) || 1;
    nor[q] = a / l; nor[q + 1] = b / l; nor[q + 2] = c / l;
  }
  return { pos: new Float32Array(verts), nor, idx };
}
