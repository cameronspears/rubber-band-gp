// node tools/integrity-bench.mjs [index.html] [m-204 l-53 ...]
// Inject paths into the game's timing, collision order, rewind and reset code.
// One sample per tick stresses boundaries. These paths don't measure car speed.
import { game, run, selfThree } from './engine.mjs';
const g = game(process.argv[2]);
const E = run(selfThree(), [
  g.race(), g.grab('function readInput(', 'const touchButtons ='), g.grab('function respawn()', '// ---------- Timing'),
  g.grab('function nextTurn(', 'const WINS ='), g.grab('let hist = [];', '// ---------- Main loop'),
  g.grab('function blindSpots(', 'function knockoutHud('),
  g.grab('const GHOST_MS =', 'function scoreDaily('),
  g.grab('function placePractice(', 'function practiceGuide('),
  g.grab('function bestSprint(', 'function showSprint('),
  g.grab('function runStart(', 'function gateSign('),
  g.grab('function gateStation(', 'function setGate('),
  g.grab('function releaseGrid(', 'function restartGrid('),
  `let track, lap, car, race, writes, kbSteer=0, kbClutch=0, shiftQ, last, carAcc, hudWxT;
   const phase = 'racing', tunnelAt=()=>false, setPhase=()=>{}, recordReplay=()=>{}, startSignal=()=>{};
   const keys={}, input={aids:'full',shift:0}, pad={steer:0,thr:0,brk:0}, touchIn={}, gearbox='auto';
   const $ = id => ({id}), flash = () => {}, fitGearbox = () => {}, setSector = () => {}, fmt = String;
   const hud = {}, hudText = (el, text, cls) => hud[el.id] = [text, cls];
   const lapKey = () => 'test', gapOf = t => t, store = {get: () => null}, keep = o => writes.push(o);
   const drive = carStep;
   carStep = (T,c,input,dt,traffic) => input.place ? input.place(c) : drive(T,c,input,dt,traffic);
   function tap(T, ticks) {
     setup(T); carAcc = 0; kbSteer = 0;
     driveControl(keys, 'KeyD', true, 5);
     driveControl(keys, 'KeyD', false, 17.5);
     for (let n=ticks; n<=Math.max(ticks,8); n+=ticks) {
       last = n*1000/240;
       advanceRace(Math.min(ticks/240,0.05),ticks*1000/240);
     }
     return car.steer;
   }
   function rewindTiming(T) {
     setup(T); carAcc = 0; snapshot();
     for (let i=0; i<320; i++) advanceRace(1/20, 50, snapshot);
     const span = race.t - hist[0].rt;
     for (let i=0; i<144; i++) rewindRace(1/144);
     for (let i=0; i<144; i++) advanceRace(1/144, 1000/144, snapshot);
     return Math.abs(span-15)<1e-8 && Math.abs(race.t-16)<1e-8;
   }
   function setup(T,field='solo') {
     track = T; carAcc=0; hist = []; writes = []; car = newCarState(T); race = makeRace(T,field,car,17);
     lap = { n:0, started:false, t:0, valid:true, secIdx:0, sectors:[null,null,null], bestSec:[null,null,null], curAt:new Float32Array(T.M) };
     return {car, race, lap, writes};
   }`
].join('\n'), 'simulate, SIZES, setup, tap, rewindTiming, locate, raceStep, lapTick, respawn, snapshot, rewindStep, ROAD_Y, W, readInput, keys, input, wxInit, collide, CP, tyrePatch, surfaceOf, wheelContact, debrisStep, readSurface, blindSpots, hud, ghostSample, makeChallenge, readChallenge, personalGhost, gridSlot, bestSprint, placePractice, dailyRace, releaseGrid, advanceRace, groundOf, gateStation');
let checks = 0, failures = 0, decks = 0;
const codes = process.argv.slice(3);
for (const code of codes.length ? codes : ['m-204','s-573','l-53']) {
  const T = E.simulate(+code.slice(2), E.SIZES[code[0]]), M = T.M, dt = 1/240;
  const check = (ok, name) => { checks++; if (!ok) { failures++; console.error(code, name); } };
  let state;
  function restart() { state = E.setup(T); }
  function place(n, lat = 0, along = 0) {
    const i = (n + M) % M, c = state.car;
    Object.assign(c, {idx:i, x:T.X[i]+lat*T.NX[i]+along*T.TX[i], z:T.Z[i]+lat*T.NZ[i]+along*T.TZ[i]});
    E.locate(T,c);
  }
  function between(i,t,lat) {
    const j=(i+1)%M, at=(p,n)=>(1-t)*(p[i]+lat*n[i])+t*(p[j]+lat*n[j]);
    return {idx:t<.5?i:j,h:0,x:at(T.X,T.NX),z:at(T.Z,T.NZ)};
  }
  function tick(...p) {
    const before = state.car.idx;
    E.raceStep(state.race, {place:() => place(...p)},dt);
    E.lapTick(dt,before);
  }
  function path(a,b) { for (let i=a; i<=b; i++) tick(i); }
  // A loose stone belongs to the road until a wheel crosses it. Rewind
  // must put it back and undo that wheel's grip loss, even across a seam.
  restart();
  {
    const {race,car}=state;
    Object.assign(car,between(1,0,0),{h:Math.atan2(T.TZ[1],T.TX[1]),vx:30,lat:0,sweep:.42});
    const p=E.tyrePatch(T,car,Math.cos(car.h),Math.sin(car.h),1.9,-.8);
    const patch={lat:p.lat,f:p.fraction,stone:true,t:0,lands:0,taken:Infinity};
    race.loose[p.seg]=[patch];
    E.snapshot();
    const clean=E.readSurface(T,car).mu;
    E.debrisStep(race,car,dt);
    check(car.gritFL>0 && !car.gritFR && !car.gritRL && !car.gritRR &&
      E.readSurface(T,car).muF<clean && patch.taken===dt,'stone missed the front left wheel');
    race.t=dt; E.snapshot(); E.rewindStep();
    check(!car.gritFL && patch.taken===Infinity,'rewind lost road debris');
  }
  E.groundOf(T);
  E.wxInit(T,'dry',T.seed);
  {
    const r=E.setup(T,'club').race;
    E.keys.KeyW=E.keys.KeyS=false;
    E.releaseGrid();
    const before=r.cars.map(c=>c.dist);
    for(let n=0;n<180;n++) E.advanceRace(1/60);
    check(!r.t && r.cars.every((c,i)=>c.dist===before[i]),'grid moved before the gas');
    E.keys.KeyW=true;
    E.advanceRace(1/60);
    E.keys.KeyW=false;
    check(r.t>0 && !r.launch,'gas did not start the field');
    const best=E.bestSprint(T);
    check(best.early && best.count>=3,'sprint has too few turns');
    const day=Date.UTC(2026,11,28), draw=at=>JSON.stringify(E.dailyRace(at));
    check(draw(day)===draw(day+86399999) && draw(day)!==draw(day+86400000),'daily draw changed within a UTC day');
    restart();
    state.race.practice=E.placePractice(T,state.car,0);
    check(state.car.vx>0 && state.race.practice.finish>state.car.dist,'practice rolling start');
    path(0,M);
    check(!state.lap.started && !state.writes.length,'practice counted toward records');
    restart();
    state.race.practice=E.placePractice(T,state.car,0);
    state.car.wall='Crash!';
    E.lapTick(dt);
    const firstHit=state.race.practice.failure;
    state.race.t+=.5;
    E.lapTick(dt);
    check(!state.lap.valid && firstHit && state.race.practice.failure===firstHit,'another wall hit delayed the practice retry');
  }
  const short = E.tap(T, 8);
  check(short > 0 && short === E.tap(T, 1), 'a short steering tap changed between 30 and 240 fps');
  check(E.tap(T, 24) > 0, 'lost a steering tap during a 100 ms hitch');
  check(E.rewindTiming(T), 'rewind time changed between 20 and 144 fps');
  // A kerb covers the segment after its start. The last half of that
  // segment used to read as grass even when the wheel was on the paint.
  const edge = T.kerb.findIndex((k,i) => k && !(k & T.kerb[(i+1)%M]));
  if (edge >= 0) {
    const lat = (T.kerb[edge]&1 ? 1 : -1)*(E.W/2+.5);
    const p = E.tyrePatch(T,{...between(edge,.75,lat),vx:30},1,0,0,0);
    check(E.surfaceOf(T,p).name==='kerb' && Math.abs(p.lat-lat)<.01,'kerb ends early');
  }
  for (const side of [-1,1]) {
    // Straddle a straight edge. Loading the paved side must give
    // both axles more grip without changing the physical road coverage.
    const lat=side*E.W/2;
    const pose={...between(0,.5,lat),lat,h:Math.atan2(T.TZ[0],T.TX[0]),vx:30};
    const on=E.wheelContact(T,{...pose,ay:side*9}), off=E.wheelContact(T,{...pose,ay:-side*9});
    check(on.muF>off.muF && on.muR>off.muR && on.bump===off.bump,'outside wheel load did not follow the turn');
    const a = {idx:0,x:T.X[0],y:T.E[0],z:T.Z[0],h:0,vx:36,vy:0,r:0};
    const b = {...a, x:a.x+.8, z:a.z+1.99*side, vx:30};
    E.collide({T,cars:[a,b]});
    check(!a.hit && !a.r && !b.r,'parallel pass caught on the side of a rival');
    Object.assign(b,{x:a.x,z:a.z+1.99*side,vx:a.vx});
    a.r=side;
    E.collide({T,cars:[a,b]});
    const after = E.CP.m*(a.vy**2+b.vy**2)+E.CP.Iz*(a.r**2+b.r**2);
    check(Math.abs(a.hit-2)<1e-6 && after<E.CP.Iz,'missed a rotating nose or added energy');
  }
  restart(); path(-3,-1); tick(0,0,-1);
  check(state.car.lapN===0 && !state.lap.started,'lap starts before the stripe');
  tick(0); tick(-1); tick(0);
  check(state.lap.n===1 && state.car.lapN===1,'reverse and recross creates a lap');
  restart(); path(-3,M);
  check(state.car.best>0 && state.lap.best>0 && state.writes.length>0 && state.lap.n===2,'clean lap rejected');
  tick(-1); tick(0);
  check(state.car.best > (M-1)*dt,'reverse and recross sets a two-tick best');
  restart(); path(-3,1); tick(1); path(2,M);
  const {best, bestSec} = state.lap;
  path(1,M-2); tick(M-2); tick(M-2); path(M-1,M);
  check(state.lap.last > best && state.lap.best === best && state.lap.bestSec[0] < bestSec[0] &&
    state.writes.at(-1).bestSec[0] === state.lap.bestSec[0], 'faster first sector lost on a slower lap');
  restart(); path(-3,3); E.snapshot(); tick(4); E.snapshot(); E.rewindStep();
  check(state.car.idx===3 && state.car.passT[M+4]===0,'first rewind leaves future times');
  path(4,M);
  check(!state.car.best && !state.lap.best && !state.writes.length,'rewound lap credited');
  path(1,M);
  check(state.car.best>0 && state.lap.best>0,'clean lap after rewind rejected');
  restart(); path(-3,0); state.race.laps=1; tick(Math.ceil(M/3)); tick(Math.ceil(2*M/3)); tick(-1); tick(0);
  check(!state.car.fin && !state.writes.length,'three jumps and a finish');
  restart(); state.race.gate={at:T.s[12],keep:1}; tick(13);
  check(state.car.crossedAt==null,'missed gate credited');
  E.respawn(); check(!state.lap.valid,'reset leaves sprint record eligible');
  // The player starts in slot four. A shared ghost must survive a crossing
  // of the lap line and keep the exact gate time between its 200 ms samples.
  restart();
  {
    const {race,car,lap}=state;
    Object.assign(car,E.gridSlot(T,3),{dist:-36});
    Object.assign(race,{start:0,place:1,field:'pro',gate:{at:T.s[1],keep:1}});
    race.trail=[E.ghostSample(T,race,car)];
    const share=()=>E.makeChallenge(code,7,'night',race,car,lap);
    for (let n=0;n<120;n++) tick(-9+Math.floor(n/12),4.5);
    E.snapshot(); tick(1,4.5,.75);
    const c=share(), hash='#'+code+'~'+c?.token;
    check(c?.ms===Math.round(1000*car.crossedAt) && c.samples.length===4 && c.field==='pro' &&
      c.section===7 && c.tod==='night' && E.readChallenge(hash)?.samples.at(-1).d>0,'lost a sprint challenge');
    check(!E.readChallenge(hash.slice(0,-1)) && !E.readChallenge(hash.replace('~','-storm~')),'damaged challenge accepted');
    const record={1:car.crossedAt,ghost:c.token};
    check(E.personalGhost(record,code,7,'pro',0)?.ms===c.ms &&
      !E.personalGhost(record,code,7,'pro',3),'personal ghost used the wrong finish');
    race.extra=3;
    check(c?.extra===0 && share()?.extra===3,'challenge lost its finish');
    E.snapshot(); E.rewindStep(); race.place=2;
    check(!share(),'rewound challenge shared');
    lap.rewound=false; E.respawn();
    check(!share(),'reset challenge shared');
  }
  const bend = T.K.findIndex((k,i) => i>0 && Math.abs(k)>1/220);
  if (bend>0) {
    // Put two cars level a quarter of the way through a curved segment.
    function progress(side) {
      const c=between(bend,.25,side);
      E.locate(T,c);
      return T.s[c.idx]+c.along;
    }
    check(Math.abs(progress(-3)-progress(3))<0.001,'level cars scored different distances in a bend');
    restart(); path(-3,bend-1); tick(bend,Math.sign(T.K[bend])*(E.W/2+1.5)); path(bend+1,M);
    check(!state.car.best && !state.writes.length,'inside cut credited');
  }
  restart();
  function keys(forward, stop) {
    E.keys.KeyW=forward; E.keys.KeyS=!forward;
    for(let n=0; n<8*240 && !stop(); n++) {
      if(n%2===0) E.readInput(dt*2);
      const before = state.car.idx;
      E.raceStep(state.race,E.input,dt);
      E.lapTick(dt,before);
    }
    check(stop(), 'keyboard failed to cross the stripe '+JSON.stringify([forward,state.car.dist,state.car.lat,state.car.vx,state.car.gear,T.GR[0]]));
  }
  keys(true,()=>state.car.dist>2);
  keys(false,()=>state.car.dist< -4);
  keys(true,()=>state.car.dist>2);
  check(state.lap.n===1 && !state.car.best,'W, S, W creates a lap');
  restart();
  Object.assign(state.car,{x:0,z:0,h:0,dist:0});
  const rival = (x,z,code,dist=x) => ({...state.car,x,z,dist,drv:{code}});
  const near = rival(-5.6,-2.2,'NEAR',T.len-5.6);
  state.race.cars.push(near,rival(0,-4,'FAR'),rival(-9,2,'BACK'));
  E.blindSpots();
  check(E.hud['#leftCar'].join() === 'NEAR,flank overlap' && E.hud['#rightCar'].join() === 'BACK,flank',
    'missed a nose alongside on a different lap');
  near.y+=5;
  state.race.cars.length=2;
  E.blindSpots();
  check(!E.hud['#leftCar'][0] && !E.hud['#rightCar'][0], 'kept a car on another deck or a cleared flank');
  function brakeInTraffic(offset, brk) {
    const {race, car:c}=E.setup(T,'club'), o=race.cars.at(-2);
    race.cars=[c,o];
    race.T={...T,VT:new Float32Array(M).fill(40)};
    Object.assign(c,{vx:32,assist:'eases'});
    // Follow the road at each grid slot, including on curved grids.
    Object.assign(o,{vx:18,lat:c.lat+offset});
    E.raceStep(race,{steer:0,thr:0,brk,aids:'full'},dt);
    return c.bp;
  }
  check(brakeInTraffic(0,1)>9*brakeInTraffic(3,1) && !brakeInTraffic(0,0),
    'eased a held brake behind a slower car or applied it without a press');
  function heldBrake(delta) {
    const {race,car:c}=E.setup(T), v=3.5*T.ds/0.3;
    Object.assign(c,{vx:v+delta,gear:4,bp:0.5,assist:'eases',along:0});
    const VT=new Float32Array(M).fill(v-1);
    VT[(c.idx+4)%M]=v+4;
    race.T={...T,VT};
    E.raceStep(race,{steer:0,thr:0,brk:1,aids:'full'},dt);
    return c.bp;
  }
  check(Math.abs(heldBrake(0.001)-heldBrake(-0.001))<0.001,
    'brake pressure jumped between road samples with the pedal held still');
  state=E.setup(T,'club');
  const other = state.race.cars.find(c=>c!==state.car);
  Object.assign(other,{dist:state.car.dist-20, vx:50, lat:0});
  const residue = ['ws','hit','brakeInput','bp','abs','slip','scrape','shiftT','understeer','wetFront','aq','aqR'];
  for (const k of residue) state.car[k]=1;
  E.respawn();
  check(Math.abs(state.car.lat)>2 && !residue.some(k=>state.car[k]),
    'reset into approaching traffic or kept a slide');
  E.wxInit(T,'storm',+code.slice(2));
  state=E.setup(T,'club');
  check(state.race.cars.every(c => c.wet === E.wheelContact(T,c).W), 'wrong water depth on the grid');
  E.snapshot();
  const rain=T.wx.W.slice(), grip=T.wg;
  function launch() {
    for(let i=0;i<600;i++) {
      E.raceStep(state.race,E.input,dt);
      if(i%2===1) E.snapshot();
    }
    return JSON.stringify(state.race.cars.map(c=>[c.dist,c.vx,c.vy,c.h,c.drv?.V[10]]));
  }
  const first=launch();
  while(E.rewindStep()) {}
  check(T.wx.t===0 && T.wx.W.every((v,i)=>v===rain[i]) && T.wg===grip,'rewind kept future rain or grip');
  check(launch()===first,'same keys after rewind diverged');
  restart();
  for(let i=0;i<M;i++) T.gap(T.X[i],T.Z[i],5,j=>{
    if(T.E[j]-T.E[i]<4 || Math.hypot(T.X[i]-T.X[j],T.Z[i]-T.Z[j])>=5) return false;
    decks++;
    for(const k of [i,j]) {
      place(k,0,-0.5); state.car.dist=T.s[k]-.5;
      E.respawn();
      const c=state.car, raw=T.s[c.idx]+c.along-(T.s[k]-.5), ds=raw-T.len*Math.round(raw/T.len);
      check(Math.abs(c.y-T.E[k]-E.ROAD_Y)<1 && Math.abs(ds)<6,'reset changed deck at '+k);
      check(ds<=1e-4,'reset gained distance at '+k);
    }
    return false;
  });
}
console.log({checks, failures, decks});
if (failures || !decks) process.exitCode=1;
