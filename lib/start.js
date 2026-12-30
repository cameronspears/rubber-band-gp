// A tap can arrive before the game script, especially on a shared track link.
// Keep the selection and unlock sound inside that same gesture on iOS.
const launch = { stage: 'idle', seed: 1+Math.floor(Math.random()*99999), size:'m', swing:-6, twist:-26 };
const home = id => document.getElementById(id);
const startup = document.querySelector('#startup');
function openAudio(asyncOutput) {
  if (navigator.audioSession) navigator.audioSession.type = 'playback';
  const Context = window.AudioContext || window.webkitAudioContext;
  const ac = asyncOutput ? new Context({ sinkId: { type: 'none' }, sampleRate: 48000 }) : new Context();
  if (ac.state !== 'running') ac.resume().catch(() => {});
  return ac;
}
function chooseRace(format, resume = false) {
  if (launch.stage === 'ready') return playChoice(format);
  if (launch.stage === 'failed' || launch.format) return;
  launch.format = format;
  startup.hidden = false;
  home('bandBar').inert = true;
  if (!resume) try { launch.ac = openAudio(!!window.AudioContext?.prototype.setSinkId); } catch {}
  // Give the first whip a handful of uninterrupted frames before executing
  // the downloaded scripts. The gesture has already unlocked sound.
  if (format === 'throw' && sling.stage === 'air') {
    playSnap();
    primeGame();
    setTimeout(warmGame, 65);
  } else warmGame();
}
// A short impulse through a damped strip of rubber. The first throw can
// happen before the race audio worklet or even its script has arrived.
function playSnap() {
  try {
    const ready = launch.stage === 'ready';
    const ac = ready ? audio?.ac : launch.ac;
    if (!ac || document.hidden) return;
    const output = ready ? audio.master : ac.destination;
    const level = ready ? 1 : .5 * (clamp(+(localStorage.getItem('rbgp-volume') ?? 100),0,100)/100)**2;
    if (!level) return;
    if (!ready && ac.setSinkId) ac.setSinkId('').catch(()=>{});
    const [,,vx,vz,dx,dz] = tossMotion(sling.B.toss);
    const pull = Math.min(1, Math.hypot(vx,vz)*1.6 + Math.hypot(dx,dz)*2);
    const buffer = ac.createBuffer(1, Math.ceil(.18*ac.sampleRate), ac.sampleRate);
    const a = buffer.getChannelData(0);
    let p = 0, noise = 0;
    for (let i=0; i<a.length; i++) {
      const t = i/ac.sampleRate;
      p += TAU*(98 + (210+330*pull)*Math.exp(-t*58))/ac.sampleRate;
      noise += .42*(Math.random()*2-1-noise);
      const body = Math.sin(p) + .33*Math.sin(p*2.08) + .18*Math.sin(p*3.2);
      a[i] = level*(.11+.32*pull)*Math.min(1,t*1400)*
        (body*Math.exp(-t*33) + noise*(1.6*Math.exp(-t*210)+.34*Math.exp(-t*22)));
    }
    const src = ac.createBufferSource();
    src.buffer = buffer; src.connect(output); src.start();
    sling.snap = true;
  } catch {}  // Sound is optional, including in private browsing.
}
function startupError() {
  if (launch.stage === 'failed') return;
  launch.stage = 'failed';
  resetHand();
  home('pickCard').hidden = false;
  launch.ac?.close().catch(() => {});
  document.querySelector('#bandBar').setAttribute('inert', '');
  startup.hidden = false;
  startup.innerHTML = 'The game couldn’t start. <button class="btn">Retry</button>';
  startup.querySelector('button').onclick = () => location.reload();
}
window.addEventListener('error', startupError);

const iPhone = /\biPhone\b/.test(navigator.userAgent) || navigator.platform === 'iPhone';
function rendererChoice() {
  const search = new URLSearchParams(location.search);
  if (search.has('native') || search.has('webgpu')) return 'native';
  // On iPhone the entire page can stall on the first WebGPU frames.
  // Choose WebGL before requesting a device or preloading desktop lighting.
  if (iPhone) return 'webgl';
  if (search.has('webgl') || location.protocol === 'file:' || !navigator.gpu) return 'webgl';
  return 'auto';
}
const renderPath = rendererChoice();
const nativeMode = renderPath !== 'webgl';
// Ask for hardware while the parser is still fetching the game. Recovery
// requests a new device, so a lost device never gets handed back to the race.
async function raceDevice() {
  const adapter = await navigator.gpu?.requestAdapter({powerPreference:'high-performance'});
  if (!adapter || adapter.info.isFallbackAdapter) throw Error('A hardware WebGPU adapter is required');
  const requiredFeatures = ['float32-filterable','texture-formats-tier1'].filter(f => adapter.features.has(f));
  return { adapter, device: await adapter.requestDevice({requiredFeatures}) };
}
let firstDevice;
// Keep the cockpit and the renderer on the same revision.
// A cached cockpit can refer to materials the new car no longer has.
const carLightURL = 'lib/car-light.bin?v=3';
const sceneFiles = ['race-gpu','native-weather','native-geometry','native-textures',
  'native-car','native-city','native-grass','native-crowd','native-road','native-post','native-skylight',
  'native-air','native-reflections','native-contact','native-scene'];
function scriptURL(name) {
  const revision = { game: 15, cockpit: 6, racer: 7, driver: 8, 'race-gpu': 4, 'native-scene': 23, 'native-road': 3, 'native-post': 12, 'native-skylight': 3, 'native-reflections': 3, 'native-car': 4, 'grip-light': 4, seated: 5, hardware: 5 }[name] || 2;
  return 'lib/' + name + '.js?v=' + revision;
}
function loadScripts(names) {
  return Promise.all(names.map(name => new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.async = false;
    script.src = name==='three.min' ? 'lib/three.min.js' : scriptURL(name);
    script.fetchPriority = 'high';
    script.onload = resolve;
    script.onerror = () => reject(Error(script.src));
    document.head.append(script);
  })));
}
function preloadScene() {
  // The scene reads constants declared in the game, so only fetch it here.
  for (const name of sceneFiles) {
    const link = document.createElement('link');
    link.rel = 'preload'; link.as = 'script'; link.href = scriptURL(name);
    document.head.append(link);
  }
  const light = document.createElement('link');
  light.rel = 'preload'; light.as = 'fetch'; light.crossOrigin = 'anonymous';
  light.href = carLightURL;
  document.head.append(light);
}

// The drop starts before the racing renderer. Both use this one timeline.
// The worker can send poses while the game script is still loading.
let BUILDER = null, builds = 0, prep = null;
function startBuilder(source) {
  if (!window.Worker || BUILDER) return;
  try {
    const L = source.split('\n'), pick = re => L.filter(l => re.test(l));
    const grab = (from, to) => {
      const a = L.findIndex(l => l.includes(from)), b = L.findIndex((l,i) => i>a && l.includes(to));
      if (a<0 || b<0) throw Error(from);
      return L.slice(a,b);
    };
    // Keep the same source boundaries as tools/engine.mjs. The extra
    // geometry functions are top-level declarations ending at column zero.
    const root = new URL('lib/',location.href);
    const code = ['importScripts('+JSON.stringify(root+'three.min.js')+','+JSON.stringify(root+'band.js')+');',
      ...grab('// Circuit alignment, the way', '// ---------- Track meshes'),
      ...pick(/^const (hitCircle|hitBox|MU|CP|BRAKE|AI|brakeAccel) =/)];
    for (const name of ['venueMap','shoreDistance','setShore','landGeo','pierMesh','chevrons','mergeGeos']) {
      const start = source.indexOf('function'+(name==='landGeo' ? '*' : '')+' '+name+'(');
      if (start<0) throw Error(name);
      const end = source.indexOf('\n',start);
      code.push(source.slice(start,source[end-1]==='}' ? end : source.indexOf('\n}',end)+2));
    }
    code.push('builderMain();');
    const url=URL.createObjectURL(new Blob([code.join('\n')], {type:'application/javascript'}));
    try { BUILDER = new Worker(url); } finally { URL.revokeObjectURL(url); }
    BUILDER.onmessage = ({data:m}) => {
      if (prep?.id !== m.id) return;
      if (m.terrain) {
        const {land, ...details}=m.terrain;
        prep.ground=unpackGeometry(land);
        prep.terrain=details;
      } else if (m.grade) prep.grade=m.grade;
      else buildPart(prep,m);
    };
    BUILDER.onerror = e => {
      e.preventDefault();
      console.warn('Building the circuit locally:',e.message);
      BUILDER?.terminate(); BUILDER=null;
    };
    if (prep?.step==='dropping') sendBuild(prep);
  } catch { BUILDER?.terminate(); BUILDER=null; }
}
function sendBuild({id,seed,n,toss}) {
  BUILDER.postMessage({id,seed,n,toss});
}
function startBuild(seed,n,toss,active=true) {
  const b={id:++builds,seed,n,toss,k:0,step:active?'dropping':'held'};
  if (active && BUILDER) sendBuild(b);
  return b;
}
function buildPart(b,p) {
  if (p.frames) {
    const stride=b.n*7;
    // On a cold download the hand may already be ahead of this packet.
    if (p.first+p.frames.length/stride<=b.k) return;
    const rec=b.rec ??= [];
    for(let i=0;i<p.frames.length;i+=stride)
      rec[p.first+i/stride]=p.frames.subarray(i,i+stride);
    b.hit=p.landT;
  } else if (p.B) {
    b.B=p.B; b.B.land ??= makeLand(b.seed,b.n);
    b.step='grading';
  } else {
    b.T=p.T; b.step='built';
  }
}
function replayStep(B) {
  // Before the first packet the exact solver drives the hand. Never
  // integrate from a rounded playback pose if the next packet is late.
  const b=prep, n=B.n;
  if (!b.rec) {
    bandStep(B); b.k++;
    return true;
  }
  if (b.k>=b.rec.length) return false;
  const f=b.rec[b.k++];
  B.x.set(f.subarray(0,n)); B.y.set(f.subarray(n,2*n));
  B.z.set(f.subarray(2*n,3*n)); B.q.set(f.subarray(3*n));
  B.t=b.k/120;
  if (b.hit!=null && B.t>b.hit) B.landT=b.hit;
  return true;
}

const gameParts=['three.min','helmet','cockpit','racer','driver'];
function primeGame() {
  if (launch.stage!=='idle' || launch.source || location.protocol==='file:') return;
  for (const name of gameParts) {
    const node=document.createElement('link');
    node.rel='preload';node.as='script';
    node.href=name==='three.min' ? 'lib/three.min.js' : scriptURL(name);
    document.head.append(node);
  }
  launch.source=fetch(scriptURL('game')).then(r=>{
    if (!r.ok) throw Error('Game download failed');
    return r.text();
  }).then(code=>{ startBuilder(code); return code; });
  launch.source.catch(()=>{launch.source=null;});
}

// Only the loop draws before the first gesture. The race script also
// supplies the source for the track builder in the background.
function warmGame() {
  if (launch.stage !== 'idle') return;
  primeGame();
  launch.stage = 'loading';
  if (nativeMode) {
    firstDevice = raceDevice();
    firstDevice.catch(() => {});
    preloadScene();
  }
  if (location.protocol === 'file:') launch.loaded = loadScripts([...gameParts,'game']);
  else launch.loaded = Promise.all([loadScripts(gameParts),launch.source]).then(([,code]) => {
    launch.source=null;
    const game = document.createElement('script');
    game.text = code + '\n//# sourceURL=lib/game.js';
    document.head.append(game);
  });
  launch.loaded.catch(startupError);
}

const pull=home('pull'), ribbonCanvas=home('sling');
const sling={stage:'rest',frame:0};
const lowMotion=matchMedia('(prefers-reduced-motion: reduce)');

// Coordinates are in loop segments. Use the race camera's perspective from
// the very first frame, including when WebGL is still loading.
function hangingView(B) {
  const rect=pull.getBoundingClientRect(), yaw=B.yaw+TAU/8;
  const pixels=Math.min(rect.width*1.39,rect.height*1.68)/B.n;
  const right=(innerWidth/2-rect.left-rect.width/2)/pixels;
  return {yaw,pitch:0,x:Math.sin(yaw)*right,y:-Math.cos(yaw)*right,
    z:.54*B.n+(rect.top+rect.height/2-innerHeight/2)/pixels,
    dist:innerHeight/(2*pixels*Math.tan(55*Math.PI/360))};
}
function ribbonPoint(B,i,v) {
  const x=B.x[i]-v.x,y=B.y[i]-v.y,z=B.z[i]-v.z;
  const co=Math.cos(v.yaw),si=Math.sin(v.yaw),cp=Math.cos(v.pitch),sp=Math.sin(v.pitch);
  const back=x*co+y*si, depth=back*cp+z*sp;
  const k=innerHeight/(2*Math.tan(55*Math.PI/360)*Math.max(1,v.dist-depth));
  return {x:innerWidth/2+(si*x-co*y)*k, y:innerHeight/2-(cp*z-sp*back)*k,k,depth};
}
function showRibbon() {
  if (pull.hidden || home('pickCard').hidden || sling.stage!=='rest') return;
  const n=SIZES[launch.size], B=sling.B;
  const code=handCode(launch.swing,launch.twist);
  sling.B=makeBand(launch.seed,n,code,B?.n===n && B.seed===launch.seed && B.t===0 ? B : null);
  sling.view=hangingView(sling.B);
  paintRibbon();
}
// Draw the same rounded, depth-tested strip before the race engine loads.
// Only the lighting changes when the loop leaves the pit lane.
function pitRenderer(canvas) {
  const gl=canvas.getContext('webgl2',{alpha:true,depth:true,antialias:true});
  if (!gl) {
    // A browser may allow WebGPU but deny an extra WebGL context.
    const ctx=canvas.getContext('2d');
    return (B,v)=>{
      const points=Array.from({length:B.n},(_,i)=>ribbonPoint(B,i,v));
      const scale=canvas.width/innerWidth;
      ctx.setTransform(scale,0,0,scale,0,0);
      ctx.clearRect(0,0,innerWidth,innerHeight);
      ctx.beginPath();
      for(let i=0;i<B.n;i++) {
        const p=points[i], q=points[(i+1)%B.n];
        ctx.quadraticCurveTo(p.x,p.y,(p.x+q.x)*.5,(p.y+q.y)*.5);
      }
      ctx.closePath(); ctx.lineWidth=points[0].k*B.n*.012;
      ctx.strokeStyle='#de3031'; ctx.stroke();
    };
  }
  const program=gl.createProgram();
  function attach(type,code) {
    const shader=gl.createShader(type);
    gl.shaderSource(shader,code); gl.compileShader(shader);
    gl.attachShader(program,shader); gl.deleteShader(shader);
  }
  attach(gl.VERTEX_SHADER,`#version 300 es
    layout(location=0) in vec3 point;
    layout(location=1) in vec3 normal;
    uniform vec3 right, up, back, target, lens;
    out vec3 N, V;
    out float distanceFromCentre;
    void main() {
      vec3 p=point-target;
      vec3 eye=vec3(dot(right,p),dot(up,p),dot(back,p)-lens.z);
      N=vec3(dot(right,normal),dot(up,normal),dot(back,normal));
      V=-eye;
      distanceFromCentre=dot(back,p)/lens.z;
      gl_Position=vec4(eye.xy*lens.xy,-eye.z-lens.z*.04,-eye.z);
    }`);
  attach(gl.FRAGMENT_SHADER,`#version 300 es
    precision highp float;
    in vec3 N, V;
    in float distanceFromCentre;
    out vec4 color;
    void main() {
      vec3 n=normalize(N), v=normalize(V);
      vec3 key=normalize(vec3(-.53,.92,.56));
      float wrap=clamp(.42+.58*dot(n,key),0.,1.);
      float edge=pow(1.-max(0.,dot(n,v)),3.);
      float soft=pow(max(0.,dot(n,normalize(key+v))),9.);
      float fill=max(0.,dot(n,normalize(vec3(.82,-.48,.2))));
      vec3 latex=mix(vec3(.44,.048,.055),vec3(.96,.208,.184),wrap);
      latex+=vec3(.07,.039,.034)*fill + vec3(.055,.06,.057)*soft;
      latex+=edge*vec3(.044,.039,.03);
      latex*=clamp(1.+.48*distanceFromCentre,.76,1.07);
      color=vec4(latex,1.);
    }`);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  gl.enable(gl.DEPTH_TEST);
  const location=name=>gl.getUniformLocation(program,name);
  const right=location('right'),up=location('up'),back=location('back'),target=location('target'),lens=location('lens');
  const buffers=[gl.createBuffer(),gl.createBuffer()];
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());
  let geometry;
  return (B,v)=>{
    const segs=B.n*3;
    if (geometry?.segs!==segs) {
      const indices=new Uint16Array(strapIndices(segs+1));
      const attribute=()=>({array:new Float32Array((segs+1)*STRAP_PROFILE.length*3)});
      geometry={segs,count:indices.length,userData:{},attributes:{position:attribute(),normal:attribute()}};
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,indices,gl.STATIC_DRAW);
    }
    fillStrap(B,segs,geometry);
    const {position,normal}=geometry.attributes;
    for(let i=0;i<2;i++) {
      gl.bindBuffer(gl.ARRAY_BUFFER,buffers[i]);
      gl.bufferData(gl.ARRAY_BUFFER,(i?normal:position).array,gl.STREAM_DRAW);
      gl.vertexAttribPointer(i,3,gl.FLOAT,false,0,0);
      gl.enableVertexAttribArray(i);
    }
    const c=Math.cos(v.yaw),s=Math.sin(v.yaw),cp=Math.cos(v.pitch),sp=Math.sin(v.pitch);
    gl.uniform3f(right,s,0,-c);
    gl.uniform3f(up,-c*sp,cp,-s*sp);
    gl.uniform3f(back,c*cp,sp,s*cp);
    gl.uniform3f(target,v.x*S,v.z*S,v.y*S);
    const f=1/Math.tan(55*Math.PI/360);
    gl.uniform3f(lens,f*innerHeight/innerWidth,f,v.dist*S);
    gl.viewport(0,0,canvas.width,canvas.height);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    gl.drawElements(gl.TRIANGLES,geometry.count,gl.UNSIGNED_SHORT,0);
  };
}
let paintPit;
ribbonCanvas.addEventListener('webglcontextlost',e=>e.preventDefault());
ribbonCanvas.addEventListener('webglcontextrestored',()=>{paintPit=null;showRibbon();});
function paintRibbon() {
  const {B,view}=sling, res=Math.min(devicePixelRatio,2);
  const width=Math.round(innerWidth*res),height=Math.round(innerHeight*res);
  if (ribbonCanvas.width!==width || ribbonCanvas.height!==height) {
    ribbonCanvas.width=width; ribbonCanvas.height=height;
  }
  paintPit ??= pitRenderer(ribbonCanvas);
  paintPit(B,view);
  const mark=home('pinch');
  mark.hidden=sling.stage!=='held';
  if (!mark.hidden) {
    const p=ribbonPoint(B,sling.hand.index,view);
    mark.style.transform='translate('+p.x+'px,'+p.y+'px)';
  }
}
// Start at the grip, let the band outrun the camera, then bank over the
// landing spot. Fit all the actual particles, including an unusually wide cast.
function flightView(B,origin) {
  const t=B.t, n=B.n;
  const [,,vx]=tossMotion(B.toss);
  const yaw=(origin?.yaw ?? B.yaw+TAU/8)+(lowMotion ? 0 : vx*.72*smooth(.16,1.9,t));
  const tilt=lowMotion ? .82 : 1.02*smooth(.12,1.8,t);
  const co=Math.cos(yaw),si=Math.sin(yaw),cp=Math.cos(tilt),sp=Math.sin(tilt);
  let l=Infinity,r=-Infinity,b=Infinity,top=-Infinity,near=-Infinity,far=Infinity;
  for(let i=0;i<n;i++) {
    const x=B.x[i],y=B.y[i],z=B.z[i],d=co*x+si*y;
    const u=si*x-co*y,v=cp*z-sp*d,a=cp*d+sp*z;
    l=Math.min(l,u);r=Math.max(r,u);b=Math.min(b,v);top=Math.max(top,v);
    near=Math.max(near,a);far=Math.min(far,a);
  }
  const a=(near+far)/2, u=(l+r)/2, v=(b+top)/2;
  const back=a*cp-v*sp;
  const margin=Math.max(n*.19,(r-l)*innerHeight/innerWidth,top-b);
  const dist=Math.max(n*.36,margin*1.23+(near-far)*.5);
  if (!origin) return {yaw,pitch:tilt,dist,x:si*u+co*back,y:-co*u+si*back,z:a*sp+v*cp};
  const k=lowMotion ? 1 : smooth(0,.5,t);
  return {yaw,pitch:tilt,dist:lerp(origin.dist,dist,k),
    x:lerp(origin.x,si*u+co*back,k), y:lerp(origin.y,-co*u+si*back,k),
    z:lerp(origin.z,a*sp+v*cp,k)};
}
function heldRibbon(t) {
  const g=sling.hand;
  const code=handCode(launch.swing,launch.twist,g,t);
  const B=sling.B;
  if (code!==B.toss) makeBand(B.seed,B.n,code,B);
  // Keep the nearest actual point on the loop under the pointer. Moving
  // farther than the physical drop area just moves the camera with it.
  const v=sling.view={...g.origin}, p=ribbonPoint(B,g.index,v);
  const across=(p.x-g.grab.x-g.x*g.unit)/p.k;
  v.x+=Math.sin(v.yaw)*across; v.y-=Math.cos(v.yaw)*across;
  v.z+=(g.grab.y-g.z*g.unit-p.y)/p.k;
}
function slingFrame(now) {
  sling.frame=0;
  if (sling.stage==='held') {
    heldRibbon(now);
    paintRibbon();
    if (now-sling.hand.t<850) requestSling();
  } else if (sling.stage==='air') {
    // The same 120 Hz loop transfers to the game, even on a cold launch.
    // Ease time while the renderer warms so the landing stays in the scene.
    const B=sling.B;
    sling.pending+=clamp((now-sling.last)*.001,0,.04)*(1-.93*smooth(.36,.66,B.t));
    sling.last=now;
    while (sling.pending>=1/120 && B.t<.68 && !B.settled) {
      if (!replayStep(B)) break;
      sling.pending-=1/120;
    }
    sling.view=flightView(B,sling.origin);
    paintRibbon();
    if (B.t<.68) requestSling();
    else home('pickCard').classList.add('waiting');
  }
}
function requestSling() {
  if (!sling.frame) sling.frame=requestAnimationFrame(slingFrame);
}
function resetHand() {
  if (sling.frame) cancelAnimationFrame(sling.frame);
  if (sling.stage==='joined') {
    sling.B=null;
    ribbonCanvas.width=ribbonCanvas.height=1;
  }
  sling.stage='rest'; sling.frame=0; sling.hand=null;
  home('pickCard').classList.remove('casting','holding','waiting');
  showRibbon();
}
function cancelPin() {
  if (sling.stage==='held') resetHand();
}
function flingBand(t=performance.now(),format='free') {
  if (pull.hidden || !startup.hidden || home('pickCard').hidden || !['rest','held'].includes(sling.stage)) return;
  if (sling.stage==='held') heldRibbon(t);
  const card=home('pickCard');
  card.classList.remove('holding');
  card.classList.add('casting');
  if (sling.frame) cancelAnimationFrame(sling.frame);
  const {seed,n,toss}=sling.B;
  prep=startBuild(seed,n,toss);
  Object.assign(sling,{stage:'air',format,origin:sling.view,pending:1/120,last:t,hand:null,snap:false});
  slingFrame(t);
  chooseRace('throw');
}
function grabPin(e) {
  if (sling.stage!=='rest' || !e.isPrimary || e.button!==0 || !startup.hidden || pull.hidden) return;
  e.preventDefault();
  e.currentTarget.setPointerCapture(e.pointerId);
  const {B,view}=sling;
  let nearest=Infinity,index=0,grab;
  for(let i=0;i<B.n;i++) {
    const p=ribbonPoint(B,i,view), d=(p.x-e.clientX)**2+(p.y-e.clientY)**2;
    if (d<nearest) {nearest=d;index=i;grab=p;}
  }
  const spring=()=>({t:e.timeStamp,lag:0,speed:0});
  sling.stage='held';
  sling.hand={id:e.pointerId,x0:e.clientX,y0:e.clientY,origin:view,grab,index,at:index/B.n,
    unit:B.n*grab.k,x:0,z:0,vx:0,vz:0,t:e.timeStamp,xSpring:spring(),zSpring:spring()};
  requestSling();
  // Download ahead without running the renderer during the gesture.
  primeGame();
}
function dragPin(e) {
  const g=sling.hand;
  if (!g || g.id!==e.pointerId) return;
  const sample=p=>{
    const x=p.clientX-g.x0, y=g.y0-p.clientY;
    if (!g.moved && x*x+y*y<9) return;
    if (!g.moved) home('pickCard').classList.add('holding');
    g.moved=true;
    moveHand(g,x/g.unit,y/g.unit,p.timeStamp);
  };
  for (const p of e.getCoalescedEvents?.() || []) sample(p);
  sample(e);
  if (e.type==='pointerup') flingBand(e.timeStamp);
  else requestSling();
}
for(const target of [pull,home('throwBtn')]) {
  target.onpointerdown=grabPin;
  target.onpointermove=target.onpointerup=dragPin;
  target.onpointercancel=target.onlostpointercapture=e=>{if (sling.hand?.id===e.pointerId) cancelPin();};
}
addEventListener('blur',cancelPin);
addEventListener('resize',()=>{cancelPin();showRibbon()});
new ResizeObserver(showRibbon).observe(pull);

function showHome(shared, description, challenge) {
  pull.hidden=shared;
  const choices=home('playChoices');
  choices.classList.toggle('shared',shared);
  home('pitch').textContent=shared ? description : 'Flick the band. Race the track it makes.';
  home('throwBtn').querySelector('.who').textContent=challenge ? 'Race your friend' : shared ? 'View shared track' : 'Drop the band';
  home('throwBtn').querySelector('.sub').textContent=challenge ? 'Knockout challenge' : shared ? 'See the map and choose a race' : 'Flick to throw or tap to drop';
  home('ownBtn').hidden=!shared;
  home('sizeBtn').hidden=shared;
  home('sizeBtn').textContent=({s:'Small',m:'Medium',l:'Large'})[launch.size]+' band';
  home('sizeBtn').setAttribute('aria-label','Band size · '+home('sizeBtn').textContent);
  showRibbon();
}
function homeLink() {
  const code=location.hash.slice(1).split('~')[0];
  const linked=!!parseBand(code);
  const wx=code.endsWith('-storm') ? 'Storm' : code.endsWith('-showers') ? 'Showers' : 'Dry';
  showHome(linked,'Band '+code.replace(/-(storm|showers)$/,'')+' · '+wx,linked && location.hash.includes('~'));
  if (location.hash && !linked) home('pitch').textContent='This track link is incomplete. Try a new band.';
}
function dailyScore() {
  try {
    const days=JSON.parse(localStorage.getItem('rbgp-days'))||{};
    const wins=Object.values(days).filter(r=>r?.won).length;
    home('dayScore').textContent=wins ? wins+' '+(wins===1?'day':'days')+' won' : '';
  } catch {}
}
homeLink();
dailyScore();
home('throwBtn').onclick=e=>{
  if (pull.hidden) chooseRace('shared');
  else if (!e.detail) flingBand();   // pointer releases are handled on pointerup
};
home('knockoutBtn').onclick=()=>pull.hidden ? chooseRace('knockout') : flingBand(performance.now(),'knockout');
home('dropBtn').onclick=()=>pull.hidden ? chooseRace('free') : flingBand();
home('ownBtn').onclick=()=>chooseRace('new');
home('dailyBtn').onclick=()=>chooseRace('daily');
home('featBtn').onclick=()=>chooseRace('tracks');
home('settingsBtn').onclick=()=>chooseRace('settings');
home('sizeBtn').onclick=()=>{
  launch.size=({s:'m',m:'l',l:'s'})[launch.size];
  if (launch.stage!=='ready') return showHome(false);
  // The venue and seed have not changed. Only refit the loop.
  cancelPin();
  setSize(launch.size);
  prep=startBuild(seed,SIZES[launch.size],'',false);
  showBand();
};
function aimPin(x,y) {
  launch.swing=Math.max(-100,Math.min(100,Math.round(x)));
  launch.twist=Math.max(-100,Math.min(100,Math.round(y)));
  showRibbon();
}
addEventListener('keydown',e=>{
  if (e.key==='Escape' && sling.stage==='held') { cancelPin(); e.stopImmediatePropagation(); return; }
  if (home('pickCard').hidden || !startup.hidden || e.altKey || e.metaKey || e.ctrlKey) return;
  if ((e.key==='Enter' || e.key===' ') && document.activeElement===document.body) {
    e.preventDefault(); home('throwBtn').click();
  } else if (document.activeElement===home('throwBtn') && !pull.hidden && e.key.startsWith('Arrow')) {
    e.preventDefault(); e.stopImmediatePropagation();
    aimPin(launch.swing+(e.key==='ArrowRight'?10:e.key==='ArrowLeft'?-10:0),
      launch.twist+(e.key==='ArrowUp'?10:e.key==='ArrowDown'?-10:0));
    primeGame();
  }
});
addEventListener('hashchange',()=>{
  if (launch.stage==='idle') { homeLink(); chooseRace(location.hash ? 'shared' : 'home',true); }
});
addEventListener('gamepadconnected', warmGame);
if (!matchMedia('(pointer:coarse)').matches) home('throwBtn').focus({preventScroll:true});
const initialURL=new URL(location.href);
const resume=initialURL.searchParams.get('resumeRace');
if (resume) {
  initialURL.searchParams.delete('resumeRace');
  history.replaceState(history.state,'',initialURL);
  chooseRace(['free','knockout','throw','daily','shared'].includes(resume) ? resume : 'home', true);
} else if (parseBand(location.hash.slice(1).split('~')[0]) || initialURL.searchParams.has('preload')) warmGame();
