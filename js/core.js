'use strict';
/* Утиліти, шум, текстури та конструктор геометрії */
const G = {};
const TAU = Math.PI * 2, GRAV = 9.81;
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const wrap = a => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
const toward = (a, b, d) => Math.abs(b - a) <= d ? b : a + Math.sign(b - a) * d;
const deg = Math.PI / 180;
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const rnd = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
function rng(s) { return () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

function hash2(x, y) { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; }
/* value noise; wrapN задає період для безшовних текстур */
function vnoise(x, y, wrapN) {
  let xi = Math.floor(x), yi = Math.floor(y); const fx = x - xi, fy = y - yi;
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  let x1 = xi + 1, y1 = yi + 1;
  if (wrapN) { const m = q => ((q % wrapN) + wrapN) % wrapN; xi = m(xi); yi = m(yi); x1 = m(x1); y1 = m(y1); }
  return lerp(lerp(hash2(xi, yi), hash2(x1, yi), u), lerp(hash2(xi, y1), hash2(x1, y1), u), v) * 2 - 1;
}
function fbm(x, y, oct = 4, wrapN) { let a = .5, s = 0, f = 1; for (let i = 0; i < oct; i++) { s += a * vnoise(x * f + (wrapN ? 0 : i * 17.3), y * f, wrapN ? wrapN * f : 0); a *= .5; f *= 2; } return s; }

function canvas(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); return c; }
function ctex(c, rep, srgb = true) {
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep); } t.anisotropy = 4; return t;
}
function pixels(n, fn) { return canvas(n, n, g => { const im = g.createImageData(n, n), d = im.data; for (let y = 0, i = 0; y < n; y++)for (let x = 0; x < n; x++, i += 4) { const c = fn(x / n, y / n, x, y); d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = c[3] === undefined ? 255 : c[3]; } g.putImageData(im, 0, 0); }); }
function normalTex(n, hf, k, rep) {
  const h = new Float32Array(n * n); for (let y = 0; y < n; y++)for (let x = 0; x < n; x++)h[y * n + x] = hf(x / n, y / n);
  return ctex(pixels(n, (u, v, x, y) => {
    const a = h[y * n + (x + 1) % n] - h[y * n + (x + n - 1) % n], b = h[((y + 1) % n) * n + x] - h[((y + n - 1) % n) * n + x];
    const l = Math.hypot(a * k, b * k, 1); return [(-a * k / l * .5 + .5) * 255, (b * k / l * .5 + .5) * 255, (1 / l * .5 + .5) * 255];
  }), rep, false);
}

/* ---------- конструктор складених сіток: усе зливається в кілька буферів ---------- */
class MB {
  constructor(uv = .25) { this.p = {}; this.uv = uv; this.part = 'a'; this.col = 0xffffff; this.M = new THREE.Matrix4(); this._c = new THREE.Color(); }
  to(part, col) { this.part = part; if (col !== undefined) this.col = col; else if (part[1] === 'P') this.col = 0xffffff; return this; }
  at(x = 0, y = 0, z = 0, ry = 0, s = 1) { this.M.compose(V3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), V3(s, s, s)); return this; }
  _push(pos, nor, o = {}) {
    const m = new THREE.Matrix4().compose(V3(o.x || 0, o.y || 0, o.z || 0), new THREE.Quaternion().setFromEuler(new THREE.Euler(o.rx || 0, o.ry || 0, o.rz || 0, 'YXZ')), V3(o.sx || 1, o.sy || 1, o.sz || 1));
    const nm = new THREE.Matrix3().getNormalMatrix(m), wn = new THREE.Matrix3().getNormalMatrix(this.M);
    const b = this.p[this.part] || (this.p[this.part] = { v: [], n: [], u: [], c: [] }); this._c.set(o.c === undefined ? this.col : o.c); const c = this._c, s = o.uv || this.uv;
    const a = V3(), n = V3();
    for (let i = 0; i < pos.length; i += 3) {
      a.set(pos[i], pos[i + 1], pos[i + 2]).applyMatrix4(m); n.set(nor[i], nor[i + 1], nor[i + 2]).applyMatrix3(nm).normalize();
      const ax = Math.abs(n.x), ay = Math.abs(n.y), az = Math.abs(n.z);
      if (ay > ax && ay > az) b.u.push(a.x * s, a.z * s); else if (ax > az) b.u.push(a.z * s, a.y * s); else b.u.push(a.x * s, a.y * s);
      a.applyMatrix4(this.M); n.applyMatrix3(wn).normalize(); b.v.push(a.x, a.y, a.z); b.n.push(n.x, n.y, n.z);
      const j = o.jit ? 1 + (hash2(i, b.v.length) - .5) * o.jit : 1; b.c.push(c.r * j, c.g * j, c.b * j);
    } return this;
  }
  geo(g, o) { if (g.index) g = g.toNonIndexed(); return this._push(g.attributes.position.array, g.attributes.normal.array, o); }
  /* багатокутники, автоматично орієнтовані назовні від центра */
  polys(list, ctr, o) {
    const P = [], N = [], a = V3(), b = V3(), n = V3();
    for (const q of list) for (let i = 1; i < q.length - 1; i++) {
      let A = q[0], B = q[i], C = q[i + 1]; a.set(B[0] - A[0], B[1] - A[1], B[2] - A[2]); b.set(C[0] - A[0], C[1] - A[1], C[2] - A[2]); n.crossVectors(a, b); if (n.lengthSq() < 1e-14) continue; n.normalize();
      const mx = (A[0] + B[0] + C[0]) / 3 - ctr[0], my = (A[1] + B[1] + C[1]) / 3 - ctr[1], mz = (A[2] + B[2] + C[2]) / 3 - ctr[2];
      if (n.x * mx + n.y * my + n.z * mz < 0) { n.negate(); const t = B; B = C; C = t; }
      for (const p of [A, B, C]) { P.push(p[0], p[1], p[2]); N.push(n.x, n.y, n.z); }
    } return this._push(P, N, o);
  }
  /* два кільця довільних 3D-точок: основа граней башт і корпусів */
  ring(A, B, o) {
    const n = A.length, c = [0, 0, 0], ca = [0, 0, 0], cb = [0, 0, 0], L = [];
    for (let i = 0; i < n; i++)for (let k = 0; k < 3; k++) { ca[k] += A[i][k] / n; cb[k] += B[i][k] / n; } for (let k = 0; k < 3; k++)c[k] = (ca[k] + cb[k]) / 2;
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; L.push([A[i], A[j], B[j], B[i]], [ca, A[i], A[j]], [cb, B[i], B[j]]); } return this.polys(L, c, o);
  }
  /* дзеркальне за X кільце з правої половини точок */
  sym(A, B, o) { const f = R => [...R, ...R.slice().reverse().map(p => [-p[0], p[1], p[2]])]; return this.ring(f(A), f(B), o); }
  /* бічний профіль [z,y], видавлений за X */
  prism(pr, x0, x1, o) { return this.ring(pr.map(p => [x0, p[1], p[0]]), pr.map(p => [x1, p[1], p[0]]), o); }
  /* паралелепіпед із фасками */
  box(w, h, d, o = {}) {
    const H = [w / 2, h / 2, d / 2], c = Math.min(o.ch === undefined ? .012 : o.ch, H[0] * .8, H[1] * .8, H[2] * .8), L = [], S = [-1, 1];
    if (c <= .001) { for (let a = 0; a < 3; a++)for (const s of S) { const e = (a + 1) % 3, f = (a + 2) % 3; L.push([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(k => { const p = []; p[a] = s * H[a]; p[e] = k[0] * H[e]; p[f] = k[1] * H[f]; return p; })); } return this.polys(L, [0, 0, 0], o); }
    const I = H.map(v => v - c);
    for (let a = 0; a < 3; a++) {
      const e = (a + 1) % 3, f = (a + 2) % 3;
      for (const s of S) L.push([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(k => { const p = []; p[a] = s * H[a]; p[e] = k[0] * I[e]; p[f] = k[1] * I[f]; return p; }));
      for (const s of S) for (const t of S) { const q = (A, B, k) => { const p = []; p[a] = k * I[a]; p[e] = s * (A ? H[e] : I[e]); p[f] = t * (B ? H[f] : I[f]); return p; }; L.push([q(1, 0, -1), q(1, 0, 1), q(0, 1, 1), q(0, 1, -1)]); }
    }
    for (const x of S) for (const y of S) for (const z of S) L.push([[x * H[0], y * I[1], z * I[2]], [x * I[0], y * H[1], z * I[2]], [x * I[0], y * I[1], z * H[2]]]);
    return this.polys(L, [0, 0, 0], o);
  }
  cyl(r0, r1, len, ax = 'y', o = {}) {
    const g = new THREE.CylinderGeometry(r1, r0, len, o.seg || 12, 1, !!o.open); if (ax === 'x') g.rotateZ(-Math.PI / 2); if (ax === 'z') g.rotateX(Math.PI / 2); return this.geo(g, o);
  }
  /* профіль має йти від меншої координати до більшої, інакше поверхня вивернеться всередину */
  lathe(pts, seg, ax = 'y', o) { if (pts[pts.length - 1][1] < pts[0][1]) pts = pts.slice().reverse(); const g = new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), seg); if (ax === 'x') g.rotateZ(-Math.PI / 2); if (ax === 'z') g.rotateX(Math.PI / 2); return this.geo(g, o); }
  sph(r, o = {}) { return this.geo(new THREE.SphereGeometry(r, o.seg || 12, o.seg2 || 8), o); }
  tube(pts, r, o = {}) { return this.geo(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => V3(...p)), false, 'catmullrom', o.ten === undefined ? .2 : o.ten), o.n || pts.length * 4, r, o.seg || 5), o); }
  bolts(n, r, R, o) { for (let i = 0; i < n; i++) { const a = i / n * TAU; this.cyl(r, r, .02, 'y', { ...o, seg: 6, x: o.x + Math.cos(a) * R, z: o.z + Math.sin(a) * R }); } return this; }
  build(part, tint) {
    const b = this.p[part]; if (!b) return null; const g = new THREE.BufferGeometry(); if (tint) tint(b);
    g.setAttribute('position', new THREE.Float32BufferAttribute(b.v, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(b.u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(b.c, 3)); g.computeBoundingSphere(); return g;
  }
}
