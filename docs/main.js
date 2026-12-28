// ICE WATER - the client: profile, screens, shop, camera, controls, prediction and drawing.
(() => {
  const IW = globalThis.IW, R = IW.RULES, G = IW.gfx, A = IW.audio, T = THREE, $ = id => document.getElementById(id), Q = R.TICK;
  const el = (tag, o = {}, ...kids) => { const e = document.createElement(tag); for (const k in o) k === 'class' ? e.className = o[k] : k in e ? e[k] = o[k] : e.setAttribute(k, o[k]); e.append(...kids); return e; };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), touch = matchMedia('(pointer:coarse)').matches;
  const mapOf = id => IW.MAPS.find(m => m.id === id) || IW.MAPS[0], coin = () => el('span', { class: 'coin' });

  /* ---------- players: every login has its own name, coins, items and level ---------- */
  const fresh = () => ({ name: '', coins: 0, earned: 0, owned: [], cos: [1, 0, 0, 0, 0, 0, 0, 0, 0], st: { m: 0, w: 0, f: 0, r: 0 }, fr: [], no: [], t: 0 });
  const tidy = p => { const d = fresh(), n = v => Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0; if (!p || typeof p !== 'object') return d; const owned = [...new Set(Array.isArray(p.owned) ? p.owned.filter(i => IW.ITEMS[i]) : [])]; return { name: IW.cleanName(p.name), coins: n(p.coins), earned: n(p.earned), owned, cos: IW.cleanCos(p.cos).map((v, i) => i && !owned.includes(v) ? 0 : v), st: { m: n(p.st?.m), w: n(p.st?.w), f: n(p.st?.f), r: n(p.st?.r) }, fr: (Array.isArray(p.fr) ? p.fr : []).filter(f => f && typeof f.id === 'string').slice(0, 60).map(f => ({ id: f.id, n: IW.cleanName(f.n) || 'Player', ok: f.ok ? 1 : 0 })), no: (Array.isArray(p.no) ? p.no : []).filter(i => typeof i === 'string').slice(-100), t: n(p.t) }; };
  const disk = { get: k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { } }, del: k => { try { localStorage.removeItem(k); } catch { } } };
  const hex = s => [...new TextEncoder().encode(s)].map(b => b.toString(16).padStart(2, '0')).join('');
  let me = fresh(), pid = '', cfg = { music: 1, sfx: 1, sens: 1, low: 0, cam: 0, ...(disk.get('icewater.cfg') || {}) }, cloud = null, names = null, myId = '', sid = '', saveT = 0, saving = false, again = false;
  const gid = () => myId || sid; // on claude.ai the Claude account, elsewhere a random id kept with the player on this device
  const push = async () => { if (!cloud) return; if (saving) { again = true; return; } saving = true; try { await cloud.set(JSON.parse(JSON.stringify(me))); } catch (e) { console.warn('cloud save', e?.code || e); } saving = false; if (again) { again = false; push(); } };
  const save = () => { if (net.server || !pid) return; me.t = Date.now(); disk.set('icewater.p.' + pid, me); clearTimeout(saveT); saveT = setTimeout(push, 700); };
  // the first version kept one shared record per browser; it goes to the first player who opens this one, then disappears
  const oldRecord = () => { const o = disk.get('icewater.profile'); disk.del('icewater.profile'); return o ? tidy(o) : null; };
  const cloudOpen = async () => { // on claude.ai the Claude account is the login, so nobody can share or see another player's record
    const wait = (p, ms) => Promise.race([p, new Promise(r => setTimeout(() => r(null), ms))]);
    try { const [db, user] = await wait(Promise.all([claude.use('db'), claude.use('user')]), 9000) || []; const id = await user?.id(); if (!id) return false; myId = id; pid = 'c.' + id; const here = disk.get('icewater.p.' + pid); me = here ? tidy(here) : fresh(); if (!db) return true; const doc = db.doc('data/users/' + id + '/profile'), s = await wait(doc.get(), 9000); if (!s || (!s.exists && s.metadata?.fromCache)) return true; if (s.exists) { const c = tidy(s.data()); if (!here || c.earned > me.earned || (c.earned === me.earned && c.t > me.t)) me = c; disk.del('icewater.profile'); } else if (!here) me = oldRecord() || me; cloud = doc; names = n => db.doc('names/' + hex(n)); if (me.name) { const c = await wait(names(IW.nameKey(me.name)).get(), 6000); if (c && !(c.exists && c.data().by === id) && await claimName(me.name)) me.name = ''; } save(); return true; } catch (e) { console.warn('cloud profile', e?.code || e); return !!pid; } };
  // returns '' when the name is ours, or the reason it is not
  const claimName = async n => {
    const k = IW.nameKey(n), old = me.name ? IW.nameKey(me.name) : ''; if (!names) return ''; const doc = names(k);
    try { const l = await doc.acquire({ holder: myId, ttlMs: 5000 }); if (!l.acquired) return 'That username is taken.'; const s = await doc.get(); if (s.exists && s.data().by && s.data().by !== myId) return 'That username is taken.'; await doc.set({ by: myId, n }); if (old && old !== k) names(old).get().then(o => { if (o.exists && o.data().by === myId) return names(old).delete(); }).catch(() => { }); return ''; }
    catch (e) { if (e?.code !== 'invalid_argument') return 'Could not check that name. Try again.'; try { const s = await doc.get(); return s.exists && s.data().by && s.data().by !== myId ? 'That username is taken.' : ''; } catch { return ''; } } };
  const earn = n => { const a = IW.level(me.earned); me.coins += n; me.earned += n; if (IW.level(me.earned) > a) { A.play('level'); toast('Level ' + IW.level(me.earned) + '!'); } save(); redraw(); };

  /* ---------- small helpers ---------- */
  let toastT; const toast = s => { $('toast').textContent = s; $('toast').classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => $('toast').classList.remove('on'), 2600); };
  let screen = 'boot'; const show = id => { if (screen === id) return; $(screen)?.classList.remove('on'); $(id)?.classList.add('on'); screen = id; layout(); };
  const icon = { ice: '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round"><path d="M12 2v20M3.3 7l17.4 10M20.7 7 3.3 17M9 3.5l3 2.5 3-2.5M9 20.5l3-2.5 3 2.5M3.5 10.500l3.700-1.200L6.400 5.5M20.500 13.500l-3.700 1.200.8 3.800M20.500 10.500l-3.700-1.200.8-3.800M3.500 13.500l3.700 1.200-.8 3.800"/></svg>', water: '<svg viewBox="0 0 24 24" fill="#fff"><path d="M12 2c4 5.5 7 8.800 7 12.500a7 7 0 0 1-14 0C5 10.800 8 7.5 12 2z"/></svg>' };
  const dialog = (...kids) => { $('dlgP').replaceChildren(...kids); $('dlg').classList.add('on'); }, close = () => $('dlg').classList.remove('on');
  $('dlg').addEventListener('click', e => { if (e.target === $('dlg')) close(); });
  const redraw = () => { const l = IW.level(me.earned), a = IW.levelNeed(l), b = IW.levelNeed(l + 1); $('nm').textContent = me.name || 'New player'; $('lvl').textContent = l; $('xp').style.width = (me.earned - a) / (b - a) * 100 + '%'; $('bal').textContent = $('bal2').textContent = me.coins.toLocaleString(); if (doll && screen !== 'store' && doll.cos.join() !== me.cos.join()) doll.wear(me.cos); };

  /* ---------- renderer ---------- */
  let gl; try { gl = new T.WebGLRenderer({ canvas: $('gl'), antialias: true, powerPreference: 'high-performance' }); } catch { $('bootMsg').textContent = 'This device could not start 3D graphics. Try another browser.'; return; }
  gl.shadowMap.enabled = !cfg.low; gl.shadowMap.type = T.PCFShadowMap; let pr = Math.min(devicePixelRatio || 1, cfg.low ? 1 : 1.75);
  const cam = new T.PerspectiveCamera(58, 1, 0.1, 420); let W = 1, H = 1;
  function layout() {
    W = innerWidth; H = innerHeight; gl.setPixelRatio(pr); gl.setSize(W, H, false); cam.aspect = W / H; const tall = W < H, store = screen === 'store';
    if (view || !['lobby', 'store', 'boot', 'private', 'mm', 'login', 'social'].includes(screen)) { cam.fov = tall ? 68 : 58; cam.clearViewOffset(); } else { cam.fov = tall ? 40 : 32; const ox = tall ? 0 : store ? -W * 0.27 : -W * 0.2, oy = tall ? (store ? H * 0.27 : H * 0.02) : 0; cam.setViewOffset(W, H, ox, oy, W, H); } cam.updateProjectionMatrix();
  }
  addEventListener('resize', layout);

  /* ---------- lobby ---------- */
  let lob, doll, lparts, lsnow, spin = 0.35, spinV = 0, demo = '', wave = 3;
  const makeLobby = () => { lob = G.lobby(); doll = new G.Char(me.cos, { shadow: true }); doll.o.position.y = 0.1; lob.scene.add(doll.o); lparts = new G.Parts(400); lsnow = G.snow(700, 26); lob.scene.add(lparts.o, lsnow); };
  const drawLobby = (dt, t) => {
    const tall = W < H, store = screen === 'store', d = store ? (tall ? 7.2 : 6.6) : tall ? 8.6 : 7.4; cam.position.set(Math.sin(t * 0.13) * 0.35, 1.75 + Math.sin(t * 0.2) * 0.08, d); cam.lookAt(0, tall ? 1.05 : 1.12, 0);
    spinV *= Math.exp(-dt * 4); spin += spinV * dt; doll.o.rotation.y = spin; wave -= dt; if (wave < -9) wave = 2.4; const run = demo === 'trail'; doll.tick(dt, { speed: run ? 4 : 0, demo: run, pose: wave > 0 && !store ? 'wave' : '' }, lparts); lparts.tick(dt, H * pr); lsnow.tick(t, cam, H * pr); gl.render(lob.scene, cam);
  };

  /* ---------- shop and inventory ---------- */
  let tab = 'hat', kind = 'shop', sel = 0; const pics = new Map(), queue = [];
  const pic = it => { let c = pics.get(it.id); if (!c) { c = el('canvas', { width: 156, height: 156 }); pics.set(it.id, c); queue.push([it, c]); } return c; };
  const openStore = k => { kind = k; sel = 0; demo = ''; $('stTitle').textContent = k === 'shop' ? 'Shop' : 'Inventory'; if (k === 'shop' && tab === 'skin') tab = 'hat'; spin = 0.35; show('store'); drawStore(); };
  function drawStore() {
    const cats = kind === 'shop' ? IW.CATS : [['skin', 'Skin'], ...IW.CATS]; $('tabs').replaceChildren(...cats.map(([c, n]) => el('button', { role: 'tab', 'aria-selected': String(c === tab), textContent: n, onclick: e => { tab = c; sel = 0; demo = c === 'trail' ? 'trail' : ''; doll.wear(me.cos); A.play('click'); const x = $('tabs').scrollLeft; drawStore(); $('tabs').scrollLeft = x; $('grid').scrollTop = 0; } })));
    const g = $('grid'), y = g.scrollTop;
    if (tab === 'skin') { g.replaceChildren(...IW.SKINS.map((c, i) => el('button', { class: 'it', 'aria-pressed': String(me.cos[0] === i), 'aria-label': 'Skin colour ' + (i + 1), onclick: () => { const n = me.cos.slice(); n[0] = i; wearIt(n); } }, el('i', { class: 'sw', style: 'background:' + c }))));
      $('selName').textContent = 'Skin colour'; $('selInfo').textContent = 'Free. Tap one to use it.'; $('buyBtn').hidden = true; return; }
    const list = IW.ITEMS.filter(i => i && i.cat === tab && (kind === 'shop' || me.owned.includes(i.id))), slot = IW.SLOT[tab];
    g.replaceChildren(...list.map(it => { const own = me.owned.includes(it.id), on = me.cos[slot] === it.id, tagEl = el('em', { class: on ? 'on' : own ? 'own' : '' }); on ? tagEl.append('Wearing') : own ? tagEl.append('Owned') : tagEl.append(coin(), it.price.toLocaleString()); return el('button', { class: 'it', 'aria-pressed': String(sel === it.id), onclick: () => { sel = it.id; A.play('click'); const c = me.cos.slice(); c[slot] = it.id; doll.wear(c); spin = /cape|wings|backpack|guitar/.test(it.key) ? 2.7 : tab === 'trail' ? -1.2 : 0.35; drawStore(); } }, pic(it), el('span', { textContent: it.name }), tagEl); }));
    if (!list.length) g.replaceChildren(el('p', { class: 'mute', style: 'grid-column:1/-1;padding:18px;text-align:center', textContent: 'Nothing here yet. Buy something in the shop and it will show up.' })); g.scrollTop = y;
    const it = IW.ITEMS[sel], b = $('buyBtn'); b.hidden = !it; b.disabled = false; $('selName').textContent = it ? it.name : 'Earned so far: ' + me.earned.toLocaleString() + ' coins'; $('selInfo').textContent = it ? 'Drag the character to turn it' : IW.levelNeed(IW.level(me.earned) + 1) - me.earned + ' more to reach level ' + (IW.level(me.earned) + 1);
    if (it) { const own = me.owned.includes(it.id), on = me.cos[slot] === it.id; b.className = 'btn ' + (own ? (on ? 'white' : '') : 'gold'); b.replaceChildren(...(own ? [on ? 'Take off' : 'Wear'] : [coin(), 'Buy ' + it.price.toLocaleString()])); if (!own && me.coins < it.price) { b.disabled = true; $('selInfo').textContent = 'You need ' + (it.price - me.coins).toLocaleString() + ' more coins'; } }
  }
  const wearIt = c => { me.cos = IW.cleanCos(c); if (net.server) net.say({ t: 'wear', cos: me.cos }); save(); doll.wear(me.cos); A.play('click'); if (screen === 'store') drawStore(); };
  $('buyBtn').onclick = () => { const it = IW.ITEMS[sel]; if (!it) return; const slot = IW.SLOT[it.cat], own = me.owned.includes(it.id), c = me.cos.slice(); if (own) { c[slot] = c[slot] === it.id ? 0 : it.id; wearIt(c); return; } if (me.coins < it.price) return; if (net.server) { net.say({ t: 'buy', id: it.id }); A.play('buy'); return; } me.coins -= it.price; me.owned.push(it.id); c[slot] = it.id; me.cos = c; save(); A.play('buy'); toast('You got: ' + it.name); redraw(); drawStore(); };

  /* ---------- lobby buttons, name, settings ---------- */
  let left = ''; const goLobby = () => { if (meta) left = meta.id; mmReset(); dropView(); doll.wear(me.cos); demo = ''; A.mode('lobby'); close(); show('lobby'); redraw(); };
  document.addEventListener('pointerdown', () => A.start(), { capture: true }); document.addEventListener('keydown', () => A.start(), { capture: true }); document.addEventListener('visibilitychange', () => A.sleep(document.hidden)); document.addEventListener('click', e => { if (e.target.closest('.btn')) A.play('click'); });
  $('shopBtn').onclick = () => openStore('shop'); $('invBtn').onclick = () => openStore('inv'); document.querySelector('.back').onclick = goLobby;
  $('nameBtn').onclick = () => { const i = el('input', { class: 'fld', maxLength: 14, value: me.name, id: 'nameIn', 'aria-label': 'Username', autocomplete: 'off', spellcheck: false }), er = el('p', { class: 'mute', textContent: net.server ? 'Every username is unique. You also sign in with it.' : 'Every username is unique. 3 to 14 letters, numbers or spaces.' }); const f = el('form', { style: 'display:grid;gap:12px', onsubmit: async e => { e.preventDefault(); const n = IW.cleanName(i.value); if ([...n].length < 3) { er.textContent = 'Use at least 3 letters or numbers.'; er.style.color = '#c62f2a'; return; } if (net.server) { const x = await net.ask({ t: 'name', name: n }); if (x) { er.textContent = x; er.style.color = '#c62f2a'; return; } } else { const x = await rename(n); if (x) { er.textContent = x; er.style.color = '#c62f2a'; return; } } me.name = n; save(); redraw(); close(); toast('Hello, ' + n); } }, i, er, el('div', { class: 'row' }, el('button', { type: 'button', class: 'btn white grow', textContent: 'Cancel', onclick: close }), el('button', { class: 'btn grow', textContent: 'Save' }))); dialog(el('h2', { textContent: 'Your username' }), f); i.focus(); i.select(); };
  const saveCfg = () => { try { disk.set('icewater.cfg', cfg); } catch { } A.music = !!cfg.music; A.sfx = !!cfg.sfx; A.apply(); }; A.music = !!cfg.music; A.sfx = !!cfg.sfx;
  const settings = inMatch => {
    const tg = (k, n) => { const b = el('button', { class: 'tg', onclick: () => { cfg[k] = cfg[k] ? 0 : 1; saveCfg(); if (k === 'low') { gl.shadowMap.enabled = !cfg.low; pr = Math.min(devicePixelRatio || 1, cfg.low ? 1 : 1.75); for (const s of [lob?.scene, view?.scene]) s?.traverse(o => { if (o.material) o.material.needsUpdate = true; }); layout(); } up(); } }, n, el('i')), up = () => { b.setAttribute('aria-pressed', String(!!cfg[k])); b.lastChild.textContent = cfg[k] ? 'On' : 'Off'; }; up(); return b; };
    const s = el('input', { type: 'range', min: 0.4, max: 2, step: 0.1, value: cfg.sens, id: 'sens', oninput: () => { cfg.sens = +s.value; saveCfg(); } }), k = [el('h2', { textContent: inMatch ? 'Match menu' : 'Settings' }), tg('music', 'Music'), tg('sfx', 'Sounds'), tg('low', 'Faster graphics'), el('label', { class: 'sl' }, 'Camera speed', s)];
    if (!inMatch) k.push(el('h2', { textContent: 'How to play', style: 'font-size:23px;margin-top:4px' }), el('div', { class: 'how' }, ...['Two hunters are picked by the wheel. Everyone else is a seeker. Both run at the same speed.', 'Hunters: get close to a seeker and press ICE. Each freeze pays 5 coins.', 'Seekers: get close to a frozen teammate and press WATER. Each rescue pays 5 coins.', 'Seekers have 3 lives. Each freeze costs one, and each rescue you make wins one back, up to 3. With no lives left you stay frozen and can watch the match.', 'Freeze everyone and each hunter gets 100 coins. If anyone is still free after 3 minutes, every seeker gets 50.', touch ? 'Left thumb moves. Drag on the right side to look around.' : 'WASD to move, Shift to sprint, Space to jump, E for ICE or WATER, V to change the view.'].map(x => el('p', { textContent: x }))));
    if (!inMatch && net.server) k.push(el('button', { class: 'btn white', textContent: 'Sign out', onclick: () => { net.say({ t: 'logout' }); disk.del('icewater.token'); setTimeout(() => location.reload(), 150); } }));
    if (!inMatch && !net.server && !myId) k.push(el('button', { class: 'btn white', textContent: 'Switch player', onclick: () => { close(); login(); } }));
    if (!inMatch && globalThis.ICE_APP && (net.server || globalThis.ICE_HOME)) k.push(el('button', { class: 'btn white', textContent: net.server ? 'Play offline' : 'Go online', onclick: net.server ? goOffline : goOnline }));
    k.push(el('div', { class: 'row' }, ...(inMatch ? [el('button', { class: 'btn hot grow', textContent: 'Leave match', onclick: () => { net.leave(); goLobby(); } })] : []), el('button', { class: 'btn grow', textContent: inMatch ? 'Keep playing' : 'Done', onclick: close }))); dialog(...k);
  };
  /* ---------- login ---------- */
  const others = () => disk.get('icewater.players') || [], newId = () => hex(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(9)).map(v => v & 127))), pick = n => { pid = 'd.' + hex(IW.nameKey(n)); sid = disk.get('icewater.id.' + pid) || newId(); disk.set('icewater.id.' + pid, sid); me = { ...tidy(disk.get('icewater.p.' + pid)), name: n }; disk.set('icewater.last', n); save(); };
  const rename = async n => { if (myId) return claimName(n); const l = others(), k = IW.nameKey(n), old = IW.nameKey(me.name); if (k !== old && l.some(x => IW.nameKey(x) === k)) return 'That username is taken on this device.'; if (net.taken(k)) return 'Someone online already uses that username.'; disk.set('icewater.players', l.map(x => IW.nameKey(x) === old ? n : x)); disk.del('icewater.p.' + pid); disk.del('icewater.id.' + pid); pid = 'd.' + hex(k); disk.set('icewater.id.' + pid, sid); disk.set('icewater.last', n); return ''; };
  const goOffline = () => { disk.set('icewater.offline', 1); location.reload(); }, goOnline = () => { const i = el('input', { class: 'fld', value: disk.get('icewater.server') || globalThis.ICE_HOME || '', placeholder: 'https://your-site.com', 'aria-label': 'Website address', autocapitalize: 'off', spellcheck: false, inputMode: 'url' }), er = el('p', { class: 'mute', textContent: 'Enter the address of the ICE WATER website.' }); dialog(el('h2', { textContent: 'Go online' }), er, i, el('div', { class: 'row' }, el('button', { class: 'btn white grow', textContent: 'Cancel', onclick: close }), el('button', { class: 'btn grow', textContent: 'Connect', onclick: () => { let u = i.value.trim(); if (!/^https?:\/\//.test(u)) u = 'https://' + u; try { u = new URL(u).origin; } catch { er.textContent = 'That address does not look right.'; return; } disk.set('icewater.server', u); disk.del('icewater.offline'); location.reload(); } }))); };
  let signIn = false; function login(first) {
    const srv = net.server, list = !srv && !myId ? others() : []; $('lgE').textContent = ''; $('lgS').hidden = $('lgPL').hidden = !srv; $('lgA').setAttribute('aria-pressed', String(!signIn)); $('lgB').setAttribute('aria-pressed', String(signIn)); $('lgP').autocomplete = signIn ? 'current-password' : 'new-password';
    $('lgT').textContent = srv && signIn ? 'Welcome back' : 'Create your player'; $('lgG').textContent = srv && !signIn ? 'Create and play' : 'Play'; $('lgM').textContent = srv ? (signIn ? '' : 'Nobody else can use your username. Your coins, items and level belong only to this login.') : myId ? 'Pick a username nobody else has. Your coins, items and level belong only to your account.' : 'Each player on this device has separate coins, items and level.';
    $('lgO').hidden = !(srv && globalThis.ICE_APP); $('lgO').onclick = goOffline; $('lgL').replaceChildren(...list.map(n => { const p = tidy(disk.get('icewater.p.d.' + hex(IW.nameKey(n)))); return el('button', { class: 'tg', type: 'button', onclick: () => { pick(n); goLobby(); } }, n, el('i', {}, coin(), String(p.coins))); })); show('login'); redraw();
  }
  $('lgA').onclick = () => { signIn = false; login(); }; $('lgB').onclick = () => { signIn = true; login(); };
  $('lgF').onsubmit = async e => {
    e.preventDefault(); const n = IW.cleanName($('lgN').value), er = $('lgE'), g = $('lgG'); if ([...n].length < 3) { er.textContent = 'Use at least 3 letters or numbers.'; return; } g.disabled = true; let x = '';
    if (net.server) { x = await net.ask({ t: signIn ? 'login' : 'register', name: n, pass: $('lgP').value }); $('lgP').value = ''; } else if (myId) { x = await claimName(n); if (!x) { me.name = n; save(); } } else { const l = others(); if (l.some(y => IW.nameKey(y) === IW.nameKey(n))) x = 'That username is taken on this device. Tap it in the list to play.'; else if (net.taken(IW.nameKey(n))) x = 'Someone online already uses that username.'; else { const old = l.length ? null : oldRecord(); disk.set('icewater.players', [...l, n]); if (old) disk.set('icewater.p.d.' + hex(IW.nameKey(n)), { ...old, name: n }); pick(n); } }
    g.disabled = false; er.textContent = x; if (!x && !net.server) { $('lgN').blur(); goLobby(); }
  };
  $('setBtn').onclick = () => settings(false); $('quit').onclick = () => settings(true);
  $('go').onclick = async () => { left = ''; mmReset(); show('mm'); const e = await net.play(); if (e) { toast(e); goLobby(); } };
  $('priv').onclick = () => { $('pvHome').hidden = false; $('pvRoom').hidden = true; $('pvMsg').textContent = ''; $('pvT').textContent = 'Private server'; show('private'); };
  document.querySelectorAll('.leave').forEach(b => b.onclick = () => { net.leave(); goLobby(); });
  const WHY = { offline: globalThis.claude?.use ? 'Private rooms need a live connection. Open the game while signed in and try again.' : 'Could not reach other players. Check your internet and try again.', busy: 'Could not find a free room code. Try again.', none: 'No room has that code. Check it with your friend.' };
  const pv = async (btn, fn) => { $('pvMsg').textContent = ''; btn.disabled = true; left = ''; const e = await fn(); btn.disabled = false; if (e) $('pvMsg').textContent = WHY[e] || e; };
  $('mk').onclick = () => pv($('mk'), () => net.create()); $('jf').onsubmit = e => { e.preventDefault(); const c = $('jc').value.toUpperCase().replace(/[^A-Z0-9]/g, ''); if (c.length !== 6) { $('pvMsg').textContent = 'A room code has 6 letters or numbers.'; return; } $('jc').blur(); pv($('jf').querySelector('button'), () => net.join(c)); };
  $('cp').onclick = async () => { try { await navigator.clipboard.writeText($('pvCode').textContent); toast('Code copied'); } catch { toast('Press and hold the code to copy it'); } };
  $('pvGo').onclick = () => { net.send({ h: { map: meta.map, go: meta.rn + 1 } }); }; $('rsB').onclick = () => { net.leave(); goLobby(); }; $('rsA').onclick = () => { if (meta?.mo === 'private') { $('rsA').disabled = true; $('rsA').textContent = 'Waiting for the room'; return; } net.leave(); dropView(); $('go').onclick(); };

  /* ---------- match state from the authority ---------- */
  let meta = null, snap = null, phase = '', slot = -1, buf = [], off = 0, lastEv = 0, paid = {}, view = null, gotAt = 0;
  const mmReset = () => { meta = snap = null; phase = ''; slot = -1; buf = []; $('mmN').textContent = '0'; $('mmMsg').textContent = 'Your match starts as soon as it is full.'; $('mmS').replaceChildren(...Array.from({ length: 20 }, () => el('i'))); };
  const app = {
    card: () => ({ n: me.name, l: IW.level(me.earned), c: me.cos }),
    online: ok => { $('net').textContent = net.server ? (ok ? 'Online' : 'Reconnecting') : ok ? 'Online' : 'Offline'; },
    profile: (p, note) => { const L = IW.level(me.earned); me = { ...tidy(p), id: p.id, st: p.st }; if (screen === 'login') show('lobby'); if (IW.level(me.earned) > L && screen !== 'boot') { A.play('level'); toast('Level ' + IW.level(me.earned) + '!'); } else if (note) toast(note); redraw(); if (screen === 'store') { doll.wear(me.cos); drawStore(); } },
    auth: () => { if (screen !== 'boot') login(); else app.need = true; }, elsewhere: () => { net.gone = true; goLobby(); dialog(el('h2', { textContent: 'Playing on another device' }), el('p', { textContent: 'This account was just opened somewhere else.' }), el('button', { class: 'btn', textContent: 'Play here instead', onclick: () => location.reload() })); },
    ended: () => { if (['mm', 'vote', 'load', 'wheel', 'hud', 'private'].includes(screen) || (screen === 'res' && meta?.mo === 'private')) { goLobby(); toast('The match has closed'); } },
    meta: m => { if (!m || !Array.isArray(m.r) || m.id === left) return; if (m.ph === 'queue' && phase !== 'queue') close(); meta = m; slot = m.r.findIndex(r => r[0] === net.uid); if (m.ph !== phase) { const was = phase; phase = m.ph; onPhase(was); } onMeta(); },
    snap: s => {
      if (!s || !meta) return; snap = s; const now = performance.now(); gotAt = now; const o = s.t - now * Q / 1000; off = !buf.length || Math.abs(o - off) > 20 ? o : o > off ? off + (o - off) * 0.3 : off + (o - off) * 0.03; buf.push(s); if (buf.length > 24) buf.shift();
      if (!net.server && slot >= 0 && s.c && ['play', 'results'].includes(phase)) { const k = meta.id + ':' + meta.rn, had = paid[k] || 0, c = Math.min(+s.c[slot] || 0, 1200); if (c > had) { paid[k] = c; earn(c - had); } }
      for (const e of s.e) if (e[0] > lastEv) { lastEv = e[0]; onEvent(e); } else if (e[0] < lastEv - 60) lastEv = 0; onSnap();
    }
  };
  /* ---------- friends, party, invites ---------- */
  let soc = null, invFrom = null, invT = 0, socKey = '';
  Object.assign(app, {
    me: () => ({ get id() { return gid(); }, get name() { return me.name; }, get fr() { return me.fr; }, set fr(v) { me.fr = v; }, get no() { return me.no; }, set no(v) { me.no = v; } }), keep: () => save(), clash: () => { if (screen === 'lobby') { toast('Someone online already has your username'); $('nameBtn').click(); } },
    state: () => ['lobby', 'store', 'social', 'login', 'boot'].includes(screen) || (screen === 'private' && !meta) ? 'online' : screen === 'mm' ? 'queue' : 'match', free: () => ['lobby', 'store', 'social', 'mm', 'res'].includes(screen) || (screen === 'private' && !meta),
    following: () => { left = ''; dropView(); close(); mmReset(); show('mm'); }, idOf: async k => { try { const s = await names?.(k).get(); return s?.exists ? s.data().by : null; } catch { return null; } },
    social: s => { const k = JSON.stringify(s); if (k === socKey) return; socKey = k; soc = s; drawSocial(); },
    invite: i => { const n = IW.cleanName(i.n) || 'A friend'; if (!app.free()) return; invFrom = i.id; $('invT').textContent = n + ' wants to play with you'; $('inv').hidden = false; $('toast').classList.remove('on'); A.play('reveal'); clearTimeout(invT); invT = setTimeout(() => { $('inv').hidden = true; }, 30000); }
  });
  const leader = () => soc?.p && soc.p.l !== (net.server ? net.uid : gid()) ? soc.p.m.find(m => m[0] === soc.p.l)?.[1] || 'the leader' : '';
  function drawSocial() {
    if (!soc) return; const p = soc.p, ld = leader(), b = $('frN'); b.hidden = !soc.r.length; b.textContent = soc.r.length; $('party').hidden = !p; if (p) $('ptN').textContent = 'Party: ' + p.m.map(m => IW.cleanName(m[1])).join(', '); $('go').disabled = !!ld; $('go').textContent = ld ? 'Waiting for ' + ld : 'START'; $('go').style.fontSize = ld ? '20px' : '';
    const say = t => { $('frE').textContent = t; }, row = (x, cls, sub, ...btns) => el('div', { class: 'fr ' + cls }, el('i'), el('div', {}, el('b', { textContent: IW.cleanName(x.n) }), el('small', { textContent: sub })), ...btns), btn = (t, c, fn, label) => el('button', { class: 'btn ' + c, textContent: t, 'aria-label': label || t, onclick: fn }), L = [], rank = { online: 0, match: 1, off: 2 }, inP = id => p?.m.some(m => m[0] === id);
    if (soc.r.length) L.push(el('h3', { textContent: 'Friend requests' }), ...soc.r.map(x => row(x, 'online', 'Wants to be friends', btn('No', 'white', () => net.friendNo(x.id)), btn('Accept', '', () => { net.friendOk(x.id); toast('You and ' + IW.cleanName(x.n) + ' are friends'); }))));
    const drop = x => btn('✕', 'white', () => dialog(el('h2', { textContent: 'Remove ' + IW.cleanName(x.n) + '?' }), el('p', { textContent: 'You will not see each other in your friends lists.' }), el('div', { class: 'row' }, el('button', { class: 'btn white grow', textContent: 'Keep', onclick: close }), el('button', { class: 'btn hot grow', textContent: 'Remove', onclick: () => { net.friendNo(x.id); close(); } }))), 'Remove ' + x.n);
    const f = [...soc.f].sort((a, c) => rank[a.s] - rank[c.s] || a.n.localeCompare(c.n)); for (const [title, list] of [['Online', f.filter(x => x.s !== 'off')], ['Offline', f.filter(x => x.s === 'off')]]) if (list.length) L.push(el('h3', { textContent: `${title} (${list.length})` }), ...list.map(x => row(x, x.s, inP(x.id) ? 'In your party' : { online: 'Online', match: 'In a match', off: 'Offline' }[x.s], x.s === 'online' && !inP(x.id) && !ld ? (() => { const q = btn('Invite', 'hot', async () => { q.disabled = true; const e = await net.friendInvite(x.id); say(e || 'Invite sent to ' + IW.cleanName(x.n)); if (!e) { q.textContent = 'Invited'; setTimeout(() => { q.disabled = false; q.textContent = 'Invite'; }, 20000); } else q.disabled = false; }); return q; })() : el('span'), drop(x))));
    if (soc.o.length) L.push(el('h3', { textContent: 'Waiting for an answer' }), ...soc.o.map(x => row(x, '', 'Request sent', el('span'), drop(x)))); if (!L.length) L.push(el('p', { class: 'mute', style: 'padding:22px 10px;text-align:center', textContent: 'No friends yet. Type a username to send a request.' })); const y = $('frL').scrollTop; $('frL').replaceChildren(...L); $('frL').scrollTop = y;
  }
  const HELLO = $('frE').textContent; $('frBtn').onclick = () => { $('frE').textContent = net.server || (net.lobby && gid()) ? HELLO : globalThis.claude?.use ? 'Friends need a live connection. Open the game while signed in.' : 'You are offline. Check your internet and try again.'; if (!soc) soc = { f: [], r: [], o: [], p: null }; if (net.server) net.say({ t: 'social' }); drawSocial(); show('social'); }; $('frX').onclick = () => goLobby(); $('ptX').onclick = () => net.partyLeave();
  $('frF').onsubmit = async e => { e.preventDefault(); const n = IW.cleanName($('frI').value); if ([...n].length < 3) { $('frE').textContent = 'Type the whole username.'; return; } const b = $('frF').querySelector('button'); b.disabled = true; const x = await net.friendAdd(n); b.disabled = false; $('frE').textContent = x || 'Request sent to ' + n + '.'; if (!x) $('frI').value = ''; };
  $('invN').onclick = () => { $('inv').hidden = true; }; $('invY').onclick = async () => { $('inv').hidden = true; const e = await net.partyJoin(invFrom); if (e) toast(e); else if (screen !== 'mm') { if (screen === 'res') net.leave(); if (screen !== 'lobby') goLobby(); toast('You joined the party'); } };
  const net = IW.connect(app);

  function onPhase(was) {
    if (phase === 'queue') show('mm');
    if (phase === 'room') { dropView(); $('pvHome').hidden = true; $('pvRoom').hidden = false; $('pvT').textContent = 'Your room'; show('private'); A.mode('lobby'); }
    if (phase === 'vote') { A.play('reveal'); const mine = { v: -1 }; $('vC').replaceChildren(...meta.opt.map((id, i) => { const m = mapOf(id); return el('button', { class: 'card', 'aria-pressed': 'false', onclick: e => { net.send({ v: i }); A.play('click'); [...$('vC').children].forEach((c, k) => c.setAttribute('aria-pressed', String(k === i))); } }, el('img', { src: `map-${m.id}.jpg`, alt: '' }), el('div', {}, el('b', { textContent: m.name }), el('span', { class: 'mute', textContent: m.blurb }), el('div', { class: 'bar', style: 'padding:0' }, el('i')), el('span', { class: 'n' }))); })); show('vote'); }
    if (phase === 'load' || (!view && ['wheel', 'ready', 'play', 'results'].includes(phase))) { const m = mapOf(meta.map); $('ldI').src = `map-${m.id}.jpg`; $('ldN').textContent = m.name; $('ldB').textContent = m.blurb; $('ldP').style.width = '8%'; show('load'); loadMap(m.id); }
    if (phase === 'wheel' && view) startWheel();
    if (phase === 'ready' || phase === 'play') { if (view) enterMatch(); if (phase === 'play' && was === 'ready') { flash(role() === 'h' ? 'Freeze them all!' : 'Run!', '', 1500); A.play('go'); } A.mode('match'); }
    if (phase === 'results') showResults();
  }
  function onMeta() {
    if (phase === 'queue') { $('mmN').textContent = meta.r.length; [...$('mmS').children].forEach((e, i) => e.className = i === slot ? 'me' : i < meta.r.length ? 'in' : ''); }
    if (phase === 'vote' && meta.vt) { const n = [0, 1, 2].map(i => meta.vt.filter(v => v === i).length); [...$('vC').children].forEach((c, i) => { c.querySelector('.bar i').style.width = n[i] / Math.max(1, meta.r.length) * 100 + '%'; c.querySelector('.n').textContent = n[i] + (n[i] === 1 ? ' vote' : ' votes'); }); }
    if (phase === 'room') {
      const host = meta.ow === net.uid; $('pvCode').textContent = meta.cd; $('pvP').replaceChildren(...meta.r.map((r, i) => el('div', { class: i === slot ? 'me' : '', textContent: r[1] + (r[0] === meta.ow ? ' (host)' : '') })));
      const opts = [...IW.MAPS, { id: 'random', name: 'Surprise' }]; if (!$('pvMaps').children.length) $('pvMaps').replaceChildren(...opts.map(m => el('button', { onclick: () => { if (meta.ow === net.uid) net.send({ h: { map: m.id } }); } }, m.id === 'random' ? el('i', { textContent: '?' }) : el('img', { src: `map-${m.id}.jpg`, alt: '' }), m.name))); [...$('pvMaps').children].forEach((b, i) => { b.setAttribute('aria-pressed', String(opts[i].id === meta.map)); b.disabled = !host; });
      const need = R.MIN_PRIVATE - meta.r.length, b = $('pvGo'); b.disabled = !host || need > 0; b.textContent = need > 0 ? `Need ${need} more ${need > 1 ? 'players' : 'player'}` : host ? 'Start match' : 'Waiting for the host';
    }
    if (view) roster();
  }
  function onSnap() {
    if (phase === 'queue') $('mmMsg').textContent = meta.r.length < 20 ? 'Your match starts as soon as it is full.' : 'Match ready!';
    if (phase === 'vote') $('vT').textContent = Math.ceil(snap.l / Q);
    if (screen === 'private' && phase !== 'room' && slot < 0) $('pvMsg').textContent = 'A match is running in this room. You will join when it ends.';
    if (phase === 'results' && meta.mo === 'private') $('rsS').textContent = resNote + ' Back to the room in ' + Math.ceil(snap.l / Q) + ' s.';
  }
  const role = () => slot < 0 ? '' : meta.hu.includes(slot) ? 'h' : 's';

  /* ---------- hunter wheel ---------- */
  let wh = null; const COLS = ['#138fdc', '#ffffff', '#ffc42b', '#ffffff', '#ff5347', '#ffffff', '#49b8ec', '#ffffff'];
  function startWheel() { if (wh?.k === meta.id + meta.rn) return; wh = { k: meta.id + meta.rn, seed: Math.random(), last: -1, shown: 0 }; $('wT').textContent = meta.hu.length > 1 ? 'Who will hunt?' : 'Who will be the hunter?'; $('wr').replaceChildren(); show('wheel'); }
  function drawWheel() {
    const now = gotAt ? (performance.now() - gotAt) / 1000 : 0, t = IW.LEN.wheel - snap.l / Q + now, n = meta.r.length, hu = meta.hu, two = hu.length > 1, seg = 6.28318 / n, ease = x => 1 - (1 - clamp(x, 0, 1)) ** 3.2, stop = i => -(hu[i] + 0.5 + (wh.seed - 0.5) * 0.6) * seg;
    let a; if (t < 3.6 || !two) a = stop(0) - 6.28318 * 5 * (1 - ease(t / 3.2)); else { const d = ((stop(1) - stop(0)) % 6.28318 + 6.28318) % 6.28318 + 6.28318 * 3; a = stop(0) + d * ease((t - 3.7) / 2.3); }
    const c = $('wc'), x = c.getContext('2d'), M = 360, rr = 326; x.clearRect(0, 0, 720, 720); x.save(); x.translate(M, M + 10); x.fillStyle = '#0d3a63'; x.beginPath(); x.arc(0, 0, rr + 16, 0, 7); x.fill();
    x.save(); x.rotate(a - Math.PI / 2); for (let i = 0; i < n; i++) { const hit = (wh.shown > 0 && i === hu[0]) || (wh.shown > 1 && i === hu[1]); x.fillStyle = hit ? '#ff5347' : COLS[(n % 2 && i === n - 1 ? 2 : i % 8)]; x.beginPath(); x.moveTo(0, 0); x.arc(0, 0, rr, i * seg, (i + 1) * seg); x.fill(); x.save(); x.rotate((i + 0.5) * seg); x.fillStyle = hit || [0, 4, 6].includes(i % 8) ? '#fff' : '#0d3a63'; x.font = `800 ${n > 12 ? 28 : 36}px "Baloo 2",sans-serif`; x.textAlign = 'right'; x.textBaseline = 'middle'; x.fillText(meta.r[i][1], rr - 18, 2, 205); x.restore(); } x.restore();
    x.fillStyle = '#fff'; x.beginPath(); x.arc(0, 0, 54, 0, 7); x.fill(); x.fillStyle = '#138fdc'; x.beginPath(); x.arc(0, 0, 38, 0, 7); x.fill(); x.fillStyle = '#ff5347'; x.strokeStyle = '#fff'; x.lineWidth = 8; x.lineJoin = 'round'; x.beginPath(); x.moveTo(-30, -rr - 22); x.lineTo(30, -rr - 22); x.lineTo(0, -rr + 40); x.closePath(); x.stroke(); x.fill(); x.restore();
    const k = Math.floor(a / seg); if (k !== wh.last) { wh.last = k; A.play('tick'); }
    const want = t > 6.1 && two ? 2 : t > 3.25 ? 1 : 0; while (wh.shown < want) { wh.shown++; A.play('hunt'); const N = $('wr').querySelector('.names') || $('wr').appendChild(el('div', { class: 'names' })); N.append(el('span', { textContent: meta.r[hu[wh.shown - 1]][1] })); if (wh.shown === hu.length) { const r = role(); $('wT').textContent = hu.length > 1 ? 'The hunters are chosen' : 'The hunter is chosen'; $('wr').append(el('p', { textContent: r === 'h' ? 'You are a hunter. Freeze everyone!' : r === 's' ? 'You are a seeker. Stay free and rescue teammates.' : '' })); } }
  }

  /* ---------- map view ---------- */
  const frame = () => new Promise(r => { let d = 0; const f = () => { if (!d) { d = 1; r(); } }; requestAnimationFrame(() => setTimeout(f, 0)); setTimeout(f, 120); });
  let loading = null;
  async function loadMap(id) {
    if (loading === id || view?.id === id) return; dropView(); loading = id; const bar = p => { $('ldP').style.width = p + '%'; }; await frame(); await frame(); if (loading !== id) return;
    const w = IW.world(id); bar(35); await frame(); const scene = new T.Scene(), st = G.stage(scene, w.pal, w.half * 2 + 150); bar(50); await frame(); G.addVis(scene, w.vis); bar(80); await frame(); if (loading !== id) return;
    const parts = new G.Parts(1000), snow = G.snow(cfg.low ? 400 : 900); scene.add(parts.o, snow); view = { id, w, scene, st, parts, snow, chars: [], mini: miniMap(w), key: '' }; roster(); cam.position.set(0, 14, 24); cam.lookAt(0, 0, 0); gl.compile(scene, cam); bar(100); loading = null; await frame(); if (view?.id !== id) return;
    if (phase === 'wheel') startWheel(); else if (['ready', 'play'].includes(phase)) enterMatch(); else if (phase === 'results') showResults();
  }
  const dropView = () => { loading = null; watch = -1; document.body.classList.remove('watch'); $('spec').hidden = true; hands?.removeFromParent(); hands = null; cam.removeFromParent(); if (!view) return; for (const c of view.chars) c?.freeze(false); G.free(view.scene); view = null; pred = null; layout(); };
  function roster() {
    const k = meta.r.map(r => r[1] + r[3]).join('|') + meta.hu + role(); if (view.key === k) return; view.key = k; hands?.removeFromParent(); hands = null; for (const c of view.chars) if (c) { c.freeze(false); view.scene.remove(c.o); }
    const r0 = role(); view.chars = meta.r.map((r, i) => { const c = new G.Char(IW.cleanCos(String(r[3]).split('.').map(Number)), { shadow: true }), h = meta.hu.includes(i); c.o.visible = false; c.i = i; c.x = null; if (h) { c.hunter(true); if (i === slot) c.gem.visible = false; } if (i !== slot) c.o.add(c.tag = G.tag(String(r[1]).slice(0, 20), r[2], h ? '#ff8a80' : r0 === 'h' ? '#ffffff' : '#c9f0ff')); view.scene.add(c.o); return c; });
  }
  function miniMap(w) { const c = document.createElement('canvas'); c.width = c.height = 208; const x = c.getContext('2d'), k = 208 / (w.half * 2); x.translate(104, 104); x.scale(k, k); for (const q of w.cols) { if (q.edge) continue; const roof = q.y0 > 2; x.fillStyle = roof ? 'rgba(19,110,170,.13)' : q.y1 > 1.2 ? 'rgba(13,58,99,.55)' : 'rgba(13,58,99,.22)'; if (q.r) { x.beginPath(); x.arc(q.x, q.z, Math.max(q.r, 0.6), 0, 7); x.fill(); } else x.fillRect(q.x - q.hx, q.z - q.hz, Math.max(q.hx * 2, 0.7), Math.max(q.hz * 2, 0.7)); } return c; }

  /* ---------- controls ---------- */
  let yaw = 0, pitch = 0.3, keys = {}, joy = { id: null, x: 0, y: 0 }, look = { id: null }, jumpQ = 0, sprintOn = false, actN = 0;
  const setKb = v => document.body.classList.toggle('kb', v); setKb(!touch);
  addEventListener('keydown', e => { if (e.target.tagName === 'INPUT') return; if (e.code === 'Escape') { if ($('dlg').classList.contains('on')) close(); else if (screen === 'hud') settings(true); return; } if (screen !== 'hud') return; setKb(true); keys[e.code] = 1; if (e.code === 'Space') { jumpQ = 4; e.preventDefault(); } if (e.code === 'KeyV' && !e.repeat) nextCam(); if (document.body.classList.contains('watch') && !e.repeat) { if (['ArrowLeft', 'KeyA'].includes(e.code)) hop(-1); if (['ArrowRight', 'KeyD'].includes(e.code)) hop(1); } if (['KeyE', 'KeyF', 'Enter'].includes(e.code) && !e.repeat) doAct(); if (e.code.startsWith('Arrow')) e.preventDefault(); }); addEventListener('keyup', e => { keys[e.code] = 0; }); addEventListener('blur', () => { keys = {}; joy.id = null; joy.x = joy.y = 0; sprintOn = false; });
  const cv = $('gl'), knob = $('joy').firstChild;
  const moveJoy = e => { const dx = e.clientX - joy.cx, dy = e.clientY - joy.cy, d = Math.hypot(dx, dy), k = Math.min(1, 52 / (d || 1)); joy.x = dx * k / 52; joy.y = -dy * k / 52; knob.style.transform = `translate(${dx * k}px,${dy * k}px)`; }, endJoy = () => { joy.id = null; joy.x = joy.y = 0; knob.style.transform = ''; $('joy').style.cssText = ''; };
  $('joy').style.pointerEvents = 'none';
  cv.addEventListener('pointerdown', e => {
    e.preventDefault(); cv.setPointerCapture?.(e.pointerId); if (screen === 'hud') { if (e.pointerType !== 'mouse') { setKb(false); if (e.clientX < W * 0.45 && e.clientY > H * 0.35 && joy.id === null) { joy.id = e.pointerId; joy.cx = clamp(e.clientX, 76, W); joy.cy = clamp(e.clientY, 76, H - 76); $('joy').style.cssText = `left:${joy.cx - 64}px;top:${joy.cy - 64}px;bottom:auto`; moveJoy(e); return; } } else if (!document.pointerLockElement) { try { cv.requestPointerLock?.()?.catch?.(() => { }); } catch { } } }
    look = { id: e.pointerId, x: e.clientX, y: e.clientY };
  });
  addEventListener('pointermove', e => { if (e.pointerId === joy.id) return moveJoy(e); const lock = document.pointerLockElement === cv; if (!lock && e.pointerId !== look.id) return; const dx = lock ? e.movementX : e.clientX - look.x, dy = lock ? e.movementY : e.clientY - look.y; look.x = e.clientX; look.y = e.clientY; if (screen === 'hud') { const k = (lock ? 0.0026 : 0.0062) * cfg.sens; yaw = wrap(yaw - dx * k); pitch = clamp(pitch + dy * k * 0.8, cfg.cam === 2 ? -1 : -0.35, 1.25); } else { spin += dx * 0.011; spinV = dx * 0.35; } });
  const up = e => { if (e.pointerId === joy.id) endJoy(); if (e.pointerId === look.id) look.id = null; }; addEventListener('pointerup', up); addEventListener('pointercancel', up);
  $('lobby').addEventListener('pointerdown', () => { }); for (const s of ['lobby', 'store']) $(s).style.pointerEvents = 'none';
  const press = (id, dn, un) => { const b = $(id); b.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); b.setPointerCapture?.(e.pointerId); b.classList.add('dn'); dn(); }); for (const k of ['pointerup', 'pointercancel']) b.addEventListener(k, () => { b.classList.remove('dn'); un?.(); }); };
  press('jump', () => jumpQ = 4); press('spr', () => sprintOn = true, () => sprintOn = false); press('act', () => doAct());
  const doAct = () => { if (!$('act').hidden && target >= 0) { net.send({ a: ++actN }); view?.chars[slot] && (view.chars[slot].act = 0.35); } };

  /* ---------- prediction: move at once, then agree with the authority ---------- */
  let pred = null, seq = 0, hist = [], acc = 0, fix = { x: 0, y: 0, z: 0 }, prev = null, target = -1, seenAck = -1, inBuf = [];
  const srv = s => { const j = slot * 5, a = s.a?.[slot], p = s.p; if (!a || p.length < j + 5) return null; const f = p[j + 4]; return { x: p[j] / 100, y: p[j + 1] / 100, z: p[j + 2] / 100, yaw: p[j + 3] / 40, vy: a[1] / 100, stam: a[2], ack: a[0], frozen: !!(f & 1), air: !!(f & 8), tired: !!(f & 64), held: !!(f & 128), out: !!(f & 256) }; };
  let outAt = 0, watch = -1, hands = null;
  function enterMatch() { if (phase === 'ready') { watch = -1; outAt = 0; document.body.classList.remove('watch'); $('spec').hidden = true; } if (screen !== 'hud') { show('hud'); $('feed').replaceChildren(); $('msg').textContent = ''; } if (phase === 'ready') { pred = null; hist = []; buf = buf.slice(-1); for (const c of view.chars) if (c) c.x = null; } const r = role(); $('role').textContent = r === 'h' ? 'Hunter' : r === 's' ? 'Seeker' : 'Watching'; $('role').className = r; delete $('role').dataset.n; layout(); }
  let flashT = 0; const flash = (a, b, ms) => { $('msg').replaceChildren(a, ...(b ? [el('small', { textContent: b })] : [])); flashT = performance.now() + ms; };
  function reconcile() {
    const s = srv(snap); if (!s) return; if (!pred) { pred = { ...s }; yaw = s.yaw; fix = { x: 0, y: 0, z: 0 }; prev = { ...pred }; hist = []; seenAck = s.ack; return; }
    pred.out = s.out; if (s.frozen !== pred.frozen) { if (s.frozen) { const left = R.LIVES - (snap.h?.[slot] || 1); if (s.out) { flash('You are out', 'No lives left. You can watch the match now.', 3200); outAt = performance.now() + 2200; } else flash('Frozen!', (left === 1 ? 'Last life left. ' : left + ' lives left. ') + 'A teammate can free you with water.', 2800); navigator.vibrate?.(120); } pred.frozen = s.frozen; } pred.held = phase !== 'play'; if (s.ack === seenAck && !(phase === 'ready')) return; seenAck = s.ack; while (hist.length && hist[0][0] <= s.ack) hist.shift();
    const q = { ...s, held: pred.held }; for (const [, v] of hist) IW.step(q, v, view.w); const d = Math.hypot(q.x - pred.x, q.y - pred.y, q.z - pred.z); if (d > 0.07) { const snapTo = d > 5; for (const k of ['x', 'y', 'z']) { fix[k] = snapTo ? 0 : fix[k] + pred[k] - q[k]; pred[k] = q[k]; } pred.vy = q.vy; pred.air = q.air; prev = { ...pred }; } if (Math.abs(q.stam - pred.stam) > 5) { pred.stam = q.stam; pred.tired = q.tired; }
  }
  function control() {
    let mx = joy.x, my = joy.y; if (keys.KeyW || keys.ArrowUp) my = 1; if (keys.KeyS || keys.ArrowDown) my = -1; if (keys.KeyA || keys.ArrowLeft) mx = -1; if (keys.KeyD || keys.ArrowRight) mx = 1; const m = Math.min(1, Math.hypot(mx, my)); if ($('dlg').classList.contains('on')) return 0;
    const v = IW.pack(yaw - Math.atan2(mx, my), m < 0.15 ? 0 : m, jumpQ > 0, sprintOn || keys.ShiftLeft || keys.ShiftRight); if (jumpQ) jumpQ--; return v;
  }
  function stepMe() {
    const v = control(); seq++; prev = { x: pred.x, y: pred.y, z: pred.z }; const air = pred.air; pred.held = phase !== 'play'; IW.step(pred, v, view.w); hist.push([seq, v]); if (hist.length > 90) hist.shift(); if (!air && pred.air && pred.vy > 2) A.play('jump', 1);
    inBuf.push(v); if (inBuf.length > 8) inBuf.shift(); if (!net.server || seq % 2 === 0) net.send({ i: [seq, ...inBuf] });
  }

  /* ---------- events ---------- */
  function onEvent([, k, a, b]) {
    if (!view || !meta.r[a]) return; const ca = view.chars[a], cb = view.chars[b], vol = c => c ? clamp(1.15 - c.o.position.distanceTo(cam.position) / 32, 0, 1) : 0, line = (w) => { const h = i => el('b', { class: meta.hu.includes(i) ? 'h' : '', textContent: i === slot ? 'You' : meta.r[i][1] }); $('feed').append(el('div', {}, h(a), ' ' + w + ' ', h(b))); while ($('feed').children.length > (H < 480 ? 3 : 5)) $('feed').firstChild.remove(); };
    if ((k === 'ice' || k === 'out') && cb) { line(k === 'out' ? 'knocked out' : 'froze'); const p = cb.o.position; view.parts.burst(34, p.x, p.y + 1, p.z, 4, 0.9, 0.2, ['#ffffff', '#9fe6ff', '#56c4f2'], { k: 3, g: 4, d: 1.5 }); view.parts.burst(8, p.x, p.y + 0.5, p.z, 2.6, 0.45, 0.24, ['#e6f8ff'], { grow: 0.8, d: 1 }); A.play('freeze', b === slot || a === slot ? 1 : vol(cb)); if (ca) ca.act = 0.35; }
    if (k === 'life' && a === slot) flash('+1 life', '+5 coins', 1300);
    if (k === 'water' && cb) { line('rescued'); const p = cb.o.position; view.parts.burst(70, p.x, p.y + 1.2, p.z, 4.2, 1, 0.17, ['#2fa8f5', '#7fd4ff', '#ffffff', '#1373d6'], { g: 12, up: 4.5, floor: p.y + 0.05 }); view.parts.burst(12, p.x, p.y + 1, p.z, 3, 0.6, 0.3, ['#d8f7ff'], { k: 1, g: 6, up: 2 }); A.play('splash', b === slot || a === slot ? 1 : vol(cb)); if (ca) ca.act = 0.35; if (b === slot) flash('You are free!', 'Thank ' + meta.r[a][1], 1800); }
    if (a === slot && (k === 'ice' || k === 'out' || k === 'water')) { flash('+5 coins', '', 900); setTimeout(() => A.play('coin'), 180); }
  }

  /* ---------- results ---------- */
  let resNote = '', resKey = '';
  function showResults() {
    const res = meta.res; if (!res || !view && screen === 'load' && false) return; const key = meta.id + meta.rn; if (resKey === key && screen === 'res') return; const go = () => {
      if (phase !== 'results') return; resKey = key; if (document.pointerLockElement) document.exitPointerLock(); const r = role(), won = (r === 'h') === (res.w === 'hunters'), mine = res.c[slot] || [0, 0, 0]; $('rsH').className = res.w === 'hunters' ? 'h' : ''; $('rsT').textContent = res.w === 'hunters' ? 'Hunters win!' : 'Seekers win!'; resNote = res.w === 'hunters' ? `Everyone was frozen with ${res.left} s left.` : `${meta.r.filter((q, i) => !meta.hu.includes(i)).length - frozenN()} stayed free until the end.`; $('rsS').textContent = resNote;
      const L = [], ln = (a, n, c = '') => L.push(el('div', { class: c }, el('span', { textContent: a }), el('span', {}, coin(), String(n)))); if (r) { if (mine[1]) ln(`Froze ${mine[1]}`, mine[1] * 5); if (mine[2]) ln(`Rescued ${mine[2]}`, mine[2] * 5); if (won) ln('Your team won', r === 'h' ? R.HUNTER_WIN : R.SEEKER_WIN); ln('You earned', mine[0], 'sum'); } $('rsE').replaceChildren(...L);
      $('rsL').replaceChildren(...meta.r.map((q, i) => [q, i, res.c[i] || [0, 0, 0]]).sort((a, b) => b[2][0] - a[2][0]).map(([q, i, c]) => el('div', { class: (meta.hu.includes(i) ? 'h ' : '') + (i === slot ? 'me' : '') }, el('span', { textContent: q[1] }), el('span', { textContent: meta.hu.includes(i) ? `Hunter, froze ${c[1]}` : `Rescued ${c[2]}` }), el('span', {}, coin(), String(c[0]))))); $('rsA').disabled = false; $('rsA').textContent = meta.mo === 'private' ? 'Stay for next round' : 'Play again'; A.mode('lobby'); A.play(won ? 'win' : 'lose'); show('res'); if (!net.server && slot >= 0) { me.st.m++; if (won) me.st.w++; me.st.f += mine[1]; me.st.r += mine[2]; save(); }
    }; if (screen === 'hud') { flash(res.w === 'hunters' ? 'Everyone is frozen!' : 'Time is up!', '', 2000); setTimeout(go, 1700); } else go();
  }
  const frozenN = () => { let n = 0; for (let i = 4; i < snap.p.length; i += 5) if (snap.p[i] & 1) n++; return n; };

  /* ---------- drawing a match ---------- */
  let camD = 5.4, beat = 0, lastSec = -1; const V = new T.Vector3(), foot = [];
  function drawMatch(dt, t) {
    const v = view, w = v.w, spec = slot < 0; if (!snap || snap.p.length < 5) { cam.position.set(Math.sin(t * 0.1) * 30, 16, Math.cos(t * 0.1) * 30); cam.lookAt(0, 1, 0); v.st.follow(V.set(0, 0, 0)); v.snow.tick(t, cam, H * pr); gl.render(v.scene, cam); return; }
    if (!spec && ['ready', 'play', 'results'].includes(phase)) { reconcile(); if (pred && phase !== 'results') { acc = Math.min(acc + dt * Q, 6); while (acc >= 1) { stepMe(); acc--; } } }
    const f = Math.exp(-dt * 11); fix.x *= f; fix.y *= f; fix.z *= f;
    // others: play back slightly in the past, between two known states
    const rt = performance.now() * Q / 1000 + off - (net.server ? 4 : net.sim ? 2 : 6); let a = buf[0], b = buf[buf.length - 1]; for (let i = buf.length - 1; i >= 0; i--) if (buf[i].t <= rt) { a = buf[i]; b = buf[i + 1] || a; break; } const u = b.t > a.t ? clamp((rt - a.t) / (b.t - a.t), 0, 1) : 1;
    v.chars.forEach((c, i) => {
      const j = i * 5, A1 = a.p, B1 = b.p; if (!c || B1.length < j + 5) { if (c) c.o.visible = false; return; } const fl = B1[j + 4], gone = fl & 32; c.o.visible = !gone; if (gone) return; const same = A1.length >= j + 5; let x, y, z, r;
      if (i === slot && pred) { const k = clamp(acc, 0, 1); x = prev.x + (pred.x - prev.x) * k + fix.x; y = prev.y + (pred.y - prev.y) * k + fix.y; z = prev.z + (pred.z - prev.z) * k + fix.z; r = pred.yaw; } else { const q = same ? A1 : B1; x = (q[j] + (B1[j] - q[j]) * u) / 100; y = (q[j + 1] + (B1[j + 1] - q[j + 1]) * u) / 100; z = (q[j + 2] + (B1[j + 2] - q[j + 2]) * u) / 100; r = B1[j + 3] / 40; }
      if (c.x === null || Math.hypot(x - c.x, z - c.z) > 6) { c.x = x; c.z = z; c.o.rotation.y = r; c.vs = 0; } const sp = Math.hypot(x - c.x, z - c.z) / Math.max(dt, 0.001); c.vs += (Math.min(sp, 10) - c.vs) * Math.min(1, dt * 12); c.x = x; c.z = z; c.o.position.set(x, y, z); if (!(fl & 1)) c.o.rotation.y += wrap(r - c.o.rotation.y) * Math.min(1, dt * 13); c.freeze(!!(fl & 1)); c.act = Math.max(0, (c.act || 0) - dt);
      const air = i === slot && pred ? pred.air : fl & 8, ph0 = c.ph, far = c.o.position.distanceTo(cam.position); const win = phase === 'results' && meta.res && (meta.hu.includes(i) === (meta.res.w === 'hunters')); c.tick(dt, { speed: phase === 'results' ? 0 : c.vs, air, run: fl & 4, act: c.act, pose: win ? 'win' : '' }, far < 45 ? v.parts : null);
      if (!air && c.vs > 2 && Math.floor(c.ph / Math.PI) !== Math.floor(ph0 / Math.PI)) { if (far < 22) A.play('step', i === slot ? 0.55 : clamp(0.6 - far / 30, 0, 0.5)); if (far < 25) v.parts.add(x, y + 0.08, z, 0, 0.5, 0, 0.45, 0.13, '#ffffff', { grow: 1, d: 2 }); }
      if (fl & 16 && Math.random() < 0.3) v.parts.add(x + Math.random() - 0.5, y + Math.random() * 1.6, z + Math.random() - 0.5, 0, 0.8, 0, 0.6, 0.09, '#6cc7ff'); if (c.tag) c.tag.visible = far < 26;
    });
    spectate(spec); const mine = v.chars[watch >= 0 ? watch : slot], P = mine && mine.o.visible ? mine.o.position : V.set(0, 0, 0), fz = mine && snap.p[mine.i * 5 + 4] & 1, fp = cfg.cam === 2 && mine && !fz && phase !== 'results'; if (watch >= 0 && fp) { yaw = mine.o.rotation.y; pitch = 0.05; }
    if (touch && joy.id !== null && look.id === null && Math.abs(joy.x) > 0.25) yaw = wrap(yaw - joy.x * dt * 1.15);
    // camera pulls in when something is behind the player
    const px = P.x, py = P.y + 1.55, pz = P.z, cp = Math.cos(pitch), dx = -Math.sin(yaw) * cp, dy = Math.sin(pitch), dz = -Math.cos(yaw) * cp, want = (W < H ? 6 : 5.6) * (cfg.cam === 1 ? 1.7 : 1), hit = w.ray(px, py, pz, dx, dy, dz, want), goal = Math.max(0.9, hit - 0.28); camD = goal < camD ? goal : camD + (goal - camD) * Math.min(1, dt * 5); cam.position.set(px + dx * camD, Math.max(0.25, py + dy * camD), pz + dz * camD); cam.lookAt(px, py + 0.1, pz); if (mine) mine.rig.visible = !fp && camD > 1.15; for (const c of v.chars) if (c) for (const x of c.extra) x.visible = !(fp && c === mine); firstPerson(fp ? mine : null, dt); if (fp) { const q = Math.max(pitch, -1); cam.position.set(px + Math.sin(yaw) * 0.14, P.y + 1.5 + mine.rig.position.y * 0.6, pz + Math.cos(yaw) * 0.14); cam.lookAt(cam.position.x + Math.sin(yaw) * Math.cos(q), cam.position.y - Math.sin(q), cam.position.z + Math.cos(yaw) * Math.cos(q)); } if (cam.aspect) { const fv = (W < H ? 68 : 58) + (fp ? 10 : 0) + (pred?.run && !cfg.low ? 5 : 0); if (Math.abs(fv - cam.fov) > 0.05) { cam.fov += (fv - cam.fov) * Math.min(1, dt * 6); cam.updateProjectionMatrix(); } }
    v.st.follow(V.copy(P)); v.parts.tick(dt, H * pr); v.snow.tick(t, cam, H * pr); gl.render(v.scene, cam); hud(dt, t, P);
  }
  // watching other players after the third freeze, or while waiting in a private room
  const watchable = i => { const f = snap.p[i * 5 + 4]; return i !== slot && f !== undefined && !(f & 32) && !(f & 256); };
  const hop = d => { const n = meta.r.length; for (let k = 1; k <= n; k++) { const i = ((watch < 0 ? slot : watch) + d * k + n * 3) % n; if (watchable(i)) { watch = i; camD = 3; return; } } watch = -1; };
  function spectate(spec) {
    const out = spec || (pred?.out && performance.now() > outAt); if (!out || phase !== 'play') { if (watch >= 0 && phase !== 'play' && !spec) { watch = -1; document.body.classList.remove('watch'); $('spec').hidden = true; } if (!spec) return; }
    if (watch < 0 || !watchable(watch)) hop(1); document.body.classList.add('watch'); $('spec').hidden = watch < 0; if (watch >= 0) { $('spN').textContent = meta.r[watch][1]; $('spK').textContent = 'Watching ' + (meta.hu.includes(watch) ? 'a hunter' : 'a seeker') + (snap.p[watch * 5 + 4] & 1 ? ', frozen' : ''); }
  }
  $('spP').onclick = () => hop(-1); $('spX').onclick = () => hop(1);
  // three views: close behind, far behind, and through the character's own eyes
  const nextCam = () => { cfg.cam = (cfg.cam + 1) % 3; saveCfg(); flash(['Close view', 'Far view', 'First person'][cfg.cam], '', 900); if (cfg.cam === 2) pitch = 0.05; else pitch = Math.max(pitch, 0.3); }; $('camB').onclick = nextCam;
  function firstPerson(c, dt) {
    if (!c) { if (hands) hands.visible = false; return; } if (!hands || hands.of !== c) { hands?.removeFromParent(); hands = new T.Group(); hands.of = c; for (const s of ['AL', 'AR']) { const m = new T.Mesh(c.m[s].geometry, c.m[s].material); m.userData.keep = 1; m.position.set(s === 'AL' ? -0.3 : 0.3, -0.34, -0.22); hands.add(m); if (meta.hu.includes(c.i)) for (const g of c.m[s].children) hands.children[hands.children.length - 1].add(g.clone()); } cam.add(hands); }
    if (cam.parent !== view.scene) view.scene.add(cam); hands.visible = true; const w = Math.sin(c.ph) * Math.min(1, c.sp / 5) * 0.06, reach = c.act > 0 ? 0.16 : 0; hands.children.forEach((m, i) => { m.rotation.set(1.32 + (i ? w : -w) * 2, 0, i ? -0.18 : 0.18); m.position.y = -0.36 + (i ? w : -w) * 0.6; m.position.z += (-0.22 - reach - m.position.z) * Math.min(1, dt * 16); });
  }

  let ht = 0; function hud(dt, t, P) {
    if (screen !== 'hud') return; const r = role(); if (performance.now() > flashT && $('msg').firstChild && phase !== 'ready') $('msg').textContent = '';
    const l = Math.max(0, snap.l / Q - (performance.now() - gotAt) / 1000), s = Math.ceil(l);
    if (phase === 'ready' && s !== lastSec) { lastSec = s; if (s <= 3 && s > 0) { $('msg').replaceChildren(String(s), el('small', { textContent: r === 'h' ? 'Freeze every seeker before time runs out' : 'Stay free. Rescue frozen teammates.' })); A.play('beep'); } }
    if (phase === 'play') { if (s !== lastSec) { lastSec = s; $('tm').textContent = (s / 60 | 0) + ':' + String(s % 60).padStart(2, '0'); $('tm').classList.toggle('low', s <= 30); if (s <= 30) A.mode('rush'); if (s <= 5 && s > 0) A.play('beep'); } } else if (phase === 'ready') { $('tm').textContent = '3:00'; $('tm').classList.remove('low'); }
    // who can I act on?
    target = -1; let bd = R.REACH_SHOWN, foe = 99; const p = snap.p; if (r && pred && phase === 'play') for (let i = 0; i < p.length / 5; i++) { if (i === slot) continue; const c = view.chars[i], fl = p[i * 5 + 4]; if (!c || fl & 32) continue; const d = Math.hypot(c.o.position.x - P.x, c.o.position.z - P.z); if (meta.hu.includes(i)) { if (r === 's') foe = Math.min(foe, d); continue; } if (pred.frozen) continue; if (r === 'h' ? fl & 17 : !(fl & 1) || fl & 256) continue; if (d < bd && Math.abs(c.o.position.y - P.y) < 1.8) { bd = d; target = i; } }
    const act = $('act'), on = target >= 0; if (act.hidden === on) { act.hidden = !on; if (on) { act.className = r === 'h' ? 'ice' : 'water'; act.innerHTML = r === 'h' ? icon.ice + 'ICE' : icon.water + 'WATER'; if (document.body.classList.contains('kb')) act.append(el('small', { textContent: 'press E' })); navigator.vibrate?.(15); } }
    if (r === 's' && foe < 14 && !pred?.frozen && phase === 'play') { beat -= dt; if (beat < 0) { beat = 0.45 + foe / 20; A.play('heart', 1 - foe / 18); } }
    $('frost').style.opacity = watch >= 0 ? 0 : pred?.frozen ? 1 : r === 's' && foe < 9 ? (9 - foe) / 26 : 0; const st = $('stam'); if (pred) { st.firstChild.style.width = pred.stam + '%'; st.classList.toggle('t', !!pred.tired); }
    if ((ht -= dt) > 0) return; ht = 0.12; const fz = frozenN(), tot = meta.r.filter((q, i) => !meta.hu.includes(i) && !(p[i * 5 + 4] & 32)).length; $('free').textContent = `${tot - fz} free`; if (r === 's') { const left = R.LIVES - (snap.h?.[slot] || 0); if ($('role').dataset.n !== String(left)) { $('role').dataset.n = left; $('role').innerHTML = 'Seeker' + [0, 1, 2].map(i => `<svg class="${i < left ? '' : 'x'}" viewBox="0 0 24 24" fill="#fff"><path d="M12 21C5 15.5 2 12 2 8a5.5 5.5 0 0 1 10-3 5.5 5.5 0 0 1 10 3c0 4-3 7.5-10 13z"/></svg>`).join(''); $('role').title = left + ' lives left'; } } $('hcN').textContent = snap.c[slot] || 0; $('place').textContent = view.w.place(P);
    const x = $('map').getContext('2d'), k = 208 / (view.w.half * 2); x.clearRect(0, 0, 208, 208); x.drawImage(view.mini, 0, 0); const dot = (c, col, rr) => { x.fillStyle = col; x.strokeStyle = '#fff'; x.lineWidth = 3; x.beginPath(); x.arc(104 + c.x * k, 104 + c.z * k, rr, 0, 7); x.stroke(); x.fill(); };
    for (let i = 0; i < p.length / 5; i++) { if (i === slot) continue; const c = view.chars[i]; if (!c?.o.visible) continue; if (p[i * 5 + 4] & 256) continue; if (p[i * 5 + 4] & 1) dot(c, '#2aa7ee', 6); else if (r === 'h' && meta.hu.includes(i)) dot(c, '#ff5347', 6); } x.save(); x.translate(104 + P.x * k, 104 + P.z * k); x.rotate(-yaw + Math.PI); x.fillStyle = r === 'h' ? '#ff5347' : '#0d3a63'; x.strokeStyle = '#fff'; x.lineWidth = 3; x.beginPath(); x.moveTo(0, -12); x.lineTo(8, 9); x.lineTo(-8, 9); x.closePath(); x.stroke(); x.fill(); x.restore();
  }

  /* ---------- main loop with automatic quality ---------- */
  let last = performance.now(), slow = 0, drawn = 0, clock = 0;
  function tick(now) {
    requestAnimationFrame(tick); if (IW.pause) return; const dt = Math.min(0.1, (now - last) / 1000); last = now; clock += dt;
    if (dt > 0.032) slow++; else slow = Math.max(0, slow - 1.5); if (slow > 50 && !document.hidden) { slow = 0; if (pr > 1.05) { pr = Math.max(1, pr - 0.3); layout(); } else if (gl.shadowMap.enabled) { gl.shadowMap.enabled = false; for (const s of [lob?.scene, view?.scene]) s?.traverse(o => { if (o.material) o.material.needsUpdate = true; }); } else if (pr > 0.7) { pr = 0.7; layout(); } }
    IW.draw(dt);
  }
  IW.draw = dt => {
    if (screen === 'wheel' && meta && snap) drawWheel(); if (view && ['hud', 'res'].includes(screen)) drawMatch(dt, clock); else if (screen === 'wheel' && view) { cam.position.set(Math.sin(clock * 0.1) * 30, 16, Math.cos(clock * 0.1) * 30); cam.lookAt(0, 1, 0); view.st.follow(V.set(0, 0, 0)); view.snow.tick(clock, cam, H * pr); gl.render(view.scene, cam); } else if (lob && !['load', 'boot', 'wheel'].includes(screen)) drawLobby(dt, clock);
    if (screen === 'store' && queue.length && drawn++ % 2 === 0) { const [it, c] = queue.shift(); G.thumb(it, c); }
  };
  IW.shot = () => gl.render(view.scene, cam);
  IW.debug = () => ({ screen, phase, slot, meta, snap, pred, me, view, cam, net, hist: hist.length, set: o => { if ('yaw' in o) yaw = o.yaw; if ('pitch' in o) pitch = o.pitch; if ('keys' in o) keys = o.keys; }, act: doAct, target, watch, hop, nextCam, pid, dolly: () => doll });

  // the phone's back button in the Android app: true when there was something to close
  globalThis.ICE_BACK = () => { if ($('dlg').classList.contains('on')) { close(); return true; } if (screen === 'hud') { settings(true); return true; } if (['store', 'mm', 'private', 'res'].includes(screen)) { if (screen !== 'store') net.leave(); goLobby(); return true; } return ['vote', 'wheel', 'load'].includes(screen); };

  const boot = async () => {
    $('bootBar').style.width = '35%'; await frame(); await Promise.race([document.fonts?.load?.('800 34px "Baloo 2"') ?? 0, new Promise(r => setTimeout(r, 1500))]).catch(() => { }); $('bootBar').style.width = '60%'; await frame(); makeLobby(); $('bootBar').style.width = '85%'; $('bootMsg').textContent = 'Signing in'; await frame();
    const up = net.boot(); let ready; if (net.server) { const slow = setTimeout(() => { $('bootMsg').replaceChildren('Still trying to reach the server', ...(globalThis.ICE_APP ? [el('br'), el('button', { class: 'btn white', style: 'margin-top:14px', textContent: 'Play offline', onclick: goOffline })] : [])); }, 6000); await up; clearTimeout(slow); ready = !app.need; } else { const c = globalThis.claude?.use ? await cloudOpen() : false; if (!c) { const l = disk.get('icewater.last'); if (l && others().includes(l)) pick(l); } ready = !!me.name; }
    ready ? show('lobby') : login(); doll.wear(me.cos); redraw(); requestAnimationFrame(tick);
  };
  boot();
})();
