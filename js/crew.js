'use strict';
/* Голоси екіпажу мовою його армії: англійська, французька, арабська (snd/en.bin, fr.bin, ar.bin).
   Репліки стають у чергу за важливістю; застарілі не звучать. Переклад — рядком на екрані. */
{
const C = 'Командир', N = 'Навідник', L = 'Заряджальник', D = 'Механік-водій';
/* ключ: [хто, переклад, важливість, пауза до повтору (с), скільки репліка ще доречна (с)] */
const T = {
  ap: [C, 'Заряджай бронебійний!', 2, 1.5, 1.5], heat: [C, 'Заряджай кумулятивний!', 2, 1.5, 1.5], he: [C, 'Заряджай фугасний!', 2, 1.5, 1.5], cap: [C, 'Бронебійні!', 2, 1.5, 1.2], che: [C, 'Осколково-фугасні!', 2, 1.5, 1.2], atgm: [C, 'ПТРК! Готуй ракету!', 2, 1.5, 1.5],
  fire: [N, 'Вогонь!', 4, 2.5, .5], mfire: [N, 'Ракета пішла!', 4, 2, 1], up: [L, 'Готово!', 2, 2, 1.2], mup: [L, 'Ракета готова!', 2, 2, 2],
  hit: [N, 'Є влучання!', 3, 5, 1.2], kill: [C, 'Ціль знищено!', 6, 1.5, 3], no: [N, 'Не пробили!', 3, 7, 1.2], we: [C, 'В нас влучили!', 5, 6, 1],
  track: [D, 'Втратили гусеницю!', 5, 6, 4], wheel: [D, 'Пробито колесо!', 5, 6, 4], eng: [D, 'Двигун пошкоджено!', 4, 20, 4], gun: [N, 'Гармату пошкоджено!', 4, 20, 4], tur: [N, 'Башту заклинило!', 4, 20, 4],
  burn: [D, 'Горимо!', 7, 12, 3], bail: [C, 'Залишити машину!', 9, 3, 2], smoke: [C, 'Дими!', 5, 2, 1], low: [C, 'Ще одне влучання — і нам кінець!', 4, 40, 4], inf: [C, 'Ворожа піхота!', 1, 45, 1.5], cap3: [C, 'Точка наша!', 3, 8, 5], dry: [L, 'Боєприпаси скінчилися!', 3, 10, 4], fix: [D, 'Відремонтовано!', 2, 4, 3], go: [C, 'Механіку, вперед!', 1, 5, 4]
};
/* в автомата заряджання немає заряджальника */ const AUTO = ['t72', 'bmp1', 'bmp2', 'lav25', 'm2', 'brdm'];
const LANG = v => v.s.look === 'amx30' ? 'fr' : v.team ? 'ar' : 'en';
class Crew {
  constructor(a) { this.a = a; this.B = {}; this.q = []; this.cd = {}; this.pr = 0; this.end = 0; this.v = null; this.lastV = {}; }
  load(l) { if (this.B[l] !== undefined) return; this.B[l] = null; G.bank(this.a.c, `snd/${l}.bin?v=${G.VER}`).then(o => { const g = {}; for (const k of Object.keys(o).sort()) { const n = k.slice(0, -1); if (T[n]) (g[n] = g[n] || []).push(o[k]); } this.B[l] = g; }).catch(() => { setTimeout(() => { delete this.B[l]; }, 15000); }); }
  say(k, delay = 0, p = 1) { if (!this.a.c || !this.a.voice || p < 1 && Math.random() > p) return; const t = this.a.c.currentTime; if (this.cd[k] > t || this.q.some(x => x.k === k)) return; this.q.push({ k, at: t + delay, x: t + delay + T[k][4], pr: T[k][2] }); }
  drop(...k) { this.q = this.q.filter(x => !k.includes(x.k)); }
  hush() { this.q.length = 0; if (this.src) { this.a.cut(this.src); this.src = null; } this.end = 0; this.sub(''); }
  get busy() { return !!this.a.c && this.a.c.currentTime < this.end; }
  sub(s, who) { const e = document.getElementById('crew'); if (!e) return; e.textContent = ''; if (s && this.subs !== false) { const b = document.createElement('b'); b.textContent = who + ': '; e.append(b, s); } }
  run() {
    const a = this.a, t = a.c.currentTime; if (this.src && t >= this.end) { this.src = null; this.pr = 0; } if (this.shown && t > this.shown) { this.sub(''); this.shown = 0; } const duck = t < this.end - .1 ? .62 : 1; if (duck !== this.dk) { this.dk = duck; a.sfx.gain.setTargetAtTime(duck, t, duck < 1 ? .04 : .15); }
    this.q = this.q.filter(x => x.x > t); let b = null; for (const x of this.q) if (x.at <= t && (!b || x.pr > b.pr)) b = x; if (!b || this.src && b.pr < this.pr + 2) return;
    const S = this.B[this.lang], V = S && S[b.k]; this.q.splice(this.q.indexOf(b), 1); if (!V || !V.length) return; if (this.src) a.cut(this.src); let i = Math.random() * V.length | 0; if (V.length > 1 && this.lastV[b.k] === i) i = (i + 1) % V.length; this.lastV[b.k] = i;
    const s = a.c.createBufferSource(), g = a.c.createGain(); s.buffer = V[i]; s.playbackRate.value = rnd(.985, 1.02); g.gain.value = 1.35; s.connect(g); g.connect(a.out); s.start(); s.g = g; this.src = s; this.pr = b.pr; this.end = t + V[i].duration + .08; this.cd[b.k] = t + T[b.k][3]; this.log = b.k; this.shown = this.end + .9;
    this.sub(T[b.k][1], T[b.k][0] === L && AUTO.includes(this.v.s.look) ? N : T[b.k][0]);
  }
  shot(w) { if (w.grp === 'main') { this.drop('up', 'ap', 'heat', 'he'); this.say('fire', 0, .85); } else if (w.type === 'ATGM') this.say('mfire', .45); else if (w.grp === 'auto') { const t = this.a.c ? this.a.c.currentTime : 0; if (t - (this.au || -99) > 6) this.say('fire'); this.au = t; } }
  /* викликає позначка влучання: однаково працює в командира гри та в гостей */
  mark(res, alive, w) { const big = w.grp === 'main' || w.grp === 'atgm'; if (!alive) { this.drop('hit', 'no'); this.say('kill', .45); } else if (w.grp === 'mg') return; else if (res === 'pen' || res === 'he') { if (big || res === 'pen') this.say('hit', .35, big ? .85 : .3); } else this.say('no', .4, big ? .9 : .25); }
  hitUs(res, big) { this.say('we', .3, big ? 1 : .5); }
  order(w) { return w.type === 'ATGM' ? 'atgm' : w.grp === 'main' ? (w.type === 'HE' ? 'he' : w.type === 'HEAT' ? 'heat' : 'ap') : w.grp === 'auto' ? (w.type === 'HE' ? 'che' : 'cap') : null; }
  tick(g, v) {
    const M = v.mod, S = () => ({ sel: v.sel, main: v.grp.main ? v.grp.main.t : 0, atgm: v.grp.atgm ? v.grp.atgm.t : 0, m: { ...M }, fire: v.fire, hp: v.hp / v.s.hp, smk: v.smk, alive: v.alive, dry: v.wp.map((q, i) => v.total(i) <= 0) });
    if (this.v !== v) { this.v = v; this.lang = LANG(v); this.load(this.lang); this.hush(); this.o = S(); this.pt = g.pts.map(p => p.owner); this.say('go', 1.2); this.it = 0; }
    const o = this.o, n = this.o = S(); if (o.alive && !n.alive) { this.q.length = 0; this.cd.bail = 0; this.say('bail', .25); }
    if (n.alive) {
      const w = v.wp[n.sel] && v.wp[n.sel].w; if (n.sel !== o.sel && w) { this.drop('ap', 'heat', 'he', 'cap', 'che', 'atgm', 'up'); const k = this.order(w); if (k) this.say(k, .05); } else if (n.main > o.main + .5 && w && w.grp === 'main') this.say(this.order(w), 1.1, .6);
      if (o.main > 0 && n.main <= 0) this.say('up', .3, .9); if (o.atgm > 0 && n.atgm <= 0) this.say('mup', .3);
      const br = k => o.m[k] > 0 && n.m[k] <= 0; if (br('trL') || br('trR')) this.say(v.s.wh ? 'wheel' : 'track', 1); for (const k of ['eng', 'gun', 'tur']) if (br(k) || o.m[k] > .5 && n.m[k] <= .5) this.say(k, 1.4); if (o.m.trL <= 0 && n.m.trL > 0 || o.m.trR <= 0 && n.m.trR > 0) this.say('fix', .2);
      if (!(o.fire > 0) && n.fire > 0) this.say('burn', .8); if (o.hp >= .3 && n.hp < .3) this.say('low', 1.8); if (n.smk < o.smk) this.say('smoke'); if (n.dry.some((x, i) => x && !o.dry[i] && v.wp[i].w.grp !== 'mg')) this.say('dry', .6);
      g.pts.forEach((p, i) => { if (p.owner !== this.pt[i]) { if (p.owner === v.team && Math.hypot(p.x - v.pos.x, p.z - v.pos.z) < p.r) this.say('cap3', .5); this.pt[i] = p.owner; } });
      const t = this.a.c.currentTime; if (t > this.it) { this.it = t + 1.5; if (!(this.cd.inf > t) && this.men(g, v)) this.say('inf'); }
    } this.run();
  }
  /* піхоту помічаємо лише там, куди дивимося, і якщо її не затуляє рельєф чи дім */
  men(g, v) { const Q = (g.inf && (g.inf.all || g.inf.men)) || [], c = Math.cos(v.yaw + v.tYaw), s = Math.sin(v.yaw + v.tYaw); for (const m of Q) { if (!m.alive || m.in || m.team === v.team) continue; const x = m.pos.x - v.pos.x, z = m.pos.z - v.pos.z, d = Math.hypot(x, z); if (d > 180 || d < 1 || (x * s + z * c) / d < .85) continue; if (g.w.los(V3(v.pos.x, v.pos.y + v.s.H, v.pos.z), V3(m.pos.x, m.pos.y + 1.2, m.pos.z))) return true; } return false; }
}
G.Crew = Crew;
const P = G.Audio.prototype, st = P.start; P.start = function () { st.call(this); if (this.c && !this.crew) { this.crew = new Crew(this); this.crew.subs = this.subs; } };
}
