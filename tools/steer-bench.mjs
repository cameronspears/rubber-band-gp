// Steering bench: how fast the car answers the wheel. Drives the game's own physics headless on a flat open plain.
//   node tools/steer-bench.mjs [game.html]
// Turn-in: from straight ahead, steer to half or full lock (instantly like a stick, or ramped like the keys) and time
// how long until the car turns at 90% of the rate it settles at. Compare the load the driver feels with the path the car takes.
import { game, legacyKeyboard, selfThree, run } from './engine.mjs';
import { deepStrictEqual, strictEqual } from 'node:assert';
const source = game(process.argv[2]?.startsWith('--') ? process.argv[3] : process.argv[2]);
const E = run(selfThree(), source.race(), `newCarState, carStep, MU, CP, STEER, clamp, simulate, SIZES, speedProfile, keySteer: typeof keySteer === "function" ? keySteer : null, locate, W`);
E.keySteer ??= legacyKeyboard;
const { MU, CP, clamp } = E, DT = 1 / 240, KMH = 3.6;
// node tools/steer-bench.mjs --hairpin
if (process.argv.includes('--input')) inputs();
else if (process.argv.includes('--hairpin')) hairpin();
else steering();

// A reversal near centre and a shift while engaging the clutch both used to
// depend on the display rate. Compare what the tyres receive on every tick.
function inputs() {
  const { drive } = run(THREE, source.race() + `
    function drive(frames) {
      const gearbox=frames==='retry'?'auto':'clutch', keys={}, touchIn={}, pad={steer:0,thr:0,brk:0,clutch:0}, race={}, ticks=[];
      const lapTick=()=>{}, input={shift:0};
      let phase='racing', phaseT=0, kbSteer=.1, kbClutch=0, shiftQ=null, carAcc=1e-7, last=0;
      ${source.pick(/^const phaseIs =/)}
      ${source.grab('function queueShift(dir)', 'const isTouch =')}
      ${source.grab('function readInput(', 'function rewindHeld(')}
      ${source.pick(/^function rewindHeld\(/)}
      function raceStep(_, i) {
        ticks.push([i.steer,i.clutch,i.shift,i.thr,i.brk]);
        i.shift=0;
        return false;
      }
      if (frames==='overlap' || frames==='clean') {
        driveControl(keys,'ArrowLeft',true,0);
        if (frames==='clean') driveControl(keys,'ArrowLeft',false,150);
        driveControl(keys,'KeyD',true,150);
        driveControl(keys,'KeyD',false,250);
        if (frames==='clean') driveControl(keys,'ArrowLeft',true,250);
        for (last=50; last<=400; last+=50) advanceRace(.05);
        return ticks;
      }
      if (frames==='retry') {
        // Tap A to retry, let go, then press the gas halfway through a frame.
        race.launch='select'; pad.gasBtn=true;
        for (let i=1; i<=6; i++) {
          last=i*50; phaseT=last/1000;
          if (i===6) { pad.gasBtn=false; driveControl(touchIn,'g',true,276); }
          advanceRace(.05);
        }
        return ticks.map(t=>t[3]);
      }
      if (frames==='knockout') {
        const prep={format:frames}, isTouch=false, $=()=>({}), fingers=new Map(), cards={dropping:1};
        const handlers={}, addEventListener=(type,fn)=>handlers[type]=fn, setDevice=()=>{}, moveFocus=()=>{};
        ${source.grab('const driveKey =', 'function loseControls(')}
        ${source.grab('function syncTouch()', 'const codeOf =')}
        ${source.grab('function clearControls()', 'for (const [k, el] of Object.entries(touchButtons))')}
        const gas={target:{},code:'ArrowUp',preventDefault(){}};
        phase='dropping'; handlers.keydown(gas);
        phase='reveal'; syncTouch();
        phase='countdown'; syncTouch(); readInput(1/60);
        const held=input.thr;
        handlers.keyup(gas); readInput(1/60);
        return [held,input.thr];
      }
      if (!frames) {
        // Both edges arrive in one physics step during a 150 ms stall.
        driveControl(touchIn,'g',true,20);
        driveControl(touchIn,'g',false,23);
        last=150;
        advanceRace(.05,last);
        return ticks.map(t=>t[3]);
      }
      for(let j=0;j<12;j++) {
        Object.assign(keys,{KeyA:j%3===0,KeyD:j%3===1,ShiftLeft:j<4,KeyW:j<6,Space:j>=8});
        if(j===0)queueShift(1);
        for(const n of frames) { last+=n*1000/240; advanceRace(n/240); }
      }
      return ticks;
    }`, 'drive');
  const expected = drive(Array(8).fill(1));
  strictEqual(expected.length, 96);
  strictEqual(expected.findIndex(r=>r[2]) + 1, 15);
  deepStrictEqual(drive('knockout'), [1,0]);
  deepStrictEqual(drive('overlap'), drive('clean'));
  deepStrictEqual(drive('retry'), [1,1,1,1,1,1]);
  deepStrictEqual(drive(null), [0,1,0,0,0,0,0,0,0,0,0,0]);
  for (const frames of [[8],[4,4],[2,2,2,2],[1,3,4],[.5,2.5,5]]) {
    deepStrictEqual(drive(frames), expected);
  }
  // A button taught in setup once fired both the new and default action.
  const { press } = run(null, [
    source.pick(/^const (smooth|clamp|lerp) /),
    'const store = { get: () => ({}) };',
    source.grab('const PAD =', "addEventListener('gamepadconnected'"),
    `function press(i, screen) {
       phase = screen;
       const p = {id:'pad', mapping:'standard', index:0, connected:true, axes:[0,0],
         buttons:Array.from({length:17},(_,j)=>({pressed:i===j,value:+(i===j)}))};
       navigator.getGamepads = () => [p];
       pad.active=0; padShown.any=true; padShown.ps=false; padMem.clear();
       pollPads(0); return pad.hits.slice();
     }
     let phase, device='pad', gearbox='paddles', car, ds={}, fingers=new Map(), isTouch=false;
     const phaseIs=(...p)=>p.includes(phase), navigator={}, setDevice=()=>{}, initAudio=()=>{};
     const b = button => ({ id:'pad', button }); padBinds={pause:b(9),up:b(5),down:b(2)};`
  ].join('\n'), 'press');
  deepStrictEqual(press(9,'racing'), ['pause']);
  deepStrictEqual(press(5,'racing'), ['shiftUp']);
  deepStrictEqual(press(2,'racing'), ['shiftDown']);
  deepStrictEqual(press(12,'paused'), ['up']);
  console.log('All 480 steering, pedal and shift samples match the 240 Hz reference.');
}

function steering() {
const flat = { M: 1, X: [0], Z: [0], NX: [0], NZ: [1], TX: [1], TZ: [0], E: [0], GR: [0], KV: [0], kerb: [0], GW: [0], GS: [0], ds: 1e9 };
const aLat = v => MU * (9.81 + 0.5 * 1.225 * CP.ClA * v * v / CP.m);
function turnIn(aids, kmh, lock, keys) {
  const c = E.newCarState({ ...flat }); c.lat = 0; c.idx = 0; c.vx = kmh / KMH; c.gear = 8;
  let s = 0, thr = 0, load = 0, error = 0; const rs = [];
  for (let i = 0; i < 600; i++) {
    s = keys ? E.keySteer(s, lock, DT) : lock;    // the game's key ramp
    thr = clamp(thr + (kmh / KMH - c.vx) * 0.05, 0, 1);  // hold speed
    const travel = c.h + Math.atan2(c.vy, c.vx);
    E.carStep(flat, c, { steer: s, steerKey: !!keys, thr, brk: 0, aids }, DT); c.lat = 0; c.idx = 0; rs.push(c.r);
    // A car can rotate faster than its path turns. Use the direction of
    // travel as an independent check on the signal the controller receives.
    const turn = (c.h + Math.atan2(c.vy, c.vx) - travel) / DT;
    error += Math.abs(c.ay - turn * Math.hypot(c.vx, c.vy)) / aLat(c.vx);
    if (i >= 480) load += Math.abs(c.ay) / aLat(c.vx);
  }
  const rEnd = rs.slice(-120).reduce((a, b) => a + b) / 120;
  return { t90: (rs.findIndex(r => r >= 0.9 * rEnd) + 1) * DT, use: load / 120, error: error / rs.length };
}
console.log('Time to 90% of the settled turn / load over the final 0.5 s (% of cornering grip)');
console.log(''.padEnd(26) + ['full', 'some'].map(a => a.padStart(14)).join(''));
const errors = [];
for (const kmh of [80, 160, 250]) for (const [lock, keys, label] of [[0.5, 0, 'half, stick'], [1, 0, 'full, stick'], [1, 1, 'full, keys']]) {
  const row = ['full', 'some'].map(a => { const r = turnIn(a, kmh, lock, keys); errors.push(r.error); return `${Math.round(r.t90 * 1000)} ms ${Math.round(r.use * 100)}%`.padStart(14); });
  console.log(`${kmh} km/h, ${label}`.padEnd(26) + row.join(''));
}
console.log('Mean load error across all turns, % of cornering grip', (100 * errors.reduce((a, b) => a + b) / errors.length).toFixed(2));

// ---------- Human-like laps ----------
// A driver who reaches every corner at the braking line's speed (T.VT, what the green chevrons allow), steers the
// racing line by pure pursuit, but reacts 0.12 s late and steers with a stick or the keys. Pinned: share of corner time
// with the wheel at full lock (the wheel has nothing more to give: understeer you feel). Wide: time with 2 m or more
// outside the racing line. On keys the driver taps: holds the key for the share of each 0.2 s that the turn needs.
const W = 12;
function lap(T, keys, aids) {
  const c = E.newCarState(T), M = T.M, V = T.VT, delay = Math.round(0.12 / DT), q = [];
  let t = 0, laps = -1, last = c.idx, ks = 0, pin = 0, turn = 0, wide = 0, t0 = 0;
  while (laps < 2 && t < 300) {
    const v = Math.max(c.vx, 2), Ld = 9 + 0.4 * v; let j = c.idx, acc = -(c.along || 0); while (acc < Ld) { acc += T.ds; j = (j + 1) % M; }
    const lat = T.LO[j], dx = T.X[j] + T.NX[j] * lat - c.x, dz = T.Z[j] + T.NZ[j] * lat - c.z, ch = Math.cos(c.h), sh = Math.sin(c.h);
    const fx = dx * ch + dz * sh, fy = -dx * sh + dz * ch, aL = aLat(v), rMax = Math.min(aL * E.STEER.lim / v, v * Math.tan(0.38) / (CP.a + CP.b));
    q.push(clamp(v * 2 * fy / (fx * fx + fy * fy) / rMax, -1.5, 1.5));
    let want = q.length > delay ? q.shift() : 0;
    if (keys) { const k = (t * 5) % 1 < Math.abs(want) * (E.STEER.lim || 1) ? Math.sign(want) : 0; ks = E.keySteer(ks, k, DT); want = ks; }
    const steer = clamp(want, -1, 1), e = V[(c.idx + Math.round(v * 0.1 / T.ds) + 1) % M] - c.vx;
    E.carStep(T, c, { steer, steerKey: !!keys, thr: e > 0 ? clamp(e * 2, 0, 1) : 0, brk: e < -0.3 && c.vx > 1.5 ? clamp(-e * 0.6, 0, 1) : 0, aids }, DT); t += DT;
    if (laps >= 0) { if (Math.abs(T.LK[c.idx]) > 0.004) { turn += DT; if (Math.abs(steer) >= 0.995) pin += DT; } if (Math.abs(c.lat - T.LO[c.idx]) > 2) wide += DT; }
    if (c.idx < last - M / 2) { laps++; if (laps === 0) t0 = t; } last = c.idx;
  }
  return { pin, turn, wide, lapT: (t - t0) / 2 };
}
const TRACKS = 's-573 m-772 l-53 s-11 s-12 s-13 l-11 l-13 s-226 m-1658 m-14 l-15'.split(' ').map(k => E.simulate(+k.slice(2), E.SIZES[k[0]]));
console.log('\nHuman-like laps at the green-chevron speed, 12 tracks x 2 laps, full aids (without them this robot spins): corner time pinned at full lock / time 2 m+ wide of the line');
for (const [name, keys] of [['stick', 0], ['keys', 1]]) {
  const row = ['full'].map(a => { let p = 0, tu = 0, w = 0, lt = 0; for (const T of TRACKS) { const r = lap(T, keys, a); p += r.pin; tu += r.turn; w += r.wide; lt += r.lapT; } return `${Math.round(p / tu * 100)}% pinned, ${Math.round(w)} s wide, laps ${lt.toFixed(1)} s`; });
  console.log(name.padEnd(8) + row.join('    '));
}
}

function hairpin() {
  const T = E.simulate(13, E.SIZES.s, true), apex = T.VT.indexOf(Math.min(...T.VT)), start = apex - 40, end = apex + 35;
  const setups = {
    stock: (s, k, dt) => legacyKeyboard(s, k, dt),
    game: (s, k, dt) => E.keySteer(s, k, dt),
    fast: (s, k, dt) => legacyKeyboard(s, k, dt, 12),
    slower: (s, k, dt) => legacyKeyboard(s, k, dt, 5),
    unwind: (s, k, dt) => legacyKeyboard(s, k, dt, !k ? 14 : s * k < 0 ? 18 : 7),
    instant: (s, k) => k,
    catch: (s, k, dt, c) => legacyKeyboard(s, k, dt, Math.abs(c.vy) > 0.06 * c.vx && (k - s) * c.vy > 0 ? 18 : undefined)
  };
  // A delayed driver taps left or right to follow the line and corrects slides. All four keys are binary.
  // Cadence, reaction delay and display frames use 240 Hz ticks. Score the whole approach and exit.
  function drive(ramp, aids, speed, cadence, reaction, frames) {
    const c = Object.assign(E.newCarState(T), { x: T.LX[start], z: T.LZ[start], idx: start, gear: 6, vx: speed / 3.6,
      h: Math.atan2(T.LZ[start + 1] - T.LZ[start], T.LX[start + 1] - T.LX[start]) });
    E.locate(T, c);
    let steer = 0, key = 0, gas = 0, brk = 0, debt = 0, peak = 0, wide = 0, error = 0, ticks = 0, slide = 0;
    const pending = [];
    for (; ticks < 15 * 240 && c.idx < end; ticks++) {
      if (!(ticks % cadence)) {
        const v = Math.max(c.vx, 2), j = c.idx + Math.round((10 + .35 * v + c.along) / T.ds);
        const dx = T.LX[j] - c.x, dz = T.LZ[j] - c.z, fy = dz * Math.cos(c.h) - dx * Math.sin(c.h);
        const limit = MU * (9.81 + .5 * 1.225 * CP.ClA * v * v / CP.m);
        const beta = Math.atan2(c.vy, v), want = 2 * fy * v * v / ((dx * dx + dz * dz) * limit);
        const e = T.VT[c.idx + Math.round((reaction + cadence / 2) * DT * v / T.ds) + 1] - v;
        debt += clamp(want + Math.sign(beta) * Math.max(0, Math.abs(beta) - .055) * 9, -1, 1);
        const k = Math.round(debt); debt -= k;
        pending.push([ticks + reaction, k, +(e > .5), +(e < -.5)]);
      }
      if (pending[0]?.[0] === ticks) [, key, gas, brk] = pending.shift();
      if (!(ticks % frames)) steer = ramp(steer, key, frames * DT, c);
      E.carStep(T, c, { steer, steerKey: true, thrKey: gas, brk, brkGrip: true, aids }, DT);
      const b = Math.abs(Math.atan2(c.vy, c.vx));
      peak = Math.max(peak, b); wide = Math.max(wide, Math.abs(c.lat));
      if (b > .09) slide += DT;
      error += Math.abs(c.lat - T.LO[c.idx]);
    }
    return { clean: +(c.idx === end && wide <= E.W / 2 && !c.wall), time: ticks * DT, peak: peak * 180 / Math.PI, slide, error: error / ticks };
  }
  console.log('S-13 hairpin   clean / runs   seconds   peak slip (deg)   seconds sliding (>0.09 rad)   mean line error (m)');
  for (const aids of ['some', 'full']) for (const [name, ramp] of Object.entries(setups)) {
    const runs = [];
    for (const speed of [210, 230, 250, 270]) for (const cadence of [16, 24, 32]) for (const delay of [16, 24, 32]) for (const frames of [2, 4]) runs.push(drive(ramp, aids, speed, cadence, delay, frames));
    const mean = k => runs.reduce((s, r) => s + r[k], 0) / runs.length;
    console.log(aids, name, runs.filter(r => r.clean).length, runs.length, mean('time').toFixed(3), mean('peak').toFixed(2), mean('slide').toFixed(3), mean('error').toFixed(3));
  }
}
