// node tools/integrity-bench.mjs [index.html] [m-204 l-53 ...]
// Inject paths into the game's timing, collision order, rewind and reset code.
// One sample per tick stresses boundaries. These paths don't measure car speed.
import { game, run, selfThree } from './engine.mjs';
const g = game(process.argv[2]);
const E = run(selfThree(), [
  g.race(), g.grab('function readInput(', 'for (const [id, dir]'), g.grab('function respawn()', '// ---------- Timing'),
  g.grab('function lapTick(', 'const WINS ='), g.grab('let hist = [];', '// ---------- Main loop'),
  `let track, lap, car, race, skidLast, writes, kbSteer=0, kbClutch=0, shiftQ;
   const keys={}, input={aids:'full',shift:0}, pad={steer:0,thr:0,brk:0}, touchIn={}, gearbox='auto';
   const $ = () => ({}), flash = () => {}, fitGearbox = () => {}, setSector = () => {}, fmt = String;
   const lapKey = () => 'test', gapOf = t => t, store = {get: () => null}, keep = o => writes.push(o);
   const drive = carStep;
   carStep = (T,c,input,dt) => input.place ? input.place(c) : drive(T,c,input,dt);
   function setup(T,field='solo') {
     track = T; hist = []; writes = []; car = newCarState(T); race = makeRace(T,field,car,17);
     lap = { n:0, started:false, t:0, valid:true, secIdx:0, sectors:[null,null,null], bestSec:[null,null,null], curAt:new Float32Array(T.M) };
     return {car, race, lap, writes};
   }`
].join('\n'), 'simulate, SIZES, setup, locate, raceStep, lapTick, respawn, snapshot, rewindStep, ROAD_Y, W, readInput, keys, input, wxInit');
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
  function tick(...p) {
    const before = state.car.idx;
    E.raceStep(state.race, {place:() => place(...p)},dt);
    E.lapTick(dt,before);
  }
  function path(a,b) { for (let i=a; i<=b; i++) tick(i); }
  restart(); path(-3,-1); tick(0,0,-1);
  check(state.car.lapN===0 && !state.lap.started,'lap starts before the stripe');
  tick(0); tick(-1); tick(0);
  check(state.lap.n===1 && state.car.lapN===1,'reverse and recross creates a lap');
  restart(); path(-3,M);
  check(state.car.best>0 && state.lap.best>0 && state.writes.length>0 && state.lap.n===2,'clean lap rejected');
  tick(-1); tick(0);
  check(state.car.best > (M-1)*dt,'reverse and recross sets a two-tick best');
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
  const bend = T.K.findIndex((k,i) => i>0 && Math.abs(k)>1/220);
  if (bend>0) {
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
  E.wxInit(T,'storm',+code.slice(2));
  state=E.setup(T,'club');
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
