// ICE WATER - the authority. One Sim is one match: it owns every position, freeze, rescue, coin and result.
// It runs on the dedicated server, or on the host's device when there is no server. Clients only send intentions.
(() => {
  const IW = globalThis.IW, R = IW.RULES, T = R.TICK, sec = s => Math.round(s * T);
  const LEN = { vote: 11, load: 4, wheel: 9, ready: 3.6, play: R.MATCH_SECONDS, results: 14 };
  const int = (v, lo, hi, d = 0) => Number.isFinite(v) ? Math.max(lo, Math.min(hi, Math.trunc(v))) : d;

  // how long bots take to notice a frozen teammate: [brave, shy] seconds. This sets how often bot hunters win.
  const NOTICE = IW.NOTICE = [40, 60];
  // how careful bot seekers are: sense radius, sight, extra sight with skill, reaction seconds, distance at which they sprint
  const CARE = IW.CARE = [1.6, 2.2, 4.2, 1.3, 5.2];

  class Sim {
    // o: mode 'public'|'private', code, onCoins(uid, amount, reason), wait (seconds to look for real players)
    constructor(o) {
      Object.assign(this, { mode: o.mode, code: o.code || '', id: o.id || o.code || 'm' + Math.random().toString(36).slice(2, 9), onCoins: o.onCoins, rnd: o.rnd || Math.random });
      this.ep = 1; this.mv = 1; this.t = 0; this.ps = []; this.owner = null; this.map = null; this.opt = []; this.hunters = []; this.res = null; this.ev = []; this.evN = 0; this.rd = null;
      this.round = 0; this.wait = sec(o.wait ?? 6); this.botT = 0; this.over = false; this.fast = o.fast;
      if (this.mode === 'private') this.map = IW.MAPS[0].id;
      this.phase = this.mode === 'private' ? 'room' : 'queue'; this.until = this.t + sec(60);
    }
    dirty() { this.mv++; }
    event(k, a = 0, b = 0) { this.ev.push([++this.evN, k, a, b]); if (this.ev.length > 10) this.ev.shift(); }
    enter(ph) { this.phase = ph; this.until = this.t + sec((LEN[ph] || 0) * (this.fast && ph !== 'play' ? 0.05 : 1)); this.dirty(); }
    humans() { return this.ps.filter(p => p.uid && !p.gone); }

    body(name, lvl, cos, uid) {
      return { uid, name, lvl, cos, bot: !uid, x: 0, y: 0, z: 0, vy: 0, yaw: 0, stam: 100, tired: false, air: false, frozen: false, held: true, shield: 0, cd: 0, q: [], ack: 0, budget: 0, act: null, coins: 0, fr: 0, re: 0, hits: 0, out: false, gone: false, vote: -1, ai: null };
    }
    makeBot() {
      const used = new Set(this.ps.map(p => p.name)); const pool = IW.BOT_NAMES.filter(n => !used.has(n)), name = pool[this.rnd() * pool.length | 0] || 'Player' + (this.rnd() * 900 | 0);
      const cos = [this.rnd() * 6 | 0]; for (const [cat] of IW.CATS) { const l = IW.ITEMS.filter(i => i && i.cat === cat), rare = cat === 'fx' ? 0.12 : cat === 'trail' ? 0.25 : cat === 'glasses' ? 0.35 : 0.65; cos.push(this.rnd() < rare ? l[this.rnd() * this.rnd() * l.length | 0].id : 0); }
      return this.body(name, 1 + (this.rnd() * this.rnd() * 14 | 0), cos, null);
    }
    // returns true when the player is in the match
    join(uid, info = {}) {
      const old = this.ps.find(p => p.uid === uid);
      if (old) { if (old.gone && !old.dropped) { old.gone = false; old.bot = false; old.ai = null; old.q = []; old.ack = 0; this.dirty(); } return !old.dropped; }
      if (this.phase !== 'queue' && this.phase !== 'room') return false;
      if (this.ps.length >= R.PLAYERS) { const b = this.ps.findIndex(p => !p.uid); if (b < 0) return false; this.ps.splice(b, 1); }
      let name = IW.cleanName(info.n) || 'Player'; if (this.ps.some(p => p.name === name)) name = [...name].slice(0, 11).join('') + ' ' + (2 + this.ps.length);
      this.ps.push(this.body(name, int(info.l, 1, 999, 1), IW.cleanCos(info.c), uid));
      if (!this.owner) this.owner = uid; this.dirty(); return true;
    }
    leave(uid) {
      const i = this.ps.findIndex(p => p.uid === uid), p = this.ps[i]; if (!p || p.gone) return;
      if (this.phase === 'queue' || this.phase === 'room') this.ps.splice(i, 1);
      else if (this.mode === 'public') { p.gone = true; p.bot = true; p.ai = null; }   // a bot takes over; the player may come back
      else { p.gone = true; }
      if (this.owner === uid) this.owner = this.humans()[0]?.uid || null;
      this.dirty();
    }
    // everything a client may say. Nothing here is trusted: it is intent, clamped and checked.
    msg(uid, m) {
      const p = this.ps.find(q => q.uid === uid); if (!p || p.gone || !m) return;
      if (Array.isArray(m.i) && m.i.length > 1 && m.i.length < 20) {
        const last = int(m.i[0], 0, 1e9), n = m.i.length - 1;
        for (let k = 0; k < n; k++) { const s = last - n + 1 + k; if (s > p.ack && (!p.q.length || s > p.q[p.q.length - 1][0])) p.q.push([s, int(m.i[k + 1], 0, 8191)]); }
        if (p.q.length > 24) p.q.splice(0, p.q.length - 24);
      }
      if (Number.isFinite(m.a)) { if (p.act === null) p.act = m.a; else if (m.a > p.act) { p.act = m.a; this.act(p); } }
      if (this.phase === 'vote' && Number.isInteger(m.v) && m.v >= 0 && m.v < 3 && m.v !== p.vote) { p.vote = m.v; this.dirty(); }
      if (this.phase === 'room' && uid === this.owner && m.h) {
        if (m.h.map !== this.map && (m.h.map === 'random' || IW.MAPS.some(q => q.id === m.h.map))) { this.map = m.h.map; this.dirty(); }
        if (m.h.go === this.round + 1 && this.ps.length >= R.MIN_PRIVATE) this.start();
      }
      if (this.phase === 'room' && m.j) { const c = IW.cleanCos(m.j.c); if (c.join() !== p.cos.join()) { p.cos = c; this.dirty(); } }
    }

    /* ----- flow ----- */
    start() { // private match: the host already chose the map
      if (this.map === 'random') this.map = IW.MAPS[this.rnd() * IW.MAPS.length | 0].id;
      this.round++; this.enter('load');
    }
    pickHunters() {
      const live = this.ps.map((p, i) => i).filter(i => !this.ps[i].gone || this.ps[i].bot), n = Math.min(live.length < 6 ? 1 : R.HUNTERS, live.length - 1);
      this.hunters = []; while (this.hunters.length < n) this.hunters.push(live.splice(this.rnd() * live.length | 0, 1)[0]);
      this.enter('wheel');
    }
    spawn() {
      const w = this.w = IW.world(this.map), nav = w.nav(), spots = [];
      const ok = []; for (let i = 0; i < nav.N; i++) if (w.clear(nav.X[i], nav.Z[i], nav.Y[i], 0.7)) ok.push(i);
      const far = (i, d) => spots.every(s => Math.hypot(nav.X[s] - nav.X[i], nav.Z[s] - nav.Z[i]) > d);
      const order = this.ps.map((p, i) => i).sort((a, b) => this.hunters.includes(b) - this.hunters.includes(a));
      for (const s of order) {
        const p = this.ps[s], hs = this.hunters.map(h => this.ps[h]).filter(h => h !== p && h.placed); let pick = ok[0];
        for (let k = 0; k < 60; k++) { const i = ok[this.rnd() * ok.length | 0]; if (far(i, 5 - k * 0.06) && hs.every(h => Math.hypot(h.x - nav.X[i], h.z - nav.Z[i]) > 17 - k * 0.1)) { pick = i; break; } }
        spots.push(pick); Object.assign(p, { x: nav.X[pick], y: nav.Y[pick], z: nav.Z[pick], vy: 0, yaw: this.rnd() * 6.28, stam: 100, tired: false, air: false, frozen: false, held: true, shield: 0, cd: 0, placed: true, coins: 0, fr: 0, re: 0, hits: 0, out: false, ai: null });
      }
      this.enter('ready');
    }
    pay(p, n, why) { p.coins += n; if (p.uid && !p.gone && this.onCoins) this.onCoins(p.uid, n, why); }
    isHunter(p) { return this.hunters.includes(this.ps.indexOf(p)); }
    seekers() { return this.ps.filter((p, i) => !this.hunters.includes(i) && !(p.gone && !p.bot)); }

    act(p) {
      if (this.phase !== 'play' || p.frozen || p.cd > this.t) return;
      const hunter = this.isHunter(p); let best = null, bd = R.REACH;
      for (const q of this.ps) {
        if (q === p || this.isHunter(q) || (q.gone && !q.bot) || q.frozen === hunter || q.out || (hunter && q.shield > this.t)) continue;
        const d = Math.hypot(q.x - p.x, q.z - p.z); if (d < bd && Math.abs(q.y - p.y) < 2 && this.w.sees(p, q)) { bd = d; best = q; }
      }
      if (!best) return;
      const a = this.ps.indexOf(p), b = this.ps.indexOf(best);
      if (hunter) { best.frozen = true; best.fz = this.t; p.fr++; p.cd = this.t + sec(R.ICE_COOLDOWN); this.pay(p, R.FREEZE_COINS, 'freeze'); best.hits++; best.out = best.hits >= R.LIVES; this.event(best.out ? 'out' : 'ice', a, b); }
      else { best.frozen = false; best.shield = this.t + sec(R.RESCUE_SHIELD); p.re++; p.cd = this.t + sec(0.5); this.pay(p, R.RESCUE_COINS, 'rescue'); this.event('water', a, b); if (p.hits > 0) { p.hits--; this.event('life', a); } }
      if (this.seekers().every(q => q.frozen)) this.finish('hunters');
    }
    finish(win) {
      if (this.phase !== 'play') return;
      const c = [];
      this.ps.forEach((p, i) => { const h = this.hunters.includes(i), bonus = h ? (win === 'hunters' ? R.HUNTER_WIN : 0) : (win === 'seekers' ? R.SEEKER_WIN : 0); if (bonus && !(p.gone && !p.bot)) this.pay(p, bonus, 'win'); p.held = true; c.push([p.coins, p.fr, p.re]); });
      this.res = { w: win, c, left: Math.max(0, Math.ceil((this.until - this.t) / T)) }; this.event('end'); this.enter('results');
    }

    tick() {
      this.t++; const P = this.phase, left = this.until - this.t;
      if (P === 'queue') {
        if (!this.humans().length) { this.over = true; return; }
        this.wait--; // look for real people first, then fill the empty places
        if (this.wait <= 0 && this.ps.length < R.PLAYERS && this.t >= this.botT) { this.ps.push(this.makeBot()); this.botT = this.t + (this.fast ? 1 : 5 + this.rnd() * 22 | 0); this.dirty(); if (this.ps.length === R.PLAYERS) this.full = this.t + sec(this.fast ? 0.1 : 1.4); }
        if (this.ps.length === R.PLAYERS && this.t > (this.full || (this.full = this.t + sec(1.4)))) {
          const pool = IW.MAPS.map(m => m.id); this.opt = []; while (this.opt.length < 3) this.opt.push(pool.splice(this.rnd() * pool.length | 0, 1)[0]);
          for (const p of this.ps) if (!p.uid) p.vt = this.t + sec(1 + this.rnd() * 7);
          this.enter('vote');
        }
        return;
      }
      if (P === 'room') { if (!this.humans().length) this.over = true; return; }
      if (P === 'vote') {
        for (const p of this.ps) if (p.vt && this.t >= p.vt) { p.vt = 0; p.vote = this.rnd() * 3 | 0; this.dirty(); }
        if (left <= 0) { const n = [0, 1, 2].map(i => this.ps.filter(p => p.vote === i).length), top = Math.max(...n), ties = [0, 1, 2].filter(i => n[i] === top); this.map = this.opt[ties[this.rnd() * ties.length | 0]]; this.enter('load'); }
        return;
      }
      if (!this.humans().length) { this.empty = (this.empty || 0) + 1; if (this.empty > sec(30)) { this.over = true; return; } } else this.empty = 0;
      if (P === 'load') { if (left === sec(LEN.load) - 2) IW.world(this.map).nav(); if (left <= 0) this.pickHunters(); return; }
      if (P === 'wheel') { if (left <= 0) this.spawn(); return; }
      if (P === 'results') { if (left <= 0) this.after(); return; }
      if (P === 'ready' && left <= 0) { this.enter('play'); this.event('go'); for (const p of this.ps) p.held = false; }
      if (this.phase === 'play') {
        const hs = this.hunters.map(i => this.ps[i]).filter(p => !(p.gone && !p.bot));
        if (!hs.length) this.finish('seekers'); else if (!this.seekers().length) this.finish('hunters'); else if (this.t >= this.until) this.finish('seekers');
      }
      for (const p of this.ps) {
        if (p.gone && !p.bot) continue; const h = this.isHunter(p);
        if (p.bot) { const v = this.phase === 'play' ? this.think(p, h) : 0; IW.step(p, v, this.w); }
        else { // spend at most one input per tick on average, so a fast client gains nothing
          p.budget = Math.min(9, p.budget + 1); let n = 0;
          while (p.q.length && p.budget >= 1 && n < (p.q.length > 4 ? 2 : 1)) { const [s, v] = p.q.shift(); p.ack = s; p.budget--; n++; IW.step(p, v, this.w); }
        }
      }
    }
    after() {
      if (this.mode === 'public') { this.over = true; return; }
      this.ps = this.ps.filter(p => !p.gone); this.hunters = []; this.res = null; for (const p of this.ps) p.held = true; this.enter('room');
    }

    /* ----- bots ----- */
    think(p, hunter) {
      const t = this.t, w = this.w, nav = w.nav(), rnd = this.rnd;
      const a = p.ai || (p.ai = { path: null, k: 0, next: t + rnd() * 25, skill: 0.55 + rnd() * 0.45, brave: rnd(), hide: rnd(), mood: 'roam', px: p.x, pz: p.z, still: 0, target: -1, goal: -1, press: 0, pause: 0, wob: rnd() * 9, hot: new Map() });
      if (p.frozen) { a.path = null; a.press = 0; a.next = t + sec(0.3); return 0; }
      const dist = q => Math.hypot(q.x - p.x, q.z - p.z) + Math.abs(q.y - p.y) * 1.5;
      const foes = this.hunters.map(i => this.ps[i]);
      // act with a human delay when someone is in reach
      const near = this.ps.some(q => q !== p && !this.isHunter(q) && !(q.gone && !q.bot) && (hunter ? !q.frozen && q.shield <= t : q.frozen && !q.out) && Math.hypot(q.x - p.x, q.z - p.z) < R.REACH_SHOWN && Math.abs(q.y - p.y) < 1.8);
      if (near) { if (!a.press) a.press = t + sec(hunter ? 0.1 + rnd() * 0.2 / a.skill : 0.25 + rnd() * 0.5); else if (t >= a.press) { a.press = 0; this.act(p); } } else a.press = 0;

      if (t >= a.next) {
        a.next = t + sec(hunter ? 0.55 : 0.5) + rnd() * 10;
        const here = nav.at(p.x, p.z, p.y); let goal = -1, cost = null;
        if (hunter) {
          let best = null, bs = 1e9; const mate = foes.find(q => q !== p);
          for (const q of this.ps) {
            if (this.isHunter(q) || q.frozen || (q.gone && !q.bot) || q.shield > t + 20) continue; const d = dist(q), i = this.ps.indexOf(q);
            const seen = d < 7 || (d < 36 && w.sees(p, q)); if (seen) a.hot.set(i, t);
            if (!seen && t - (a.hot.get(i) || -999) > sec(2.2)) continue;
            let s = d + (i === a.target ? -5 : 0) + (mate && mate.ai && mate.ai.target === i ? 9 : 0); if (s < bs) { bs = s; best = q; }
          }
          if (best) { a.mood = 'chase'; a.target = this.ps.indexOf(best); const lead = Math.min(1, dist(best) / 9); goal = nav.at(best.x + Math.sin(best.yaw) * lead * 2.5, best.z + Math.cos(best.yaw) * lead * 2.5, best.y); }
          else {
            a.target = -1; if (a.mood !== 'roam' || !a.path || a.k >= a.path.length) {
              a.mood = 'roam'; const fz = this.ps.filter(q => q.frozen && !q.out);
              if (fz.length && rnd() < 0.3) { const f = fz[rnd() * fz.length | 0]; goal = nav.at(f.x + rnd() * 8 - 4, f.z + rnd() * 8 - 4, f.y); } else { // footsteps and tracks: often search roughly where somebody free is
                const fr = this.ps.filter(q => !q.frozen && !this.isHunter(q) && !(q.gone && !q.bot)), f = rnd() < 0.6 && fr.length ? fr[rnd() * fr.length | 0] : null, l = f || w.locs[rnd() * w.locs.length | 0], sp = f ? 16 : 6; goal = nav.at(l.x + (rnd() - 0.5) * sp, l.z + (rnd() - 0.5) * sp, l.y); }
            } else goal = a.goal;
          }
        } else {
          let threat = null, td = 1e9;
          for (const f of foes) { const d = dist(f); const front = (f.x - p.x) * Math.sin(p.yaw) + (f.z - p.z) * Math.cos(p.yaw) > 0; if (d < td && (d < CARE[0] || (d < (front ? CARE[1] + a.skill * CARE[2] : CARE[0] + a.skill * 2) && w.sees(p, f)))) { td = d; threat = f; } }
          if (threat && a.mood !== 'flee' && !a.saw) { a.saw = t + sec(CARE[3] * (1.4 - a.skill)); threat = null; a.next = a.saw; } else if (threat && t < a.saw) threat = null; else if (!threat && a.alarm < t) a.saw = 0; a.td = td;
          if (threat) { a.alarm = t + sec(1.6); a.from = threat; }
          const danger = foes.filter(f => dist(f) < 24);
          cost = danger.length ? n => { let c = 0; for (const f of danger) { const d = Math.hypot(nav.X[n] - f.x, nav.Z[n] - f.z); if (d < 8) c += (8 - d) * 0.9; } return c; } : null;
          let hurt = null, hd = 1e9; for (const q of this.ps) if (q.frozen && !q.out && q !== p && !(q.gone && !q.bot)) { const d = dist(q) + 6 * this.ps.filter(o => o !== p && o.bot && !o.frozen && o.ai && o.ai.save === this.ps.indexOf(q)).length, g = Math.min(...foes.map(f => Math.hypot(f.x - q.x, f.z - q.z))); if (g < 6 + (1 - a.brave) * 9 || t - (q.fz || 0) < sec(NOTICE[0] + (1 - a.brave) * NOTICE[1])) continue; if (d < hd) { hd = d; hurt = q; } }
          a.save = -1;
          if (a.alarm > t && a.from && !(hurt && hd < 5 && td > 5)) {
            a.mood = 'flee'; const f = a.from; let bs = -1e9;
            for (let k = 0; k < 16; k++) { const ang = rnd() * 6.28, r = 9 + rnd() * 15, n = nav.at(p.x + Math.sin(ang) * r, p.z + Math.cos(ang) * r, p.y); if (n < 0) continue; const x = nav.X[n], z = nav.Z[n]; let s = 0; for (const q of foes) s += Math.min(26, Math.hypot(x - q.x, z - q.z)); const dot = ((x - p.x) * (f.x - p.x) + (z - p.z) * (f.z - p.z)) / (Math.hypot(x - p.x, z - p.z) * Math.hypot(f.x - p.x, f.z - p.z) + 0.01); s -= dot * 9; if (!w.sees({ x, y: nav.Y[n], z }, f)) s += 6; if (n === a.goal) s += 5; if (s > bs) { bs = s; goal = n; } }
          } else if (hurt && hd < (a.brave > 0.68 ? 12 + a.brave * 26 : 4.5)) { a.mood = 'save'; a.save = this.ps.indexOf(hurt); goal = nav.at(hurt.x, hurt.z, hurt.y); }
          else if (a.mood !== 'roam' || !a.path || a.k >= a.path.length) {
            if (a.mood === 'roam' && !a.pause) a.pause = t + sec(a.hide > 0.55 ? 3 + rnd() * 7 : 0.4 + rnd() * 2);
            if (!a.pause || t > a.pause) { a.pause = 0; a.mood = 'roam'; const l = w.locs[rnd() * w.locs.length | 0]; goal = nav.at(l.x + rnd() * 9 - 4.5, l.z + rnd() * 9 - 4.5, l.y); }
          } else goal = a.goal;
        }
        if (goal >= 0 && (goal !== a.goal || !a.path || a.k >= a.path.length || cost)) { const path = nav.path(here, goal, cost); if (path) { a.path = path; a.k = Math.min(1, path.length - 1); a.goal = goal; } else a.goal = -1; }
      }
      // follow the path, cutting corners where the ground is open
      let v = 0;
      if (a.path && a.k < a.path.length) {
        const N = a.path; while (a.k < N.length && Math.hypot(nav.X[N[a.k]] - p.x, nav.Z[N[a.k]] - p.z) < 0.55 && Math.abs(nav.Y[N[a.k]] - p.y) < 1.3) a.k++;
        if (a.k < N.length) {
          if (!p.air && (t + (a.wob * 10 | 0)) % 4 === 0) for (let j = Math.min(N.length - 1, a.k + 5); j > a.k; j--) if (nav.straight(p.x, p.z, p.y, N[j])) { a.k = j; break; }
          const n = N[a.k], dx = nav.X[n] - p.x, dz = nav.Z[n] - p.z, want = Math.atan2(dx, dz); a.dir = want + (a.mood === 'chase' || a.mood === 'flee' ? 0 : Math.sin(t / 17 + a.wob) * 0.1);
          const close = a.mood === 'chase' && a.target >= 0 ? this.ps[a.target] : null;
          if (close && !close.frozen && Math.hypot(close.x - p.x, close.z - p.z) < 3.5 && Math.abs(close.y - p.y) < 0.6 && w.sees(p, close)) a.dir = Math.atan2(close.x - p.x, close.z - p.z);
          const run = a.mood === 'flee' ? a.td < CARE[4] && p.stam > (1 - a.skill) * 50 : a.mood === 'chase' ? p.stam > 5 : a.mood === 'save' ? p.stam > 45 : p.stam > 85 && a.brave > 0.6;
          let jump = nav.Y[n] - p.y > 0.5 && Math.hypot(dx, dz) < 1.7 && !p.air;
          if (!jump && a.mood === 'flee' && rnd() < 0.006) jump = true;
          v = IW.pack(a.dir, a.mood === 'roam' && a.hide > 0.7 ? 0.75 : 1, jump, run);
        }
      }
      if (v && t % 18 === 0) { if (Math.hypot(p.x - a.px, p.z - a.pz) < 0.5) { if (++a.still > 1) { a.path = null; a.goal = -1; a.next = t; a.still = 0; } v |= 2048; } else a.still = 0; a.px = p.x; a.pz = p.z; }
      return v;
    }

    /* ----- what everyone sees ----- */
    meta() {
      return { v: this.mv, ep: this.ep, id: this.id, mo: this.mode, cd: this.code, ph: this.phase, ow: this.owner, map: this.map, opt: this.opt, vt: this.phase === 'vote' ? this.ps.map(p => p.vote) : 0, hu: this.phase === 'queue' || this.phase === 'room' || this.phase === 'load' || this.phase === 'vote' ? [] : this.hunters, rn: this.round, res: this.res, rd: this.rd,
        r: this.ps.map(p => [p.uid || 0, p.name, p.lvl, p.cos.join('.'), p.gone ? 1 : 0]) };
    }
    snap() {
      const s = { t: this.t, l: Math.max(0, this.until - this.t), w: this.phase === 'queue' ? Math.max(0, this.wait) : 0, e: this.ev, p: [], c: this.ps.map(p => p.coins), h: this.ps.map(p => p.hits), a: {} };
      if (this.phase === 'ready' || this.phase === 'play' || this.phase === 'results') this.ps.forEach((p, i) => {
        const f = (p.frozen ? 1 : 0) | (p.moving && !p.frozen && !p.held ? 2 : 0) | (p.run ? 4 : 0) | (p.air ? 8 : 0) | (p.shield > this.t ? 16 : 0) | (p.gone && !p.bot ? 32 : 0) | (p.tired ? 64 : 0) | (p.held ? 128 : 0) | (p.out ? 256 : 0);
        s.p.push(Math.round(p.x * 100), Math.round(p.y * 100), Math.round(p.z * 100), Math.round((p.yaw % 6.2832 + 6.2832) % 6.2832 * 40), f);
        if (p.uid && !p.gone) s.a[i] = [p.ack, Math.round(p.vy * 100), Math.round(p.stam)];
      });
      return s;
    }
    // carry on a match from what the last host showed everyone (used when the host's device disappears)
    static restore(m, s, uid, o) {
      const g = new Sim({ mode: m.mo, code: m.cd, id: m.id, ...o }); Object.assign(g, { ep: m.ep + 1, mv: m.v + 1, t: s.t, until: s.t + s.l, phase: m.ph, map: m.map, opt: m.opt || [], hunters: [...(m.hu || [])], res: m.res, round: m.rn, owner: uid, wait: s.w || 0, ev: s.e.map(e => [...e]), evN: s.e.length ? s.e[s.e.length - 1][0] : 0 });
      g.ps = m.r.map((r, i) => { const p = g.body(IW.cleanName(r[1]) || 'Player', r[2], IW.cleanCos(String(r[3]).split('.').map(Number)), r[0] || null); p.vote = m.vt ? m.vt[i] : -1; p.gone = !!r[4]; if (p.gone && m.mo === 'public') p.bot = true; p.coins = s.c[i] || 0; p.hits = s.h?.[i] || 0; p.out = p.hits >= R.LIVES; const q = s.p.slice(i * 5, i * 5 + 5); if (q.length === 5) { const f = q[4]; Object.assign(p, { x: q[0] / 100, y: q[1] / 100, z: q[2] / 100, yaw: q[3] / 40, frozen: !!(f & 1), air: !!(f & 8), held: !!(f & 128), placed: true }); if (f & 16) p.shield = s.t + sec(1.5); } const a = s.a[i]; if (a) { p.ack = a[0]; p.stam = a[2]; } return p; });
      if (g.phase === 'wheel' && !g.hunters.length) g.phase = 'load';
      if (g.map && g.map !== 'random' && ['ready', 'play', 'results'].includes(g.phase)) g.w = IW.world(g.map);
      return g;
    }
  }
  IW.Sim = Sim; IW.LEN = LEN;
})();
