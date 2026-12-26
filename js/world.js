'use strict';
/* Карта: рельєф, дороги, села, укріплення, колізії. Повна центральна симетрія (x,z) -> (-x,-z), тож жодна сторона не має переваги. */
{
const SEG = 280, SIZE = 1680, CELL = SIZE / SEG, HALF = SIZE / 2, LIM = 715, BANK = 2.2;
const BASES = [{ x: -40, z: 600 }, { x: 40, z: -600 }];

class World {
  constructor(root, map) { this.root = root; this.m = map; this.scene = new THREE.Group(); root.add(this.scene); this.LIM = LIM; this.points = map.points.map(p => ({ ...p })); this.bases = BASES; this.HILLS = map.hills; this.ROADS = map.roads.map(r => ({ ...r })); this.cols = []; this.grid = new Map(); this.stamp = 0; this.supplies = []; this.wy = -99; this.R = rng(1991); }
  *build() {
    yield 'Рельєф пустелі'; this.makeRiver(); this.makeRoads(); this.makeHeights();
    yield 'Ґрунт і дороги'; this.makeGround(); this.makeRoadMesh();
    yield 'Небо та світло'; this.makeSky();
    yield 'Села та укріплення'; this.makeObjects();
    yield 'Рослинність і каміння'; this.makeScatter();
    yield 'Навігація'; this.makeNav(); this.makeMarkers(); this.makeGlow();
  }
  /* звільняє пам'ять карти; спільні текстури й матеріали лишаються */
  dispose() { this.root.remove(this.scene); this.scene.traverse(o => { if (o.isInstancedMesh) o.dispose(); if (o.geometry && o.geometry !== World.prototype._beam) o.geometry.dispose(); }); if (this.sun.shadow.map) this.sun.shadow.map.dispose(); this.groundMat.map.dispose(); this.groundMat.dispose(); this.scene.clear(); }
  /* ---- висоти ---- */
  raw(x, z) {
    const [A, B, C] = this.m.amp, f = (x, z) => {
      const w = fbm(x * .006, z * .006, 2) * 40; const d = Math.sin((x * .72 + z * .35 + w) * .047); const ridge = (1 - Math.abs(d)) ** 1.6;
      return ridge * A * smooth(-.35, .3, fbm(x * .0042 + 9, z * .0042, 2)) + fbm(x * .0035, z * .0035, 4) * B + fbm(x * .02 + 5, z * .02, 2) * C;
    };
    let h = (f(x, z) + f(-x, -z)) * .5;
    for (const [mx, mz, r, H] of this.HILLS) { const d = Math.hypot(x - mx, z - mz) * (1 + .22 * vnoise((x - mx) * Math.sign(mz || 1) * .045 + 3, (z - mz) * Math.sign(mz || 1) * .045)); if (d < r * 1.3) h += H * (smooth(r * 1.1, r * .52, d) * .82 + .18 * smooth(r * .5, 0, d)); }
    if (this.m.extra) h += this.m.extra(x, z); const e = Math.max(Math.abs(x), Math.abs(z)), M = this.m.rim; h += M ? smooth(M[0], M[1], e) * M[2] * (.75 + .9 * (vnoise(Math.abs(x + z) * .011, Math.abs(x - z) * .011) * .5 + .25)) : smooth(730, 830, e) * 34; return h;
  }
  makeRoads() {
    for (const r of this.ROADS) {
      const c = new THREE.CatmullRomCurve3(r.p.map(p => V3(p[0], 0, p[1])), false, 'centripetal'), n = Math.round(c.getLength() / 3); r.pts = c.getSpacedPoints(n);
      let h = r.pts.map(p => this.raw(p.x, p.z)); for (let k = 0; k < 14; k++)h = h.map((v, i) => (h[Math.max(0, i - 1)] + v * 2 + h[Math.min(n, i + 1)]) / 4 * 1); for (let k = 0; k < 3; k++) { const W = 9; h = h.map((v, i) => { let s = 0, c = 0; for (let j = -W; j <= W; j++) { const q = h[i + j]; if (q !== undefined) { s += q; c++; } } return s / c; }); }
      r.pts.forEach((p, i) => p.y = h[i] + (r.dip || 0) * smooth(0, 14, i) * smooth(0, 14, n - i));
    }
  }
  makeHeights() {
    const n = SEG + 1, H = this.H = new Float32Array(n * n), D = new Float32Array(n * n).fill(99), A = new Float32Array(n * n), W = new Float32Array(n * n);
    for (const r of this.ROADS) for (const p of r.pts) {
      const ci = Math.round((p.x + HALF) / CELL), cj = Math.round((p.z + HALF) / CELL);
      const K = Math.ceil((r.w + 20) / CELL); for (let j = cj - K; j <= cj + K; j++)for (let i = ci - K; i <= ci + K; i++) { if (i < 0 || j < 0 || i >= n || j >= n) continue; const d = Math.max(0, Math.hypot(i * CELL - HALF - p.x, j * CELL - HALF - p.z) - r.w); const k = j * n + i; if (d < D[k]) D[k] = d; const w = 1 / (1 + d * d * d * .2) ** 2; A[k] += p.y * w; W[k] += w; }
    }
    const flats = [...this.points.map(p => ({ ...p, r: p.id === 'B' ? 85 : 62 })), ...BASES.map(b => ({ ...b, r: 72 })), ...this.m.flats.map(f => ({ x: f[0], z: f[1], r: f[2] }))]; for (const f of flats) { let s = 0; for (let i = 0; i < 24; i++)s += this.raw(f.x + Math.cos(i) * f.r * .5, f.z + Math.sin(i) * f.r * .5); f.h = s / 24; }
    /* місто стоїть на рівній площі, долина — на рівні берега */ const lv = this.m.level, rv = this.river, fk = lv || rv ? 0 : .06; if (lv) flats.slice(0, 3).forEach(f => f.h = lv.y); if (rv) flats.forEach(f => { if (this.rd(f.x, f.z) < 190) f.h = rv.y + BANK; });
    this.flats = flats;
    for (let j = 0; j < n; j++)for (let i = 0; i < n; i++) {
      const x = i * CELL - HALF, z = j * CELL - HALF, k = j * n + i; let h = this.raw(x, z);
      if (D[k] < 20) h = lerp(A[k] / W[k], h, smooth(6, 20, D[k]));
      if (lv) { const d = Math.max(Math.abs(x) - lv.hx, Math.abs(z) - lv.hz, 0); if (d < lv.e) h = lerp(lv.y, h, smooth(0, lv.e, d)); }
      for (const f of flats) { const d = Math.hypot(x - f.x, z - f.z); if (d < f.r * 1.6) h = lerp(f.h + (h - f.h) * fk, h, smooth(f.r, f.r * 1.6, d)); }
      /* земляні вали навколо блокпостів і баз */
      for (const f of lv ? [flats[3], flats[4]] : [flats[0], flats[2], flats[3], flats[4]]) { const d = Math.hypot(x - f.x, z - f.z), R = f.r * .98, a = Math.atan2(z - f.z, x - f.x); if (Math.abs(d - R) < 9 && Math.cos(a * 4 + (f.z > 0 ? 0 : Math.PI * 4)) > -.1 && D[k] > 9) h += 2.7 * (1 - Math.abs(d - R) / 9); }
      /* русло ріки */ if (rv) { const d = this.RD[k], w = this.RW[k], lo = rv.y + BANK; if (h < lo) h = lo - (lo - h) * .2; h = lerp(rv.y + BANK, h, smooth(w + 14, w + 100, d)); h = lerp(rv.y - 2.6, h, smooth(w - 5, w + 6, d)); }
      H[k] = h;
    } this.D = D;
  }
  /* ріка: відстань до осі русла у вузлах сітки; мости — рівні настили понад водою */
  makeRiver() {
    const v = this.river = this.m.river, n = SEG + 1; if (!v) return; this.wy = v.y; const c = new THREE.CatmullRomCurve3(v.p.map(p => V3(p[0], 0, p[1])), false, 'centripetal'); v.pts = c.getSpacedPoints(Math.round(c.getLength() / 3)); v.pts.forEach(p => p.w = v.w(p.x)); const D = this.RD = new Float32Array(n * n).fill(999), W = this.RW = new Float32Array(n * n).fill(12), K = 34;
    for (const p of v.pts) { const ci = Math.round((p.x + HALF) / CELL), cj = Math.round((p.z + HALF) / CELL); for (let j = Math.max(0, cj - K); j <= Math.min(SEG, cj + K); j++)for (let i = Math.max(0, ci - K); i <= Math.min(SEG, ci + K); i++) { const d = Math.hypot(i * CELL - HALF - p.x, j * CELL - HALF - p.z), k = j * n + i; if (d < D[k]) { D[k] = d; W[k] = p.w; } } }
    this.bridges = this.m.bridges.map(b => ({ ...b, y: v.y + BANK + .1 }));
  }
  rd(x, z) { if (!this.RD) return 999; const n = SEG + 1, u = clamp((x + HALF) / CELL, 0, SEG - .001), v = clamp((z + HALF) / CELL, 0, SEG - .001), i = u | 0, j = v | 0, D = this.RD, k = j * n + i; return lerp(lerp(D[k], D[k + 1], u - i), lerp(D[k + n], D[k + n + 1], u - i), v - j); }
  wet(x, z) { return this.wy > -90 && this.height(x, z) < this.wy; }
  height(x, z) { const h = this.land(x, z); if (this.bridges) for (const b of this.bridges) if (Math.abs(x - b.x) < b.w + .9 && Math.abs(z - b.z) < b.l) return Math.max(h, b.y); return h; }
  land(x, z) {
    let u = (x + HALF) / CELL, v = (z + HALF) / CELL; u = clamp(u, 0, SEG - .001); v = clamp(v, 0, SEG - .001); const i = u | 0, j = v | 0, n = SEG + 1; u -= i; v -= j;
    const H = this.H, k = j * n + i, b = H[k + 1], c = H[k + n]; if (u + v < 1) { const a = H[k]; return a + u * (b - a) + v * (c - a); } const d = H[k + n + 1]; return d + (1 - u) * (c - d) + (1 - v) * (b - d);
  }
  normal(x, z, o = V3()) { const e = 2.5; return o.set(this.height(x - e, z) - this.height(x + e, z), 2 * e, this.height(x, z - e) - this.height(x, z + e)).normalize(); }
  onRoad(x, z) { const i = clamp(Math.round((x + HALF) / CELL), 0, SEG), j = clamp(Math.round((z + HALF) / CELL), 0, SEG); return this.D[j * (SEG + 1) + i] < 1.5; }
  /* ---- поверхня ---- */
  makeGround() {
    const n = SEG + 1, H = this.H, M = 1024, pal = this.m.pal, pb = pal.base;
    const macro = pixels(M, (u, v) => {
      const x = u * SIZE - HALF, z = v * SIZE - HALF, a = this.height(x + 3, z) - this.height(x - 3, z), b = this.height(x, z + 3) - this.height(x, z - 3), sl = Math.hypot(a, b) / 6;
      const f = fbm(x * .012, z * .012, 4), g = fbm(x * .07 + 40, z * .07, 3), rock = smooth(.36, .62, sl + g * .16), grav = smooth(.02, .3, fbm(x * .006 + 70, z * .006, 3)) * (.6 + g);
      let c = [pb[0] + f * 26 + g * 9, pb[1] + f * 25 + g * 9, pb[2] + f * 22 + g * 9]; const mix = (q, t) => { c = c.map((w, i) => lerp(w, q[i], clamp(t, 0, 1))); };
      mix(pal.grav, grav * .7); mix([pal.rock[0] + g * 50, pal.rock[1] + g * 42, pal.rock[2] + g * 32], rock); if (pal.oil) { mix([44, 36, 29], smooth(.12, .34, fbm(x * .009 + 13, z * .009, 4)) * .8); for (const q of this.m.wells) mix([26, 21, 18], .9 * smooth(46, 8, Math.hypot(x - q[0], z - q[1]) * (1 + g * .5))); }
      for (const s of this.flats) { const d = Math.hypot(x - s.x, z - s.z); if (d < s.r * 1.2) mix(pal.flat, .45 * smooth(s.r * 1.2, s.r * .6, d) * (.8 + g)); }
      if (pal.green) { const d = this.rd(x, z), h = this.land(x, z) - this.wy; mix(pal.green, smooth(150, 30, d + f * 70) * (.62 + g * .7) * (1 - rock)); if (d < 30) mix([92, 76, 52], smooth(1.6, .3, h)); } if (this.m.level) { const q = this.m.level; mix(pal.town, smooth(40, 0, Math.max(Math.abs(x) - q.hx, Math.abs(z) - q.hz)) * (.7 + g)); } return c;
    });
    this.macro = macro;
    const map = new THREE.CanvasTexture(macro); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8; map.flipY = false;
    const C0 = World.tex || (World.tex = {}), rip = (u, v) => Math.sin((v * 14 + fbm(u * 4, v * 4, 3, 4) * 1.6) * TAU) * .32 + fbm(u * 24, v * 24, 3, 24) * .8;
    const nm = C0.nm = C0.nm || normalTex(512, rip, 2.4, SIZE / 11);
    const det = C0.det = C0.det || ctex(pixels(512, (u, v) => { const a = fbm(u * 8, v * 8, 5, 8), peb = vnoise(u * 90, v * 90, 90) > .72 ? -.32 : 0, w = 128 + (a * .55 + peb) * 100; return [w, w, w]; }), 1, false);
    const mat = this.groundMat = new THREE.MeshStandardMaterial({ map, normalMap: nm, roughness: .97, metalness: 0 }); mat.normalScale.set(.42, .42);
    mat.onBeforeCompile = s => {
      s.uniforms.det = { value: det }; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D det;')
        .replace('#include <map_fragment>', `#include <map_fragment>
        { vec2 q=vMapUv*${SIZE.toFixed(1)}; float a=texture2D(det,q/3.1).g, b=texture2D(det,q/23.).g, c=texture2D(det,q/131.).g; float n=clamp(1.-length(vViewPosition)/90.,0.,1.); diffuseColor.rgb*=mix(1.,a*2.,.55*n)*mix(1.,b*2.,.42)*mix(1.,c*2.,.3); }`);
    };
    const C = 5, S = SEG / C, gN = (i, j) => { const g = (i, j) => H[clamp(j, 0, SEG) * n + clamp(i, 0, SEG)]; return V3(g(i - 1, j) - g(i + 1, j), 2 * CELL, g(i, j - 1) - g(i, j + 1)).normalize(); };
    for (let cj = 0; cj < C; cj++)for (let ci = 0; ci < C; ci++) {
      const P = [], N = [], U = [], I = []; for (let j = 0; j <= S; j++)for (let i = 0; i <= S; i++) { const a = ci * S + i, b = cj * S + j, q = gN(a, b); P.push(a * CELL - HALF, H[b * n + a], b * CELL - HALF); N.push(q.x, q.y, q.z); U.push(a / SEG, b / SEG); if (i < S && j < S) { const k = j * (S + 1) + i; I.push(k, k + S + 1, k + 1, k + 1, k + S + 1, k + S + 2); } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I);
      const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.matrixAutoUpdate = false; this.scene.add(m);
    }
    /* пласка пустеля за межами карти */
    const far = new THREE.Mesh(new THREE.RingGeometry(HALF * .97, 6000, 48, 1), new THREE.MeshStandardMaterial({ color: new THREE.Color(`rgb(${pal.base.map(v => v * .94 | 0)})`), roughness: 1 })); far.rotation.x = -Math.PI / 2; far.position.y = 4; this.scene.add(far);
  }
  makeRoadMesh() {
    const C0 = World.tex, asp = C0.asp = C0.asp || ctex(canvas(256, 512, (g, w, h) => {
      g.clearRect(0, 0, w, h); const im = g.createImageData(w, h); for (let y = 0; y < h; y++)for (let x = 0; x < w; x++) { const u = x / w, v = y / h, e = Math.min(u, 1 - u), n = fbm(u * 8, v * 16, 4, 8), k = 78 + n * 34 + (Math.random() - .5) * 22, sand = smooth(.2, .04, e + n * .09), i = (y * w + x) * 4; im.data[i] = lerp(k, 196, sand); im.data[i + 1] = lerp(k * .97, 164, sand); im.data[i + 2] = lerp(k * .92, 118, sand); im.data[i + 3] = 255 * smooth(0, .07, e + n * .03); } g.putImageData(im, 0, 0);
      g.fillStyle = 'rgba(214,196,140,.72)'; g.fillRect(w / 2 - 3, 40, 6, 210); g.globalAlpha = .6; g.fillStyle = '#d8d0b8'; g.fillRect(34, 0, 4, h); g.fillRect(w - 38, 0, 4, h); g.globalAlpha = 1; g.strokeStyle = 'rgba(30,28,26,.7)'; for (let i = 0; i < 9; i++) { g.lineWidth = 1 + Math.random(); g.beginPath(); let x = 40 + Math.random() * 170, y = Math.random() * h; g.moveTo(x, y); for (let k = 0; k < 7; k++)g.lineTo(x += (Math.random() - .5) * 40, y += Math.random() * 22); g.stroke(); }
    }), 1); const dirt = C0.dirt = C0.dirt || ctex(canvas(256, 512, (g, w, h) => { const im = g.createImageData(w, h); for (let y = 0; y < h; y++)for (let x = 0; x < w; x++) { const u = x / w, v = y / h, e = Math.min(u, 1 - u), n = fbm(u * 8, v * 16, 4, 8), rut = Math.max(smooth(.09, .03, Math.abs(u - .3 + n * .03)), smooth(.09, .03, Math.abs(u - .7 + n * .03))), k = 1 - rut * .22 + n * .2, i = (y * w + x) * 4; im.data[i] = 172 * k; im.data[i + 1] = 138 * k; im.data[i + 2] = 96 * k; im.data[i + 3] = 235 * smooth(0, .22, e + n * .12); } g.putImageData(im, 0, 0); }), 1);
    const run = this.m.roads.some(r => r.runway) && (C0.run = C0.run || ctex(canvas(512, 1024, (g, w, h) => { const im = g.createImageData(w, h); for (let y = 0; y < h; y++)for (let x = 0; x < w; x++) { const u = x / w, v = y / h, e = Math.min(u, 1 - u), k = 112 + fbm(u * 10, v * 20, 4, 10) * 34 + (hash2(x, y) - .5) * 16 - (y % 256 < 4 || x % 128 < 3 ? 34 : 0) - 26 * smooth(.16, .02, Math.abs(u - .5)) * (fbm(u * 30, v * 3, 2, 30) + .6), i = (y * w + x) * 4; im.data[i] = k; im.data[i + 1] = k * .97; im.data[i + 2] = k * .91; im.data[i + 3] = 255 * smooth(0, .015, e); } g.putImageData(im, 0, 0); g.fillStyle = 'rgba(226,222,206,.8)'; g.fillRect(w / 2 - 5, 90, 10, 560); g.fillRect(26, 0, 7, h); g.fillRect(w - 33, 0, 7, h); g.fillStyle = 'rgba(24,22,20,.8)'; for (const [x, y, r] of [[150, 260, 34], [370, 700, 46], [250, 900, 22]]) { g.beginPath(); for (let i = 0; i < 14; i++) { const a = i / 14 * TAU, q = r * (.7 + hash2(i, x) * .5); g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.fill(); } }), 1));
    const wad = this.ROADS.some(r => r.wadi) && (C0.wad = C0.wad || ctex(pixels(512, (u, v) => { const e = Math.min(u, 1 - u), n = fbm(u * 8, v * 8, 5, 8), p = vnoise(u * 64, v * 64, 64), q = vnoise(u * 130, v * 130, 130), cr = Math.abs(fbm(u * 9 + 4, v * 9, 3, 9)) < .02 ? -26 : 0, k = 1 + n * .34 + (p > .45 ? .16 : p < -.55 ? -.2 : 0) + q * .06; return [196 * k + cr, 172 * k + cr, 142 * k + cr, 240 * smooth(0, .24, e + n * .14)]; }), 1));
    this.ROADS.forEach((r, ri) => {
      const P = [], N = [], U = [], I = [], K = 6; r.pts.forEach((p, i) => {
        const a = r.pts[Math.max(0, i - 1)], b = r.pts[Math.min(r.pts.length - 1, i + 1)], tx = b.x - a.x, tz = b.z - a.z, l = Math.hypot(tx, tz), nx = -tz / l, nz = tx / l; for (let k = 0; k <= K; k++) { const s = (k / K * 2 - 1) * r.w * 1.12, x = p.x + nx * s, z = p.z + nz * s, q = this.normal(x, z); P.push(x, this.height(x, z) + .05, z); N.push(q.x, q.y, q.z); U.push(k / K, i * 3 / (r.runway ? 60 : r.wadi ? 18 : 14)); if (k < K && i < r.pts.length - 1) { const o = i * (K + 1) + k; I.push(o, o + 1, o + K + 1, o + 1, o + K + 2, o + K + 1); } }
      });
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I);
      const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: r.runway ? run : r.wadi ? wad : r.asphalt ? asp : dirt, transparent: true, depthWrite: false, roughness: .93, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -8 - ri * 2 })); m.receiveShadow = true; m.renderOrder = r.asphalt ? -7 : -8; this.scene.add(m);
    });
  }
  makeSky() {
    const s = this.scene, M = this.m, K = M.sky, sun = this.sunDir = V3(...M.sun).normalize(), fog = new THREE.Color(M.fog), v3 = a => ({ value: V3(...a) }); this.root.fog = new THREE.FogExp2(fog, M.fogD); this.root.background = fog;
    const sky = this.sky = new THREE.Mesh(new THREE.SphereGeometry(3000, 32, 20), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { sun: { value: sun }, hz: v3(K.hz), mid: v3(K.mid), top: v3(K.top), cc: v3(K.cloud), gl: v3(K.glow), ng: { value: M.night ? 1 : 0 }, dk: { value: 1 }, th: G.sight.th }, vertexShader: 'varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec3 d;uniform vec3 sun,hz,mid,top,cc,gl;uniform float ng,th,dk;float h(vec2 p){return fract(sin(dot(p,vec2(12.9,78.2)))*43758.5);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
      void main(){vec3 v=normalize(d);float y=max(v.y,0.);vec3 c=mix(hz,mid,smoothstep(0.,.24,y));c=mix(c,top,smoothstep(.16,.85,y));
      vec2 q=v.xz/(y+.12);float cl=n(q*1.3)*.5+n(q*3.1)*.3+n(q*7.)*.2;c=mix(c,cc,smoothstep(.52,.9,cl)*.45*smoothstep(.02,.25,y));
      float a=max(dot(v,sun),0.);if(ng>.5){vec2 g=vec2(atan(v.z,v.x)*60.,v.y*95.),i=floor(g);float r=h(i);vec2 f=fract(g)-vec2(.3+.4*h(i+7.),.3+.4*h(i+3.));c+=step(.93,r)*smoothstep(.13,.0,length(f*vec2(max(.2,sqrt(1.-y*y)),1.)))*vec3(.8,.88,1.)*(.25+fract(r*91.)*.9)*smoothstep(.02,.3,y)*(1.-smoothstep(.5,.8,cl)*.8);float mo=smoothstep(.99945,.99965,a);c=mix(c,vec3(1.5,1.55,1.6)*(.72+.4*n(v.xy*90.)),mo);c+=gl*(pow(a,700.)*.5+pow(a,40.)*.1);}else c+=gl*(pow(a,900.)*14.+pow(a,40.)*.32+pow(a,6.)*.16);c=mix(c,vec3(.012+.05*(1.-smoothstep(0.,.25,y))),th);gl_FragColor=vec4(c*dk,1.);#include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`.replace('1.);#include', '1.);\n#include') })); sky.frustumCulled = false; sky.renderOrder = -10; s.add(sky);
    s.add(this.hemi = new THREE.HemisphereLight(...M.hemi)); const L = this.sun = new THREE.DirectionalLight(M.sunC, M.sunI); L.castShadow = true; L.shadow.mapSize.set(2048, 2048); const c = L.shadow.camera; c.left = c.bottom = -75; c.right = c.top = 75; c.near = 10; c.far = 420; L.shadow.bias = -.0004; L.shadow.normalBias = .05; s.add(L, L.target);
  }
  /* ---- колізії ---- */
  addCol(c) { this.cols.push(c); const r = c.r || Math.hypot(c.hx, c.hz); for (let i = Math.floor((c.x - r) / 24); i <= Math.floor((c.x + r) / 24); i++)for (let j = Math.floor((c.z - r) / 24); j <= Math.floor((c.z + r) / 24); j++) { const k = i * 4096 + j; let a = this.grid.get(k); if (!a) this.grid.set(k, a = []); a.push(c); } return c; }
  boxCol(x, z, hx, hz, yaw, h, lo = 0) { if (this.noCol) return null; const y = this.height(x, z) - (this.sink || 0); return this.addCol({ x, z, hx, hz, c: Math.cos(yaw), s: Math.sin(yaw), y0: y - 3, y1: y + h, lo }); }
  cylCol(x, z, r, h) { const y = this.height(x, z) - (this.sink || 0); return this.addCol({ x, z, r, h, low: h < .85 && r < 1.3, y0: y - 3, y1: y + h }); }
  near(x, z, r, fn) { const st = ++this.stamp; for (let i = Math.floor((x - r) / 24); i <= Math.floor((x + r) / 24); i++)for (let j = Math.floor((z - r) / 24); j <= Math.floor((z + r) / 24); j++) { const a = this.grid.get(i * 4096 + j); if (a) for (const c of a) if (c.st !== st) { c.st = st; fn(c); } } }
  /* виштовхування кола з перешкод: повертає сумарний вектор */
  push(x, z, r, out) {
    out.x = out.z = 0; let hit = false; this.near(x, z, r, c => { if (c.low) return; /* дрібне каміння переїжджають */
      const dx = x + out.x - c.x, dz = z + out.z - c.z; if (c.r) { const d = Math.hypot(dx, dz), p = r + c.r - d; if (p > 0) { hit = true; const k = d > .001 ? p / d : 0; out.x += dx * k; out.z += dz * k; } return; }
      const lx = dx * c.c - dz * c.s, lz = dx * c.s + dz * c.c, qx = clamp(lx, -c.hx, c.hx), qz = clamp(lz, -c.hz, c.hz); let ex = lx - qx, ez = lz - qz, d = Math.hypot(ex, ez); if (d >= r) return; hit = true;
      if (d < 1e-4) { const px = c.hx - Math.abs(lx), pz = c.hz - Math.abs(lz); if (px < pz) { ex = Math.sign(lx || 1) * (px + r); ez = 0; } else { ez = Math.sign(lz || 1) * (pz + r); ex = 0; } } else { const k = (r - d) / d; ex *= k; ez *= k; } out.x += ex * c.c + ez * c.s; out.z += -ex * c.s + ez * c.c;
    }); return hit;
  }
  /* промінь проти будівель і рельєфу. Повертає {t, n, kind} або null */
  ray(o, d, max, noTerrain) {
    let best = max, n = null, kind = null; const st = ++this.stamp, L = Math.hypot(d.x, d.z);
    const test = c => {
      if (c.st === st || c.water) return; c.st = st; const ox = o.x - c.x, oz = o.z - c.z; if (c.r) {
        const a = d.x * d.x + d.z * d.z, b = ox * d.x + oz * d.z, q = ox * ox + oz * oz - c.r * c.r, D = b * b - a * q; if (D < 0 || a < 1e-9) return; const t = (-b - Math.sqrt(D)) / a; if (t > 0 && t < best) { const y = o.y + d.y * t; if (y > c.y0 && y < c.y1) { best = t; n = V3((ox + d.x * t) / c.r, 0, (oz + d.z * t) / c.r); kind = 'wall'; return; } }
        if (d.y < 0) { const t = (c.y1 - o.y) / d.y; if (t > 0 && t < best && Math.hypot(ox + d.x * t, oz + d.z * t) < c.r) { best = t; n = V3(0, 1, 0); kind = 'wall'; } } return;
      }
      const lx = ox * c.c - oz * c.s, lz = ox * c.s + oz * c.c, ex = d.x * c.c - d.z * c.s, ez = d.x * c.s + d.z * c.c; let t0 = 0, t1 = best, ax = -1, sg = 0; const S = [[lx, ex, -c.hx, c.hx], [o.y, d.y, c.y0, c.y1], [lz, ez, -c.hz, c.hz]];
      for (let i = 0; i < 3; i++) { const [p, v, a, b] = S[i]; if (Math.abs(v) < 1e-9) { if (p < a || p > b) return; continue; } let u = (a - p) / v, w = (b - p) / v, s = -1; if (u > w) { const q = u; u = w; w = q; s = 1; } if (u > t0) { t0 = u; ax = i; sg = s; } if (w < t1) t1 = w; if (t0 > t1) return; }
      if (ax < 0) return; best = t0; n = ax === 1 ? V3(0, sg, 0) : ax === 0 ? V3(sg * c.c, 0, -sg * c.s) : V3(sg * c.s, 0, sg * c.c); kind = 'wall';
    };
    const cells = q => { const a = this.grid.get(q); if (a) a.forEach(test); }; if (L > .01) { const step = 12 / L; for (let t = 0; t < max + step; t += step) { if (t - step * 3 > best) break; const i = Math.floor((o.x + d.x * t) / 24), j = Math.floor((o.z + d.z * t) / 24); cells(i * 4096 + j); const fx = (o.x + d.x * t) / 24 - i, fz = (o.z + d.z * t) / 24 - j; if (fx < .5) cells((i - 1) * 4096 + j); else cells((i + 1) * 4096 + j); if (fz < .5) cells(i * 4096 + j - 1); else cells(i * 4096 + j + 1); } } else cells(Math.floor(o.x / 24) * 4096 + Math.floor(o.z / 24));
    if (!noTerrain) { const st = 4, wy = this.wy, gh = (x, z) => Math.max(wy, this.height(x, z)); let p = 0; for (let t = Math.min(st, best); ; t = Math.min(t + st, best)) { if (o.y + d.y * t < gh(o.x + d.x * t, o.z + d.z * t)) { let a = p, b = t; for (let i = 0; i < 9; i++) { const m = (a + b) / 2; if (o.y + d.y * m < gh(o.x + d.x * m, o.z + d.z * m)) b = m; else a = m; } best = b; n = this.normal(o.x + d.x * b, o.z + d.z * b); kind = 'ground'; break; } p = t; if (t >= best) break; } }
    return kind ? { t: best, n, kind } : null;
  }
  los(a, b) { const d = V3().subVectors(b, a), l = d.length(); d.divideScalar(l || 1); return !this.ray(a, d, l - .5); }
}
World.prototype.SIZE = SIZE; World.prototype.HALF = HALF;
G.World = World;
}
