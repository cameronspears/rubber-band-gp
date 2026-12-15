// node tools/storm-drive.mjs [capture] — real browser, seeded Club field, P8, night, storm.
import { launch } from './chrome.mjs';
import { createServer } from 'node:http';
import { readFileSync, writeFileSync } from 'node:fs';
const capture=process.argv[2]==='capture', profile=process.argv[2]==='profile';
const server=createServer((req,res)=>{
  const path=new URL(req.url,'http://localhost').pathname;
  if(path!=='/' && !/^\/(lib|textures)\/[\w./-]+$/.test(path)) return res.writeHead(404).end();
  try {
    const data=readFileSync(path==='/' ? process.env.GAME || 'index.html' : '.'+path);
    res.setHeader('Content-Type',path==='/'?'text/html':path.endsWith('.js')?'application/javascript':'application/octet-stream');
    res.end(data);
  } catch { res.writeHead(404).end(); }
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
let browser;
try {
  browser=await launch({tag:'storm-',flags:['--window-size=1470,1010','--no-first-run','--no-default-browser-check','--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows',...(process.env.FB_FLAGS||'').split(' ').filter(Boolean)]});
  const {send,ev,until}=browser;
  await send('Emulation.setFocusEmulationEnabled',{enabled:true});
  await send("Page.enable");
  await send('Page.addScriptToEvaluateOnNewDocument',{source:`
    localStorage.setItem('rbgp-line','false');
    localStorage.setItem('rbgp-aids','"some"');
    localStorage.setItem('rbgp-tod','"night"');
  `});
  await send('Page.navigate',{url:'http://127.0.0.1:'+server.address().port+'/#s-25-storm'});
  await until("typeof phase!=='undefined' && phase==='pick'",40000);
  await ev("document.getElementById('dropBtn').click()");
  await until("phase==='track'",120000);
  await ev(`(()=>{
    const build=makeRace;
    makeRace=(t,f,p)=>build(t,f,p,seed);
    try { document.getElementById('raceBtn').click(); } finally { makeRace=build; }
  })()`);
  await until("phase==='countdown'",60000);
  const info=await ev(`({venue:track.venue,seed,weather,tod:TOD.name,showLine,aids,grid:race.cars.length,start:race.cars.indexOf(car)+1,viewport:[innerWidth,innerHeight,devicePixelRatio],gpu:(g=>g.getParameter(g.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL))(renderer.getContext())})`);
  console.log(info);
  if(info.grid!==8||info.start!==8||info.showLine||info.weather!=='storm'||info.tod!=='night'||info.venue!=='city') throw Error('Wrong scene');
  if(capture){
    // Pause only the animation clock at lights out. Real arrow events go through readInput.
    await ev(`(()=>{
      const raf=requestAnimationFrame;
      window.requestAnimationFrame=f=>raf(t=>{
        if(f===frame && phase==='racing') window.hold=true; else f(t);
      });
      const old=lapTick;
      window.impact=0;
      lapTick=(...args)=>{impact=Math.max(impact,car.hit||0);return old(...args)};
    })()`);
    await until('window.hold',30000);
    await ev(`(()=>{
      window.requestAnimationFrame=()=>0;
      carAcc=1e-7;
      const meter=document.createElement('b');
      meter.id='meters';
      meter.style='position:fixed;left:50%;bottom:6%;transform:translateX(-50%);padding:10px 20px;color:white;background:rgba(0,0,0,.78);z-index:999;font:600 19px monospace;white-space:pre';
      document.body.append(meter);
      window.advance=()=>{
        frame(last+1000/60);
        const slip=Math.atan2(car.vy-CP.b*car.r,Math.max(2.5,car.vx))*180/Math.PI;
        const buttons=['Left','Up','Down','Right'].map((a,i)=>keys['Arrow'+a]?'←↑↓→'[i]:'·').join(' ');
        meter.textContent=buttons+'   Rear slip '+slip.toFixed(1)+'°';
        return {t:race.t,d:car.dist,slip,speed:car.vx*3.6,lat:car.lat,impact,buttons,steer:car.steer};
      }
    })()`);
    const events=new Map(JSON.parse(readFileSync('evidence/keys.json')));
    let held='';
    const log=[];
    for(let n=0;n<906;n++){
      if(events.has(n)){
        const next=events.get(n);
        for(const [i,name] of ['Left','Up','Right','Down'].entries()){
          if(held.includes(name[0])===next.includes(name[0])) continue;
          const key='Arrow'+name;
          await send('Input.dispatchKeyEvent',{type:next.includes(name[0])?'rawKeyDown':'keyUp',key,code:key,windowsVirtualKeyCode:i+37});
        }
        held=next;
      }
      const row=await ev('advance()');log.push(row);
      if(n%60===0)console.log(n,row.d,row.slip,row.impact);
      if(n%2 && process.env.FRAMES){
        const shot=await send('Page.captureScreenshot',{format:'jpeg',quality:89,clip:{x:0,y:0,width:info.viewport[0],height:info.viewport[1],scale:1/info.viewport[2]}});
        writeFileSync(process.env.FRAMES+'/'+(n>>1)+'.jpg',Buffer.from(shot.result.data,'base64'));
      }
    }
    writeFileSync(process.env.LOG||'evidence/drive.json',JSON.stringify(log));
    if(log.at(-1).d<320 || log.at(-1).impact || Math.max(...log.map(f=>Math.abs(f.lat)))>8 || Math.max(...log.map(f=>f.slip))<5) throw Error('Slide recovery failed');
  }
  if(!capture){
    const sample=await ev(`new Promise(resolve=>{
      const d={...race.cars[2].drv,r:rng(142),cool:1,off:car.lat-track.LO[car.idx],side:0};
      newLap(track,d);
      const step=raceStep;
      raceStep=(r,i,dt)=>{ car.drv=d; try {return step(r,i,dt)} finally {car.drv=null} };
      const frames=[];
      function tick(t){
        if(phase==='racing'){
          frames.push([performance.now(),race.t,car.dist,post.rt.width,rainMesh.visible,spray.mesh.geometry.instanceCount,post.frame,renderer.getPixelRatio()]);
          if(car.dist>${profile?155:320}||race.t>20) return resolve(frames);
        }
        requestAnimationFrame(tick)
      }
      requestAnimationFrame(tick)
    })`);
    if(profile) {
      const bench=readFileSync(new URL('./frame-bench.mjs',import.meta.url),'utf8');
      const measure=bench.slice(bench.indexOf('function measurePasses('),bench.indexOf('// Install before navigation'));
      console.log(await ev('('+measure+')(false,false)'));
    }
    if(process.env.LOG) writeFileSync(process.env.LOG,JSON.stringify(sample));
    for(const a of [sample,sample.filter(f=>f[2]>=80&&f[2]<=280)]){
      if(a.length<2) throw Error('Turn one missed');
      const ms=a.slice(1).map((f,i)=>f[0]-a[i][0]).sort((a,b)=>a-b);
      console.log({frames:ms.length,fps:1000*ms.length/(a.at(-1)[0]-a[0][0]),p95:ms[Math.floor(ms.length*.95)],underBudget:ms.filter(t=>t<=1000/120).length,rain:a.filter(f=>f[4]).length,spray:Math.max(...a.map(f=>f[5])),width:[...new Set(a.map(f=>f[3]))],output:[...new Set(a.map(f=>f[7]))]});
    }
  }
} finally { await browser?.close(); server.close(); }
