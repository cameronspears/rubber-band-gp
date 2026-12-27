// Sound bench: the game's own audio-thread synth, fed a robot's lap of the game's own car physics, rendered offline
// and measured.
//
//   node tools/sound-bench.mjs [index.html] [out.wav]
//
// Loudness and true peak follow ITU-R BS.1770 (what Sony's ASWG-R001 and Wwise meter games with). The rest asks
// whether the mix tells you what you need: how hard the master is squashed. Math.random is seeded so two runs of the same file give the same numbers.
import { readFileSync, writeFileSync } from 'node:fs';
import { game, cdnThree, three, run } from './engine.mjs';
const G = game(process.argv[2]), { html: HTML, L } = G, OUT = process.argv[3];
new Function(L.join('\n'));   // the whole game must parse: the steps below read pieces of it as text, so a break elsewhere would slip past them
let seed = 1; Math.random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

// 1. A lap: the CPU drivers' full-pace plan on a real circuit, as the robot in gearbox-bench drives it.
const contacts = HTML.includes('const PEAK_SLIP =');
const E = run(three(await cdnThree()), G.race() + '\n' + G.grab(contacts ? 'const SURF_CODE =' : 'function gridRev(', 'const camFwd'),
  'simulate, SIZES, newCarState, carStep, speedProfile, gearRpm, MU, CP, STEER, SHIFT_AT, clamp, smooth, makeRace, raceStep, collide, gridRev, revGrid, freeRev, motorRpm, motorLoad' + (contacts ? ', tyreFrame, rivalTyres, PEAK_SLIP' : ''));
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
    // Shared driving inputs for comparing mixes. Live races also send wheel, weather and scenery data.
    frames.push([E.motorRpm(c), E.motorLoad(c), Math.abs(c.vx), Math.max(c.slip, 0.02 + 0.15 * smooth(0.15, 0.6, c.abs || 0)), c.shiftT > 0 ? c.rpm + (c.flare || 0) : 0, SURF[c.surf] || 0, c.hit || 0]);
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
const engine = W.includes('recordedEngine(') && !process.env.SYNTH_ONLY && !process.env.VOICE
  ? Buffer.from(readFileSync(new URL('../audio/engine.js', import.meta.url), 'utf8').split('"')[1], 'base64') : null;
if (engine && engine.length !== (1554 * 2 + 138) * 320 * 2) throw Error('Unexpected crank recording length');
// The same synth with only the road and wind left in the mix: what the wind sounds like on its own.
const mixLine = /let l = ctr \+[^;]*;/; if (!mixLine.test(W)) throw new Error('worklet changed shape near the mix');
const BedProc = build(W.replace(mixLine, 'let l = ctr + wl, r = ctr + wr;'));

function render(frames, opts = {}) {
  const p = opts.node || new (opts.Proc || Proc)(), N = 128, perFrame = sr * dt, n = Math.floor(frames.length * perFrame / N) * N;
  if (engine) p.port.onmessage({ data: { engine: new Int16Array(engine.buffer, engine.byteOffset, engine.length / 2) } });
  const out = [new Float32Array(n), new Float32Array(n)], bus = new Float32Array(n), slip = new Float32Array(n / N);
  const tc = [0.012, 0.021, 0.05, 0.04];   // updateAudio's setTargetAtTime constants for rpm, load, speed, slip
  const P = { rpm: [4000], load: [0], cut: [0], on: [opts.on ?? 1], speed: [0], slip: [0], surf: [0] }; let s = 0;
  p.port.onmessage({ data: { on: 1, L: [0, 2, 0, 0, 0, 0, 1, 0], n: 0, cars: new Float32Array(88), env: [0, 0, 0, 0, 0], tun: 0, amb: [opts.venue ?? 0, opts.venue == null ? 0 : 1] } });
  const t0 = performance.now();
  for (let b = 0; b < n; b += N) {
    const f = frames[Math.min(frames.length - 1, Math.floor(b / perFrame))], k = N / sr;
    tc[0] = f[4] ? 0.0035 : 0.012;
    ['rpm', 'load', 'speed', 'slip'].forEach((key, i) => { P[key][0] += (f[i] - P[key][0]) * (1 - Math.exp(-k / tc[i])); });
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
  for (let k = 0; k < 7; k++) { const [rpm, load] = E.gridRev(gs[k] ||= {}, dt, Math.min(5, Math.floor(t))); cars.set([10 + 8 * k, 0.6, k % 2 ? -3 : 3, 0, 0, 1, 0, rpm, load, 0, k], k * S); }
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
// Approximate the two listening positions at a steady 200 km/h on level ground.
const view = V => { const m = mono(render(Array(240 * 3).fill([9000, 0.8, 200 / 3.6, 0.02, 0, 0, 0]), { world: () => ({ V }) })), h = highpass(highpass(m, 1500), 1500);
  return [lufs([m.subarray(sr)]), 100 * energy(h, 1, 3) / energy(m, 1, 3)]; };
const vs = [[.83, -.42], [7.1, .94]].map(view);
console.log(`  Camera                   visor ${f(vs[0][0])} LUFS, ${f(vs[0][1])}% above 1.5 kHz; chase ${f(vs[1][0])}, ${f(vs[1][1])}%`);
// A release on green used to leave an automatic revving forever. Exercise
// both pedals at the transition, including a driver who never touches the gas again.
{ const T = E.simulate(204, E.SIZES.m);
  for (const thr of [0, 1]) {
    const me = E.newCarState(T), race = E.makeRace(T, 'club', me, 3), inp = { steer: 0, thr, brk: 0, clutch: 0, shift: 0 };
    for (let i = 0; i < 360; i++) E.revGrid(race, 1 / 60, Math.floor(i / 60));
    for (let i = 0; i < (thr ? 240 : 36); i++) E.freeRev(me, 1, dt);
    let last = E.motorRpm(me), step = 0;
    for (let i = 0; i < 240; i++) {
      E.raceStep(race, inp, dt);
      const rpm = E.motorRpm(me);
      if (!thr && rpm > last) throw Error('Revs rose with the pedal released');
      step = Math.max(step, Math.abs(last - rpm)); last = rpm;
    }
    const field = race.cars.map(E.motorRpm);
    if (!(step < 200 && (thr ? Math.min(...field) > 5000 && last > me.rpm : last === 4000))) throw Error('Broken launch at throttle ' + thr);
    console.log(`  ${thr ? 'Launch' : 'Lift  '}                   ${f(last, 0)} rpm after a second, largest step ${f(step, 0)} rpm at 240 Hz`);
  }
}
// Count audible cuts through all seven upshifts. Leave out alternate
// 40 ms pulses as a late frame would. The gear change must still be heard.
if (engine) {
  const node = new Proc(), motor = node.sound, pressure = motor.pressure.bind(motor);
  let dips = 0, previous = 1, latest = 0;
  motor.pressure = (step, rpm) => {
    const p = pressure(step, rpm);
    if (previous >= 0.5 && p < 0.5) dips++;
    if (previous < 0.5 && p >= 0.5) latest = Math.max(latest, rpm);
    return previous = p;
  };
  // The first picture shows the flywheel halfway through its fall.
  // Only the next picture, 33 ms later, shows it locked to the shaft.
  const shifts = render(Array.from({ length: 480 }, (_, i) => {
    const rpm = i < 60 ? 11500 : i % 60 < 8 ? 10250 : i % 60 < 30 ? 9000 : 11500;
    return [rpm, 1, 45, 0, i % 120 >= 60 && i % 120 < 70 ? 9000 : 0, 0, 0];
  }), { node, world: t => ({ gear: 1 + Math.floor(t * 4), shaft: 9000 }) });
  // The pistons keep moving while the sparks cut. Compare the low end
  // during each cut with the same length of audio just before it.
  const low = lowpass(mono(shifts), 300);
  let ready = 0, cut = 0;
  for (let t = 0.25; t < 2; t += 0.25) {
    ready += energy(low, t - 0.044, t - 0.02);
    cut += energy(low, t + 0.006, t + 0.030);
  }
  const change = 10 * Math.log10(cut / ready);
  console.log('  Seven upshifts           ' + f(change) + ' dB below 300 Hz during the cuts');
  if (!(change > -5)) throw Error('Engine rumble cut out between gears');
  if (dips !== 7) throw Error('Heard ' + dips + ' of seven upshifts');
  if (!(latest > 8900 && latest < 9900)) throw Error('Shift came back at ' + latest + ' rpm for a 9000 rpm gear');
}
// Use the same Hann window and FFT for the player and opponents.
function spectrum(samples, N = 32768) {
  const re = new Float64Array(N), im = new Float64Array(N);
  for (let i = 0; i < N; i++) re[i] = samples[i] * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / N));
  for (let i = 1, j = 0; i < N; i++) {
    let b = N >> 1;
    for (; j & b; b >>= 1) j ^= b;
    j ^= b;
    if (i < j) [re[i], re[j]] = [re[j], re[i]];
  }
  for (let h = 1; h < N; h *= 2) for (let k = 0; k < h; k++) {
    const a = -Math.PI * k / h, c = Math.cos(a), d = Math.sin(a);
    for (let i = k; i < N; i += h * 2) {
      const x = re[i + h] * c - im[i + h] * d, y = re[i + h] * d + im[i + h] * c;
      re[i + h] = re[i] - x; im[i + h] = im[i] - y;
      re[i] += x; im[i] += y;
    }
  }
  return Float64Array.from({ length: N / 2 }, (_, i) => re[i] ** 2 + im[i] ** 2);
}
{
  const m = mono(render(Array(240 * 2).fill([12500, 1, 280 / 3.6, 0.02, 0, 0, 0]))).subarray(sr);
  const power = spectrum(m);
  let pk = 0, pf = 0, tot = 0, cen = 0, hi = 0;
  for (let k = 1; k < power.length; k++) {
    const fq = k * sr / (2 * power.length), e = power[k];
    tot += e; cen += fq * e;
    if (fq > 1500) hi += e;
    if (fq > 60 && e > pk) { pk = e; pf = fq; }
  }
  console.log(`  Flat out at 12,500 rpm   strongest tone ${f(pf, 0)} Hz, centroid ${f(cen / tot, 0)} Hz, ${f(100 * hi / tot)}% above 1.5 kHz`);
}
// One team at a time, 9 m ahead. Keep all eight slots occupied but put the
// other seven out of earshot. SWEEP=1 checks each car at seven engine speeds.
{
  const S = +W.match(/CAR = (\d+)/)?.[1] || 10, bands = [], lv = [], errors = [];
  const speeds = engine && process.env.SWEEP ? [4500, 6000, 7750, 9300, 10000, 11100, 12500] : [10000];
  const N = 65536, frames = Array(Math.ceil((32768 + N) / (sr * dt))).fill([4000, 0, 0, 0.02, 0, 0, 0]);
  for (const rpm of speeds) for (let team = 0; team < 10; team++) {
    const cars = new Float32Array(8 * S);
    for (let j = 0; j < 8; j++) {
      const near = j === team % 8;
      cars.set([near ? 9 : 1500, 0.6, 0, 0, 0, 1, 0, rpm, 1, 0, near ? team : j].slice(0, S), j * S);
    }
    const m = mono(render(frames, { on: 0, world: () => ({ n: 8, cars }) })).subarray(32768);
    const power = spectrum(m, N);
    // Five firings per bank every two crank revolutions. Interpolate the
    // peak between bins to distinguish pitch errors below one hertz.
    const bank = rpm / 24 * N / sr;
    let peak = Math.ceil(bank * 0.83);
    for (let i = peak + 1; i <= bank * 1.085; i++) if (power[i] > power[peak]) peak = i;
    const a = Math.log(power[peak - 1]), b = Math.log(power[peak]), c = Math.log(power[peak + 1]);
    const hz = (peak + 0.5 * (a - c) / (a - 2 * b + c)) * sr / N;
    errors.push(Math.abs(hz * 24 - rpm));
    if (rpm !== 10000) continue;
    lv.push(lufs([m]));
    // Compare tone at the same volume using one-third octave bands.
    const db = [];
    for (let fc = 100; fc <= 8000; fc *= 2 ** (1 / 3)) {
      let e = 1e-20;
      for (let q = Math.ceil(fc / 2 ** (1 / 6) * N / sr); q < fc * 2 ** (1 / 6) * N / sr; q++) e += power[q];
      db.push(10 * Math.log10(e));
    }
    const mean = db.reduce((a, b) => a + b) / db.length;
    bands.push(db.map(x => x - mean));
  }
  errors.sort((a, b) => a - b);
  const mid = errors.length / 2;
  console.log(`  Rival bank pitch         ${errors.length} runs, median error ${f((errors[mid - 1] + errors[mid]) / 2, 2)} rpm, worst ${f(errors.at(-1), 2)} rpm`);
  if (engine && !errors.every(x => x < 24)) throw Error('Rival firing note missed the crank speed by over 1 Hz');
  const d = [];
  for (let a = 0; a < bands.length; a++) for (let b = a + 1; b < bands.length; b++)
    d.push(Math.sqrt(bands[a].reduce((t, x, i) => t + (x - bands[b][i]) ** 2, 0) / bands[a].length));
  d.sort((a, b) => a - b);
  console.log(`  Rivals told apart        two rivals differ by ${f(d[d.length >> 1])} dB (median of ${d.length} pairs), the closest two by ${f(d[0])} dB. Loudest to quietest ${f(Math.max(...lv) - Math.min(...lv))} dB (${lv.map(x => f(x)).join(' ')})`);
}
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

// One impulse into the wall send, with the direct car, road reflection and distant echoes silent.
// A camera 10 m back and 2 m higher hears the mirror of the engine 16 m to its right.
{
  const current = HTML.includes('const ECHO_SURFACE =');
  const geom = [G.pick(/^const (W|clamp) /), G.grab('const hitCircle =', '// Braking line chevrons'), G.grab(current ? 'const ECHO_SURFACE =' : 'function soundEnv(', 'function passBy(')];
  const { hitCapsule, solidIndex, soundEnv } = run(null, geom.join('\n'), 'hitCapsule, solidIndex, soundEnv');
  const impulse = build(patch(patch(W, 'me = (l + r) * 0.5;', 'me = Math.round(this.t * sr) === sr / 4 ? 1 : 0; l = r = 0;'), 'const dry = me * this.gain', 'const dry = 0'));
  const test = (sound, height) => {
    const wall = hitCapsule(-30, 8.1, 30, 8.1, 0.1, 53, 53 + height, sound === 'tyre' ? 0.05 : 0.15); wall.sound = sound;
    const env = soundEnv({ hits: solidIndex([wall]) }, { x: 0, y: 53, z: 0, h: 0 }, { x: -10, y: 55.6, z: 0 }, 1, 0);
    if (current) env.fill(0, 20, 24);
    const { out } = render(Array(80).fill([4000, 1, 0, 0, 0, 0, 0]), { Proc: impulse, world: () => ({ env, n: 0, far: [0, 0] }) });
    const [left, right] = out.map(x => (x.indexOf(Math.max(...x)) - sr / 4) * 1000 / sr);
    const level = hz => {
      let re = 0, im = 0;
      for (let i = 0; i < out[1].length; i++) if (Math.abs((i / sr - 0.25) * 1000 - (left + right) / 2) < 8) {
        const a = 2 * Math.PI * hz * i / sr; re += out[1][i] * Math.cos(a); im += out[1][i] * Math.sin(a);
      }
      return 20 * Math.log10(Math.hypot(re, im));
    };
    return { mean: (left + right) / 2, lead: left - right, bass: level(250), high: level(6000) };
  };
  const wall = test('concrete', 5), rail = test('rail', 1), tyre = test('tyre', 1);
  const expected = (Math.hypot(16, 10, 2) - Math.hypot(10, 2)) * 1000 / 343, loss = rail.high - tyre.high;
  console.log(`  Wall 8 m to the right    echo ${f(wall.mean, 4)} ms, expected ${f(expected, 4)} ms, right ear leads by ${f(wall.lead, 4)} ms. Tyres vs steel at 6 kHz: ${f(loss, 2)} dB quieter`);
  if (current || !process.argv[2]) {
    if (!(Math.abs(wall.mean - expected) < 0.05 && wall.lead > 0.3 && wall.lead < 0.55)) throw Error('Wall echo arrived late, early or on the wrong side');
    if (!(Number.isFinite(loss) && loss > 12 && loss > rail.bass - tyre.bass + 8)) throw Error('Tyre wall lost its treble damping');
  }
  // At 288 km/h, a rival moves several metres during a bounce. Check
  // the distance from its earlier position, independently of the solver.
  const tunnel = { hits: solidIndex([-7.1, 9.1].map(z => hitCapsule(-30, z, 30, z, 0.1, 53, 60.2, 0.15))) };
  const ear = { x: -10, y: 55.6, z: 0 }, player = { x: 0, y: 53, z: 0 };
  for (const speed of [-80, 80]) {
    const cars = [0, 53.6, 1, speed, 0, 1, 0, 10000, 1, 0, 0];
    const env = soundEnv(tunnel, player, ear, 1, 0, 1, cars, 1);
    let direct = 0;
    for (let i = 0; i < 12; i++) direct = Math.hypot(10 - speed * direct, 2, 1) / 343;
    for (const [idx, y, z] of [[32, 2, -15], [36, 2, 17], [40, 3.2, 1], [44, 11.2, 1]]) {
      const arrival = direct + env[idx] / 343, distance = Math.hypot(10 - speed * arrival, y, z);
      if (!(env[idx + 1] > 0 && Math.abs(distance - arrival * 343) < 0.001 && Math.abs(env[idx + 2] - z / distance) < 0.001))
        throw Error('Rival reflection missed its moving source at ' + speed + ' m/s');
    }
  }
}

// An external camera should hear a steady note change pitch as your car passes.
// Substitute a tone before the travel delay to separate Doppler from the engine.
{
  const tone = build(W.replace(mixLine, 'let l = Math.sin(2 * Math.PI * 1000 * this.t), r = l;'));
  const frames = Array(720).fill([9000, 0.8, 80, 0, 0, 0, 0]);
  const { out } = render(frames, { Proc: tone, world: t => {
    const x = (t - 1.5) * 80;
    return { n: 0, tv: [x, 2, 0, 80, 0], V: [Math.abs(x), 1], far: [0, 0] };
  } });
  const pitch = (start, speed) => {
    const expected = 1000 * 343 / (343 - speed), y = out[0];
    let last = 0, sum = 0, err = 0, n = 0;
    for (let i = Math.round(start * sr); i < (start + 0.4) * sr; i++) if (y[i - 1] < 0 && y[i] >= 0) {
      const t = i - y[i] / (y[i] - y[i - 1]);
      if (last) { const hz = sr / (t - last); sum += hz; err += (hz - expected) ** 2; n++; }
      last = t;
    }
    const rms = Math.sqrt(err / n);
    if (W.includes('recordedEngine(') && !(rms < 2)) throw Error('Unsteady or missing replay Doppler');
    return f(sum / n, 2) + ' Hz (' + f(rms, 2) + ' Hz RMS error)';
  };
  console.log(`  Replay at 288 km/h       1 kHz approaching ${pitch(0.7, 80)}, receding ${pitch(1.9, -80)}`);
}

// Go from the car to a microphone 240 m up the straight. Measure the
// transition while the first sound in flight reaches the new camera.
if (W.includes('recordedEngine(')) {
  const fly = render(Array(720).fill([11000, 1, 80, 0, 0, 0, 0]), { world: t => {
    const d = 240 - 80 * (t - 1);
    return t < 1 ? { V: [1.6, 1] } : { V: [d, 1], tv: [-d, 2, 0, 80, 0], cut: t < 1.015 };
  } }).out;
  const drop = level(fly, 0.7, 0.95) - level(fly, 1.4, 1.7);
  console.log(`  At the flag              ${f(drop)} dB drop into the long shot`);
  if (!(drop > 0 && drop < 12)) throw Error('Lost the engine as the results camera took over');
}

// A pileup at a tunnel mouth. Check the actual output, including any
// filtering after the peak limiter, before a WAV writer can hide clipping.
if (HTML.includes('const ECHO_SURFACE =')) {
  const cars = new Float32Array(88), env = new Float32Array(169), effects = new Float32Array(80);
  for (let k = 0; k < 8; k++) {
    cars.set([(k % 4 - 1.5) * 3, 1, k < 4 ? -2 : 2, 90, 0, 1, 0, 12500 + k * 20, 1, 0, k], 11 * k);
    effects.set([0.8, 1, 0, k % 6, 0.4, 0.2, 0.25, 0, 1.04, 0.93], 10 * k);
    env.set([4 + 4 * k, 0.26 / (1 + k * 0.2), k % 2 ? 0.8 : -0.8, 9500], 4 * k);
    env.set([11 + k, 0.47, -0.8, 8500, 16 - k, 0.39, 0.8, 4700, 0.4, 0.2, 0, 3600, 7, 0.38, 0, 5100], 32 + 16 * k);
  }
  const frames = Array(480).fill([12750, 1, 90, 0.1, 0, 1, 0]);
  frames[240] = [12750, 1, 90, 0.1, 0, 1, { hit: 35, mat: 1, pan: 0.9, slide: 1 }];
  // A silent decoded bank exercises the wet contact path without an MP3 dependency.
  const node = new Proc(), channel = new Float32Array(7 * 294000 + 150000 + 49200);
  node.port.onmessage({ data: { field: [channel, channel] } });
  const { out, cpu } = render(frames, { node, world: t => {
    effects[2] = t >= 1 && t < 1.016 ? 22 : 0;
    return {
      L: [0, 2, 0, 90, 0, 0, 1, 0], V: [2, 1], n: 8, cars, env, effects,
      rain: 1, water: 1, tun: t > 0.5 ? 1 : 0, far: [1, 1], crowd: [-2, 2, 8, 0.95, 1],
    };
  } });
  const peak = truePeak(out);
  console.log(`  Tunnel pileup            ${f(peak, 2)} dBTP with eight rivals and a rail impact, ${f(cpu * 100, 1)}% of real time (Node)`);
  if (!(peak <= -1)) throw Error('Tunnel pileup exceeded the output ceiling');
  // In Knockout the last rival can move up six slots in one frame.
  const survivor = node.rivals[6];
  node.port.onmessage({ data: { L: [0, 2, 0, 90, 0, 0, 1, 0], amb: [0, 0], env: [], n: 1, cars: cars.slice(66, 77) } });
  if (node.rivals[0] !== survivor) throw Error('An eliminated rival left its engine and echoes on another car');
  // A cut out of earshot must retire the last impact before the camera comes back.
  render(frames.slice(0, 60), { node, world: () => ({ n: 8, cars, cut: true, L: [500, 2, 0, 0, 0, 0, 1, 0] }) });
  if (node.rivals[0].buf.some(Boolean) || node.rivals[0].impact.t < sr * 2.5) throw Error('Old impact survived a cut out of earshot');
  // Two cars brush sides at 30 m/s. Only the difference in speed
  // makes them scrape. A light rub must not keep restarting a crash.
  channel.fill(0.2, 7 * 294000 + 150000);
  for (const delta of [0, 0.8]) {
    const a = { ...E.newCarState(T), h: 0, vx: 30 };
    const b = { ...a, z: a.z + 1.99, vx: 30 - delta, vy: -0.1 };
    E.collide({ T, cars: [a, b] });
    if (!(Math.abs(a.hitSlide - delta) < 1e-6 && a.hitSlide === b.hitSlide)) throw Error('Wrong sliding speed');
    node.crash.reset();
    node.crash.hit(a.hit / 25, a.hitMat, 0, a.hitSlide);
    for (let i = 0; i < sr / 100; i++) node.crash.run(node.field);
    if ((node.crash.run(node.field) > 0.02) !== !!delta) throw Error('Missing or spurious body rub');
  }
  node.port.onmessage({ data: { hit: 24, mat: 1 } });
  node.port.onmessage({ data: { seek: true } });
  if (node.crash.t < sr * 2.5 || node.crash.rub || node.duck || [node.tv.buf, node.er, node.fb, node.pd].some(b => b.some(Boolean)))
    throw Error('The previous scene survived a jump in race time');
  // Six cars hold station. The seventh passes at 14 m/s relative to the
  // driver, 3 m to either side. Repeat overhead on another deck.
  if (engine) {
    const pass = (side, height = 0) => {
      const mix = render(Array(720).fill([11500, 1, 57, .02, 0, 0, 0]), { world: t => {
        const x = t * 57;
        cars.set([x + 14 * (t - 1.5), .6 + height, side, 71, 0, 1, 0, 11900, .97, 0, 3]);
        for (let k = 1; k < 7; k++)
          cars.set([x + 9 * (k % 2 ? (k + 1) / 2 : -k / 2), .6, k % 3 ? -4 : 4, 57, 0, 1, 0, 11400 - 80 * k, .92, 0, 3 + k], 11 * k);
        return { n: 7, cars, L: [x - 10, 3, 0, 57, 0, 0, 1, 0], V: [10, .95, x, 0, 1, 0, 57, 0, .6] };
      } });
      const [l, r] = kw(mix.out);
      return level([r], 1.405, 1.595) - level([l], 1.405, 1.595);
    };
    const right = pass(3), left = -pass(-3), bridge = Math.abs(pass(3, 10));
    console.log('  Passing in traffic       near ear +' + f(right, 2) + ' dB on right, +' + f(left, 2) + ' on left, ' + f(bridge, 2) + ' dB apart on bridge');
    if (!(Math.min(left, right) > 2.5 && bridge < 1.5)) throw Error('Pass buried in the pack or heard on the wrong deck');
  }
}

// The pad and sound share tyreFrame. A traction-control intervention can
// rumble the pad without spinning a tyre. A tyre riding on water cannot squeal.
if (contacts) {
  const node = new Proc(), field = new Float32Array(7 * 294000 + 150000);
  node.port.onmessage({ data: { field: [field, field] } });
  const slip = 1.2 * E.PEAK_SLIP, rear = Math.tan(slip) * 30;
  const check = (state, axle) => {
    const car = { ...E.newCarState(T), vx: 30, lat: 0, ...state };
    const road = E.tyreFrame(T, car, Math.cos(car.h), Math.sin(car.h));
    const effects = new Float32Array(10), cars = [6, 1, 2, 30, 0, 1, 0, 9000, 0.5, 0, 1];
    E.rivalTyres(effects, 0, car, road);
    render(Array(72).fill([9000, 0.5, 30, 0, 0, 0, 0]), { node, world: () => ({
      road, water: (car.wet || 0) / 1.5, n: 1, cars, effects, L: [0, 2, 0, 30, 0, 0, 1, 0],
    }) });
    for (const side of [node.leftTyres, node.rightTyres, node.rivals[0]]) {
      if (!(Math.abs(side.squealF - (axle === 'front')) < 0.2 && Math.abs(side.squealR - (axle === 'rear')) < 0.2))
        throw Error('Wrong tyre sound for ' + JSON.stringify(state));
    }
  };
  const stopped = E.tyreFrame(T, { ...E.newCarState(T), steer: slip }, 1, 0);
  if (stopped.biteF || stopped.squealF) throw Error('Steering at rest registered a front slide');
  check({ steer: slip }, 'front');
  check({ steer: slip, vy: rear }, 'rear');
  check({ ws: 0.25 }, 'rear');
  check({ wspin: 1 }, 'quiet');
  check({ steer: slip, ws: 0.25, aq: 0.8, aqR: 0.8, wet: 3, wetFront: 3 }, 'quiet');
  // A deep puddle under one axle must leave the dry pair at full volume.
  check({ steer: slip, ws: 0.25, aq: 0.8, aqR: 0, wet: 1.5, wetFront: 3 }, 'rear');
  check({ steer: slip, ws: 0.25, aq: 0, aqR: 0.8, wet: 1.5, wetFront: 0 }, 'front');
}

// A slow download must not change a pulse that's already playing.
if (engine && HTML.includes("loadTrackAudio(node, 'grid'")) {
  const node = new Proc(), audio = { engine: { port: { postMessage: data => node.port.onmessage({ data }) } } };
  const script = { remove() {} }, doc = { currentScript: script, createElement: () => script, head: { append() {} } };
  const unpack = HTML.includes('function unpackAudio(') ? G.grab('function unpackAudio(', 'function recording(') : '';
  const load = new Function('document', 'audio', unpack + '\n' + G.grab('function loadTrackAudio(', 'function engineWorker(') + '\nreturn loadTrackAudio;')(doc, audio);
  load(audio.engine, 'grid');
  new Function('document', readFileSync(new URL('../audio/grid.js', import.meta.url), 'utf8'))(doc);
  await script.onload();
  const intro = node.bank, full = new Int16Array(engine.buffer, engine.byteOffset, engine.length / 2);
  if (intro?.length !== full.length) throw Error('Missing recordings on the starting grid');
  const take = node.sound.rise, voice = { cycles: 0, ph: 0.3 };
  const before = take.read(intro, voice, 0.4, 0);
  if (!before || take.read(full, voice, 0.4, 0) !== before) throw Error('The full recording interrupted a rev');
  voice.cycles += take.span;
  take.read(full, voice, 0.4, 0);
  if (take.current !== full) throw Error('Still playing the short recording');
}

// A missing take silently falls back to captions. Check the same per-driver
// scripts the game loads, including when it runs directly from disk.
if (HTML.includes('function radioClip(')) {
  const { RIVALS, TEAM_RADIO, gridRadio, updateRadio, recentCalls, race, car } = run(null,
    G.grab('const RIVALS = [', 'function rivalColors(') + '\n' + G.grab('const TEAM_RADIO = {', 'function drawTower(') + `
    const document={}, navigator={connection:{saveData:true}}, $=()=>({style:{setProperty(){}}}), carCol=()=>'';
    const input={}, phase='racing', radioMode='text', audio=null, clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
    const car={dist:0,vx:35}, race={t:0,cars:[car]};
  `, 'RIVALS, TEAM_RADIO, gridRadio, updateRadio, recentCalls, race, car');
  const topics = Object.keys(TEAM_RADIO[RIVALS[0].code]), clips = new Set();
  for (const { code } of RIVALS) {
    const script = {};
    new Function('document', readFileSync(new URL('../audio/' + code + '.js', import.meta.url), 'utf8'))({ currentScript: script });
    for (const topic of topics) {
      const clip = script.bank?.[topic];
      if (!TEAM_RADIO[code]?.[topic] || !clip || !Buffer.from(clip, 'base64').length || clips.has(clip))
        throw Error('Missing or repeated radio call ' + code + ' ' + topic);
      clips.add(clip);
    }
  }
  console.log('  Team radio               ' + clips.size + ' recordings with captions across ' + RIVALS.length + ' drivers');

  // A pass used to bypass the quiet period. Only the same rival can answer it.
  const a = { drv:RIVALS[0], dist:12, lat:1, vx:35 }, b = { drv:RIVALS[1], dist:22, lat:-1, vx:35 };
  race.cars.push(a,b);
  await gridRadio();
  function at(t, x, y) {
    race.t=t; a.dist=x; b.dist=y;
    const order = race.cars.slice().sort((a,b)=>b.dist-a.dist);
    updateRadio(order, order.indexOf(car));
  }
  at(0,12,22); at(7,-8,22); at(11,-12,-7); at(14,8,-8);
  if (recentCalls.join() !== 'SNElost,SNEback') throw Error('Pass chatter or missing comeback');
  at(19,20,10); at(35,20,18); at(35.25,20,18); at(38.75,20,18);
  if (recentCalls.slice(-2).join() !== 'BRAroom,SNEreply') throw Error('Missing wheel-to-wheel exchange');
}
