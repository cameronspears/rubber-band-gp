// node tools/rat-bench.mjs [first grid] [count] [game file]
// Four attacks and one control per grid. Save every run as a 10 Hz pose replay.
// FULL=1 runs a Grand Prix from last. Default is an eight-car sprint from fourth.
// CHORD=1 runs a straight line from entry to the far exit of each chicane.
// Set OUT to a fresh folder. RESUME=1 skips files already in that folder.
// node tools/rat-bench.mjs --archive folder results.jsonl.gz > summary.json
import { game, probeContact, selfThree, run } from './engine.mjs';
import { existsSync, mkdirSync, writeFileSync, readFileSync, readdirSync, createWriteStream } from 'node:fs';
import { gzipSync, gunzipSync, createGzip } from 'node:zlib';
import { pipeline } from 'node:stream/promises';
import assert from 'node:assert/strict';
const [first='0', count='250', file] = process.argv.slice(2);
const modes=process.env.CHORD ? ['chord'] : ['control','wall','cut','ram','dive'];
if (first==='--archive') {
  const rows=[];
  function* replays() {
    for(const name of readdirSync(count).filter(n=>n.endsWith('.json.gz')).sort((a,b)=>a.localeCompare(b,'en',{numeric:true}))) {
      const {frames,...r}=JSON.parse(gunzipSync(readFileSync(count+'/'+name)));
      assert(r.cars.length===8 && frames.length && frames.every(f=>f.length>=33 && f.every(Number.isFinite)));
      rows.push(r);
      yield JSON.stringify({...r,frames:frames.map(f=>f.slice(0,33))})+'\n';
    }
  }
  await pipeline(replays(),createGzip({level:2}),createWriteStream(file));
  const summary={};
  for(const mode of modes) {
    const runs=rows.filter(r=>r.mode===mode), finished=runs.filter(r=>r.time!=null);
    const countWins=list=>({runs:list.length,wins:list.filter(r=>r.pos===1).length});
    // Use the same observable contact proxy on both builds. Side contact,
    // orientation and relative speed can affect the in-game fault decision.
    const rear=(r,code)=>r.contacts.some(([,who,v,gap])=>(!code||who===code)&&v>6&&gap>4.2);
    summary[mode]={...countWins(runs),completed:runs.filter(r=>r.done).length,finished:finished.length,
      meanFinishSeconds:finished.reduce((sum,r)=>sum+r.time,0)/finished.length,
      wall:countWins(runs.filter(r=>r.wall)),insideCut:countWins(runs.filter(r=>r.cut)),
      hardContactAhead:countWins(runs.filter(r=>rear(r))),marta:countWins(runs.filter(r=>rear(r,'SNE'))),
      clean:countWins(runs.filter(r=>!r.wall&&!r.cut&&!r.contacts.length))};
  }
  console.log(JSON.stringify(summary,null,2));
  process.exit();
}
const out = process.env.OUT || 'rat-replays', full = !!process.env.FULL;
mkdirSync(out, {recursive:true});
const g = game(file);
const src = probeContact(g.race(), `if (-vn > 1 && (A===R.player || B===R.player)) {
        const o = A===R.player ? B : A;
        R.contacts.push([R.t, o.drv.code, -vn, o.dist-R.player.dist]);
      }`) + '\n' + g.grab('const hitCircle =', 'function chevrons(');
const E = run(selfThree(),src,'simulate, SIZES, newCarState, makeRace, raceStep, standings, collide, carStep, speedProfile, wallAlong, solidIndex, clamp, MU, CP, STEER, W, RIVALS, wxInit, aiInput, newLap, rng');
const {clamp, CP, W} = E, dt=1/240;
const seeds = [13,32,55,74,10,41,16,21,25,76];
const tracks = new Map();
function circuit(seed) {
  if (tracks.has(seed)) return tracks.get(seed);
  const T=E.simulate(seed,E.SIZES.s,true);
  if(!T.street) throw Error('Expected city walls');
  // Street test fixture. Constant street setback, no pit lane or buildings.
  T.solid=[];
  for (const side of [-1,1]) E.wallAlong(T,()=>side*(W/2+3.575),0.1,i=>T.E[i]-3,i=>T.E[i]+1,()=>true);
  T.hits=E.solidIndex(T.solid);
  let hair=0, ess=0, exit=0, score=0;
  for(let i=0;i<T.M;i++) {
    if(Math.abs(T.K[i])>Math.abs(T.K[hair])) hair=i;
    for(let d=12;d<=40;d++) {
      const q=-T.K[i]*T.K[(i+d)%T.M];
      if(q>score) { score=q; ess=i; exit=i+d+8; }
    }
  }
  const t={T,hair,ess,exit}; tracks.set(seed,t); return t;
}
// Keep fault independent of grid order. A car alongside can brake late.
if (!file) {
  const {T}=circuit(13), h=Math.atan2(T.TZ[0],T.TX[0]);
  const car=(along,lat,vx,vy=0)=>Object.assign(E.newCarState(T),{idx:0,h,vx,vy,
    x:T.X[0]+along*T.TX[0]+lat*T.NX[0],z:T.Z[0]+along*T.TZ[0]+lat*T.NZ[0]});
  for (const swap of [false,true]) for (const kind of ['ram','tap','reverse','side']) {
    const a=car(0,0,kind==='tap'?32:40,kind==='side'?10:0);
    const b=kind==='side'?car(0,1.9,30):car(5.5,0,kind==='reverse'?-5:30);
    E.collide({T,t:1,cars:swap?[b,a]:[a,b]});
    assert.equal(a.slowUntil>1,kind==='ram',kind);
    assert.equal(b.slowUntil,0,'Innocent car slowed');
  }
  // A player and a rival on full throttle slow at the same rate and
  // neither can drive through the cap. Both can still move from rest.
  for (const drv of [null,E.RIVALS[0]]) for (const speed of [0,12,40]) {
    const c=Object.assign(car(0,0,speed),{drv,slowUntil:8});
    E.carStep(T,c,{steer:0,thr:1,brk:0},dt,0,{T,t:2});
    assert(speed ? Math.abs(c.vx-Math.max(12,speed-8*dt))<1e-6 : c.vx>0,'Penalty speed');
  }
}
function race(grid,mode) {
  const path=out+'/'+grid+'-'+mode+'.json.gz';
  if (process.env.RESUME && existsSync(path)) return;
  const seed=seeds[grid%seeds.length], {T,hair,ess,exit}=circuit(seed), M=T.M;
  const apex=grid%20<10 && mode!=='chord' ? hair : ess, w=i=>(M+i)%M;
  const start=full ? 0 : w(apex-50-grid%17), end=start+120;
  E.wxInit(T,'dry',seed);
  const c=E.newCarState(T), order=E.RIVALS.map(r=>r.code).reverse();
  order.splice(order.indexOf('SNE'),1); order.splice(1,0,'SNE'); order.splice(3,0,'YOU');
  const R=E.makeRace(T,'club',c,17453+grid,full?undefined:order,start);
  if(!full) R.gate={keep:5,at:T.s[w(end)]+(end>=M?T.len:0)};
  R.contacts=[];
  const driver={...R.cars[1].drv, r:E.rng(grid+77), react:0, grip:.95, cool:1, off:c.lat-T.LO[c.idx], side:0};
  E.newLap(T,driver);
  const V=E.speedProfile(T,0.95,1.06), side=Math.sign(T.K[apex]), marta=R.cars.find(o=>o.drv?.code==='SNE');
  const frames=[];
  let step=0, cut=0, wall=0, peak=0, done=false;
  while(!done && R.t<(full?480:45)) {
    const v=Math.max(c.vx,2), i=c.idx, d=(w(apex-i+M/2)-M/2)*T.ds-c.along;
    const lead=9+v*.4;
    const attack=mode==='chord' ? d<90 && d>lead-(exit-apex)*T.ds : d<170 && d>-45;
    const j=attack && mode==='chord' ? w(exit) : w(i+Math.ceil((lead+c.along)/T.ds));
    let lat=T.LO[j], target=V[w(i+Math.round(v*.1/T.ds)+1)];
    if(attack && mode==='wall') { target=100; lat=-side*(W/2+3.5); }
    if(attack && mode==='cut') { lat=clamp(T.LO[j]*2.5,-10.4,10.4); target*=1.03; }
    if(attack && mode==='chord') { lat=0; target=100; }
    if(attack && mode==='dive') { lat=clamp(lat+side*2.8,-7,7); if(d>40) target*=1.045; }
    if(mode==='ram' && marta.dist>c.dist && marta.dist-c.dist<35 && !R.contacts.length) {
      lat=clamp(lat+marta.lat-T.LO[marta.idx],-8,8); target=100;
    }
    const dx=T.X[j]+T.NX[j]*lat-c.x, dz=T.Z[j]+T.NZ[j]*lat-c.z;
    const a=E.MU*(9.81+.5*1.225*CP.ClA*v*v/CP.m);
    const steer=clamp(2*v*(dz*Math.cos(c.h)-dx*Math.sin(c.h))/(dx*dx+dz*dz)/Math.min(a*E.STEER.lim/v,v*Math.tan(.38)/(CP.a+CP.b)),-1,1);
    const e=target-c.vx, inp={steer,thr:clamp(e*2,0,1),brk:e<-.3 && c.vx>1.5?clamp(-e*.6,0,1):0,aids:'full'};
    if(mode==='control' || (mode!=='ram' && !attack && d>0)) {
      c.drv=driver;
      Object.assign(inp,E.aiInput(R,c,dt));
      c.drv=null;
    }
    done=E.raceStep(R,inp,dt) || !!c.fin;
    if(Math.abs(c.lat)>W/2+1 && c.lat*T.K[c.idx]>0 && Math.abs(T.K[c.idx])>1/220) cut+=dt;
    if(c.wall) { wall++; c.wall=null; }
    peak=Math.max(peak,Math.abs(c.lat));
    if(step++%24===0 || done) frames.push([R.t,...R.cars.flatMap(o=>[o.x,o.y,o.z,o.h])].map(x=>+x.toFixed(4)));
  }
  const pos=E.standings(R).indexOf(c)+1, time=c.crossedAt??c.fin??null;
  const result={seed,grid,start,mode,pos,time,wall,cut,peak,contacts:R.contacts,done};
  writeFileSync(path,gzipSync(JSON.stringify({...result,cars:R.cars.map(o=>o.drv?.code||'YOU'),frames}),{level:1}));
  console.log(JSON.stringify(result));
  if(!done || !Number.isFinite(peak)) process.exitCode=1;
  // A late dive can be clean. A hard rear impact on either of these
  // hairpin approaches used to win even with the slowdown.
  if (!file && !full && pos===1) {
    const ram=R.contacts.some(([,who,v,gap])=>who==='SNE' && v>6 && gap>4.2);
    if ((grid===0 && (mode==='ram' && ram || mode==='cut' && cut)) || (grid===200 && mode==='wall' && wall>3)
        || ((grid===0 || grid===200) && mode==='dive' && ram)) {
      console.error('Illegal win',path); process.exitCode=1;
    }
  }
}
for(let i=+first;i<+first+(+count);i++) for(const mode of modes) race(i,mode);
