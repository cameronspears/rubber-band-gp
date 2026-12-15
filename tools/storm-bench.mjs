// node tools/storm-bench.mjs first count stride [output] or no arguments to replay regressions.
// node tools/storm-bench.mjs --collect evidence/storm/*.jsonl evidence/layouts*.jsonl
// Run the raw drop even if it would have been rejected. Check the menu path separately on regressions.
// FIRST_ONLY=1 requires a clean opener. Otherwise keep racing and log the first incidents.
// REPLAY=file.jsonl.gz saves 10 Hz poses. BASELINE=1 uses the frozen pre-fix build.
import { game, run, selfThree } from './engine.mjs';
import { appendFileSync, existsSync, readFileSync, writeFileSync, createWriteStream } from 'node:fs';
import { once } from 'node:events';
import { createHash } from 'node:crypto';
import { createGzip, gunzipSync } from 'node:zlib';
const { REPLAY, BASELINE, GAME } = process.env;
const firstOnly = BASELINE || process.env.FIRST_ONLY;
const code = (BASELINE ? game(null,()=>gunzipSync(readFileSync('evidence/before.html.gz')).toString()) : game(GAME)).race();
const E = run(selfThree(), code, 'rng, prepareBand, racingLine, simulate, trackOK, wxInit, newCarState, makeRace, raceStep, SIZES, W');
const version = createHash('sha256').update(code).digest('hex').slice(0,12);
const [first,count='1',stride='1',file] = process.argv.slice(2);
const output=first==='--seeds'?null:file;
const saved = new URL('./storm-seeds.json',import.meta.url);
// A single collector merges failures from parallel logs without racing their writers.
if(first==='--collect'){
  const regressions=new Set(JSON.parse(readFileSync(saved)));
  for(const name of process.argv.slice(3)){
    for(const line of readFileSync(name,'utf8').trim().split('\n').filter(Boolean)){
      const r=JSON.parse(line);
      if(r.failure || r.refit || r.errors?.length || r.lap>1) regressions.add(r.seed);
    }
  }
  writeFileSync(saved,JSON.stringify([...regressions].sort((a,b)=>a-b))+'\n');
  process.exit();
}
const cases = first==='--seeds' ? process.argv.slice(3).map(Number) : first ? Array.from({length:+count},(_,i)=>+first+i*+stride) : JSON.parse(readFileSync(saved));
if(!cases.length || cases.some(n=>!Number.isInteger(n)||n<1||n>999999)) throw Error('Expected seeds 1–999999');
const archive = REPLAY && createGzip({level:2});
if(archive) archive.pipe(createWriteStream(REPLAY,{flags:'wx'}));
const completed=new Set();
if(output && existsSync(output)){
  for(const line of readFileSync(output,'utf8').trim().split('\n').filter(Boolean)){
    const row=JSON.parse(line);
    if(row.version!==version) throw Error('Use a new log for a changed engine');
    completed.add(row.seed);
    if(row.failure) process.exitCode=1;
  }
}
function test(seed,frames) {
  const T = E.simulate(seed,E.SIZES.s);
  const hash = createHash('sha256');
  for (const a of [T.X,T.Z,T.E,T.LO,T.VT]) hash.update(Float64Array.from(a));
  const meta = {seed,version,track:hash.digest('hex').slice(0,16),bridges:T.bridges,turns:T.turns,venue:T.venue};
  if (!E.trackOK(T)) meta.failure='unsafe drop';
  if((!first || first==='--seeds') && !BASELINE){
    const P=E.prepareBand(seed,E.SIZES.s);
    E.racingLine(P.T);
    if(P.seed!==seed) meta.failure='rerolled';
    else if(['X','Z','E','LO','VT'].some(k=>T[k].length!==P.T[k].length || T[k].some((x,i)=>x!==P.T[k][i]))) meta.failure='nondeterministic';
  }
  E.wxInit(T,'storm',seed);
  const p=E.newCarState(T);
  p.drv={talent:3,cool:1,pct:3,grip:0.9,react:0.23,off:0,side:0,r:E.rng(seed+7)};
  const R=E.makeRace(T,'club',p,seed);
  const bad=Array(8).fill(null), starts=Array(8).fill(0);
  // If the entire field spoils lap one, keep both the incidents and the running
  // race. A later clean lap counts only after two consecutive stripe crossings.
  const laps=Array(8).fill(0);
  if(REPLAY) Object.assign(frames,{seed,mode:'storm',grid:seed,cars:R.cars.map(c=>c.drv.code||'YOU'),road:Array.from(T.X,(x,i)=>[x,T.E[i],T.Z[i]]),frames:[],bad});
  const sample=()=>frames.frames.push([R.t,...R.cars.flatMap(c=>[c.x,c.y,c.z,c.h].map(v=>+v.toFixed(3)))]);
  if(REPLAY) sample();
  for(let tick=0;tick<240*420;tick++){
    E.raceStep(R,null,1/240);
    for(let i=0;i<8;i++){
      const c=R.cars[i];
      if(!Number.isFinite(c.dist+c.vx+c.y)) throw Error('nonfinite '+i+' at '+tick);
      if(!bad[i] && (c.hit || Math.abs(c.lat)>E.W/2 || c.vx < -1))
        bad[i]=[tick,c.hit?'impact':c.vx<0?'reverse':'off'];
      if(c.lapN>laps[i] && c.dist>=(c.lapN-1)*T.len){
        laps[i]=c.lapN;
        if(!bad[i] && c.lapN>=2 && c.best>0){
          if(REPLAY) sample();
          return {...meta,tick,clean:i,time:+(c.lapN===2?c.best:R.t-starts[i]).toFixed(3),lap:c.lapN-1};
        }
        if(c.lapN===2 && bad[i]) (meta.opening ??= Array(8).fill(null))[i]=bad[i];
        if(c.lapN>=2 && !firstOnly){
          bad[i]=c.slowUntil>R.t || Math.abs(c.lat)>E.W/2 ? [tick,'invalid start'] : null;
          c.hit=0; starts[i]=R.t;
        }
      }
    }
    if(REPLAY && (tick%24===23 || (firstOnly && bad.every(Boolean)))) sample();
    if(bad.every(Boolean) && firstOnly) break;
    if(R.flag && R.cars.every(c=>c.fin)) break;
  }
  return {...meta,failure:meta.failure || 'no clean lap',bad};
}
for(const seed of cases){
  if(completed.has(seed)) continue;
  const frames={};
  let result;
  try { result=test(seed,frames); } catch(e){ result={seed,version,failure:e.message}; }
  if(result.lap>1 && result.opening) frames.bad=result.opening;
  if(archive && !archive.write(JSON.stringify({...frames,...result})+'\n')) await once(archive,'drain');
  if(output) appendFileSync(output,JSON.stringify(result)+'\n');
  else console.log(result);
  if(result.failure) process.exitCode=1;
}
if(archive) archive.end();
