// Gearbox bench: the game's own car, on a flat straight and on real tracks, driven by robots that shift like people do.
//
//   node tools/gearbox-bench.mjs
//
// Straight line: 0-100/200/300 km/h and top speed in each gearbox mode, clutch launches across launch rpm and release
// speed, and what a clumsy downshift does. Laps: a perfect driver of the CPU drivers' plan in each mode.
import { game, med, selfThree, run } from './engine.mjs';
const code = game(process.argv[2]).car(), THREE = selfThree();
const make = straight => run(THREE, code + (straight ? '\nfunction locate(T, c) { c.idx = 0; c.lat = 0; c.y = 0; c.pitch = 0; c.along = 0; }\nfunction hitScenery() { return 0; }' : ''),
  `simulate, SIZES, newCarState, carStep, speedProfile, gearRpm, pedalTo, MU, CP, STEER, BOX, SHIFT_AT, GEAR_TOP, RPM_LIMIT, clamp, shiftCue: typeof shiftCue !== "undefined" ? shiftCue : null, shiftLight: typeof shiftLight !== "undefined" ? shiftLight : null`);
const S = make(true), E = make(false), { clamp } = E, dt = 1 / 240;
const FLAT = { kerb: [0], GW: [0], GS: [0], X: [0], Z: [0], TX: [1], TZ: [0], NX: [0], NZ: [1], E: [0], GR: [0], KV: [0], M: 1 };

// A request starts a finger stroke. Check the actual gearbox each physics tick.
for (const direction of [-1,1]) {
  const c = Object.assign(S.newCarState(FLAT, 'paddles'), {gear:4, vx:44, biasTarget:1});
  const input = {shift:direction, thr:0, brk:0, steer:0, clutch:0};
  for(let step=1; step<=84; step++){
    S.carStep(FLAT,c,input,dt);
    const [pull,other] = direction>0 ? [c.paddleR,c.paddleL] : [c.paddleL,c.paddleR];
    if(c.gear!==(step<6?4:4+direction) || other || (step<=5 && !(pull>0 && pull<.72)) ||
       (step===6 && !(pull>.72)) || (step>=25 && pull)) throw Error('Paddle timing at tick '+step);
    if(c.biasStep!==+(step>=36)) throw Error('Brake balance detent at tick '+step);
  }
}

// A robot's hands and feet. shiftAt(g) is its upshift rpm; clutch cars press, shift, blip or lift, and let out the clutch.
function hands(box, { lift = true, blip = true, pedal = 'digital' } = {}) {
  const h = { stage: 'drive', to: 0, p: 0 };   // drive | in | hold until switch closes | out
  h.step = (c, inp, wantThr, wantGear) => {
    inp.shift = 0;
    if (box === 'auto') { inp.thr = wantThr; return; }
    if (box === 'paddles') { inp.thr = wantThr; if (wantGear !== c.gear) inp.shift = Math.sign(wantGear - c.gear); return; }
    if (h.stage === 'drive' && wantGear !== c.gear) { h.stage = 'in'; h.to = wantGear; }
    if (h.stage === 'hold' && (Math.abs(c.stroke) >= .025 || !c.stroke)) h.stage = 'out';
    const down = h.stage === 'in' || h.stage === 'hold';
    h.p = pedal === 'digital' ? S.pedalTo(h.p, down, dt) : clamp(h.p + (down ? dt / 0.05 : -dt / pedal), 0, 1);
    inp.clutch = h.p;
    if (h.stage === 'in' && h.p >= 0.75 && !c.stroke) { inp.shift = Math.sign(h.to - c.gear); h.stage = 'hold'; }
    else if (h.stage === 'out' && h.p === 0) h.stage = 'drive';
    const target = h.stage !== 'drive' && c.gear ? S.gearRpm(c.gear, c.vx) : 0;   // rev-match: the engine speed the road wants in the new gear
    inp.thr = h.stage === 'drive' || c.vx < 8 || (h.stage === 'out' && c.drive === 'locked') ? wantThr : blip && target ? (c.rpm < target - 150 ? 1 : 0) : lift ? 0 : wantThr;
  };
  return h;
}
const autoGear = (c, thr, shiftAt) => {   // where a robot wants to be: up past its shift rpm, down when the gear below drops under 9,600
  let g = Math.max(1, c.gear);
  if (g < 8 && thr > 0 && S.gearRpm(g, c.vx) > shiftAt(g)) g++;
  else if (g > 1 && S.gearRpm(g - 1, c.vx) < 9600) g--;
  return g;
};

// Straight line from a standstill. launch: { rpm, release } for clutch cars (release: 'digital' or seconds of pedal travel).
function sprint(box, opt = {}, launch = { rpm: 9000, release: 'digital' }) {
  const c = S.newCarState(FLAT, box), h = hands(box, opt), out = { stalls: 0 }, marks = [100, 200, 300];
  let t = 0, inp = { steer: 0, thr: 0, brk: 0, clutch: 0, shift: 0 };
  if (box === 'clutch') {   // on the grid: clutch in, 1st, hold launch revs for a second
    inp.clutch = 1; inp.shift = 1; S.carStep(FLAT, c, inp, dt);
    for (let k = 0; k < 240; k++) { inp.thr = c.rpm < launch.rpm ? 1 : 0; S.carStep(FLAT, c, inp, dt); }
    h.p = 1; h.stage = 'launch';   // let the clutch out with the throttle pinned
    const orig = h.step;
    h.step = (cc, ii, th, g) => {
      if (h.stage !== 'launch') return orig(cc, ii, th, g);
      h.p = launch.release === 'digital' ? S.pedalTo(h.p, false, dt) : Math.max(0, h.p - dt / Math.max(launch.release, dt));
      ii.clutch = h.p; ii.thr = th; ii.shift = 0; if (h.p === 0) h.stage = 'drive';
    };
  }
  while (t < 60) {
    h.step(c, inp, 1, autoGear(c, 1, opt.shiftAt || (() => S.SHIFT_AT)));
    const was = c.eng; S.carStep(FLAT, c, inp, dt); t += dt;
    if (was === 'run' && c.eng === 'off') out.stalls++;
    if (c.eng === 'off') return { ...out, stalled: true };
    while (marks.length && c.vx * 3.6 >= marks[0]) out['t' + marks.shift()] = t;
  }
  return { ...out, top: c.vx * 3.6, rpm: c.rpm, gear: c.gear };
}
const f = (x, d = 2) => x == null ? '  –  ' : x.toFixed(d);
console.log('STRAIGHT LINE              0-100   0-200   0-300   top km/h');
for (let r = 11400; r <= 12800; r += 200) { const x = sprint('paddles', { shiftAt: () => r }); console.log(('paddles, shift at ' + r).padEnd(26), f(x.t100).padStart(6), f(x.t200).padStart(7), f(x.t300).padStart(7), f(x.top, 0).padStart(9)); }
const rows = [['auto', 'auto'], ['paddles, shift lights', 'paddles'],
  ['clutch, quick foot', 'clutch'], ['clutch, flat-shift (no lift)', 'clutch', { lift: false, blip: false }]];
for (const [name, box, opt] of rows) { const r = sprint(box, opt); console.log(name.padEnd(26), f(r.t100).padStart(6), f(r.t200).padStart(7), f(r.t300).padStart(7), f(r.top, 0).padStart(9)); }

console.log('\nCLUTCH LAUNCH 0-100 km/h (s)   release: dump   quick foot   0.5 s   1.0 s');
for (const rpm of [4000, 6000, 8000, 10000, 12000]) {
  const cells = [0, 'digital', 0.5, 1].map(rel => { const r = sprint('clutch', {}, { rpm, release: rel }); return r.stalled ? 'stall' : f(r.t100); });
  console.log(`  launch at ${String(rpm).padStart(5)} rpm`.padEnd(32), cells.map((x, i) => x.padStart([4, 12, 9, 8][i])).join(''));
}

// A locked clutch once acted as a second traction control. Try the
// same exit in first with each gearbox, on Experienced.
for (const rig of [false, true]) {
  const peak = ['auto', 'paddles', 'clutch'].map(box => {
    const vx = 80 / 3.6;
    const c = Object.assign(S.newCarState(FLAT, box), { vx, gear: 1, rpm: S.gearRpm(1, vx) });
    let spin = 0;
    for (let i = 0; i < 120; i++) {
      S.carStep(FLAT, c, { steer: 0.7, thr: 1, brk: 0, clutch: 0, shift: 0, aids: 'some', rig }, dt);
      spin = Math.max(spin, c.ws);
    }
    return spin;
  });
  console.log(rig ? 'Pedals' : 'Trigger', 'peak wheelspin, auto / paddles / clutch', peak.map(x => f(x, 3)).join(' / '));
  if (!(Math.min(...peak) > 0 && Math.max(...peak) - Math.min(...peak) < 0.02)) process.exitCode = 1;
}

// Downshift at speed: clutch in, one gear down, clutch out (quick foot), with and without a blip. Peak rear lurch and decel.
console.log('\nDOWNSHIFT AT SPEED                         peak decel   rear tyres locked   engine peak');
function downshift(kmh, from, to, blip, box = 'clutch') {
  const c = S.newCarState(FLAT, box); c.vx = kmh / 3.6; c.gear = from; c.rpm = S.gearRpm(from, c.vx);
  const inp = { steer: 0, thr: 0, brk: 0, clutch: 0, shift: 0 }; let p = 0, stage = 'in', peak = 0, lock = 0, top = 0, refused = '';
  for (let k = 0; k < 240; k++) {
    if (box === 'clutch') {
      if (stage === 'in' && p >= 0.75) { inp.shift = to - c.gear; stage = 'hold'; }
      if (stage === 'hold' && c.gear === to) stage = 'out';   // clutch stays in until the last gear is in
      p = S.pedalTo(p, stage === 'in' || stage === 'hold', dt); inp.clutch = p;
      inp.thr = blip && stage !== 'drive' ? (c.rpm < S.gearRpm(c.gear, c.vx) - 150 ? 1 : 0) : 0;
      if (stage === 'out' && p === 0) stage = 'drive';
    } else if (k === 0) inp.shift = to - c.gear;
    const v0 = c.vx; S.carStep(FLAT, c, inp, dt);
    peak = Math.max(peak, -(c.vx - v0) / dt / 9.81); lock += c.lurch > 0 ? dt : 0; top = Math.max(top, c.rpm); if (c.note) refused = c.note, c.note = '';
  }
  return { peak, lock, top, gear: c.gear, refused };
}
for (const [name, kmh, from, to, blip, box] of [['180 km/h, 5th to 4th, blipped', 180, 5, 4, true], ['180 km/h, 5th to 4th, no blip', 180, 5, 4, false],
  ['100 km/h, 3rd to 1st, blipped', 100, 3, 1, true], ['100 km/h, 3rd to 1st, no blip', 100, 3, 1, false], ['250 km/h, 6th to 2nd (money shift)', 250, 6, 2, true],
  ['paddles: 230 km/h, 6th to 5th', 230, 6, 5, false, 'paddles'], ['paddles: 250 km/h, 3rd to 2nd (waits for revs)', 250, 3, 2, false, 'paddles']]) {
  const r = downshift(kmh, from, to, blip, box);
  console.log(name.padEnd(42), (f(r.peak) + ' g').padStart(10), (f(r.lock) + ' s').padStart(15), String(Math.round(r.top)).padStart(13), r.refused ? '  ' + r.refused : '');
}

// Laps: a perfect driver of the CPU drivers' full-pace plan, standing start then two timed laps.
function lap(T, box, opt) {
  const V = E.speedProfile(T, 0.97, 1.12), c = E.newCarState(T, box), M = T.M, h = hands(box, opt), inp = { steer: 0, thr: 0, brk: 0, clutch: 0, shift: 0 };
  if (box === 'clutch') { inp.clutch = 1; inp.shift = 1; E.carStep(T, c, inp, dt); h.p = 1; h.stage = 'hold'; }
  let t = 0, laps = -1, last = c.idx, t0 = 0, times = [], shifts = 0, stalls = 0, g0 = c.gear;
  while (laps < 2 && t < 600) {
    const e = V[(c.idx + Math.round(Math.max(c.vx, 2) * 0.1 / T.ds) + 1) % M] - c.vx, thr = e > 0 ? clamp(e * 2, 0, 1) : 0;
    h.step(c, inp, thr, autoGear(c, thr, (opt && opt.shiftAt) || (() => E.SHIFT_AT)));
    inp.steer = steerTo(T, c); inp.brk = e < -0.3 ? clamp(-e * 0.6, 0, 1) : 0;
    const was = c.eng; E.carStep(T, c, inp, dt); t += dt; if (c.gear !== g0) shifts++, g0 = c.gear; if (was === 'run' && c.eng === 'off') stalls++;
    if (c.idx < last - M / 2) { laps++; if (laps >= 1) times.push(t - t0); t0 = t; } last = c.idx;
  }
  return { t: times.length ? times.reduce((a, b) => a + b) / times.length : NaN, shifts: shifts / (laps + 1), stalls };
}
function steerTo(T, c) {   // pure pursuit on the racing line
  const M = T.M, v = Math.max(c.vx, 2), Ld = 9 + 0.4 * v; let j = c.idx, acc = -(c.along || 0); while (acc < Ld) { acc += T.ds; j = (j + 1) % M; }
  const lat = T.LO[j], dx = T.X[j] + T.NX[j] * lat - c.x, dz = T.Z[j] + T.NZ[j] * lat - c.z, ch = Math.cos(c.h), sh = Math.sin(c.h);
  const fx = dx * ch + dz * sh, fy = -dx * sh + dz * ch, aLat = E.MU * (9.81 + 0.5 * 1.225 * E.CP.ClA * v * v / E.CP.m);
  return clamp(v * 2 * fy / (fx * fx + fy * fy) / Math.min(aLat * E.STEER.lim / v, v * Math.tan(0.38) / (E.CP.a + E.CP.b)), -1, 1);
}
const TRACKS = 'l-53 l-716 m-772 s-573 l-665 l-887 m-1658 s-226 m-1443 m-1997'.split(' ');
const MODES = [['paddles, shift lights', 'paddles'], ['clutch, quick foot', 'clutch'], ['clutch, 0.12 s analog pedal', 'clutch', { pedal: 0.12 }], ['clutch, no blips', 'clutch', { blip: false }]];
console.log('\nLAPS vs automatic (median of ' + TRACKS.length + ' tracks)   time   shifts/lap   stalls');
const gaps = MODES.map(() => []), sh = MODES.map(() => []), st = MODES.map(() => 0); let autoShifts = [], autoLaps = [];
for (const code of TRACKS) {
  const T = E.simulate(+code.slice(2), E.SIZES[code[0]]), a = lap(T, 'auto'); autoShifts.push(a.shifts); autoLaps.push(a.t);
  MODES.forEach(([, box, opt], i) => { const r = lap(T, box, opt); gaps[i].push((r.t / a.t - 1) * 100); sh[i].push(r.shifts); st[i] += r.stalls; });
}
console.log('automatic'.padEnd(44), '  0.00%', f(med(autoShifts), 0).padStart(9), '   lap times (s): ' + autoLaps.map(x => x.toFixed(2)).join(' '));
MODES.forEach(([name], i) => console.log(name.padEnd(44), ((gaps[i] = med(gaps[i])) >= 0 ? '+' : '') + f(gaps[i]) + '%', f(med(sh[i]), 0).padStart(9), String(st[i]).padStart(8)));

// People: robots that drive the manual gearbox the way a person does. Upshifts: react to the shift light after their own
// reaction time (0.15 to 0.5 s). Downshifts: on time (perfect), eager (click every downshift for the corner at the start
// of braking, 0.12 s apart, like a real driver), or lazy (never; only anti-stall). Against the perfect manual driver.
const fixedLight = c => c.gear >= 1 && c.gear < 8 && c.rpm + E.gearRpm(c.gear, Math.max(0, c.ax) * 0.25) >= E.SHIFT_AT ? 1 : 0;   // before the shift lights learned
function personLap(T, P) {
  const V = E.speedProfile(T, 0.97, 1.12), c = E.newCarState(T, 'paddles'), M = T.M, inp = { steer: 0, thr: 0, brk: 0, shift: 0 };
  if (E.shiftCue) Object.assign(E.shiftCue, { lead: 0.25, on: null, gear: 0 });
  let t = 0, laps = -1, last = c.idx, t0 = 0, times = [], litAt = null, g0 = c.gear, taps = [], brk0 = 0, refused = 0, errs = [], lim = 0;
  while (laps < 2 && t < 600) {
    const e = V[(c.idx + Math.round(Math.max(c.vx, 2) * 0.1 / T.ds) + 1) % M] - c.vx, thr = e > 0 ? clamp(e * 2, 0, 1) : 0;
    inp.thr = thr; inp.steer = steerTo(T, c); inp.brk = e < -0.3 ? clamp(-e * 0.6, 0, 1) : 0;
    const lit = (E.shiftLight && P.learn !== false ? E.shiftLight(c, t) : fixedLight(c)) >= 1;
    if (lit && litAt === null) litAt = t;
    if (litAt !== null && t >= litAt + P.tau && thr > 0) { inp.shift += 1; errs.push(c.rpm - E.SHIFT_AT); litAt = null; }
    if (P.down === 'ontime' && c.gear > 1 && E.gearRpm(c.gear - 1, c.vx) < 9600 && !inp.shift) inp.shift = -1;
    if (P.down === 'eager' && inp.brk > 0.3 && brk0 <= 0.3) {   // braking starts: how many gears down for the corner ahead?
      let vmin = c.vx; for (let k = 0, d = 0; d < 200; k++, d += T.ds) vmin = Math.min(vmin, V[(c.idx + k) % M]);
      let g = 1; while (g < 8 && E.gearRpm(g, vmin) > 11000) g++;
      for (let k = 0; k < c.gear - g; k++) taps.push(t + P.tau + k * 0.12);
    }
    brk0 = inp.brk;
    while (taps.length && taps[0] <= t) { taps.shift(); inp.shift -= 1; }
    E.carStep(T, c, inp, dt); t += dt;
    if (c.note) { if (/Too fast/.test(c.note)) refused++; c.note = ''; }
    if (c.gear !== g0) { litAt = null; g0 = c.gear; }
    if (c.rpm >= E.RPM_LIMIT - 50 && thr > 0.5) lim += dt;
    if (c.idx < last - M / 2) { laps++; if (laps >= 1) times.push(t - t0); t0 = t; } last = c.idx;
  }
  const mae = errs.length ? errs.reduce((a, b) => a + Math.abs(b), 0) / errs.length : NaN;
  return { t: times.reduce((a, b) => a + b) / times.length, refused: refused / (laps + 1), mae, lim: lim / (laps + 1), lead: E.shiftCue ? E.shiftCue.lead : 0.25 };
}
const PEOPLE = [['quick (0.15 s), on-time downshifts', { tau: 0.15, down: 'ontime' }], ['average (0.25 s)', { tau: 0.25, down: 'ontime' }],
  ['relaxed (0.35 s)', { tau: 0.35, down: 'ontime' }], ['slow (0.5 s)', { tau: 0.5, down: 'ontime' }],
  ['average, eager downshifts', { tau: 0.25, down: 'eager' }], ['average, lazy (anti-stall only)', { tau: 0.25, down: 'lazy' }]];
console.log('\nPEOPLE, manual gearbox, vs a perfect manual driver   lap time   upshift off by   on limiter/lap   refused/lap   light lead');
const pp = PEOPLE.map(() => ({ g: [], mae: [], lim: [], ref: 0, lead: [] }));
for (const code of TRACKS.slice(0, 6)) {
  const T = E.simulate(+code.slice(2), E.SIZES[code[0]]), ideal = lap(T, 'paddles');
  PEOPLE.forEach(([, P], i) => { const r = personLap(T, P), o = pp[i]; o.g.push((r.t / ideal.t - 1) * 100); o.mae.push(r.mae); o.lim.push(r.lim); o.ref += r.refused; o.lead.push(r.lead); });
}
PEOPLE.forEach(([name], i) => { const o = pp[i]; console.log(name.padEnd(52), (f(med(o.g)) + '%').padStart(8), (f(med(o.mae), 0) + ' rpm').padStart(16), (f(med(o.lim)) + ' s').padStart(16), f(o.ref / 6, 1).padStart(13), (f(med(o.lead)) + ' s').padStart(12)); });
