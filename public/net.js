// ICE WATER - connections. Two ways to play, one interface:
//  RoomNet   the page runs on claude.ai: players meet in live rooms and one player's device runs the Sim for everyone
//            (if that player leaves, the next device takes over from the last state it saw)
//  ServerNet the page came from server.js: the server runs every Sim, owns accounts and pays coins
(() => {
  const IW = globalThis.IW, sleep = ms => new Promise(r => setTimeout(r, ms)), late = (p, ms, v) => Promise.race([p, sleep(ms).then(() => v)]);
  // a clock that browsers do not slow down when the tab is behind another one
  const clock = fn => { try { const w = new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),33)'], { type: 'text/javascript' }))); w.onmessage = fn; w.onerror = () => { w.terminate(); setInterval(fn, 33); }; } catch { setInterval(fn, 33); } };
  IW.clock = clock;
  const ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', code = n => { const a = crypto.getRandomValues(new Uint8Array(n)); return [...a].map(v => ABC[v % ABC.length]).join(''); };

  class RoomNet {
    constructor(app) { this.app = app; this.out = {}; this.uid = 'me'; this.sim = null; this.r = null; this.lobby = undefined; this.run = 0; clock(() => this.pump()); }
    async boot() {
      const on = L => { this.lobby = L; if (L && !this.beat) this.beat = setInterval(() => { try { this.app.online(L.connected()); this.social(); } catch (e) { console.error(e); } }, 400); this.app.online(!!L); };
      if (globalThis.claude?.use) on(await late(globalThis.claude.use('room').catch(() => null), 8000, null)); else { this.p2p = true; on(await IW.p2p(on)); }
    }
    async ready() { if (this.lobby === undefined) for (let i = 0; i < 25 && this.lobby === undefined; i++) await sleep(100); return this.lobby || null; }

    /* friends without a server: every open game shows its player id and friend ids to the others in the lobby room.
       Two players are friends when each lists the other. Requests, invites and parties travel the same way, so they
       arrive when both people have the game open. */
    seenNow() {
      const on = new Map(); for (const p of this.lobby.peers()) { if (p.isMe || p.sameTab || p.kind === 'agent') continue; const d = p.presence, id = typeof p.by === 'string' && p.by ? p.by : d.id; if (typeof id !== 'string' || id.length > 80 || id === this.app.me().id || !Array.isArray(d.f)) continue; const n = IW.cleanName(d.n); if (n && !(on.get(id)?.s === 'match')) on.set(id, { id, n, s: d.s === 'online' || d.s === 'queue' ? d.s : 'match', f: d.f, inv: d.inv, pt: d.pt, pm: Array.isArray(d.pm) ? d.pm.slice(0, 20) : null, go: d.go }); } return on;
    }
    social() {
      const me = this.app.me(); if (!me.id || !me.name || !this.lobby.connected()) return; const on = this.on = this.seenNow(), now = Date.now(), last = this.last20 ||= new Map(); for (const id of on.keys()) last.set(id, now); const lost = id => now - (last.get(id) || 0) > 20000; let save = false;
      if (this.p2p) for (const o of on.values()) if (IW.nameKey(o.n) === IW.nameKey(me.name) && o.id < me.id && !this.clash) { this.clash = me.name; this.app.clash(); } if (this.clash && this.clash !== me.name) this.clash = '';
      me.fr = me.fr.filter(f => { const o = on.get(f.id); if (!o) return true; if (f.n !== o.n) { f.n = o.n; save = true; } const has = o.f.includes(me.id); if (has && !f.ok) { f.ok = 1; save = true; } if (!has && f.ok) { save = true; return false; } return true; });
      const F = id => me.fr.find(f => f.id === id), r = [...on.values()].filter(o => o.f.includes(me.id) && !F(o.id) && !me.no.includes(o.id));
      for (const f of me.fr) { const o = on.get(f.id), k = o?.inv; if (f.ok && k && Array.isArray(k.to) && k.to.includes(me.id) && Number.isFinite(k.k) && (this.heard ||= new Map()).get(f.id) !== k.k) { this.heard.set(f.id, k.k); this.app.invite({ id: f.id, n: o.n }); } }
      let pt = this.pt; const lead = pt && pt.l === me.id;
      if (pt && !lead) { const o = on.get(pt.l); if (o) { if (o.pm && o.pm.some(m => m?.[0] === me.id)) { pt.in = 1; pt.m = o.pm; } else if (pt.in || now - pt.t > 15000) pt = this.pt = null; if (pt && o.s === 'queue' && typeof o.go === 'string' && /^[a-z0-9]{8}$/.test(o.go) && o.go !== this.matchId && o.go !== this.went && this.app.free()) { this.went = o.go; this.run++; this.reset(); this.mode = 'public'; this.app.following(); this.move(o.go); } } else if (lost(pt.l)) pt = this.pt = null; }
      if (this.asked) for (const id of this.asked) if (on.get(id)?.pt === me.id && F(id)?.ok) { pt = this.pt = lead ? pt : { l: me.id, m: [[me.id, me.name]] }; if (pt.l === me.id && pt.m.length < 20 && !pt.m.some(m => m[0] === id)) pt.m.push([id, on.get(id).n]); }
      if (pt && pt.l === me.id) { pt.m = pt.m.filter(([id]) => id === me.id || (on.has(id) ? on.get(id).pt === me.id : !lost(id))); if (pt.m.length < 2) pt = this.pt = null; }
      if (this.inv && now - this.inv.k > 60000) this.inv = null;
      const st = this.app.state(), out = { id: me.id, n: me.name, s: st, f: me.fr.slice(0, 60).map(f => f.id), inv: this.inv || null, pt: pt ? pt.l : null, pm: pt && pt.l === me.id ? pt.m : null, go: st === 'queue' && pt?.l === me.id && this.matchId || null }, key = JSON.stringify(out); if (key !== this.told) { this.told = key; this.lobby.presence(out).catch(() => { this.told = ''; }); }
      if (save) this.app.keep(); this.app.social({ f: me.fr.filter(f => f.ok).map(f => ({ id: f.id, n: f.n, s: on.has(f.id) ? (on.get(f.id).s === 'online' ? 'online' : 'match') : 'off' })), r: r.map(o => ({ id: o.id, n: o.n })), o: me.fr.filter(f => !f.ok).map(f => ({ id: f.id, n: f.n })), p: pt ? { l: pt.l, m: pt.m || [[pt.l, on.get(pt.l)?.n || ''], [me.id, me.name]] } : null });
    }
    taken(k) { if (!this.p2p || !this.lobby) return false; const me = this.app.me().id; for (const o of this.seenNow().values()) if (o.id !== me && IW.nameKey(o.n) === k) return true; return false; }
    async friendAdd(name) { const me = this.app.me(), k = IW.nameKey(name); if (!me.id || !this.lobby) return 'Friends need a live connection.'; if (k === IW.nameKey(me.name)) return 'That is you.'; const o = [...(this.on || new Map()).values()].find(o => IW.nameKey(o.n) === k), id = o?.id || await this.app.idOf(k); if (!id) return this.p2p ? 'That player is not online now. Ask them to open the game, then try again.' : 'No player has that username.'; if (id === me.id) return 'That is you.'; const f = me.fr.find(f => f.id === id); if (f) return f.ok ? 'You are already friends.' : 'Request already sent.'; if (me.fr.length >= 60) return 'Your friends list is full.'; me.no = me.no.filter(i => i !== id); me.fr.push({ id, n: o?.n || IW.cleanName(name), ok: 0 }); this.app.keep(); this.social(); return ''; }
    friendOk(id) { const me = this.app.me(), o = this.on?.get(id); if (o && !me.fr.some(f => f.id === id)) { me.fr.push({ id, n: o.n, ok: 1 }); this.app.keep(); this.social(); } }
    friendNo(id) { const me = this.app.me(); if (!me.fr.some(f => f.id === id)) me.no = [...me.no, id].slice(-100); me.fr = me.fr.filter(f => f.id !== id); this.app.keep(); this.social(); }
    async friendInvite(id) { const me = this.app.me(), s = this.on?.get(id)?.s; if (this.pt && this.pt.l !== me.id) return 'Only the party leader can invite.'; if (!s) return 'That friend is offline.'; if (s !== 'online') return 'That friend is in a match.'; (this.asked ||= new Set()).add(id); this.inv = { to: [...new Set([...(this.inv?.to || []), id])], k: Date.now() }; this.social(); return ''; }
    async partyJoin(id) { this.partyLeave(); this.pt = { l: id, t: Date.now() }; this.social(); return ''; }
    partyLeave() { this.pt = null; this.asked = null; this.inv = null; this.went = null; if (this.lobby) this.social(); }
    hold(msg) { this.out = { ...this.out, ...msg }; if (this.r && !this.sim) this.r.presence(msg).catch(() => { }); }
    send(m) { this.hold(m); }
    async enter(name) { // join a named room and learn our own label in it
      const L = await this.ready(); if (!L) return null; const r = await late(L.join(name).catch(() => null), 8000, null); if (!r) return null;
      for (let i = 0; i < 25; i++) { const me = r.peers().find(p => p.sameTab); if (me) { this.uid = me.peer; return r; } await sleep(80); } r.leave().catch(() => { }); return null;
    }
    others(r) { return r.peers().filter(p => p.peer !== this.uid && p.kind !== 'agent'); }
    host(o) { this.sim = new IW.Sim(o); this.sim.join(this.uid, this.out.j); this.last = performance.now(); this.acc = 0; this.sent = 0; }

    async play() { if (this.pt && this.pt.l !== this.app.me().id) return 'Only the party leader can start the match.'; return this.find(); }
    async find() {
      const run = ++this.run; this.reset(); this.mode = 'public'; const mm = await this.enter('match-making'); if (run !== this.run) return mm?.leave();
      if (!mm) { this.host({ mode: 'public', wait: 1 }); return; } // alone: bots fill the match
      this.mm = mm; await sleep(this.p2p ? 1700 : 1100); if (run !== this.run) return;
      const ad = this.ads()[0]; if (ad) { mm.leave().catch(() => { }); this.mm = null; const r = await this.enter('m-' + ad); if (run !== this.run) return r?.leave(); if (r) { this.matchId = ad; this.r = r; this.hello(); this.seen = performance.now(); return; } }
      const id = code(8).toLowerCase(), r = await this.enter('m-' + id); if (run !== this.run) return r?.leave(); this.matchId = id; this.r = r; this.host({ mode: 'public', id, wait: 2.5 }); if (this.mm) this.mm.presence({ ad: id }).catch(() => { });
    }
    ads() { return this.mm ? this.others(this.mm).map(p => p.presence.ad).filter(a => typeof a === 'string' && /^[a-z0-9]{8}$/.test(a)).sort() : []; }
    async create() {
      const run = ++this.run; this.reset(); this.mode = 'private';
      for (let k = 0; k < 4; k++) { const c = code(6), r = await this.enter('p-' + c.toLowerCase()); if (run !== this.run) { r?.leave(); return ''; } if (!r) return 'offline'; await sleep(this.p2p ? 1200 : 500); if (this.others(r).length) { r.leave(); continue; } this.r = r; this.host({ mode: 'private', code: c, id: 'p' + c + Date.now() % 1e6 }); return ''; } return 'busy';
    }
    async join(c) {
      const run = ++this.run; this.reset(); this.mode = 'private'; const r = await this.enter('p-' + c.toLowerCase()); if (run !== this.run) { r?.leave(); return ''; } if (!r) return 'offline';
      this.r = r; this.hello(); this.seen = performance.now(); for (let i = 0; i < 80; i++) { if (this.findHost()) return ''; await sleep(100); if (run !== this.run) return ''; } this.leave(); return 'none';
    }
    hello() { this.r.presence({ ...this.out }).catch(() => { }); }
    reset() { this.sim = null; this.matchId = null; this.r?.leave().catch(() => { }); this.mm?.leave().catch(() => { }); this.r = this.mm = null; this.meta = this.snap = null; this.mv = -1; this.out = { j: this.app.card(), a: this.out.a || 0 }; }
    leave() { this.run++; this.reset(); }
    findHost() { let h = null; for (const p of this.others(this.r)) { const m = p.presence.m; if (!m || !p.presence.s || !Array.isArray(m.r) || m.r.length > 20) continue; if (!h || m.ep > h.presence.m.ep || (m.ep === h.presence.m.ep && p.peer < h.peer)) h = p; } return h; }

    pump() {
      const now = performance.now(); if (this.sim) {
        const s = this.sim;
        if (this.r) {
          const rival = this.findHost(); if (rival && (rival.presence.m.ep > s.ep || (rival.presence.m.ep === s.ep && rival.peer < this.uid))) { this.sim = null; this.r.presence({ m: null, s: null, ...this.out }).catch(() => { }); this.seen = now; return; }
          const here = this.others(this.r); for (const p of here) { if (!p.presence.j) continue; if (!s.ps.some(q => q.uid === p.peer && !q.gone)) s.join(p.peer, p.presence.j); s.msg(p.peer, p.presence); } for (const q of s.ps) if (q.uid && q.uid !== this.uid && !q.gone && !here.some(p => p.peer === q.uid)) s.leave(q.uid);
          if (this.mm) { if (s.phase !== 'queue') { this.mm.leave().catch(() => { }); this.mm = null; } else { const a = this.ads()[0]; if (a && a < s.id && !s.rd) { s.rd = a; s.dirty(); setTimeout(() => this.move(a), 500); } } }
        }
        s.msg(this.uid, this.out); if (s.phase !== 'room') this.out.h = null;
        this.acc = Math.min(12, this.acc + (now - this.last) * IW.RULES.TICK / 1000); this.last = now; let n = 0; while (this.acc >= 1) { s.tick(); this.acc--; n++; if (s.over) break; }
        if (s.over) { this.leave(); this.app.ended(); return; }
        if (n) { const m = s.meta(), q = s.snap(); this.give(m, q); if (this.r && now - this.sent > 62) { this.sent = now; this.r.presence({ m, s: q }).catch(() => { }); } }
      } else if (this.r) {
        const h = this.findHost(); if (h && (!this.snap || h.presence.s.t !== this.snap.t || h.presence.m.ep !== this.meta.ep)) { this.seen = now; const m = h.presence.m; if (m.rd && /^[a-z0-9]{8}$/.test(m.rd)) { this.move(m.rd); return; } this.give(m, h.presence.s); }
        else if (this.meta && now - this.seen > 3000) this.takeOver(now); else if (!this.meta && this.mode === 'public' && now - this.seen > 5000) this.find();
      }
    }
    async move(id) { const run = ++this.run, out = this.out; this.reset(); this.out = out; const r = await this.enter('m-' + id); if (run !== this.run) return r?.leave(); if (!r) return this.find(); this.matchId = id; this.r = r; this.hello(); this.seen = performance.now(); }
    takeOver(now) {
      if (this.meta.mo === 'public' && this.meta.ph === 'queue') return this.find(); if (this.meta.mo === 'public' && this.meta.ph === 'results') { this.leave(); this.app.ended(); return; }
      const here = [this.uid, ...this.others(this.r).filter(p => !p.presence.m).map(p => p.peer)].filter(u => this.meta.r.some(r => r[0] === u)).sort(), turn = here.indexOf(this.uid); if (turn < 0 || now - this.seen < 3000 + turn * 2500) return;
      this.sim = IW.Sim.restore(this.meta, this.snap, this.uid, {}); this.last = now; this.acc = 0; this.sent = 0; this.r.presence({ i: null, v: null, h: null }).catch(() => { });
    }
    give(m, s) { this.meta = m; this.snap = s; try { if (m.v !== this.mv || m.ep !== this.mep) { this.mv = m.v; this.mep = m.ep; this.app.meta(m); } this.app.snap(s); } catch (e) { console.error(e); } }
  }

  class ServerNet {
    constructor(app) { this.app = app; this.out = {}; this.server = true; }
    boot() { return new Promise(done => {
      const go = () => { const w = this.ws = new WebSocket((typeof ICE_SERVER === 'string' ? ICE_SERVER : location.origin).replace(/^http/, 'ws') + '/ws'); let tok = ''; try { tok = localStorage.getItem('icewater.token') || ''; } catch { }
        w.onopen = () => this.say({ t: 'hello', token: tok }); w.onclose = e => { this.app.online(false); if (e.code === 4000) { this.app.elsewhere(); return; } setTimeout(go, 1500); };
        w.onmessage = e => { const m = JSON.parse(e.data); if (m.t === 'm') { this.app.meta(m.m); } else if (m.t === 's') this.app.snap(m.s); else if (m.t === 'me') { this.uid = m.p.id; if (m.token) try { localStorage.setItem('icewater.token', m.token); } catch { } this.app.profile(m.p, m.note); this.app.online(true); done(); } else if (m.t === 'auth') { this.app.online(true); this.app.auth(); done(); } else if (m.t === 'fr') this.app.social(m); else if (m.t === 'inv') this.app.invite(m); else if (m.t === 'end') this.app.ended(); else if (m.t === 'r') { this.wait?.(m.e || ''); this.wait = null; } }; }; go(); }); }
    say(m) { if (this.ws?.readyState === 1) this.ws.send(JSON.stringify(m)); }
    ask(m) { return new Promise(r => { this.wait = r; this.say(m); setTimeout(() => { if (this.wait === r) { this.wait = null; r('No answer from the server. Try again.'); } }, 6000); }); }
    send(m) { this.say({ t: 'in', ...m }); }
    friendAdd(name) { return this.ask({ t: 'fadd', name }); } friendOk(id) { this.say({ t: 'fok', id }); } friendNo(id) { this.say({ t: 'fno', id }); } friendInvite(id) { return this.ask({ t: 'finv', id }); } partyJoin(id) { return this.ask({ t: 'pjoin', id }); } partyLeave() { this.say({ t: 'pleave' }); }
    play() { return this.ask({ t: 'play' }); } create() { return this.ask({ t: 'create' }); } join(c) { return this.ask({ t: 'join', code: c }); } leave() { this.say({ t: 'leave' }); }
  }
  IW.connect = app => globalThis.ICE_SERVER ? new ServerNet(app) : new RoomNet(app);
})();
