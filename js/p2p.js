'use strict';
/* Зв'язок між гравцями напряму (WebRTC). Гості з'єднуються з командиром, той розсилає всім свій стан.
   Сервер PeerJS лише знайомить комп'ютери за кодом гри, сам бій через нього не йде.
   Кожен кадр містить увесь стан гравця, тож загублений або застарілий кадр замінює наступний. */
{
const PRE = 'dsaw-uk-1991-', MAXG = 15, SILENT = 8000;
const TXT = {
  'peer-unavailable': 'Гру з таким кодом не знайдено. Перевірте код і чи відкрита гра в командира.',
  'browser-incompatible': 'Цей браузер не вміє з’єднуватися напряму. Відкрийте гру в Chrome, Edge або Firefox.',
  direct: 'Гру знайдено, але напряму з’єднатися не вдалося. Спробуйте іншу мережу, наприклад мобільний інтернет, або вимкніть VPN.',
  net: 'Немає зв’язку із сервером, який знаходить гру за кодом. Перевірте інтернет і спробуйте ще раз.'
};
class P2P {
  constructor(o) { this.o = o; this.L = new Map(); this.st = {}; this.q = 0; this.code = ''; this.live = false; this.dead = false; this.hb = setInterval(() => this.beat(), 1000); }
  make(id) { return new Peer(id, { debug: 0, ...(G.PEER || {}) }); }
  /* командир: беремо вільний шестизначний код */
  host() {
    return new Promise((ok, no) => { let n = 0; const go = () => {
      const code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 900000 + 100000), p = this.p = this.make(PRE + code), T = setTimeout(() => fail('net'), 15000); let open = false;
      const fail = t => { if (open || this.dead) return; clearTimeout(T); this.close(); no(Error(TXT[t] || TXT.net)); };
      p.on('open', () => { clearTimeout(T); if (open || this.dead) return; open = this.live = true; this.isHost = true; this.code = code; this.id = p.id; ok(code); });
      p.on('error', e => { if (e.type === 'unavailable-id' && !open && n++ < 6) { clearTimeout(T); p.destroy(); go(); } else fail(e.type); });
      p.on('connection', c => { if (this.L.size >= MAXG) { c.on('open', () => c.close()); return; } this.link(c); });
      /* сервер знайомств відпав: поточні гравці лишаються, а для нових підключаємося знову */
      p.on('disconnected', () => { if (open && !this.dead) setTimeout(() => { if (!this.dead && !p.destroyed && p.disconnected) p.reconnect(); }, 3000); });
    }; go(); });
  }
  join(code) {
    return new Promise((ok, no) => {
      const p = this.p = this.make(undefined); let found = false; const T = setTimeout(() => fail(found ? 'direct' : 'net'), 20000), fail = t => { if (this.live || this.dead) return; clearTimeout(T); this.close(); no(Error(TXT[t] || TXT.net)); };
      p.on('error', e => fail(e.type === 'webrtc' || e.type === 'negotiation-failed' ? 'direct' : e.type));
      p.on('open', () => { if (this.dead || found) return; found = true; this.id = p.id; const c = p.connect(PRE + code, { serialization: 'json', reliable: false }); c.on('error', () => fail('direct')); this.link(c, () => { clearTimeout(T); this.live = true; this.code = code; ok(code); }); });
    });
  }
  link(c, first) {
    const u = { c, q: -1, at: performance.now(), presence: null }; c.on('open', () => { if (this.dead) return; this.L.set(c.peer, u); u.at = performance.now(); this.to(u); this.o.change(); });
    c.on('data', d => { if (this.dead || !d || typeof d !== 'object' || !Number.isInteger(d.q) || !d.p || typeof d.p !== 'object') return; u.at = performance.now(); if (d.q <= u.q) return; u.q = d.q; u.presence = d.p; if (first) { first(); first = null; } });
    const end = () => { if (this.L.get(c.peer) !== u) return; this.L.delete(c.peer); this.o.change(); if (!this.isHost && !this.dead) this.o.lost(!!u.presence && !u.presence.m); }; c.on('close', end); c.on('error', end); u.end = end;
  }
  /* повільному гостю не накопичуємо чергу: наступний кадр усе одно повний */
  to(u) { const k = u.c.dataChannel; if (!u.c.open || k && k.bufferedAmount > 24000) return; try { u.c.send({ q: this.q, p: this.st }); u.out = performance.now(); } catch (e) { } }
  presence(o) { for (const k in o) if (o[k] === null) delete this.st[k]; else this.st[k] = o[k]; this.q++; for (const u of this.L.values()) this.to(u); }
  beat() { const now = performance.now(), gap = now - (this.bt || now); this.bt = now; for (const u of [...this.L.values()]) { if (gap > 3000) u.at = now; /* комп'ютер спав або вкладку пригальмовано */ if (now - u.at > SILENT) { u.c.close(); u.end(); } else if (now - (u.out || 0) > 900) { this.q++; this.to(u); } } }
  peers() { const r = this.id ? [{ peer: this.id, sameTab: true, presence: this.st }] : []; for (const [peer, u] of this.L) if (u.presence) r.push({ peer, sameTab: false, presence: u.presence }); return r; }
  connected() { return this.live && !this.dead; }
  close() { if (this.dead) return; this.dead = true; clearInterval(this.hb); const p = this.p; setTimeout(() => { try { p && p.destroy(); } catch (e) { } }, this.live ? 400 : 0); }
}
G.P2P = P2P;
}
