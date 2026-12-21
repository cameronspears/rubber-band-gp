// Experimental WebGPU finish. The scene stays on Three's GLSL renderer.
// Transfer camera colours and depth on the GPU, never through JS pixels.
async function createRaceGPU(fail) {
  const adapter = await navigator.gpu?.requestAdapter({powerPreference:'high-performance'});
  if (!adapter || adapter.info?.isFallbackAdapter) throw Error('Hardware WebGPU unavailable');
  const device = await adapter.requestDevice();
  device.lost.then(info=>fail(info.message || 'WebGPU device lost'));
  device.addEventListener('uncapturederror',e=>fail(e.error.message));
  device.pushErrorScope('validation');
  const view=document.createElement('canvas'), ctx=view.getContext('webgpu');
  view.style.cssText='position:fixed;inset:0;width:100%;height:100%;pointer-events:none';
  view.setAttribute('aria-hidden','true');
  view.hidden=true;
  const format=navigator.gpu.getPreferredCanvasFormat();
  ctx.configure({device,format,alphaMode:'opaque'});
  const layout=device.createBindGroupLayout({entries:[
    {binding:0,visibility:3,buffer:{}},
    {binding:1,visibility:1,texture:{}},
    {binding:2,visibility:1,sampler:{}},
    {binding:3,visibility:2,texture:{}},
    {binding:4,visibility:2,texture:{}}
  ]});
  const common=`
    struct FrameInfo { window:vec4f, film:vec4f }
    @group(0) @binding(0) var<uniform> info:FrameInfo;
    @group(0) @binding(1) var lamps:texture_2d<f32>;
    @group(0) @binding(2) var linearClamp:sampler;
    @group(0) @binding(3) var distanceMap:texture_2d<f32>;
    @group(0) @binding(4) var image:texture_2d<f32>;
    fn lampAt(p:vec3f)->f32 {
      let f=textureSampleLevel(lamps,linearClamp,(p.xz-info.window.xy)*info.window.zw,0.);
      return min(1.45,f.r)*smoothstep(-2.,5.,f.g/max(.001,f.r)-p.y);
    }
    fn behind(pos:vec4f,w:f32)->f32 {
      let size=textureDimensions(distanceMap);
      let pixel=vec2u(pos.xy/info.film.xy*vec2f(size));
      let b=vec3u(round(textureLoad(distanceMap,pixel,0).rgb*255.));
      let d=bitcast<f32>((b.r<<24u)|(b.g<<16u)|(b.b<<8u));
      let k=info.film.z;
      let z=select(exp2(d*k)-1.,-k/max(d,1e-30),k<0.);
      return smoothstep(0.,1.5,z-w);
    }`;
  const api={device,format,layout,common};
  const air=gpuAir(api), mist=gpuSpray(api);
  const module=device.createShaderModule({label:'Film',code:common+`
    @vertex fn vs(@builtin(vertex_index) i:u32)->@builtin(position) vec4f {
      return vec4f(vec2f(f32((i<<1u)&2u),f32(i&2u))*2.-1.,0.,1.);
    }
    @fragment fn fs(@builtin(position) p:vec4f)->@location(0) vec4f {
      let c=textureLoad(image,vec2u(p.xy),0).rgb;
      let xy=vec2f(p.x,info.film.y-p.y)+info.film.w;
      let n=fract(sin(dot(xy,vec2f(12.9898,78.233)))*43758.5453)-.5;
      return vec4f(c+n*(1./255.+.022*sqrt(c)*(1.-c)),1.);
    }`});
  const finish=device.createRenderPipeline({layout:device.createPipelineLayout({bindGroupLayouts:[layout]}),
    vertex:{module,entryPoint:'vs'},fragment:{module,entryPoint:'fs',targets:[{format}]}});
  const err=await device.popErrorScope();
  if(err) throw err;
  const depth=new THREE.FullScreenQuad(new THREE.ShaderMaterial({
    uniforms:{src:{value:null}},vertexShader:QUAD_UV,depthTest:false,depthWrite:false,
    fragmentShader:`uniform highp sampler2D src;
      void main(){
        uint x=floatBitsToUint(texelFetch(src,ivec2(gl_FragCoord.xy),0).r);
        gl_FragColor=vec4(vec3(uvec3(x>>24u,x>>16u,x>>8u)&255u)/255.,1.);
      }`
  }));
  const frame=new Float32Array(8), buffer=device.createBuffer({size:32,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST});
  const sampler=device.createSampler({minFilter:'linear',magFilter:'linear'});
  const vp=new THREE.Vector4();
  let sceneColor,sceneDepth,lights,flood,group;
  function fit(old,w,h,fmt='rgba8unorm'){
    if (old?.width===w && old.height===h && old.format===fmt) return old;
    old?.destroy();
    group=null;
    return device.createTexture({size:[w,h],format:fmt,usage:GPUTextureUsage.COPY_DST|GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.RENDER_ATTACHMENT});
  }
  canvas.after(view);
  return {view,adapter:adapter.info?.architecture,frames:0,draw(){
    const {width:w,height:h}=canvas, dw=post.rt.width,dh=post.rt.height;
    if(view.width!==w || view.height!==h){ view.width=w; view.height=h; }
    sceneColor=fit(sceneColor,w,h);
    sceneDepth=fit(sceneDepth,dw,dh);
    device.queue.copyExternalImageToTexture({source:canvas},{texture:sceneColor},[w,h]);
    if(rainMesh.visible || airMesh.visible || spray.mesh.geometry.instanceCount){
      renderer.getViewport(vp);
      const pr=renderer.getPixelRatio();
      renderer.setViewport(0,0,dw/pr,dh/pr);
      depth.material.uniforms.src.value=post.rt.depthTexture;
      try { depth.render(renderer); } finally { renderer.setViewport(vp); }
      device.queue.copyExternalImageToTexture({source:canvas,origin:[0,h-dh]},{texture:sceneDepth},[dw,dh]);
    }
    if(flood!==FLOOD.u.tFlood.value){
      flood=FLOOD.u.tFlood.value;
      const {width,height,data}=flood.image;
      const step=data.byteLength/height;
      lights=fit(lights,width,height,step===width*8?'rgba16float':'rg16float');
      device.queue.writeTexture({texture:lights},data,{bytesPerRow:step},[width,height]);
    }
    FLOOD.u.uFloodWin.value.toArray(frame);
    frame[4]=w;frame[5]=h;frame[6]=DEPTH_K;frame[7]=filmSeed.value;
    device.queue.writeBuffer(buffer,0,frame);
    group??=device.createBindGroup({layout,entries:[{buffer},lights.createView(),sampler,sceneDepth.createView(),sceneColor.createView()].map((resource,binding)=>({resource,binding}))});
    const encoder=device.createCommandEncoder();
    const pass=encoder.beginRenderPass({colorAttachments:[{view:ctx.getCurrentTexture().createView(),loadOp:'clear',storeOp:'store'}]});
    pass.setPipeline(finish);pass.setBindGroup(0,group);pass.draw(3);
    air(pass);mist(pass);
    pass.end();
    device.queue.submit([encoder.finish()]);
    this.frames++;
    view.hidden=false;
  }};
}
function gpuAir({device,format,common,layout}) {
  // Rain first, then airborne dust. Both use the original per-endpoint seeds.
  const rain = rainMesh.geometry.attributes.seed, dust = airMesh.geometry.attributes.seed;
  const seeds = device.createBuffer({size:16*(rain.count+dust.count),usage:GPUBufferUsage.VERTEX|GPUBufferUsage.COPY_DST});
  device.queue.writeBuffer(seeds,0,rain.array);
  device.queue.writeBuffer(seeds,rain.array.byteLength,dust.array);
  const data = new Float32Array(52);
  const uniform = device.createBuffer({size:data.byteLength,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST});
  const local = device.createBindGroupLayout({entries:[{binding:0,visibility:GPUShaderStage.VERTEX,buffer:{}}]});
  const group = device.createBindGroup({layout:local,entries:[{binding:0,resource:{buffer:uniform}}]});
  const module = device.createShaderModule({label:'Rain and airborne dust',code:common+`
    struct Streaks {
      view:mat4x4f, proj:mat4x4f,
      rainCam:vec4f, rainVel:vec4f, dustCam:vec4f, dustVel:vec4f,
      windTimeLum:vec4f
    }
    @group(1) @binding(0) var<uniform> streak:Streaks;
    struct StreakOut {
      @builtin(position) pos:vec4f,
      @location(0) light:vec3f,
      @location(1) w:f32
    }
    fn wrapBox(p:vec3f, camera:vec3f, size:f32)->vec3f {
      let d=p-camera+vec3f(size*.5);
      return camera+(d-size*floor(d/size))-vec3f(size*.5);
    }
    @vertex fn streakVS(@location(0) seed:vec4f, @builtin(vertex_index) id:u32)->StreakOut {
      let tail=step(1.5,seed.w);
      var p:vec3f;
      var light:vec3f;
      if (id < ${rain.count}u) {
        let camera=streak.rainCam.xyz;
        let vel=vec3f(streak.windTimeLum.x,-${RAIN.fall.toFixed(1)},streak.windTimeLum.y);
        p=wrapBox(seed.xyz*${RAIN.box.toFixed(1)}+vel*streak.windTimeLum.z,camera,${RAIN.box.toFixed(1)});
        let flood=streak.rainVel.w;
        var glint=(.81+.38*seed.y)*(1.22-.44*tail);
        if (flood>0.) {
          glint=mix(1.,(.36+lampAt(p))*(1.25-.91*tail)*(.85+1.1*seed.y),flood);
        }
        p-=(vel-streak.rainVel.xyz)*${RAIN.shutter.toFixed(4)}*tail;
        let d=distance(p,camera);
        let a=glint*step(fract(seed.w),streak.rainCam.w)*smoothstep(1.,3.,d)
              *(1.-smoothstep(${(.3*RAIN.box).toFixed(1)},${(.5*RAIN.box).toFixed(1)},d));
        light=vec3f(.85,.9,1.)*streak.windTimeLum.w*a;
      } else {
        let camera=streak.dustCam.xyz;
        p=wrapBox(seed.xyz*${AIR.box.toFixed(1)},camera,${AIR.box.toFixed(1)});
        let d=distance(p,camera);
        let h=streak.proj*streak.view*vec4f(p,1.);
        let ndc=h.xy/max(h.w,.1)*vec2f(streak.dustVel.w,1.);
        let a=step(fract(seed.w),streak.dustCam.w)*(1.-tail)*smoothstep(1.5,4.,d)
              *(1.-smoothstep(${(.3*AIR.box).toFixed(1)},${(.5*AIR.box).toFixed(1)},d))
              *smoothstep(.45,1.1,length(ndc))*(1.-smoothstep(-1.,.5,p.y-camera.y));
        p+=streak.dustVel.xyz*${AIR.shutter.toFixed(4)}*tail;
        light=vec3f(${AIR.lum}*a);
      }
      let mv=streak.view*vec4f(p,1.);
      var clip=streak.proj*mv;
      ${REVZ?'':'clip.z=.5*(clip.z+clip.w);'}
      return StreakOut(clip,light,-mv.z);
    }
    @fragment fn streakFS(v:StreakOut)->@location(0) vec4f {
      return vec4f(v.light*behind(v.pos,v.w),1.);
    }`});
  const add={srcFactor:'one',dstFactor:'one'};
  const pipeline=device.createRenderPipeline({
    layout:device.createPipelineLayout({bindGroupLayouts:[layout,local]}),
    vertex:{module,entryPoint:'streakVS',buffers:[{arrayStride:16,attributes:[{shaderLocation:0,offset:0,format:'float32x4'}]}]},
    fragment:{module,entryPoint:'streakFS',targets:[{format,blend:{color:add,alpha:add}}]},
    primitive:{topology:'line-list'}
  });
  const r=rainMesh.material.uniforms, a=airMesh.material.uniforms;
  return pass=>{
    if (!rainMesh.visible && !airMesh.visible) return;
    cam.matrixWorldInverse.toArray(data,0);
    cam.projectionMatrix.toArray(data,16);
    r.uCam.value.toArray(data,32); data[35]=r.uAmt.value;
    r.uVel.value.toArray(data,36); data[39]=r.uFlood.value;
    a.uCam.value.toArray(data,40); data[43]=a.uAmt.value;
    a.uVel.value.toArray(data,44); data[47]=a.uAsp.value;
    r.uWind.value.toArray(data,48); data[50]=r.uTime.value; data[51]=r.uLum.value;
    device.queue.writeBuffer(uniform,0,data);
    pass.setPipeline(pipeline);
    pass.setBindGroup(1,group);
    pass.setVertexBuffer(0,seeds);
    pass.draw((rainMesh.visible?rain.count:0)+(airMesh.visible?dust.count:0),1,rainMesh.visible?0:rain.count);
  };
}
// Use the very same octagons, live particles and seeded turbulence as the WebGL path.
function gpuSpray({device,format,common,layout}) {
  const g = spray.mesh.geometry, {position,inst,alpha} = g.attributes;
  const {data,width,height} = spray.mesh.material.uniforms.tWake.value.image;
  const wake = device.createTexture({size:[width,height], format:'rgba8unorm',
    usage:GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST});
  device.queue.writeTexture({texture:wake},data,{bytesPerRow:4*width},[width,height]);
  const sampler = device.createSampler({addressModeU:'repeat',addressModeV:'repeat',magFilter:'linear',minFilter:'linear'});
  const u = new Float32Array(40);
  const buffer = (a,usage) => device.createBuffer({size:a.byteLength, usage:usage | GPUBufferUsage.COPY_DST});
  const corners = buffer(position.array,GPUBufferUsage.VERTEX), indices = buffer(g.index.array,GPUBufferUsage.INDEX);
  device.queue.writeBuffer(corners,0,position.array);
  device.queue.writeBuffer(indices,0,g.index.array);
  const particles = buffer(inst.array,GPUBufferUsage.VERTEX), opacity = buffer(alpha.array,GPUBufferUsage.VERTEX);
  const uniforms = buffer(u,GPUBufferUsage.UNIFORM);
  const local = device.createBindGroupLayout({entries:[
    {binding:0,visibility:GPUShaderStage.VERTEX,buffer:{}},
    {binding:1,visibility:GPUShaderStage.FRAGMENT,texture:{}},
    {binding:2,visibility:GPUShaderStage.FRAGMENT,sampler:{}}
  ]});
  const group = device.createBindGroup({layout:local,entries:[
    {binding:0,resource:{buffer:uniforms}},{binding:1,resource:wake.createView()},{binding:2,resource:sampler}
  ]});
  const module = device.createShaderModule({label:'Tyre spray',code:common + `
    struct SprayView { view:mat4x4f, proj:mat4x4f, eye:vec3f, flood:f32, sun:vec3f }
    @group(1) @binding(0) var<uniform> mist:SprayView;
    @group(1) @binding(1) var turbulence:texture_2d<f32>;
    @group(1) @binding(2) var repeatWake:sampler;
    // All vertices of a camera-facing card have the same clip W.
    // Screen-linear interpolation is exact. Depth, fade and shard strength
    // are constant for the entire card.
    struct Plume {
      @builtin(position) pos:vec4f,
      @location(0) @interpolate(linear) coord:vec4f, // disturbance UV, then card XY
      @location(1) @interpolate(linear) color:vec3f,
      @location(2) @interpolate(flat) card:vec3f // opacity, depth, droplet strength
    }
    @vertex fn vs(@location(0) q:vec2f,@location(1) p:vec4f,@location(2) a:vec2f) -> Plume {
      var out:Plume;
      let mv = mist.view * vec4f(p.xyz,1.);
      let d = -mv.z;
      if (d <= .35 || a.x == 0.) { out.pos = vec4f(2.,2.,2.,1.); return out; }
      let billow = smoothstep(.6,3.5,p.w);
      let extent = mix(vec2f(1.),vec2f(.96,.62+.22*billow),mist.flood);
      out.pos = mist.proj * vec4f(mv.xy + q*extent*p.w,mv.zw);
      ${REVZ ? '' : 'out.pos.z = .5*(out.pos.z + out.pos.w);'}
      let seed = fract(a.y*vec2f(.75488,.56984));
      let uv = q*vec2f(.043,.062)*32.;
      out.coord = vec4f(seed + vec2f(uv.x+(seed.y-.5)*.46*uv.y,uv.y),q);
      let droplets = smoothstep(2.,5.,d)*(1.-smoothstep(6.,18.,d));
      out.card = vec3f(a.x*(.96-.31*billow)*smoothstep(.35,3.1,d),d,droplets);
      var light = 0.;
      if (mist.flood>0.) { light = lampAt(p.xyz); }
      let night = vec3f(.115,.163,.225) + vec3f(.51,.445,.37)*light;
      let forward = max(0.,dot(normalize(p.xyz-mist.eye),mist.sun));
      let day = vec3f(.69,.735,.8) + vec3f(.34,.30,.25)*forward*forward;
      out.color = mix(day,night,mist.flood)*(1.+.33*q.y);
      return out;
    }
    @fragment fn fs(p:Plume) -> @location(0) vec4f {
      let visibility = behind(p.pos,p.card.y);
      let falloff = 1.-smoothstep(0.,.25,dot(p.coord.zw,p.coord.zw));
      // The octagon also covers empty corners outside the original disc.
      if (visibility<=0. || falloff<=0.) { return vec4f(0.); }
      let jet = textureSampleLevel(turbulence,repeatWake,p.coord.xy,0.).rgb;
      let shards = jet.b*p.card.z;
      return vec4f(p.color*(.8+.39*jet.r+shards*1.14),
        p.card.x*falloff*visibility*(.29+1.24*jet.g+.78*shards));
    }`});
  const pipeline = device.createRenderPipeline({
    label:'Tyre spray',layout:device.createPipelineLayout({bindGroupLayouts:[layout,local]}),
    vertex:{module,entryPoint:'vs',buffers:[
      {arrayStride:12,attributes:[{shaderLocation:0,offset:0,format:'float32x2'}]},
      {arrayStride:16,stepMode:'instance',attributes:[{shaderLocation:1,offset:0,format:'float32x4'}]},
      {arrayStride:8,stepMode:'instance',attributes:[{shaderLocation:2,offset:0,format:'float32x2'}]}
    ]},
    fragment:{module,entryPoint:'fs',targets:[{format,blend:{
      color:{srcFactor:'src-alpha',dstFactor:'one-minus-src-alpha'},
      alpha:{srcFactor:'one',dstFactor:'one-minus-src-alpha'}
    }}]}
  });
  return pass => {
    const n = g.instanceCount;
    if (!n || !spray.mesh.visible) return;
    cam.matrixWorldInverse.toArray(u,0);
    cam.projectionMatrix.toArray(u,16);
    cam.position.toArray(u,32);
    u[35] = TOD.u.uFlood.value;
    TOD.u.uSunDir.value.toArray(u,36);
    device.queue.writeBuffer(uniforms,0,u);
    device.queue.writeBuffer(particles,0,inst.array,0,4*n);
    device.queue.writeBuffer(opacity,0,alpha.array,0,2*n);
    pass.setPipeline(pipeline);
    pass.setBindGroup(1,group);
    pass.setVertexBuffer(0,corners);
    pass.setVertexBuffer(1,particles);
    pass.setVertexBuffer(2,opacity);
    pass.setIndexBuffer(indices,'uint16');
    pass.drawIndexed(g.index.count,n);
  };
}
