// Rain, spray and dust share the native scene depth.
async function gpuAir({device,format,common,layout}) {
  // Rain first, then airborne dust. Both use the original per-endpoint seeds.
  const rain = rainMesh.geometry.attributes.seed, dust = airMesh.geometry.attributes.seed;
  const seeds = device.createBuffer({size:16*(rain.count+dust.count),usage:GPUBufferUsage.VERTEX|GPUBufferUsage.COPY_DST});
  device.queue.writeBuffer(seeds,0,rain.array);
  device.queue.writeBuffer(seeds,rain.array.byteLength,dust.array);
  const data = new Float32Array(56);
  const uniform = device.createBuffer({size:data.byteLength,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST});
  const local = device.createBindGroupLayout({entries:[{binding:0,visibility:GPUShaderStage.VERTEX,buffer:{}}]});
  const group = device.createBindGroup({layout:local,entries:[{binding:0,resource:{buffer:uniform}}]});
  const module = device.createShaderModule({label:'Rain and airborne dust',code:common+`
    struct Streaks {
      view:mat4x4f, proj:mat4x4f,
      rainCam:vec4f, rainVel:vec4f, dustCam:vec4f, dustVel:vec4f,
      windTimeLum:vec4f, shutter:f32
    }
    @group(1) @binding(0) var<uniform> streak:Streaks;
    struct StreakOut {
      @builtin(position) pos:vec4f,
      @location(0) light:vec3f,
      @location(1) w:f32,
      @location(2) @interpolate(linear) profile:vec2f
    }
    fn wrapBox(p:vec3f, camera:vec3f, size:f32)->vec3f {
      let d=p-camera+vec3f(size*.5);
      return camera+(d-size*floor(d/size))-vec3f(size*.5);
    }
    @vertex fn streakVS(@location(0) seed:vec4f, @builtin(vertex_index) id:u32)->StreakOut {
      let tail=step(1.5,seed.w);
      var p:vec3f;
      var light:vec3f;
      var profile=vec2f(.5,0.); // dust keeps the original linear falloff
      if (id < ${rain.count}u) {
        let camera=streak.rainCam.xyz;
        let vel=vec3f(streak.windTimeLum.x,-${RAIN.fall.toFixed(1)}*(.89+.18*seed.z),streak.windTimeLum.y);
        p=wrapBox(seed.xyz*${RAIN.box.toFixed(1)}+vel*streak.windTimeLum.z,camera,${RAIN.box.toFixed(1)});
        let flood=streak.rainVel.w;
        var tint=vec3f(.84,.9,1.);
        if (flood>0.) {
          tint=mix(tint,vec3f(.17,.23,.31)+1.55*wetLight(p,normalize(p-camera),0.),flood);
        }
        // A drop's energy spreads across its apparent travel during exposure.
        // Use the transverse motion so drops coming towards us stay bright.
        let travel=(vel-streak.rainVel.xyz)*streak.shutter;
        let ray=p-camera;
        let angular=cross(ray,travel)/max(1.,dot(ray,ray));
        let exposure=(.61+1.05*seed.y*seed.y)*inverseSqrt(1.+320.*dot(angular,angular));
        profile=vec2f(tail,.19+.59*seed.x);
        p-=travel*tail;
        let d=distance(p,camera);
        let a=exposure*step(fract(seed.w),streak.rainCam.w)*smoothstep(1.,3.,d)
              *(1.-smoothstep(${(.3*RAIN.box).toFixed(1)},${(.5*RAIN.box).toFixed(1)},d));
        light=tint*streak.windTimeLum.w*a;
      } else {
        let camera=streak.dustCam.xyz;
        p=wrapBox(seed.xyz*${AIR.box.toFixed(1)},camera,${AIR.box.toFixed(1)});
        let d=distance(p,camera);
        let h=streak.proj*streak.view*vec4f(p,1.);
        let ndc=h.xy/max(h.w,.1)*vec2f(streak.dustVel.w,1.);
        let a=step(fract(seed.w),streak.dustCam.w)*(1.-tail)*smoothstep(1.5,4.,d)
              *(1.-smoothstep(${(.3*AIR.box).toFixed(1)},${(.5*AIR.box).toFixed(1)},d))
              *smoothstep(.45,1.1,length(ndc))*(1.-smoothstep(-1.,.5,p.y-camera.y));
        p+=streak.dustVel.xyz*streak.shutter*tail;
        light=vec3f(${AIR.lum}*a);
      }
      let mv=streak.view*vec4f(p,1.);
      var clip=streak.proj*mv;
      ${REVZ?'':'clip.z=.5*(clip.z+clip.w);'}
      return StreakOut(clip,light,-mv.z,profile);
    }
    @fragment fn streakFS(v:StreakOut)->@location(0) vec4f {
      // Irregular highlights within a soft shutter envelope. Each drop keeps
      // its phase as the camera moves, including on a paused replay.
      let t=v.profile.x;
      let glint=saturate(1.-4.5*abs(t-v.profile.y));
      // Keep the shutter envelope, with a short, bright refracted
      // highlight within the streak (Garg and Nayar, 2006).
      let flash=glint*glint;
      let lobe=4.*t*(1.-t)*(1.+2.7*flash*flash);
      return vec4f(v.light*(lobe*behind(v.pos,v.w)),0.);
    }`});
  const add={srcFactor:'one',dstFactor:'one'};
  const pipeline=await device.createRenderPipelineAsync({
    layout:device.createPipelineLayout({bindGroupLayouts:[layout,local]}),
    vertex:{module,entryPoint:'streakVS',buffers:[{arrayStride:16,attributes:[{shaderLocation:0,offset:0,format:'float32x4'}]}]},
    fragment:{module,entryPoint:'streakFS',targets:[{format,blend:{color:add,alpha:add}}]},
    primitive:{topology:'line-list'}
  });
  const r=rainMesh.material.uniforms, a=airMesh.material.uniforms;
  let lastDraw=0;
  return pass=>{
    if (!rainMesh.visible && !airMesh.visible) return;
    cam.matrixWorldInverse.toArray(data,0);
    cam.projectionMatrix.toArray(data,16);
    r.uCam.value.toArray(data,32); data[35]=r.uAmt.value;
    r.uVel.value.toArray(data,36); data[39]=r.uFlood.value;
    a.uCam.value.toArray(data,40); data[43]=a.uAmt.value;
    a.uVel.value.toArray(data,44); data[47]=a.uAsp.value;
    r.uWind.value.toArray(data,48); data[50]=r.uTime.value; data[51]=r.uLum.value;
    // Match the shutter fraction that blurs the track in this frame.
    // The first drop after a dry spell has no previous exposure.
    const seconds=(last-lastDraw)/1000;
    data[52]=(seconds>0 && seconds<=.05?seconds:1/60)*post.shutter;
    lastDraw=last;
    device.queue.writeBuffer(uniform,0,data);
    pass.setPipeline(pipeline);
    pass.setBindGroup(1,group);
    pass.setVertexBuffer(0,seeds);
    pass.draw((rainMesh.visible?rain.count:0)+(airMesh.visible?dust.count:0),1,rainMesh.visible?0:rain.count);
  };
}
// Use the very same octagons, live particles and seeded turbulence as the WebGL path.
async function gpuSpray({device,format,common,layout}) {
  const g = spray.mesh.geometry, {position,inst,alpha} = g.attributes;
  // Let the scene submit its first programs before generating spray noise.
  await nextTask();
  const {data,width,height} = (spray.mesh.material.uniforms.tWake.value ??= wakeTexture()).image;
  const wake = device.createTexture({size:[width,height], format:'rgba8unorm',
    usage:GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST});
  device.queue.writeTexture({texture:wake},data,{bytesPerRow:4*width},[width,height]);
  const sampler = device.createSampler({addressModeU:'repeat',addressModeV:'repeat',magFilter:'linear',minFilter:'linear'});
  const u = new Float32Array(120+32*16);
  const buffer = (a,usage) => device.createBuffer({size:a.byteLength, usage:usage | GPUBufferUsage.COPY_DST});
  // Sample the light at the center of each spray plume too. A lamp
  // directly behind the water can miss all eight points on the rim.
  const center = position.count;
  const fan = new Float32Array(3*(center+1));
  fan.set(position.array);
  const triangles = new Uint16Array(center*3);
  for(let i=0;i<center;i++) triangles.set([center,i,(i+1)%center],3*i);
  const corners = buffer(fan,GPUBufferUsage.VERTEX), indices = buffer(triangles,GPUBufferUsage.INDEX);
  device.queue.writeBuffer(corners,0,fan);
  device.queue.writeBuffer(indices,0,triangles);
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
    struct Footprint { at:vec4f, forward:vec4f, side:vec4f, motion:vec4f }
    struct SprayView { view:mat4x4f, proj:mat4x4f, eye:vec3f, flood:f32, sun:vec3f, beams:array<vec4f,4>,
      tails:array<vec4f,8>, back:array<vec4f,8>, wheel:array<Footprint,32> }
    @group(1) @binding(0) var<uniform> mist:SprayView;
    @group(1) @binding(1) var turbulence:texture_2d<f32>;
    @group(1) @binding(2) var repeatWake:sampler;
    // The road already selected four lights in front of the camera. Their
    // bearing and reciprocal distance also locate them behind the spray.
    fn backlight(ray:vec3f, world:vec3f)->f32 {
      var glow=0.;
      for(var i=0u;i<4u;i++) {
        let b=mist.beams[i];
        let toLight=vec3f(b.xy-(world.xz-mist.eye.xz)*b.z,(b.w-world.y)*b.z).xzy;
        let r2=max(.0001,dot(toLight,toLight));
        let forward=saturate(dot(ray,toLight)*inverseSqrt(r2));
        glow=max(glow,forward*forward*b.z*b.z/(b.z*b.z+.003*r2));
      }
      return glow;
    }
    // Scatter the light from the three active rear LEDs into the water
    // between cars. Evaluate at the card vertices, once per wisp corner.
    fn rainLight(world:vec3f,ray:vec3f)->f32 {
      var scatter=0.;
      for(var i=0;i<8;i++){
        let lamp=mist.tails[i];
        let delta=world-lamp.xyz;
        let r2=dot(delta,delta);
        if(lamp.w<=0. || r2>64.){continue;}
        let back=mist.back[i].xyz;
        let along=dot(delta,back);
        if(along<=0.){continue;}
        let side=abs(dot(delta.xz,vec2f(-back.z,back.x)));
        let rise=delta.y-back.y*along;
        let q=vec2f(side,rise);
        let outer=q-vec2f(.51,.37);
        let width=vec2f(.074,.028)+vec2f(.035,.014)*along*along;
        let bands=exp2(-dot(q*q,1./width))+exp2(-dot(outer*outer,1./width));
        let forward=saturate(dot(-ray,delta)*inverseSqrt(.04+r2));
        scatter+=lamp.w*bands*forward*forward*smoothstep(.0,.3,along)
                    *(1.-smoothstep(4.,8.,along))/(1.+.88*r2);
      }
      return scatter;
    }
    struct SprayFan {
      @builtin(position) pos:vec4f,
      @location(0) tint:vec3f, @location(1) path:vec4f,
      @location(2) flow:vec3f
    }
    // A tyre throws a low side wave and a thin bow in front of it.
    // Trace both along the road, from the contact point of the moving wheel.
    @vertex fn splash(@builtin(vertex_index) i:u32,@builtin(instance_index) slot:u32)->SprayFan {
      let f=mist.wheel[slot/4u];
      let kind=slot%4u;
      let q=f32(i/2u)*.25;
      let edge=f32(i&1u);
      let air=kind==3u;
      let outer=kind==0u || air;
      let bow=kind==2u;
      let width=f.side.w;
      let speed=f.forward.w;
      let reach=smoothstep(8.,48.,speed);
      let flood=saturate(f.at.w*.66);
      let u=select(q,2.*q-1.,bow);
      // A short crest runs off the leading edge. The two low sheets
      // splay out behind the tyre. Entrainment lifts a smaller fraction
      // into a second, more diffuse, plume on the outside.
      let size=(.51+.56*flood)*(.42+.58*reach);
      let spread=.29+.84*size;
      let up=cross(f.side.xyz,f.forward.xyz)*f.motion.w;
      let side=f.side.xyz*select(-1.,1.,outer);
      var p=f.at.xyz;
      if(bow){
        p+=f.forward.xyz*(.073+.25*edge+.046*(1.-u*u))+
            f.side.xyz*(width*u*mix(1.,1.62,edge))+
            up*(.011+edge*(.076+.105*size)*(1.-.36*abs(u)));
      }else{
        // The low jet has a wide base and a narrower crest. Project the
        // cross section onto the camera plane. A side-on sheet otherwise
        // collapses to a line when the camera runs level with the floor.
        let trail=f.forward.xyz+f.side.xyz*(f.motion.x*f.motion.w);
        let flight=select(1.65,2.13,air)+.96*reach;
        let outward=select(.35,.23,air)*spread;
        let rise=select(.47,.97,air)*spread;
        let tangent=normalize(-flight*trail+outward*side+up*rise*(.86-1.16*u));
        p+=f.forward.xyz*.08+side*(width-.012);
        p+=u*(-flight*trail+outward*side)+up*(.046+rise*u*(.86-.58*u));
        let normal=cross(normalize(p-mist.eye),tangent);
        let band=normal*inverseSqrt(max(dot(normal,normal),.0001));
        let span=.058+u*spread*select(.53,.70,air);
        let height=.069+rise*u*(1.03-.44*u);
        let radius=length(vec2f(span*dot(band,side),height*dot(band,up)));
        // Close to end-on, the projected contact patch sets the width.
        p+=band*(2.*edge-1.)*max(.055,radius);
      }
      let mv=mist.view*vec4f(p,1.);
      var out:SprayFan;
      out.pos=mist.proj*mv;
      ${REVZ ? '' : 'out.pos.z = .5*(out.pos.z + out.pos.w);'}
      let ray=normalize(p-mist.eye);
      let sun=max(0.,dot(ray,mist.sun));
      let day=vec3f(.55,.61,.68)+vec3f(.77,.66,.53)*sun*sun;
      var color=day;
      if(mist.flood>0.){color=mix(day,wetLight(p,ray,backlight(ray,p)),mist.flood);}
      color+=vec3f(.55,.007,.005)*rainLight(p,ray);
      let speedFade=smoothstep(6.,22.,speed)*(.38+.62*reach);
      let mass=min(1.38,2.12*flood)*speedFade;
      let face=select(select(select(.46,1.,outer),.46,bow),.62,air);
      out.tint=inAir(color,out.pos,-mv.z);
      out.path=vec4f(u,edge,-mv.z,mass*face);
      out.flow=vec3f(f32(kind)*.173+f.motion.y,f.motion.z,select(0.,1.,bow));
      return out;
    }
    @fragment fn contactWater(p:SprayFan)->@location(0) vec4f {
      let pos=vec2u(p.pos.xy/weather.screen*vec2f(textureDimensions(sceneDepth)));
      let gap=textureLoad(sceneDepth,pos,0).r-p.path.z;
      let visible=smoothstep(.0,.094,gap);
      let u=abs(p.path.x);
      let v=p.path.y;
      let q=vec2f(p.path.x*.55+.032*v-p.flow.y,v*.31+p.flow.x);
      let jet=textureSampleLevel(turbulence,repeatWake,q,0.).rgb;
      let surface=textureSampleLevel(turbulence,repeatWake,.47*q.yx+vec2f(p.flow.x,.25*p.flow.y),0.).r;
      let rib=jet.g+.62*surface-.57;
      let tail=1.-smoothstep(.05+.28*p.flow.z,.72+.29*surface,u);
      let edge=smoothstep(.0,.38,v)*(1.-smoothstep(.20+.32*jet.r,.66+.34*jet.r,v));
      let shards=jet.b*(1.-smoothstep(8.,24.,p.path.z));
      let opacity=min(.86,visible*tail*edge*p.path.w*(.12+1.4*max(0.,rib)+3.44*shards));
      let scatter=p.tint*(.62+.92*jet.r+shards*(1.9+3.3*shards));
      return vec4f(scatter,opacity);
    }
    // All vertices of a camera-facing card have the same clip W.
    // Screen-linear interpolation is exact. Depth, fade and shard strength
    // are constant for the entire card.
    struct Plume {
      @builtin(position) pos:vec4f,
      @location(0) @interpolate(linear) coord:vec4f, // disturbance UV, then card XY
      @location(1) @interpolate(linear) color:vec4f, // radiance, density intercept
      @location(2) @interpolate(flat) card:vec4f // opacity, depth, droplet strength, density slope
    }
    @vertex fn vs(@location(0) q:vec2f,@location(1) p:vec4f,@location(2) a:vec2f) -> Plume {
      var out:Plume;
      let mv = mist.view * vec4f(p.xyz,1.);
      let d = -mv.z;
      if (d <= .35 || a.x == 0.) { out.pos = vec4f(2.,2.,2.,1.); return out; }
      let billow = smoothstep(.6,3.5,p.w);
      let seed = fract(a.y*vec2f(.75488,.56984));
      // Narrow fans at the contact patches roll into stretched wisps.
      // Size grows with age in sprayStep. Use it to evolve the texture too.
      let lean = seed.y-.5;
      let extent = vec2f(.72+.24*billow+.13*seed.x,.61+.21*seed.y+.06*billow);
      let offset = vec2f(q.x+.61*lean*q.y,q.y)*extent*p.w;
      out.pos = mist.proj * vec4f(mv.xy+offset,mv.zw);
      ${REVZ ? '' : 'out.pos.z = .5*(out.pos.z + out.pos.w);'}
      let uv = q*vec2f(1.85+.37*seed.x-.71*billow,.85+.96*billow);
      out.coord = vec4f(seed+uv+vec2f(lean*.1,-.068)*p.w,q*2.);
      let droplets=select(smoothstep(1.,3.5,d)*(1.-smoothstep(10.,30.,d)),0.,a.y<0.);
      out.card = vec4f(a.x*(1.17-.68*billow)*smoothstep(.35,3.1,d),d,droplets,.44+.56*billow);
      let ray = normalize(p.xyz-mist.eye);
      var night = vec3f(0.);
      if (mist.flood>0.) {
        let world = p.xyz + (vec4f(offset,0.,0.)*mist.view).xyz;
        night=wetLight(world,ray,backlight(ray,world));
      }
      let forward = max(0.,dot(ray,mist.sun));
      let day = vec3f(.69,.735,.8) + vec3f(.34,.30,.25)*forward*forward;
      let glow=rainLight(p.xyz+(vec4f(offset*.64,0.,0.)*mist.view).xyz,ray);
      // Backlit water and the rain lamps both scatter into the view.
      let fill=mix(day*day,night,mist.flood);
      // A fresh sheet scatters more than the mist it breaks into.
      let tint=select(vec3f(1.),vec3f(.94,.72,.48),a.y<0.);
      let scatter=fill*tint*(.75+.21*seed.x+.40*q.y+.22*(1.-billow));
      let lamps=vec3f(.66,.007,.003)*glow*mix(.48,1.,mist.flood);
      out.color=vec4f(inAir(scatter+lamps,out.pos,d),.39*(1.-billow));
      return out;
    }
    @fragment fn fs(p:Plume) -> @location(0) vec4f {
      // Read the wake and the scene together. Most of each card is visible.
      let jet = textureSampleLevel(turbulence,repeatWake,p.coord.xy,0.).rgb;
      let visibility = behind(p.pos,p.card.y);
      let falloff = 1.-smoothstep(0.,1.,dot(p.coord.zw,p.coord.zw));
      let shards = jet.b*p.card.z;
      // The mix from dense sheets to open spray is affine in jet.g.
      // Zero alpha already preserves the destination at the card's edge.
      let density = p.color.w+p.card.w*jet.g;
      return vec4f(p.color.rgb*(.66+.64*jet.r+shards*(2.2+shards*5.4)),
        p.card.x*falloff*visibility*(.096+1.57*density*density+1.35*shards));
    }`});
  const sprayLayout=device.createPipelineLayout({bindGroupLayouts:[layout,local]});
  const targets=[{format,blend:{
    color:{srcFactor:'src-alpha',dstFactor:'one-minus-src-alpha'},
    alpha:{srcFactor:'one',dstFactor:'one-minus-src-alpha'}
  }}];
  const [stream,pipeline]=await Promise.all([device.createRenderPipelineAsync({
    label:'Water at the contact patch',layout:sprayLayout,
    vertex:{module,entryPoint:'splash'},primitive:{topology:'triangle-strip'},
    fragment:{module,entryPoint:'contactWater',targets}
  }),device.createRenderPipelineAsync({
    label:'Tyre spray',layout:sprayLayout,
    vertex:{module,entryPoint:'vs',buffers:[
      {arrayStride:12,attributes:[{shaderLocation:0,offset:0,format:'float32x2'}]},
      {arrayStride:16,stepMode:'instance',attributes:[{shaderLocation:1,offset:0,format:'float32x4'}]},
      {arrayStride:8,stepMode:'instance',attributes:[{shaderLocation:2,offset:0,format:'float32x2'}]}
    ]},
    fragment:{module,entryPoint:'fs',targets}
  })]);
  return pass => {
    const n = g.instanceCount;
    if (!n || !spray.mesh.visible) return;
    cam.matrixWorldInverse.toArray(u,0);
    cam.projectionMatrix.toArray(u,16);
    cam.position.toArray(u,32);
    u[35] = TOD.u.uFlood.value;
    TOD.u.uSunDir.value.toArray(u,36);
    u.set(roadBeams.value,40);
    // Use the displayed pose and the lamp material. A replay, a flash
    // or a change of driver has exactly the same timing as the LEDs.
    let count=0;
    for(let i=0;i<8;i++){
      const c=race?.cars[i], m=c===car?carMesh:c?.mesh, ud=m?.userData;
      const k=56+i*4;
      u[k+3]=0;
      if(!ud?.lamp||!m.visible)continue;
      // Use the water and speed saved in the replay. The steered upright
      // supplies the contact point even on a kerb or a banked approach.
      const film=(c.wet||0)-.5*WX.tex;
      if(film>0 && c.vx>6 && Math.abs(c.lat)<=W/2){
        for(const w of ud.wheels){
          const p=120+16*count++,sign=Math.sign(w.pivot.position.z);
          const axle=w.pivot.matrixWorld.elements;
          for(let a=0;a<3;a++){
            u[p+a]=axle[12+a]-CARDIM.r*axle[4+a];
            u[p+4+a]=axle[a];
            u[p+8+a]=sign*axle[8+a];
          }
          u[p+3]=film;
          u[p+7]=c.vx;
          u[p+11]=.5*(w.front?CARDIM.tyreF:CARDIM.tyreR);
          u[p+12]=clamp(c.vy/c.vx-(w.front?c.steer:0),-.4,.4);
          u[p+13]=i*.791+sign*.486+(w.front?.26:0);
          u[p+14]=(w.front?c.frontSpin:c.spin)*.036;
          u[p+15]=sign;
        }
      }
      if(ud.lamp.color.r<=1)continue;
      const b=ud.body.matrixWorld.elements;
      for(let j=0;j<3;j++){
        u[k+j]=b[12+j]-2.33*b[j]+.31*b[4+j];
        u[k+32+j]=-b[j];
      }
      u[k+3]=ud.lamp.color.r;
    }
    device.queue.writeBuffer(uniforms,0,u,0,120+16*count);
    device.queue.writeBuffer(particles,0,inst.array,0,4*n);
    device.queue.writeBuffer(opacity,0,alpha.array,0,2*n);
    pass.setBindGroup(1,group);
    if(count){
      pass.setPipeline(stream);
      pass.draw(10,count*4);
    }
    pass.setPipeline(pipeline);
    pass.setVertexBuffer(0,corners);
    pass.setVertexBuffer(1,particles);
    pass.setVertexBuffer(2,opacity);
    pass.setIndexBuffer(indices,'uint16');
    pass.drawIndexed(triangles.length,n);
  };
}
