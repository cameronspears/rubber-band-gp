// The track, cars, lights and replay poses come from the game. No WebGL renderer
// or WebGL render targets are used as sources by these passes.
async function initNativeScene(surface) {
  const adapter=await navigator.gpu?.requestAdapter({powerPreference:'high-performance'});
  if (!adapter || adapter.info.isFallbackAdapter) throw Error('A hardware WebGPU adapter is required');
  const device=await adapter.requestDevice({requiredFeatures:adapter.features.has('float32-filterable')?['float32-filterable']:[]});
  const ctx=canvas.getContext('webgpu'),format=navigator.gpu.getPreferredCanvasFormat();
  ctx.configure({device,format,alphaMode:'opaque'});
  surface.adapter=adapter.info.architecture;
  surface.frames=0;
  device.addEventListener('uncapturederror',e=>{if(!surface.failure){surface.failure=e.error.message;console.error(surface.failure)}});
  device.lost.then(info=>{surface.failure=info.message||'Device lost'});
  device.pushErrorScope('validation');
  const prepare=createNativeGeometry(device), mapView=createNativeTextures(device);
  const finish=createNativePost(device,format,createNativeWeather(device,format));
  const code=`diagnostic(off, derivative_uniformity);
struct View {
  vp:mat4x4f, light:mat4x4f, inverse:mat4x4f, eye:vec4f, sun:vec4f, flood:vec4f, film:vec4f,roadInfo:vec4f,zebra:array<vec4f,3>,beams:array<vec4f,4>
}
struct Draw {
  model:mat4x4f, color:vec4f, surface:vec4f, uv:vec4f, flags:vec4f, bones:array<mat4x4f,5>
}
@group(0) @binding(0) var<uniform> scene:View;
@group(0) @binding(1) var lamps:texture_2d<f32>;
@group(0) @binding(2) var linearWrap:sampler;
@group(0) @binding(3) var shadow:texture_depth_2d;
@group(0) @binding(4) var pcf:sampler_comparison;
@group(0) @binding(5) var history:texture_2d<f32>;
@group(1) @binding(0) var<uniform> obj:Draw;
@group(1) @binding(1) var tex:texture_2d<f32>;
@group(1) @binding(2) var relief:texture_2d<f32>;
${NATIVE_CAR}
${NATIVE_CITY}
${NATIVE_ROAD}
struct Out {
  @builtin(position) clip:vec4f,@location(0) world:vec3f,@location(1) normal:vec3f,
  @location(2) uv:vec2f,@location(3) color:vec3f,@location(4) local:vec3f,@location(5) ln:vec3f,@location(6) road:vec4f
}
struct Input {
  @location(0) p:vec3f,@location(1) n:vec3f,@location(2) uv:vec2f,@location(3) color:vec3f,
  @location(4) a:vec4f,@location(5) b:vec4f,@location(6) c:vec4f,@location(7) d:vec4f,
  @location(8) tint:vec3f,@location(9) joint:vec4f,@location(10) road:vec4f
}
// Remove unused transform branches at pipeline creation. A non-instanced
// draw already has its complete transform in the object uniform.
override transformMode:u32;
fn worldMatrix(i:Input)->mat4x4f {
  if(transformMode==0u){return obj.model;}
  if(transformMode==2u){return obj.model*obj.bones[u32(i.joint.x)];}
  return cityCard(obj.model*mat4x4f(i.a,i.b,i.c,i.d),obj.surface.x,scene.eye.xyz);
}
fn clipSpace(p:vec4f)->vec4f{return vec4f(p.xy,(p.z+p.w)*.5,p.w);}
@vertex fn vs(i:Input)->Out{
  let m=worldMatrix(i);let p=m*vec4f(i.p,1.);
  let a=m[0].xyz;let b=m[1].xyz;let c=m[2].xyz;
  let n=normalize(mat3x3f(a/max(dot(a,a),1e-9),b/max(dot(b,b),1e-9),c/max(dot(c,c),1e-9))*i.n);
  return Out(clipSpace(scene.vp*p),p.xyz,n,i.uv,i.color*i.tint,i.p,i.n,i.road);
}
@vertex fn caster(i:Input)->@builtin(position) vec4f{
  return clipSpace(scene.light*worldMatrix(i)*vec4f(i.p,1.));
}
// The original lamp geometry has six identical positions per lamp.
// Expand them in camera space so the glow stays centred behind the fixture.
@vertex fn haloVS(i:Input)->Out {
  let radial=i.uv*2.-1.;
  var q=clipSpace(scene.vp*obj.model*vec4f(i.p,1.));
  let rows=transpose(scene.vp);
  let extent=4.5*radial*vec2f(length(rows[0].xyz),length(rows[1].xyz));
  q=vec4f(q.xy+extent,q.zw);
  var out:Out;
  out.clip=q;
  out.uv=radial;
  out.world.x=1.-smoothstep(100.,540.,q.w);
  return out;
}
@fragment fn haloFS(i:Out)->@location(0) vec4f{
  let r=dot(i.uv,i.uv);
  let a=max(0.,1.-r);
  let cover=scene.roadInfo.w;
  let tint=mix(vec3f(.76,.88,1.),vec3f(1.55,.76,.29),cover);
  return vec4f(tint*(.032+.085*cover)*i.world.x*a*a/(.028+r),0.);
}
fn skyLight(r:vec3f)->vec3f{
  let x=saturate(r.y);let night=scene.sun.w;
  let cloud=sin(15.*r.z+sin(27.*r.x)+scene.film.w*.019)*sin(36.*r.y+2.*r.x);
  let blue=mix(vec3f(1.52,1.75,2.),vec3f(.21,.48,1.),sqrt(x));
  let overcast=mix(vec3f(1.15,1.24,1.43),vec3f(.026,.036,.051),night)*(1.+.13*cloud);
  let disk=pow(max(dot(r,scene.sun.xyz),0.),750.)*16.;
  return mix(blue+disk,overcast,max(night,scene.eye.w));
}
@vertex fn full(@builtin(vertex_index) i:u32)->@builtin(position) vec4f{
  return vec4f(vec2f(f32((i<<1u)&2u),f32(i&2u))*2.-1.,1.,1.);
}
@fragment fn atmosphere(@builtin(position) p:vec4f)->@location(0) vec4f{
  let uv=p.xy/scene.film.xy;
  let q=scene.inverse*vec4f(uv*vec2f(2.,-2.)+vec2f(-1.,1.),0.,1.);
  return vec4f(skyLight(normalize(q.xyz/q.w-scene.eye.xyz)),1.);
}
override family:u32;
@fragment fn shade(i:Out,@builtin(front_facing) front:bool)->@location(0) vec4f{
  let k=obj.surface.x;let night=scene.sun.w;let wet=scene.eye.w;
  let p=i.world;let eye=scene.eye.xyz-p;let v=normalize(eye);
  var n=normalize(i.normal)*select(-1.,1.,front);
  let scan=obj.flags.w>0.;
  let uv=select(i.uv*obj.uv.xy+obj.uv.zw,p.xz/max(.01,obj.flags.w),scan);
  let raw=textureSample(tex,linearWrap,uv);
  var base=obj.color.rgb*i.color*raw.rgb;
  var alpha=raw.a*obj.color.a;
  // The baked contact shadow is an unlit alpha mask. Reflections here
  // would light the road underneath the car.
  if(k==9.){return vec4f(base,alpha);}
  var rough=obj.surface.y;let metal=obj.surface.z;
  if(scan){
    base*=2.;
    let bump=textureSample(relief,linearWrap,uv).xy-.5;
    n=normalize(n+vec3f(bump.x,0.,bump.y)*.36);
  }
  if(family==1u){
    base=carPaint(base,i.local,i.ln,k,wet,obj.surface.w);
    base=decalCar(base,i.local,i.ln,k,obj.surface.w);
  }
  if(family==3u){
    let c=citySurface(base,p,n,i.uv,k,night); base=c.rgb;alpha*=c.a;
    if(k==15.||k==16.){if(alpha<.45){discard;}}
  }
  if(family>=3u && alpha<obj.flags.y){discard;}
  if(k==18. && scene.roadInfo.y>.5){
    let dirt=roadPave(p.xz*1.7)*.38+.72;
    base=vec3f(.125,.12,.117)*dirt*(1.-.52*wet);
    rough=.7;
  }
  var mirror=0.;
  if(family==2u){
    let road=asphalt(base,p,n,i.uv,wet,i.road);base=road.rgb;mirror=road.w;
    rough=mix(rough,.14,wet);
  }
  let lp=scene.light*vec4f(p,1.);
  let sm=lp.xyz/lp.w*vec3f(.5,-.5,.5)+.5;
  var vis=1.;
  if(all(sm>vec3f(0.))&&all(sm<vec3f(1.))){
    vis=textureSampleCompareLevel(shadow,pcf,sm.xy,sm.z-.00035);
  }
  let luv=(p.xz-scene.flood.xy)*scene.flood.zw;
  let f=textureSampleLevel(lamps,linearWrap,clamp(luv,vec2f(.001),vec2f(.999)),0.);
  let light=min(f.x,1.6)*smoothstep(-2.,4.,f.y/max(f.x,.001)-p.y);
  let lambert=max(dot(n,scene.sun.xyz),0.);
  let sky=clamp(.54+.46*n.y,.08,1.);
  let ambient=mix(vec3f(.62,.617,.64)*sky+.13,vec3f(.059,.075,.123)*sky+.029,night);
  let direct=mix(vec3f(3.5,3.07,2.61)*lambert*(1.-.78*wet),vec3f(.80,.80,.92)*light*(.35+.65*sky),night)*vis;
  let r=reflect(-v,n);
  let fres=pow(1.-saturate(dot(n,v)),5.);
  let env=skyLight(r)*mix(.09,.86,smoothstep(-.25,.38,r.y));
  let highlight=pow(saturate(dot(normalize(scene.sun.xyz+v),n)),mix(190.,6.,rough));
  var col=base*(ambient+direct)*(1.-.53*metal);
  col+=mix(vec3f(.04),base,metal)*(1.-rough)*(env+direct*highlight*3.);
  col+=env*fres*(1.-rough)*.55;
  if(family==1u){col=carGloss(col,base,p,n,v,k,wet,night,uv);}
  if(family==2u && wet>0.){
    let st=i.clip.xy/scene.film.xy;
    let delta=max(0.,st.y-.44);
    let q=clamp(st-vec2f(n.x*.045,delta*1.41+n.z*.06),vec2f(.002),vec2f(.998));
    let wave=fract(sin(dot(p.xz,vec2f(11.7,35.4)))*845.123)-.5;
    let spread=vec2f(.004,.045)*wave;
    let refl=(textureSampleLevel(history,linearWrap,q+spread,0.).rgb+
              textureSampleLevel(history,linearWrap,q-spread,0.).rgb)*.5;
    let trans=clamp(mirror*(.12+.41*fres),0.,.63)*scene.film.z;
    col=mix(col,refl,trans);
    // Project the nearest four working lamps below the local road plane.
    if(night>.0 && length(eye)<60.){
      let rel=-eye.xz;
      let h=max(.1,eye.y);
      let dist=length(rel);
      let grain=roadPave(vec2f(i.road.x*5.6,i.uv.y*112.))-.5;
      let spread=1./(.09+.031*dist);
      var glint=0.;
      for(var j=0;j<4;j++){
        let beam=scene.beams[j];
        let along=dot(rel,beam.xy);
        let across=dot(rel,vec2f(beam.y,-beam.x));
        let dy=along*beam.z*(beam.w-p.y+h)-h;
        let b=vec2f(across,.26*dy)*spread+vec2f(1.62*grain,0.);
        let lobe=1./(1.+dot(b,b));
        glint+=lobe*lobe*smoothstep(1.,5.,along)*smoothstep(.006,.016,beam.z);
      }
      let sparkle=clamp(1.+grain*2.1+(raw.g-.5)*2.,.12,2.);
      col+=mix(vec3f(1.,.48,.16),vec3f(1.,.72,.39),smoothstep(.78,1.22,light))
        * (glint*4.1*mirror*sparkle*light*(1.-smoothstep(25.,56.,dist)));
    }
  }
  if(k==5.){col*=mix(vec3f(.66,.65,.66),vec3f(.91,1.,1.12),night);}
  if(k==6.){col=base;}
  if(k==7.){col=base*vec3f(5.,3.85,2.4);}
  if(k>=11. && k<=14.){col+=base*night*.8;}
  // Asphalt, concrete and masonry reflect warm light into shaded walls.
  if(k>=10. && k<=14.){col*=mix(vec3f(1.13,.99,.82),vec3f(1.),night);}
  let fog=1.-exp(-length(eye)*mix(.00085,.005,wet));
  col=mix(col,skyLight(-v),fog);
  return vec4f(max(col,vec3f(0.)),select(obj.flags.x+sky,alpha,obj.color.a<1.||k==17.||k==8.));
}`;
  const module=device.createShaderModule({label:'S-25 scene',code});
  const globals=device.createBindGroupLayout({entries:[
    {binding:0,visibility:3,buffer:{}},
    {binding:1,visibility:2,texture:{}},{binding:2,visibility:2,sampler:{}},
    {binding:3,visibility:2,texture:{sampleType:'depth'}},{binding:4,visibility:2,sampler:{type:'comparison'}},
    {binding:5,visibility:2,texture:{}},{binding:6,visibility:2,texture:{}},{binding:7,visibility:2,buffer:{}}
  ]});
  const local=device.createBindGroupLayout({entries:[
    {binding:0,visibility:3,buffer:{hasDynamicOffset:true}},
    {binding:1,visibility:2,texture:{}},{binding:2,visibility:2,texture:{}}
  ]});
  const pipelineLayout=device.createPipelineLayout({bindGroupLayouts:[globals,local]});
  const skyPipeline=device.createRenderPipeline({
    layout:device.createPipelineLayout({bindGroupLayouts:[globals]}),
    multisample:{count:4},vertex:{module,entryPoint:'full'},fragment:{module,entryPoint:'atmosphere',targets:[{format:'rgba16float'}]},
    depthStencil:{format:'depth32float',depthWriteEnabled:false,depthCompare:'less-equal'}
  });
  const validation=await device.popErrorScope();
  if(validation)throw Error(validation.message);
  const sampler=device.createSampler({addressModeU:'repeat',addressModeV:'repeat',magFilter:'linear',minFilter:'linear',mipmapFilter:'linear',maxAnisotropy:8});
  const compare=device.createSampler({compare:'less-equal',minFilter:'linear',magFilter:'linear'});
  const uniform=size=>device.createBuffer({size,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST});
  const frame=new Float32Array(96),draws=new Float32Array(128*8192);
  const frameBuffer=uniform(frame.byteLength), drawBuffer=uniform(draws.byteLength);
  const sheet=nativeDecals(),rects=uniform(sheet.byteLength);
  device.queue.writeBuffer(rects,0,sheet);
  const target=(w,h,format='rgba16float',sampleCount=1)=>device.createTexture({size:[w,h],format,sampleCount,usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.TEXTURE_BINDING});
  const dummy=target(1,1,'depth32float').createView();
  const bind=(layout,items)=>device.createBindGroup({layout,entries:items.map((resource,binding)=>({resource,binding}))});
  const materials=new WeakMap(),pipelines=new Map(),kinds=new Map();
  const frustum=new THREE.Frustum(),lightBox=new THREE.Frustum(),vp=new THREE.Matrix4(),inv=new THREE.Matrix4(),light=new THREE.Matrix4();
  const joint=new THREE.Matrix4(),white=new THREE.Color(1,1,1);
  const names=['position','normal','uv','color','instanceMatrix','instanceColor','skinIndex','aRoad'];
  const types={'lit-grass-scan':18,tarmac:5,lamp:7,built:10,tower:11,town:12,block:13,modern:14,fence:17,
    'lit-crowd':15,'lit-livery-paint':1,'lit-livery-carbon':2,'lit-wheel':3,'lit-helm-shell':4};
  function identify(){
    for(const [name,m] of Object.entries({...mats,...sceneryMats()})){
      if(m?.isMaterial && types[name]) kinds.set(m,types[name]);
    }
  }
  let color,previous,sunMap,cachedTrack,msColor,msDepth;
  // The two history textures trade roles. Reuse their views and bind groups.
  const views=new WeakMap(), bindings=new WeakMap();
  function viewOf(texture){
    let v=views.get(texture);
    if(!v){v=texture.createView();views.set(texture,v);}
    return v;
  }
  function globalsFor(shadow){
    const lights=mapView(FLOOD.u.tFlood.value), livery=mapView(LIVERY.u.value);
    const history=viewOf(previous);
    let cached=bindings.get(history);
    if(!cached || cached.shadow!==shadow || cached.lights!==lights || cached.livery!==livery){
      const make=z=>bind(globals,[{buffer:frameBuffer},lights,sampler,z,compare,history,livery,{buffer:rects}]);
      cached={shadow,lights,livery,main:make(shadow),depth:make(dummy)};
      bindings.set(history,cached);
    }
    return cached;
  }
  const cars=new WeakMap();
  function classify(m){
    if(m===CAR_AO.mat)return 9;
    if(!kinds.has(m)){
      const key=m.customProgramCacheKey();
      kinds.set(m,types[key]|| (key.startsWith('imp-')?16:m.transparent?8:m.isMeshBasicMaterial?6:0));
    }
    return kinds.get(m);
  }
  const layoutIds=new WeakMap(), layouts=new Map();
  function drawPipeline(g,mode,side,transformMode,family=0){
    let id=layoutIds.get(g.layouts);
    if(!id){
      const signature=JSON.stringify(g.layouts);
      if(!layouts.has(signature))layouts.set(signature,layouts.size+1);
      id=layouts.get(signature);
      layoutIds.set(g.layouts,id);
    }
    const key=(id<<10)|(transformMode<<8)|(mode<<6)|(side<<4)|family;
    if(pipelines.has(key))return pipelines.get(key);
    const cast=mode===2,halo=family===5;
    const desc={layout:pipelineLayout,vertex:{module,entryPoint:cast?'caster':halo?'haloVS':'vs',buffers:g.layouts,constants:halo?{}:{transformMode}},
      primitive:{cullMode:side===THREE.DoubleSide?'none':side===THREE.BackSide?'front':'back'},
      depthStencil:{format:'depth32float',depthWriteEnabled:mode!==1,depthCompare:'less-equal',depthBias:cast?1:0,depthBiasSlopeScale:cast?1.5:0}};
    const blend=mode===1?{color:{srcFactor:halo?'one':'src-alpha',dstFactor:halo?'one':'one-minus-src-alpha'},alpha:{srcFactor:'zero',dstFactor:'one'}}:undefined;
    desc.multisample={count:cast?1:4};
    if(!cast)desc.fragment={module,entryPoint:halo?'haloFS':'shade',constants:halo?{}:{family},targets:[{format:'rgba16float',blend}]};
    const pipeline=device.createRenderPipeline(desc);
    pipelines.set(key,pipeline);
    return pipeline;
  }
  const visible=[],transparent=[],casters=[];
  function collect(o){
    if(!o.isMesh || o===sky || !o.geometry.attributes.position || o===GRASS.mesh || o.count===0)return;
    const main=o.layers.test(cam.layers)&&(!o.frustumCulled||frustum.intersectsObject(o));
    const cast=o.castShadow && lightBox.intersectsObject(o);
    if(!main && !cast)return;
    const carInfo=cars.get(o);
    const transformMode=o.isSkinnedMesh?2:o.isInstancedMesh?1:0;
    function part(m,range){
      if(!m?.visible)return;
      const k=o.crowd?(o.geometry===scnMats.card?15:0):classify(m),scan=m.userData.scan;
      const hasScan=scan?.U.uScan.value;
      const tex=mapView(hasScan?scan.U.tDet.value:m.map);
      const normal=mapView(hasScan?scan.U.tNrm.value:m.normalMap??m.bumpMap);
      let item=materials.get(m);
      if(!item||item.tex!==tex||item.normal!==normal){
        item={tex,normal,group:bind(local,[{buffer:drawBuffer,size:512},tex,normal])};
        materials.set(m,item);
      }
      const g=prepare(o,names,range);
      if(!g.count || !g.instances)return;
      const offset=cursor;cursor+=128;
      if(cursor>draws.length)throw Error('Native draw capacity exceeded');
      o.matrixWorld.toArray(draws,offset);
      (m.color||white).toArray(draws,offset+16);
      draws[offset+19]=m.opacity;
      draws.set([k,m.roughness??.8,m.metalness||0,carInfo?.team??10,
        m.map?.repeat?.x??1,m.map?.repeat?.y??1,m.map?.offset?.x??0,m.map?.offset?.y??0,
        carInfo?.motion||0,m.alphaTest||0,+!!o.isSkinnedMesh,hasScan?scan.tile:0],offset+20);
      if(o.isSkinnedMesh){
        const s=o.skeleton;
        for(let j=0;j<s.bones.length;j++){
          joint.multiplyMatrices(o.bindMatrixInverse,s.bones[j].matrixWorld).multiply(s.boneInverses[j]).multiply(o.bindMatrix).toArray(draws,offset+32+16*j);
        }
      }
      const rec={g,group:item.group,offset:4*offset};
      if(main){
        const blend=m.transparent||k===17;
        const family=m===lampHalo?5:k>=1&&k<=4?1:k===5?2:k>=10&&k<=17?3:m.alphaTest?4:0;
        rec.pipe=drawPipeline(g,blend?1:0,m.side,transformMode,family);
        (blend?transparent:visible).push(rec);
      }
      if(cast){
        rec.shadow=drawPipeline(g,2,m.shadowSide??m.side,transformMode);
        casters.push(rec);
      }
    }
    if(Array.isArray(o.material)){
      for(const range of o.geometry.groups)part(o.material[range.materialIndex],range);
    }else part(o.material);
  }
  let cursor=0;
  function renderList(pass,list,cast=false){
    let last;
    const state={vertices:[],index:null,format:null};
    for(const item of list){
      const pipe=cast?item.shadow:item.pipe;
      if(last!==pipe){pass.setPipeline(pipe);last=pipe;}
      pass.setBindGroup(1,item.group,[item.offset]);item.g.draw(pass,state);
    }
  }
  // During a race, space requests from the start of this frame. The timer
  // overlaps the draw. Only the browser callback advances simulation time.
  // nextFrame runs before submission, so reserve one slot on the direct path.
  let outstanding=0, resume=null;
  function schedule(fn,limit){
    if(outstanding<limit)requestAnimationFrame(fn);
    else resume=fn;
  }
  surface.nextFrame=fn=>{
    if(phase==='racing'||phase==='replay')setTimeout(schedule,5,fn,4);
    else schedule(fn,3);
  };
  surface.draw=()=>{
    if(surface.failure)throw Error(surface.failure);
    const w=post.rt.width,h=post.rt.height;
    const resized=color?.width!==w||color.height!==h;
    if(resized){
      color?.destroy();previous?.destroy();
      msColor?.destroy();msDepth?.destroy();
      msColor=target(w,h,'rgba16float',4);msDepth=target(w,h,'depth32float',4);
      color=target(w,h);previous=target(w,h);
    }
    if(track!==cachedTrack){cachedTrack=track;identify();}
    for(const c of race?.cars||[]){
      const m=c===car?carMesh:c.mesh;
      if(!m||cars.has(m))continue;
      const team=TEAM_COLS.indexOf(c.drv?.color??track.color);
      const info={team:team<0?10:team,motion:2};
      m.traverse(x=>cars.set(x,info));
      for(const {wm} of m.userData.wheels)cars.set(wm,{...info,motion:4});
    }
    scene.updateMatrixWorld();cam.updateMatrixWorld();sun.target.updateMatrixWorld();
    sun.shadow.updateMatrices(sun);
    const sunSize=sun.shadow.mapSize.x;
    if(sunMap?.width!==sunSize){sunMap?.destroy();sunMap=target(sunSize,sunSize,'depth32float');}
    const sc=sun.shadow.camera;
    light.multiplyMatrices(sc.projectionMatrix,sc.matrixWorldInverse);lightBox.setFromProjectionMatrix(light);
    const [jx,jy]=post.jit[post.frame%8],p=cam.projectionMatrix.elements;
    p[8]+=2*jx/w;p[9]+=2*jy/h;
    vp.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse);frustum.setFromProjectionMatrix(vp);
    p[8]-=2*jx/w;p[9]-=2*jy/h;
    vp.toArray(frame);light.toArray(frame,16);inv.copy(vp).invert().toArray(frame,32);
    cam.position.toArray(frame,48);frame[51]=Math.min(1,Math.sqrt(look.rain||0));
    SUN_DIR.toArray(frame,52);frame[55]=TOD.t.night;
    FLOOD.u.uFloodWin.value.toArray(frame,56);frame.set([w,h,+!(resized||post.cut),worldTime.value],60);
    frame.set([STREET_U.grid.value,STREET_U.city.value,STREET_U.on.value,COVER.value],64);frame.set(STREET_U.z.value,68);
    if (TOD.t.night && track?.roadLamps) {
      roadLamps(track);
      frame.set(roadBeams.value,80);
    }
    visible.length=transparent.length=casters.length=cursor=0;
    scene.traverseVisible(collect);
    device.queue.writeBuffer(frameBuffer,0,frame);
    if(cursor)device.queue.writeBuffer(drawBuffer,0,draws,0,cursor);
    const encoder=device.createCommandEncoder();
    const z=view=>({view,depthLoadOp:'clear',depthClearValue:1,depthStoreOp:'store'});
    const view=viewOf(sunMap), common=globalsFor(view);
    const shadows=encoder.beginRenderPass({colorAttachments:[],depthStencilAttachment:z(view)});
    shadows.setBindGroup(0,common.depth);renderList(shadows,casters,true);shadows.end();
    const hdr=viewOf(color),depthView=viewOf(msDepth);
    const pass=encoder.beginRenderPass({colorAttachments:[{view:viewOf(msColor),resolveTarget:hdr,loadOp:'clear',storeOp:'discard'}],depthStencilAttachment:z(depthView)});
    pass.setBindGroup(0,common.main);
    renderList(pass,visible);
    // Shade sky only where the depth test still sees the far plane.
    pass.setPipeline(skyPipeline);pass.draw(3);
    renderList(pass,transparent);pass.end();
    // Read sample zero in place, exactly as the separate depth resolve did.
    const screen=ctx.getCurrentTexture().createView();
    finish(encoder,hdr,depthView,screen,canvas.width,canvas.height,w,h);
    device.queue.submit([encoder.finish()]);
    [previous,color]=[color,previous];

    outstanding++;
    device.queue.onSubmittedWorkDone().then(()=>{
      outstanding--;
      if(resume){requestAnimationFrame(resume);resume=null;}
    });
    surface.frames++;post.frame++;
    surface.stats={visible:visible.length,transparent:transparent.length,casters:casters.length,pipelines:pipelines.size};
  };
}
