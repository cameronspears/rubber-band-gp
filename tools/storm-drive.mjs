// node tools/storm-drive.mjs [capture] — real browser, seeded Club field, P8, night, storm.
import { launch } from './chrome.mjs';
import { createServer } from 'node:http';
import { readFileSync, writeFileSync } from 'node:fs';
// Add CLIP=1 to MATCH for a 30 fps corner replay and the poses of all eight cars.
// MATCH=/path/prefix saves four fixed-clock PNGs. LOG=/path/file.json captures
// live intervals only. Rows contain draw return time, race time, metres, scene width,
// visible rain, spray count, render number, output scale, rAF stamp, callback
// age and grid size. The renderer runs just before each live sample.
// node tools/storm-drive.mjs grid <file.png> renders the menu photograph.
// WEBGPU=1 requires a hardware WebGPU finish and fails on fallback.
// NATIVE=1 blocks WebGL contexts and checks every native submission.
const native=process.env.NATIVE==='1';
const webgpu=process.env.WEBGPU==='1';
if(native && webgpu) throw Error('Choose one renderer');
const grid=process.argv[2]==='grid', match=process.env.MATCH;
// MATCH=/path/prefix node tools/storm-drive.mjs replay [night|day|sunset]
// Exercise Watch Replay itself, including the handoff from the opening shot.
const replayCheck=process.argv[2]==='replay';
// Use day or sunset for a live dry run. The default remains the city storm.
const hour=replayCheck ? process.argv[3] || 'night' : ['day','sunset'].includes(process.argv[2]) ? process.argv[2] : 'night';
if(replayCheck && (!match || !['night','day','sunset'].includes(hour))) throw Error('Choose a MATCH prefix and night, day or sunset');
const wet=hour==='night', course=wet?'s-25-storm':hour==='day'?'s-25':'m-204';
if(grid && !process.argv[3]) throw Error('Choose a PNG output path');
// LAP=1 extends a live log or fixed-clock comparison to the finish line.
const lap=process.env.LAP==='1';
const capture=process.argv[2]==='capture', profile=process.argv[2]==='profile';
const server=createServer((req,res)=>{
  const path=new URL(req.url,'http://localhost').pathname;
  if(path!=='/' && !/^\/(lib|textures|fonts)\/[\w./-]+$/.test(path)) return res.writeHead(404).end();
  try {
    const data=readFileSync(path==='/' ? process.env.GAME || 'index.html' : '.'+path);
    res.setHeader('Content-Type',path==='/'?'text/html':path.endsWith('.woff2')?'font/woff2':path.endsWith('.js')?'application/javascript':'application/octet-stream');
    res.end(data);
  } catch { res.writeHead(404).end(); }
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
let browser;
try {
  const errors=[];
  function onEvent(m){
    if(m.params?.type==='error'||m.method==='Runtime.exceptionThrown')
      errors.push(JSON.stringify(m.params).slice(0,900));
  }
  browser=await launch({tag:'storm-',onEvent,flags:['--headless=new','--enable-gpu','--window-size=1470,1010','--no-first-run','--no-default-browser-check','--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows',...(process.env.FB_FLAGS||'').split(' ').filter(Boolean)]});
  const {send,ev}=browser;
  const until=(expr,ms)=>browser.until(native?'(()=>{if(typeof renderer!=="undefined" && renderer.failure)throw Error(renderer.failure);return '+expr+'})()':expr,ms);
  await send('Runtime.enable');
  await send('Emulation.setFocusEmulationEnabled',{enabled:true});
  await send("Page.enable");
  if(!grid){
    await send('Emulation.setDeviceMetricsOverride',{width:1470,height:836,deviceScaleFactor:2,mobile:false});
  }
  if(grid){
    await send('Emulation.setDeviceMetricsOverride',{width:3840,height:2160,deviceScaleFactor:1,mobile:false});
    await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
  }
  await send('Page.addScriptToEvaluateOnNewDocument',{source:`
    if (${native}) {
      window.glAttempts=0;
      for (const proto of [HTMLCanvasElement.prototype,OffscreenCanvas.prototype]){
        const get=proto.getContext;
        proto.getContext=function(kind,...args){
          if(kind.includes('webgl')) { glAttempts++;throw Error('WebGL forbidden'); }
          return get.call(this,kind,...args);
        };
      }
    }
    if (${!!match||grid}) {let seed=123456; Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);}
    localStorage.setItem('rbgp-line','false');
    localStorage.setItem('rbgp-aids','"some"');
    localStorage.setItem('rbgp-tod','"${hour}"');
  `});
  await send('Page.navigate',{url:'http://127.0.0.1:'+server.address().port+(native?'/?native#':webgpu?'/?webgpu#':'/#')+course});
  await until("typeof phase!=='undefined' && phase==='pick'",40000);
  if(native) await ev('renderer.ready.then(()=>true)');
  await ev("document.getElementById('dropBtn').click()");
  await until("phase==='track'",120000);
  await ev(`(()=>{
    const build=makeRace;
    makeRace=(t,f,p)=>build(t,f,p,seed);
    try { document.getElementById('raceBtn').click(); } finally { makeRace=build; }
  })()`);
  await until("phase==='countdown'",60000);
  const info=await ev(`({venue:track.venue,seed,weather,tod:TOD.name,showLine,aids,grid:race.cars.length,start:race.cars.indexOf(car)+1,viewport:[innerWidth,innerHeight,devicePixelRatio],gpu:window.glAttempts===0?renderer.adapter:(g=>g.getParameter(g.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL))(renderer.getContext())})`);
  console.log(info);
  if(webgpu){
    if(!await ev('!!raceGPU')) throw Error('WebGPU unavailable '+errors.join(' '));
    console.log('WebGPU',await ev('raceGPU.adapter'));
  }
  if(info.grid!==8||info.start!==8||info.showLine||info.weather!==(wet?'storm':'dry')||info.tod!==hour||info.venue!==(hour==='sunset'?'parkland':'city')) throw Error('Wrong scene');
  if(grid){
    // Freeze the grid, then let the real reflections and temporal filter settle.
    await ev('window.requestAnimationFrame=()=>0;true');
    await new Promise(resolve=>setTimeout(resolve,600));
    const png=await ev(`(()=>{
      if(SKYV.job) skyTick(Infinity);
      SKYV.u.uSkyFade.value=1;
      gov.min=gov.max=gov.pr=1;
      resize();
      const m=carMesh.userData.body.matrixWorld;
      const at=(x,y,z)=>new THREE.Vector3(x,y,z).applyMatrix4(m);
      cam.up.set(0,1,0);
      cam.position.copy(at(7.4,.73,-3.4));
      camLook.copy(at(0,.6,0));
      cam.lookAt(camLook);
      cam.fov=31;
      cam.updateProjectionMatrix();
      cam.rotateY(Math.atan(.45/cam.projectionMatrix.elements[0]));
      cam.updateMatrixWorld(true);
      post.lens={f:.043,N:2.2,s:7.3};
      post.blur=false;
      weatherLook(.5);
      post.mat.uniforms.exposure.value*=2.9;
      post.cut=post.taaReset=true;
      for(let i=0;i<24;i++) drawFrame();
      if(post.rt.width!==3840 || post.rt.height!==2160 || renderer.getContext().isContextLost())
        throw Error('Could not draw the full 4K frame');
      return renderer.domElement.toDataURL('image/png').split(',')[1];
    })()`);
    writeFileSync(process.argv[3],Buffer.from(png,'base64'));
  } else if(capture){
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
  if(!capture && !grid){
    await ev(`(()=>{
      const d={...race.cars[2].drv,r:rng(142),cool:1,off:car.lat-track.LO[car.idx],side:0};
      newLap(track,d);
      const step=raceStep;
      raceStep=(r,i,dt)=>{ car.drv=d; try {return step(r,i,dt)} finally {car.drv=null} };
    })()`);
    if (match) {
      // Only visual comparisons use a fixed render clock. Never collect timing here.
      await ev(`(()=>{
        const raf=requestAnimationFrame;
        window.requestAnimationFrame=f=>raf(t=>{
          if(f===frame && phase==='racing') window.hold=true; else f(t);
        });
      })()`);
      await until('window.hold',40000);
      await ev(`(()=>{
        window.requestAnimationFrame=()=>0;
        // Give spray its own random stream so shader compilation, audio and
        // object creation cannot move the particles between renderer builds.
        const sprayDraw=sprayStep, droplets=rng(25);
        sprayStep=dt=>{
          const saved=Math.random;
          Math.random=droplets;
          try {sprayDraw(dt)} finally {Math.random=saved}
        };
        Math.random=rng(25);
        gov.pr=gov.min; gov.hz=120; gov.hold=Infinity; resize();
        last=0; worldTime.value=0; post.frame=0; carAcc=1e-7;
        window.raceView=()=>{
          if(!${webgpu}) return canvas;
          if(!raceGPU || raceGPU.view.hidden) throw Error("WebGPU inactive");
          return raceGPU.view;
        };
        window.toDistance=metres=>{
          for(let i=0;i<2500 && car.dist<metres;i++) frame(last+1000/120);
          if(car.dist<metres||rainMesh.visible!==${wet}||race.cars.length!==8) throw Error('Missed scene');
          return [car.dist,post.frame,post.rt.width,canvas.width,spray.mesh.geometry.instanceCount,raceView().toDataURL()];
        }
      })()`);
      if(replayCheck){
        await ev(`(()=>{
          toDistance(218);
          window.raceState=()=>JSON.stringify(race.cars.map(c=>REC_KEYS.map(k=>c[k])));
          window.finishState=raceState();
          startReplay();
        })()`);
        const shots=[];
        for(let i=0;i<180;i++){
          const [state,jpeg]=await ev(`(()=>{
            for(let j=0;j<4;j++) frame(last+1000/120);
            if(phase!=='replay'||!Number.isFinite(cam.position.x)||race.cars.length!==8) throw Error('Replay failed');
            return [[replay.t,TV.shot.kind,car.wet,spray.mesh.geometry.instanceCount,rainMesh.visible],
              raceView().toDataURL('image/jpeg',.97)];
          })()`);
          shots.push(state);
          writeFileSync(match+'-'+i+'.jpg',Buffer.from(jpeg.split(',')[1],'base64'));
        }
        if(!await ev('(()=>{endReplay();return phase==="results" && finishState===raceState()})()')) throw Error('Replay changed race state');
        if(shots[0][1]!=='lead'||!shots.every(row=>row[4]===wet)||
           shots.some(row=>row[2]>0 && row[3]>0)!==wet) throw Error('Incorrect replay camera or weather');
        writeFileSync(match+'-shots.json',JSON.stringify(shots));
      } else if(lap){
        // Evenly spaced samples along the lap, plus close trackside views.
        // Save the exact car poses to verify the comparison, never for timings.
        const route=await ev(`(()=>{
          window.inspectTrack=(fraction,side)=>{
            for(let j=0;j<1200 && car.dist<track.len*fraction;j++) frame(last+1000/30);
            if(car.dist<track.len*fraction || race.cars.length!==8) throw Error('Missed lap sample');
            const pose=[car.dist,car.vx,car.idx,...race.cars.map(c=>[c.x,c.z,c.h])];
            const view=raceView().toDataURL('image/jpeg',.96);
            if(!side) return [pose,view];
            const pos=cam.position.clone(),rot=cam.quaternion.clone(),fov=cam.fov;
            const t=track,i=(car.idx+Math.round(10/t.ds))%t.M;
            const edge=(i,x,h)=>new THREE.Vector3(t.X[i]+x*t.NX[i],t.E[i]+h,t.Z[i]+x*t.NZ[i]);
            const j=(i+Math.round(9/t.ds))%t.M;
            cam.position.copy(edge(i,side*4.7,1.15));
            cam.lookAt(edge(j,side*9.3,1.05));
            cam.fov=47;cam.updateProjectionMatrix();cam.updateMatrixWorld(true);
            post.cut=post.taaReset=true;post.blur=false;
            for(let k=0;k<8;k++)drawFrame();
            const detail=raceView().toDataURL('image/jpeg',.96);
            cam.position.copy(pos);cam.quaternion.copy(rot);cam.fov=fov;
            cam.updateProjectionMatrix();cam.updateMatrixWorld(true);post.cut=post.taaReset=true;
            return [pose,view,detail];
          };
          return {length:track.len,turns:track.turns,views:[]};
        })()`);
        for(let i=0;i<=40;i++){
          const side=i%2 ? 0 : i%4 ? -1 : 1;
          const [pose,view,detail]=await ev('inspectTrack('+(i/40)+','+side+')');
          route.views.push(pose);
          writeFileSync(match+'-lap-'+i+'.jpg',Buffer.from(view.split(',')[1],'base64'));
          if(detail)writeFileSync(match+'-edge-'+i+'.jpg',Buffer.from(detail.split(',')[1],'base64'));
        }
        writeFileSync(match+'-course.json',JSON.stringify(route));
        console.log('Lap',route.length,route.turns,route.views.length);
      } else if(process.env.CLIP){
        await ev('toDistance(80)[0]');
        const poses=[];
        for(let i=0;i<600;i++){
          const [state,jpeg]=await ev(`(()=>{
            for(let j=0;j<4;j++) frame(last+1000/120);
            if(rainMesh.visible!==${wet} || !!spray.mesh.geometry.instanceCount!==${wet} || race.cars.length!==8)
              throw Error('Incorrect weather or missing car');
            return [[race.t,car.dist,...race.cars.map(c=>[c.x,c.y,c.z,c.h,c.vx,c.vy])],
              raceView().toDataURL('image/jpeg',.96)];
          })()`);
          poses.push(state);
          writeFileSync(match+'-'+i+'.jpg',Buffer.from(jpeg.split(',')[1],'base64'));
          if(state[1]>=280) break;
        }
        if(poses.at(-1)[1]<280) throw Error('Replay ended early');
        writeFileSync(match+'-poses.json',JSON.stringify(poses));
        console.log('Replay frames',poses.length);
      } else for (const metres of [0,105,180,260]) {
        const state=await ev('toDistance('+metres+')');
        const data=state.pop();
        console.log(metres, state);
        writeFileSync(match+'-'+metres+'.png',Buffer.from(data.split(',')[1],'base64'));
      }
    }
  }
  if(!capture && !match && !grid){
    const sample=await ev(`new Promise((resolve,reject)=>{
      const frames=[];
      // Time the game directly. A second animation loop keeps running when
      // WebGPU waits and can sample the next browser tick instead of this draw.
      const draw=drawFrame;
      drawFrame=()=>{
        try { draw(); }
        catch(error) { drawFrame=draw; reject(error); throw error; }
        const now=performance.now();
        if(${native} && renderer.failure){drawFrame=draw;return reject(Error(renderer.failure));}
        if(phase==='racing' && post.frame!==frames.at(-1)?.[6]){
          frames.push([now,race.t,car.dist,post.rt.width,rainMesh.visible,spray.mesh.geometry.instanceCount,post.frame,renderer.getPixelRatio(),last,now-last,race.cars.length${native?",renderer.frames":webgpu?",raceGPU?.frames":""}]);
          if(car.dist>=${lap?'track.len':profile?155:320}||race.t>${lap?240:20}) { drawFrame=draw; resolve(frames); }
        }
      };
    })`);
    if((webgpu || native) && sample.some((f,i)=>!f[11] || (i && f[11]!==sample[i-1][11]+1))) throw Error('WebGPU dropped a frame '+errors.join(' '));
    if(lap && sample.at(-1)[2]<await ev('track.len')) throw Error('Lap not complete');
    if(profile) {
      const bench=readFileSync(new URL('./frame-bench.mjs',import.meta.url),'utf8');
      const measure=bench.slice(bench.indexOf('function measurePasses('),bench.indexOf('// Install before navigation'));
      console.log(await ev('('+measure+')(false,false)'));
    }
    if(process.env.LOG) writeFileSync(process.env.LOG,JSON.stringify(sample));
    for(const a of [sample,sample.filter(f=>f[2]>=80&&f[2]<=280)]){
      if(a.length<2) throw Error('Turn one missed');
      const ms=a.slice(1).map((f,i)=>f[0]-a[i][0]).sort((a,b)=>a-b);
      const quantile=p=>+ms[Math.ceil(ms.length*p)-1].toFixed(3);
      if(a.some((f,i)=>i && f[6]!==a[i-1][6]+1)) throw Error('Missed rendered frame');
      const misses=ms.filter(t=>t>1000/120).length;
      if(a.some(f=>f[10]!==8)||a.some(f=>f[4]!==wet)||a.some(f=>f[5]>0)!==wet) throw Error('Missing grid, rain or spray');
      console.log({frames:ms.length,misses,p50:quantile(.5),p95:quantile(.95),p99:quantile(.99),worst:quantile(1),rain:a.filter(f=>f[4]).length,spray:Math.max(...a.map(f=>f[5])),width:[...new Set(a.map(f=>f[3]))],output:[...new Set(a.map(f=>f[7]))]});
    }
  }
  if(native){
    const status=await ev('({glAttempts,frames:renderer.frames,adapter:renderer.adapter,stats:renderer.stats})');
    console.log(status);
    if(status.glAttempts || !status.frames)throw Error('Not a native run');
  }
  if(errors.length) throw Error(errors.join('\n'));
} finally { await browser?.close(); server.close(); }
