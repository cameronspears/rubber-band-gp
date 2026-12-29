// The title, the renderer and the track builder use one drop solver.
// No DOM or renderer dependencies. A link must replay the same 120 Hz steps.
const TAU = Math.PI * 2;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const angDiff = (a, b) => { let d = (a - b) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
function rng(seed, rewindable = false) {
  let a = seed >>> 0;
  const next = () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  if (rewindable) next.seed = () => a;
  return next;
}
// A band code is shared as a link, so its drop must land the same on every device. Browsers may round Math.pow, hypot,
// cbrt, sin and cos differently in the last digit (measured: Node and Chrome disagreed on pow), and a falling band
// magnifies that into a different circuit. The drop uses only + - * / and sqrt, which every engine rounds identically.
const len3 = (a, b, c) => Math.sqrt(a * a + b * b + c * c);
const cbrt = v => { let l = 1; for (let i = 0; i < 80; i++) l = (2 * l + v / (l * l)) / 3; return l; };   // Newton
function sinCos(x) {   // [sin, cos]: quarter-turn reduction, then Taylor series on |r| <= pi/4 (error about 1e-16)
  const k = Math.round(x / (Math.PI / 2)), r = x - k * 1.5707963267948966 - k * 6.123233995736766e-17, r2 = r * r;
  const s = r * (1 + r2 * (-1 / 6 + r2 * (1 / 120 + r2 * (-1 / 5040 + r2 * (1 / 362880 + r2 * (-1 / 39916800 + r2 * (1 / 6227020800 + r2 * (-1 / 1307674368000))))))));
  const c = 1 + r2 * (-1 / 2 + r2 * (1 / 24 + r2 * (-1 / 720 + r2 * (1 / 40320 + r2 * (-1 / 3628800 + r2 * (1 / 479001600 + r2 * (-1 / 87178291200 + r2 / 20922789888000)))))));
  return [[s, c], [c, -s], [-s, -c], [-c, s]][(k % 4 + 4) % 4];
}
// ---------- World constants ----------
const S = 22;            // metres per band unit
const W = 16;            // track width (m)
// Metres back from the start line. FIA Appendix O §7.7 allows 8 m per F1 grid position.
const GRID = { pole: 12, gap: 8, offset: 4.5, rows: 5 };
const ROAD_Y = 0.06;     // tarmac sits this far above the ground; the car drives on it
const SVC = { from: 5.5, w: 3.5, join: 160, head: 5 };   // the service road behind the barrier: its near edge off the barrier's face, its width, the longest break in the barrier it carries on across (m)
const SHOULDER = 7.5;   // m of level ground past the last thing built beside the road: more than a ground square's diagonal (5 m grid), so every square an edge crosses is level and no edge hangs over a slope
const VERGE = 0.02;      // clearance below the road line for the coarse terrain grid. The shoulders meet the road at ROAD_Y
const RB = 1.7;          // band width as a contact distance (units) -> min gap between track centrelines
const BT = 5;            // band thickness (m): a real rubber band is a flat strap
const BTU = BT / S;      // ... in band units
const DS = 4;            // track sample spacing (m)
const GRADE = 0.12;      // steepest bridge ramp
const SIZES = { s: 120, m: 170, l: 230 }, SIZE_NAMES = { s: 'Small', m: 'Medium', l: 'Large' };

// Real exercise mini band (latex): sets how floppy the simulated band is. See docs/how-its-made.md, "The band is real latex".
// The thinnest band in a standard 5-pack (0.35 / 0.5 / 0.7 / 0.9 / 1.1 mm). Measured over 32 drops each, thinner bands
// curl tighter and make better circuits: 2.3 braking zones per km and a 90 km/h slowest corner, against 1.1 and 170 at 0.9 mm.
const LATEX = { E: 1.5e6, rho: 920, t: 0.35e-3, C: 0.61, pinch: 0.4 };   // Pa, kg/m3, thickness m, loop length m, pinch height m (knee height: half the self-crossings of 0.8 m)
const G_SIM = 110;                                         // sim gravity (units/s2); only sets playback speed (stiffness scales with it)
// Elastogravity length l = (EI / weight per length)^(1/3) = (E t^2 / 12 rho g)^(1/3). Match it in sim units.
const LG_REAL = cbrt(LATEX.E * LATEX.t * LATEX.t / (12 * LATEX.rho * 9.81));
// SOLVER_FIX: measured with a cantilever rig against the exact heavy elastica (12 solver iterations soften the strip).
const SOLVER_FIX = 1.5;   // with WQ 0.25: droop within 10% of the exact elastica over 8-11 segments
// Every size is cut from the same latex: one band unit is the same length of real band (the medium loop is LATEX.C), so a
// large band is a longer band with more curls, not a magnified one. Measured: large tracks went from 3 to 16 of 24 inside
// the real F1 range (README, "Laid out like a real circuit").
const SEG = LATEX.C / SIZES.m;
function bandCompliance() { const lg = LG_REAL / SEG; return 1 / (4 * lg * lg * lg * G_SIM * SOLVER_FIX); }   // Darboux form: alpha = ds / (4 EI)
const RUNOFF = { blue: 0.55, reach: 80 };   // fraction of the painted apron in blue, and metres of bed inside groundSteps' graded shelf
const BAND_COLORS = [0xd8423a, 0x2f6fd6, 0xe0a63a, 0x2fa36b, 0x9b59d0, 0xe0703a];
const NAMES_A = ['Brackenridge', 'Stonehaven', 'Marlow Heath', 'Kessington', 'Valmont', 'Redmere', 'Hollin Cross', 'Castlebrook', 'Aldmoor', 'Fairhaven', 'Monteverde', 'Larchfield'];
const NAMES_B = ['Ring', 'Raceway', 'Circuit', 'Park', 'Autodrome', 'International', 'Speedway', 'Grand Prix Circuit'];
const VENUE_KEYS = ['parkland', 'forest', 'desert', 'coast', 'alpine', 'city'], STREET_VENUES = ['coast', 'city'], PAINT_VENUES = ['parkland', 'desert'];   // the setting each circuit is built in (see VENUES); street circuits have walls, not gravel; modern ones painted tarmac run-off (PAINT)
// ---------- Rubber band physics: Cosserat rod ----------
// Kugelstadt & Schoemer 2016, "Position and Orientation Based Cosserat Rods": every segment carries an orientation
// (quaternion), so the band twists, resists bending edgewise far more than flat, and rests on its face or edge for real.
// Bend/twist uses XPBD compliance from real latex (see LATEX). Units: 1 = one segment; mass 1 per segment.
const BAND_W = RB * 0.95, BAND_T = BTU;             // cross-section in units (game proportions)
const EDGE_RATIO = (BAND_W / BAND_T) ** 2;          // EI_edge / EI_face = (w/t)^2 for a rectangle
const TWIST_RATIO = 4 / 3;                          // GJ / EI_face with G = E/3 (rubber), J = w t^3 / 3
// Rotational weight: measured on the cantilever rig. Lighter frames (higher WQ) never pass bending on to the
// positions within 12 iterations; 0.25 converges (same droop at 12 and 40 iterations).
const WQ = 0.25;
const BAND_REACH = 2;   // self-contact neighbour list: kept pairs closer than this many contact distances (speed only: any value above 1 lands the same)
const qmul = (a, i, b, j, o, k) => {                // o[k..] = a[i..] * b[j..]   (w, x, y, z)
  const aw = a[i], ax = a[i + 1], ay = a[i + 2], az = a[i + 3], bw = b[j], bx = b[j + 1], by = b[j + 2], bz = b[j + 3];
  o[k] = aw * bw - ax * bx - ay * by - az * bz; o[k + 1] = aw * bx + ax * bw + ay * bz - az * by;
  o[k + 2] = aw * by - ax * bz + ay * bw + az * bx; o[k + 3] = aw * bz + ax * by - ay * bx + az * bw;
};
const qnorm = (q, i) => { const l = Math.sqrt(q[i] * q[i] + q[i + 1] * q[i + 1] + q[i + 2] * q[i + 2] + q[i + 3] * q[i + 3]) || 1; q[i] /= l; q[i + 1] /= l; q[i + 2] /= l; q[i + 3] /= l; };
function qFromFrame(d1, d2, d3, o, k) {               // rotation matrix with columns d1 d2 d3 -> quaternion
  const m00 = d1[0], m10 = d1[1], m20 = d1[2], m01 = d2[0], m11 = d2[1], m21 = d2[2], m02 = d3[0], m12 = d3[1], m22 = d3[2], tr = m00 + m11 + m22;
  let w, x, y, z;
  if (tr > 0) { const s = Math.sqrt(tr + 1) * 2; w = s / 4; x = (m21 - m12) / s; y = (m02 - m20) / s; z = (m10 - m01) / s; }
  else if (m00 > m11 && m00 > m22) { const s = Math.sqrt(1 + m00 - m11 - m22) * 2; w = (m21 - m12) / s; x = s / 4; y = (m01 + m10) / s; z = (m02 + m20) / s; }
  else if (m11 > m22) { const s = Math.sqrt(1 + m11 - m00 - m22) * 2; w = (m02 - m20) / s; x = (m01 + m10) / s; y = s / 4; z = (m12 + m21) / s; }
  else { const s = Math.sqrt(1 + m22 - m00 - m11) * 2; w = (m10 - m01) / s; x = (m02 + m20) / s; y = (m12 + m21) / s; z = s / 4; }
  o[k] = w; o[k + 1] = x; o[k + 2] = y; o[k + 3] = z;
}
const dir1 = (q, i) => { const w = q[i], x = q[i + 1], y = q[i + 2], z = q[i + 3]; return [w * w + x * x - y * y - z * z, 2 * (x * y + w * z), 2 * (x * z - w * y)]; };   // width
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = v => { const l = len3(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
// Natural shape: a latex loop is moulded as a ring, curved about its width axis. Rest Darboux = rotation between neighbours.
function ringDarboux(n) { const [s, c] = sinCos(Math.PI / n); return [c, s, 0, 0]; }
function bandAlloc(n, open) {
  const ne = open ? n - 1 : n;
  return { n, open, ne, t: 0, landT: null, calm: 0, settled: false,
    x: new Float64Array(n), y: new Float64Array(n), z: new Float64Array(n), px: new Float64Array(n), py: new Float64Array(n), pz: new Float64Array(n),
    q: new Float64Array(ne * 4), qp: new Float64Array(ne * 4), lam: new Float64Array(ne * 3), rest: ringDarboux(n), alpha: bandCompliance() };
}
// Frames from positions: d3 along each segment, d1 (width) as close as possible to `wide`.
function setFrames(B, wide) {
  for (let e = 0; e < B.ne; e++) {
    const j = (e + 1) % B.n, d3 = unit([B.x[j] - B.x[e], B.y[j] - B.y[e], B.z[j] - B.z[e]]);
    const k = wide[0] * d3[0] + wide[1] * d3[1] + wide[2] * d3[2], d1 = unit([wide[0] - k * d3[0], wide[1] - k * d3[1], wide[2] - k * d3[2]]);
    qFromFrame(d1, cross(d3, d1), d3, B.q, e * 4);
  }
  B.qp.set(B.q);
}
// ---------- The land the band falls on ----------
// Real Grand Prix circuits climb and fall (Formula1.com, highest to lowest point): Monza 12.8 m, Suzuka 40.4 m,
// Interlagos 43 m, the Red Bull Ring about 64 m, Spa-Francorchamps 102.2 m, steepest about 18% up Raidillon. Each
// setting gets hills of its own size: smooth value noise at three scales (1200, 560 and 260 m), never below the plain
// at y = 0, fading to it LAND.fade m beyond the loop. The band lands on them, so the road climbs where the band lay
// over a hill. Built from + - * / and sqrt only, like the rest of the drop (README, "Every device drops the same band").
const HILLS = { city: 13, desert: 20, coast: 42, parkland: 42, forest: 64, alpine: 102 };   // the climb (m) a lap should see, after the real circuit each setting is like
const LAND = { cells: [2000, 900, 380], w: [0.72, 0.22, 0.06], k: 3.0, floor: 0.3, fade: 2500, grade: 0.18, sweeps: 50 };   // noise scales (m) and weights; k: hill height per metre of climb (measured over 120 drops); floor: valleys flatten below this share; grade: steepest road
function trackRoll(seed) { const r = rng(seed * 7 + 3); return { name: NAMES_A[Math.floor(r() * NAMES_A.length)] + ' ' + NAMES_B[Math.floor(r() * NAMES_B.length)], venue: VENUE_KEYS[Math.floor(r() * VENUE_KEYS.length)] }; }   // name and setting, known before the drop
function makeLand(seed, n) {
  const venue = trackRoll(seed).venue, r = rng(seed * 11 + 5), N = 64, tab = new Float64Array(N * N * 3), C = LAND.cells, Wt = LAND.w, fl = LAND.floor;
  for (let i = 0; i < tab.length; i++) tab[i] = r();
  const ou = C.map(() => r() * N), ov = C.map(() => r() * N), amp = HILLS[venue] * LAND.k, r0 = n * S * 0.25, r1 = r0 + LAND.fade;
  const h = (x, z) => {   // metres above the plain at world (x, z)
    const d2 = x * x + z * z; if (d2 >= r1 * r1) return 0;
    let s = 0;
    for (let o = 0; o < 3; o++) {
      const u = x / C[o] + ou[o], v = z / C[o] + ov[o], iu = Math.floor(u), iv = Math.floor(v), fu = u - iu, fv = v - iv;
      const a = fu * fu * fu * (fu * (fu * 6 - 15) + 10), b = fv * fv * fv * (fv * (fv * 6 - 15) + 10), k = o * N * N, i0 = iu & 63, i1 = (iu + 1) & 63, j0 = (iv & 63) * N, j1 = ((iv + 1) & 63) * N;
      const p = tab[k + j0 + i0], q = tab[k + j0 + i1], m = tab[k + j1 + i0], t = tab[k + j1 + i1];
      s += Wt[o] * (p + (q - p) * a + (m - p + (t - m - q + p) * a) * b);
    }
    s = s > fl ? (s - fl) / (1 - fl) : 0;   // broad flat valleys, hills rising out of them
    if (d2 > r0 * r0) { const f = (Math.sqrt(d2) - r0) / (r1 - r0); s *= 1 - f * f * (3 - 2 * f); }
    return amp * s * s * (3 - 2 * s);   // eased: rounded tops and toes
  };
  return { venue, amp, r1, h, key: seed + ':' + n };
}
// The original three digits describe swing and twist. A hand throw adds
// four signed pairs for position and velocity in loop lengths. The current
// throw adds three more pairs for the trailing displacement and grip index.
function parseBand(code) {
  const m = /^([sml])-(\d{1,6})(?:-t([0-9a-z]{3}(?:[0-9a-z]{8}(?:[0-9a-z]{6})?)?))?(?:-(showers|storm))?$/.exec(code);
  return m && (!m[3] || parseInt(m[3].slice(0, 3), 36) < 201 * 201)
    ? { size: m[1], seed: +m[2], toss: m[3] || '', weather: m[4] || 'dry' } : null;
}
function tossCode(swing, twist, motion) {
  let code = ((swing + 100) * 201 + twist + 100).toString(36).padStart(3, '0');
  if (motion) for (const v of motion) code += clamp(Math.round(v * 1296) + 648, 0, 1295).toString(36).padStart(2, '0');
  return code;
}
function tossAngles(toss) {
  const k = parseInt(toss.slice(0, 3), 36);
  return [Math.floor(k / 201) - 100, k % 201 - 100];
}
function tossMotion(toss) {
  return (toss.length===17 ? [3,5,7,9,11,13,15] : [3,5,7,9]).map(i => (parseInt(toss.slice(i, i + 2), 36) - 648) / 1296);
}
function hangingSwing(p, time) {
  const t = Math.max(0, time - p.t) / 1000, decay = Math.exp(-8 * t);
  const c = decay * Math.cos(12 * t), s = decay * Math.sin(12 * t) / 12;
  return [p.lag * c + (p.speed + 8 * p.lag) * s, p.speed * c - (8 * p.speed + 208 * p.lag) * s];
}

// Keep the last moving samples. A pointerup at the same position is not a
// braking impulse. Stop generating momentum when the player holds still.
function moveHand(g,x,z,t) {
  const dx=x-g.x, dz=z-g.z;
  if (dx*dx+dz*dz<1e-10) return;
  const dt=clamp(t-g.t,1,80), f=1-Math.exp(-dt/26);
  for(const [axis,v,d] of [['x','vx',dx],['z','vz',dz]]) {
    const a=g[axis+'Spring'];
    const [lag,speed]=hangingSwing(a,t);
    a.t=t; a.lag=lag+d; a.speed=speed;
    g[v]=lerp(g[v],1000*d/dt,f);
  }
  g.x=x; g.z=z; g.t=t;
}
function handCode(swing,twist,g,t) {
  if (!g?.moved) return tossCode(swing,twist,[0,0,swing*.001,0,0,0,-.5]);
  const dx=hangingSwing(g.xSpring,t)[0], dz=hangingSwing(g.zSpring,t)[0];
  const tension=1/Math.sqrt(1+(dx*dx+dz*dz)/.036);
  const speed=(1-smooth(45,165,t-g.t))*.48/Math.sqrt(1.6+g.vx*g.vx+g.vz*g.vz);
  return tossCode(swing,twist,[clamp(g.x,-.36,.36),clamp(g.z,-.22,.34),
    g.vx*speed,g.vz*speed,dx*tension,dz*tension,g.at-.5]);
}

function makeBand(seed, n, toss = '', held) {
  const r = rng(seed);
  // Drop pose: pinched at one point and hanging, like holding an exercise band at knee height.
  const [swing, wind] = toss ? tossAngles(toss) : [0, 0];
  const live = toss.length===17;
  const yaw = r() * TAU, twist = (r() - .5) * (live ? .32 : 1.2) + wind * TAU / 300;
  const hand = toss.length > 3;
  const [across,lift,flick,rise,lagX,lagZ,at] = hand ? tossMotion(toss) : [0,0,0,0];
  const pinch=live ? Math.round((at+.5)*n)%n : 0;
  const w0 = live ? n*.121 : hand ? n * .084 : RB * 0.56 + n * .0003 * Math.max(Math.abs(swing), Math.abs(wind));
  const Q = [];
  for (let i = 0; i < n; i++) {
    const [sn, cs] = sinCos(i / n * TAU), depth = (1 - cs) / 2;
    Q.push([hand ? sn * (.48 + .7 * depth) : Math.sign(sn) * Math.sqrt(Math.sqrt(Math.abs(sn))), depth]);
  }
  // Fit the hanging loop to its rest length. Old links keep the original
  // spacing and perimeter, since changing either changes the road.
  const arc = hand && new Float64Array(n + 1);
  let Ld = n / 2;
  for (let k = 0; k < 6; k++) {
    let per = 0;
    for (let i = 0; i < n; i++) {
      const a = Q[i], b = Q[(i + 1) % n], dx = (b[0] - a[0]) * w0, dy = (b[1] - a[1]) * Ld;
      const turn = hand ? (b[1] - a[1]) * twist * w0 * (a[0] + b[0]) / 2 : 0;
      per += Math.sqrt(dx * dx + dy * dy + turn * turn);
      if (hand) arc[i + 1] = per;
    }
    Ld *= n * (hand ? 1 : .985) / per;
  }
  // Leave room for the longest loop and the hills beneath it on a downward pull.
  const top = hand ? n * Math.max(.56, .76 + lift) : LATEX.pinch / SEG;
  // While held, reuse the unstepped solver arrays and the same terrain.
  const color = BAND_COLORS[Math.floor(r() * BAND_COLORS.length)];
  const B = held || Object.assign(bandAlloc(n, false), { seed, yaw, color, land: makeLand(seed, n), hg: new Float64Array(n) });
  B.toss = toss;
  const dt = 1 / 120, [swS, swC] = sinCos(r() * TAU), sway = 0.6 + r() * 1.8;
  // Rotate around the pinch in the camera's plane, then release along the tangent.
  const [rx, nz] = sinCos(yaw + TAU / 8), ry = -nz, [sn, cs] = sinCos(swing * TAU / 1500);
  // Equal steps along the curve keep the solver from snapping unevenly
  // stretched sections back into place on the very first frame.
  let seg = 0;
  Q.forEach(([sd, dp], i) => {
    if (hand) {
      const d = arc[n] * i / n;
      while (arc[seg + 1] < d) seg++;
      const a = Q[seg], b = Q[(seg + 1) % n], f = (d - arc[seg]) / (arc[seg + 1] - arc[seg]);
      sd = lerp(a[0], b[0], f); dp = lerp(a[1], b[1], f);
    }
    const [sa, ca] = sinCos(yaw + twist * dp);
    let x = sd * w0 * ca, y = sd * w0 * sa, z = top - dp * Ld;
    let vx = swC * sway * dp, vy = swS * sway * dp, vz = 0;
    if (toss) {
      const d = x * rx + y * ry, dx = d * (cs - 1) + dp * Ld * sn, v = swing * .05 * dp;
      x += dx * rx; y += dx * ry; z = top - dp * Ld * cs + d * sn;
      if (live) {
        // The two sides transmit a tug around the loop. The grabbed point
        // leads, the opposite point lags and the sides turn out of plane.
        const [side,c]=sinCos((i-pinch)*TAU/n), away=(1-c)*.5;
        const horizontal=n*(across-away*lagX);
        const depth=n*side*(lagX*.17-lagZ*.26);
        x+=rx*horizontal-ry*depth;
        y+=ry*horizontal+rx*depth;
        z-=n*away*lagZ;
        // An off-centre throw carries angular momentum into the fall.
        const carry=n*(1.35-.98*away);
        const spin=n*side*(rise*.34-flick*.25);
        vx=rx*carry*flick-ry*spin;
        vy=ry*carry*flick+rx*spin;
        vz=carry*rise;
      } else if (hand) {
        x += rx * across * n; y += ry * across * n;
        // The pinch takes the full flick. The loose end trails along the
        // tangent, keeping the lengthwise component of the hand's velocity.
        const lag = .78 * dp * (flick * cs + rise * sn);
        vx = rx * n * (flick - lag * cs); vy = ry * n * (flick - lag * cs); vz = n * (rise - lag * sn);
      } else {
        vx = rx * v * cs; vy = ry * v * cs; vz = v * sn;
      }
    }
    B.x[i] = x; B.y[i] = y; B.z[i] = z;
    B.px[i] = x - vx * dt; B.py[i] = y - vy * dt; B.pz[i] = z - vz * dt;
  });
  if (live && (lagX || lagZ)) distributeStrain(B,pinch,len3(lagX,lagZ,0));
  // Width points out of the loop's plane (its moulded ring axis): area vector of the hanging loop.
  let A = [0, 0, 0]; for (let i = 0; i < n; i++) { const j = (i + 1) % n; A = [A[0] + B.y[i] * B.z[j] - B.z[i] * B.y[j], A[1] + B.z[i] * B.x[j] - B.x[i] * B.z[j], A[2] + B.x[i] * B.y[j] - B.y[i] * B.x[j]]; }
  setFrames(B, unit(A));
  return B;
}
// The loose end is still catching up with the hand. Load both strands
// most at the pinch, tapering to nearly zero strain at the far end. The
// rod constraints then carry the recoil round the loop on release.
function distributeStrain(B,pinch,pull) {
  const {n,x,y,z,px,py,pz}=B;
  const d=new Float64Array(n+1);
  for(let i=0;i<n;i++) {
    const a=(pinch+i)%n, b=(a+1)%n;
    d[i+1]=d[i]+len3(x[b]-x[a],y[b]-y[a],z[b]-z[a]);
  }
  const strain=clamp(Math.max(d[n]/n-1,pull*pull*3.6),0,.14);
  const k=n*(1+strain)/d[n];
  const distance=new Float64Array(n);
  for (let i=0;i<n;i++) {
    const [wave]=sinCos(TAU*i/n);
    distance[i]=d[n]*(i/n + .9*strain/(1+strain)*wave/TAU);
  }
  const output=new Float64Array(n);
  for (const [p,prev] of [[x,px],[y,py],[z,pz]]) {
    let j=0;
    for(let i=0;i<n;i++) {
      const dist=distance[i];
      while(j+1<n && d[j+1]<dist) j++;
      const a=(pinch+j)%n;
      const u=(dist-d[j])/Math.max(1e-9,d[j+1]-d[j]);
      output[(pinch+i)%n]=p[pinch]+(lerp(p[a],p[(a+1)%n],u)-p[pinch])*k;
    }
    for(let i=0;i<n;i++) prev[i]+=output[i]-p[i];
    p.set(output);
  }
}
// Use the same section for the ground, self-contact and the visible rubber.
// Older links keep their original contact law and therefore their exact roads.
function handSection(B) {
  // No. 33 office rubber, 89 mm laid flat, 3.2 mm wide, 1.2 mm thick.
  // Approximate volume conservation. Elongation narrows both dimensions.
  const {n,x,y,z}=B;
  let length=0;
  for (let i=0;i<n;i++) {
    const j=(i+1)%n;
    length+=len3(x[i]-x[j],y[i]-y[j],z[i]-z[j]);
  }
  const scale=n/178/Math.sqrt(Math.max(1,length/n));
  return [3.2*scale,1.2*scale];
}
// How far the rounded edge projects along a separating axis. Project the
// width direction of this segment, not a fixed ellipse lying on the ground.
function rubberRadius(q,i,nx,ny,nz,hw,ht) {
  const k=i*4, w=q[k], x=q[k+1], y=q[k+2], z=q[k+3];
  const side = Math.min(1,Math.abs(nx*(w*w+x*x-y*y-z*z)+2*ny*(x*y+w*z)+2*nz*(x*z-w*y)));
  const lip=ht*.42;
  return lip+(hw-lip)*side+(ht-lip)*Math.sqrt(1-side*side);
}
// Test the closest points on two continuous lengths of rubber. Fast
// crossings keep the separating side they had before the step.
function separateStrands(B,i,j,hw,ht) {
  const {n,x,y,z,px,py,pz,q}=B;
  const a=(i+1)%n,b=(j+1)%n;
  const dx=x[j]-x[i], dy=y[j]-y[i], dz=z[j]-z[i];
  if (dx*dx+dy*dy+dz*dz > (2*hw+2.3)**2) return;
  const ux=x[a]-x[i],uy=y[a]-y[i],uz=z[a]-z[i];
  const vx=x[b]-x[j],vy=y[b]-y[j],vz=z[b]-z[j];
  const U=ux*ux+uy*uy+uz*uz, V=vx*vx+vy*vy+vz*vz, C=ux*vx+uy*vy+uz*vz;
  const D=ux*dx+uy*dy+uz*dz, E=vx*dx+vy*dy+vz*dz;
  const det=U*V-C*C;
  let u=det>1e-10 ? clamp((V*D-C*E)/det,0,1) : 0;
  const v=clamp((C*u-E)/(V||1),0,1);
  u=clamp((D+C*v)/(U||1),0,1);
  let nx=dx+v*vx-u*ux, ny=dy+v*vy-u*uy, nz=dz+v*vz-u*uz;
  const d2=nx*nx+ny*ny+nz*nz;
  if (d2 > (2*hw+.52)**2) return;
  const s=1-u,t=1-v;
  const ox=px[j]*t+px[b]*v-px[i]*s-px[a]*u;
  const oy=py[j]*t+py[b]*v-py[i]*s-py[a]*u;
  const oz=pz[j]*t+pz[b]*v-pz[i]*s-pz[a]*u;
  const crossed=ox*nx+oy*ny+oz*nz<0;
  let d=Math.sqrt(d2);
  if (d<1e-8) {
    nx=ox;ny=oy;nz=oz;
    d=len3(nx,ny,nz);
    if (d<1e-8) return;
  }
  if (crossed) d=-d;
  nx/=d;ny/=d;nz/=d;
  const gap=rubberRadius(q,i,nx,ny,nz,hw,ht)+rubberRadius(q,j,nx,ny,nz,hw,ht)+.36-d;
  if (gap<=0) return;
  const push=gap/(s*s+u*u+t*t+v*v);
  nx*=push;ny*=push;nz*=push;
  x[i]-=s*nx; y[i]-=s*ny; z[i]-=s*nz;
  x[a]-=u*nx; y[a]-=u*ny; z[a]-=u*nz;
  x[j]+=t*nx; y[j]+=t*ny; z[j]+=t*nz;
  x[b]+=v*nx; y[b]+=v*ny; z[b]+=v*nz;
}
// One 1/120 s step. Keep the order of quaternion products stable so a
// track link reproduces the same landing on every device.
function bandStep(B) {
  const { n, ne, x, y, z, px, py, pz, q, qp } = B, dt = 1 / 120, g = G_SIM;
  const tl = B.landT == null ? 0 : B.t - B.landT;   // time since first touchdown
  const live = B.toss?.length===17;
  const [width, thickness] = live ? handSection(B) : [BAND_W,BAND_T];
  const hw = width*.5, ht = thickness*.5;
  const damp = tl > 2.4 ? 0.975 : 0.998, land = B.land, hg = B.hg || (B.hg = new Float64Array(n));
  for (let i = 0; i < n; i++) {
    const vx = (x[i] - px[i]) * damp, vy = (y[i] - py[i]) * damp, vz = (z[i] - pz[i]) * damp;
    px[i] = x[i]; py[i] = y[i]; pz[i] = z[i];
    x[i] += vx; y[i] += vy; z[i] += vz - g * dt * dt;
    const gy = hg[i] = land ? land.h(x[i] * S, y[i] * S) / S : 0;   // the ground under it, once a step
    if (z[i] < gy + ht) { z[i] = gy + ht; pz[i] = gy + ht + vz * 0.45; if (B.landT == null) B.landT = B.t; }  // small bounce
  }
  for (let e = 0; e < ne; e++) {   // angular velocity carries on: q += 1/2 (w dt) q
    const k = e * 4, aw = q[k], ax = q[k + 1], ay = q[k + 2], az = q[k + 3], bw = qp[k], bx = -qp[k + 1], by = -qp[k + 2], bz = -qp[k + 3];
    let t1 = aw * bx + ax * bw + ay * bz - az * by, t2 = aw * by - ax * bz + ay * bw + az * bx, t3 = aw * bz + ax * by - ay * bx + az * bw;
    if (aw * bw - ax * bx - ay * by - az * bz < 0) { t1 = -t1; t2 = -t2; t3 = -t3; }
    const onGround = z[e] - hg[e] < hw + 0.05 && z[(e + 1) % n] - hg[(e + 1) % n] < hw + 0.05, f = damp * (onGround ? 0.85 : 1);
    qp[k] = aw; qp[k + 1] = ax; qp[k + 2] = ay; qp[k + 3] = az;
    t1 *= f; t2 *= f; t3 *= f;
    q[k] += 0 * aw - t1 * ax - t2 * ay - t3 * az; q[k + 1] += 0 * ax + t1 * aw + t2 * az - t3 * ay;
    q[k + 2] += 0 * ay - t1 * az + t2 * aw + t3 * ax; q[k + 3] += 0 * az + t1 * ay - t2 * ax + t3 * aw; qnorm(q, k);
  }
  // Weights: 1 per point and WQ per frame, 0 where the stiffness rig clamps them (B.pin, B.pinQ).
  if (!B.wp) { B.wp = new Float64Array(n).fill(1); B.wq = new Float64Array(ne).fill(WQ); if (B.pin) for (const [i] of B.pin) B.wp[i] = 0; if (B.pinQ != null) B.wq.fill(0, 0, B.pinQ); }
  const WP = B.wp, WQE = B.wq;
  // Stretch/shear: segment must follow its own d3 (inextensible, unshearable).
  const stretch = () => {
    for (let e = 0; e < ne; e++) {
      const j = (e + 1) % n, k = e * 4, w0 = WP[e], w1 = WP[j], wq = WQE[e], qw = q[k], qx = q[k + 1], qy = q[k + 2], qz = q[k + 3];
      let gx = x[j] - x[e] - 2 * (qx * qz + qw * qy), gy = y[j] - y[e] - 2 * (qy * qz - qw * qx), gz = z[j] - z[e] - (qw * qw - qx * qx - qy * qy + qz * qz);
      const den = w0 + w1 + 4 * wq + 1e-9; gx /= den; gy /= den; gz /= den;
      x[e] += w0 * gx; y[e] += w0 * gy; z[e] += w0 * gz; x[j] -= w1 * gx; y[j] -= w1 * gy; z[j] -= w1 * gz;
      if (!wq) continue;
      // (0, g) * (qz, -qy, qx, -qw)
      const bw = qz, bx = -qy, by = qx, bz = -qw;
      q[k] += (0 * bw - gx * bx - gy * by - gz * bz) * 2 * wq; q[k + 1] += (0 * bx + gx * bw + gy * bz - gz * by) * 2 * wq;
      q[k + 2] += (0 * by - gx * bz + gy * bw + gz * bx) * 2 * wq; q[k + 3] += (0 * bz + gx * by - gy * bx + gz * bw) * 2 * wq; qnorm(q, k);
    }
  };
  // Bend/twist (XPBD): Darboux vector between neighbouring frames vs the moulded ring. Compliance per axis:
  // x = flat bending (soft), y = edgewise bending (EDGE_RATIO stiffer), z = twist.
  const aT0 = B.alpha / (dt * dt), aT1 = B.alpha / (live ? (width/thickness)**2 : EDGE_RATIO) / (dt * dt), aT2 = B.alpha / TWIST_RATIO / (dt * dt), lam = B.lam; lam.fill(0);
  const R = B.rest, R0 = R[0], R1 = R[1], R2r = R[2], R3 = R[3];
  const bendTwist = () => {
    for (let e = 0, last = B.open ? ne - 1 : ne; e < last; e++) {
      const f = (e + 1) % ne, k0 = e * 4, k1 = f * 4, w0 = WQE[e], w1 = WQE[f];
      // om = conj(q0) * q1
      let aw = q[k0], ax = -q[k0 + 1], ay = -q[k0 + 2], az = -q[k0 + 3], bw = q[k1], bx = q[k1 + 1], by = q[k1 + 2], bz = q[k1 + 3];
      const o0 = aw * bw - ax * bx - ay * by - az * bz, o1 = aw * bx + ax * bw + ay * bz - az * by, o2 = aw * by - ax * bz + ay * bw + az * bx, o3 = aw * bz + ax * by - ay * bx + az * bw;
      const dm = (o0 - R0) ** 2 + (o1 - R1) ** 2 + (o2 - R2r) ** 2 + (o3 - R3) ** 2, dp = (o0 + R0) ** 2 + (o1 + R1) ** 2 + (o2 + R2r) ** 2 + (o3 + R3) ** 2;
      const sg = dm > dp ? 1 : -1, l = e * 3;
      const C0 = o1 + sg * R1, d0 = (-C0 - aT0 * lam[l]) / (w0 + w1 + aT0); lam[l] += d0;
      const C1 = o2 + sg * R2r, d1 = (-C1 - aT1 * lam[l + 1]) / (w0 + w1 + aT1); lam[l + 1] += d1;
      const C2 = o3 + sg * R3, d2 = (-C2 - aT2 * lam[l + 2]) / (w0 + w1 + aT2); lam[l + 2] += d2;
      const cw = 0, cx = -d0, cy = -d1, cz = -d2;
      // q0 += w0 * (q1 * c), then q1 -= w1 * (q0' * c), q0' the updated q0
      aw = q[k1]; ax = q[k1 + 1]; ay = q[k1 + 2]; az = q[k1 + 3];
      q[k0] += w0 * (aw * cw - ax * cx - ay * cy - az * cz); q[k0 + 1] += w0 * (aw * cx + ax * cw + ay * cz - az * cy);
      q[k0 + 2] += w0 * (aw * cy - ax * cz + ay * cw + az * cx); q[k0 + 3] += w0 * (aw * cz + ax * cy - ay * cx + az * cw);
      aw = q[k0]; ax = q[k0 + 1]; ay = q[k0 + 2]; az = q[k0 + 3];
      q[k1] -= w1 * (aw * cw - ax * cx - ay * cy - az * cz); q[k1 + 1] -= w1 * (aw * cx + ax * cw + ay * cz - az * cy);
      q[k1 + 2] -= w1 * (aw * cy - ax * cz + ay * cw + az * cx); q[k1 + 3] -= w1 * (aw * cz + ax * cy - ay * cx + az * cw);
      qnorm(q, k0); qnorm(q, k1);
    }
  };
  // Ground: a segment's lowest corner can't go below the floor. Lifts the centre and rolls the ribbon, so gravity
  // pulls it face-down unless edgewise stiffness holds it on edge.
  const ground = () => {
    for (let e = 0; e < ne; e++) {
      const j = (e + 1) % n, k = e * 4, w = q[k], qx = q[k + 1], qy = q[k + 2], qz = q[k + 3];
      const a0 = w * w + qx * qx - qy * qy - qz * qz, a1 = 2 * (qx * qy + w * qz), a2 = 2 * (qx * qz - w * qy);   // d1, width
      const b0 = 2 * (qx * qy - w * qz), b1 = w * w - qx * qx + qy * qy - qz * qz, b2 = 2 * (qy * qz + w * qx);   // d2, face normal
      const C = (z[e] + z[j] - hg[e] - hg[j]) / 2 - (hw * Math.abs(a2) + ht * Math.abs(b2));
      if (C >= 0) continue;
      const s1 = Math.sign(a2) || 1, s2 = Math.sign(b2) || 1;
      const gx = hw * s1 * a1 + ht * s2 * b1, gy = -(hw * s1 * a0 + ht * s2 * b0);   // d/dtheta of the height
      const w0 = WP[e], w1 = WP[j], wq = WQE[e], dl = -C / (0.25 * (w0 + w1) + wq * (gx * gx + gy * gy) + 1e-9);
      z[e] += 0.5 * w0 * dl; z[j] += 0.5 * w1 * dl;
      const tx = -wq * gx * dl, ty = -wq * gy * dl;   // (0, tx, ty, 0) * q
      q[k] += 0.5 * (0 * w - tx * qx - ty * qy - 0 * qz); q[k + 1] += 0.5 * (0 * qx + tx * w + ty * qz - 0 * qy);
      q[k + 2] += 0.5 * (0 * qy - tx * qz + ty * w + 0 * qx); q[k + 3] += 0.5 * (0 * qz + tx * qy - ty * qx + 0 * w); qnorm(q, k);
    }
  };
  const R2 = RB*RB, qa = live ? 1 : RB/BTU;
  const skip = live ? Math.ceil(n*3.2/178)+2 : 4;
  const push = (i, j) => {
    if (live) return separateStrands(B,i,j,hw,ht);
    const dx = x[j] - x[i], dy = y[j] - y[i], dz = z[j] - z[i], d2 = dx * dx + dy * dy + dz * dz * qa * qa;
    if (d2 < R2 && d2 > 1e-12) { const d = Math.sqrt(d2), f = (RB - d) / d * 0.5; x[i] -= dx * f; y[i] -= dy * f; z[i] -= dz * f; x[j] += dx * f; y[j] += dy * f; z[j] += dz * f; }
  };
  const repelAll = () => { for (let i = 0; i < n; i++) for (let j = i + skip; j < n; j++) if (j - i <= n - skip) push(i, j); };
  // Same result as testing every pair, in a fraction of the time: a neighbour list (Verlet's, from molecular
  // dynamics). The pairs within reach (contact distance plus a margin) are found once, by binning the points into a
  // grid of reach-sized cells across the ground, and kept, in the original order, across passes and steps. No other
  // pair can touch while every point stays within half the margin of where it was when the list was made; once one
  // strays, the list is made again, and if one strays during a pass, the pass is undone and run in full. Every drop
  // lands bit for bit as before.
  // Include the two segment ends and the widest part of the throw.
  const REACH = live ? n*3.2/178+2.3+RB*(BAND_REACH-1) : RB*BAND_REACH, lim2 = (RB * (BAND_REACH - 1) / 2 * 0.999) ** 2, NB = 1024, MB = NB - 1;
  if (!B.x0) Object.assign(B, { x0: new Float64Array(n), y0: new Float64Array(n), z0: new Float64Array(n), xr: new Float64Array(n), yr: new Float64Array(n), zr: new Float64Array(n),
    head: new Int32Array(NB), next: new Int32Array(n), cx: new Int32Array(n), cy: new Int32Array(n), cand: new Int32Array(n * n), nc: -1 });
  const { x0, y0, z0, xr, yr, zr, head, next, cx, cy, cand } = B;
  const far = i => { const dx = x[i] - xr[i], dy = y[i] - yr[i], dz = (z[i] - zr[i]) * qa; return dx * dx + dy * dy + dz * dz > lim2; };
  const cell = (X, Y) => (Math.imul(X, 73856093) ^ Math.imul(Y, 19349663)) & MB;
  const list = () => {
    xr.set(x); yr.set(y); zr.set(z); head.fill(-1); let nc = 0;
    for (let i = 0; i < n; i++) { const X = cx[i] = Math.floor(x[i] / REACH), Y = cy[i] = Math.floor(y[i] / REACH), h = cell(X, Y); next[i] = head[h]; head[h] = i; }
    for (let i = 0; i < n; i++) for (let X = cx[i] - 1; X <= cx[i] + 1; X++) for (let Y = cy[i] - 1; Y <= cy[i] + 1; Y++)
      for (let j = head[cell(X, Y)]; j >= 0; j = next[j]) {
        if (j <= i || cx[j] !== X || cy[j] !== Y || j - i < skip || j - i > n - skip) continue;
        const dx = x[j] - x[i], dy = y[j] - y[i], dz = (z[j] - z[i]) * qa; if (dx * dx + dy * dy + dz * dz < REACH * REACH) cand[nc++] = i * n + j;
      }
    cand.subarray(0, nc).sort(); B.nc = nc;   // numeric, as typed arrays sort
  };
  const repel = () => {
    let stale = B.nc < 0; for (let i = 0; i < n && !stale; i++) stale = far(i);
    if (stale) list();
    x0.set(x); y0.set(y); z0.set(z);
    for (let m = 0, nc = B.nc; m < nc; m++) { const c = cand[m], i = Math.floor(c / n), j = c % n; push(i, j); if (far(i) || far(j)) { x.set(x0); y.set(y0); z.set(z0); repelAll(); B.nc = -1; return; } }
  };
  for (let it = 0, its = B.iters || 12; it < its; it++) {
    stretch(); bendTwist(); if (!B.open) ground();
    if (B.pin) for (const [i, a, b, c] of B.pin) { x[i] = a; y[i] = b; z[i] = c; }   // clamped points (stiffness test rig)
    if (it % 4 === 3 && !B.open) repel();
    for (let i = 0; i < n; i++) if (z[i] < hg[i] + ht) z[i] = hg[i] + ht;
  }
  let vmax = 0; const grip = tl > 2.2 ? 0.3 : 0.8;
  for (let i = 0; i < n; i++) {
    if (z[i] - hg[i] < hw + 0.03) { px[i] = x[i] - (x[i] - px[i]) * grip; py[i] = y[i] - (y[i] - py[i]) * grip; }  // rubber grips the ground
    const v = len3(x[i] - px[i], y[i] - py[i], z[i] - pz[i]); if (v > vmax) vmax = v;
  }
  B.t += dt;
  B.calm = (tl > 1.2 && vmax / dt < 0.6) ? B.calm + 1 : 0;
  if (B.calm > 30 || tl > 5 || B.t > 10) B.settled = true;
}

// End of band solver

// Both renderers use this same surface, from the first touch to the road.
// Filter the material direction over the same neighbourhood as the curve.
// A half turn has the same silhouette, so align the signs before averaging.
function bandSides(B) {
  const n = B.n, axes = Array.from({length:n}, (_,i) => dir1(B.q, i*4));
  const kernel = [1,5,10,10,5,1];
  return axes.map((a, i) => {
    let x = 0, y = 0, z = 0;
    for (let j = -3; j <= 2; j++) {
      const b = axes[(i+j+n)%n], weight = kernel[j+3];
      const w = a[0]*b[0]+a[1]*b[1]+a[2]*b[2] < 0 ? -weight : weight;
      x += b[0]*w; y += b[1]*w; z += b[2]*w;
    }
    return unit([x,y,z]);
  });
}
// Sweep a soft-edged rectangular profile along the loop. Each point owns
// one normal, shared across the lip and down the entire strip. Calculating
// it from the two axes avoids tiny stripes from the triangles' diagonals.
const STRAP_PROFILE = Array.from({length:16}, (_,i) => {
  const a = (Math.floor(i/4)*90 + 6 + i%4*26)*TAU/360;
  return [Math.cos(a),Math.sin(a)];
});
function strapRing(g, i, p, side, t, w, th) {
  const nx=side.y*t.z-side.z*t.y, ny=side.z*t.x-side.x*t.z, nz=side.x*t.y-side.y*t.x;
  const pos = g.attributes.position.array, normal = g.attributes.normal.array;
  const r = Math.min(w,th)*.21;
  let k = i*STRAP_PROFILE.length*3;
  for (const [u,v] of STRAP_PROFILE) {
    const x = Math.sign(u)*(w*.5-r) + u*r;
    const y = Math.sign(v)*(th*.5-r) + v*r;
    pos[k] = p.x + side.x*x + nx*y;
    pos[k+1] = p.y + side.y*x + ny*y;
    pos[k+2] = p.z + side.z*x + nz*y;
    normal[k] = side.x*u + nx*v;
    normal[k+1] = side.y*u + ny*v;
    normal[k+2] = side.z*u + nz*v;
    k += 3;
  }
}
function strapIndices(rings) {
  const count = STRAP_PROFILE.length, index = [];
  for (let s=0; s<rings-1; s++) for (let j=0; j<count; j++) {
    const a=s*count+j, b=s*count+(j+1)%count;
    index.push(a,a+count,b,b,a+count,b+count);
  }
  return index;
}
// The closed centripetal Catmull-Rom spline used by Three. Each segment
// supplies three centres and their tangent samples. Build its cubic just once.
function strapCurve(n) {
  const points = new Float64Array(n * 3), knots = new Float64Array(n), coeff = new Float64Array(n * 12), tmp = new Float64Array(n);
  function smooth(input, axis) {
    for (let i = 0; i < n; i++) tmp[i] = input[i] * .5 + (input[(i + n - 1) % n] + input[(i + 1) % n]) * .25;
    for (let i = 0; i < n; i++) points[i * 3 + axis] = (tmp[i] * .5 + (tmp[(i + n - 1) % n] + tmp[(i + 1) % n]) * .25) * S;
  }
  function fit(B) {
    smooth(B.x, 0); smooth(B.z, 1); smooth(B.y, 2);
    for (let i = 0; i < n; i++) {
      const j = i * 3, k = (i + 1) % n * 3;
      const x = points[j] - points[k], y = points[j + 1] - points[k + 1], z = points[j + 2] - points[k + 2];
      knots[i] = Math.pow(x * x + y * y + z * z, .25);
    }
    for (let i = 0; i < n; i++) {
      const prev = (i + n - 1) % n, next = (i + 1) % n;
      const h = knots[i] < 1e-4 ? 1 : knots[i], l = knots[prev] < 1e-4 ? h : knots[prev], r = knots[next] < 1e-4 ? h : knots[next];
      for (let j = 0; j < 3; j++) {
        const a = points[prev * 3 + j], b = points[i * 3 + j], c = points[next * 3 + j], d = points[(i + 2) % n * 3 + j];
        const m = (c - b) / h, u = ((b - a) / l - (c - a) / (l + h) + m) * h, v = (m - (d - b) / (h + r) + (d - c) / r) * h;
        const k = i * 12 + j * 4;
        coeff[k] = b; coeff[k + 1] = u; coeff[k + 2] = -3 * b + 3 * c - 2 * u - v; coeff[k + 3] = 2 * b - 2 * c + u + v;
      }
    }
  }
  function sample(u, out) {
    const f = n * u, i = Math.floor(f), k = (i % n) * 12, t = f - i, t2 = t * t, t3 = t2 * t;
    for (let j = 0; j < 3; j++) {
      const a = k + j * 4;
      const v = coeff[a]+coeff[a+1]*t+coeff[a+2]*t2+coeff[a+3]*t3;
      if (j===0) out.x=v; else if (j===1) out.y=v; else out.z=v;
    }
    return out;
  }
  return { fit, sample };
}
// Keep both edges legible all the way to touchdown, even on a phone.
// The reveal flattens this exact cross-section into the road.
function strapSize(B) {
  if (B.toss?.length === 17) return handSection(B).map(d => S*d);
  const held = B.toss?.length > 3 ? 1 - smooth(.1,.5,B.t) : 0;
  return [S*lerp(BAND_W,B.n*.016,held), S*lerp(BAND_T,B.n*.005,held)];
}
function fillStrap(B, segs, g, size = strapSize(B)) {
  const n = B.n, D = bandSides(B), [width,thickness] = size;
  const curve = g.userData.curve ??= strapCurve(n);
  curve.fit(B);
  const p={}, t={}, side={}, prev={};
  for (let s = 0; s <= segs; s++) {
    const u = (s % segs) / segs, f = u*n, i = Math.floor(f), a = f-i;
    // Span one physical segment on either side. A very short difference
    // picks up every small change of curvature at the knots as a glint.
    curve.sample((u+1/n)%1,t);
    curve.sample((u+1-1/n)%1,p);
    t.x-=p.x; t.y-=p.y; t.z-=p.z;
    const length = len3(t.x,t.y,t.z) || 1;
    t.x/=length; t.y/=length; t.z/=length;
    curve.sample(u, p);
    // Blend the twist continuously through each knot, not just the centre.
    // Simulation (x,y,z-up) becomes (x,y-up,z) in the renderer.
    const b = 1-a, d = D[i];
    side.x=side.y=side.z=0;
    for (let j=-1; j<=2; j++) {
      const q = D[(i+j+n)%n];
      const weight = j===-1 ? b*b*b : j===2 ? a*a*a : j===0 ? 4-6*a*a+3*a*a*a : 4-6*b*b+3*b*b*b;
      const k = d[0]*q[0]+d[1]*q[1]+d[2]*q[2] < 0 ? -weight : weight;
      side.x += k*q[0]; side.y += k*q[2]; side.z += k*q[1];
    }
    const dot=side.x*t.x+side.y*t.y+side.z*t.z;
    side.x-=dot*t.x; side.y-=dot*t.y; side.z-=dot*t.z;
    const flip=s && side.x*prev.x+side.y*prev.y+side.z*prev.z<0;
    const scale=(flip ? -1 : 1)/(len3(side.x,side.y,side.z)||1);
    prev.x=side.x*=scale; prev.y=side.y*=scale; prev.z=side.z*=scale;
    strapRing(g, s, p, side, t, width, thickness);
  }
}
