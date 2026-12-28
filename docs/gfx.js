// ICE WATER - everything you see: map meshes, characters, cosmetics, particles, snow.
(() => {
  const IW = globalThis.IW, T = THREE, V = T.Vector3, G = IW.gfx = {};
  const col = c => new T.Color(c), M4 = T.Matrix4;
  const mat4 = (x = 0, y = 0, z = 0, o = {}) => new M4().compose(new V(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(o.rx || 0, o.ry || 0, o.rz || 0)), new V(o.sx || 1, o.sy || 1, o.sz || 1));

  /* ---------- merge many coloured primitives into one mesh ---------- */
  const merge = (list, shade) => {
    let n = 0; const gs = list.map(p => { let g = p.g; if (p.flat) { g = g.index ? g.toNonIndexed() : g.clone(); g.computeVertexNormals(); } n += g.index ? g.index.count : g.attributes.position.count; return g; });
    const P = new Float32Array(n * 3), N = new Float32Array(n * 3), C = new Float32Array(n * 3); let k = 0; const v = new V(), nm = new T.Matrix3();
    list.forEach((p, i) => {
      const g = gs[i], pos = g.attributes.position, nor = g.attributes.normal, idx = g.index, cnt = idx ? idx.count : pos.count, c = col(p.c), c2 = p.c2 ? col(p.c2) : c; nm.getNormalMatrix(p.m);
      let lo = 0, hi = 1; if (shade || p.c2) { g.computeBoundingBox(); lo = g.boundingBox.min.y; hi = g.boundingBox.max.y; }
      for (let j = 0; j < cnt; j++, k += 3) {
        const q = idx ? idx.getX(j) : j; v.fromBufferAttribute(pos, q); const t = (v.y - lo) / (hi - lo || 1), f = shade ? shade(t, p) : 1, u = p.c2 ? t : 0;
        v.applyMatrix4(p.m); P[k] = v.x; P[k + 1] = v.y; P[k + 2] = v.z; v.fromBufferAttribute(nor, q).applyMatrix3(nm).normalize(); N[k] = v.x; N[k + 1] = v.y; N[k + 2] = v.z;
        C[k] = (c.r + (c2.r - c.r) * u) * f; C[k + 1] = (c.g + (c2.g - c.g) * u) * f; C[k + 2] = (c.b + (c2.b - c.b) * u) * f;
      }
    });
    const o = new T.BufferGeometry(); o.setAttribute('position', new T.BufferAttribute(P, 3)); o.setAttribute('normal', new T.BufferAttribute(N, 3)); o.setAttribute('color', new T.BufferAttribute(C, 3)); return o;
  };
  const memo = {}, geo = (k, f) => memo[k] || (memo[k] = f());
  const Box = (w, h, d) => geo(`b${w}|${h}|${d}`, () => new T.BoxGeometry(w, h, d)), Ball = (r, a = 16, b = 12) => geo(`s${r}|${a}|${b}`, () => new T.SphereGeometry(r, a, b)), Cyl = (t, b, h, n = 16, open) => geo(`c${t}|${b}|${h}|${n}|${open}`, () => new T.CylinderGeometry(t, b, h, n, 1, !!open)), Cap = (r, l) => geo(`k${r}|${l}`, () => new T.CapsuleGeometry(r, l, 5, 12)), Tor = (r, t, a = 6.2832, n = 20) => geo(`t${r}|${t}|${a}`, () => new T.TorusGeometry(r, t, 8, n, a));
  const shape = (kind, s, depth) => geo(`h${kind}${s}${depth}`, () => {
    const h = new T.Shape();
    if (kind === 'star') for (let i = 0; i < 10; i++) { const r = i % 2 ? s * 0.45 : s, a = i / 10 * Math.PI * 2; h[i ? 'lineTo' : 'moveTo'](Math.sin(a) * r, Math.cos(a) * r); }
    else { h.moveTo(0, -s); h.bezierCurveTo(-s * 1.7, 0.1 * s, -s * 0.9, 1.3 * s, 0, s * 0.45); h.bezierCurveTo(s * 0.9, 1.3 * s, s * 1.7, 0.1 * s, 0, -s); }
    const g = new T.ExtrudeGeometry(h, { depth, bevelEnabled: false, curveSegments: 8 }); g.translate(0, 0, -depth / 2); return g;
  });
  const prism = (w, h, d) => { const a = w / 2, b = d / 2, p = [[-a, 0, b], [a, 0, b], [0, h, b], [-a, 0, -b], [a, 0, -b], [0, h, -b]], f = [0, 1, 2, 4, 3, 5, 1, 4, 5, 1, 5, 2, 3, 0, 2, 3, 2, 5, 3, 4, 1, 3, 1, 0], g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(f.flatMap(i => p[i]), 3)); g.computeVertexNormals(); return g; };
  const wedge = r => { // solid under a slope
    const a = r.w / 2, b = r.d / 2, y = (x, z) => { const t = r.dir === 'n' ? (b - z) / r.d : r.dir === 's' ? (z + b) / r.d : r.dir === 'e' ? (x + a) / r.w : (a - x) / r.w; return r.y0 + (r.y1 - r.y0) * t; };
    const lo = r.y0 > 0 ? r.y0 - 0.02 : 0, q = [[-a, -b], [a, -b], [a, b], [-a, b]], top = q.map(([x, z]) => [x, y(x, z), z]), bot = q.map(([x, z]) => [x, lo, z]), f = [];
    f.push(top[0], top[2], top[1], top[0], top[3], top[2]); for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; f.push(bot[i], top[i], top[j], bot[i], top[j], bot[j]); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(f.flat(), 3)); g.computeVertexNormals(); return g;
  };

  /* ---------- materials ---------- */
  const ramp = new T.DataTexture(new Uint8Array([150, 200, 235, 255]), 4, 1, T.RedFormat); ramp.minFilter = ramp.magFilter = T.NearestFilter; ramp.needsUpdate = true;
  const MAT = {
    solid: new T.MeshLambertMaterial({ vertexColors: true }), lit: new T.MeshBasicMaterial({ vertexColors: true }),
    ice: new T.MeshPhongMaterial({ vertexColors: true, transparent: true, opacity: 0.82, shininess: 90, specular: '#ffffff' }),
    toon: new T.MeshToonMaterial({ vertexColors: true, gradientMap: ramp, side: T.DoubleSide }), cold: new T.MeshToonMaterial({ vertexColors: true, gradientMap: ramp, color: '#8fd4ff', emissive: '#1b5f8f', emissiveIntensity: 0.35, side: T.DoubleSide }),
    block: new T.MeshPhongMaterial({ color: '#a9e6ff', transparent: true, opacity: 0.45, shininess: 120, specular: '#ffffff', emissive: '#2b86b8', emissiveIntensity: 0.25, flatShading: true, depthWrite: false })
  };
  // hunters: the body drawn again slightly larger, inside out, in flat red. Thicker with distance so it stays readable
  MAT.outline = new T.ShaderMaterial({ side: T.BackSide, fog: false, uniforms: { c: { value: col('#ff1f1f') } }, vertexShader: 'void main(){vec4 v=modelViewMatrix*vec4(position,1.);float w=clamp(.028+length(v.xyz)*.0042,.03,.16);v.xyz+=normalize(normalMatrix*normal)*w;vec4 p=projectionMatrix*v;v.z-=.7;vec4 q=projectionMatrix*v;p.z=q.z/q.w*p.w;gl_Position=p;}', fragmentShader: 'uniform vec3 c;void main(){gl_FragColor=vec4(c,1.);\n#include <colorspace_fragment>\n}' });
  // branches between the camera and the player dissolve so they never block the view
  MAT.leaf = new T.MeshLambertMaterial({ vertexColors: true }); G.fade = { value: 1 };
  MAT.leaf.onBeforeCompile = s => { s.uniforms.fadeOn = G.fade; s.fragmentShader = 'uniform float fadeOn;\n' + s.fragmentShader.replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n float fd=length(vViewPosition); if(fadeOn>0.&&fd<5.2){ vec2 q=floor(mod(gl_FragCoord.xy,4.)); float b=mod(q.x*5.+q.y*3.+floor(q.y/2.)*7.,16.)/16.; if(b>smoothstep(3.6,5.2,fd)-.02) discard; }'); };
  const ao = t => 0.8 + 0.2 * Math.min(1, t * 2.2);
  const prims = vis => vis.map(v => {
    const s = p => Math.round(p * 100) / 100;
    if (v.t === 'box') return { g: Box(1, 1, 1), m: mat4(v.x, v.y, v.z, { sx: v.w, sy: v.h, sz: v.d, rx: v.rx, ry: v.ry, rz: v.rz }), c: v.c, mat: v.mat };
    if (v.t === 'cyl') return { g: Cyl(s(v.r2 / v.r), 1, 1, v.n || 14), m: mat4(v.x, v.y, v.z, { sx: v.r, sy: v.h, sz: v.r, rx: v.rx, rz: v.rz }), c: v.c, mat: v.mat, flat: (v.n || 14) < 10 };
    if (v.t === 'ball') return { g: v.n === 1 ? geo('ico', () => new T.IcosahedronGeometry(1, 1)) : Ball(1, 14, 10), m: mat4(v.x, v.y, v.z, { sx: v.r * (v.sx || 1), sy: v.r * (v.sy || 1), sz: v.r * (v.sz || 1), ry: v.x * 7 }), c: v.c, mat: v.mat, flat: v.n === 1 };
    if (v.t === 'gable') return { g: prism(v.w, v.h, v.d), m: mat4(v.x, v.y, v.z), c: v.c };
    return { g: wedge(v), m: mat4(v.x, 0, v.z), c: v.c };
  });

  /* ---------- sky, ground, light ---------- */
  const groundTex = () => { const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'), r = IW.rng(9); x.fillStyle = '#fff'; x.fillRect(0, 0, 256, 256); for (let i = 0; i < 90; i++) { const a = r() * 256, b = r() * 256, s = 14 + r() * 40; for (const [ox, oy] of [[0, 0], [256, 0], [-256, 0], [0, 256], [0, -256]]) { const g = x.createRadialGradient(a + ox, b + oy, 0, a + ox, b + oy, s); g.addColorStop(0, r() < 0.5 ? 'rgba(186,210,236,.24)' : 'rgba(255,255,255,.4)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 256, 256); } } x.fillStyle = 'rgba(150,185,220,.4)'; for (let i = 0; i < 160; i++) x.fillRect(r() * 256, r() * 256, 1.5, 1.5); const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t; };
  G.stage = (scene, pal, size, fog = [38, 120]) => {
    scene.fog = new T.Fog(pal.fog, fog[0], fog[1]);
    const sky = new T.Mesh(new T.SphereGeometry(300, 24, 16), new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, fog: false, uniforms: { a: { value: col(pal.sky[0]) }, b: { value: col(pal.sky[1]) }, s: { value: col(pal.sun) }, d: { value: new V(...pal.dir).normalize() } }, vertexShader: 'varying vec3 p;void main(){p=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec3 p;uniform vec3 a,b,s,d;void main(){vec3 n=normalize(p);vec3 c=mix(b,a,smoothstep(-.02,.62,n.y));float k=max(dot(n,d),0.);c+=s*(pow(k,300.)*1.2+pow(k,9.)*.22);gl_FragColor=vec4(c,1.);\n#include <colorspace_fragment>\n}' }));
    sky.frustumCulled = false; sky.renderOrder = -1; scene.add(sky);
    const hemi = new T.HemisphereLight(pal.amb, pal.ground, 2.1), sun = new T.DirectionalLight(pal.sun, 2.5); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -24, right: 24, top: 24, bottom: -24, near: 1, far: 110 }); sun.shadow.bias = -0.0012; sun.shadow.normalBias = 0.04;
    const dir = new V(...pal.dir).normalize(); scene.add(hemi, sun, sun.target);
    const tex = groundTex(); tex.repeat.set(size / 9, size / 9); const gr = new T.Mesh(new T.PlaneGeometry(size, size), new T.MeshLambertMaterial({ map: tex, color: pal.ground })); gr.rotation.x = -Math.PI / 2; gr.receiveShadow = true; scene.add(gr);
    // distant peaks
    const L = [], r = IW.rng(4), n = 26; for (let i = 0; i < n; i++) { const a = i / n * 6.283 + r() * 0.1, d = 125 + r() * 30, h = 26 + r() * 34, w = 22 + r() * 14; const c = col(pal.fog).lerp(col(pal.sky[0]), 0.28), c2 = col('#ffffff').lerp(col(pal.fog), 0.35); L.push({ g: Cyl(0.02, 1, 1, 5), flat: 1, m: mat4(Math.sin(a) * d, h / 2 - 3, Math.cos(a) * d, { sx: w, sy: h, sz: w, ry: a }), c, c2 }); }
    const far = new T.Mesh(merge(L), new T.MeshBasicMaterial({ vertexColors: true, fog: false })); scene.add(far);
    return { sky, sun, dir, follow(p) { sky.position.set(p.x, 0, p.z); far.position.set(p.x * 0.6, 0, p.z * 0.6); sun.target.position.copy(p); sun.position.copy(p).addScaledVector(dir, 55); } };
  };
  G.addVis = (scene, vis, cell = 28) => {
    const b = new Map(); for (const p of prims(vis)) { const e = p.m.elements, k = `${p.mat || 'solid'}|${Math.floor(e[12] / cell)}|${Math.floor(e[14] / cell)}`; (b.get(k) || b.set(k, []).get(k)).push(p); }
    const out = []; for (const [k, l] of b) { const m = k.split('|')[0], o = new T.Mesh(merge(l, m === 'solid' || m === 'leaf' ? ao : null), MAT[m]); if (m === 'solid' || m === 'leaf') o.castShadow = o.receiveShadow = true; o.matrixAutoUpdate = false; scene.add(o); out.push(o); } return out;
  };
  G.free = scene => scene.traverse(o => { if (o.geometry && !o.userData.keep) o.geometry.dispose(); if (o.material && !Object.values(MAT).includes(o.material)) { o.material.map?.dispose?.(); o.material.dispose?.(); } });

  /* ---------- falling snow: drawn on the GPU, wrapped around the camera ---------- */
  G.snow = (n = 900, box = 34) => {
    const g = new T.BufferGeometry(), a = new Float32Array(n * 3), s = new Float32Array(n); for (let i = 0; i < n; i++) { a[i * 3] = Math.random() * box; a[i * 3 + 1] = Math.random() * box; a[i * 3 + 2] = Math.random() * box; s[i] = Math.random(); }
    g.setAttribute('position', new T.BufferAttribute(a, 3)); g.setAttribute('s', new T.BufferAttribute(s, 1));
    const m = new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: { value: 0 }, c: { value: new V() }, h: { value: 600 }, b: { value: box } }, vertexShader: 'attribute float s;uniform float t,h,b;uniform vec3 c;varying float o;void main(){vec3 p=position;p.y-=t*(1.3+s*1.4);p.x+=sin(t*.7+s*40.)*.8+t*.5;p.z+=cos(t*.5+s*30.)*.6;p=mod(p-c,vec3(b))+c-b*.5;vec4 v=viewMatrix*vec4(p,1.);o=smoothstep(b*.5,b*.3,length(v.xyz))*smoothstep(.6,2.,-v.z);gl_Position=projectionMatrix*v;gl_PointSize=min(h*(.05+s*.06)/-v.z,14.);}', fragmentShader: 'varying float o;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(1.,1.,1.,smoothstep(.5,.2,d)*o*.9);}' });
    const p = new T.Points(g, m); p.frustumCulled = false; p.tick = (t, cam, h) => { m.uniforms.t.value = t % 3600; m.uniforms.c.value.copy(cam.position); m.uniforms.h.value = h; }; return p;
  };

  /* ---------- particles ---------- */
  const atlas = () => { const c = document.createElement('canvas'); c.width = 256; c.height = 64; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.strokeStyle = '#fff'; x.beginPath(); x.arc(32, 32, 26, 0, 7); x.fill(); x.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 12 : 28, a = i / 10 * 6.283; x.lineTo(96 + Math.sin(a) * r, 32 - Math.cos(a) * r); } x.fill(); x.beginPath(); x.moveTo(160, 56); x.bezierCurveTo(118, 26, 138, 0, 160, 18); x.bezierCurveTo(182, 0, 202, 26, 160, 56); x.fill(); x.lineWidth = 6; x.lineCap = 'round'; for (let i = 0; i < 3; i++) { const a = i / 3 * 3.1416; x.beginPath(); x.moveTo(224 - Math.cos(a) * 26, 32 - Math.sin(a) * 26); x.lineTo(224 + Math.cos(a) * 26, 32 + Math.sin(a) * 26); x.stroke(); } return new T.CanvasTexture(c); };
  G.Parts = class {
    constructor(max = 900) {
      this.max = max; this.i = 0; this.d = Array.from({ length: max }, () => ({ life: 0 }));
      const g = this.g = new T.BufferGeometry(); this.P = new Float32Array(max * 3); this.C = new Float32Array(max * 4); this.S = new Float32Array(max * 2); g.setAttribute('position', new T.BufferAttribute(this.P, 3)); g.setAttribute('c', new T.BufferAttribute(this.C, 4)); g.setAttribute('s', new T.BufferAttribute(this.S, 2));
      this.m = new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { h: { value: 600 }, a: { value: atlas() } }, vertexShader: 'attribute vec4 c;attribute vec2 s;uniform float h;varying vec4 k;varying float f;void main(){k=c;f=s.y;vec4 v=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*v;gl_PointSize=c.a<=0.?0.:min(h*s.x*2.4/-v.z,120.);}', fragmentShader: 'uniform sampler2D a;varying vec4 k;varying float f;void main(){float t=texture2D(a,vec2((gl_PointCoord.x+f)*.25,1.-gl_PointCoord.y)).a;if(t<.05)discard;gl_FragColor=vec4(k.rgb,k.a*t);\n#include <colorspace_fragment>\n}' });
      this.o = new T.Points(g, this.m); this.o.frustumCulled = false; this.o.renderOrder = 3;
    }
    add(x, y, z, vx, vy, vz, life, size, color, o = {}) { const p = this.d[this.i]; this.i = (this.i + 1) % this.max; const c = col(color); Object.assign(p, { x, y, z, vx, vy, vz, life, full: life, size, r: c.r, g: c.g, b: c.b, k: o.k || 0, grav: o.g ?? 0, drag: o.d ?? 0, grow: o.grow || 0, floor: o.floor ?? -99 }); }
    burst(n, x, y, z, sp, life, size, colors, o = {}) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, u = Math.random() * 2 - 1, r = Math.sqrt(1 - u * u), s = sp * (0.4 + Math.random() * 0.6); this.add(x + r * Math.cos(a) * 0.3, y + u * 0.4, z + r * Math.sin(a) * 0.3, r * Math.cos(a) * s, u * s * 0.6 + (o.up || 0) * (0.5 + Math.random() * 0.5), r * Math.sin(a) * s, life * (0.6 + Math.random() * 0.5), size * (0.5 + Math.random() * 0.8), colors[i % colors.length], o); } }
    tick(dt, h) {
      this.m.uniforms.h.value = h; for (let i = 0; i < this.max; i++) { const p = this.d[i], j = i * 3; if (p.life <= 0) { this.C[i * 4 + 3] = 0; continue; } p.life -= dt; p.vy -= p.grav * dt; const f = Math.max(0, 1 - p.drag * dt); p.vx *= f; p.vy *= f; p.vz *= f; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.y < p.floor) { p.y = p.floor; p.vy *= -0.3; } const t = Math.max(0, p.life / p.full); this.P[j] = p.x; this.P[j + 1] = p.y; this.P[j + 2] = p.z; this.C[i * 4] = p.r; this.C[i * 4 + 1] = p.g; this.C[i * 4 + 2] = p.b; this.C[i * 4 + 3] = Math.min(1, t * 2.4); this.S[i * 2] = p.size * (1 + p.grow * (1 - t)); this.S[i * 2 + 1] = p.k; }
      for (const k of ['position', 'c', 's']) this.g.attributes[k].needsUpdate = true;
    }
  };

  /* ---------- characters ---------- */
  const item = id => IW.ITEMS[id] || null;
  function dress(cos) {
    const B = [], AL = [], AR = [], LL = [], LR = []; const [sk, hat, gl, top, pan, sho, acc] = cos, skin = IW.SKINS[sk] || IW.SKINS[1];
    const p = (L, g, c, x, y, z, o) => L.push({ g, m: mat4(x, y, z, o), c, c2: o?.c2 });
    const tp = item(top), a = tp?.a || '#22a3c7', b = tp?.b || '#ffffff', pn = item(pan), pa = pn?.a || '#33466e', pb = pn?.b || '#ffffff', sh = item(sho), sa = sh?.a || '#8a5634', sb = sh?.b || '#f3e3cf';
    const long = tp && /dress|gown|kurta|raincoat/.test(tp.key), bare = pn?.key === 'shorts';
    // torso
    p(B, Cyl(0.25, 0.33, 0.44, 18), a, 0, 0.8, 0, { sz: 0.86 }); p(B, Ball(0.25), a, 0, 1.02, 0, { sy: 0.55, sz: 0.86 }); p(B, Ball(0.318), long ? a : pa, 0, 0.56, 0, { sy: 0.42, sz: 0.86 });
    if (!tp) { p(B, Box(0.26, 0.14, 0.04), '#1b86a6', 0, 0.72, 0.27); p(B, Tor(0.2, 0.06), '#1b86a6', 0, 1.06, -0.02, { rx: 1.5 }); }
    else if (tp.key === 'stripe') for (const y of [0.68, 0.82, 0.96]) p(B, Cyl(0.3 - (y - 0.6) * 0.1, 0.315 - (y - 0.6) * 0.1, 0.07, 18), b, 0, y, 0, { sz: 0.9 });
    else if (tp.key === 'puffer') { for (const y of [0.66, 0.79, 0.92]) p(B, Tor(0.27, 0.075), y === 0.79 ? b : a, 0, y, 0, { rx: 1.5708, sy: 0.88 }); }
    else if (tp.key === 'raincoat') { p(B, Cyl(0.32, 0.42, 0.3, 18), a, 0, 0.55, 0, { sz: 0.9 }); for (const y of [0.58, 0.74, 0.9]) p(B, Ball(0.035), b, 0, y, 0.31 - (y - 0.58) * 0.13); p(B, Tor(0.22, 0.07), b, 0, 1.05, -0.03, { rx: 1.5 }); }
    else if (tp.key === 'snowdress') { p(B, Cyl(0.29, 0.52, 0.42, 20), a, 0, 0.52, 0); p(B, Tor(0.52, 0.04), b, 0, 0.32, 0, { rx: 1.5708 }); p(B, Cyl(0.3, 0.3, 0.06, 18), b, 0, 0.73, 0); for (let i = 0; i < 7; i++) { const q = i / 7 * 6.283; p(B, shape('star', 0.06, 0.02), b, Math.sin(q) * 0.45, 0.47, Math.cos(q) * 0.45, { ry: q, rx: -0.4 }); } }
    else if (tp.key === 'kurta') { p(B, Cyl(0.31, 0.39, 0.36, 18), a, 0, 0.52, 0, { sz: 0.88 }); p(B, Cyl(0.392, 0.4, 0.05, 18), b, 0, 0.36, 0, { sz: 0.88 }); p(B, Box(0.07, 0.36, 0.03), b, 0, 0.88, 0.25, { rx: -0.12 }); p(B, Tor(0.2, 0.035), b, 0, 1.07, 0, { rx: 1.5708 }); }
    else if (tp.key === 'tuxedo') { p(B, Box(0.17, 0.36, 0.04), b, 0, 0.88, 0.245, { rx: -0.1 }); p(B, Cyl(0.001, 0.07, 0.1, 4), '#ff5a4f', -0.055, 1.02, 0.27, { rz: -1.57 }); p(B, Cyl(0.001, 0.07, 0.1, 4), '#ff5a4f', 0.055, 1.02, 0.27, { rz: 1.57 }); for (const y of [0.78, 0.88]) p(B, Ball(0.022), '#222a36', 0, y, 0.285); }
    else if (tp.key === 'gown') { p(B, Cyl(0.27, 0.62, 0.56, 24), a, 0, 0.46, 0); for (const [r, y] of [[0.6, 0.2], [0.51, 0.36], [0.4, 0.54]]) p(B, Tor(r, 0.045, 6.2832, 24), b, 0, y, 0, { rx: 1.5708 }); p(B, shape('heart', 0.07, 0.04), b, 0, 0.93, 0.25); }
    // head and face
    const H = 1.38; p(B, Ball(0.42, 22, 18), skin, 0, H, 0, { sy: 0.95 });
    for (const s of [-1, 1]) { p(B, Ball(0.07), skin, s * 0.41, H - 0.03, 0); p(B, Ball(0.075), '#1d2733', s * 0.155, H + 0.02, 0.375, { sy: 1.35, sz: 0.5 }); p(B, Ball(0.026), '#ffffff', s * 0.155 + 0.025, H + 0.065, 0.408); p(B, Ball(0.06), '#ff8f8f', s * 0.265, H - 0.1, 0.31, { sy: 0.6, sz: 0.4 }); }
    p(B, Tor(0.065, 0.016, 3.1416, 10), '#7a2f33', 0, H - 0.1, 0.4, { rz: Math.PI });
    const ht = item(hat); const hair = ['#3b2417', '#20150f', '#6b3a1e', '#15100d', '#0f0b0a', '#0d0a0a', '#3f7fc0', '#3f8f56', '#7a4fc0'][sk] || '#20150f';
    if (!ht || /halo|crown|icespikes|party/.test(ht.key)) { p(B, Ball(0.435, 20, 12), hair, 0, H + 0.06, -0.05, { sy: 0.92 }); p(B, Ball(0.2), hair, 0.12, H + 0.34, 0.2, { sy: 0.6 }); p(B, Ball(0.18), hair, -0.14, H + 0.33, 0.2, { sy: 0.55 }); } else p(B, Ball(0.43, 20, 12), hair, 0, H - 0.02, -0.07, { sy: 0.86 });
    if (ht) { const A = ht.a, C = ht.b; const dome = c => p(B, geo('dome', () => new T.SphereGeometry(0.45, 22, 10, 0, 6.2832, 0, 1.5)), c, 0, H + 0.08, 0);
      switch (ht.key) {
        case 'beanie': dome(A); p(B, Tor(0.43, 0.075), C, 0, H + 0.12, 0, { rx: 1.5708 }); p(B, Ball(0.13), C, 0, H + 0.58, 0); break;
        case 'party': p(B, Cyl(0.01, 0.25, 0.55, 18), A, 0, H + 0.66, 0, { c2: C }); p(B, Ball(0.08), C, 0, H + 0.95, 0); break;
        case 'chef': p(B, Cyl(0.35, 0.35, 0.28, 20), A, 0, H + 0.42, 0); for (let i = 0; i < 6; i++) p(B, Ball(0.2), A, Math.sin(i * 1.047) * 0.22, H + 0.66, Math.cos(i * 1.047) * 0.22); p(B, Ball(0.24), A, 0, H + 0.72, 0); p(B, Cyl(0.355, 0.355, 0.05, 20), C, 0, H + 0.31, 0); break;
        case 'tophat': p(B, Cyl(0.56, 0.56, 0.05, 24), A, 0, H + 0.3, 0); p(B, Cyl(0.36, 0.32, 0.5, 22), A, 0, H + 0.56, 0); p(B, Cyl(0.335, 0.33, 0.1, 22), C, 0, H + 0.38, 0); break;
        case 'cowboy': p(B, Cyl(0.68, 0.62, 0.05, 24), A, 0, H + 0.27, 0, { sz: 0.8 }); p(B, Cyl(0.24, 0.36, 0.36, 18), A, 0, H + 0.45, 0, { sz: 0.85 }); p(B, Cyl(0.35, 0.37, 0.08, 18), C, 0, H + 0.33, 0, { sz: 0.87 }); break;
        case 'viking': dome(A); p(B, Tor(0.44, 0.05), '#c98a3a', 0, H + 0.12, 0, { rx: 1.5708 }); p(B, Tor(0.44, 0.035, 3.1416), '#c98a3a', 0, H + 0.1, 0, { ry: 1.5708 }); for (const s of [-1, 1]) { p(B, Cyl(0.075, 0.11, 0.26, 10), C, s * 0.52, H + 0.27, 0, { rz: -s * 1.1 }); p(B, Cyl(0.005, 0.075, 0.32, 10), C, s * 0.69, H + 0.45, 0, { rz: -s * 0.25 }); } break;
        case 'halo': p(B, Tor(0.3, 0.05), A, 0, H + 0.62, 0, { rx: 1.4 }); break;
        case 'crown': p(B, Cyl(0.36, 0.32, 0.18, 20), A, 0, H + 0.42, 0); for (let i = 0; i < 6; i++) { const q = i * 1.047; p(B, Cyl(0.005, 0.1, 0.22, 4), A, Math.sin(q) * 0.31, H + 0.6, Math.cos(q) * 0.31, { ry: q }); p(B, Ball(0.045), i % 2 ? C : '#4fc3ff', Math.sin(q) * 0.355, H + 0.42, Math.cos(q) * 0.355); } break;
        case 'icespikes': for (let i = 0; i < 9; i++) { const q = i / 9 * 6.283, h = i % 2 ? 0.34 : 0.52; p(B, Cyl(0.004, 0.1, h, 5), A, Math.sin(q) * 0.31, H + 0.34 + h / 2, Math.cos(q) * 0.31, { rx: Math.cos(q) * 0.28, rz: -Math.sin(q) * 0.28, c2: C }); } break;
      } }
    const g = item(gl);
    if (g) { const A = g.a, C = g.b, z = 0.42; switch (g.key) {
      case 'round': for (const s of [-1, 1]) { p(B, Tor(0.115, 0.02), A, s * 0.16, H + 0.02, z); p(B, Box(0.02, 0.02, 0.36), A, s * 0.35, H + 0.04, 0.24, { ry: s * -0.4 }); } p(B, Box(0.08, 0.025, 0.02), A, 0, H + 0.03, z + 0.01); break;
      case 'patch': p(B, Cyl(0.12, 0.12, 0.04, 16), A, 0.155, H + 0.03, 0.4, { rx: 1.5708, rz: -0.25 }); p(B, Tor(0.43, 0.018), A, 0, H + 0.08, 0, { rx: 1.45, ry: 0.28 }); break;
      case 'goggles': p(B, Cap(0.15, 0.26), A, 0, H + 0.04, 0.36, { rz: 1.5708 }); p(B, Cap(0.115, 0.25), C, 0, H + 0.04, 0.42, { rz: 1.5708 }); p(B, Tor(0.43, 0.035), '#27313f', 0, H + 0.05, 0, { rx: 1.5708 }); break;
      case 'star': case 'heart': for (const s of [-1, 1]) { p(B, shape(g.key, 0.16, 0.04), A, s * 0.17, H + 0.02, z + 0.01); p(B, shape(g.key, 0.095, 0.05), C, s * 0.17, H + 0.02, z + 0.015); } p(B, Box(0.1, 0.03, 0.03), A, 0, H + 0.03, z); break;
      case 'monocle': p(B, Tor(0.12, 0.022), A, 0.16, H + 0.02, z); p(B, Cyl(0.1, 0.1, 0.01, 16), C, 0.16, H + 0.02, z - 0.01, { rx: 1.5708 }); for (let i = 0; i < 5; i++) p(B, Ball(0.016), A, 0.26 + i * 0.015, H - 0.1 - i * 0.07, z - 0.06 - i * 0.015); break;
    } }
    // arms hang from the shoulder pivot, legs from the hip pivot
    const vest = tp?.key === 'puffer' || tp?.key === 'snowdress' || tp?.key === 'gown', sl = vest ? (tp.key === 'puffer' ? '#f5f7fa' : skin) : a;
    for (const L of [AL, AR]) { p(L, Cap(0.095, 0.26), sl, 0, -0.18, 0); if (tp?.key === 'stripe') p(L, Cyl(0.1, 0.1, 0.07, 12), b, 0, -0.2, 0); if (tp?.key === 'kurta') p(L, Cyl(0.1, 0.105, 0.05, 12), b, 0, -0.32, 0); if (tp?.key === 'tuxedo') p(L, Cyl(0.1, 0.1, 0.04, 12), b, 0, -0.33, 0); p(L, Ball(0.105), skin, 0, -0.42, 0); }
    for (const L of [LL, LR]) {
      p(L, Cap(0.125, bare ? 0.08 : 0.2), pa, 0, bare ? -0.1 : -0.17, 0); if (bare) p(L, Cap(0.095, 0.2), skin, 0, -0.26, 0);
      if (pn?.key === 'shorts') p(L, Cyl(0.15, 0.16, 0.05, 12), pb, 0, -0.2, 0); if (pn?.key === 'padded') for (const y of [-0.1, -0.23]) p(L, Tor(0.11, 0.05), y === -0.1 ? pa : pb, 0, y, 0, { rx: 1.5708 }); if (pn?.key === 'check') for (const [y, s] of [[-0.08, 0], [-0.2, 0.8], [-0.3, 0]]) for (let i = 0; i < 4; i++) p(L, Box(0.06, 0.06, 0.02), pb, Math.sin(i * 1.57 + s) * 0.125, y, Math.cos(i * 1.57 + s) * 0.125, { ry: i * 1.57 + s });
      p(L, Ball(0.14), sa, 0, -0.44, 0.06, { sy: 0.72, sz: 1.35 }); const k = sh?.key;
      if (k !== 'bunny') p(L, Box(0.25, 0.05, 0.38), k === 'skates' ? sb : sb, 0, -0.52, 0.05);
      if (k === 'sneaker') p(L, Box(0.27, 0.04, 0.08), sb, 0, -0.36, 0.1); if (k === 'ski') { p(L, Cyl(0.15, 0.16, 0.2, 12), sa, 0, -0.32, 0); p(L, Box(0.3, 0.04, 0.06), sb, 0, -0.32, 0.13); }
      if (k === 'bunny') { p(L, Ball(0.15), sa, 0, -0.45, 0.08, { sz: 1.3, sy: 0.75 }); for (const s of [-1, 1]) p(L, Ball(0.05), sa, s * 0.06, -0.28, 0.1, { sy: 2.4 }); p(L, Ball(0.03), sb, 0, -0.42, 0.29); }
      if (k === 'skates') { p(L, Cyl(0.14, 0.14, 0.18, 12), sa, 0, -0.34, 0); p(L, Box(0.03, 0.08, 0.46), '#8ea3b5', 0, -0.56, 0.06); } if (k === 'rocket') { p(L, Cyl(0.15, 0.17, 0.24, 12), sa, 0, -0.34, 0); p(L, Cyl(0.05, 0.09, 0.14, 10), sb, 0, -0.42, -0.18); p(L, Cyl(0.16, 0.16, 0.05, 12), sb, 0, -0.26, 0); }
    }
    const ac = item(acc);
    if (ac) { const A = ac.a, C = ac.b; switch (ac.key) {
      case 'scarf': p(B, Tor(0.25, 0.085), A, 0, 1.05, 0, { rx: 1.5708 }); p(B, Box(0.14, 0.5, 0.06), A, 0.14, 0.84, 0.29, { rx: -0.14 }); p(B, Box(0.145, 0.07, 0.065), C, 0.14, 0.66, 0.315, { rx: -0.14 }); p(B, Box(0.145, 0.07, 0.065), C, 0.14, 0.82, 0.3, { rx: -0.14 }); break;
      case 'backpack': p(B, Box(0.42, 0.48, 0.24), A, 0, 0.84, -0.36); p(B, Box(0.3, 0.2, 0.08), C, 0, 0.74, -0.5); p(B, Cyl(0.09, 0.09, 0.5, 12), C, 0, 1.13, -0.36, { rz: 1.5708 }); for (const s of [-1, 1]) p(B, Box(0.06, 0.42, 0.04), C, s * 0.17, 0.88, 0.255, { rx: -0.1 }); break;
      case 'cape': p(B, geo('cape', () => { const q = new T.CylinderGeometry(0.28, 0.55, 0.85, 14, 1, true, Math.PI * 0.62, Math.PI * 0.76); return q; }), A, 0, 0.64, 0.02); p(B, Tor(0.24, 0.045), C, 0, 1.06, 0, { rx: 1.5708 }); break;
      case 'guitar': p(B, Cyl(0.2, 0.2, 0.1, 18), A, -0.08, 0.68, -0.36, { rx: 1.5708 }); p(B, Cyl(0.15, 0.15, 0.1, 18), A, 0.05, 0.88, -0.36, { rx: 1.5708 }); p(B, Cyl(0.06, 0.06, 0.11, 12), C, 0, 0.8, -0.37, { rx: 1.5708 }); p(B, Box(0.07, 0.55, 0.05), C, 0.24, 1.2, -0.37, { rz: -0.55 }); p(B, Box(0.12, 0.14, 0.05), A, 0.4, 1.46, -0.37, { rz: -0.55 }); break;
      case 'penguin': p(B, Ball(0.15), A, 0.4, 1.17, -0.02, { sy: 1.2 }); p(B, Ball(0.12), C, 0.4, 1.15, 0.05, { sy: 1.15 }); p(B, Ball(0.11), A, 0.4, 1.38, 0); for (const s of [-1, 1]) p(B, Ball(0.02), '#ffffff', 0.4 + s * 0.045, 1.4, 0.095); p(B, Cyl(0.002, 0.035, 0.08, 8), '#ff9d2e', 0.4, 1.37, 0.13, { rx: 1.5708 }); break;
      case 'wings': for (const s of [-1, 1]) for (let i = 0; i < 5; i++) p(B, Ball(0.13), i % 2 ? C : A, s * (0.26 + i * 0.12), 0.98 + 0.2 - i * 0.05, -0.32 - i * 0.02, { sy: 2.3 - i * 0.22, sz: 0.4, rz: -s * (0.35 + i * 0.22) }); break;
    } }
    return { B, AL, AR, LL, LR };
  }
  const bodies = new Map();
  const bodyGeo = cos => { const k = cos.slice(0, 7).join(); let g = bodies.get(k); if (!g) { const d = dress(cos); g = {}; for (const q in d) g[q] = merge(d[q]); if (bodies.size > 90) { const o = bodies.keys().next().value; bodies.delete(o); } bodies.set(k, g); } return g; };

  G.Char = class {
    constructor(cos, o = {}) {
      this.o = new T.Group(); this.rig = new T.Group(); this.o.add(this.rig); this.t = Math.random() * 9; this.ph = 0; this.sp = 0; this.icy = 0; this.emit = 0; this.extra = [];
      this.m = {}; for (const [k, x, y] of [['B', 0, 0], ['AL', 0.33, 0.99], ['AR', -0.33, 0.99], ['LL', 0.15, 0.55], ['LR', -0.15, 0.55]]) { const q = this.m[k] = new T.Mesh(undefined, MAT.toon); q.userData.keep = 1; q.position.set(x, y, 0); q.castShadow = !!o.shadow; this.rig.add(q); }
      this.wear(cos);
    }
    wear(cos) {
      this.cos = cos.slice(); const g = bodyGeo(cos); for (const k in this.m) this.m[k].geometry = g[k]; if (this.line) for (const k in this.line) this.line[k].geometry = g[k];
      for (const e of this.extra) this.o.remove(e); this.extra = []; this.trail = item(cos[7]); this.fx = item(cos[8]); const add = (g, m) => { const q = new T.Mesh(g, m); this.o.add(q); this.extra.push(q); return q; };
      if (this.fx?.key === 'orbit') this.orb = [0, 1, 2].map(() => add(Ball(0.13), new T.MeshLambertMaterial({ color: '#ffffff', emissive: '#bcdcf0', emissiveIntensity: 0.4 })));
      if (this.fx?.key === 'cloud') { this.cloud = add(merge([[0, 0, 0.26], [0.27, -0.04, 0.2], [-0.27, -0.03, 0.21], [0.1, 0.1, 0.2], [-0.12, 0.08, 0.18]].map(([x, y, r]) => ({ g: Ball(r), m: mat4(x, y, 0), c: '#f4f8fb' }))), MAT.solid); this.cloud.position.y = 2.35; }
      if (this.fx?.key === 'glow') { const r = add(new T.RingGeometry(0.45, 0.95, 32), new T.MeshBasicMaterial({ color: '#ffd34d', transparent: true, opacity: 0.55, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide })); r.rotation.x = -Math.PI / 2; r.position.y = 0.06; this.ring = r; add(Cyl(0.55, 0.75, 1.9, 24, true), new T.MeshBasicMaterial({ color: '#ffcf45', transparent: true, opacity: 0.16, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide })).position.y = 0.95; }
    }
    hunter(on) { if (on && !this.mark) { this.line = {}; for (const k in this.m) { const q = this.line[k] = new T.Mesh(this.m[k].geometry, MAT.outline); q.userData.keep = 1; this.m[k].add(q); } const m = this.mark = new T.Group(), r = new T.Mesh(new T.RingGeometry(0.5, 0.66, 30), new T.MeshBasicMaterial({ color: '#ff4a40', transparent: true, opacity: 0.85, depthWrite: false })); r.rotation.x = -Math.PI / 2; r.position.y = 0.05; const d = this.gem = new T.Mesh(new T.OctahedronGeometry(0.17), new T.MeshBasicMaterial({ color: '#ff4a40' })); d.scale.y = 1.5; d.position.y = 2.75; m.add(r, d); this.o.add(m); const ig = Ball(0.17, 10, 8); for (const k of ['AL', 'AR']) { const q = new T.Mesh(ig, MAT.block); q.position.y = -0.42; this.m[k].add(q); } } }
    freeze(on) {
      if (on && !this.ice) { const L = [{ g: geo('ice0', () => { const g = new T.IcosahedronGeometry(1, 1); return g; }), m: mat4(0, 0.95, 0, { sx: 0.74, sy: 1.12, sz: 0.68 }), c: '#ffffff', flat: 1 }]; for (let i = 0; i < 7; i++) { const a = i / 7 * 6.283, h = 0.5 + (i % 3) * 0.22; L.push({ g: Cyl(0.01, 0.17, h, 5), m: mat4(Math.sin(a) * 0.6, h / 2 - 0.03, Math.cos(a) * 0.56, { rx: Math.cos(a) * 0.35, rz: -Math.sin(a) * 0.35 }), c: '#ffffff', flat: 1 }); } this.ice = new T.Mesh(merge(L), MAT.block); this.ice.renderOrder = 2; this.o.add(this.ice); this.icy = 0.01; }
      if (!on && this.ice) { this.ice.geometry.dispose(); this.o.remove(this.ice); this.ice = null; this.icy = 0; } if (on !== this.isIce) { this.isIce = on; for (const k in this.m) this.m[k].material = on ? MAT.cold : MAT.toon; }
    }
    // s: {speed, air, run, pose}
    tick(dt, s, parts) {
      this.t += dt; const m = this.m, L = Math.min(1, dt * 14); this.sp += (s.speed - this.sp) * L; const k = Math.min(1, this.sp / 4.5), t = this.t;
      if (this.ice) { this.icy = Math.min(1, this.icy + dt * 4.5); const e = this.icy < 1 ? 1 + Math.sin(this.icy * 3.1416) * 0.28 : 1; this.ice.scale.setScalar(Math.max(0.01, this.icy) * e); this.rig.position.x = this.icy >= 1 ? Math.sin(t * 38) * 0.008 * (Math.sin(t * 0.9) > 0.6 ? 2 : 0) : 0; m.AL.rotation.set(-0.5, 0, 0.9); m.AR.rotation.set(-0.7, 0, -0.9); return; }
      this.rig.position.x = 0; this.ph += dt * (4 + this.sp * 1.75); const w = Math.sin(this.ph), a = k * (s.run ? 1.05 : 0.78);
      let y = Math.abs(Math.cos(this.ph)) * 0.075 * k + Math.sin(t * 2.2) * 0.012 * (1 - k), al = [-w * a, 0, 0.16 + k * 0.1], ar = [w * a, 0, -0.16 - k * 0.1], ll = w * a, lr = -w * a, lean = k * (s.run ? 0.2 : 0.09);
      if (s.air) { al = [-0.4, 0, 2.2]; ar = [-0.4, 0, -2.2]; ll = -0.65; lr = 0.5; lean = 0.05; } else if (s.pose === 'wave') { ar = [-0.2, 0, -2.5 + Math.sin(t * 9) * 0.35]; } else if (s.pose === 'win') { al = [0, 0, 2.6 + Math.sin(t * 8) * 0.2]; ar = [0, 0, -2.6 - Math.sin(t * 8) * 0.2]; y += Math.abs(Math.sin(t * 6)) * 0.22; } else if (s.act > 0) { al = [-1.5, 0, 0.15]; ar = [-1.5, 0, -0.15]; }
      const e = (r, x, yy, z) => { r.x += (x - r.x) * L * 1.6; r.y += (yy - r.y) * L; r.z += (z - r.z) * L; }; e(m.AL.rotation, ...al); e(m.AR.rotation, ...ar); m.LL.rotation.x += (ll - m.LL.rotation.x) * L * 1.6; m.LR.rotation.x += (lr - m.LR.rotation.x) * L * 1.6;
      this.rig.position.y = y; this.rig.rotation.x += (lean - this.rig.rotation.x) * L; this.rig.rotation.z = w * 0.035 * k;
      if (this.gem) { this.gem.rotation.y = t * 3; this.gem.position.y = 2.72 + Math.sin(t * 4) * 0.08; }
      if (!parts) return; const p = this.o.position, R = Math.random, yaw = this.o.rotation.y;
      this.emit += dt; const tr = this.trail, fx = this.fx;
      if (tr && (this.sp > 1.5 || s.demo) && this.emit > 0.045) { const bx = p.x - Math.sin(yaw) * 0.35 + (R() - 0.5) * 0.35, bz = p.z - Math.cos(yaw) * 0.35 + (R() - 0.5) * 0.35, back = s.demo ? 1.6 : 0, vx = -Math.sin(yaw) * back, vz = -Math.cos(yaw) * back, c = R() < 0.6 ? tr.a : tr.b;
        if (tr.key === 'puff') parts.add(bx, p.y + 0.15, bz, vx, 0.5 + R() * 0.4, vz, 0.8, 0.2, c, { grow: 1.1, d: 1 }); else if (tr.key === 'bubble') parts.add(bx, p.y + 0.3, bz, vx + R() - 0.5, 0.8 + R(), vz + R() - 0.5, 1.3, 0.07 + R() * 0.1, c, { d: 0.6 }); else if (tr.key === 'heart') parts.add(bx, p.y + 0.4, bz, vx + (R() - 0.5) * 0.6, 0.9, vz, 1, 0.16, c, { k: 2 }); else if (tr.key === 'star') parts.add(bx, p.y + 0.3 + R() * 0.7, bz, vx, 0.2, vz, 0.9, 0.15, c, { k: 1, g: 0.8 }); else if (tr.key === 'ember') parts.add(bx, p.y + 0.12, bz, vx + (R() - 0.5) * 0.8, 1.2 + R(), vz + (R() - 0.5) * 0.8, 0.7, 0.11, c, {}); else for (let i = 0; i < 3; i++) parts.add(p.x - Math.sin(yaw) * 0.3, p.y + 0.12 + ((this.ph * 2 + i * 2) % 6) * 0.13, p.z - Math.cos(yaw) * 0.3, vx, 0, vz, 0.75, 0.13, ['#ff4f4f', '#ff9d2e', '#ffe04a', '#4fd06a', '#4f8cff', '#a45fe0'][((this.ph * 2 | 0) + i * 2) % 6], {}); this.emit = 0; }
      this.em2 = (this.em2 || 0) + dt; if (fx && this.em2 > 0.09) { this.em2 = 0; const q = R() * 6.283, r = 0.5 + R() * 0.25; if (fx.key === 'sparkle') parts.add(p.x + Math.sin(q) * r, p.y + 0.2 + R() * 1.6, p.z + Math.cos(q) * r, 0, 0.3, 0, 0.7, 0.1, R() < 0.5 ? fx.a : fx.b, { k: 1 }); if (fx.key === 'frost') parts.add(p.x + Math.sin(q) * r, p.y + 0.1 + R() * 0.8, p.z + Math.cos(q) * r, Math.cos(q) * 0.7, 0.5, -Math.sin(q) * 0.7, 1.1, 0.12, R() < 0.6 ? '#7fd6ff' : '#ffffff', { k: 3 }); if (fx.key === 'cloud') parts.add(p.x + (R() - 0.5) * 0.7, p.y + 2.15, p.z + (R() - 0.5) * 0.4, 0, -1.6, 0, 0.75, 0.055, '#ffffff'); if (fx.key === 'glow') parts.add(p.x + Math.sin(q) * r, p.y + 0.1, p.z + Math.cos(q) * r, 0, 1.3, 0, 0.9, 0.06, '#ffe27a'); }
      if (fx?.key === 'orbit') this.orb.forEach((b, i) => b.position.set(Math.sin(t * 2.4 + i * 2.094) * 0.8, 1 + Math.sin(t * 3 + i) * 0.18, Math.cos(t * 2.4 + i * 2.094) * 0.8)); if (this.ring) this.ring.material.opacity = 0.45 + Math.sin(t * 4) * 0.15; if (fx?.key === 'cloud') this.cloud.position.y = 2.35 + Math.sin(t * 2) * 0.04;
    }
  };
  // floating name
  G.tag = (name, lvl, color) => { const c = document.createElement('canvas'); c.width = 320; c.height = 64; const x = c.getContext('2d'); x.font = '700 34px "Baloo 2", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round'; x.lineWidth = 9; x.strokeStyle = 'rgba(10,40,70,.85)'; x.strokeText(name, 160, 34, 300); x.fillStyle = color; x.fillText(name, 160, 34, 300); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; const s = new T.Sprite(new T.SpriteMaterial({ map: t, depthWrite: false, transparent: true })); s.scale.set(2.1, 0.42, 1); s.position.y = 2.2; return s; };

  /* ---------- lobby diorama ---------- */
  G.lobby = () => {
    const scene = new T.Scene(), pal = { sky: ['#4f9bd9', '#ffd9c2'], fog: '#f3d3cf', sun: '#fff0d2', amb: '#a8cdf5', ground: '#f3f7ff', dir: [0.62, 0.5, 0.5] }, st = G.stage(scene, pal, 260, [30, 150]); const b = new IW.Builder(60, 8);
    b.house(-9, -13, 9, 7, 3.4, '#b8653a', { doors: { s: [0] }, gable: 3.2, lit: 1 }); b.cyl(-6.4, -14, 0.5, 6, '#8296ab', { snow: 1 }).box(-9, -8.6, 9.6, 1.8, 0.3, '#8d5c36', { snow: 0 });
    b.ball(7.5, 0, -10, 3, '#eef8ff', { n: 3 }).cyl(7.2, -6.7, 1.05, 1.6, '#d9effa', { ghost: 1, rx: 1.5708, y: -0.1 }).cyl(7.2, -5.85, 0.8, 0.1, '#3a6f96', { ghost: 1, rx: 1.5708, y: 0.65 }); for (const [y, r] of [[0.9, 2.88], [1.75, 2.45]]) b.vis.push({ t: 'cyl', x: 7.5, y, z: -10, r, r2: r, h: 0.07, c: '#bfe0f2', n: 26 });
    b.vis.push({ t: 'cyl', x: 0, y: 0.03, z: 0.4, r: 3.2, r2: 3.2, h: 0.08, c: '#ffffff', n: 34 }, { t: 'cyl', x: 0, y: 0.06, z: 0.4, r: 2.9, r2: 2.9, h: 0.08, c: '#7fd2f2', n: 34, mat: 'ice' });
    b.snowman(4.6, -4.2).snowman(-4.2, -4.6).drift(-6, -1, 2.4).drift(6.5, 0.6, 2.8).drift(1, -9, 3).drift(-13, 3, 4).drift(13, 4, 4.5); b.lamp(-3.4, -6.4).lamp(3.2, -7.4).crate(-5.4, -3.2, 0.9).crate(-6.3, -3.5, 0.9).crate(-5.8, -3.3, 0.8, 0.9).barrel(5.8, -2.8);
    const r = IW.rng(3); for (let i = 0; i < 74; i++) { const a = r() * 6.283, d = 15 + r() * 34, x = Math.sin(a) * d, z = -Math.abs(Math.cos(a)) * d - (i % 3 ? 4 : 0); if (Math.hypot(x + 9, z + 13) < 7 || Math.hypot(x - 7.5, z + 10) < 5) continue; b.pine(x, z, 1.1 + r() * 0.9); }
    G.addVis(scene, b.vis, 80); st.follow(new V(0, 0, 0)); return { scene, st };
  };

  /* ---------- shop pictures: each one is the real 3D item, rendered once ---------- */
  let rt; G.thumb = (it, canvas) => {
    if (!rt) { const r = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); r.setSize(200, 200, false); const s = new T.Scene(), l = new T.DirectionalLight('#fff4e0', 2.8); l.position.set(2, 3, 4); s.add(new T.HemisphereLight('#cfe6ff', '#ffffff', 2.4), l); rt = { r, s, c: new T.PerspectiveCamera(28, 1, 0.1, 30) }; }
    const cos = [1, 0, 0, 0, 0, 0, 0, 0, 0]; cos[IW.SLOT[it.cat]] = it.id; const ch = new G.Char(cos), back = /backpack|cape|guitar|wings/.test(it.key), V3 = { hat: [1.68, 2.6, 0.45], glasses: [1.4, 2, 0.35], top: [0.84, 2.5, 0.5], pants: [0.42, 2.2, 0.6], shoes: [0.16, 1.7, 0.7], acc: [1.05, 3.1, back ? 2.6 : 0.5], trail: [0.75, 4.2, -1.25], fx: [1.15, 5.2, 0.4] }[it.cat]; ch.o.rotation.y = V3[2]; const g = new T.Group(); g.add(ch.o);
    if (it.cat === 'trail') for (let i = 0; i < 9; i++) { const k = it.key, c = k === 'rainbow' ? ['#ff4f4f', '#ff9d2e', '#ffe04a', '#4fd06a', '#4f8cff', '#a45fe0'][i % 6] : i % 2 ? it.b : it.a, s = 0.09 + (i * 7 % 5) * 0.022, q = new T.Mesh(k === 'heart' || k === 'star' ? shape(k, s * 1.3, 0.06) : Ball(s), new T.MeshLambertMaterial({ color: c, emissive: c, emissiveIntensity: 0.35, transparent: k === 'bubble', opacity: k === 'bubble' ? 0.65 : 1 })); q.position.set(0.45 + i * 0.1, 0.12 + (i * 5 % 7) * 0.13, 0.2); g.add(q); }
    if (it.key === 'sparkle' || it.key === 'frost') for (let i = 0; i < 12; i++) { const a = i * 2.4, q = new T.Mesh(shape('star', it.key === 'frost' ? 0.09 : 0.1, 0.03), new T.MeshBasicMaterial({ color: it.key === 'frost' ? '#6fcdf7' : '#ffc83d' })); q.position.set(Math.sin(a) * 0.75, 0.2 + i * 0.14, Math.cos(a) * 0.3 + 0.3); g.add(q); }
    if (it.cat === 'fx') ch.tick(0.6, { speed: 0 }, { add() { } }); rt.s.add(g); rt.c.position.set(0, V3[0] + V3[1] * 0.1, V3[1]); rt.c.lookAt(0, V3[0], 0); if (it.cat === 'trail') { rt.c.position.x = 0.35; rt.c.lookAt(0.35, 0.8, 0); }
    rt.r.render(rt.s, rt.c); const x = canvas.getContext('2d'); x.clearRect(0, 0, canvas.width, canvas.height); x.drawImage(rt.r.domElement, 0, 0, canvas.width, canvas.height); rt.s.remove(g);
  };
})();
