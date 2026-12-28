// ICE WATER - all music and sound is synthesised here, so there are no audio files to load.
(() => {
  const IW = globalThis.IW, A = IW.audio = { music: true, sfx: true }; let c, out, mus, fx, noise, timer, step = 0, next = 0, mode = 'lobby';
  A.start = () => {
    if (c) { if (c.state === 'suspended') c.resume(); return; } const C = globalThis.AudioContext || globalThis.webkitAudioContext; if (!C) return;
    try { c = new C(); } catch { return; } out = c.createDynamicsCompressor(); out.connect(c.destination); mus = c.createGain(); fx = c.createGain(); mus.connect(out); fx.connect(out); noise = c.createBuffer(1, c.sampleRate, c.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; A.apply(); c.resume?.(); timer = setInterval(sched, 60);
  };
  A.apply = () => { if (!c) return; mus.gain.value = A.music ? 0.3 : 0; fx.gain.value = A.sfx ? 0.75 : 0; };
  A.mode = m => { mode = m; };
  A.sleep = s => { if (c) s ? c.suspend() : c.resume(); };
  const tone = (to, f, t, len, type, vol, f2) => { const o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + len); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + len); o.connect(g).connect(to); o.start(t); o.stop(t + len + 0.02); };
  const hiss = (to, t, len, vol, type, f, f2, q = 1) => { const s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); s.buffer = noise; s.loop = true; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f, t); if (f2) b.frequency.exponentialRampToValueAtTime(f2, t + len); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len); s.connect(b).connect(g).connect(to); s.start(t, Math.random() * 0.8); s.stop(t + len); };
  // a small looping tune: bells over plucked bass, with drums added during matches and a faster pulse in the last 30 seconds
  const hz = n => 440 * 2 ** ((n - 69) / 12), CH = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]], MEL = [76, 0, 72, 74, 76, 0, 79, 0, 77, 0, 72, 0, 69, 72, 0, 0, 76, 0, 79, 76, 84, 0, 83, 79, 81, 0, 79, 0, 74, 0, 0, 0];
  function sched() {
    if (!c || c.state !== 'running') return; const len = 60 / (mode === 'rush' ? 156 : mode === 'match' ? 128 : 100) / 2; if (next < c.currentTime) next = c.currentTime + 0.05;
    while (next < c.currentTime + 0.18) { const s = step % 64, ch = CH[(s >> 4) % 4], t = next; if (A.music) {
      const m = MEL[s % 32]; if (m && (mode === 'lobby' || s < 32 || s % 4 === 0)) { tone(mus, hz(m), t, 0.9, 'sine', 0.2); tone(mus, hz(m) * 3, t, 0.35, 'sine', 0.05); }
      if (s % 8 === 0) for (const n of ch) tone(mus, hz(n), t, len * 8, 'triangle', 0.05); if (s % 4 === 0 || (mode !== 'lobby' && s % 4 === 3)) tone(mus, hz(ch[s % 8 ? 2 : 0] - 12), t, 0.3, 'triangle', 0.24);
      if (mode !== 'lobby') { if (s % 4 === 0) tone(mus, 130, t, 0.16, 'sine', 0.5, 45); if (s % 8 === 4) hiss(mus, t, 0.12, 0.2, 'highpass', 1500); hiss(mus, t, 0.03, s % 2 ? 0.05 : 0.09, 'highpass', 7000); } else if (s % 2 === 0) hiss(mus, t, 0.05, 0.035, 'highpass', 8000);
    } next += len; step++; }
  }
  const S = {
    click: t => tone(fx, 700, t, 0.07, 'triangle', 0.25, 1050), tick: t => tone(fx, 1500, t, 0.03, 'square', 0.06), coin: t => { tone(fx, 988, t, 0.08, 'square', 0.1); tone(fx, 1319, t + 0.07, 0.25, 'square', 0.1); }, buy: t => [784, 988, 1175, 1568].forEach((f, i) => tone(fx, f, t + i * 0.07, 0.25, 'triangle', 0.25)),
    jump: (t, v) => tone(fx, 260, t, 0.18, 'sine', 0.3 * v, 620), step: (t, v) => { hiss(fx, t, 0.07, 0.16 * v, 'bandpass', 900 + Math.random() * 500, 350, 0.8); hiss(fx, t + 0.02, 0.05, 0.08 * v, 'highpass', 3200); },
    freeze: (t, v) => { hiss(fx, t, 0.5, 0.35 * v, 'highpass', 2500, 7000); [2093, 2637, 3136, 3951, 4699].forEach((f, i) => tone(fx, f, t + i * 0.035, 0.45, 'sine', 0.12 * v)); tone(fx, 420, t, 0.3, 'sawtooth', 0.1 * v, 90); },
    splash: (t, v) => { hiss(fx, t, 0.6, 0.55 * v, 'lowpass', 3200, 350); for (let i = 0; i < 6; i++) tone(fx, 400 + Math.random() * 500, t + 0.08 + i * 0.06, 0.12, 'sine', 0.16 * v, 900 + Math.random() * 700); },
    beep: t => tone(fx, 660, t, 0.18, 'triangle', 0.35), go: t => { tone(fx, 1320, t, 0.5, 'triangle', 0.35); tone(fx, 880, t, 0.5, 'triangle', 0.25); }, reveal: t => [392, 523, 659, 784].forEach((f, i) => tone(fx, f, t + i * 0.06, 0.6, 'triangle', 0.2)), hunt: t => { tone(fx, 196, t, 0.7, 'sawtooth', 0.16, 98); tone(fx, 233, t + 0.12, 0.7, 'sawtooth', 0.13, 116); },
    win: t => [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => tone(fx, f, t + i * 0.12, 0.4, 'triangle', 0.28)), lose: t => [523, 466, 415, 349].forEach((f, i) => tone(fx, f, t + i * 0.2, 0.45, 'triangle', 0.24)), level: t => [659, 784, 988, 1319, 1568].forEach((f, i) => tone(fx, f, t + i * 0.08, 0.5, 'square', 0.08)), heart: (t, v) => { tone(fx, 62, t, 0.16, 'sine', 0.8 * v, 42); tone(fx, 58, t + 0.2, 0.18, 'sine', 0.6 * v, 40); }
  };
  A.play = (n, v = 1) => { if (c && A.sfx && c.state === 'running' && v > 0.02) try { S[n](c.currentTime + 0.001, v); } catch { } };
})();
