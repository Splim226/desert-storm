'use strict';
/* Сітки прицілів. Т-72, Т-62, БМП-1, БМП-2 — за схемами справжніх прицілів ТПД-К1, ТШ2Б-41, 1ПН22М2 і БПК-1-42;
   M1A1, M2, M113 і AMX-30B2 — за описами, без точної схеми. Усі поділки рахуються за балістикою гри:
   1 тисячна (mil) = 1 м на 1000 м, позначка дальності стоїть там, куди на цій відстані впаде снаряд. */
{
const TH = 2.7; /* висота цілі для далекомірної шкали, м */
/* кут, на який снаряд просідає на дальності R, з урахуванням гальмування в повітрі */
const drop = (w, R) => { if (R < 1) return 0; const k = w.drag || 1e-6; return Math.atan(GRAV / (w.v * w.v) * ((Math.exp(2 * k * R) - 1) / (4 * k * k) - R / (2 * k)) / R); };
/* на скільки обчислювач піднімає ствол: формула з combat.js, turret() */
const lift = (w, R) => .5 * Math.asin(clamp(GRAV * R / (w.v * w.v), 0, 1)) * (1 + w.drag * R * .6);
class Ret {
  constructor(g, p, o, R, cx, cy, f, C) {
    this.g = g; this.p = p; this.o = o; this.R = R; this.cx = cx; this.cy = cy; this.f = f; this.mil = f * .001; this.C = C; this.on = new Path2D(); this.dim = new Path2D(); this.T = []; this.k = clamp(R / 480, .88, 1.6);
    this.W = {}; for (const q of p.wp) { const w = q.w, k = w.type === 'MG' ? 'mg' : w.type === 'ATGM' ? 'tow' : w.type.toLowerCase(); this.W[k] = w; } this.w = p.tw.w;
    /* наскільки ствол уже піднято обчислювачем: на стільки сітка «опускається» */ const s = p.auto === false || this.w.type === 'ATGM' ? 0 : lift(this.w, Math.min(g.range, 1400)), u = g.ui, same = u.rtW === this.w && u.rtP === p; u.rtW = this.w; u.rtP = p; this.sup = u.rtS = same && isFinite(u.rtS) ? damp(u.rtS, s, 14, 1 / 60) : s; this.manual = p.auto === false && this.w.type !== 'ATGM';
  }
  /* зсув униз від центра (пікселі) для зброї w на дальності R */
  at(w, R) { return (drop(w, R) - this.sup) * this.f; }
  ln(a, b, c, d, dim) { const P = dim ? this.dim : this.on; P.moveTo(this.cx + a, this.cy + b); P.lineTo(this.cx + c, this.cy + d); }
  up(x, y, s, dim, h = 1.5) { const P = dim ? this.dim : this.on; P.moveTo(this.cx + x - s, this.cy + y + s * h); P.lineTo(this.cx + x, this.cy + y); P.lineTo(this.cx + x + s, this.cy + y + s * h); }
  tx(t, x, y, s = 13, a = 'center', dim) { this.T.push([t, this.cx + x, this.cy + y, s * this.k, a, dim]); }
  /* бокові поправки: кутники через big тисячних, риски через small */
  lead(big, small, n, s, o = {}) { const m = this.mil, M = big * n, lim = this.R * .86; for (let i = small; i <= M + .01; i += small) for (const k of [1, -1]) { const x = i * m * k; if (Math.abs(x) > lim) continue; if (Math.abs(i / big - Math.round(i / big)) < .01) { this.up(x, 0, s, o.dim); if (o.num && big * m > 24) this.tx(String(i), x, -9 * this.k, 11, 'center', 1); } else if (small * m > 3) this.ln(x, 2, x, 2 + s * (Math.abs(i / (big / 2) % 1) < .01 ? 1.3 : .8), 1); } }
  /* шкала дальності вниз від центра: діє для зброї, яку обчислювач не веде */
  hold(w, x, side, max, o = {}) { let last = -1e9; const st = o.st || 100, dim = o.dim, y1 = this.R * .8; for (let R = o.from || st; R <= max; R += st) { const y = this.at(w, R); if (y < (o.y0 === undefined ? 14 : o.y0) || y > y1) continue; if (y - last < 5) continue; const lab = R % (st * 2) === 0 && y - (this.ll || -1e9) > 13 * this.k; last = y; if (o.up) this.up(x, y, 5 * this.k, dim); else this.ln(x, y, x + side * (lab ? 12 : 7) * this.k, y, dim); if (lab) { this.ll = y; this.tx(String(R / 100), x + side * 22 * this.k, y, 12, 'center', dim); } } this.ll = -1e9; }
  /* далекомірна шкала: ціль висотою 2,7 м вписують між прямою лінією й кривою */
  stadia(x, y, w, L, dim = 1, flip) { const n = L.length - 1; this.ln(x, y, x + w, y, dim); L.forEach((r, i) => { const X = x + w * i / n, Y = y - TH / r * this.f; this.ln(X - w / n * .28, Y, X + w / n * .28, Y, dim); this.ln(X, Y, X, Y - 4 * this.k, dim); this.tx(String(r / 100), X, Y - 11 * this.k, 11, 'center', 1); }); this.tx('2,7', x - 13 * this.k, y, 11, 'center', 1); }
  /* стовпчик дальностей над лінією; лінія показує дальність для вибраної зброї */
  col(w, x, name, max, st, K, y0, act) { const k = this.k; let last = 1e9, ll = 1e9, side = 1; for (let R = 0; R <= max; R += st) { const y = y0 - drop(w, R) * K; if (last - y < 3.2 && R) continue; last = y; const lab = ll - y > 8.5 * k || !R; this.ln(x - (lab ? 7 : 4) * k, y, x + (lab ? 7 : 4) * k, y, !act); if (lab) { ll = y; side = -side; this.tx(String(R / 100), x + side * 15 * k, y, 10.5, 'center', !act); } } this.tx(name, x, y0 + 13 * k, 12, 'center', !act); }
  done() {
    const { o, C, k } = this; o.save(); o.lineCap = 'butt'; o.lineJoin = 'miter'; for (const [P, a, w] of [[this.dim, C.da, 1.2], [this.on, 1, 1.8]]) { o.globalAlpha = a; o.strokeStyle = C.halo; o.lineWidth = w * k + 2; o.stroke(P); o.strokeStyle = C.ink; o.lineWidth = w * k; o.stroke(P); }
    o.textBaseline = 'middle'; for (const [t, x, y, s, a, dim] of this.T) { o.font = `600 ${s}px "Sofia Sans Condensed",sans-serif`; o.textAlign = a; o.globalAlpha = dim ? C.da : 1; o.strokeStyle = C.halo; o.lineWidth = 3; o.strokeText(t, x, y); o.fillStyle = C.ink; o.fillText(t, x, y); } o.restore();
  }
}
/* центральна марка — її колір показує шанс пробиття */
const mark = (r, f, w = 2.4) => { const o = r.o; o.save(); o.lineCap = 'butt'; o.lineJoin = 'miter'; for (const [c, l] of [[r.C.halo, w + 2.5], [r.C.pen, w]]) { o.strokeStyle = o.fillStyle = c; o.lineWidth = l * r.k; o.beginPath(); f(o, r.cx, r.cy, r.k); o.stroke(); } o.restore(); };
const chev = (s, tail) => (o, x, y, k) => { o.moveTo(x - s * k, y + s * 1.35 * k); o.lineTo(x, y); o.lineTo(x + s * k, y + s * 1.35 * k); if (tail) { o.moveTo(x, y + 2); o.lineTo(x, y + tail * k); } };
const cross = (gap, len) => (o, x, y, k) => { for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { o.moveTo(x + a * gap * k, y + b * gap * k); o.lineTo(x + a * len * k, y + b * len * k); } };
const dot = r => { const o = r.o; o.fillStyle = r.C.pen; o.fillRect(r.cx - 1.6 * r.k, r.cy - 1.6 * r.k, 3.2 * r.k, 3.2 * r.k); };
const NAME = { AP: 'БР', HEAT: 'БК', HE: 'ОФ', ATGM: 'TOW', MG: 'ПУЛ' }, near = [100, 200, 300, 400, 600, 800, 1000], ready = p => p.ready && p.ready();
/* нижній рядок із цифрами в американських прицілах */
const status = (r, y, t, ok) => { const { o, k, cx, cy, C } = r; r.tx(t, 0, y, 19); o.save(); o.fillStyle = ok ? C.go : C.stop; o.strokeStyle = C.halo; o.lineWidth = 2; o.beginPath(); o.arc(cx - 78 * k, cy + y, 5 * k, 0, TAU); o.fill(); o.stroke(); o.restore(); };

const D = {
  /* M1A1, приціл навідника GPS: тонкий хрест із точкою, цифри лазерного далекоміра й готовність унизу */
  m1a1(r) { const R = r.R, k = r.k; for (const s of [1, -1]) { r.ln(s * 26 * k, 0, s * R * .42, 0); r.ln(0, s * 26 * k, 0, s * R * (s > 0 ? .3 : .36)); for (const m of [5, 10, 15, 20, 25]) if (m * r.mil < R * .42 && m * r.mil > 30 * k) r.ln(s * m * r.mil, -5 * k, s * m * r.mil, 5 * k, 1); } if (r.manual) r.hold(r.w, 0, 1, 1400, { st: 200 }); else r.hold(r.W.mg, 0, 1, 800, { dim: 1 }); mark(r, cross(8, 20)); dot(r); status(r, R * .5, `${String(Math.round(r.g.range / 10) * 10).padStart(4, '0')}   ${{ AP: 'SABOT', HEAT: 'HEAT' }[r.w.type]}`, ready(r.p)); },
  /* M2, приціл ISU: гарматна сітка з поділками випередження; для TOW інша */
  m2(r) {
    const R = r.R, k = r.k, t = r.w.type === 'ATGM'; if (t) { for (const s of [1, -1]) { r.ln(s * R * .1, 0, s * R * .8, 0); r.ln(0, s * R * .1, 0, s * R * (s > 0 ? .42 : .8)); for (const q of [1, -1]) { r.ln(s * R * .3, q * R * .055, s * R * .3, q * R * .02); r.ln(q * R * .055, s * R * .3, q * R * .02, s * R * .3); } } mark(r, (o, x, y) => { const a = R * .055, b = a * .45; for (const [i, j] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { o.moveTo(x + i * a, y + j * b); o.lineTo(x + i * a, y + j * a); o.lineTo(x + i * b, y + j * a); } }); dot(r); }
    else { for (const s of [1, -1]) { r.ln(s * R * .5, 0, s * R * .66, 0); for (let m = 5; m <= 25; m += 5) if (m * r.mil < R * .48 && m * r.mil > 22 * k) { r.ln(s * m * r.mil, m % 10 ? -5 * k : -9 * k, s * m * r.mil, m % 10 ? 5 * k : 9 * k); if (m % 10 === 0) r.tx(String(m), s * m * r.mil, 19 * k, 11, 'center', 1); } } r.ln(0, -R * .5, 0, -R * .34); if (r.manual) r.hold(r.w, 0, 1, 1400, { st: 200 }); else r.hold(r.W.mg, 0, 1, 1000, { dim: 1 }); mark(r, cross(6, 18)); dot(r); r.stadia(R * .3, R * .34, R * .3, near.slice(1)); }
    status(r, R * .5, `${t ? '--' : String(Math.round(r.g.range / 100)).padStart(2, '0')}   ${{ AP: 'AP', HE: 'HE', ATGM: 'TOW' }[r.w.type]}`, ready(r.p));
  },
  /* LAV-25, приціл M36: коло наведення, поділки випередження через 5 тисячних, драбинка дальностей для ОФ ліворуч і кулемета праворуч */
  lav25(r) {
    const R = r.R, k = r.k, g = Math.max(14 * k, 2 * r.mil); { const P = r.on; P.moveTo(r.cx + g, r.cy); P.arc(r.cx, r.cy, g, 0, TAU); } for (const s of [1, -1]) { let e = 0; for (let m = 5; m <= 40; m += 5) { const x = m * r.mil; if (x > R * .74) break; if (x < g + 6 * k) continue; e = x; const ten = m % 10 === 0; r.ln(s * x, -(ten ? 8 : 4) * k, s * x, (ten ? 8 : 4) * k); if (ten) r.tx(String(m), s * x, 19 * k, 11, 'center', 1); } r.ln(s * g, 0, s * Math.max(e, g + 20 * k), 0, 1); } r.ln(0, -R * .42, 0, -g, 1); r.ln(0, g, 0, R * .5, 1);
    if (r.manual) r.hold(r.w, 0, 1, 1600, { st: 200, y0: g + 6 * k }); else { r.hold(r.W.he, 0, -1, 1600, { st: 200, dim: 1, y0: g + 6 * k }); r.tx('HE', -20 * k, R * .55, 12, 'center', 1); r.hold(r.W.mg, 0, 1, 1000, { dim: 1, y0: g + 6 * k }); r.tx('CX', 20 * k, R * .55, 12, 'center', 1); }
    mark(r, cross(3, 9)); dot(r); r.stadia(R * .3, R * .36, R * .3, near.slice(1)); status(r, R * .66, `${String(Math.round(r.g.range / 50) * 50).padStart(4, '0')}   ${{ AP: 'AP', HE: 'HE' }[r.w.type]}`, ready(r.p));
  },
  /* БРДМ-2, приціл оператора: хрест із розривом, дужка найменшої дальності пуску (500 м), риски поправок і шкала ПКТ */
  brdm(r) {
    const R = r.R, k = r.k, w = Math.max(22 * k, Math.min(R * .24, 14 * r.mil)); for (const s of [1, -1]) { r.ln(s * R * .06, 0, s * R * .9, 0); r.ln(0, s * R * .06, 0, s * R * (s > 0 ? .78 : .7)); for (let m = 5; m <= 60; m += 5) { const x = m * r.mil; if (x > R * .86) break; if (x > R * .08) r.ln(s * x, 0, s * x, (m % 10 ? 5 : 10) * k, m % 10 ? 1 : 0); } } r.ln(-w, w * .9, -w, w * 1.2); r.ln(-w, w * 1.2, w, w * 1.2); r.ln(w, w * 1.2, w, w * .9); r.tx('5', w + 12 * k, w * 1.05, 14); r.hold(r.W.mg, -R * .3, -1, 1000, { dim: 1 }); r.tx('ПКТ', -R * .3, -13 * k, 12, 'center', 1); mark(r, cross(4, R * .05 / k), 1.9); dot(r); r.tx(ready(r.p) ? 'ГОТОВ' : 'ЧЕКАЙ', R * .5, -R * .5, 16);
  },
  /* M113, оптичний приціл TOW: великий простий хрест, краї подвійні */
  m113(r) { const R = r.R, g = R * .012; for (const s of [1, -1]) { r.ln(s * R * .07, 0, s * R * .36, 0); r.ln(0, s * R * .07, 0, s * R * .36); for (const q of [g, -g]) { r.ln(s * R * .36, q, s * R * .97, q); r.ln(q, s * R * .36, q, s * R * .97); } r.ln(s * R * .36, -g, s * R * .36, g); r.ln(-g, s * R * .36, g, s * R * .36); } mark(r, cross(5, R * .06 / r.k), 1.8); dot(r); },
  /* AMX-30B2, приціл M544 системи COTAC: ворітця далекоміра навколо марки, лінійка тисячних, угорі дальність і снаряд. Уночі картинка йде з телекамери DIVT 13, тож сітка стає рамкою екрана */
  amx30(r) {
    const R = r.R, k = r.k, tv = r.g.sightOn() === 1, L = { AP: 'OFL', HEAT: 'OCC', HE: 'OE' }; if (tv) { const w = R * .78, h = R * .56; for (const a of [1, -1]) for (const b of [1, -1]) { r.ln(a * w, b * h, a * (w - R * .12), b * h); r.ln(a * w, b * h, a * w, b * (h - R * .12)); } for (const s of [1, -1]) { r.ln(s * 26 * k, 0, s * w * .5, 0); r.ln(0, s * 26 * k, 0, s * h * .5); } r.tx('DIVT 13', 0, h - 4 * k, 13, 'center', 1); }
    else for (const s of [1, -1]) { const lim = R * .8; let e = 0; for (let m = 2; m <= 40; m += 2) { const x = m * r.mil; if (x > lim) break; if (x < 26 * k) continue; e = x; const ten = m % 10 === 0; if (r.mil < 4 && !ten && m % 4) continue; r.ln(s * x, 0, s * x, (ten ? 11 : 5) * k, !ten); if (ten) r.tx(String(m), s * x, 22 * k, 11, 'center', 1); } if (e) r.ln(s * 26 * k, 0, s * e, 0); r.ln(0, -R * .3, 0, -26 * k, 1); }
    /* ворітця лазера: 3 тисячні */ { const g = Math.max(15 * k, 3 * r.mil), q = g * .4; for (const a of [1, -1]) for (const b of [1, -1]) { r.ln(a * g, b * g, a * (g - q), b * g); r.ln(a * g, b * g, a * g, b * (g - q)); } }
    if (r.manual) r.hold(r.w, 0, 1, 1400, { st: 200, y0: 24 * k }); else if (!tv) { r.hold(r.W.mg, -3 * k, -1, 1000, { dim: 1, y0: 24 * k }); const lab = (t, x, w, q) => { const y = r.at(w, q); if (y > 24 * k) r.tx(t, x, Math.min(R * .7, y + 18 * k), 12, 'center', 1); }; lab('20', -20 * k, r.W.mg, 1000); if (r.w.type !== 'HE') { r.hold(r.W.he, 3 * k, 1, 1400, { st: 200, dim: 1, y0: 24 * k }); lab('OE', 20 * k, r.W.he, 1400); } }
    if (!tv) r.stadia(R * .32, R * .38, R * .32, near.slice(1)); mark(r, cross(5, 13)); dot(r); status(r, -R * .42, `${String(Math.round(r.g.range / 5) * 5).padStart(4, '0')}   ${L[r.w.type]}`, ready(r.p));
  },
  /* Т-72, ТПД-К1: диск дальності вгорі, кутники через 8 тисячних, під маркою шкали кулемета й ОФ */
  t72(r) {
    const R = r.R, k = r.k, { o, cx, cy, C } = r, a0 = R * .62, yc = -R * 1.12; /* диск обертається під нерухомим індексом */ const P = r.on; P.moveTo(cx + Math.sin(-.62) * a0, cy + yc + Math.cos(-.62) * a0); P.arc(cx, cy + yc, a0, Math.PI / 2 + .62, Math.PI / 2 - .62, true); const V = Math.min(r.g.range, 4000) / 100; for (let q = Math.floor(V - 6); q <= V + 6; q++) { if (q < 0) continue; for (const h of [0, .5]) { const a = (q + h - V) * .11; if (Math.abs(a) > .6) continue; const s = Math.sin(a), c = Math.cos(a), l = (h ? 6 : 11) * k; r.ln(s * a0, yc + c * a0, s * (a0 - l), yc + c * (a0 - l), h ? 1 : 0); if (!h) r.tx(String(q), s * (a0 - 20 * k), yc + c * (a0 - 20 * k), 13); } } r.ln(0, yc + a0 - 2, 0, yc + a0 + 16 * k);
    o.save(); o.fillStyle = ready(r.p) ? C.go : C.stop; o.beginPath(); o.arc(cx, cy + yc + a0 - 40 * k, 5 * k, 0, TAU); o.fill(); o.restore();
    r.lead(8, 2, 4, 6 * k, { num: 1 }); r.hold(r.W.mg, -4 * k, -1, 1000); if (r.w.type !== 'HE' || r.manual) r.hold(r.W.he, 4 * k, 1, 1400, { st: 200 }); if (r.manual && r.w.type !== 'HE') r.hold(r.w, 30 * k, 1, 1400, { st: 200 }); const yb = Math.min(R * .62, Math.max(60 * k, r.at(r.W.mg, 1000) + 24 * k)); r.ln(0, 20 * k, 0, yb - 12 * k, 1); r.tx('ПУЛ', -20 * k, yb, 12); r.tx('ОФ', 18 * k, yb, 12); if (r.manual && r.w.type !== 'HE') r.tx(NAME[r.w.type], 44 * k, yb, 12); r.stadia(R * .42, R * .3, R * .34, near.slice(1).reverse()); mark(r, chev(8));
  },
  /* Т-62, ТШ2Б-41: чотири стовпчики дальності й нерухома нитка */
  t62(r) {
    const R = r.R, k = r.k, y0 = -R * .2, mx = { ap: 4000, heat: 3000, he: 3000, mg: 2000 }, K = R * .5 / Math.max(...Object.keys(mx).map(q => drop(r.W[q], mx[q]))), act = r.W[r.w.type.toLowerCase()]; [['ap', -.42, 'БР', 200], ['heat', -.14, 'БК', 100], ['he', .14, 'ОФ', 100], ['mg', .42, 'ПУЛ', 100]].forEach(([q, x, n, st]) => r.col(r.W[q], x * R, n, mx[q], st, K, y0, r.W[q] === act)); const y = y0 - r.sup * K, w = Math.sqrt(Math.max(0, R * R - y * y)) * .99; r.ln(-w, y, w, y); r.tx('▸', act === r.W.ap ? -R * .42 - 27 * k : act === r.W.heat ? -R * .14 - 27 * k : R * .14 - 27 * k, y, 13);
    r.lead(8, 2, 4, 6 * k); r.hold(r.W.mg, -4 * k, -1, 1000, { dim: 1, y0: 24 * k }); if (r.manual) r.hold(r.w, 4 * k, 1, 1400, { st: 200, y0: 24 * k }); r.stadia(R * .3, R * .34, R * .36, near.slice(1)); mark(r, chev(9, 34));
  },
  /* БМП-1, 1ПН22М2: ряди рисок із кутниками, ліворуч дальність БР (і ПКТ), праворуч ОГ; унизу хрест ракети */
  bmp1(r) {
    const R = r.R, k = r.k, A = r.W.heat, B = r.W.he, t = r.w.type === 'ATGM', he = r.w === B, c = r.f * Math.PI / 10800, X = 72 * c, row = (w, L, xs, dim) => L.map(q => [q, r.at(w, q)]).filter(q => q[1] > -R * .5 && q[1] < R * .72).forEach(([q, y], i, S) => { const far = q >= 1200; for (let j = 0; j < 9; j++) { const x = (j - 4) * 18 * c; if (j === 4) { if (Math.abs(y) > 9 * k) r.up(0, y, 4 * k, dim); } else if (Math.abs(x) < R * .7) far ? r.up(x, y, 3 * k, dim) : r.ln(x, y, x, y + 6 * k, dim); } if (!i || Math.abs(y - S[i - 1][1]) > 11 * k) r.tx(String(q / 100), xs * (Math.min(X, R * .7) + 15 * k), y + 3 * k, 12, 'center', dim); });
    if (!t) { row(A, [200, 400, 600, 800, 1000, 1200, 1300], -1, he); r.tx('БР', -(Math.min(X, R * .7) + 15 * k), Math.max(-R * .55, r.at(A, 200) - 20 * k), 13, 'center', he); const G2 = [200, 300, 400, 500, 600, 700, 800, 1000]; let last = -1e9; for (const q of G2) { const y = r.at(B, q); if (y < -R * .5 || y > R * .72 || y - last < 11 * k) continue; last = y; const x = Math.min(X, R * .7) + 34 * k; r.up(x, y, 4 * k, !he); if (Math.abs(y) > 9 * k) r.up(0, y, 4 * k, !he); r.tx(String(q / 100), x + 16 * k, y + 3 * k, 12, 'center', !he); } r.tx('ОГ', Math.min(X, R * .7) + 34 * k, Math.max(-R * .55, r.at(B, 200) - 20 * k), 13, 'center', !he); mark(r, chev(8, 20)); }
    else { r.tx('ПТУР', 0, R * .3, 13); mark(r, cross(9, 30)); dot(r); } r.stadia(R * .44, -R * .36, R * .36, near);
  },
  /* БМП-2, БПК-1-42: дрібні стовпчики обабіч, у центрі кутник із рисками через 4 тисячні */
  bmp2(r) {
    const R = r.R, k = r.k, t = r.w.type === 'ATGM', mx = { ap: 2000, he: 4000, mg: 2000 }, K = R * .5 / drop(r.W.he, 4000), y0 = R * .02, act = t ? null : r.w; for (const [q, x, n] of [['ap', -.56, 'БТ'], ['he', .48, 'ОФЗ'], ['mg', .68, 'ПКТ']]) r.col(r.W[q], x * R, n, mx[q], q === 'he' ? 200 : 100, K, y0, r.W[q] === act); if (!t) { const y = y0 - r.sup * K, x = (r.w.type === 'AP' ? -.56 : .48) * R; for (const s of [1, -1]) r.ln(x + s * 24 * k, y, x + s * 38 * k, y); }
    for (const s of [1, -1]) for (const m of [4, 8, 12, 16]) { const x = m * r.mil * s; if (Math.abs(x) < R * .42 && Math.abs(x) > 12 * k) { r.ln(x, 0, x, 9 * k); if (m === 8 && r.mil > 3) r.tx('8', x, 18 * k, 10.5, 'center', 1); } } if (!t) r.hold(r.W.mg, 0, -1, 1000, { dim: 1, y0: 26 * k }); if (r.manual) r.hold(r.w, 0, 1, 1400, { st: 200, y0: 22 * k });
    if (t) { mark(r, (o, x, y, q) => { chev(8)(o, x, y, q); for (const s of [1, -1]) { o.moveTo(x + s * 14 * q, y); o.lineTo(x + s * 34 * q, y); } }); r.tx('ПТУР', 0, 34 * k, 12); } else mark(r, chev(7)); r.stadia(R * .3, R * .4, R * .36, near.slice(1).reverse());
  }
};
/* вночі сітку підсвічує червона лампочка; у тепловізорі вона світла */
G.reticle = (g, p, o, R, cx, cy, f) => {
  const md = g.sightOn(), nt = g.w.m.night, lit = md || nt, q = g.pen, C = { ink: md === 2 ? '#f1f1ea' : md === 1 ? '#ff8f62' : nt ? '#ff6e4a' : '#12110e', halo: lit ? 'rgba(0,0,0,.45)' : 'rgba(240,226,196,.55)', da: lit ? .6 : .8, go: '#5fd04a', stop: '#d8432b' }; C.pen = q === null ? C.ink : lit ? (q > 1.15 ? '#8fe07a' : q > .9 ? '#ffd45a' : '#ff3b22') : q > 1.15 ? '#1f7a1a' : q > .9 ? '#b87a00' : '#b8230c'; const r = new Ret(g, p, o, R, cx, cy, f, C); D[p.s.look](r); r.done(); return r;
};
G.reticle.drop = drop;
}
