// Sound bench: the game's own audio-thread synth, fed a robot's lap of the game's own car physics, rendered offline
// and measured.
//
//   node tools/sound-bench.mjs [index.html] [out.wav]
//
// Loudness and true peak follow ITU-R BS.1770 (what Sony's ASWG-R001 and Wwise meter games with). The rest asks
// whether the mix tells you what you need: how hard the master is squashed. Math.random is seeded so two runs of the same file give the same numbers.
import { readFileSync, writeFileSync } from 'node:fs';
const GAME = process.argv[2] || new URL('../index.html', import.meta.url), OUT = process.argv[3];
const threeSrc = await (await fetch('https://cdn.jsdelivr.net/npm/three@0.147.0/build/three.min.js')).text();
const HTML = readFileSync(GAME, 'utf8'), L = HTML.split('<script>').pop().split('</script>')[0].split('\n');
const grab = (from, to) => { const a = L.findIndex(l => l.includes(from)), b = L.findIndex((l, i) => i > a && l.includes(to)); if (a < 0 || b < 0) throw new Error('index.html changed shape near: ' + from); return L.slice(a, b).join('\n'); };
const pick = re => L.filter(l => re.test(l)).join('\n');
new Function(L.join('\n'));   // the whole game must parse: the steps below read pieces of it as text, so a break elsewhere would slip past them
let seed = 1; Math.random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

// 1. A lap: the CPU drivers' full-pace plan on a real circuit, as the robot in gearbox-bench drives it.
const module = { exports: {} }; new Function('module', 'exports', threeSrc)(module, module.exports);
const code = [pick(/^const (TAU|clamp|lerp|smooth|angDiff) /), grab('function rng(', 'const store'), grab('// ---------- World constants', 'const BAND_COLORS'),
  pick(/^const (BAND_COLORS|TEAM_COLS)/), grab('const BAND_W = RB', '// ---------- Band rendering'), grab('const NAMES_A', '// ---------- Track meshes'),
  grab('function nearestTrack(', '// ---------- Scenery'), grab('const MU = 1.75', '// ---------- Input'), grab('function gridRev(', 'const camFwd')].join('\n');
const E = new Function('THREE', code + '\nreturn { simulate, SIZES, newCarState, carStep, speedProfile, gearRpm, MU, CP, STEER, SHIFT_AT, clamp, smooth, makeRace, raceStep, gridRev, launchRev };')(module.exports);
const { clamp, smooth } = E, dt = 1 / 240;
function steerTo(T, c) {   // pure pursuit on the racing line
  const M = T.M, v = Math.max(c.vx, 2), Ld = 9 + 0.4 * v; let j = c.idx, acc = -(c.along || 0); while (acc < Ld) { acc += T.ds; j = (j + 1) % M; }
  const lat = T.LO[j], dx = T.X[j] + T.NX[j] * lat - c.x, dz = T.Z[j] + T.NZ[j] * lat - c.z, ch = Math.cos(c.h), sh = Math.sin(c.h);
  const fx = dx * ch + dz * sh, fy = -dx * sh + dz * ch, aLat = E.MU * (9.81 + 0.5 * 1.225 * E.CP.ClA * v * v / E.CP.m);
  return clamp(v * 2 * fy / (fx * fx + fy * fy) / Math.min(aLat * E.STEER.lim / v, v * Math.tan(0.38) / (E.CP.a + E.CP.b)), -1, 1);
}
const SURF = { tarmac: 0, kerb: 1, grass: 2, gravel: 3 };
function drive(T, secs, pace) {   // pace above 1 overdrives the corners, so the tyres slide and sing as a pushing player's do
  const V = E.speedProfile(T, pace, 1.12), c = E.newCarState(T, 'auto'), M = T.M, inp = { steer: 0, thr: 0, brk: 0, clutch: 0, shift: 0 }, frames = [];
  for (let t = 0; t < secs; t += dt) {
    const e = V[(c.idx + Math.round(Math.max(c.vx, 2) * 0.1 / T.ds) + 1) % M] - c.vx;
    inp.thr = e > 0 ? clamp(e * 2, 0, 1) : 0; inp.brk = e < -0.3 ? clamp(-e * 0.6, 0, 1) : 0; inp.steer = steerTo(T, c);
    c.hit = 0; E.carStep(T, c, inp, dt);
    // exactly what updateAudio sends each frame
    frames.push([Math.max(2600, c.rpm), Math.max(c.thr, c.blipT > 0 ? 0.9 : 0), Math.abs(c.vx), Math.max(c.slip, 0.02 + 0.15 * smooth(0.15, 0.6, c.abs || 0)), c.shiftT > 0 ? 1 : 0, SURF[c.surf] || 0, c.hit || 0]);
  }
  return frames;
}

// 2. The worklet, with a tap on the master bus before its soft clip.
const W0 = HTML.split('const ENGINE_WORKLET = `')[1].split("registerProcessor('car-audio', Car);`")[0];
const patch = (s, a, b) => { if (!s.includes(a)) throw new Error('worklet changed shape near: ' + a); return s.replace(a, b); };
let W = W0.replace(/L\[n\] = (.*?);\s*R\[n\] = (.*?);/, (m) => m + ' __T.tick(this);');
W = patch(W, 'l = CEIL * sat(ml / CEIL);', '__T.bus = ml; l = CEIL * sat(ml / CEIL);');   // the master bus, just before its ceiling
const CEIL = +W.match(/CEIL = ([\d.]+)/)[1];
if (process.env.VOICE) W = W.replace(/const V = VOICES\.\w+/, 'const V = VOICES.' + process.env.VOICE);   // VOICE=lfa node tools/sound-bench.mjs
const __T = { bus: 0, tick: null }, sr = 48000;
class AWP { constructor() { this.port = { postMessage() {} }; } }
const build = src => { let P; new Function('sampleRate', 'AudioWorkletProcessor', 'registerProcessor', '__T', src + "\nregisterProcessor('car-audio', Car);")(sr, AWP, (n, c) => { P = c; }, __T); return P; };
const Proc = build(W);
// The same synth with only the road and wind left in the mix: what the wind sounds like on its own.
const mixLine = /let l = ctr \+[^;]*;/; if (!mixLine.test(W)) throw new Error('worklet changed shape near the mix');
const BedProc = build(W.replace(mixLine, 'let l = ctr + wl, r = ctr + wr;'));
// The grid before lights out, as updateAudio drives the rivals (gridRev, if this version has one; else they sit at idle).
const gridSrc = L.findIndex(l => l.startsWith('function gridRev('));
const gridRev = gridSrc < 0 ? null : new Function(L.slice(gridSrc, L.findIndex((l, i) => i > gridSrc && l === '}') + 1).join('\n') + '\nreturn gridRev;')();

function render(frames, opts = {}) {
  const p = new (opts.Proc || Proc)(), N = 128, perFrame = sr * dt, n = Math.floor(frames.length * perFrame / N) * N;
  const out = [new Float32Array(n), new Float32Array(n)], bus = new Float32Array(n), slip = new Float32Array(n / N);
  const tc = [0.02, 0.03, 0.05, 0.04];   // updateAudio's setTargetAtTime constants for rpm, load, speed, slip
  const P = { rpm: [4000], load: [0], cut: [0], on: [opts.on ?? 1], speed: [0], slip: [0], surf: [0] }; let s = 0;
  p.port.onmessage({ data: { on: 1, L: [0, 2, 0, 0, 0, 0, 1, 0], n: 0, cars: new Float32Array(88), env: [0, 0, 0, 0, 0], tun: 0, amb: [opts.venue ?? 0, opts.venue == null ? 0 : 1] } });
  const t0 = performance.now();
  for (let b = 0; b < n; b += N) {
    const f = frames[Math.min(frames.length - 1, Math.floor(b / perFrame))], k = N / sr;
    ['rpm', 'load', 'speed', 'slip'].forEach((key, i) => { P[key][0] += ([f[0], f[1], f[2], f[3]][i] - P[key][0]) * (1 - Math.exp(-k / tc[i])); });
    P.cut[0] = f[4]; P.surf[0] = f[5]; if (opts.onAt) P.on[0] = opts.onAt(b / sr); slip[b / N] = f[5] <= 1 && f[2] > 8 ? f[3] : 0; if (f[6]) p.port.onmessage({ data: f[6] });
    if (opts.world && Math.floor(b / sr * 60) !== Math.floor((b - N) / sr * 60)) p.port.onmessage({ data: { on: 1, L: [0, 2, 0, 0, 0, 0, 1, 0], env: [0, 0, 0, 0, 0], tun: 0, amb: [0, 0], ...opts.world(b / sr, 1 / 60) } });
    const L = out[0].subarray(b, b + N), R = out[1].subarray(b, b + N); let j = 0;
    __T.tick = () => { bus[b + j] = __T.bus; j++; };
    p.process([], [[L, R]], P);
  }
  const g = 0.5; for (const ch of out) for (let i = 0; i < n; i++) ch[i] *= g;   // the master gain at 100% volume
  return { out, bus, slip, secs: n / sr, cpu: (performance.now() - t0) / 1000 / (n / sr) };
}

// 3. Meters
function biquad(x, [b0, b1, b2, a1, a2]) { const y = new Float32Array(x.length); let x1 = 0, x2 = 0, y1 = 0, y2 = 0; for (let i = 0; i < x.length; i++) { const v = b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v; } return y; }
const KW = [[1.53512485958697, -2.69169618940638, 1.19839281085285, -1.69065929318241, 0.73248077421585], [1, -2, 1, -1.99004745483398, 0.99007225036621]];   // BS.1770 K-weighting at 48 kHz
function lufs(ch) {   // integrated loudness, gated (BS.1770-4)
  const k = ch.map(x => biquad(biquad(x, KW[0]), KW[1])), B = sr * 0.4, H = sr * 0.1, z = [];
  for (let s = 0; s + B <= k[0].length; s += H) { let e = 0; for (const c of k) for (let i = s; i < s + B; i++) e += c[i] * c[i]; z.push(e / B); }
  const L = e => -0.691 + 10 * Math.log10(e), abs = z.filter(e => L(e) > -70), rel = L(abs.reduce((a, b) => a + b, 0) / abs.length) - 10;
  const g = abs.filter(e => L(e) > rel); return L(g.reduce((a, b) => a + b, 0) / g.length);
}
function truePeak(ch) {   // 4x oversampled peak, windowed-sinc interpolation
  const T = 12, taps = [1, 2, 3].map(ph => { const f = []; for (let k = -T; k < T; k++) { const x = k + 1 - ph / 4; f.push(Math.sin(Math.PI * x) / (Math.PI * x) * (0.5 + 0.5 * Math.cos(Math.PI * x / T))); } return f; });
  let pk = 0; for (const x of ch) for (let i = T; i < x.length - T; i++) { pk = Math.max(pk, Math.abs(x[i])); for (const f of taps) { let v = 0; for (let k = 0; k < 2 * T; k++) v += f[k] * x[i - T + 1 + k]; pk = Math.max(pk, Math.abs(v)); } }
  return 20 * Math.log10(pk);
}
const sat = x => x > 3 ? 1 : x < -3 ? -1 : x * (27 + x * x) / (27 + 9 * x * x);
function squash(bus) {   // how much the master's soft clip pulls the bus down (dB), sample by sample
  const gr = []; for (let i = 0; i < bus.length; i += 4) { const a = Math.abs(bus[i]); if (a > 1e-3) gr.push(-20 * Math.log10(Math.abs(CEIL * sat(bus[i] / CEIL)) / a)); }
  gr.sort((a, b) => a - b); const over = gr.filter(g => g > 1).length / gr.length;
  return { p50: gr[gr.length >> 1], p99: gr[Math.floor(gr.length * 0.99)], over1: over * 100 };
}
function bandpass(x, f, q) { const w = 2 * Math.PI * f / sr, al = Math.sin(w) / (2 * q), a0 = 1 + al; return biquad(x, [al / a0, 0, -al / a0, -2 * Math.cos(w) / a0, (1 - al) / a0]); }

// 4. Scenes
const T = E.simulate(53, E.SIZES.l), lap = drive(T, 75, 1.04), r = render(lap);
const f = (x, d = 1) => x.toFixed(d), sq = squash(r.bus);
console.log(`SOUND BENCH  track l-53, ${f(r.secs, 0)} s of a pushing lap, open country, 100% volume`);
console.log(`  Integrated loudness      ${f(lufs(r.out))} LUFS    (ASWG-R001: -24 console, -18 portable, +-2)`);
console.log(`  True peak                ${f(truePeak(r.out))} dBTP    (limit -1)`);
console.log(`  Master soft clip         median ${f(sq.p50, 2)} dB, 99th pct ${f(sq.p99, 1)} dB, >1 dB squash ${f(sq.over1)}% of the time`);
// Speed you can hear (Horswill & Plooy 2008: 5 dB less noise and drivers judge themselves slower). Same revs and throttle,
// only the road speed changes: how much louder the whole car gets per doubling of speed.
const at = kmh => { const r = render(Array(240 * 4).fill([9000, 0.6, kmh / 3.6, 0.02, 0, 0, 0])); return lufs(r.out.map(c => c.subarray(sr))); };
const s75 = at(75), s150 = at(150), s300 = at(300);
console.log(`  Speed you can hear       ${f(s150 - s75)} dB from 75 to 150 km/h, ${f(s300 - s150)} dB from 150 to 300 (same revs and throttle; ${f(s75)}, ${f(s150)}, ${f(s300)} LUFS)`);
console.log(`  Audio thread             ${f(r.cpu * 100, 2)}% of real time (one car, Node)`);

// Short-term loudness, K-weighted, in windows of w seconds, from t0 to t1 (dB)
const kw = ch => ch.map(x => biquad(biquad(x, KW[0]), KW[1]));
const level = (k, t0, t1) => { let e = 0; const a = Math.floor(t0 * sr), b = Math.floor(t1 * sr); for (const c of k) for (let i = a; i < b; i++) e += c[i] * c[i]; return -0.691 + 10 * Math.log10(e / (b - a)); };
const lowpass = (x, f, q = 0.707) => { const w = 2 * Math.PI * f / sr, al = Math.sin(w) / (2 * q), a0 = 1 + al, c = Math.cos(w); return biquad(x, [(1 - c) / 2 / a0, (1 - c) / a0, (1 - c) / 2 / a0, -2 * c / a0, (1 - al) / a0]); };
const highpass = (x, f, q = 0.707) => { const w = 2 * Math.PI * f / sr, al = Math.sin(w) / (2 * q), a0 = 1 + al, c = Math.cos(w); return biquad(x, [(1 + c) / 2 / a0, -(1 + c) / a0, (1 + c) / 2 / a0, -2 * c / a0, (1 - al) / a0]); };
const energy = (x, t0, t1) => { let e = 0; for (let i = Math.floor(t0 * sr); i < Math.floor(t1 * sr); i++) e += x[i] * x[i]; return e; };
const mono = r => Float32Array.from(r.out[0], (v, i) => (v + r.out[1][i]) / 2);

// The grid: seven rivals in two columns ahead of you, you at idle, the five lights coming on a second apart.
const gs = [];
const grid = render(Array(240 * 6).fill([4000, 0, 0, 0.02, 0, 0, 0]).map((f, i) => [4000 + Math.sin(i / 240 * 1000 / 60) * 150, ...f.slice(1)]), { world: (t, dt) => {
  const S = /o = k \* CAR/.test(W) ? +W.match(/CAR = (\d+)/)[1] : 10, cars = new Float32Array(8 * S);
  for (let k = 0; k < 7; k++) { const [rpm, load] = gridRev ? gridRev(gs[k] ||= {}, dt, Math.min(5, Math.floor(t))) : [4000, 0]; cars.set([10 + 8 * k, 0.6, k % 2 ? -3 : 3, 0, 0, 1, 0, rpm, load, 0, k], k * S); }
  return { n: 7, cars };
} });
const gk = kw(grid.out), gl = []; for (let t = 0.5; t + 0.1 <= 6; t += 0.1) gl.push(level(gk, t, t + 0.1));
const gm = gl.reduce((a, b) => a + b) / gl.length, gsd = Math.sqrt(gl.reduce((a, b) => a + (b - gm) ** 2, 0) / gl.length);
console.log(`  Grid before lights out   loudness moves ${f(gsd, 2)} dB (SD of 100 ms), ${f(Math.max(...gl) - Math.min(...gl))} dB from quietest to loudest; by light ${[0, 1, 2, 3, 4, 5].map(k => f(level(gk, k + 0.05, k + 1))).join(' ')} LUFS`);

// Revs: full throttle from 5,000 to 12,500 rpm over 3 s, then at 9,000 rpm: 1 s off the throttle, 1 s flat out.
const rev = render(Array.from({ length: 240 * 5 }, (_, i) => { const t = i / 240; return t < 3 ? [5000 + 2500 * t, 1, 40, 0.02, 0, 0, 0] : [9000, t < 4 ? 0 : 1, 40, 0.02, 0, 0, 0]; }));
const rk = kw(rev.out), rm = mono(rev);
const lo = lowpass(lowpass(rm, 150), 150), env = lowpass(Float32Array.from(highpass(lowpass(rm, 4000), 500), Math.abs), 300), mod = bandpass(env, 70, 0.5);
const rough = Math.sqrt(energy(mod, 4.3, 4.9) / energy(env, 4.3, 4.9));   // how much the rasp throbs 20-150 times a second (roughness's range)
console.log(`  Revs you hear            ${f(level(rk, 2.5, 3) - level(rk, 0.3, 0.8))} dB from 5,500 to 12,000 rpm flat out; ${f(level(rk, 4.3, 4.9) - level(rk, 3.3, 3.9))} dB from lift to flat out at 9,000`);
console.log(`  Gnarl and oomph          rasp throb ${f(rough * 100)}% at 9,000 flat out; ${f(100 * energy(lo, 4.3, 4.9) / energy(rm, 4.3, 4.9))}% of the sound below 150 Hz`);

// Hits: cruising at 200 km/h, 9,000 rpm, then a wall at 1 s. How far the hit stands out over the car you were hearing
// (loudest 50 ms after, against the second before), and how long it stays out (until it's back within 3 dB).
const hitAt = mps => { const k = kw(render(Array.from({ length: 240 * 3 }, (_, i) => [9000, 0.8, 200 / 3.6, 0.02, 0, 0, i === 240 ? mps : 0])).out), base = level(k, 0.4, 1);
  let pk = -99, back = 2; for (let t = 1; t < 2.95; t += 0.01) { const x = level(k, t, t + 0.05) - base; pk = Math.max(pk, x); if (t > 1.05 && x < 3 && back === 2) back = t - 1; }
  return [pk, back, level(k, 1.3, 1.8) - base]; };
const [crashPk, crashT, crashDip] = hitAt(25), [tapPk] = hitAt(5);
console.log(`  Hits                     crash at 25 m/s stands out ${f(crashPk)} dB and lasts ${f(crashT * 1000, 0)} ms, then the car sits ${f(-crashDip)} dB under; a 5 m/s tap ${f(tapPk)} dB`);
// Where you hear your own car from: onboard (T-cam, 1.6 m), the chase view (10.5 m behind) and the far chase (16 m)
const view = V => { const m = mono(render(Array(240 * 3).fill([9000, 0.8, 200 / 3.6, 0.02, 0, 0, 0]), { world: () => ({ V }) })), h = highpass(highpass(m, 1500), 1500);
  return [lufs([m.subarray(sr)]), 100 * energy(h, 1, 3) / energy(m, 1, 3)]; };
const vs = [[1.6, 0.1], [10.5, 1], [16, 1]].map(view);
console.log(`  Camera                   onboard ${f(vs[0][0])} LUFS, ${f(vs[0][1])}% above 1.5 kHz; chase ${f(vs[1][0])}, ${f(vs[1][1])}%; far chase ${f(vs[2][0])}, ${f(vs[2][1])}%`);
// The launch, as updateAudio sends it: a Club field held at launch revs on the grid, then 3 s from lights out at 60 fps.
// Heard revs should stay up off the line (the automatic's physics alone sits at idle), and each car hand over on its own.
{ const T = E.simulate(204, E.SIZES.m), me = E.newCarState(T, 'auto'), R = E.makeRace(T, 'club', me, 3), g = [], inp = { steer: 0, thr: 1, brk: 0, clutch: 0, shift: 0 }, rv = R.cars.map(() => []);
  for (let i = 0; i < 360; i++) R.cars.forEach((o, n) => { if (o !== me) E.gridRev(g[n] ||= {}, 1 / 60, 5); });
  for (let i = 0; i < 180; i++) { for (let k = 0; k < 4; k++) E.raceStep(R, inp, 1 / 240); R.cars.forEach((o, n) => { if (o !== me) rv[n].push(E.launchRev(g[n], o, 1 / 60)); }); }
  const cs = rv.filter(r => r.length), low = Math.min(...cs.map(r => Math.min(...r.slice(0, 60)))), sp = cs.map(r => r[60]);
  console.log(`  Launch                   lowest revs heard in the first second ${f(low, 0)} rpm; at 1 s the field spans ${f(Math.min(...sp), 0)} to ${f(Math.max(...sp), 0)} rpm`); }
// Pitch and brightness flat out at 12,500 rpm, chase view: the strongest tone (a screaming F1 V10 at 19,000 rpm puts its
// firing note at 1,583 Hz), the spectral centroid, and the share of the sound above 1.5 kHz where an engine's scream lives.
{ const m = mono(render(Array(240 * 2).fill([12500, 1, 280 / 3.6, 0.02, 0, 0, 0]))).subarray(sr, sr * 2), N = 32768, re = new Float64Array(N), im = new Float64Array(N);
  for (let i = 0; i < N; i++) re[i] = m[i] * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / N));
  for (let i = 1, j = 0; i < N; i++) { let b = N >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= N; len <<= 1) { const a = -2 * Math.PI / len; for (let i = 0; i < N; i += len) for (let k = 0; k < len / 2; k++) { const c = Math.cos(a * k), d = Math.sin(a * k), xr = re[i + k + len / 2] * c - im[i + k + len / 2] * d, xi = re[i + k + len / 2] * d + im[i + k + len / 2] * c; re[i + k + len / 2] = re[i + k] - xr; im[i + k + len / 2] = im[i + k] - xi; re[i + k] += xr; im[i + k] += xi; } }
  let pk = 0, pf = 0, tot = 0, cen = 0, hi = 0; for (let k = 1; k < N / 2; k++) { const fq = k * sr / N, e = re[k] * re[k] + im[k] * im[k]; tot += e; cen += fq * e; if (fq > 1500) hi += e; if (fq > 60 && e > pk) { pk = e; pf = fq; } }
  console.log(`  Flat out at 12,500 rpm   strongest tone ${f(pf, 0)} Hz, centroid ${f(cen / tot, 0)} Hz, ${f(100 * hi / tot)}% above 1.5 kHz`); }
// Rivals, one at a time, 9 m ahead and pulling away at 10,000 rpm flat out: how different any two sound. Each one's
// spectrum in third-octave bands (100 Hz to 8 kHz) with its level evened out; two rivals are as far apart as the RMS of
// their band differences (dB). Car k sits in its own slot and is on team k; the others are parked out of earshot.
{ const S = /o = k \* CAR/.test(W) ? +W.match(/CAR = (\d+)/)[1] : 10, bands = [], lv = [];
  for (let k = 0; k < 8; k++) {
    const m = mono(render(Array(240 * 2).fill([4000, 0, 0, 0.02, 0, 0, 0]), { on: 0, world: () => { const cars = new Float32Array(8 * S);
      for (let j = 0; j < 8; j++) cars.set([j === k ? 9 : 2000, 0.6, 0, j === k ? 1 : 0, 0, 1, 0, 10000, 1, 0, j].slice(0, S), j * S); return { n: 8, cars }; } })).subarray(sr, sr * 2);
    lv.push(lufs([m]));
    const N = 32768, re = new Float64Array(N), im = new Float64Array(N);
    for (let i = 0; i < N; i++) re[i] = m[i] * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / N));
    for (let i = 1, j = 0; i < N; i++) { let b = N >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
    for (let len = 2; len <= N; len <<= 1) { const a = -2 * Math.PI / len; for (let i = 0; i < N; i += len) for (let q = 0; q < len / 2; q++) { const c = Math.cos(a * q), d = Math.sin(a * q), xr = re[i + q + len / 2] * c - im[i + q + len / 2] * d, xi = re[i + q + len / 2] * d + im[i + q + len / 2] * c; re[i + q + len / 2] = re[i + q] - xr; im[i + q + len / 2] = im[i + q] - xi; re[i + q] += xr; im[i + q] += xi; } }
    const db = []; for (let fc = 100; fc <= 8000; fc *= 2 ** (1 / 3)) { let e = 1e-20; for (let q = Math.ceil(fc / 2 ** (1 / 6) * N / sr); q < fc * 2 ** (1 / 6) * N / sr; q++) e += re[q] * re[q] + im[q] * im[q]; db.push(10 * Math.log10(e)); }
    const mean = db.reduce((a, b) => a + b) / db.length; bands.push(db.map(x => x - mean));
  }
  const d = []; for (let a = 0; a < 8; a++) for (let b = a + 1; b < 8; b++) d.push(Math.sqrt(bands[a].reduce((t, x, i) => t + (x - bands[b][i]) ** 2, 0) / bands[a].length));
  d.sort((a, b) => a - b);
  console.log(`  Rivals told apart        two rivals differ by ${f(d[d.length >> 1])} dB (median of 28 pairs), the closest two by ${f(d[0])} dB; loudest to quietest ${f(Math.max(...lv) - Math.min(...lv))} dB (${lv.map(x => f(x)).join(' ')})`); }
// Wind on its own at 300 km/h: low whoosh against high hiss
const bed = mono(render(Array(240 * 3).fill([9000, 0.6, 300 / 3.6, 0.02, 0, 0, 0]), { Proc: BedProc }));
const wl = lowpass(lowpass(bed, 700), 700), wh = highpass(highpass(bed, 2000), 2000);
console.log(`  Wind at 300 km/h         whoosh (below 700 Hz) vs hiss (above 2 kHz): ${f(10 * Math.log10(energy(wl, 1, 3) / energy(wh, 1, 3)))} dB`);
// Ring: a hard rev, then the engine stops dead (no ambience), with the place open (0), typical (0.5) and walled in by
// stands or rock (1) on both sides. How long it keeps sounding (to 30 dB down from the rev).
{ const ring = a => { const rr = mono(render(Array(240 * 3).fill([11500, 1, 0, 0.02, 0, 0, 0]), { onAt: t => t < 1 ? 1 : 0, world: () => ({ far: [a, a] }) })), W = Math.floor(sr * 0.01), lv = [];
    for (let i = 0; i + W <= rr.length; i += W) { let e = 0; for (let j = i; j < i + W; j++) e += rr[j] * rr[j]; lv.push(10 * Math.log10(e / W + 1e-20)); }
    const ref = lv.slice(70, 100).reduce((x, y) => x + y) / 30; let k = 100; while (k < lv.length && lv[k] > ref - 30) k++; return (k - 100) * 10; };
  console.log(`  Ring after a rev          the place sounds on after the engine stops (to 30 dB down): open ${ring(0)} ms, typical ${ring(0.5)} ms, walled in ${ring(1)} ms`); }
// Crackle: lift off at 11,000 rpm and coast down for 2 s, with a downshift's cut every half second. Real overrun pops
// are separate bangs with quiet between (peaky, 10-40 a second); a smear of them is static (flat, hundreds a second).
{ const fr = []; for (let i = 0; i < 240 * 2.5; i++) { const t = i / 240; fr.push(t < 0.5 ? [11000, 1, 60, 0.02, 0, 0, 0] : [11000 - 2000 * (t - 0.5), 0, 60, 0.02, (t - 0.5) % 0.5 < 0.08 ? 1 : 0, 0, 0]); }
  const m = highpass(mono(render(fr)), 300).subarray(sr * 0.5), W = Math.floor(sr * 0.003), e = []; for (let i = 0; i + W <= m.length; i += W) { let pk = 0; for (let j = i; j < i + W; j++) pk = Math.max(pk, Math.abs(m[j])); e.push(pk); }
  const med = [...e].sort((a, b) => a - b)[e.length >> 1]; let n = 0; for (let i = 1; i < e.length; i++) if (e[i] > 3 * med && e[i - 1] <= 3 * med) n++;
  let pk = 0, rs = 0; for (const x of m) { pk = Math.max(pk, Math.abs(x)); rs += x * x; }
  console.log(`  Crackle                  coasting down from 11,000 rpm: ${f(n / 2, 0)} bangs a second standing 3x over the rest, peak ${f(20 * Math.log10(pk / Math.sqrt(rs / m.length)))} dB over the average`); }
// Pass-bys: a post every 20 m, 6 m to your right, at 300 km/h. How much the rushing air on that side swells at each post,
// and how much louder that side's air is than with no posts at all.
{ const v = 300 / 3.6, px = new Float32Array(24), W = Math.floor(sr * 0.02), per = Math.round(0.24 / 0.02);
  const side = np => { const pr = render(Array(240 * 3).fill([9000, 0.8, v, 0.02, 0, 0, 0]), { world: t => { const x = v * t, k0 = Math.round(x / 20) - 4; for (let k = 0; k < 8; k++) px.set([(k0 + k) * 20, 6, 1], k * 3); return { L: [x, 2, 0, v, 0, 0, 1, 0], px, np }; } });
    const b = lowpass(highpass(pr.out[1], 400), 4000), rm = []; for (let i = sr; i + W <= 3 * sr; i += W) { let e = 0; for (let j = i; j < i + W; j++) e += b[j] * b[j]; rm.push(e); } return rm; };
  const a = side(8), o = side(0), sw = []; for (let i = 0; i + per <= a.length; i += per) { const w = a.slice(i, i + per); sw.push(10 * Math.log10(Math.max(...w) / Math.max(1e-12, Math.min(...w)))); }
  console.log(`  Pass-bys                 a post every 20 m at 300 km/h: the air on its side swells ${f(sw.sort((x, y) => x - y)[sw.length >> 1])} dB at each one, ${f(10 * Math.log10(a.reduce((x, y) => x + y) / o.reduce((x, y) => x + y)))} dB over no posts`); }
if (OUT) {   // 16-bit stereo WAV, to listen to
  const n = r.out[0].length, buf = Buffer.alloc(44 + n * 4), w = (s, o) => buf.write(s, o);
  w('RIFF', 0); buf.writeUInt32LE(36 + n * 4, 4); w('WAVEfmt ', 8); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22);
  buf.writeUInt32LE(sr, 24); buf.writeUInt32LE(sr * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34); w('data', 36); buf.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) for (let c = 0; c < 2; c++) buf.writeInt16LE(Math.round(clamp(r.out[c][i], -1, 1) * 32767), 44 + i * 4 + c * 2);
  writeFileSync(OUT, buf); console.log('  wrote ' + OUT);
}
