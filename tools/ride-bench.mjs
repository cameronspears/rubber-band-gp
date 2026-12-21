// Ride bench: how each circuit's hills feel from the cockpit. Builds tracks through the game's own code, works out how
// fast the car really gets to each point (the CPU drivers' braking line, capped by power and drag), and measures the
// load the road's own curve puts on the car there: 1 g on the flat, less over a crest, more in a dip.
//
//   node tools/ride-bench.mjs                    100 large drops (l-37, l-74 .. every 37th), totals
//   node tools/ride-bench.mjs l-3006 m-43        named drops, one line each
//
//   node tools/ride-bench.mjs --wheels l-14813   slide across the bridge and check each tyre
//
// Per drop:
//   load     lightest and heaviest load (g), over each point's wheelbase (8 m either side). Under 0 the car would fly
//   crest    tightest crest radius (m); FIA circuit rules size one at R = V²/15 (km/h), so 4,500 m at 260 km/h
//   grade    steepest climb between two road samples (a step shows as anything over the 18% limit)
//   clear    least height between two parts of the lap that cross (a bridge over a road: 8 m wanted)
import { game, selfThree, run } from './engine.mjs';
const args = process.argv.slice(2), tyres = args[0] === '--wheels';
if (tyres) args.shift();
const codes = args.length ? args : tyres ? ['s-25','m-204','l-14813','l-12359','l-4701'] :
  Array.from({ length: 100 }, (_, i) => 'l-' + 37 * (i + 1)), out = [];
const THREE = selfThree(), source = game();
const E = run(THREE, source.track() + (tyres ? '\n' + [
  source.pick(/^const CARDIM =/), source.grab('function geoFrom(', "// A strip's sides"),
  source.grab('const wheelSurfaces =', 'function* buildTrackMeshes('),
  source.grab('function axleTilt(', 'function placeCar(')
].join('\n') : ''), 'prepareBand, lineSteps, SIZES, CP' +
  (tyres ? ', W, ROAD_Y, CARDIM, strip, wheelStrips, wheelSurfaces, seatWheels, uprightTravel' : ''));
for (const c of codes) {
  const [sz, sd] = c.split('-'), T = E.prepareBand(+sd, E.SIZES[sz]).T; for (const _ of E.lineSteps(T));
  if (tyres) { checkWheels(c, T); continue; }
  const M = T.M, ds = T.ds, w = i => (i % M + M) % M, g = 9.81, CP = E.CP, V = Float64Array.from(T.VT);
  for (let p = 0; p < 2; p++) for (let i = 0; i < 2 * M; i++) { const a = w(i), b = w(i + 1), v = Math.max(V[a], 5), acc = CP.P / (CP.m * v) - 0.5 * 1.225 * CP.CdA * v * v / CP.m - g * T.GR[a]; V[b] = Math.min(V[b], Math.sqrt(Math.max(0, V[a] * V[a] + 2 * Math.min(acc, 12) * ds))); }
  let lo = 9, hi = 0, crest = Infinity, grade = 0, clear = Infinity;
  for (let i = 0; i < M; i++) { const k = (T.E[w(i + 2)] - 2 * T.E[i] + T.E[w(i - 2)]) / (4 * ds * ds), n = 1 + k * V[i] * V[i] / g; lo = Math.min(lo, n); hi = Math.max(hi, n); if (k < 0) crest = Math.min(crest, -1 / k); grade = Math.max(grade, Math.abs(T.E[w(i + 1)] - T.E[i]) / ds);
    for (let j = i + 50; j < M; j++) if (M - j + i >= 50 && (T.X[i] - T.X[j]) ** 2 + (T.Z[i] - T.Z[j]) ** 2 < 64) clear = Math.min(clear, Math.abs(T.E[i] - T.E[j])); }
  out.push({ c, lo, hi, crest, grade, clear });
  if (args.length) console.log(`${c}: load ${lo.toFixed(2)} to ${hi.toFixed(2)} g, tightest crest ${Math.round(crest)} m, steepest ${(grade * 100).toFixed(1)}%, least clearance ${clear === Infinity ? '-' : clear.toFixed(1) + ' m'}`);
}
if (!tyres && !args.length) { const q = (a, p) => a.slice().sort((x, y) => x - y)[Math.floor(p * (a.length - 1))], lo = out.map(r => r.lo), hi = out.map(r => r.hi);
  console.log(`${out.length} drops: would fly (load under 0) on ${lo.filter(v => v < 0).length}, under 0.5 g on ${lo.filter(v => v < 0.5).length}, over 2.5 g on ${hi.filter(v => v > 2.5).length}; median lightest ${q(lo, 0.5).toFixed(2)} g, heaviest ${q(hi, 0.5).toFixed(2)} g; steps (over 20%) on ${out.filter(r => r.grade > 0.2).length}; clearance under 7.5 m on ${out.filter(r => r.clear < 7.5).length}`); }


// Ask THREE for the road height independently, including on both bridge decks.
// This exercises the drawing code with a car going straight, sliding and sideways.
function checkWheels(code, T) {
  const { W, ROAD_Y, CARDIM: dim } = E, road = E.strip(T, () => [-W/2, W/2], ROAD_Y, 14);
  E.wheelStrips(T, road, () => {});
  const root = new THREE.Group(), frame = new THREE.Group(), wheels = [];
  root.add(frame);
  for (const front of [true, false]) for (const sign of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(front ? dim.front : dim.rear, dim.r, sign * (front ? dim.trackF : dim.trackR));
    frame.add(pivot);
    wheels.push({ front, pivot, wm: new THREE.Group() });
  }
  const { road: deck, kerbs } = E.wheelSurfaces.get(T), ray = new THREE.Ray();
  const [a,b,c,hit] = Array.from({ length: 4 }, () => new THREE.Vector3());
  ray.direction.set(0,-1,0);
  let worst = 0, samples = 0, bevels = 0;
  for (let i = 0; i < T.M; i++) {
    for (const { starts, points } of kerbs) if (starts[i] >= 0) {
      for (let k = starts[i]; k < starts[i]+54; k += 9) {
        a.fromArray(points,k).add(b.fromArray(points,k+3)).add(c.fromArray(points,k+6)).divideScalar(3);
        const gap = E.uprightTravel(T, { idx:i }, a.x, a.y-.011, a.z) - .011;
        if (!(Math.abs(gap) < .00001)) throw Error(code+' missed kerb at '+i);
        bevels++;
      }
    }
    for (const turn of [0,20,45,90]) for (const lat of [-5,0,5]) {
      const angle = turn*Math.PI/180, h = Math.atan2(T.TZ[i],T.TX[i])+angle;
      root.position.set(T.X[i]+lat*T.NX[i], T.E[i]+ROAD_Y, T.Z[i]+lat*T.NZ[i]);
      root.rotation.y = -h;
      const pose = { ...root.position, h, idx:i, lat, pitch:Math.atan(T.GR[i]*Math.cos(angle)),
        frontYaw:0, rearYaw:0, steer:0, frontSpin:0, spin:0 };
      E.seatWheels(T, pose, { frame, wheels });
      root.updateMatrixWorld();
      for (const { pivot } of wheels) {
        ray.origin.set(0,-dim.r,0).applyMatrix4(pivot.matrixWorld);
        const rest = ray.origin.y;
        ray.origin.y += 1;
        let err = Infinity;
        for (let j = i-2; j < i+2; j++) {
          const p = (j+T.M)%T.M*18;
          for (let k = p; k < p+18; k+=9) {
            if (ray.intersectTriangle(a.fromArray(deck,k), b.fromArray(deck,k+3), c.fromArray(deck,k+6), false, hit)) {
              err = Math.min(err, Math.abs(rest-hit.y));
            }
          }
        }
        if (!(err < .001)) throw Error(code+' wheel off road by '+err*1000+' mm at '+i+' yaw '+turn+' offset '+lat);
        samples++; worst = Math.max(worst, err);
      }
    }
  }
  console.log(code, samples, 'wheel positions,', bevels, 'kerb samples, worst gap', (worst*1000).toFixed(4), 'mm');
}
