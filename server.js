// ICE WATER - dedicated server: static files, accounts, database, matchmaking, private rooms and every match.
// Clients send only intentions (direction, jump, sprint, "act", votes). Positions, freezes, rescues, coins and
// purchases are decided here, with the same Sim the browser uses.
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto'); const { WebSocketServer } = require('ws'); const { DatabaseSync } = require('node:sqlite');
const PUB = path.join(__dirname, 'public'); for (const f of ['data', 'world', 'sim']) require(path.join(PUB, f + '.js')); const IW = globalThis.IW;
const PORT = +process.env.PORT || 3000, DB = process.env.DB || path.join(__dirname, 'icewater.db'), WAIT = +(process.env.BOT_WAIT ?? 3), APP = 'https://icewater.app.local', PROXY = process.env.TRUST_PROXY === '1';

/* ---------- database ---------- */
const db = new DatabaseSync(DB);
db.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS players(id TEXT PRIMARY KEY, key TEXT UNIQUE NOT NULL, name TEXT NOT NULL, pass TEXT NOT NULL, coins INTEGER NOT NULL DEFAULT 0 CHECK(coins>=0), earned INTEGER NOT NULL DEFAULT 0, cos TEXT NOT NULL DEFAULT '[1,0,0,0,0,0,0,0,0]', matches INTEGER NOT NULL DEFAULT 0, wins INTEGER NOT NULL DEFAULT 0, freezes INTEGER NOT NULL DEFAULT 0, rescues INTEGER NOT NULL DEFAULT 0, made INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, player TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE, made INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS owned(player TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE, item INTEGER NOT NULL, bought INTEGER NOT NULL, PRIMARY KEY(player,item));
CREATE TABLE IF NOT EXISTS friends(a TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE, b TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE, ok INTEGER NOT NULL DEFAULT 0, made INTEGER NOT NULL, PRIMARY KEY(a,b));
CREATE INDEX IF NOT EXISTS friends_b ON friends(b);
CREATE TABLE IF NOT EXISTS coinlog(n INTEGER PRIMARY KEY, player TEXT NOT NULL, amount INTEGER NOT NULL, reason TEXT NOT NULL, at INTEGER NOT NULL);`);
// "key" is the username in lower case and is UNIQUE, so two people can never hold the same name
const q = { byTok: db.prepare('SELECT p.* FROM players p JOIN sessions s ON s.player=p.id WHERE s.token=?'), byId: db.prepare('SELECT * FROM players WHERE id=?'), byKey: db.prepare('SELECT * FROM players WHERE key=?'), add: db.prepare('INSERT INTO players(id,key,name,pass,made) VALUES(?,?,?,?,?)'), items: db.prepare('SELECT item FROM owned WHERE player=?'), own: db.prepare('SELECT 1 FROM owned WHERE player=? AND item=?'), give: db.prepare('INSERT INTO owned VALUES(?,?,?)'), pay: db.prepare('UPDATE players SET coins=coins+?, earned=earned+? WHERE id=?'), spend: db.prepare('UPDATE players SET coins=coins-? WHERE id=? AND coins>=?'), log: db.prepare('INSERT INTO coinlog(player,amount,reason,at) VALUES(?,?,?,?)'), cos: db.prepare('UPDATE players SET cos=? WHERE id=?'), name: db.prepare('UPDATE players SET key=?, name=? WHERE id=?'), fall: db.prepare('SELECT p.id, p.name, f.a, f.ok FROM friends f JOIN players p ON p.id = CASE WHEN f.a=?1 THEN f.b ELSE f.a END WHERE f.a=?1 OR f.b=?1 LIMIT 300'), fget: db.prepare('SELECT * FROM friends WHERE (a=?1 AND b=?2) OR (a=?2 AND b=?1)'), fadd: db.prepare('INSERT INTO friends VALUES(?,?,0,?)'), fok: db.prepare('UPDATE friends SET ok=1 WHERE a=? AND b=? AND ok=0'), fdel: db.prepare('DELETE FROM friends WHERE (a=?1 AND b=?2) OR (a=?2 AND b=?1)'), tok: db.prepare('INSERT INTO sessions VALUES(?,?,?)'), out: db.prepare('DELETE FROM sessions WHERE token=?'), stat: db.prepare('UPDATE players SET matches=matches+1, wins=wins+?, freezes=freezes+?, rescues=rescues+? WHERE id=?') };
db.prepare('DELETE FROM sessions WHERE made<?').run(Date.now() - 180 * 864e5);
const tx = fn => { db.exec('BEGIN IMMEDIATE'); try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; } };
const sha = s => crypto.createHash('sha256').update(s).digest('hex'), newTok = () => crypto.randomBytes(32).toString('base64url');
const hash = p => new Promise((ok, no) => { const s = crypto.randomBytes(16); crypto.scrypt(p, s, 64, (e, k) => e ? no(e) : ok(s.toString('hex') + ':' + k.toString('hex'))); });
const check = (p, h) => new Promise(ok => { const [s, k] = (h || '00:00').split(':'); crypto.scrypt(p, Buffer.from(s, 'hex'), 64, (e, r) => ok(!e && Buffer.from(k, 'hex').length === 64 && crypto.timingSafeEqual(r, Buffer.from(k, 'hex')))); });
const pub = a => ({ id: a.id, name: a.name, coins: a.coins, earned: a.earned, owned: q.items.all(a.id).map(r => r.item), cos: JSON.parse(a.cos), st: { m: a.matches, w: a.wins, f: a.freezes, r: a.rescues } });

/* ---------- web ---------- */
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.jpg': 'image/jpeg', '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2', '.apk': 'application/vnd.android.package-archive' }, PAGES = { '/': '/site.html', '/play': '/index.html', '/index.html': '/index.html' }, FONT = /https:\/\/fonts\.googleapis\.com[^"]+/;
const server = http.createServer((req, res) => {
  let f; try { f = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { res.writeHead(400).end(); return; } if (f === '/health') { res.end(JSON.stringify({ ok: true, players: clients.size, matches: games.size })); return; } f = PAGES[f] || f; const p = path.join(PUB, path.normalize(f)); if (!p.startsWith(PUB + path.sep) || !TYPES[path.extname(p)]) { res.writeHead(404).end(); return; }
  fs.readFile(p, (e, d) => { if (e) { res.writeHead(404).end(); return; } const page = f.endsWith('.html'); if (page) d = Buffer.from(d.toString().replace('<!--SERVER-->', '<script>window.ICE_SERVER=true</script>').replace(FONT, 'font.css')); res.writeHead(200, { 'content-type': TYPES[path.extname(p)], 'x-content-type-options': 'nosniff', 'cache-control': page ? 'no-cache' : 'public, max-age=300' }); res.end(d); });
});

/* ---------- matches ---------- */
const games = new Set(), rooms = new Map(), clients = new Map(); const ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', newCode = () => { let c; do c = Array.from({ length: 6 }, () => ABC[crypto.randomInt(ABC.length)]).join(''); while (rooms.has(c)); return c; };
const send = (c, m) => { if (c && c.ws.readyState === 1 && c.ws.bufferedAmount < 262144) c.ws.send(typeof m === 'string' ? m : JSON.stringify(m)); };
const refresh = (id, note) => { const c = clients.get(id), a = q.byId.get(id); if (c && a) send(c, { t: 'me', p: pub(a), note }); };
const rand = () => crypto.randomInt(2 ** 32) / 2 ** 32;
function newGame(mode, code) {
  const g = { sim: null, mv: -1, done: null }; g.sim = new IW.Sim({ mode, code, wait: WAIT, fast: process.env.FAST === '1', rnd: rand, onCoins: (id, n, why) => { tx(() => { q.pay.run(n, n, id); q.log.run(id, n, why, Date.now()); }); g.pay ||= new Set(); g.pay.add(id); } });
  games.add(g); if (code) rooms.set(code, g); return g;
}
function enter(c, g) { const a = q.byId.get(c.id); if (!g.sim.join(c.id, { n: a.name, l: IW.level(a.earned), c: JSON.parse(a.cos) })) return false; c.game = g; send(c, { t: 'm', m: g.sim.meta() }); told(c.id); return true; }
function exit(c) { const g = c.game; c.game = null; if (g) { g.sim.leave(c.id); told(c.id); } }

/* ---------- friends and parties ---------- */
const parties = new Map(), invites = new Map(); // player id -> party {l: leader, m: [ids]}; 'from>to' -> expiry
const status = id => { const c = clients.get(id); return !c ? 'off' : c.game ? 'match' : 'online'; };
const nameOf = id => q.byId.get(id)?.name || '';
const social = id => { const c = clients.get(id); if (!c) return; const f = [], r = [], o = []; for (const x of q.fall.all(id)) (x.ok ? f : x.a === id ? o : r).push({ id: x.id, n: x.name, ...(x.ok ? { s: status(x.id) } : {}) }); const p = parties.get(id); send(c, { t: 'fr', f, r, o, p: p ? { l: p.l, m: p.m.map(i => [i, nameOf(i)]) } : null }); };
const told = id => { for (const x of q.fall.all(id)) if (x.ok) social(x.id); }; // tell friends that this player's status changed
const partyLeave = id => { const p = parties.get(id); if (!p) return; parties.delete(id); p.m = p.m.filter(i => i !== id); if (p.l === id) p.l = p.m[0]; if (p.m.length < 2) { for (const i of p.m) parties.delete(i); } social(id); for (const i of p.m) social(i); };
const people = g => g.sim.ps.filter(p => p.uid && !p.gone).map(p => clients.get(p.uid)).filter(c => c && c.game === g);
let last = performance.now(), acc = 0, odd = 0;
setInterval(() => {
  const now = performance.now(); acc = Math.min(acc + (now - last) * IW.RULES.TICK / 1000, 10); last = now; let n = 0; while (acc >= 1) { acc--; n++; odd++;
    for (const g of games) { try { g.sim.tick(); } catch (e) { console.error('match stopped', e); g.sim.over = true; }
      const s = g.sim; if (s.phase === 'results' && g.done !== s.round + s.id) { g.done = s.round + s.id; s.ps.forEach((p, i) => { if (p.uid && !p.gone) q.stat.run((s.hunters.includes(i) === (s.res.w === 'hunters')) ? 1 : 0, p.fr, p.re, p.uid); }); }
      if (s.over) { for (const c of people(g)) { c.game = null; send(c, { t: 'end' }); told(c.id); } games.delete(g); if (s.code) rooms.delete(s.code); } } }
  if (!n) return; for (const g of games) { const s = g.sim, to = people(g); if (g.mv !== s.mv) { g.mv = s.mv; const m = JSON.stringify({ t: 'm', m: s.meta() }); for (const c of to) send(c, m); } if (odd % 2 === 0 || n > 1) { const m = JSON.stringify({ t: 's', s: s.snap() }); for (const c of to) send(c, m); } if (g.pay) { for (const id of g.pay) refresh(id); g.pay = null; } }
}, 15);

/* ---------- connections ---------- */
const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 2048, perMessageDeflate: false, verifyClient: ({ origin, req }) => { if (origin === APP) return true; try { return !origin || new URL(origin).host === req.headers.host; } catch { return false; } } });
const tries = new Map(); setInterval(() => tries.clear(), 600000).unref(); const tooMany = ip => { const n = (tries.get(ip) || 0) + 1; tries.set(ip, n); return n > 20; }; const session = id => { const t = newTok(); q.tok.run(sha(t), id, Date.now()); return t; };
wss.on('connection', (ws, req) => {
  const ip = (PROXY && String(req.headers['x-real-ip'] || req.headers['x-forwarded-for'] || '').split(',').pop().trim()) || req.socket.remoteAddress; let c = { ws, id: null, game: null }, tokens = 90, at = performance.now(), busy = false, tok = ''; ws.live = true; ws.on('pong', () => ws.live = true); ws.on('error', () => { });
  const asAccount = (a, token, note) => { const old = clients.get(a.id); if (old && old !== c) { c.game = old.game; old.game = null; old.id = null; old.ws.close(4000, 'opened elsewhere'); } c.id = a.id; clients.set(a.id, c); send(c, { t: 'me', p: pub(a), token, note }); if (!c.game) for (const g of games) if (g.sim.ps.some(p => p.uid === a.id && p.gone) && g.sim.mode !== 'private' && g.sim.phase !== 'results') { enter(c, g); break; } if (c.game) { c.game.sim.join(c.id); send(c, { t: 'm', m: c.game.sim.meta() }); } social(c.id); told(c.id); };
  ws.on('message', async raw => {
    const now = performance.now(); tokens = Math.min(90, tokens + (now - at) * 0.06); at = now; if (--tokens < 0) { ws.close(1008, 'too many messages'); return; }
    let m; try { m = JSON.parse(raw); } catch { return; } if (!m || typeof m !== 'object') return; const reply = e => send(c, { t: 'r', e: e || '' });
    try {
      if (m.t === 'hello' && !c.id) { const a = typeof m.token === 'string' && m.token ? q.byTok.get(sha(m.token)) : null; if (!a) return send(c, { t: 'auth' }); tok = m.token; return asAccount(a); }
      if ((m.t === 'register' || m.t === 'login') && !c.id) {
        if (busy) return; if (tooMany(m.t + ip)) return reply('Too many tries. Wait a few minutes.'); const name = IW.cleanName(m.name), key = IW.nameKey(name), pass = String(m.pass || ''); if ([...name].length < 3) return reply('Use at least 3 letters or numbers for your username.'); if (pass.length < 8 || pass.length > 200) return reply('Use a password of 8 or more characters.'); busy = true;
        try { let a = q.byKey.get(key);
          if (m.t === 'register') { if (a) return reply('That username is taken.'); const h = await hash(pass); try { const id = 'u' + crypto.randomBytes(8).toString('hex'); q.add.run(id, key, name, h, Date.now()); a = q.byId.get(id); } catch { return reply('That username is taken.'); } }
          else if (!(await check(pass, a?.pass)) || !a) return reply('That username and password do not match.');
          if (ws.readyState !== 1) return; tok = session(a.id); reply(); asAccount(q.byId.get(a.id), tok); } finally { busy = false; } return;
      }
      if (!c.id) return; const g = c.game; if (m.t === 'social') return social(c.id);
      if (m.t === 'in') { if (g) g.sim.msg(c.id, { i: m.i, a: m.a, v: m.v, h: m.h }); return; }
      if (m.t === 'leave') return exit(c);
      if (m.t === 'play') {
        const p = parties.get(c.id); if (p && p.l !== c.id) return reply('Only ' + nameOf(p.l) + ' can start the match.');
        const team = (p ? p.m : [c.id]).map(i => clients.get(i)).filter(x => x && (x === c || !x.game || x.game.sim.phase === 'results')); for (const x of team) exit(x);
        const g2 = [...games].find(x => x.sim.mode === 'public' && x.sim.phase === 'queue' && x.sim.humans().length + team.length <= 20) || newGame('public'); for (const x of team) enter(x, g2); return reply();
      }
      if (m.t === 'fadd') { if (tooMany('f' + c.id)) return reply('Too many requests. Wait a few minutes.'); const a = q.byKey.get(IW.nameKey(String(m.name || ''))); if (!a) return reply('No player has that username.'); if (a.id === c.id) return reply('That is you.'); const has = q.fget.get(c.id, a.id); if (has?.ok) return reply('You are already friends.'); if (q.fall.all(c.id).length >= 200) return reply('Your friends list is full.'); if (!has) q.fadd.run(c.id, a.id, Date.now()); else if (has.b === c.id) q.fok.run(a.id, c.id); reply(); social(c.id); return social(a.id); }
      const other = typeof m.id === 'string' ? m.id : '';
      if (m.t === 'fok') { if (q.fok.run(other, c.id).changes) { social(c.id); social(other); } return; }
      if (m.t === 'fno') { if (q.fdel.run(c.id, other).changes) { social(c.id); social(other); } return; }
      if (m.t === 'finv') {
        const p = parties.get(c.id), to = clients.get(other); if (!q.fget.get(c.id, other)?.ok) return reply('You can only invite friends.'); if (p && p.l !== c.id) return reply('Only the party leader can invite.'); if (!to) return reply('That friend is offline.'); if (to.game) return reply('That friend is in a match.'); if (p && p.m.length >= 20) return reply('Your party is full.');
        const k = c.id + '>' + other; if ((invites.get(k) || 0) - Date.now() > 55000) return reply('Invite already sent.'); invites.set(k, Date.now() + 60000); send(to, { t: 'inv', id: c.id, n: nameOf(c.id) }); return reply();
      }
      if (m.t === 'pjoin') {
        const k = other + '>' + c.id, host = clients.get(other); if (!host || !((invites.get(k) || 0) > Date.now())) return reply('That invite has ended.'); invites.delete(k); let p = parties.get(other); if (p && p.m.length >= 20) return reply('That party is full.'); if (p !== parties.get(c.id) || !p) partyLeave(c.id); p = parties.get(other); if (!p) parties.set(other, p = { l: other, m: [other] }); if (!p.m.includes(c.id)) p.m.push(c.id); parties.set(c.id, p); reply(); for (const i of p.m) social(i);
        const g2 = clients.get(p.l)?.game; if (g2 && g2 !== g && g2.sim.mode === 'public' && g2.sim.phase === 'queue') { exit(c); enter(c, g2); } return;
      }
      if (m.t === 'pleave') return partyLeave(c.id);
      if (m.t === 'create') { exit(c); enter(c, newGame('private', newCode())); return reply(); }
      if (m.t === 'join') { if (tooMany('j' + ip)) return reply('Too many tries. Wait a few minutes.'); const r = rooms.get(String(m.code || '').toUpperCase()); if (!r) return reply('No room has that code. Check it with your friend.'); if (r !== g) { exit(c); if (!enter(c, r)) return reply(r.sim.ps.length >= 20 ? 'That room is full.' : 'A match is running there. Try again when it ends.'); } return reply(); }
      if (m.t === 'name') { const n = IW.cleanName(m.name); if ([...n].length < 3) return reply('Use at least 3 letters or numbers.'); const has = q.byKey.get(IW.nameKey(n)); if (has && has.id !== c.id) return reply('That username is taken.'); q.name.run(IW.nameKey(n), n, c.id); reply(); return refresh(c.id); }
      if (m.t === 'buy') { const it = Number.isInteger(m.id) && IW.ITEMS[m.id]; if (!it || q.own.get(c.id, it.id)) return; const ok = tx(() => { if (!q.spend.run(it.price, c.id, it.price).changes) return false; q.give.run(c.id, it.id, Date.now()); q.log.run(c.id, -it.price, 'buy ' + it.id, Date.now()); const cos = JSON.parse(q.byId.get(c.id).cos); cos[IW.SLOT[it.cat]] = it.id; q.cos.run(JSON.stringify(cos), c.id); return true; }); return refresh(c.id, ok ? 'You got: ' + it.name : 'Not enough coins'); }
      if (m.t === 'wear') { const own = new Set(q.items.all(c.id).map(r => r.item)), cos = IW.cleanCos(m.cos).map((v, i) => i && !own.has(v) ? 0 : v); q.cos.run(JSON.stringify(cos), c.id); return refresh(c.id); }
      if (m.t === 'logout') { const id = c.id; exit(c); partyLeave(id); if (tok) q.out.run(sha(tok)); clients.delete(id); told(id); c.id = null; return send(c, { t: 'auth' }); }
    } catch (e) { console.error(e); reply('Something went wrong. Try again.'); }
  });
  ws.on('close', () => { if (c.id && clients.get(c.id) === c) { const id = c.id; clients.delete(id); exit(c); told(id); setTimeout(() => { if (!clients.has(id)) partyLeave(id); }, 25000).unref(); } });
});
setInterval(() => { const n = Date.now(); for (const [k, t] of invites) if (t < n) invites.delete(k); }, 60000).unref();
setInterval(() => { for (const ws of wss.clients) { if (!ws.live) { ws.terminate(); continue; } ws.live = false; ws.ping(); } }, 15000).unref();
server.listen(PORT, () => console.log('ICE WATER is running on http://localhost:' + server.address().port));
process.on('SIGTERM', () => { server.close(); db.close(); process.exit(0); });
