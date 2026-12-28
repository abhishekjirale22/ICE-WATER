// ICE WATER - map layouts, collision, movement and navigation. Shared by browser and server.
(() => {
  const IW = globalThis.IW, R = IW.RULES;
  const RAD = 0.4, TALL = 1.7, STEP = 0.46, CELL = 4, GRAV = 21, JUMP = 7.5, DT = 1 / R.TICK;
  IW.BODY = { RAD, TALL, STEP };

  /* ---------- map builder: every call records something to draw and/or something solid ---------- */
  class Builder {
    constructor(half, seed) { this.half = half; this.cols = []; this.vis = []; this.locs = []; this.rnd = IW.rng(seed); this.keep = []; }
    solid(x, z, w, d, y0, y1, extra) { this.cols.push({ x, z, hx: w / 2, hz: d / 2, y0, y1, ...extra }); return this; }
    // o: y, snow, ghost (no collision), hide (no drawing), mat: solid|lit|ice
    box(x, z, w, d, h, color, o = {}) {
      const y = o.y || 0;
      if (!o.ghost) this.solid(x, z, w, d, y, y + h);
      if (!o.hide) {
        this.vis.push({ t: 'box', x, y: y + h / 2, z, w, h, d, c: color, mat: o.mat, ry: o.ry, rx: o.rx, rz: o.rz });
        if (o.snow) this.vis.push({ t: 'box', x, y: y + h + 0.06, z, w: w + 0.16, h: 0.2, d: d + 0.16, c: '#f7fbff' });
      }
      return this;
    }
    cyl(x, z, r, h, color, o = {}) {
      const y = o.y || 0;
      if (!o.ghost) this.cols.push({ x, z, hx: r, hz: r, y0: y, y1: y + h, r });
      this.vis.push({ t: 'cyl', x, y: y + h / 2, z, r, r2: o.r2 ?? r, h, c: color, n: o.n || 14, mat: o.mat, rx: o.rx, rz: o.rz });
      if (o.snow) this.vis.push({ t: 'cyl', x, y: y + h + 0.08, z, r: r * 1.04, r2: r * 0.9, h: 0.2, c: '#f7fbff', n: o.n || 14 });
      return this;
    }
    ball(x, y, z, r, color, o = {}) { this.vis.push({ t: 'ball', x, y, z, r, c: color, sx: o.sx, sy: o.sy, sz: o.sz, mat: o.mat, n: o.n }); return this; }
    cone(x, y, z, r, h, color, o = {}) { this.vis.push({ t: 'cyl', x, y: y + h / 2, z, r, r2: 0.02, h, c: color, n: o.n || 8, mat: o.mat, rx: o.rx, rz: o.rz }); return this; }
    // ramp rises from y0 to y1 toward dir ('n' = -z, 's' = +z, 'e' = +x, 'w' = -x)
    ramp(x, z, w, d, y0, y1, dir, color) {
      this.cols.push({ x, z, hx: w / 2, hz: d / 2, y0: 0, y1, ramp: dir, r0: y0, r1: y1 });
      this.vis.push({ t: 'ramp', x, z, w, d, y0, y1, dir, c: color });
      return this;
    }
    // straight wall along an axis with door gaps; doors are offsets from the wall's middle
    wall(x1, z1, x2, z2, h, color, o = {}) {
      const alongX = Math.abs(x2 - x1) > Math.abs(z2 - z1), th = o.th || 0.34, y = o.y || 0, gap = o.gap || 2.6, dh = o.dh || 2.8;
      const a = alongX ? Math.min(x1, x2) : Math.min(z1, z2), b = alongX ? Math.max(x1, x2) : Math.max(z1, z2), mid = (a + b) / 2;
      const doors = (o.doors || []).map(q => mid + q).sort((p, q) => p - q);
      const put = (s, e, yy, hh, win) => {
        if (e - s < 0.02) return;
        const c = (s + e) / 2, len = e - s, px = alongX ? c : x1, pz = alongX ? z1 : c;
        this.box(px, pz, alongX ? len : th, alongX ? th : len, hh, color, { y: yy });
        if (win && o.win && len > 2.4) {
          const n = Math.max(1, Math.floor(len / 3.4));
          for (let i = 0; i < n; i++) {
            const q = s + len * (i + 0.5) / n, lit = this.rnd() < (o.lit ?? 0.55);
            for (let fy = y + 1.35; fy + 1.2 < y + h; fy += 3.6) {
              this.box(alongX ? q : px, alongX ? pz : q, alongX ? 1.5 : th + 0.16, alongX ? th + 0.16 : 1.5, 1.35, '#f4f8fb', { y: fy - 0.08, ghost: 1 });
              this.box(alongX ? q : px, alongX ? pz : q, alongX ? 1.22 : th + 0.22, alongX ? th + 0.22 : 1.22, 1.1, lit ? '#ffd98a' : '#7fb4d4', { y: fy + 0.04, ghost: 1, mat: lit ? 'lit' : 0 });
            }
          }
        }
      };
      let s = a;
      for (const q of doors) { put(s, q - gap / 2, y, h, 1); if (h > dh) put(q - gap / 2, q + gap / 2, y + dh, h - dh); s = q + gap / 2; }
      put(s, b, y, h, 1);
      return this;
    }
    // doors: {n:[offsets], s:[], e:[], w:[]}
    house(x, z, w, d, h, color, o = {}) {
      const D = o.doors || {}, x0 = x - w / 2, x1 = x + w / 2, z0 = z - d / 2, z1 = z + d / 2, k = { win: o.win ?? 1, lit: o.lit, y: o.y };
      this.wall(x0, z0, x1, z0, h, color, { ...k, doors: D.n }).wall(x0, z1, x1, z1, h, color, { ...k, doors: D.s });
      this.wall(x0, z0, x0, z1, h, color, { ...k, doors: D.w }).wall(x1, z0, x1, z1, h, color, { ...k, doors: D.e });
      if (!o.y) this.vis.push({ t: 'box', x, y: 0.03, z, w: w - 0.3, h: 0.05, d: d - 0.3, c: o.floor || '#c79a6b' });
      const top = (o.y || 0) + h;
      this.box(x, z, w + 0.7, d + 0.7, 0.3, o.roofColor || '#54708c', { y: top, snow: 1 });
      if (o.gable) {
        this.vis.push({ t: 'gable', x, y: top + 0.36, z, w: w + 1, d: d + 1, h: o.gable, c: '#f7fbff' });
        this.solid(x, z, w * 0.5, d * 0.9, top, top + o.gable * 0.8);
      }
      this.keep.push([x, z, w / 2 + 1.6, d / 2 + 1.6]);
      return this;
    }
    // covered passage, axis 'x' or 'z'
    tunnel(x, z, len, w, axis, color, o = {}) {
      const h = o.h || 2.9, X = axis === 'x', t = 0.5;
      const A = X ? [x - len / 2, z - w / 2 - t / 2, x + len / 2, z - w / 2 - t / 2] : [x - w / 2 - t / 2, z - len / 2, x - w / 2 - t / 2, z + len / 2];
      const B = X ? [x - len / 2, z + w / 2 + t / 2, x + len / 2, z + w / 2 + t / 2] : [x + w / 2 + t / 2, z - len / 2, x + w / 2 + t / 2, z + len / 2];
      this.wall(...A, h, color, { doors: o.a, th: t, dh: 2.6 }).wall(...B, h, color, { doors: o.b, th: t, dh: 2.6 });
      this.box(x, z, X ? len : w + 2 * t, X ? w + 2 * t : len, 0.45, color, { y: h, snow: 1 });
      const n = Math.floor(len / 6);
      for (let i = 0; i < n; i++) { const q = (i + 0.5) / n * len - len / 2; this.box(X ? x + q : x, X ? z : z + q, 0.5, 0.5, 0.12, o.lamp || '#ffe2a0', { y: h - 0.12, ghost: 1, mat: 'lit' }); }
      this.keep.push([x, z, (X ? len : w) / 2 + 2.5, (X ? w : len) / 2 + 2.5]);
      return this;
    }
    pine(x, z, s = 1) {
      this.cyl(x, z, 0.32 * s, 1.5 * s, '#7a4d2e', { n: 7, mat: 'leaf' });
      const g = ['#1f7f74', '#2a8f7c', '#197068'][this.rnd() * 3 | 0];
      for (let i = 0; i < 3; i++) {
        this.cone(x, (1.1 + i * 1.15) * s, z, (1.75 - i * 0.42) * s, 1.9 * s, g, { n: 8, mat: 'leaf' });
        this.cone(x, (1.72 + i * 1.15) * s, z, (1.22 - i * 0.36) * s, 1.36 * s, '#f4fbff', { n: 8, mat: 'leaf' });
      }
      return this;
    }
    rock(x, z, s = 1, c = '#8296ab') { this.cols.push({ x, z, hx: s * 0.9, hz: s * 0.9, y0: 0, y1: s * 1.15, r: s * 0.9 }); this.ball(x, s * 0.35, z, s, c, { n: 1, sy: 0.85 }); this.ball(x, s * 0.72, z, s * 0.8, '#f7fbff', { n: 1, sy: 0.6 }); return this; }
    crate(x, z, s = 1.1, y = 0) { this.box(x, z, s, s, s, '#c58a4d', { y, snow: !y }); this.box(x, z, s + 0.06, s + 0.06, 0.14, '#8d5c2c', { y: y + s * 0.42, ghost: 1 }); return this; }
    barrel(x, z, c = '#e0603d') { this.cyl(x, z, 0.5, 1.15, c, { n: 12, snow: 1 }); this.cyl(x, z, 0.53, 0.1, '#ffffff', { y: 0.5, ghost: 1, n: 12 }); return this; }
    lamp(x, z) { this.cyl(x, z, 0.12, 3.8, '#33475c', { n: 7 }); this.ball(x, 4, z, 0.34, '#ffe6a3', { mat: 'lit' }); this.ball(x, 4.28, z, 0.3, '#f7fbff', { sy: 0.5 }); return this; }
    bench(x, z, alongZ) { this.box(x, z, alongZ ? 0.6 : 2, alongZ ? 2 : 0.6, 0.5, '#a9693f', { snow: 1 }); return this; }
    car(x, z, c, alongZ) {
      const w = alongZ ? 1.9 : 4, d = alongZ ? 4 : 1.9;
      this.box(x, z, w, d, 0.75, c, { y: 0.32, hide: 0 }); this.solid(x, z, w, d, 0, 1.05);
      this.box(x, z, alongZ ? 1.6 : 2.1, alongZ ? 2.1 : 1.6, 0.62, '#bfe2f5', { y: 1.07, snow: 1 });
      for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) this.vis.push({ t: 'cyl', x: x + a * w * (alongZ ? 0.46 : 0.3), y: 0.36, z: z + b * d * (alongZ ? 0.3 : 0.46), r: 0.36, r2: 0.36, h: 0.3, c: '#26303c', n: 10, [alongZ ? 'rz' : 'rx']: Math.PI / 2 });
      return this;
    }
    snowman(x, z) {
      this.cols.push({ x, z, hx: 0.65, hz: 0.65, y0: 0, y1: 2, r: 0.65 });
      this.ball(x, 0.55, z, 0.72, '#ffffff').ball(x, 1.4, z, 0.5, '#ffffff').ball(x, 2, z, 0.36, '#ffffff');
      this.ball(x - 0.12, 2.08, z + 0.32, 0.05, '#222b36').ball(x + 0.12, 2.08, z + 0.32, 0.05, '#222b36').ball(x, 1.98, z + 0.42, 0.09, '#ff8a2a', { sz: 2 });
      this.cyl(x, z, 0.4, 0.16, '#ff5a4f', { y: 1.68, ghost: 1 }); return this;
    }
    drift(x, z, r) { this.ball(x, -r * 0.18, z, r, '#f3f9ff', { sy: 0.38, n: 3 }); return this; }
    tent(x, z, c) { this.vis.push({ t: 'gable', x, y: 0.02, z, w: 3.4, d: 4, h: 2.6, c }); this.solid(x, z, 2, 3.8, 0, 1.9); this.keep.push([x, z, 2.6, 3]); return this; }
    loc(name, x, z, y = 0, r = 9) { this.locs.push({ name, x, z, y, r }); return this; }
    free(x, z, r) {
      if (Math.abs(x) > this.half - 2.5 || Math.abs(z) > this.half - 2.5) return false;
      for (const k of this.keep) if (Math.abs(x - k[0]) < k[2] + r && Math.abs(z - k[1]) < k[3] + r) return false;
      for (const c of this.cols) if (Math.abs(x - c.x) < c.hx + r + 1.1 && Math.abs(z - c.z) < c.hz + r + 1.1) return false;
      return true;
    }
    scatter(n, r, fn) { for (let i = 0, k = 0; i < n * 14 && k < n; i++) { const x = (this.rnd() * 2 - 1) * this.half, z = (this.rnd() * 2 - 1) * this.half; if (this.free(x, z, r)) { fn(x, z, k++); } } return this; }
    // solid border: drawn as cliffs, with an invisible wall 60 m high in front of them
    edge(rock, tip) {
      const H = this.half;
      for (const [x, z, w, d] of [[0, -H - 1, H * 2 + 6, 2], [0, H + 1, H * 2 + 6, 2], [-H - 1, 0, 2, H * 2 + 6], [H + 1, 0, 2, H * 2 + 6]]) this.solid(x, z, w, d, -5, 60, { edge: 1 });
      for (let s = 0; s < 4; s++) for (let q = -H - 3; q <= H + 3; q += 4.4) {
        const o = H + 2.9 + this.rnd() * 1.3, r = 3 + this.rnd() * 1.1, h = 5 + this.rnd() * 5.5, x = s < 2 ? q : s === 2 ? -o : o, z = s < 2 ? (s ? o : -o) : q;
        this.vis.push({ t: 'cyl', x, y: h / 2 - 0.2, z, r, r2: r * 0.55, h, c: rock, n: 6 });
        this.vis.push({ t: 'cyl', x, y: h + 0.35, z, r: r * 0.68, r2: r * 0.2, h: 1.2, c: tip, n: 6 });
      }
      return this;
    }
  }

  /* ---------- the five maps ---------- */
  const PAL = {
    city: { sky: ['#5b6fb8', '#ffb7a8'], fog: '#e6bcc4', sun: '#ffd2b0', amb: '#a9b8ea', ground: '#e9eefa', dir: [-0.5, 0.75, 0.45] },
    forest: { sky: ['#3f9fc4', '#d9f3ea'], fog: '#c6e6e6', sun: '#fff0cf', amb: '#9fd0dc', ground: '#eef7fa', dir: [0.45, 0.8, 0.35] },
    school: { sky: ['#6b7fae', '#dcd3ee'], fog: '#cfcbe4', sun: '#ffe9d6', amb: '#b3b6e0', ground: '#eceefa', dir: [0.35, 0.85, 0.5] },
    mountain: { sky: ['#1f7fd6', '#bfe8ff'], fog: '#c3e3f7', sun: '#fffbe8', amb: '#9cc8f0', ground: '#f6fbff', dir: [0.5, 0.8, 0.4] },
    factory: { sky: ['#b0567a', '#ffcf8f'], fog: '#efb596', sun: '#ffc98a', amb: '#b9a3cf', ground: '#f3e9ea', dir: [-0.6, 0.55, 0.4] }
  };

  const LAYOUT = {
    city() {
      const m = new Builder(42, 11);
      // town hall with an upper gallery
      m.house(0, -32, 24, 13, 7.2, '#e9a27e', { doors: { s: [-6, 6], e: [0], w: [0] }, floor: '#a35f4a', gable: 3 });
      m.box(-4.5, -32, 14.6, 12.3, 0.25, '#8a5a44', { y: 3.4 }).ramp(6.8, -36.6, 8, 2.8, 0, 3.65, 'w', '#b5795e');
      m.box(-9, -34, 1.2, 4, 1, '#7a4d2e', { y: 3.65 }).box(3, -30, 3, 1.2, 1, '#7a4d2e').crate(-8, -30).crate(-2, -35, 1.1, 3.65);
      m.loc('Town hall', 0, -31).loc('Hall gallery', -5, -31, 3.65, 5);
      // cafe
      m.house(-22, -13, 14, 10, 3.8, '#6fc0c8', { doors: { e: [0], s: [-3], n: [3] }, gable: 2.2 });
      m.box(-25, -13, 4, 1, 1.05, '#8d5c2c').cyl(-19, -15, 0.7, 0.95, '#ffffff').cyl(-20, -10.5, 0.7, 0.95, '#ffffff').loc('Cosy cafe', -22, -11.5);
      // apartments, three flats joined inside
      m.house(-31, 14, 14, 24, 7.2, '#d98aa0', { doors: { e: [-8, 6], w: [0], n: [0], s: [2] }, floor: '#b98d6a' });
      m.wall(-38, 6, -24, 6, 3.6, '#f0cdd4', { doors: [-3] }).wall(-38, 17, -24, 17, 3.6, '#f0cdd4', { doors: [3] });
      m.box(-36.5, 9, 2, 3, 0.8, '#5d86c4').box(-26, 21, 2.4, 1.6, 1, '#5d86c4').box(-35, 23, 3, 1.2, 1.9, '#8d5c2c').loc('Apartments', -31, 12);
      // bakery makes a narrow alley against the flats
      m.house(-15.5, 19, 10, 15, 3.8, '#f4c667', { doors: { e: [-4, 4], n: [0], w: [2] }, gable: 2.4 });
      m.box(-16, 17, 1.2, 6, 1.05, '#ffffff').box(-18.5, 25, 3, 1.4, 1.9, '#8d5c2c').loc('Bakery', -14, 19);
      m.crate(-23, 10.4, 1).crate(-21.3, 16, 1).barrel(-23.2, 25).loc('Back alley', -22, 20, 0, 4);
      // car park
      m.box(28, -20, 22, 20, 0.4, '#7f91a6', { y: 3.6, snow: 1 });
      for (const x of [18, 24.7, 31.4, 38]) for (const z of [-29, -20, -11]) m.box(x, z, 0.8, 0.8, 3.6, '#93a4b7');
      m.wall(18, -29.6, 38, -29.6, 1.2, '#93a4b7', { doors: [0] });
      m.car(21.4, -25, '#ff7a5c', 1).car(28, -25, '#57b6e8', 1).car(34.6, -25, '#ffd05a', 1).car(28, -14.6, '#7fcf8b', 1).car(34.8, -15, '#c98be0', 1);
      m.keep.push([28, -20, 12, 11]); m.loc('Car park', 28, -20, 0, 11);
      // metro tunnel along the south edge
      m.tunnel(0, 37, 52, 4, 'x', '#7689a8', { a: [-14, 2, 16], b: [] }).crate(-8, 38.2, 1).crate(10, 35.9, 1).barrel(20, 38.3).loc('Metro tunnel', 0, 37, 0, 12);
      // toy shop and market
      m.house(27, 22, 16, 11, 3.8, '#8fd08a', { doors: { n: [-3], w: [0], s: [4] }, gable: 2.4 });
      m.box(27, 22, 6, 0.9, 1.6, '#ff8f6b').box(32.5, 22, 0.9, 5, 1.6, '#ff8f6b').crate(21.5, 25.5, 1).loc('Toy shop', 27, 24.5);
      for (const [x, z, c] of [[14, -2, '#ff6f61'], [20, -2, '#ffc83d'], [26, -2, '#57b6e8'], [17, 6, '#7fcf8b'], [23, 6, '#e07ab4']]) {
        m.box(x, z, 3.4, 1.4, 1.05, '#b9834f'); m.box(x, z, 3.9, 2.4, 0.16, c, { y: 2.65, ghost: 1, snow: 1 });
        m.box(x - 1.7, z + 0.9, 0.12, 0.12, 2.65, '#7a4d2e', { ghost: 1 }).box(x + 1.7, z + 0.9, 0.12, 0.12, 2.65, '#7a4d2e', { ghost: 1 });
      }
      m.keep.push([20, 2, 9.5, 6]); m.loc('Winter market', 20, 2, 0, 9);
      // plaza
      m.cyl(0, 0, 3.4, 0.7, '#a9bdd2', { n: 20 }).cyl(0, 0, 3, 0.1, '#8fe0ff', { y: 0.68, ghost: 1, mat: 'ice', n: 20 }).cyl(0, 0, 0.6, 2.6, '#a9bdd2').cone(0, 2.4, 0, 1.5, 2.6, '#bff0ff', { mat: 'ice', n: 7 });
      m.vis.push({ t: 'cyl', x: 0, y: 0.03, z: 0, r: 9.5, r2: 9.5, h: 0.05, c: '#cfdcec', n: 28 }); m.keep.push([0, 0, 8, 8]); m.loc('Fountain plaza', 0, 5.5, 0, 10);
      for (const [x, z] of [[-9, -9], [9, -9], [-9, 9], [9, 9], [0, -20], [14, 14], [-34, -6], [38, 6], [10, 31], [-26, 31]]) m.lamp(x, z);
      m.car(-8, -20.5, '#ff7a5c').car(12, -18, '#57b6e8').car(-34, -30, '#ffd05a', 1).car(38, 12, '#c98be0', 1).bench(-6, 6).bench(6, 6).bench(-7, -4, 1).snowman(6, -7).snowman(-36, -18);
      m.wall(-28, -22, -28, -38, 2, '#b98d6a', { doors: [3] }).loc('North yard', -34, -26);
      return m.scatter(13, 1, (x, z) => m.pine(x, z, 0.9 + m.rnd() * 0.4)).scatter(9, 0.6, (x, z, k) => k % 2 ? m.crate(x, z) : m.barrel(x, z)).edge('#8b9bc2', '#f7fbff');
    },

    forest() {
      const m = new Builder(42, 23);
      m.house(-24, -24, 14, 11, 3.8, '#a86a3c', { doors: { s: [0], e: [0], w: [2] }, gable: 3, floor: '#c79a6b', lit: 0.9 });
      m.wall(-24, -29.5, -24, -22, 3.8, '#c78d58', { doors: [-0.5] }).box(-29, -27, 3, 2, 0.8, '#d8443d').box(-20, -28.4, 3, 1, 1.9, '#7a4d2e').loc('Log cabin', -21.5, -23);
      // watch tower
      m.box(26, -26, 8, 8, 0.35, '#a86a3c', { y: 3.5 });
      for (const [x, z] of [[-3.7, -3.7], [3.7, -3.7], [-3.7, 3.7], [3.7, 3.7]]) m.box(26 + x, -26 + z, 0.5, 0.5, 6.4, '#7a4d2e');
      m.box(26, -26, 9, 9, 0.3, '#54708c', { y: 6.4, snow: 1 }).box(26, -29.8, 7, 0.25, 0.9, '#7a4d2e', { y: 3.85 }).box(29.8, -26, 0.25, 7, 0.9, '#7a4d2e', { y: 3.85 });
      m.ramp(26, -18, 2.8, 8, 0, 3.85, 'n', '#c08a55').crate(24, -27, 1).keep.push([26, -23, 6.5, 11]); m.loc('Watch tower', 26, -26, 3.85, 6).loc('Under the tower', 26, -26, 0, 5);
      // lake
      m.vis.push({ t: 'cyl', x: 2, y: 0.03, z: 4, r: 12.5, r2: 12.5, h: 0.06, c: '#ffffff', n: 30 }, { t: 'cyl', x: 2, y: 0.05, z: 4, r: 11.6, r2: 11.6, h: 0.06, c: '#8fdcf5', n: 30, mat: 'ice' });
      m.keep.push([2, 4, 11, 11]); m.rock(2, 4, 1.5, '#7fc4e0').rock(-3, 8, 0.8, '#7fc4e0').rock(8, 0, 0.9, '#7fc4e0').loc('Frozen lake', 2, 1, 0, 11);
      // ice cave: three linked passages
      m.tunnel(-36, 2, 26, 4, 'z', '#79c6e6', { a: [], b: [-6, 7], lamp: '#c9f6ff' }).tunnel(-27, 14.8, 14, 4, 'x', '#79c6e6', { a: [2], b: [], lamp: '#c9f6ff' });
      m.cone(-37.4, 0, -4, 0.6, 1.7, '#d8f7ff', { mat: 'ice' }).cone(-34.8, 0, 9, 0.6, 1.5, '#d8f7ff', { mat: 'ice' }).loc('Ice cave', -36, 0, 0, 8);
      // hollow log
      m.tunnel(2, -26, 16, 2.8, 'x', '#8d5c36', { a: [], b: [0], h: 2.7, lamp: '#ffd98a' }).loc('Hollow log', 2, -26, 0, 7);
      // frost maze
      const hx = -20, hz = 29, c = '#a5e0f2', W = (a, b, e, f, doors = []) => m.wall(hx + a, hz + b, hx + e, hz + f, 2.7, c, { doors, th: 0.7, dh: 9, gap: 2.8 });
      W(-11, -10, 11, -10, [0]); W(-11, 10, 11, 10, [-6]); W(-11, -10, -11, 10, [4]); W(11, -10, 11, 10, [-5, 6]);
      W(-6.5, -10, -6.5, 5); W(-2, -5, -2, 10, [3]); W(2.6, -10, 2.6, 4.5, [-3]); W(6.8, -4, 6.8, 10, [1]); W(-6.5, -1, -2, -1);
      m.keep.push([hx, hz, 13, 12]); m.loc('Frost maze', hx, hz + 2, 0, 11);
      // camp
      m.tent(22, 22, '#ff8a4c').tent(30, 26, '#57b6e8').tent(24, 32, '#ffd05a').cyl(27, 20, 1.1, 0.35, '#6d7f92', { n: 9 }).cone(27, 0.3, 20, 0.55, 1.4, '#ffb03d', { mat: 'lit' }).keep.push([27, 20, 3, 3]);
      m.box(24.6, 17.4, 3, 0.7, 0.55, '#7a4d2e', { snow: 1 }).loc('Campsite', 27, 23.5, 0, 9);
      // standing stones
      for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2; m.box(31 + Math.cos(a) * 6, 1 + Math.sin(a) * 6, 1.3, 1.3, 2.4 + (i % 3) * 0.7, '#8296ab', { snow: 1 }); }
      m.box(31, 1, 2.4, 1.4, 0.95, '#8296ab', { snow: 1 }).keep.push([31, 1, 6, 6]); m.loc('Standing stones', 31, 3, 0, 7);
      m.wall(10, -36, 10, -30, 2.2, '#8296ab').wall(10, -36, 17, -36, 2.2, '#8296ab', { doors: [0] }).loc('Old ruins', 14, -33, 0, 5);
      m.scatter(16, 1, (x, z) => m.rock(x, z, 0.8 + m.rnd() * 0.6)).scatter(95, 0.5, (x, z) => m.pine(x, z, 0.9 + m.rnd() * 0.7));
      return m.edge('#6fa3b8', '#f7fbff');
    },

    school() {
      const m = new Builder(42, 37), A = '#e8b45c', B = '#f3dfb4', n0 = -36, cz0 = -18, cz1 = -13.5, s1 = 5;
      m.vis.push({ t: 'box', x: 0, y: 0.03, z: -15.5, w: 60, h: 0.05, d: 41, c: '#b7c6c9' });
      // ground floor shell, corridor and rooms
      m.wall(-30, n0, 30, n0, 3.6, A, { win: 1, lit: 0.2, doors: [-7.5, 22] }).wall(-30, n0, -30, s1, 3.6, A, { win: 1, lit: 0.2, doors: [0, 14] }).wall(30, n0, 30, s1, 3.6, A, { win: 1, lit: 0.2, doors: [0, 14] });
      m.wall(-30, s1, 30, s1, 3.6, A, { win: 1, lit: 0.2, doors: [-20, -2.2, 2.2, 21] });
      m.wall(-30, cz0, 30, cz0, 3.6, B, { doors: [-22, -8, 8, 22] }).wall(-30, cz1, 30, cz1, 3.6, B, { doors: [-20, 0, 20] });
      for (const x of [-15, 0, 15]) m.wall(x, n0, x, cz0, 3.6, B, { doors: [x ? 5 : -5] });
      m.wall(-10, cz1, -10, s1, 3.6, B, { doors: [4] }).wall(10, cz1, 10, s1, 3.6, B, { doors: [-4] });
      m.box(0, -4.25, 60.6, 18.6, 0.35, '#8898a8', { y: 3.6, snow: 1 }).box(0, -15.75, 60.6, 4.6, 0.35, '#8898a8', { y: 3.6 }); m.box(0, -27, 60.6, 18.2, 0.35, '#8898a8', { y: 3.6 });
      // classrooms
      for (const cx of [-22.5, -7.5, 7.5, 22.5]) {
        for (let i = 0; i < 6; i++) { const x = cx - 4 + (i % 3) * 4, z = -30 + (i / 3 | 0) * 4.4; m.box(x, z, 1.7, 0.9, 0.1, '#c58a4d', { y: 0.78, ghost: 1 }).solid(x, z, 1.6, 0.9, 0, 0.88); m.box(x - 0.7, z, 0.1, 0.8, 0.78, '#6d7f92', { ghost: 1 }).box(x + 0.7, z, 0.1, 0.8, 0.78, '#6d7f92', { ghost: 1 }); }
        m.box(cx, -35.7, 5, 0.12, 1.6, '#2f6b55', { y: 1.1, ghost: 1 });
      }
      m.loc('Art room', -22.5, -27.8, 0, 7).loc('Maths room', -7.5, -27.8, 0, 7).loc('Science lab', 7.5, -27.8, 0, 7).loc('Music room', 22.5, -27.8, 0, 7).loc('Main corridor', 0, -15.7, 0, 5);
      // library, lockers, canteen
      for (const x of [-27, -23.5, -16.5, -13]) m.box(x, -4, 1, 9, 2.3, '#9a6338').box(x, -4, 1.08, 8.6, 0.4, '#5d86c4', { y: 1.5, ghost: 1 });
      m.loc('Library', -20, -4, 0, 9);
      for (const z of [-9, 0]) for (const x of [-5.5, 5.5]) m.box(x, z, 3.6, 0.9, 2.1, x < 0 ? '#5fa8c9' : '#d97a63');
      m.loc('Locker hall', 0, -4, 0, 8);
      for (const [x, z] of [[15, -8], [15, 0], [21, -8], [25.5, 0]]) m.box(x, z, 4, 1.2, 0.85, '#e8eef2').box(x, z, 3.8, 1, 0.08, '#7fc4a8', { y: 0.86, ghost: 1 });
      m.box(28, -9, 2, 6, 1.1, '#93a4b7').loc('Canteen', 20.5, -3.6, 0, 8);
      // upper floor reached by two outside ramps
      const Y = 3.95;
      m.wall(-30, n0, 30, n0, 3.4, A, { y: Y, win: 1, lit: 0.3 }).wall(-30, cz0, 30, cz0, 3.4, A, { y: Y, win: 1, lit: 0.3, doors: [0] }).wall(-30, n0, -30, cz0, 3.4, A, { y: Y, doors: [6] }).wall(30, n0, 30, cz0, 3.4, A, { y: Y, doors: [6] });
      m.wall(-10, n0, -10, cz0, 3.4, B, { y: Y, doors: [0] }).wall(10, n0, 10, cz0, 3.4, B, { y: Y, doors: [-3] }).box(0, -27, 61, 18.8, 0.35, '#8898a8', { y: Y + 3.4, snow: 1 });
      m.box(-32.2, -21, 4, 3.4, 0.35, '#8898a8', { y: 3.6 }).ramp(-32.2, -14.3, 2.8, 10, 0, Y, 'n', '#93a4b7').box(32.2, -21, 4, 3.4, 0.35, '#8898a8', { y: 3.6 }).ramp(32.2, -14.3, 2.8, 10, 0, Y, 'n', '#93a4b7');
      m.keep.push([-32, -16, 3, 9], [32, -16, 3, 9]);
      for (const [x, z] of [[-24, -30], [-18, -24], [-4, -31], [5, -25], [16, -31], [24, -24]]) m.crate(x, z, 1.1, Y);
      m.box(-22, -33, 6, 1, 2, '#9a6338', { y: Y }).box(3, -21, 5, 1, 2, '#9a6338', { y: Y }).loc('Old dormitory', -20, -27, Y, 8).loc('Upstairs hall', 0, -27, Y, 8).loc('Attic store', 20, -27, Y, 8);
      m.keep.push([0, -15, 32, 23]);
      // gym
      m.house(27, 25, 22, 19, 6, '#c96f5a', { doors: { w: [-4, 5], n: [0], e: [3] }, floor: '#d9a566', lit: 0.2 });
      m.box(21, 20, 3, 2, 0.5, '#5d86c4').box(34, 31, 4, 3, 1, '#5d86c4').box(28, 32.3, 9, 1.4, 0.9, '#c58a4d').cyl(27, 25, 1, 1.05, '#ff8a4c').loc('Gym', 27, 24, 0, 9);
      // boiler tunnel and playground
      m.tunnel(-37, 21, 28, 3.6, 'z', '#8898a8', { b: [-6, 8] }).barrel(-38.2, 17).crate(-36, 27, 1).loc('Boiler tunnel', -37, 21, 0, 8);
      m.box(-18, 16, 0.3, 0.3, 3, '#ff6f61').box(-10, 16, 0.3, 0.3, 3, '#ff6f61').box(-14, 16, 8.4, 0.3, 0.3, '#ff6f61', { y: 3 }).box(-16, 16, 1.2, 0.5, 0.12, '#33475c', { y: 0.7, ghost: 1 }).box(-12, 16, 1.2, 0.5, 0.12, '#33475c', { y: 0.7, ghost: 1 });
      m.box(-14, 27, 3, 3, 0.3, '#57b6e8', { y: 2.2 }); for (const [a, b] of [[-1.3, -1.3], [1.3, -1.3], [-1.3, 1.3], [1.3, 1.3]]) m.box(-14 + a, 27 + b, 0.25, 0.25, 4, '#ffc83d'); m.box(-14, 27, 3.6, 3.6, 0.25, '#ff6f61', { y: 4, snow: 1 });
      m.ramp(-9.5, 27, 6, 2, 0, 2.5, 'w', '#ffc83d').loc('Playground', -14, 22, 0, 10);
      m.box(4, 34, 9, 2.6, 2.7, '#ffcf2e', { snow: 1 }).box(4, 34, 9.1, 2.7, 0.7, '#7fb4d4', { y: 1.5, ghost: 1 }).loc('Bus stop', 4, 30.5, 0, 7);
      m.wall(-28, 34, -6, 34, 1.9, '#9a6338', { doors: [-4, 6] }).snowman(4, 14).bench(0, 10).bench(8, 10).lamp(-4, 9).lamp(12, 12).lamp(-24, 10).loc('Schoolyard', 4, 18, 0, 8);
      return m.scatter(12, 1, (x, z) => m.pine(x, z, 1 + m.rnd() * 0.3)).scatter(10, 0.6, (x, z, k) => k % 2 ? m.crate(x, z) : m.rock(x, z, 0.8)).edge('#9a9cc0', '#f7fbff');
    },

    mountain() {
      const m = new Builder(44, 51), S = '#8fa9c4', S2 = '#9db6cf', T = '#f7fbff';
      const slab = (x0, x1, z0, z1, y0, y1, c) => { m.box((x0 + x1) / 2, (z0 + z1) / 2, x1 - x0, z1 - z0, y1 - y0, c, { y: y0 }); m.vis.push({ t: 'box', x: (x0 + x1) / 2, y: y1 - 0.12, z: (z0 + z1) / 2, w: x1 - x0 + 0.3, h: 0.26, d: z1 - z0 + 0.3, c: T }); };
      // terrace 1 with two crossing tunnels under it
      slab(-24, 24, -41, -12, 0, 3.4, S); slab(-24, -2, -8, 4, 0, 3.4, S); slab(2, 24, -8, 4, 0, 3.4, S);
      slab(-24, 24, -12, -8, 2.85, 3.4, S); slab(-2, 2, -8, 4, 2.85, 3.4, S);
      slab(-16, 16, -41, -18, 3.4, 6.8, S2); slab(-8, 8, -41, -28, 6.8, 10.2, S);
      m.keep.push([0, -18, 26, 24]);
      // ways up
      m.ramp(-28.4, -28, 8.8, 4, 0, 3.4, 'e', T).ramp(12, 8.4, 4, 8.8, 0, 3.4, 'n', T).ramp(28.4, -2, 8.8, 4, 0, 3.4, 'w', T);
      m.ramp(-10, -14.5, 3.6, 7, 3.4, 6.8, 'n', T).ramp(19.5, -26, 7, 3.6, 3.4, 6.8, 'w', T).ramp(11.4, -35, 6.8, 3.6, 6.8, 10.2, 'w', T).ramp(-5, -24.8, 3.6, 6.4, 6.8, 10.2, 'n', T);
      m.keep.push([-28, -28, 6, 4], [12, 8, 4, 7], [28, -2, 6, 4]);
      for (let i = -3; i < 4; i++) m.box(i * 6.4, -10, 0.5, 0.5, 0.12, '#ffe2a0', { y: 2.73, ghost: 1, mat: 'lit' });
      m.loc('Crossing tunnel', 0, -10, 0, 10).loc('South tunnel', 0, 0, 0, 5);
      // terraces dressing
      m.cyl(0, -35, 0.12, 4, '#33475c', { y: 10.2, n: 7 }).box(0.8, -35, 1.5, 0.08, 0.9, '#ff5a4f', { y: 13.2, ghost: 1 }).box(-5, -38, 2, 2, 1, S2, { y: 10.2, snow: 1 }).loc('Summit', 0, -33, 10.2, 7);
      m.box(-12, -34, 4, 3, 1.8, '#a9693f', { y: 6.8, snow: 1 }).crate(11, -22, 1.1, 6.8).crate(3, -21, 1.1, 6.8).box(-13, -25, 1, 5, 2, S, { y: 6.8, snow: 1 }).loc('High camp', -11, -29, 6.8, 7).loc('Eagle ledge', 12, -29.5, 6.8, 6);
      m.wall(-20, -40, -20, -31, 2, S2, { y: 3.4, doors: [-1], dh: 9 }).crate(20, -36, 1.1, 3.4).crate(-20, -4, 1.1, 3.4).box(17, -8, 4, 1.4, 2, S2, { y: 3.4, snow: 1 }).box(-15, 0, 4, 1.4, 2, S2, { y: 3.4, snow: 1 }).box(5, -5, 1.4, 5, 2, S2, { y: 3.4, snow: 1 });
      m.loc('West terrace', -20, -18, 3.4, 8).loc('East terrace', 20, -16, 3.4, 8).loc('Lookout', 0, 1, 3.4, 7);
      for (let i = 0; i < 5; i++) m.cone(-18 + i * 1.4, 0, 4.3, 0.75, 2.6 + (i % 3) * 0.5, '#c6f3ff', { mat: 'ice', n: 6 });
      m.loc('Frozen waterfall', -15, 7, 0, 5);
      // lodge, gondola, cave, camp
      m.house(-27, 25, 17, 13, 4, '#b8653a', { doors: { n: [3], e: [0], s: [-3], w: [0] }, gable: 3.6, lit: 0.95 });
      m.wall(-27, 18.5, -27, 31.5, 4, '#d58f5e', { doors: [2] }).box(-32, 21, 3, 1.4, 0.8, '#d8443d').box(-21, 29, 3.4, 1.4, 1, '#7a4d2e').cyl(-32, 28, 1, 0.9, '#6d7f92').loc('Ski lodge', -24, 24, 0, 9);
      m.box(28, 27, 16, 12, 0.4, '#d95f4e', { y: 4, snow: 1 }); for (const [x, z] of [[20.6, 21.6], [35.4, 21.6], [20.6, 32.4], [35.4, 32.4]]) m.box(x, z, 0.8, 0.8, 4, '#54708c');
      m.wall(20.6, 32.6, 35.4, 32.6, 4, '#7fa6c0', { doors: [0] }).box(28, 27, 2.6, 4, 2.4, '#ffc83d', { y: 0.3 }).solid(28, 27, 2.6, 4, 0, 0.4).box(28, 27, 2.7, 3, 0.8, '#bfe2f5', { y: 1.5, ghost: 1 }).box(24, 24, 1.2, 4, 1, '#54708c').keep.push([28, 27, 10, 8]); m.loc('Gondola station', 32, 28, 0, 9);
      m.tunnel(38, -26, 28, 4, 'z', '#79c6e6', { a: [-7, 8], lamp: '#c9f6ff' }).cone(39.4, 0, -20, 0.5, 1.6, '#d8f7ff', { mat: 'ice' }).loc('Glacier cave', 38, -26, 0, 9);
      m.tunnel(-38, -8, 22, 3.4, 'z', '#8fa9c4', { b: [-4, 6] }).loc('Miners passage', -38, -8, 0, 8);
      m.tent(2, 26, '#ff8a4c').tent(8, 32, '#ffd05a').tent(-4, 34, '#57b6e8').cyl(3, 32, 1, 0.35, '#6d7f92', { n: 9 }).cone(3, 0.3, 32, 0.5, 1.3, '#ffb03d', { mat: 'lit' }).loc('Base camp', 3, 29.2, 0, 8);
      m.wall(-12, 12, 4, 12, 1.1, T, { th: 1, doors: [0], dh: 9 }).wall(14, 17, 34, 17, 1.1, T, { th: 1, doors: [-4, 6], dh: 9 }).loc('Snow forts', -4, 15, 0, 6).snowman(-2, 19).snowman(20, 13);
      return m.scatter(16, 1, (x, z) => m.rock(x, z, 1 + m.rnd() * 0.5, S)).scatter(34, 0.7, (x, z) => m.pine(x, z, 0.9 + m.rnd() * 0.5)).edge('#7d9bbd', T);
    },

    factory() {
      const m = new Builder(42, 73), A = '#b5705c', M = '#8d9bb0';
      m.house(0, -13, 46, 32, 8, A, { doors: { n: [-14, 10], s: [-12, 4, 17], e: [-6, 8], w: [-8, 7] }, floor: '#b4b7c4', roofColor: '#6b7488', lit: 0.8 });
      for (const [x, z] of [[-14, -36], [12, -36]]) { m.cyl(x, z + 14, 1.5, 7, '#c98a72', { y: 8.3, r2: 1.1 }); m.cyl(x, z + 14, 1.25, 0.8, '#ffffff', { y: 13, ghost: 1 }); }
      // conveyors and machines
      for (const z of [-20, -7]) { m.box(3, z, 24, 1.6, 0.9, '#58657a').box(3, z, 24.1, 1.2, 0.08, '#2f3a4a', { y: 0.9, ghost: 1 }); for (let i = 0; i < 6; i++) m.box(-7 + i * 4, z, 0.9, 0.9, 0.7, i % 2 ? '#ffc83d' : '#57b6e8', { y: 0.98, ghost: 1 }); }
      m.box(-4, -13.5, 5, 4, 3, '#5c93b8', { snow: 0 }).box(-4, -13.5, 5.1, 1, 0.5, '#ffd98a', { y: 1.6, ghost: 1, mat: 'lit' }).box(8, -13.5, 6, 4, 2.6, '#d98a4a').cyl(8, -13.5, 1, 1.4, M, { y: 2.6 });
      m.loc('Machine hall', 2, -10.2, 0, 10).loc('Conveyor line', 4, -17, 0, 9);
      // catwalk and control room
      m.box(-20.6, -13, 4, 31, 0.25, '#d9a83d', { y: 3.6 }).box(-4, -27, 30, 3.4, 0.25, '#d9a83d', { y: 3.6 }).box(-18.7, -10, 0.12, 24, 0.9, '#7a5b16', { y: 3.85, ghost: 1 }).box(-3, -25.4, 28, 0.12, 0.9, '#7a5b16', { y: 3.85, ghost: 1 });
      m.ramp(15, -27, 8, 3, 0, 3.85, 'w', '#d9a83d').ramp(-15, -0.4, 7.4, 3, 0, 3.85, 'w', '#d9a83d');
      for (const z of [-24, -13, -4]) m.box(-18.9, z, 0.35, 0.35, 3.6, '#7a5b16'); m.loc('Catwalk', -20.6, -14, 3.85, 9).loc('North walkway', 0, -27, 3.85, 9);
      m.wall(13, -3, 22.9, -3, 3.4, '#cfd6df', { doors: [0] }).wall(13, -3, 13, 2.9, 3.4, '#cfd6df', { doors: [0.6] }).box(18, 0, 10, 6, 0.2, '#cfd6df', { y: 3.4 }).box(20, 1.6, 3, 1.2, 0.9, '#7a4d2e').loc('Office', 17, -0.6, 0, 5);
      // pipe tunnel north
      m.tunnel(0, -37.4, 62, 3.8, 'x', '#7f8aa0', { a: [], b: [-22, -6, 12, 24] }).barrel(-18, -38.4).barrel(6, -36.4).crate(20, -38.4, 1).loc('Pipe tunnel', 0, -37.4, 0, 12);
      // cold store
      m.house(33, -14, 13, 20, 4.4, '#7fc4dc', { doors: { w: [-5, 6], s: [0], n: [2] }, floor: '#cfeaf5', lit: 0.3 });
      for (const z of [-20, -15, -10]) m.box(35, z, 5, 1.2, 2.4, '#d8f1fa').box(35, z, 5.1, 1.24, 0.3, '#57b6e8', { y: 1.2, ghost: 1 }); m.loc('Cold store', 29.5, -13, 0, 7);
      // tanks
      for (const [x, z] of [[-34, -26], [-34, -16], [-34, -6]]) m.cyl(x, z, 3, 5.5, '#dfe6ee', { snow: 1, n: 20 }).cyl(x, z, 3.05, 0.6, '#ff6f61', { y: 3, ghost: 1, n: 20 });
      m.box(-28.6, -16, 0.5, 14, 0.5, '#ff8a4c', { y: 2.7, ghost: 1 }).keep.push([-34, -16, 5, 14]); m.loc('Tank yard', -29, -11, 0, 8);
      // container maze
      const C = ['#e0603d', '#3f8fc9', '#f0b63a', '#4aa77a', '#a56cc1'];
      [[-6, 11, 0], [2, 11, 0], [12, 12, 1], [-10, 17, 1], [-3, 17.4, 0], [5.5, 18, 1], [17, 18.4, 0], [11, 22, 0], [-4, 23, 0], [-10.5, 27, 1], [2, 28, 1], [8.5, 28, 0], [17, 26, 1], [-4, 32, 0], [6, 34.4, 0], [15, 34, 0]].forEach(([x, z, r], i) => {
        const w = r ? 2.5 : 6, d = r ? 6 : 2.5; m.box(x, z, w, d, 2.7, C[i % 5], { snow: 1 });
        for (let k = -2; k <= 2; k++) m.box(x + (r ? 0 : k * 1.25), z + (r ? k * 1.25 : 0), r ? w + 0.1 : 0.3, r ? 0.3 : d + 0.1, 2.5, C[i % 5], { y: 0.08, ghost: 1 });
        if (i % 5 === 2) m.box(x, z, w, d, 2.6, C[(i + 2) % 5], { y: 2.9, snow: 1 });
      });
      m.keep.push([3, 23, 16, 14]); m.loc('Container maze', 4, 24.6, 0, 12);
      // loading dock and boiler house
      m.box(-28, 24, 16, 12, 1.1, '#9aa3b5').box(-28, 24, 16.4, 12.4, 0.3, '#6b7488', { y: 5, snow: 1 }); for (const [x, z] of [[-35.4, 18.6], [-20.6, 18.6], [-35.4, 29.4], [-20.6, 29.4]]) m.box(x, z, 0.6, 0.6, 4, '#6b7488', { y: 1.1 });
      m.ramp(-28, 15.7, 4, 4.6, 0, 1.1, 's', '#b9c0cf').ramp(-17.9, 24, 4.2, 4, 0, 1.1, 'w', '#b9c0cf').crate(-32, 27, 1.2, 1.1).crate(-30.6, 27, 1.2, 1.1).crate(-24, 21, 1.2, 1.1).crate(-31.3, 27, 1.1, 2.3).box(-28, 36, 7, 2.6, 2.8, '#57b6e8', { snow: 1 }).keep.push([-26, 23, 12, 11]); m.loc('Loading dock', -27, 24.5, 1.1, 8);
      m.house(32, 25, 14, 14, 4.4, '#8e6f8f', { doors: { w: [-3], n: [3], s: [-2] }, lit: 0.9 }); m.cyl(34, 26, 2, 3, '#d98a4a').box(29, 29, 1.2, 4, 2, M).cone(34, 3, 26, 0.9, 1.2, '#ffb03d', { mat: 'lit' }).loc('Boiler house', 30, 24, 0, 7);
      m.lamp(-10, 6.6).lamp(24, 8).lamp(-30, 8).lamp(22, 37).loc('Truck lane', 24, 6, 0, 6);
      return m.scatter(8, 1, (x, z) => m.pine(x, z)).scatter(14, 0.6, (x, z, k) => k % 3 ? m.barrel(x, z, k % 2 ? '#3f8fc9' : '#e0603d') : m.crate(x, z)).edge('#a7849c', '#fdf4f2');
    }
  };

  /* ---------- collision world ---------- */
  class World {
    constructor(b, id) {
      this.id = id; this.half = b.half; this.cols = b.cols; this.vis = b.vis; this.locs = b.locs; this.pal = PAL[id];
      this.n = Math.ceil((b.half * 2 + 8) / CELL); this.off = b.half + 4; this.cells = Array.from({ length: this.n * this.n }, () => []);
      for (const c of this.cols) {
        const lo = v => Math.max(0, Math.floor((v + this.off) / CELL)), hi = v => Math.min(this.n - 1, Math.floor((v + this.off) / CELL));
        for (let i = lo(c.x - c.hx - 1); i <= hi(c.x + c.hx + 1); i++) for (let j = lo(c.z - c.hz - 1); j <= hi(c.z + c.hz + 1); j++) this.cells[i * this.n + j].push(c);
      }
    }
    near(x, z) { const i = Math.floor((x + this.off) / CELL), j = Math.floor((z + this.off) / CELL); return i < 0 || j < 0 || i >= this.n || j >= this.n ? [] : this.cells[i * this.n + j]; }
    top(c, x, z) {
      if (!c.ramp) return c.y1;
      let t = c.ramp === 'n' ? (c.z + c.hz - z) / (2 * c.hz) : c.ramp === 's' ? (z - c.z + c.hz) / (2 * c.hz) : c.ramp === 'e' ? (x - c.x + c.hx) / (2 * c.hx) : (c.x + c.hx - x) / (2 * c.hx);
      return c.r0 + (c.r1 - c.r0) * (t < 0 ? 0 : t > 1 ? 1 : t);
    }
    // highest standable surface not above maxY
    ground(x, z, maxY, r = 0.22) {
      let g = 0;
      for (const c of this.near(x, z)) {
        if (c.r ? (x - c.x) ** 2 + (z - c.z) ** 2 > (c.r + r) ** 2 : Math.abs(x - c.x) > c.hx + r || Math.abs(z - c.z) > c.hz + r) continue;
        const t = this.top(c, x, z); if (t <= maxY && t > g) g = t;
      }
      return g;
    }
    // is a body standing at y free of walls?
    clear(x, z, y, r = 0.36) {
      if (Math.abs(x) > this.half - r || Math.abs(z) > this.half - r) return false;
      for (const c of this.near(x, z)) {
        if (c.y0 >= y + TALL) continue;
        const px = Math.max(c.x - c.hx, Math.min(c.x + c.hx, x)), pz = Math.max(c.z - c.hz, Math.min(c.z + c.hz, z));
        if (this.top(c, px, pz) <= y + STEP) continue;
        if (c.r ? (x - c.x) ** 2 + (z - c.z) ** 2 < (c.r + r) ** 2 : (x - px) ** 2 + (z - pz) ** 2 < r * r) return false;
      }
      return true;
    }
    push(p) {
      for (let k = 0; k < 3; k++) {
        let hit = false;
        for (const c of this.near(p.x, p.z)) {
          if (c.y0 >= p.y + TALL) continue;
          const px = Math.max(c.x - c.hx, Math.min(c.x + c.hx, p.x)), pz = Math.max(c.z - c.hz, Math.min(c.z + c.hz, p.z));
          if (this.top(c, px, pz) <= p.y + STEP) continue;
          let dx, dz, need;
          if (c.r) { dx = p.x - c.x; dz = p.z - c.z; need = c.r + RAD; } else { dx = p.x - px; dz = p.z - pz; need = RAD; }
          let d2 = dx * dx + dz * dz; if (d2 >= need * need) continue;
          if (d2 > 1e-9) { const d = Math.sqrt(d2); p.x += dx / d * (need - d); p.z += dz / d * (need - d); }
          else { // centre is inside: leave by the nearest face
            const a = [c.x + c.hx - p.x, p.x - c.x + c.hx, c.z + c.hz - p.z, p.z - c.z + c.hz], i = a.indexOf(Math.min(...a));
            if (i === 0) p.x += a[0] + RAD; else if (i === 1) p.x -= a[1] + RAD; else if (i === 2) p.z += a[2] + RAD; else p.z -= a[3] + RAD;
          }
          hit = true;
        }
        if (!hit) break;
      }
      const m = this.half - RAD; p.x = Math.max(-m, Math.min(m, p.x)); p.z = Math.max(-m, Math.min(m, p.z));
    }
    // distance to the first solid thing along a ray, or max
    ray(ox, oy, oz, dx, dy, dz, max) {
      let best = max; const seen = new Set();
      for (let t = 0; t <= max + 1; t += 1.8) {
        if (t > best + 2) break;
        const q = Math.min(t, max);
        for (const c of this.near(ox + dx * q, oz + dz * q)) {
          if (seen.has(c)) continue; seen.add(c);
          const top = c.ramp ? (c.r0 + c.r1) / 2 : c.y1; let a = 0, b = best;
          for (const [o, d, lo, hi] of [[ox, dx, c.x - c.hx, c.x + c.hx], [oy, dy, c.y0, top], [oz, dz, c.z - c.hz, c.z + c.hz]]) {
            if (Math.abs(d) < 1e-7) { if (o < lo || o > hi) { a = 1; b = 0; break; } continue; }
            let t0 = (lo - o) / d, t1 = (hi - o) / d; if (t0 > t1) [t0, t1] = [t1, t0]; if (t0 > a) a = t0; if (t1 < b) b = t1; if (a > b) break;
          }
          if (a <= b && a < best && a > 0) best = a;
        }
      }
      return best;
    }
    sees(a, b) { const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, d = Math.hypot(dx, dy, dz) || 1e-6; return this.ray(a.x, a.y + 1.4, a.z, dx / d, dy / d, dz / d, d) >= d - 0.3; }
    place(p) { let best = null, bd = 1e9; for (const l of this.locs) { const d = Math.hypot(l.x - p.x, l.z - p.z); if (d < l.r && Math.abs(l.y - p.y) < 2.2 && d / l.r < bd) { bd = d / l.r; best = l; } } return best ? best.name : ''; }

    /* walkable graph: flood from every open cell reachable from the first location, including hops onto low objects */
    nav() {
      if (this._nav) return this._nav;
      const H = Math.floor(this.half) - 1, W = 2 * H + 1, X = [], Y = [], Z = [], E = [], ids = new Map(), q = [];
      const key = (i, j, y) => (i * W + j) * 64 + Math.round(y * 3);
      const node = (i, j, y) => { const k = key(i, j, y); let id = ids.get(k); if (id === undefined) { id = X.length; ids.set(k, id); X.push(i - H); Y.push(y); Z.push(j - H); q.push([i, j, y, id]); } return id; };
      const s = this.locs[0]; outer: for (let r = 0; r < 6; r++) for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) { const x = Math.round(s.x) + a, z = Math.round(s.z) + b, y = this.ground(x, z, s.y + 0.3); if (this.clear(x, z, y)) { node(x + H, z + H, y); break outer; } }
      while (q.length) {
        const [i, j, y, id] = q.pop(), out = [];
        for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
          if (!a && !b) continue; const ni = i + a, nj = j + b; if (ni < 0 || nj < 0 || ni >= W || nj >= W) continue;
          const x0 = i - H, z0 = j - H, x = ni - H, z = nj - H; let cur = y, hop = 0, ok = true;
          for (const f of [0.34, 0.67, 1]) {
            const px = x0 + a * f, pz = z0 + b * f; let g = this.ground(px, pz, cur + STEP);
            if (f < 1 && cur - g > STEP && !this.clear(px, pz, g) && this.clear(px, pz, cur)) continue; // still falling past the ledge
            if (!this.clear(px, pz, g)) { if (hop || a && b) { ok = false; break; } g = this.ground(px, pz, y + 1.12); if (g < y + STEP || !this.clear(px, pz, g) || !this.clear(x0, z0, g)) { ok = false; break; } hop = 1; }
            cur = g;
          }
          if (!ok) continue; if (y - cur > 1.2) hop = 2;
          out.push(node(ni, nj, cur), hop);
        }
        E[id] = out;
      }
      return this._nav = new Nav(this, X, Y, Z, E);
    }
  }

  class Nav {
    constructor(w, X, Y, Z, E) {
      this.w = w; this.X = X; this.Y = Y; this.Z = Z; this.E = E; this.N = X.length;
      this.g = new Float32Array(this.N); this.from = new Int32Array(this.N); this.mark = new Int32Array(this.N); this.done = new Int32Array(this.N); this.run = 0;
      this.by = new Map(); for (let i = 0; i < this.N; i++) { const k = X[i] * 1000 + Z[i]; (this.by.get(k) || this.by.set(k, []).get(k)).push(i); }
    }
    at(x, z, y) {
      let best = -1, bd = 1e9; const cx = Math.round(x), cz = Math.round(z);
      for (let r = 0; r < 5 && best < 0; r++) for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) {
        if (Math.max(Math.abs(a), Math.abs(b)) !== r) continue; const l = this.by.get((cx + a) * 1000 + cz + b); if (!l) continue;
        for (const i of l) { const d = (this.X[i] - x) ** 2 + (this.Z[i] - z) ** 2 + (this.Y[i] - y) ** 2 * 4; if (d < bd) { bd = d; best = i; } }
      }
      return best;
    }
    // A*; cost(node) adds danger near hunters
    path(a, b, cost) {
      if (a < 0 || b < 0) return null; if (a === b) return [b];
      const { X, Y, Z, E, g, from, mark, done } = this, run = ++this.run, hk = [], hv = [], tx = X[b], tz = Z[b], ty = Y[b];
      const h = i => Math.hypot(X[i] - tx, Z[i] - tz) + Math.abs(Y[i] - ty) * 0.5;
      const put = (k, v) => { let i = hk.length; hk.push(k); hv.push(v); while (i) { const p = i - 1 >> 1; if (hk[p] <= k) break; hk[i] = hk[p]; hv[i] = hv[p]; i = p; } hk[i] = k; hv[i] = v; };
      const get = () => { const v = hv[0], k = hk.pop(), w = hv.pop(), n = hk.length; if (n) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && hk[c + 1] < hk[c]) c++; if (hk[c] >= k) break; hk[i] = hk[c]; hv[i] = hv[c]; i = c; } hk[i] = k; hv[i] = w; } return v; };
      g[a] = 0; mark[a] = run; from[a] = -1; put(h(a), a);
      while (hk.length) {
        const c = get(); if (done[c] === run) continue; done[c] = run;
        if (c === b) { const p = []; for (let i = b; i >= 0; i = from[i]) p.push(i); return p.reverse(); }
        const e = E[c];
        for (let k = 0; k < e.length; k += 2) {
          const n = e[k]; if (done[n] === run) continue;
          const v = g[c] + Math.hypot(X[n] - X[c], Z[n] - Z[c]) + (e[k + 1] ? 1.4 : 0) + (cost ? cost(n) : 0);
          if (mark[n] !== run || v < g[n]) { mark[n] = run; g[n] = v; from[n] = c; put(v + h(n), n); }
        }
      }
      return null;
    }
    // can a body walk the straight line between two nodes?
    straight(x, z, y, n) {
      const dx = this.X[n] - x, dz = this.Z[n] - z, d = Math.hypot(dx, dz), k = Math.ceil(d / 0.4); let cur = y;
      for (let i = 1; i <= k; i++) { const px = x + dx * i / k, pz = z + dz * i / k, g = this.w.ground(px, pz, cur + STEP); if (cur - g > 0.7 || !this.w.clear(px, pz, g, 0.42)) return false; cur = g; }
      return true;
    }
  }

  const cache = {};
  IW.world = id => cache[id] || (cache[id] = new World(LAYOUT[id](), id));
  IW.Builder = Builder;

  /* ---------- one movement step. The same code predicts on the client and decides on the authority ---------- */
  // input v: bits 0-7 direction, 8-10 strength, 11 jump, 12 sprint
  IW.pack = (dir, mag, jump, sprint) => (Math.round(dir / (Math.PI * 2) * 256) & 255) | Math.round(Math.max(0, Math.min(1, mag)) * 7) << 8 | (jump ? 2048 : 0) | (sprint ? 4096 : 0);
  IW.step = (p, v, w) => {
    const held = p.frozen || p.held, mag = held ? 0 : (v >> 8 & 7) / 7, dir = (v & 255) / 256 * Math.PI * 2;
    const run = mag > 0.3 && (v & 4096) && p.stam > 0 && !p.tired;
    if (run) { p.stam -= R.STAMINA_DRAIN * DT; if (p.stam <= 0) { p.stam = 0; p.tired = true; } } else { p.stam = Math.min(100, p.stam + R.STAMINA_REGEN * DT); if (p.stam >= R.STAMINA_READY) p.tired = false; }
    p.run = !!run; p.moving = mag > 0.05;
    const sp = mag * (run ? R.SPRINT : R.WALK) * DT;
    if (mag > 0.05) p.yaw = dir;
    const was = p.air ? null : p.y;
    if (sp) { p.x += Math.sin(dir) * sp; p.z += Math.cos(dir) * sp; }
    w.push(p);
    let g = w.ground(p.x, p.z, p.y + STEP);
    if (!p.air) {
      if (!held && (v & 2048)) { p.vy = JUMP; p.air = true; }
      else if (g >= was - STEP) { p.y = g; p.vy = 0; }
      else { p.air = true; p.vy = 0; }
    }
    if (p.air) {
      p.vy = Math.max(-22, p.vy - GRAV * DT); let ny = p.y + p.vy * DT;
      if (p.vy > 0) for (const c of w.near(p.x, p.z)) if (c.y0 >= p.y + TALL - 0.05 && c.y0 < ny + TALL && Math.abs(p.x - c.x) < c.hx + 0.2 && Math.abs(p.z - c.z) < c.hz + 0.2) { ny = Math.max(p.y, c.y0 - TALL); p.vy = 0; }
      g = w.ground(p.x, p.z, p.y + 0.05);
      if (p.vy <= 0 && ny <= g) { ny = g; p.vy = 0; p.air = false; }
      p.y = ny;
    }
  };
})();
