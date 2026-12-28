// ICE WATER - online play without a server. Players find each other through free public MQTT message services and
// then connect directly to the match host (WebRTC). If a network blocks that, the same messages go through the
// message services instead, a little slower. The result has the same shape as claude.ai rooms, so RoomNet uses either.
(() => {
  const IW = globalThis.IW, VERSION = 1; // raise it when match rules change, so old pages do not join new matches
  const Q = new URLSearchParams(location.search), TEST = ['localhost', '127.0.0.1'].includes(location.hostname) && Q.get('mq');
  const BROKERS = TEST ? TEST.split(',') : ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt', 'wss://test.mosquitto.org:8081/mqtt'];
  const ICE = { iceServers: TEST ? [] : [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }, { urls: ['turn:eu-0.turn.peerjs.com:3478', 'turn:us-0.turn.peerjs.com:3478'], username: 'peerjs', credential: 'peerjsp' }] };
  const enc = new TextEncoder(), dec = new TextDecoder(), hex = b => [...b].map(v => v.toString(16).padStart(2, '0')).join(''), rid = n => hex(crypto.getRandomValues(new Uint8Array(n)));

  /* ---------- the few MQTT 3.1.1 messages we need, one line per service ---------- */
  const str = s => { const b = enc.encode(s); return [b.length >> 8, b.length & 255, ...b]; };
  const packet = (type, ...parts) => { let n = 0; for (const p of parts) n += p.length; const len = []; let k = n; do { let d = k % 128; k = Math.floor(k / 128); if (k) d |= 128; len.push(d); } while (k); const o = new Uint8Array(1 + len.length + n); o[0] = type; o.set(len, 1); let at = 1 + len.length; for (const p of parts) { o.set(p, at); at += p.length; } return o; };
  class Line {
    constructor(url, hub) { this.url = url; this.hub = hub; this.ready = false; this.wait = 1500; this.open(); }
    open() {
      let ws; try { ws = new WebSocket(this.url, 'mqtt'); } catch { return; } this.ws = ws; this.buf = new Uint8Array(0); ws.binaryType = 'arraybuffer';
      ws.onopen = () => this.raw(packet(0x10, str('MQTT'), [4, 2, 0, 60], str('icew_' + rid(8))));
      ws.onmessage = e => { const b = new Uint8Array(e.data); if (this.buf.length) { const j = new Uint8Array(this.buf.length + b.length); j.set(this.buf); j.set(b, this.buf.length); this.buf = j; } else this.buf = b; this.parse(); };
      ws.onclose = () => { this.ready = false; clearInterval(this.ping); this.hub.change(); setTimeout(() => this.open(), this.wait); this.wait = Math.min(30000, this.wait * 1.7); };
    }
    raw(b) { if (this.ws.readyState === 1) this.ws.send(b); }
    sub(t) { if (this.ready) this.raw(packet(0x82, [0, 1], str(t), [0])); } unsub(t) { if (this.ready) this.raw(packet(0xa2, [0, 2], str(t))); }
    pub(t, m) { if (this.ready && this.ws.bufferedAmount < 60000) this.raw(packet(0x30, str(t), m)); }
    parse() {
      for (;;) {
        const b = this.buf; let len = 0, mul = 1, i = 1; if (b.length < 2) return; for (; ; i++) { if (i >= b.length) return; len += (b[i] & 127) * mul; mul *= 128; if (!(b[i] & 128)) break; if (i > 4) return this.ws.close(); }
        const s = i + 1; if (len > 65536) return this.ws.close(); if (b.length < s + len) return; const type = b[0] >> 4, d = b.slice(s, s + len); this.buf = b.slice(s + len);
        if (type === 2) { if (d[1]) return this.ws.close(); this.ready = true; this.wait = 1500; for (const t of this.hub.topics.keys()) this.sub(t); this.ping = setInterval(() => this.raw(new Uint8Array([0xc0, 0])), 30000); this.hub.change(); }
        else if (type === 3) { const n = (d[0] << 8) + d[1]; this.hub.topics.get(dec.decode(d.slice(2, 2 + n)))?.(d.slice(2 + n)); }
      }
    }
  }
  class Hub {
    constructor() { this.topics = new Map(); this.up = new Set(); this.lines = BROKERS.map(u => new Line(u, this)); }
    get ready() { return this.lines.some(l => l.ready); } change() { for (const f of this.up) f(); }
    listen(t, fn) { this.topics.set(t, fn); for (const l of this.lines) l.sub(t); } drop(t) { this.topics.delete(t); for (const l of this.lines) l.unsub(t); }
    send(t, m, most = 9) { for (const l of this.lines) if (l.ready && most-- > 0) l.pub(t, m); }
  }
  // the topic and the key both come from the room name, so a private code itself is never sent
  const secrets = async name => { const id = `icewater:v${VERSION}:${name}`, h = new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode('topic|' + id))), k = await crypto.subtle.importKey('raw', enc.encode(id), 'PBKDF2', false, ['deriveKey']), key = await crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode('icewater'), iterations: name.startsWith('p-') ? 120000 : 1000 }, k, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    return { topic: 'icewater/v' + VERSION + '/' + hex(h.slice(0, 12)), seal: async v => { const iv = crypto.getRandomValues(new Uint8Array(12)), c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(v)))), o = new Uint8Array(12 + c.length); o.set(iv); o.set(c, 12); return o; }, open: async b => { try { return JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(0, 12) }, key, b.slice(12)))); } catch { return null; } } }; };

  const FAST = new Set(['s', 'i', 'a']); // positions and controls: newest wins, may be lost. Everything else must arrive.
  const gathered = pc => new Promise(r => { if (pc.iceGatheringState === 'complete') return r(); const t = setTimeout(r, 1800); pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); r(); } }); });

  class Room {
    constructor(net, name, sec) {
      Object.assign(this, { net, hub: net.hub, name, sec, me: net.id, slow: {}, fast: {}, sv: 1, fv: 1, all: new Map(), links: new Map(), direct: /^[mp]-/.test(name), on: true, out: 0, sentF: 0, tried: new Map() });
      this.self = { peer: this.me, sameTab: true, isMe: true, kind: 'viewer', by: null, guest: false, presence: {} }; this.hub.listen(sec.topic, b => sec.open(b).then(m => { if (m && this.on) this.hear(m); })); this.tell(1); net.rooms.add(this);
    }
    peers() { return [this.self, ...[...this.all.values()].map(p => p.view)]; }
    connected() { return this.hub.ready; }
    async post(m, most) { const b = await this.sec.seal({ f: this.me, ...m }); this.hub.send(this.sec.topic, b, most); }
    tell(ask) { this.lastTell = Date.now(); return this.post({ t: 'p', v: this.sv, d: this.slow, ...(ask ? { r: 1 } : {}) }); }
    async presence(patch) {
      if (!this.on) return; let slow = false, fast = false; for (const k in patch) { const F = this.direct && FAST.has(k), box = F ? this.fast : this.slow, v = patch[k]; if (v === null || v === undefined) { if (k in box) { delete box[k]; F ? fast = true : slow = true; } } else if (F) { box[k] = v; fast = true; } else if (JSON.stringify(box[k]) !== JSON.stringify(v)) { box[k] = v; slow = true; } }
      this.self.presence = { ...this.slow, ...this.fast };
      if (slow) { this.sv++; const m = JSON.stringify({ t: 'p', v: this.sv, d: this.slow }); for (const l of this.links.values()) if (l.r?.readyState === 'open') l.r.send(m); if (!this.out) this.out = setTimeout(() => { this.out = 0; if (this.on) this.tell(); }, 90); }
      if (fast) { this.fv++; const m = JSON.stringify({ t: 'f', v: this.fv, d: this.fast }); for (const l of this.links.values()) if (l.f?.readyState === 'open' && l.f.bufferedAmount < 20000) l.f.send(m);
        const now = Date.now(); if (now - this.sentF > 125 && this.far()) { this.sentF = now; this.post({ t: 'f', v: this.fv, d: this.fast }, 2); } }
    }
    // is there somebody who needs our fast updates but has no direct line yet?
    far() { const linked = p => this.links.get(p.id)?.f?.readyState === 'open'; for (const p of this.all.values()) if ((this.slow.m || p.slow.m) && !linked(p)) return true; return false; }
    hear(m, id) {
      const f = id || m.f; if (typeof f !== 'string' || f.length !== 16 || f === this.me) return; if (m.to && m.to !== this.me) return; if (m.t === 'b') { this.gone(f); return; }
      let p = this.all.get(f); if (!p) { if (this.all.size > 150 || !['p', 'f'].includes(m.t)) { if (m.t !== 'o' && m.t !== 'n') return; } else { p = { id: f, slow: {}, fast: {}, sv: 0, fv: 0 }; this.all.set(f, p); } } if (p) p.seen = Date.now();
      if (m.t === 'p' && Number.isFinite(m.v) && m.d && typeof m.d === 'object') { if (m.v > p.sv) { p.sv = m.v; p.slow = m.d; this.view(p); } if (m.r) setTimeout(() => this.on && this.tell(), Math.random() * 250); if (this.direct && p.slow.m && !this.slow.m) this.dial(f); }
      if (m.t === 'f' && Number.isFinite(m.v) && m.d && typeof m.d === 'object' && m.v > p.fv) { p.fv = m.v; p.fast = m.d; this.view(p); }
      if (m.t === 'o' && typeof m.s === 'string') this.answer(f, m).catch(() => { }); if (m.t === 'n') { const l = this.links.get(f); if (l && l.n === m.n && !l.got && typeof m.s === 'string') { l.got = true; l.pc.setRemoteDescription({ type: 'answer', sdp: m.s }).catch(() => this.cut(f, l)); } }
    }
    view(p) { if (!p.view) p.view = { peer: p.id, sameTab: false, isMe: false, kind: 'viewer', by: null, guest: false, presence: {} }; p.view = { ...p.view, presence: { ...p.slow, ...p.fast } }; }
    gone(id) { this.all.delete(id); const l = this.links.get(id); if (l) this.cut(id, l); }
    cut(id, l) { if (this.links.get(id) === l) this.links.delete(id); clearTimeout(l.t); try { l.pc.close(); } catch { } }
    wire(id, l, ch) { l[ch.label === 'f' ? 'f' : 'r'] = ch; ch.onmessage = e => { try { if (e.data.length < 20000) this.hear(JSON.parse(e.data), id); } catch { } }; const up = () => { clearTimeout(l.t); if (ch.label !== 'f') ch.send(JSON.stringify({ t: 'p', v: this.sv, d: this.slow })); }; if (ch.readyState === 'open') up(); else ch.onopen = up; }
    link(id) { const old = this.links.get(id); if (old) this.cut(id, old); const l = { pc: new RTCPeerConnection(ICE) }; this.links.set(id, l); l.t = setTimeout(() => this.cut(id, l), 15000); l.pc.onconnectionstatechange = () => { if (['failed', 'closed'].includes(l.pc.connectionState)) this.cut(id, l); }; return l; }
    async dial(id) {
      if (typeof RTCPeerConnection === 'undefined' || this.links.has(id) || Date.now() - (this.tried.get(id) || 0) < 5000) return; this.tried.set(id, Date.now()); const l = this.link(id); l.n = rid(6); this.wire(id, l, l.pc.createDataChannel('r')); this.wire(id, l, l.pc.createDataChannel('f', { ordered: false, maxRetransmits: 0 }));
      try { await l.pc.setLocalDescription(await l.pc.createOffer()); await gathered(l.pc); const go = () => this.on && this.links.get(id) === l && !l.got && this.post({ t: 'o', to: id, n: l.n, s: l.pc.localDescription.sdp }); go(); setTimeout(go, 2500); setTimeout(go, 6000); } catch { this.cut(id, l); }
    }
    async answer(id, m) { if (!this.slow.m || typeof RTCPeerConnection === 'undefined') return; const old = this.links.get(id); if (old?.n === m.n) { if (old.sdp) this.post({ t: 'n', to: id, n: m.n, s: old.sdp }); return; } if (this.links.size > 24) return; const l = this.link(id); l.n = m.n; l.pc.ondatachannel = e => this.wire(id, l, e.channel); await l.pc.setRemoteDescription({ type: 'offer', sdp: m.s }); await l.pc.setLocalDescription(await l.pc.createAnswer()); await gathered(l.pc); l.sdp = l.pc.localDescription.sdp; this.post({ t: 'n', to: id, n: m.n, s: l.sdp }); }
    beat(now) { if (now - this.lastTell > 4000) this.tell(); for (const p of this.all.values()) if (now - p.seen > 14000 || (!this.hub.ready && now - p.seen > 30000)) this.gone(p.id); if (this.direct && !this.slow.m) for (const p of this.all.values()) if (p.slow.m) this.dial(p.id); }
    async leave() { if (!this.on) return; await this.post({ t: 'b' }); this.on = false; for (const [id, l] of this.links) this.cut(id, l); this.all.clear(); this.hub.drop(this.sec.topic); this.net.rooms.delete(this); this.net.open.delete(this.name); }
  }

  // resolves when a message service answers; with null after 8 s, and then calls back(root) if one answers later
  IW.p2p = back => new Promise(done => {
    if (!globalThis.crypto?.subtle || typeof WebSocket === 'undefined') return done(null); const net = { hub: new Hub(), id: rid(8), rooms: new Set(), open: new Map() }; let late = false;
    net.join = name => { let r = net.open.get(name); if (!r) { r = secrets(name).then(s => new Room(net, name, s)); net.open.set(name, r); } return r; };
    IW.clock(() => { const now = Date.now(); if (now - (net.b || 0) < 500) return; net.b = now; for (const r of net.rooms) r.beat(now); }); addEventListener('pagehide', () => { for (const r of net.rooms) if (r.bye) net.hub.send(r.sec.topic, r.bye); });
    const up = async () => { if (!net.hub.ready) return; net.hub.up.delete(up); const lobby = await net.join('lobby'), root = { join: net.join, connected: () => net.hub.ready, peers: () => lobby.peers(), presence: p => lobby.presence(p), net }; late ? back(root) : done(root); }; net.hub.up.add(up); setTimeout(() => { late = true; done(null); }, 8000);
    // the goodbye is sealed in advance, because a closing page has no time to encrypt
    const add = net.rooms.add.bind(net.rooms); net.rooms.add = r => { r.sec.seal({ f: net.id, t: 'b' }).then(b => { r.bye = b; }); return add(r); };
  });
})();
