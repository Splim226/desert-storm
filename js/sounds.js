'use strict';
/* Звуки бою: snd/fx.bin. Кулемети й автогармати зсередини — справжні записи стрільби (Free Firearm Sound Library, CC0) у відлунні бойового відділення.
   Решта: записи пострілів і металу (CC0) плюс змодельовані дулова хвиля, луна й дзвін броні.
   Поки файл не завантажився або недоступний, працюють прості синтезовані звуки з audio.js. */
{
const P = G.Audio.prototype, old = {}; for (const k of ['shot', 'boom', 'thud', 'clang', 'pen', 'ric', 'breech', 'start', 'engines', 'quiet']) old[k] = P[k];
const WS = { m829: 'g_m256', m830: 'g_m256', bm15: 'g_a46', bk14: 'g_a46', of19: 'g_a46', bm6: 'g_u5', bk4: 'g_u5', of18: 'g_u5', ofl: 'g_f1', occ: 'g_f1', oe: 'g_f1', pg15: 'g_a28', og15: 'g_a28', m791: 'a_m242', m792: 'a_m242', br8: 'a_a42', or6: 'a_a42', m693: 'a_m693', m240: 'm_m240', pkt: 'm_pkt', m2hb: 'm_m2', tow2: 'r_tow', itow: 'r_tow', konkurs: 'r_kon', malyutkap: 'r_mal', rpg7: 'r_rpg', rpg29: 'r_rpg', at4: 'r_at4', cg: 'r_at4' };
/* що чути під час заряджання гармати: ручне, з бойового відсіку M1 або автомат */
const LOAD = { m1a1: 'l_m1', amx30: 'l_man', t62: 'l_man', t72: 'l_t72', bmp1: 'l_bmp' }, HYD = ['m1a1', 't72', 't62', 'amx30'], NOTUR = ['m113'];
/* банк: 4 байти довжини опису, опис {ім'я: [зсув, довжина]}, далі файли mp3 */
G.bank = async (c, url) => { const r = await fetch(url); if (!r.ok) throw new Error(url + ' ' + r.status); const b = await r.arrayBuffer(), n = new DataView(b).getUint32(0, true), H = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))), o = {}; await Promise.all(Object.keys(H).map(async k => { const [s, l] = H[k]; try { o[k] = await c.decodeAudioData(b.slice(4 + n + s, 4 + n + s + l)); } catch (e) { } })); return o; };
/* a_x0, a_x1, a_x2 — варіанти одного звуку */
const group = o => { const g = {}; for (const k in o) { const m = /^(.*?[a-z0-9])(\d)$/.exec(k); if (o[k]) { (g[k] = g[k] || []).push(o[k]); if (m) (g[m[1]] = g[m[1]] || []).push(o[k]); } } return g; };
P.start = function () { old.start.call(this); if (this.c && !this.fxq) { this.fxq = 1; G.bank(this.c, 'snd/fx.bin?v=' + G.VER).then(o => { this.fx = group(o); }).catch(() => { this.fx = null; setTimeout(() => { this.fxq = 0; }, 15000); }); } };
/* один звук: p — місце або null (у нас у машині), ref — на якій відстані гучність падає вдвічі */
P.smp = function (n, p, ref, k, o = {}) {
  const L = this.fx && this.fx[n]; if (!L || !this.c) return null; let i = Math.random() * L.length | 0; if (L.length > 1 && L.last === i) i = (i + 1) % L.length; L.last = i;
  let h; if (o.dry) { const g = this.c.createGain(); g.gain.value = k; g.connect(this.sfx); h = { n: g, t: this.c.currentTime, d: 0 }; } else h = this.ch(p, ref, k); if (!h) return null;
  const s = this.c.createBufferSource(); s.buffer = L[i]; s.playbackRate.value = (o.rate || 1) * rnd(.97, 1.03); s.connect(h.n); s.start(h.t + (o.at || 0)); s.g = h.n; return s;
};
/* черга скінчилася: відлуння зовні, останні гільзи й ланки стрічки */
P.burst = function (n, w, k) { const b = this.bu || (this.bu = {}); clearTimeout(b[n]); b[n] = setTimeout(() => { if (this.inside) this.smp(n, null, 1, k, { dry: 1 }); }, w.rof * 1000 + 45); };
P.cut = function (s) { if (s) try { s.g.gain.setTargetAtTime(0, this.c.currentTime, .03); s.stop(this.c.currentTime + .2); } catch (e) { } };
P.shot = function (p, w, v) {
  if (!this.c) return; const me = v.isPlayer; if (me && this.crew) this.crew.shot(w); if (!this.fx) return old.shot.call(this, p, w, v); const n = w.id === 'rifle' ? (v.team ? 'm_ak' : 'm_m16') : WS[w.id] || (w.grp === 'main' ? 'g_a46' : w.grp === 'auto' ? 'a_a42' : w.type === 'ATGM' ? 'r_kon' : w.pen > 15 ? 'm_m2' : 'm_pkt'), inn = me && this.inside;
  if (n[0] === 'g') { if (inn) { this.smp('i' + n, null, 1, 1, { dry: 1 }); this.smp(n, p, 70, .55); return; } const big = v.s.mass > 30, d = p.distanceTo(this.ear), x = clamp((d - 130) / 320, 0, 1); if (x < 1) this.smp(n, p, big ? 75 : 55, (me ? 1.15 : 1) * (1 - x)); if (x > 0) this.smp(big ? 'f_big' : 'f_mid', p, big ? 130 : 95, 1.25 * x); }
  else if (n[0] === 'a') { if (inn) { this.smp('i' + n, null, 1, .85, { dry: 1 }); this.burst('e_auto', w, .5); } else this.smp(n, p, 46, .78); }
  else if (n[0] === 'r') { this.smp(n, p, 48, inn ? 1.3 : .9); if (inn) this.smp('ia_a42', null, 1, .4, { dry: 1, rate: .7 }); }
  else { if (this.nmg > 12) return; this.nmg++; setTimeout(() => this.nmg--, 90); const b = n === 'm_m2'; if (inn) { this.smp('i' + n, null, 1, b ? .58 : .46, { dry: 1 }); this.burst('e_mg', w, .26); } else this.smp(n, p, b ? 34 : 28, b ? .62 : .42); }
};
P.boom = function (p, k) { if (!this.fx) return old.boom.call(this, p, k); const d = p.distanceTo(this.ear), n = k >= 1.4 ? 'x_veh' : k >= .7 ? 'x_big' : k >= .45 ? 'x_mid' : 'x_small'; this.smp(n, p, 62 * Math.max(.4, k), Math.min(1.15, .5 + k * .5)); if (k >= .7 && d > 220) this.smp('f_big', p, 110, .7, { rate: .85 }); };
P.thud = function (p, k) { if (!this.fx) return old.thud.call(this, p, k); this.smp(k >= .4 ? 'd_big' : 'd_small', p, 28, .6 * k + .12); };
P.clang = function (p, k) { if (!this.fx) return old.clang.call(this, p, k); const u = this.me; if (k < .2 && this.inside && u && u.pos.distanceTo(p) < 5) { this.smp('n_mg', null, 1, .4, { dry: 1 }); return; } this.smp(k >= .45 ? 'h_clang' : 'h_ping', p, 36, .75 * k + .1); };
P.pen = function (p, k) { if (!this.fx) return old.pen.call(this, p, k); this.smp(k >= .7 ? 'h_pen' : 'h_pens', p, 42, .8 * k + .16); };
P.ric = function (p, k) { if (!this.fx) return old.ric.call(this, p, k); this.smp(k >= .7 ? 'h_ric' : 'h_rics', p, 42, .7 * k + .08); };
P.breech = function (k) { if (!this.fx) return old.breech.call(this, k); this.smp(k === 'main' ? 'l_close' : 'l_sel', null, 1, k === 'main' ? .5 : .32, { dry: 1 }); };
/* влучили в нас: удар по корпусу чути зсередини */
P.hitUs = function (res, big) { if (this.crew) this.crew.hitUs(res, big); this.smp(big ? (res === 'pen' ? 'n_pen' : 'n_hit') : 'n_auto', null, 1, (big ? 1 : .55) * (this.inside ? 1 : .4), { dry: 1 }); };
P.quiet = function () { old.quiet.call(this); if (this.tl) for (const e of this.tl) e.g.gain.setTargetAtTime(0, this.c.currentTime, .1); if (this.crew) this.crew.hush(); };
P.engines = function (vs, dt, inside) { old.engines.call(this, vs, dt, inside); if (!this.c) return; const g = G.game, v = this.me = g && g.player; if (!v) return; if (this.crew) this.crew.tick(g, v); if (this.fx) { this.gear(v, inside); this.fly(g, v); } };
/* наша машина: заряджання, привід башти, гусениця, дими */
P.gear = function (v, inside) {
  const t = this.c.currentTime, M = v.mod; let z = v.zs; if (!z) { z = v.zs = { g: {}, tr: [M.trL, M.trR], smk: v.smk }; } const K = inside ? .5 : .16;
  for (const k in v.grp) { const q = v.grp[k], was = z.g[k] || 0; if (v.alive && q.t > 0 && q.t > was + .05) { const n = k === 'main' ? LOAD[v.s.look] || 'l_man' : k === 'atgm' ? 'l_msl' : 'l_belt', b = this.fx[n], T = q.t / (M.ammo > .5 ? 1 : .6); this.cut(z['s' + k]); if (b) z['s' + k] = this.smp(n, null, 1, K * (k === 'mg' ? .5 : 1), { dry: 1, at: Math.max(.35, T - b[0].duration - .15) }); } z.g[k] = q.t; if (!v.alive) this.cut(z['s' + k]); }
  for (const [i, k] of [[0, 'trL'], [1, 'trR']]) { if (z.tr[i] > 0 && M[k] <= 0) this.smp(v.s.wh ? 's_wheel' : 's_track', null, 1, inside ? .6 : .5, { dry: 1 }); z.tr[i] = M[k]; }
  if (v.smk < z.smk) this.smp('s_smoke', null, 1, inside ? .4 : .6, { dry: 1 }); z.smk = v.smk;
  if (!this.tl && this.fx.t_hyd && this.fx.t_el) this.tl = ['t_hyd', 't_el'].map(n => { const s = this.c.createBufferSource(), g = this.c.createGain(); s.buffer = this.fx[n][0]; s.loop = true; s.loopStart = 1; s.loopEnd = 2; g.gain.value = 0; s.connect(g); g.connect(this.sfx); s.start(0, 1); s.g = g; return s; });
  if (this.tl) { const x = v.alive && !NOTUR.includes(v.s.look) ? clamp(Math.abs(v.tRateNow || 0) / (v.s.tRate * deg), 0, 1) : 0, hy = HYD.includes(v.s.look); this.tl.forEach((s, i) => { const on = (i === 0) === hy; s.g.gain.setTargetAtTime(on && x > .015 ? (inside ? .10 : .022) * (.35 + .65 * x) : 0, t, .06); s.playbackRate.setTargetAtTime(.55 + .5 * x, t, .08); }); }
};
/* снаряди й кулі, що пролітають повз */
P.fly = function (g, v) {
  const E = this.ear; for (const s of g.shots.L) { if (!s.live || s.by === v || s.by.orig === v || s.w.type === 'ATGM' || s.w.rkt) continue; const x = E.x - s.p.x, y = E.y - s.p.y, z = E.z - s.p.z, V = s.v.length() || 1, a = (x * s.v.x + y * s.v.y + z * s.v.z) / V; if (a > 0) { s.fw = 1; continue; } if (s.fw !== 1) continue; s.fw = 2; const d = Math.sqrt(Math.max(0, x * x + y * y + z * z - a * a)), big = s.w.grp === 'main'; if (d > (big ? 28 : 13) || V < 330) continue; const at = V3(E.x + (s.p.x - E.x) * .1, E.y, E.z + (s.p.z - E.z) * .1); this.smp(big ? 'w_big' : 'w_crack', at, big ? 14 : 6, big ? .9 : s.w.grp === 'auto' ? .6 : .35); }
};
}
