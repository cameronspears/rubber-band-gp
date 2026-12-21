// Native street surface. Unmodified strip UV spans 16 metres across and
// repeats every 14 metres along the lap. Keep samples in road coordinates.
const NATIVE_ROAD = `
@group(0) @binding(11) var laneWater:texture_2d<f32>;
@group(0) @binding(12) var previousZ:texture_2d<u32>;
fn roadDepth(uv:vec2f)->f32 {
  let size=vec2i(textureDimensions(previousZ));
  return bitcast<f32>(textureLoad(previousZ,clamp(vec2i(uv*vec2f(size)),vec2i(0),size-1),0).r);
}
// Reflect the pack at its previous camera position. Only pixels carrying a
// car motion tag are valid hits. Ambient occlusion already saved this depth.
fn reflectCars(base:vec3f,p:vec3f,ray:vec3f,film:f32)->vec3f {
  if(film<=.02){return base;}
  let start=scene.roadVP*vec4f(p,1.);
  let stepRay=scene.roadVP*vec4f(ray,0.);
  if(stepRay.w<.1 || start.w<.5){return base;}
  let end=start+stepRay*8.;
  let a=start.xy/start.w;let b=end.xy/end.w;
  if(any(max(a,b)<scene.carRect.xy)||any(min(a,b)>scene.carRect.zw)){return base;}
  var t=.12;var lo=0.;var last=a;
  for(var i=0;i<7;i++){
    let q=start+stepRay*t;
    let projection=q.xy/q.w;
    var uv=projection*vec2f(.5,-.5)+.5;
    if(any(uv<=vec2f(0.))||any(uv>=vec2f(1.))||t>8.){break;}
    var gap=roadDepth(uv)-q.w;
    if(gap<=0.){
      // Only this interval is refined. Positive w makes each projected
      // coordinate monotone, so endpoints bound every possible car hit.
      if(any(max(last,projection)<scene.carRect.xy)||any(min(last,projection)>scene.carRect.zw)){return base;}
      for(var j=0;j<4;j++){
        let mid=.5*(lo+t);
        let probe=start+stepRay*mid;
        let hit=probe.xy/probe.w*vec2f(.5,-.5)+.5;
        let dz=roadDepth(hit)-probe.w;
        if(dz>0.){lo=mid;}else{t=mid;uv=hit;gap=dz;}
      }
      let edge=min(uv,1.-uv);
      let weight=smoothstep(-.65,-.08,gap)*smoothstep(0.,.065,min(edge.x,edge.y));
      let car=textureSampleLevel(history,pavingSampler,uv,0.);
      return mix(base,car.rgb,.69*film*weight*smoothstep(1.,2.,car.a)*(1.-smoothstep(4.,8.,t)));
    }
    lo=t;last=projection;
    t+=clamp(gap/stepRay.w,.16,.4+t*.58);
  }
  return base;
}
fn roadHash(p:vec2f)->f32 {
  var q=fract(p.xyx*.1031);
  q+=dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
// Same world-space grain as the racing surface in CLOUD.quad. The map
// is periodic over 256 cells and baked once, independent of the track.
@group(0) @binding(8) var paving:texture_2d<f32>;
@group(0) @binding(9) var pavingSampler:sampler;
fn tileHash(p:vec2f)->f32 {
  return fract(sin(dot(p,vec2f(127.1,311.7)))*43758.5453);
}
fn tileNoise(p:vec2f,period:f32)->f32 {
  let i=floor(p);
  let f=fract(p);
  let a=i-floor(i/period)*period;
  let b=a+1.-step(vec2f(period),a+1.)*period;
  let u=f*f*(3.-2.*f);
  return mix(mix(tileHash(a),tileHash(vec2f(b.x,a.y)),u.x),
             mix(tileHash(vec2f(a.x,b.y)),tileHash(b),u.x),u.y);
}
@fragment fn roadAtlas(@builtin(position) at:vec4f)->@location(0) f32 {
  let p=at.xy/8.;
  return .55*tileNoise(p,256.)+.3*tileNoise(p*2.+7.1,512.)+
         .15*tileNoise(p*4.+3.3,1024.);
}
fn roadPave(p:vec2f)->f32 {
  return textureSampleLevel(paving,pavingSampler,p/256.,0.).r;
}
// Read the same lane sample once, before the relief map. If the film
// completely covers the aggregate, neither its normal nor gloss survives.
override wetRoad:bool=false;
fn roadFilm(uv:vec2f,p:vec3f)->vec2f {
  let edge=.5/f32(textureDimensions(laneWater).x);
  let lane=vec2f(clamp(uv.x,edge,1.-edge),uv.y*scene.water.x);
  let water=textureSampleLevel(laneWater,pavingSampler,lane,0.).r*4.;
  if(water==0.){return vec2f(0.);}
  if(water>=1.75){return vec2f(1.);}
  let puddle=smoothstep(.1,.7,max(0.,water-.7)+(roadPave(p.xz/2.7)-.5)*.7);
  return vec2f(saturate(water/.7),puddle);
}
@diagnostic(off, derivative_uniformity)
fn asphalt(base:vec3f,p:vec3f,uv:vec2f,film:vec2f,road:vec4f,rough:ptr<function,f32>,filmInfo:ptr<function,vec2f>)->vec3f {
  let x=road.x;let ax=abs(x);let s=uv.y*14.;
  let fw=max(.0001,length(fwidth(p.xz)));
  let detail=1.-smoothstep(.04,.2,fw);
  let age=roadPave(p.xz/31.+5.);
  let city=scene.roadInfo.y>.5;
  let mixTone=.94+.35*(roadPave(p.xz/8.)-.5)-.19*smoothstep(.58,.72,age);
  *filmInfo=vec2f(mixTone,detail);
  var c=base*mixTone;
  var seal=0.;
  var rubber=0.;
  if(road.z>.5){
    let drift=roadPave(p.xz/5.7)-.5;
    let course=x/4.+.009*drift;
    let joint=abs(fract(course+.5)-.5)*4.;
    let strip=roadPave(vec2f(floor(course)*7.,s/84.));
    let roll=roadPave(vec2f(x*3.,s*.21))-.5;
    let lane=roadPave(vec2f(14.*x,.85*s)+11.)-.5;
    c*=1.+.30*(strip-.5)+.41*roll;
    c*=1.+lane*.33*detail+.21*(smoothstep(.18,.8,age)-.5);
    seal=.43*(1.-smoothstep(.009,.024+fw,joint))*detail*(.36+age);
    let path=x-road.y;let stress=road.w;
    let distanceToLine=abs(path+drift*.74);
    if(city){
      let bay=s/74.+.17*floor(x*.25);
      let repair=roadHash(vec2f(floor(bay),floor(x*.25)));
      c*=.81+.29*repair-.22*detail*(1.-smoothstep(.025,.05+fw,abs(fract(bay+.5)-.5)*74.));
    }
    // Both tyre marks and the broad rubber line fall to zero by 2.42 m.
    if(distanceToLine<2.42){
      let tyres=1.-smoothstep(.09,.72,abs(distanceToLine-.775));
      let line=1.-smoothstep(.65,2.42,distanceToLine);
      let polish=roadPave(vec2f(path*6.,s*.28));
      let streak=roadPave(vec2f(path*14.+drift,s*.13));
      rubber=saturate((.64*line+.41*tyres)*(.48+.62*polish+.28*age));
      rubber=saturate(rubber*(.91+.51*stress)+tyres*(stress+.24)*(streak-.29)*.71);
      if(city){rubber=min(1.,rubber+stress*tyres*(.11+.23*streak));}
      c*=(1.-.60*rubber)*(1.+(.24+.36*stress)*tyres*(streak-.5)*(1.-smoothstep(.18,.6,fw)));
    }
    let pickup=smoothstep(1.55,3.25,distanceToLine)*smoothstep(3.8,6.2,ax);
    if(pickup*stress>.01 && fw<.13){
      let particles=vec2f(x*18.,s*12.);
      let crumb=1.-smoothstep(.14,.42,length(fract(particles)-.5));
      c*=1.-.75*pickup*stress*step(.81,roadHash(floor(particles)))*crumb*(1.-smoothstep(.04,.13,fw));
    }
    let cell=floor(s/23.);let h=roadHash(vec2f(cell,3.1));
    if(h<.32){
      let x0=-8.+13.*roadHash(vec2f(cell,5.7));let x1=x0+2.5+5.*roadHash(vec2f(cell,8.3));
      let s0=cell*23.+4.*roadHash(vec2f(cell,1.9));let s1=s0+5.+13.*roadHash(vec2f(cell,2.6));
      let e=min(min(x-x0,x1-x),min(s-s0,s1-s));
      if(e>-.02){c*=mix(1.,select(1.06,.88,h<.16)*(.95+.1*roadPave(p.xz/1.7+h*40.)),smoothstep(-.02,.06,e));}
      seal=max(seal,.7*(1.-smoothstep(.025,.025+1.5*fw,abs(e)))*detail);
    }
    let skid=roadHash(vec2f(floor(s/41.),7.7));
    if(skid<.3){
      let sx=road.y+(roadHash(vec2f(floor(s/41.),4.4))-.5)*2.4+(roadPave(vec2f(s/30.,skid*50.))-.5)*1.4;
      let d=abs(abs(x-sx)-.8);let t=fract(s/41.);
      c*=1.-.32*(1.-smoothstep(.1,.2+fw,d))*smoothstep(.05,.2,t)*(1.-smoothstep(.45+.4*skid,.9,t))*(.5+.5*roadPave(vec2f(x*3.,s)));
    }
    if(ax>6.3){c*=1.-.36*smoothstep(6.3,7.8,ax)*roadPave(p.xz/1.3+2.);}
    if(city){
      c*=1.-smoothstep(6.8,7.9,ax)*(.14+.24*age);
      if(detail>0. && ax>7.5){
        let drain=abs(fract(s/24.+.19*sign(x))-.5)*24.;
        let grate=(1.-smoothstep(.52,.56+fw,drain))*(1.-smoothstep(.10,.12+fw,abs(7.85-ax)));
        let slot=mix(.45,step(.42,fract(s*12.)),1.-smoothstep(.014,.055,fw));
        c*=1.-grate*(.31+.57*slot)*detail;
      }
      if(detail>0. && abs(ax-4.9)<.6){
        let r=length(vec2f(ax-4.9,fract((s+sign(x)*17.)/86.)*86.-43.));
        let lid=(1.-smoothstep(.35,.37+fw,r))*detail;
        let rim=1.-smoothstep(.012,.024+fw,abs(r-.31));
        c=mix(c,vec3f(.081,.086,.088)*(.74+age-.86*rim),lid);
        seal=max(seal,lid*.56);
      }
    }
    if(scene.roadInfo.z>.5){
      var paint=(1.-smoothstep(.075,.075+fw,ax))*step(fract(s/9.),.34);
      var closest=vec4f(1e5);
      for(var k=0;k<3;k++){closest=min(closest,abs(s-scene.zebra[k]));}
      let stripe=min(min(closest.x,closest.y),min(closest.z,closest.w));
      let bars=(fract(x/1.1-.25)-.5)*1.1;
      paint=max(paint,(1.-smoothstep(1.5,1.5+fw,stripe))*step(ax,7.)*smoothstep(-fw,fw+.001,.275-abs(bars)));
      if(paint>0.){
        let wear=(.4+.45*roadPave(p.xz/3.1+11.))*(1.-.75*rubber);
        let chips=smoothstep(.63,.84,roadPave(p.xz*22.))*detail;
        c=mix(c,vec3f(.86,.85,.8),paint*wear*(1.-.58*chips));
      }
    }
  }else if(city){c*=vec3f(.84,.84,.82)*(.83+.31*age);}
  let crack=abs(roadPave(p.xz/2.3+17.)-.5);
  let metres=crack*fw/max(.00001,length(vec2f(dpdx(crack),dpdy(crack))));
  if(detail>0. && metres<.012+1.5*fw){
    seal=max(seal,(1.-smoothstep(.012,.012+1.5*fw,metres))*smoothstep(.6,.7,roadPave(p.xz/19.+2.))*detail);
  }
  c*=1.-.5*seal;
  // Starting slots, wheelspin and worn guide paint follow actual lap distance.
  let start=scene.roadInfo.x-s;
  let foot=max(fwidth(vec2f(x,start)),vec2f(.001));
  let gap=${GRID.gap.toFixed(1)};
  let pole=${GRID.pole.toFixed(1)};
  let rows=${GRID.rows.toFixed(1)};
  if(road.z>.5 && start<pole+2.*rows*gap){
    let dx=ax-${GRID.offset.toFixed(1)};
    let back=start-pole-step(0.,x)*gap;
    let row=clamp(floor((back+11.)/(2.*gap)),0.,rows-1.);
    let fwd=row*2.*gap-back;
    let wander=roadPave(vec2f(fwd*.31,row+sign(x)*7.))-.5;
    let tyre=abs(abs(dx+.13*wander)-.775);
    let pull=smoothstep(-2.2,-1.5,fwd)*(1.-smoothstep(1.,10.,fwd));
    let streak=roadPave(vec2f(dx*22.,fwd*.65));
    let launch=pull*(1.-smoothstep(.12,.32+foot.x,tyre))*(.37+.56*streak);
    c*=1.-launch;
    let edges=saturate((.06-abs(vec2f(abs(dx)-1.34,fwd-2.53)))/foot+.5)*min(vec2f(1.),.12/foot);
    let box=max(edges.x*step(-2.25,fwd)*step(fwd,2.53),edges.y*step(abs(dx),1.4));
    let guide=saturate((.06-abs(fwd-1.9))/foot.y+.5)*min(1.,.12/foot.y)*step(1.46,abs(dx))*step(abs(dx),2.25);
    let stripe=1.-smoothstep(.15,.15+foot.y,abs(start-.2));
    let wear=.96-.36*max(rubber,launch)-.14*streak;
    c=mix(c,vec3f(.68,.65,.59),max(box,stripe)*wear);
    c=mix(c,vec3f(.95,.53,.035),guide*wear);
  }
  // Reflect the same streaks of rubber and joint sealant visible in the colour.
  if(film.x<1.){*rough=clamp(clamp(*rough,.35,1.)-.29*rubber-.16*seal+.23*(mixTone-1.),.22,1.);}
  if(wetRoad){c*=mix(1.,.55,sqrt(film.x))*mix(1.,.75,film.y);}
  return c;
}`;


// One 4 MiB upload-free render per device. No cloud camera, CPU pixels
// or readback. Bilinear reconstruction matches the original noise atlas.
function bakeNativeRoad(device,module) {
  const format='r8unorm';
  const view=device.createTexture({size:[2048,2048],format,
    usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.TEXTURE_BINDING}).createView();
  const pipeline=device.createRenderPipeline({layout:'auto',
    vertex:{module,entryPoint:'full'},fragment:{module,entryPoint:'roadAtlas',targets:[{format}]}});
  const encoder=device.createCommandEncoder();
  const pass=encoder.beginRenderPass({colorAttachments:[{view,loadOp:'clear',storeOp:'store'}]});
  pass.setPipeline(pipeline);pass.draw(3);pass.end();
  device.queue.submit([encoder.finish()]);
  return view;
}
