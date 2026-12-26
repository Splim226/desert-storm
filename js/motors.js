'use strict';
/* Звук їзди. Двигун будується із запалювань окремих циліндрів, що проходять крізь резонанси вихлопу; гусениці — з ударів окремих ланок.
   Частота запалювань = оберти / 60 * циліндри / 2 (чотиритактний) або * циліндри (двотактний Detroit Diesel у M113). */
{
const M = {
  m1a1: { turb: 1, gears: [0, .3, .58, 1.2], link: .194, pad: 1 },
  m2: { cyl: 8, f: [47, 160], pipe: .0052, whine: 9.3, wg: .05, gears: [0, .24, .48, .76, 1.3], link: .152, pad: 1, seed: 3 },
  /* LAV-25: Detroit Diesel 6V53T, та сама двотактна родина, що в M113, але з турбіною; шини замість гусениць */ lav25: { cyl: 6, f: [62, 262], pipe: .0033, whine: 5.6, wg: .11, gears: [0, .16, .3, .47, .68, 1.3], tyre: 1, link: .14, seed: 37, bright: 1.25 },
  /* БРДМ-2: бензиновий V8 ГАЗ-41, рівний і м'який */ brdm: { cyl: 8, f: [48, 214], pipe: .0058, gears: [0, .2, .42, .7, 1.3], tyre: 1, link: .11, seed: 43, bright: .95 },
  m113: { cyl: 6, f: [60, 255], pipe: .0036, whine: 4.1, wg: .1, gears: [0, .33, .66, 1.3], link: .152, pad: 1, seed: 7, bright: 1.35 },
  /* AMX-30B2: горизонтальний 12-циліндровий HS 110, оберти вищі, ніж у Т-72 */ amx30: { cyl: 12, f: [70, 218], pipe: .0062, whine: 8.6, wg: .05, gears: [0, .19, .35, .54, .76, 1.3], link: .16, seed: 31, bright: 1.12 },
  t72: { cyl: 12, f: [78, 196], pipe: .0074, whine: 7.2, wg: .045, gears: [0, .14, .28, .42, .58, .78, 1.3], link: .137, seed: 11 },
  t62: { cyl: 12, f: [66, 178], pipe: .0088, gears: [0, .2, .4, .64, 1.3], link: .137, seed: 19, loose: 1.5 },
  bmp1: { cyl: 6, f: [38, 128], pipe: .0046, gears: [0, .2, .42, .7, 1.3], link: .15, seed: 23, bright: 1.15 },
  bmp2: { cyl: 6, f: [41, 134], pipe: .0042, whine: 11.5, wg: .055, gears: [0, .2, .42, .7, 1.3], link: .15, seed: 29, bright: 1.15 }
};
const rnd32 = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
/* фільтри по кільцю: два проходи, щоб шов петлі не клацав */
const bq = (x, sr, type, f, q) => { const n = x.length, w = TAU * Math.min(f, sr * .45) / sr, a = Math.sin(w) / (2 * q), c = Math.cos(w), a0 = 1 + a; let b0, b1, b2; if (type === 'lp') { b0 = b2 = (1 - c) / 2; b1 = 1 - c; } else if (type === 'hp') { b0 = b2 = (1 + c) / 2; b1 = -1 - c; } else { b0 = a; b1 = 0; b2 = -a; } b0 /= a0; b1 /= a0; b2 /= a0; const a1 = -2 * c / a0, a2 = (1 - a) / a0, y = new Float32Array(n); let x1 = 0, x2 = 0, y1 = 0, y2 = 0; for (let p = 0; p < 2; p++)for (let i = 0; i < n; i++) { const v = b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v; } return y; };
const comb = (x, d, k) => { const n = x.length, y = new Float32Array(n); let l = 0; for (let p = 0; p < 2; p++)for (let i = 0; i < n; i++) { l += (y[(i - d + n) % n] - l) * .42; y[i] = x[i] - k * l; } return y; };
const mix = (n, L) => { const y = new Float32Array(n); for (const [x, g] of L) for (let i = 0; i < n; i++)y[i] += x[i] * g; return y; };
const norm = (x, r) => { let s = 0; for (const v of x) s += v * v; const k = r / Math.sqrt(s / x.length + 1e-12); for (let i = 0; i < x.length; i++) { const v = x[i] * k; x[i] = Math.tanh(v * .8) / .8; } return x; };
const noise = (n, R) => { const y = new Float32Array(n); for (let i = 0; i < n; i++)y[i] = R() * 2 - 1; return y; };

/* дизель на сталій частоті запалювань f: [вихлоп, стукіт] */
const diesel = (sr, s, f, hi) => {
  const R = rnd32(s.seed + (hi ? 500 : 0)), N = Math.max(1, Math.round(f * 2.2 / s.cyl)) * s.cyl, n = Math.round(N / f * sr), x = new Float32Array(n), kn = new Float32Array(n), C = rnd32(s.seed), amp = [], off = []; for (let c = 0; c < s.cyl; c++) { amp.push(1 + (C() - .5) * .5 + (c % 2 ? .13 : -.13)); off.push((C() - .5) * .13 + (c % 2 ? .05 : 0)); }
  const T = sr / f, t1 = T * (hi ? .2 : .13), t2 = t1 * .22; let slow = 0;
  for (let i = 0; i < N; i++) { const c = i % s.cyl; slow = slow * .9 + (R() - .5) * .1; const A = amp[c] * (1 + (R() - .5) * .28 + slow), o = Math.round((i + off[c] + (R() - .5) * .035) * T), L = Math.min(n, t1 * 7 | 0); for (let j = 0; j < L; j++) { const e = Math.exp(-j / t1) - Math.exp(-j / t2); x[((o + j) % n + n) % n] += A * e * (1 + (R() * 2 - 1) * .5); } const K = sr * .004 | 0, kA = A * (.6 + R() * .8); for (let j = 0; j < K; j++)kn[((o + j) % n + n) % n] += kA * (R() * 2 - 1) * Math.exp(-j / (sr * .0009)); }
  const b = s.bright || 1, p = bq(comb(x, Math.round(s.pipe * sr), .58), sr, 'hp', 32, .7); let y = mix(n, [[bq(p, sr, 'lp', 210 * b, .8), 1], [bq(p, sr, 'bp', 140 * b, 1.3), .7], [bq(p, sr, 'bp', 330 * b, 1.6), .8], [bq(p, sr, 'bp', 720 * b, 1.4), .55], [bq(p, sr, 'bp', 1500 * b, 1.1), .3], [bq(p, sr, 'bp', 2900, 1), .13]]);
  y = norm(y, .26); if (s.whine) { const k = Math.round(f * s.whine * n / sr), m = Math.round(3.1 * n / sr); for (let i = 0; i < n; i++)y[i] += Math.sin(TAU * k * i / n) * s.wg * (hi ? .5 : .16) * (.8 + .2 * Math.sin(TAU * m * i / n)); }
  const k = norm(mix(n, [[bq(kn, sr, 'bp', 1150, 1.8), 1], [bq(kn, sr, 'bp', 2100, 2.5), .8], [bq(kn, sr, 'bp', 3700, 2), .4]]), .2); return [y, k];
};
/* газова турбіна AGT1500: свист компресора, гул редуктора, широкий рев вихлопу */
const turbine = sr => {
  const n = Math.round(sr * 3), R = rnd32(41), w = noise(n, R), wh = new Float32Array(n), S = [[430, .22, 2], [862, .16, 5], [1290, .4, 3], [1307, .22, 7], [2580, .2, 4], [3870, .07, 6]]; for (const [f, a, m] of S) { const k = Math.round(f * n / sr), q = R() * TAU; for (let i = 0; i < n; i++)wh[i] += a * Math.sin(TAU * k * i / n + q + .9 * Math.sin(TAU * m * i / n)) * (.82 + .18 * Math.sin(TAU * (m + 1) * i / n + q)); }
  const y = norm(mix(n, [[bq(w, sr, 'bp', 1290, 9), .9], [wh, .42]]), .15), ro = norm(mix(n, [[bq(bq(w, sr, 'lp', 260, .6), sr, 'hp', 40, .7), 3.2], [bq(w, sr, 'bp', 520, .8), .9], [bq(w, sr, 'bp', 1500, .6), .35]]), .26), hs = norm(mix(n, [[bq(w, sr, 'bp', 3600, .8), 1], [bq(w, sr, 'bp', 6500, 1), .5]]), .16); return [y, ro, hs];
};
/* гусениця на швидкості v: ланки лягають на ґрунт, котки перекочуються через шарніри, зірочка клацає */
const track = (sr, s, v) => {
  const R = rnd32(77 + (s.pad ? 1 : 0) + (v * 10 | 0)), f = v / s.link, N = Math.max(40, Math.round(f * 3)), n = Math.round(N / f * sr), gr = new Float32Array(n), me = new Float32Array(n), cl = s.loose || 1, st = s.pad ? .45 : 1, q = Math.min(1, v / 6);
  const hit = (buf, o, a, d) => { const L = d * 6 * sr | 0; for (let j = 0; j < L && j < n; j++)buf[((o + j) % n + n) % n] += a * (R() * 2 - 1) * Math.exp(-j / (d * sr)); };
  for (let k = 0; k < 2; k++)for (let i = 0; i < N; i++) { const o = (i + k * .43 + (R() - .5) * .22) / N * n | 0, sw = .7 + .3 * Math.sin(TAU * i / 13 + k * 2); hit(gr, o, (.5 + R() * .7) * sw, .006); hit(me, o + sr * .002 | 0, st * (.35 + R() ** 3 * 1.9 * cl) * sw, .0016); if (R() < .16 * cl) hit(me, o + R() * n / N | 0, st * (1 + R() * 1.6), .003); }
  const g = mix(n, [[bq(gr, sr, 'lp', 170, .9), 1.7], [bq(gr, sr, 'bp', 340, 1), .8]]), m = mix(n, [[bq(me, sr, 'bp', 640, 5), .9], [bq(me, sr, 'bp', 1130, 8), .9], [bq(me, sr, 'bp', 1870, 10), .8], [bq(me, sr, 'bp', 2950, 9), .55], [bq(me, sr, 'bp', 4600, 5), .3], [bq(me, sr, 'hp', 3000, .7), .1]]); norm(g, .2); norm(m, .16 + .02 * q); return mix(n, [[g, 1], [m, s.pad ? .55 : 1]]);
};
/* шини: гул протектора, шурхіт піску й глухі удари підвіски */
const tyre = (sr, s, v) => {
  const R = rnd32(131 + (v * 10 | 0)), n = Math.round(sr * 3), w = noise(n, R), th = new Float32Array(n), hum = new Float32Array(n), f = v / s.link, L = [[1, .5], [2, .22], [3.01, .1]]; for (const [m, a] of L) { const k = Math.round(f * m * n / sr); for (let i = 0; i < n; i++) hum[i] += a * Math.sin(TAU * k * i / n + 1.1 * Math.sin(TAU * 5 * i / n)) * (.7 + .3 * Math.sin(TAU * 3 * i / n)); } for (let q = 0; q < 16; q++) { const o = R() * n | 0, a = .3 + R(), D = sr * .03; for (let j = 0; j < D * 6; j++) th[(o + j) % n] += a * Math.sin(TAU * 62 * j / sr) * Math.exp(-j / D); }
  return norm(mix(n, [[norm(bq(w, sr, 'lp', 240, .7), .2), 1], [norm(bq(w, sr, 'bp', 760, .7), .1), 1], [norm(bq(w, sr, 'bp', 2600, .8), .03), 1], [hum, .07], [th, .22]]), .2);
};
/* скрип шарнірів і котків: рідкі протяжні тони з тремтінням */
const squeal = sr => { const n = sr * 5 | 0, R = rnd32(5), y = new Float32Array(n); for (let i = 0; i < 15; i++) { const o = (i + R() * .7) / 15 * n | 0, L = sr * (.1 + R() * .3) | 0, f = 780 + R() * 1500, d = (R() - .4) * 260, a = .3 + R() * .7; let p = 0; for (let j = 0; j < L; j++) { const u = j / L; p += TAU * (f + d * u + 22 * Math.sin(j / sr * TAU * 31)) / sr; y[(o + j) % n] += a * Math.sin(Math.PI * u) ** 1.5 * (Math.sin(p) + .5 * Math.sin(2.01 * p) + .3 * Math.sin(3.02 * p)) * (.75 + .25 * Math.sin(j / sr * TAU * 47)); } } return norm(y, .12); };

const P = G.Audio.prototype;
P.makeMotors = function () {
  const c = this.c, sr = c.sampleRate, B = x => { const b = c.createBuffer(1, x.length, sr); b.getChannelData(0).set(x); return b; }, tr = {}; this.mt = {};
  /* по одній машині за раз, щоб меню не завмирало */ const Q = Object.keys(M), one = () => { const id = Q.shift(); if (!id) return; const s = M[id], o = {}; if (s.turb) o.L = turbine(sr).map(B); else { s.lo = s.f[0] * 1.12; s.hi = s.f[1] * .82; const a = diesel(sr, s, s.lo), b = diesel(sr, s, s.hi, 1); o.L = [a[0], b[0], a[1], b[1]].map(B); } const k = [s.link, !!s.pad, s.loose, s.tyre].join(); o.T = tr[k] = tr[k] || [3.2, 10].map(v => B((s.tyre ? tyre : track)(sr, s, v))); this.mt[id] = o; if (this.offline) one(); else setTimeout(one, 15); };
  this.sq = B(squeal(sr)); one();
};
/* канал однієї машини; джерела міняються, коли канал переходить до іншого типу */
P.engine = function () {
  const c = this.c, g = v => { const n = c.createGain(); n.gain.value = v; return n; }, e = { v: null, id: null, src: [], out: g(0), eng: this.filt('lowpass', 800, .5), body: this.filt('lowshelf', 130), dl: this.filt('lowpass', 9000, .3), pan: c.createStereoPanner ? c.createStereoPanner() : g(1), tb: g(1) }; e.body.gain.value = 0; e.eng.connect(e.out); e.tb.connect(e.out); e.out.connect(e.body); e.body.connect(e.dl); e.dl.connect(e.pan); e.pan.connect(this.out);
  const rum = this.loop(this.brown, .8), rf = this.filt('lowpass', 150, .7); e.rg = g(0); rum.connect(rf); rf.connect(e.rg); e.rg.connect(e.tb); const gv = this.loop(this.white, .9), gf = this.filt('bandpass', 1700, .6); e.gg = g(0); gv.connect(gf); gf.connect(e.gg); e.gg.connect(e.tb); return e;
};
P.wire = function (e, id) {
  if (e.id === id) return; for (const s of e.src) { try { s.stop(this.c.currentTime + .15); } catch (x) { } s.g.gain.setTargetAtTime(0, this.c.currentTime, .03); } const m = this.mt[id], add = (b, to) => { const s = this.loop(b), g = this.c.createGain(); g.gain.value = 0; s.connect(g); g.connect(to); s.g = g; return s; }; e.id = id; e.L = m.L.map(b => add(b, e.eng)); e.T = m.T.map(b => add(b, e.tb)); e.Q = add(this.sq, e.tb); e.src = [...e.L, ...e.T, e.Q];
};
/* коробка передач: оберти ростуть у межах передачі й падають при перемиканні */
P.gearbox = function (v, dt) {
  const s = M[v.s.look], sp = Math.abs(v.v) / v.s.vmax, G = s.gears, thr = Math.abs(v.thr), st = Math.abs(v.st), a = v.snd = v.snd || { g: 0, sh: 0, r: .02, ld: 0 }; a.sh = Math.max(0, a.sh - dt); if (a.sh <= 0) { if (a.g < G.length - 2 && sp > G[a.g + 1]) { a.g++; a.sh = .38; } else if (a.g > 0 && sp < G[a.g] * .8) { a.g--; a.sh = .22; } }
  const lo = a.g ? G[a.g] * .62 : 0, hi = Math.min(1.04, G[a.g + 1]), u = clamp((sp - lo) / (hi - lo), 0, 1); let r = sp < .02 ? thr * .34 : (a.g ? .3 : .2) + u * .68; if (st > .1) r = Math.max(r, .3 + st * .3 * (sp < .1 ? 1 : .8)); if (sp > .02 && thr < .05) r *= .82; if (s.turb) r = .12 + r * .75 + thr * .13; if (a.sh > 0 && !s.turb) r *= .74; r = clamp(r, 0, 1);
  let ld = clamp(thr * (1.05 - sp * .35) + st * .35, 0, 1); if (a.sh > 0) ld *= .3; if (!v.isPlayer) ld *= .9; a.r = damp(a.r, r, r > a.r ? (s.turb ? 1.5 : 3.6) : (s.turb ? 1.1 : 5), dt); a.ld = damp(a.ld, ld, 7, dt); v.rpm = .15 + a.r * .8; return a;
};
P.engines = function (vs, dt, inside) {
  if (!this.c) return; const t = this.c.currentTime, L = vs.filter(v => v.alive).map(v => [v.isPlayer ? 0 : v.pos.distanceTo(this.ear), v]).filter(a => a[0] < 260).sort((a, b) => a[0] - b[0]).slice(0, 5); for (const e of this.voices) if (e.v && !L.some(l => l[1] === e.v)) { e.v = null; e.out.gain.setTargetAtTime(0, t, .12); }
  for (const [d, v] of L) {
    let e = this.voices.find(x => x.v === v) || this.voices.find(x => !x.v && x.id === v.s.look) || this.voices.find(x => !x.v); if (!e) continue; if (!this.mt[v.s.look]) continue; e.v = v; this.wire(e, v.s.look); const s = M[v.s.look], a = this.gearbox(v, dt), r = a.r, ld = a.ld, S = (x, q, k = .05) => x.setTargetAtTime(q, t, k), me = v.isPlayer, V = Math.abs(v.v), pv = Math.max(V, Math.abs(v.w || 0) * 1.4);
    /* доплерів зсув для чужих машин */ let dp = 1; if (!me && d > 1) dp = clamp(1 - ((v.pos.x - this.ear.x) * Math.sin(v.yaw) + (v.pos.z - this.ear.z) * Math.cos(v.yaw)) / d * v.v / 343, .92, 1.08);
    if (s.turb) { S(e.L[0].playbackRate, (.62 + r * .62) * dp, .1); S(e.L[1].playbackRate, (.75 + r * .5) * dp, .1); S(e.L[2].playbackRate, dp); S(e.L[0].g.gain, .3 + r * .4); S(e.L[1].g.gain, .4 + r * .5 + ld * .45); S(e.L[2].g.gain, .16 + r * .35 + ld * .2); S(e.eng.frequency, 2600 + r * 3600 + ld * 1800); }
    else { const wob = 1 + (1 - r) * .012 * Math.sin(t * 6.3 + v.s.id.length) + .004 * Math.sin(t * 17), f = (s.f[0] + (s.f[1] - s.f[0]) * r) * wob * dp, x = clamp((f - s.lo) / (s.hi - s.lo), 0, 1), A = Math.cos(x * Math.PI / 2), B = Math.sin(x * Math.PI / 2), k = .62 + ld * .5 + r * .12, n = (.42 - r * .1 + ld * .22) * k; S(e.L[0].playbackRate, f / s.lo); S(e.L[2].playbackRate, f / s.lo); S(e.L[1].playbackRate, f / s.hi); S(e.L[3].playbackRate, f / s.hi); S(e.L[0].g.gain, A * k); S(e.L[1].g.gain, B * k); S(e.L[2].g.gain, A * n); S(e.L[3].g.gain, B * n); S(e.eng.frequency, 750 + r * 900 + ld * 2600); }
    /* гусениці, ґрунт, скрип у поворотах */ const x = clamp((pv - 3.2) / 5.5, 0, 1), tg = clamp(pv / 7, 0, 1) ** .7 * (s.tyre ? .5 : s.pad ? .62 : .82), sk = clamp(Math.abs(v.st) * 1.1 + (V < 4 ? .25 : .08), 0, 1) * clamp(pv / 2.5, 0, 1) * (s.tyre ? 0 : s.pad ? .35 : .6); S(e.T[0].playbackRate, Math.max(.05, pv / 3.2)); S(e.T[1].playbackRate, Math.max(.3, pv / 10)); S(e.T[0].g.gain, tg * Math.cos(x * Math.PI / 2)); S(e.T[1].g.gain, tg * Math.sin(x * Math.PI / 2)); S(e.Q.playbackRate, .75 + clamp(pv / 14, 0, 1) * .5); S(e.Q.g.gain, sk * .5, .12); S(e.rg.gain, clamp(pv / 12, 0, 1) * .9); S(e.gg.gain, clamp(pv / 14, 0, 1) ** 1.5 * .05); S(e.tb.gain, inside && me ? .55 : 1);
    S(e.out.gain, this.att(d, 15) * (me ? .37 : .62)); S(e.body.gain, inside && me ? 3 : 0); S(e.dl.frequency, inside ? (me ? 1500 : 650) : clamp(13000 / (1 + d / 38), 420, 13000)); if (e.pan.pan) S(e.pan.pan, me ? 0 : this.pn(v.pos));
  }
};
}
