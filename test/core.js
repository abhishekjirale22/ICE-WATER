// Checks maps (reachability, borders) and plays full bot matches. Run: npm test
const path = require('path'); for (const f of ['data', 'world', 'sim']) require(path.join(__dirname, '../public', f + '.js'));
const IW = globalThis.IW; let bad = 0; const fail = m => { bad++; console.log('  FAIL', m); };
for (const M of IW.MAPS) {
  const t0 = Date.now(), w = IW.world(M.id), nav = w.nav(); console.log(M.name, 'colliders', w.cols.length, 'walkable points', nav.N, 'locations', w.locs.length, (Date.now() - t0) + 'ms');
  const hub = nav.at(w.locs[0].x, w.locs[0].z, w.locs[0].y);
  for (const l of w.locs) { const n = nav.at(l.x, l.z, l.y); const d = n < 0 ? 99 : Math.hypot(nav.X[n] - l.x, nav.Z[n] - l.z) + Math.abs(nav.Y[n] - l.y); if (d > 2.5) fail(`${l.name}: nearest walkable point is ${d.toFixed(1)} m away`); else if (!nav.path(hub, n) || !nav.path(n, hub)) fail(`${l.name}: no way in or out`); }
  // one-way traps
  const rev = Array.from({ length: nav.N }, () => []); nav.E.forEach((e, i) => { for (let k = 0; k < e.length; k += 2) rev[e[k]].push(i); });
  const seen = new Uint8Array(nav.N), q = [hub]; seen[hub] = 1; while (q.length) for (const i of rev[q.pop()]) if (!seen[i]) { seen[i] = 1; q.push(i); }
  const trap = nav.N - seen.reduce((a, b) => a + b, 0); if (trap) { const i = seen.indexOf(0); fail(`${trap} trap points, e.g. ${nav.X[i]},${nav.Y[i].toFixed(1)},${nav.Z[i]}`); }
  let mx = 0, my = 0; for (let i = 0; i < nav.N; i++) { mx = Math.max(mx, Math.abs(nav.X[i]), Math.abs(nav.Z[i])); my = Math.max(my, nav.Y[i]); }
  // random jumping sprinters must stay inside
  const rnd = IW.rng(5); let out = 0, sunk = 0;
  for (let k = 0; k < 60; k++) { const i = rnd() * nav.N | 0, p = { x: nav.X[i], y: nav.Y[i], z: nav.Z[i], vy: 0, stam: 100 }; let dir = rnd() * 6.28; for (let t = 0; t < 1500; t++) { if (rnd() < 0.02) dir = rnd() * 6.28; p.stam = 100; IW.step(p, IW.pack(dir, 1, rnd() < 0.3, 1), w); if (Math.abs(p.x) > w.half || Math.abs(p.z) > w.half) out++; if (p.y < -0.01 || p.y > 20) sunk++; } }
  if (out || sunk) fail(`escaped ${out}, bad height ${sunk}`); console.log('  highest walkable', my.toFixed(1), 'furthest', mx, 'of', w.half);
}
const N = +process.argv[2] || 3; const tally = {}; let slow = 0;
for (const M of IW.MAPS) for (let g = 0; g < N; g++) {
  const rnd = IW.rng(100 + g * 7 + M.id.length), s = new IW.Sim({ mode: 'public', fast: true, wait: 0, rnd }); s.join('me', { n: 'Tester' }); s.ps[0].bot = true;
  const pick = s.tick.bind(s); let ticks = 0, froze = 0; const t0 = process.hrtime.bigint(); let worst = 0;
  while (s.phase !== 'results' && ticks++ < 9000) { if (s.phase === 'load') s.map = M.id; const a = process.hrtime.bigint(); pick(); if (s.phase === 'play') worst = Math.max(worst, Number(process.hrtime.bigint() - a) / 1e6); }
  const ms = Number(process.hrtime.bigint() - t0) / 1e6; if (s.phase !== 'results') { fail('match did not finish'); continue; }
  const f = s.ps.reduce((a, p) => a + p.fr, 0), r = s.ps.reduce((a, p) => a + p.re, 0); (tally[M.id] ||= []).push(`${s.res.w === 'hunters' ? 'H' : 'S'}${s.res.left}s f${f} r${r}`); slow = Math.max(slow, ms / ticks);
  if (s.ps.some(p => p.hits > 3 || p.out !== (p.hits === 3) || (p.out && !p.frozen))) fail('lives'); if (s.ps.length !== 20 || s.hunters.length !== 2) fail('wrong player count');
  s.ps.forEach((p, i) => { const h = s.hunters.includes(i), want = p.fr * 5 + p.re * 5 + (h ? (s.res.w === 'hunters' ? 100 : 0) : (s.res.w === 'seekers' ? 50 : 0)); if (p.coins !== want) fail('coins ' + p.coins + ' != ' + want); });
  const b = JSON.stringify({ m: s.meta(), s: s.snap() }).length; if (b > 3300) fail('state too big: ' + b); if (!g) console.log(M.id, 'state bytes', b, 'worst tick', worst.toFixed(1) + 'ms');
}
console.log(tally, 'mean tick', slow.toFixed(2) + 'ms');
// private match rules
{ const s = new IW.Sim({ mode: 'private', code: 'ABC234', fast: true }); s.join('a', { n: 'A' }); s.join('b', { n: 'B' }); s.msg('a', { h: { map: 'school', go: 1 } }); if (s.phase !== 'room') fail('started with two'); s.join('c', { n: 'C' }); s.msg('b', { h: { map: 'city', go: 1 } }); if (s.phase !== 'room') fail('non-host started'); s.msg('a', { h: { map: 'school', go: 1 } }); if (s.phase !== 'load' || s.map !== 'school') fail('host could not start'); for (let i = 0; i < 400 && s.phase !== 'play'; i++) s.tick(); if (s.ps.some(p => p.bot)) fail('bot in private match'); if (s.hunters.length !== 1) fail('hunters in small match'); if (s.join('d', {})) fail('joined mid-match');
  const R2 = IW.Sim.restore(s.meta(), s.snap(), 'b'); for (let i = 0; i < 30; i++) R2.tick(); if (R2.phase !== 'play' || R2.ps.length !== 3) fail('restore'); s.ps.forEach((p, i) => { if (!s.hunters.includes(i)) s.leave(p.uid); }); s.tick(); if (s.res?.w !== 'hunters') fail('all seekers left'); }
console.log(bad ? bad + ' FAILED' : 'ALL PASSED'); process.exit(bad ? 1 : 0);
