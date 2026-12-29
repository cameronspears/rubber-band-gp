// node tools/storm-drive.mjs [capture] — real browser, seeded Club field, P8, night, storm.
import { launch } from './chrome.mjs';
import { createServer } from 'node:http';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
// Add CLIP=1 to MATCH for a 30 fps replay or CLIP=60 for 60 fps.
// Both record all eight cars at the same simulation times. LAP=1 records the full lap.
// MATCH=/path/prefix saves four fixed-clock PNGs. LOG=/path/file.json captures
// live intervals only. Rows contain draw return time, race time, metres, scene width,
// visible rain, spray count, render number, output scale, rAF stamp, callback
// age and grid size. The renderer runs just before each live sample.
// node tools/storm-drive.mjs grid <file.png> renders the menu photograph.
// NATIVE=1 (also WEBGPU=1) blocks WebGL and checks every native submission.
// node tools/storm-drive.mjs mobile checks automatic WebGPU lighting on a touch screen.
// Other runs without either flag explicitly use WebGL.
// With NATIVE=1, GPU_LOG=file.json records every pass from 80 to 280 metres.
// Example, run again with night to compare the same corner in the storm.
// NATIVE=1 GPU_LOG=dry.gpu PRESENT_LOG=dry.present LOG=dry.json node tools/storm-drive.mjs day
// Times are in ms relative to the first GPU command. Passes can overlap.
// PRESENT_LOG=file.json records Chrome's handoffs to Core Animation on macOS.
// Native runs also check surface scheduling. These timestamps don't identify
// individual images or measure panel scanout. Compare against GPU_LOG.
const mobile=process.argv[2]==='mobile';
const native=mobile||process.env.NATIVE==='1'||process.env.WEBGPU==='1';
const gpuLog=process.env.GPU_LOG;
const presentLog=process.env.PRESENT_LOG;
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
if(gpuLog && (!native||match||grid||capture||profile||lap))throw Error('GPU_LOG needs a live native corner run');
if(presentLog && (match||grid||capture||profile||lap))throw Error('PRESENT_LOG needs a live corner run');

function frameTimes(ms){
  ms.sort((a,b)=>a-b);
  const percentile=p=>+ms[Math.ceil(p*ms.length)-1].toFixed(3);
  return {frames:ms.length,misses:ms.filter(t=>t>1000/120).length,p50:percentile(.5),
    p95:percentile(.95),p99:percentile(.99),worst:percentile(1)};
}
function intervals(stamps){
  return frameTimes(stamps.slice(1).map((t,i)=>t-stamps[i]));
}
// A rolling second starts just after a handoff and includes its right edge.
// Count only complete windows, never the gap between runs.
function slowestSecond(stamps){
  let low=Infinity, end=0;
  for(let start=0;stamps[start]+1000<=stamps.at(-1);start++){
    while(end+1<stamps.length && stamps[end+1]-stamps[start]<=1000)end++;
    low=Math.min(low,end-start);
  }
  return Number.isFinite(low)?low:null;
}

// A HUD repaint can reach Core Animation without a new race image. Match
// each commit to the last WebGPU surface scheduled on its GPU thread. Start
// before the first marker because a frame may already be in flight there.
function screenHandoffs(events,start,end){
  const ready=new Map(),handoffs=[],surfaces=[],repeats=[];
  for(const {ts,tid,pid,name} of events.sort((a,b)=>a.ts-b.ts)){
    if(ts>end)break;
    const thread=pid+'/'+tid,time=(ts-start)/1000;
    if(name!=='CommitPresentedFrameToCA'){
      ready.set(thread,time);
      continue;
    }
    if(ts>=start){
      if(native && !ready.has(thread))repeats.push(time);
      else{
        handoffs.push(time);
        if(native)surfaces.push(ready.get(thread));
      }
    }
    ready.delete(thread);
  }
  if(handoffs.length<2)throw Error('Missing macOS frame or surface markers');
  return {handoffs,surfaces,repeats};
}

// Inject only into the test page. Keep query results on the device until the
// car has cleared the corner. Awaiting readback in the race serializes frames.
function measureGPU(){
  const request=GPUAdapter.prototype.requestDevice;
  GPUAdapter.prototype.requestDevice=async function(options={}){
    const requiredFeatures=[...options.requiredFeatures||[],'timestamp-query'];
    const device=await request.call(this,{...options,requiredFeatures});
    const rows=[],stride=512;
    const querySet=device.createQuerySet({type:'timestamp',count:stride/8});
    const results=device.createBuffer({size:4096*stride,usage:GPUBufferUsage.QUERY_RESOLVE|GPUBufferUsage.COPY_SRC});
    const create=device.createCommandEncoder.bind(device);
    // One draw can use separate encoders for lighting, the circuit and
    // the film. Resolve the whole draw once, when it reaches the canvas.
    let row, screen=false, buffers=0;
    const createBuffer=device.createBuffer.bind(device);
    device.createBuffer=desc=>{
      if(typeof phase!=='undefined' && phase==='racing' && car.dist>=80 && car.dist<=280)buffers++;
      return createBuffer(desc);
    };
    const canvas=GPUCanvasContext.prototype, texture=canvas.getCurrentTexture;
    canvas.getCurrentTexture=function(){
      if(row)screen=true;
      return texture.call(this);
    };
    device.createCommandEncoder=options=>{
      const encoder=create(options);
      if(phase!=='racing'||car.dist<80||car.dist>280)return encoder;
      const first=rows.length*stride;
      const id=renderer.frames+1;
      if(row && row.frame!==id)throw Error('Missing final encoder '+row.frame);
      row??={frame:id,metres:car.dist,count:0,ends:[],labels:[]};
      row.labels.push(options?.label);
      for(const method of ['beginRenderPass','beginComputePass']){
        const begin=encoder[method].bind(encoder);
        encoder[method]=desc=>begin({...desc,timestampWrites:{
          querySet,beginningOfPassWriteIndex:row.count++,endOfPassWriteIndex:row.count++
        }});
      }
      const finish=encoder.finish.bind(encoder);
      encoder.finish=desc=>{
        if(row.count){
          row.ends.push(row.count);
          if(first>=results.size||row.count>stride/8)throw Error('GPU timing buffer full');
          if(screen){
            encoder.resolveQuerySet(querySet,0,row.count,results,first);
            rows.push(row);row=undefined;screen=false;
          }
        }
        return finish(desc);
      };
      return encoder;
    };
    window.readCornerTimes=async()=>{
      if(!rows.length||row)throw Error('Incomplete frame timing');
      // A camera and a shadow pass used to evict each other's city
      // buffers, creating thousands along a single 200 m stretch.
      window.cornerBuffers=buffers;
      if(buffers>rows.length)throw Error(buffers+' graphics buffers in '+rows.length+' frames');
      const size=rows.length*stride;
      const buffer=device.createBuffer({size,usage:GPUBufferUsage.MAP_READ|GPUBufferUsage.COPY_DST});
      const encoder=create();
      encoder.copyBufferToBuffer(results,0,buffer,0,size);
      device.queue.submit([encoder.finish()]);
      await buffer.mapAsync(GPUMapMode.READ);
      const values=new BigUint64Array(buffer.getMappedRange());
      const data=rows.map(({frame,metres,count,ends,labels},i)=>{
        const offset=i*stride/8;
        const times=Array.from(values.subarray(offset,offset+count),v=>Number(v-values[0])/1e6);
        return {frame,metres,times,ends,labels};
      });
      buffer.unmap();buffer.destroy();results.destroy();querySet.destroy();
      return data;
    };
    return device;
  };
}
const server=createServer((req,res)=>{
  const path=new URL(req.url,'http://localhost').pathname;
  if(path!=='/' && !/^\/(lib|textures|fonts|audio)\/[\w./-]+$/.test(path)) return res.writeHead(404).end();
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
  const presents=[],marks=new Map();
  let endTrace;
  const complete=new Promise(resolve=>{endTrace=resolve});
  function onEvent(m){
    if(presentLog && m.method==='Tracing.tracingComplete')endTrace();
    if(presentLog && m.method==='Tracing.dataCollected'){
      for(const e of m.params.value){
        if(e.name==='CommitPresentedFrameToCA' ||
          e.name==='IOSurfaceImageBacking::WaitForCommandsToBeScheduled::Dawn')presents.push(e);
        if(e.name.startsWith('corner-draw-'))marks.set(+e.name.slice(12),e.ts);
      }
    }
    if(m.params?.type==='error'||m.method==='Runtime.exceptionThrown')
      errors.push(JSON.stringify(m.params).slice(0,900));
  }
  browser=await launch({tag:'storm-',onEvent,flags:['--headless=new','--enable-gpu','--window-size=1470,1010','--no-first-run','--no-default-browser-check','--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows',...(process.env.FB_FLAGS||'').split(' ').filter(Boolean)]});
  const {send,ev}=browser;
  const until=(expr,ms)=>browser.until(native?'(()=>{if(typeof renderer!=="undefined" && renderer.failure)throw Error(renderer.failure);return '+expr+'})()':expr,ms);
  await send('Runtime.enable');
  await send('Emulation.setFocusEmulationEnabled',{enabled:true});
  await send("Page.enable");
  if(mobile){
    await send('Emulation.setDeviceMetricsOverride',{width:844,height:390,deviceScaleFactor:3,mobile:true});
    await send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5});
  } else if(!grid){
    await send('Emulation.setDeviceMetricsOverride',{width:1470,height:836,deviceScaleFactor:2,mobile:false});
  }
  if(grid){
    await send('Emulation.setDeviceMetricsOverride',{width:3840,height:2160,deviceScaleFactor:1,mobile:false});
    await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
  }
  await send('Page.addScriptToEvaluateOnNewDocument',{source:`
    ${gpuLog?'('+measureGPU+')()':''}
    if (${native}) {
      window.glAttempts=0;
      for (const proto of [HTMLCanvasElement.prototype,OffscreenCanvas.prototype]){
        const get=proto.getContext;
        proto.getContext=function(kind,...args){
          if(kind.includes('webgl')) {
            glAttempts++;
            if(!${mobile})throw Error('WebGL forbidden');
          }
          return get.call(this,kind,...args);
        };
      }
    }
    if (${!!match||grid}) {let seed=123456; Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);}
    localStorage.setItem('rbgp-line','false');
    localStorage.setItem('rbgp-aids','"some"');
    localStorage.setItem('rbgp-tod','"${hour}"');
  `});
  const query=mobile?'':native?'?native':'?webgl';
  await send('Page.navigate',{url:'http://127.0.0.1:'+server.address().port+'/'+query+(query?'&':'?')+'preload#'+course});
  await until("typeof phase!=='undefined' && phase==='pick'",40000);
  if(mobile && !await ev("LOW && renderPath==='auto'"))throw Error('Expected automatic WebGPU lighting on a touch screen');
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
  if(info.grid!==8||info.start!==8||info.showLine||info.weather!==(wet?'storm':'dry')||info.tod!==hour||info.venue!==(hour==='sunset'?'parkland':'city')) throw Error('Wrong scene');
  // The roof shelters the camera while the storm continues outside.
  if(lap)await ev('window.underRoof=()=>cam.position.y-car.y<7 && tunnelAt(cam.position.x,cam.position.z)>.5');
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
      if(post.rt.width!==3840 || post.rt.height!==2160 || (${native}?renderer.failure:renderer.getContext().isContextLost()))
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
        // The recording timestamps each input by frame. A slow screenshot
        // can put the browser's keyboard clock seconds ahead of this replay.
        if(typeof sampleControls==='function') sampleControls(Infinity);
        frame(last+1000/60);
        const slip=Math.atan2(car.vy-CP.b*car.r,Math.max(2.5,car.vx))*180/Math.PI;
        const buttons=['Left','Up','Down','Right'].map((a,i)=>keys['Arrow'+a]?'←↑↓→'[i]:'·').join(' ');
        meter.textContent=buttons+'   Rear slip '+slip.toFixed(1)+'°';
        return {t:race.t,d:car.dist,slip,speed:car.vx*3.6,lat:car.lat,impact,buttons,steer:car.steer};
      }
    })()`);
    // Arrow keys held from each frame at 60 Hz. Brake in a straight
    // line, catch the slide on the outside and turn back to the apex.
    // KEYS=file.json plays an earlier recording in the same format.
    const events=new Map(process.env.KEYS ? JSON.parse(readFileSync(process.env.KEYS)) : [
      [8,'U'],[160,'UR'],[172,'U'],[216,'UR'],[228,'U'],[324,'UR'],[332,'U'],
      [359,'D'],[422,'DL'],[437,''],[478,'L'],[563,'UL'],[623,'L'],
      [632,'DL'],[653,'L'],[678,'U'],[700,'UL'],[760,'L'],[794,''],[827,'UL']
    ]);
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
    if(!process.env.LOG)mkdirSync('evidence',{recursive:true});
    writeFileSync(process.env.LOG||'evidence/drive.json',JSON.stringify(log));
    if(log.at(-1).d<320 || log.at(-1).impact || Math.max(...log.map(f=>Math.abs(f.lat)))>8 || Math.max(...log.map(f=>f.slip))<5) throw Error('Slide recovery failed');
  }
  if(!capture && !grid){
    // The grid waits for the player's first throttle input, even with a test driver.
    await send('Input.dispatchKeyEvent',{type:'rawKeyDown',key:'ArrowUp',code:'ArrowUp',windowsVirtualKeyCode:38});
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
        if(${!!process.env.CLIP}){
          // Settle the weather while the grid is stationary. Countdown length
          // otherwise changes the cloud cover and the water update phase.
          look.cover=look.rain=0;
          weatherLook(7);
          resetSpray();
        }
        window.toDistance=metres=>{
          for(let i=0;i<2500 && car.dist<metres;i++) frame(last+1000/120);
          if(car.dist<metres||rainMesh.visible!==${wet}||race.cars.length!==8) throw Error('Missed scene');
          return [car.dist,post.frame,post.rt.width,canvas.width,spray.mesh.geometry.instanceCount,canvas.toDataURL()];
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
              canvas.toDataURL('image/jpeg',.97)];
          })()`);
          shots.push(state);
          writeFileSync(match+'-'+i+'.jpg',Buffer.from(jpeg.split(',')[1],'base64'));
        }
        if(!await ev('(()=>{endReplay();return phase==="results" && finishState===raceState()})()')) throw Error('Replay changed race state');
        if(shots[0][1]!=='lead'||!shots.every(row=>row[4]===wet)||
           shots.some(row=>row[2]>0 && row[3]>0)!==wet) throw Error('Incorrect replay camera or weather');
        writeFileSync(match+'-shots.json',JSON.stringify(shots));
      } else if(lap && !process.env.CLIP){
        // Evenly spaced samples along the lap, plus close trackside views.
        // Save the exact car poses to verify the comparison, never for timings.
        const route=await ev(`(()=>{
          window.inspectTrack=(fraction,side)=>{
            for(let j=0;j<1200 && car.dist<track.len*fraction;j++) frame(last+1000/30);
            if(car.dist<track.len*fraction || race.cars.length!==8 ||
               rainMesh.visible!==(${wet} && !underRoof())) throw Error('Missed lap sample');
            const pose=[car.dist,car.vx,car.idx,...race.cars.map(c=>[c.x,c.z,c.h])];
            const view=canvas.toDataURL('image/jpeg',.96);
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
            const detail=canvas.toDataURL('image/jpeg',.96);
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
        const fps=process.env.CLIP==='60'?60:30;
        const end=lap?await ev('track.len'):280;
        if(!lap)await ev('toDistance(80)[0]');
        const poses=[], conditions=[];
        for(let i=0;i<fps*(lap?240:20);i++){
          const [state,view,jpeg]=await ev(`(()=>{
            for(let j=0;j<${120/fps};j++) frame(last+1000/120);
            const spraying=spray.mesh.geometry.instanceCount>0;
            if(rainMesh.visible!==(${wet} && !(${lap} && underRoof())) || (spraying && !${wet}) ||
               (!spraying && ${wet} && car.dist>=80 && car.dist<=280) || race.cars.length!==8)
              throw Error('Incorrect weather or missing car');
            return [[race.t,car.dist,...race.cars.map(c=>[c.x,c.y,c.z,c.h,c.vx,c.vy])],
              [worldTime.value,look.cover,look.rain,waterAcc,spray.mesh.geometry.instanceCount,
                ...cam.position.toArray(),...cam.quaternion.toArray(),cam.fov${lap?',rainMesh.visible':''}],
              canvas.toDataURL('image/jpeg',.96)];
          })()`);
          poses.push(state);
          conditions.push(view);
          writeFileSync(match+'-'+i+'.jpg',Buffer.from(jpeg.split(',')[1],'base64'));
          if(state[1]>=end) break;
        }
        if(poses.at(-1)[1]<end) throw Error('Replay ended early');
        writeFileSync(match+'-poses.json',JSON.stringify(poses));
        writeFileSync(match+'-conditions.json',JSON.stringify(conditions));
        console.log('Replay frames',poses.length,'at',fps,'fps');
      } else for (const metres of [0,105,180,260]) {
        const state=await ev('toDistance('+metres+')');
        const data=state.pop();
        console.log(metres, state);
        writeFileSync(match+'-'+metres+'.png',Buffer.from(data.split(',')[1],'base64'));
      }
    }
  }
  if(!capture && !match && !grid){
    if(presentLog){
      // Give Chrome the whole run from the line to turn one to start
      // tracing. Starting at 50 m sometimes missed the first six draws.
      await until("phase==='racing' && car.dist>0",60000);
      const start=await send('Tracing.start',{categories:'-*,gpu,blink.user_timing',options:'record-as-much-as-possible'});
      if(start.error)throw Error(start.error.message);
    }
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
          ${lap?"if(rainMesh.visible!==("+wet+" && !underRoof())){drawFrame=draw;return reject(Error('Missing rain or leak under cover'));}":''}
          ${presentLog?"if(car.dist>=80 && car.dist<=280)performance.mark('corner-draw-'+post.frame);":''}
          frames.push([now,race.t,car.dist,post.rt.width,rainMesh.visible,spray.mesh.geometry.instanceCount,post.frame,renderer.getPixelRatio(),last,now-last,race.cars.length${native?",renderer.frames":""}]);
          if(car.dist>=${lap?'track.len':profile?155:320}||race.t>${lap?240:20}) { drawFrame=draw; resolve(frames); }
        }
      };
    })`);
    if(presentLog){
      const stop=await send('Tracing.end');
      if(stop.error)throw Error(stop.error.message);
      await Promise.race([complete,new Promise((_,reject)=>{
        setTimeout(()=>reject(Error('Incomplete presentation trace')),30000).unref();
      })]);
      const corner=sample.filter(f=>f[2]>=80&&f[2]<=280);
      if(sample[0][2]>=80)throw Error('Tracing started after turn one began');
      if(corner.length<2||corner.some(f=>!marks.has(f[6])))throw Error('Missing corner markers');
      const start=marks.get(corner[0][6]), end=marks.get(corner.at(-1)[6]);
      const {handoffs,surfaces,repeats}=screenHandoffs(presents,start,end);
      const draws=corner.map(r=>(marks.get(r[6])-start)/1000);
      writeFileSync(presentLog,JSON.stringify({draws,handoffs,surfaces,repeats}));
      if(native && handoffs.length>draws.length+1){
        const gpu=gpuLog?await ev('readCornerTimes()'):null;
        writeFileSync(presentLog+'.unmatched',JSON.stringify({start,end,presents,corner,gpu}));
        throw Error('More macOS handoffs than game draws. See '+presentLog+'.unmatched');
      }
      console.log({draws:draws.length,handoffs:handoffs.length,repeats:repeats.length,
        delivery:intervals(handoffs),slowestSecond:slowestSecond(handoffs)});
    }
    if(native && sample.some((f,i)=>!f[11] || (i && f[11]!==sample[i-1][11]+1))) throw Error('WebGPU dropped a frame '+errors.join(' '));
    if(gpuLog){
      const times=await ev('readCornerTimes()');
      console.log('Graphics buffers allocated through turn one',await ev('window.cornerBuffers'));
      const corner=sample.filter(f=>f[2]>=80&&f[2]<=280);
      if(times.length!==corner.length||times.some((row,i)=>row.frame!==corner[i][11]||row.metres!==corner[i][2]||row.times.at(-1)<=row.times[0]))
        throw Error('GPU timestamps do not match the corner');
      writeFileSync(gpuLog,JSON.stringify(times));
      const ends=times.map(r=>r.times.at(-1));
      if(ends.some((t,i)=>i && t<=ends[i-1]))throw Error('GPU completion times out of order');
      // Interpolation can move the car between physics steps. Count the first
      // completion for each simulation time as a separate, stricter check.
      const steps=ends.filter((_,i)=>!i || corner[i][1]>corner[i-1][1]);
      console.log({gpuWork:frameTimes(times.map(r=>r.times.at(-1)-r.times[0])),
        gpuCompletion:intervals(ends),slowestGPUSecond:slowestSecond(ends),
        raceTimes:steps.length,slowestRaceSecond:slowestSecond(steps)});
    }
    if(lap && sample.at(-1)[2]<await ev('track.len')) throw Error('Lap not complete');
    if(profile) {
      const bench=readFileSync(new URL('./frame-bench.mjs',import.meta.url),'utf8');
      const measure=bench.slice(bench.indexOf('function measurePasses('),bench.indexOf('// Install before navigation'));
      console.log(await ev('('+measure+')(false,false)'));
    }
    if(process.env.LOG) writeFileSync(process.env.LOG,JSON.stringify(sample));
    for(const a of [sample,sample.filter(f=>f[2]>=80&&f[2]<=280)]){
      if(a.length<2) throw Error('Turn one missed');
      if(a.some((f,i)=>i && f[6]!==a[i-1][6]+1)) throw Error('Missed rendered frame');
      if(a.some(f=>f[10]!==8) || a.some(f=>f[4])!==wet || a.some(f=>f[5]>0)!==wet ||
         a.some(f=>(!lap || f[2]>=80 && f[2]<=280) && f[4]!==wet)) throw Error('Missing grid, rain or spray');
      if((gpuLog||presentLog) && a.some(f=>f[2]>=80&&f[2]<=280&&(f[5]>0)!==wet))
        throw Error('Spray missing or unexpected in turn one');
      console.log({...intervals(a.map(f=>f[0])),rain:a.filter(f=>f[4]).length,
        spray:Math.max(...a.map(f=>f[5])),width:[...new Set(a.map(f=>f[3]))],output:[...new Set(a.map(f=>f[7]))]});
    }
  }
  if(native){
    const status=await ev('({glAttempts,frames:renderer.frames,adapter:renderer.adapter,stats:renderer.stats,sky:SKYV.grid,skyFade:SKYV.u.uSkyFade.value})');
    console.log(status);
    if(status.glAttempts || !status.frames)throw Error('Not a native run');
    if((mobile || gpuLog || presentLog || process.env.CLIP) && (!status.sky || status.skyFade!==1))throw Error('Missing native sky lighting');
  }
  if(errors.length) throw Error(errors.join('\n'));
} finally { await browser?.close(); server.close(); }
