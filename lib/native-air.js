// Trace one column of air per thread. Road, cars and sky look up the
// integrated light at their own depth, including on transparent surfaces.
// Quadratic spacing puts most of the samples close to the driver.
const NATIVE_AIR = `
@group(0) @binding(17) var aerial:texture_3d<f32>;
@group(0) @binding(23) var writeAir:texture_storage_3d<rgba16float,write>;
const AIR_RANGE=160.;
const AIR_LAST=31.;
// The camera, the air and every material use the same two rows of lights.
fn tunnelCell(p:vec3f)->vec4f {
  let uv=(p.xz-scene.tunnel.xy)*scene.tunnel.zw;
  if(scene.bays.w<1. || any(uv<=vec2f(0.)) || any(uv>=vec2f(1.))){return vec4f(0.);}
  let row=textureSampleLevel(lamps,skyClamp,uv,2,0.);
  let station=row.x+scene.bays.w*.5;
  let end=min(station,scene.bays.w-station);
  let depth=row.z-p.y;
  let inside=smoothstep(-.1,3.9,end)*(1.-smoothstep(scene.bays.x+1.3,scene.bays.x+2.1,abs(row.y)));
  let mask=inside*smoothstep(-1.5,-.85,depth)*smoothstep(2.,4.,row.z);
  return vec4f(station,row.y,depth,mask);
}
// Integrate three live lamps per row. The rest of each row and the
// diffuse light returned by the tunnel are included in the section fit.
fn tunnelFill(p:vec3f,n:vec3f,cell:vec4f,access:vec4f)->vec3f {
  let angle=textureSampleLevel(lamps,skyClamp,(p.xz-scene.tunnel.xy)*scene.tunnel.zw,2,0.).w;
  let dir=vec2f(cos(angle),sin(angle));
  let crossRoad=vec2f(-dir.y,dir.x);
  let across=vec2f(-scene.bays.x,scene.bays.x)-cell.y;
  let H=cell.z;
  let h2=across*across+H*H;
  let crossLight=across*dot(n.xz,crossRoad)+H*n.y;
  // Crossfade adjacent sets of three. Total weight stays three and
  // the weighted centre stays exactly above the receiver.
  let t=fract(cell.x);
  let pitch=scene.bays.y;
  let along=pitch*dot(n.xz,dir);
  var sum=vec2f(0.);
  for(var k=-1;k<=2;k++){
    let shift=f32(k)-t;
    let x=shift*pitch;
    let inv=inverseSqrt(max(vec2f(.5),h2+x*x));
    let l=max(vec2f(0.),(crossLight+shift*along)*inv);
    sum+=l*(.22+.78*saturate(H*inv))*inv*inv*min(1.,2.-abs(shift));
  }
  // The section fit integrates the rows beyond +/-1.5 pitches. Correct
  // the midpoint error there using the mean outward derivative of both
  // tails. Their first-order shifts cancel, leaving 1/12 - t*(1-t).
  let edge2=1.5*pitch*pitch;
  let inv=inverseSqrt(h2+1.5*edge2);
  let focus=max(0.,H)*inv;
  let q=abs(along);
  let mean=max(max(vec2f(0.),crossLight),.5*(crossLight+1.5*q));
  // Average the cosine derivative across the cutoff if a lamp grazes the surface.
  let slope=.5*clamp(2.*q-abs(crossLight),vec2f(0.),vec2f(q));
  let derivative=inv*inv*inv*(slope*(.22+.78*focus)-edge2*inv*inv*mean*(.66+3.12*focus));
  sum=max(vec2f(0.),sum+(1./12.-t*(1.-t))*derivative);
  // Diffuse light returned by the tiled walls, roof, rail, asphalt and
  // the rows beyond the six nearest fixtures. Fit of a 116-strip section
  // with nine bounces. Components face up, down, along and across the track.
  let x=clamp(cell.y/(scene.bays.x+1.4),-1.,1.);
  let u=x*x;
  let y=saturate((6.7-cell.z)/7.2);
  let response=vec4f(.190,.0314,.1699,.1617)+u*vec4f(.1658,.034,.0879,-.0539)
    +y*(vec4f(-.2176,.0262,.0473,.0682)+u*vec4f(.2242,.053,.1482,.1803)
    +y*vec4f(.0117,.0091,-.1174,-.1205))+u*u*u*vec4f(-.0656,.0234,-.0429,-.0007);
  let asymmetry=x*(.0133+y*(.3732-.3254*y)+.0077*abs(x)-u*u*(.0787+.0161*abs(x)*y));
  let face=dot(n.xz,crossRoad);
  let fwd=dot(n.xz,dir);
  let bounce=n.y*n.y*select(response.y,response.x,n.y>0.)+fwd*fwd*response.z+
             face*face*(response.w+sign(face)*asymmetry);
  return vec3f(max(.025,bounce),6.3*dot(sum,access.gb),6.3*dot(sum,1.-access.gb));
}
// Project a reflected ray onto the luminaire plane. Resolve a finite bar
// instead of attaching a bright stripe to a moving vehicle.
fn tubeWhite()->vec3f {
  // 6.3 * pi / (1.1 * .45) for a strip of this area.
  return scene.tubeTint.rgb*39.984;
}
fn tunnelBars(p:vec3f,r:vec3f,rough:f32,cell:vec4f)->vec3f {
  if(r.y<=.025 || cell.z<=.03){return vec3f(0.);}
  var dist=cell.z/r.y;
  if(dist>120.){return vec3f(0.);}
  var hit=tunnelCell(p+r*dist);
  // One secant step intersects a constant grade exactly. A flat tunnel
  // needs no second lookup. Reject the zero-filled area outside the strip.
  if(abs(hit.z)>.015 && hit.z<.9*cell.z && hit.z+p.y+cell.z>2.){
    dist*=cell.z/(cell.z-hit.z);
    hit=tunnelCell(p+r*dist);
  }
  let miss=abs(vec2f((hit.x-round(hit.x))*scene.bays.y,abs(hit.y)-scene.bays.x));
  let aperture=vec2f(.55,.225);
  let cone=dist*(.019+.32*rough*rough);
  let blur=cone*vec2f(1./max(.18,r.y),1.);
  let q=max(vec2f(0.),miss-aperture)/(blur+.018);
  let weight=aperture/(aperture+blur);
  let lobe=1./(1.+dot(q,q));
  return tubeWhite()*(weight.x*weight.y*lobe*lobe*hit.w*(1.-smoothstep(75.,120.,dist)));
}
fn scatterAt(uv:vec2f,dist:f32)->vec4f {
  let z=(.5+AIR_LAST*sqrt(saturate(dist/AIR_RANGE)))/(2.+AIR_LAST);
  return textureSampleLevel(aerial,skyClamp,vec3f(uv,z),0.);
}
// A shallow dust layer sits inside a deeper daytime mixing layer.
// At noon about 1/2.18 of the surface extinction survives above the
// street mist. A single thin layer made the far hills clearer than the
// fields below them. Keep the shallow inversion on floodlit nights.
fn mixedLayer()->f32 {
  return .32*(1.-scene.sun.w)*smoothstep(.03,.18,scene.sun.y);
}
fn hazeDensity(y:f32)->f32 {
  let h=y-scene.hazeLayer.x-6.;
  return 1.-dot(vec2f(.86-mixedLayer(),mixedLayer()),smoothstep(vec2f(0.),vec2f(110.,1780.),vec2f(h)));
}
fn hazeIntegral(y:f32)->f32 {
  let h=y-scene.hazeLayer.x-6.;
  let span=vec2f(110.,1780.);
  let t=saturate(h/span);
  let thin=span*t*t*t*(1.-.5*t)+max(vec2f(0.),h-span);
  return h-dot(vec2f(.86-mixedLayer(),mixedLayer()),thin);
}
fn hazeMean(a:f32,b:f32)->f32 {
  if(abs(a-b)<.25){return hazeDensity(.5*(a+b));}
  return clamp((hazeIntegral(b)-hazeIntegral(a))/(b-a),.14,1.);
}
fn extinction()->f32 {
  return scene.air.w*select(1.26,1.03,scene.sun.w>.5);
}
fn throughAir(col:vec3f,uv:vec2f,view:vec3f,dist:f32)->vec3f {
  let path=scatterAt(uv,dist);
  var beyond=col;
  if(dist>AIR_RANGE){
    let sky=textureSampleLevel(aerial,skyClamp,vec3f(uv,1.),0.).rgb;
    let y=scene.eye.y;
    let column=hazeMean(y+view.y*AIR_RANGE,y+view.y*dist);
    beyond=mix(sky,col,exp((AIR_RANGE-dist)*extinction()*column));
  }
  return path.rgb+path.w*beyond;
}
@compute @workgroup_size(8,8) fn traceAir(@builtin(global_invocation_id) id:vec3u){
  let uv=(vec2f(id.xy)+.5)/vec2f(textureDimensions(writeAir).xy);
  let q=scene.inverse*vec4f(uv*vec2f(2.,-2.)+vec2f(-1.,1.),0.,1.);
  let d=normalize(q.xyz/q.w-scene.eye.xyz);
  let night=scene.sun.w;
  let rain=scene.eye.w;
  let sun=scene.sun.xyz;
  // Forward scattering is strongest looking toward the sun. In shade
  // the sky still contributes a cooler, much smaller amount.
  let cosAngle=dot(d,sun);
  let den=max(.07,1.5184-1.44*cosAngle);
  let phase=.4816/(den*sqrt(den));
  let sky=skyHorizon(d);
  // The last slice is the distant source along this ray, not the
  // integral through the nearby smoke and lamps. Limit the solar core
  // here. The panorama and solar disc remain sharp behind the haze.
  let limit=3.8*max(.001,max(sky.r,max(sky.g,sky.b)));
  let farSky=min(weatherSky(d),vec3f(limit));
  textureStore(writeAir,vec3u(id.xy,u32(AIR_LAST)+1u),vec4f(farSky,1.));
  let ambient=sky*vec3f(.31,.4,.57);
  // Light travels through humid air between the cars. A broad molecular
  // lobe and a forward aerosol lobe both integrate to 4π. The sun
  // uniform already includes 1/π for diffuse reflection at the road.
  let molecular=.75*(1.+cosAngle*cosAngle);
  let particles=.72+.24*rain;
  let direct=scene.solar.rgb*scene.solar.w*.25*mix(molecular,phase,particles);
  let rate=extinction();
  let clip0=scene.light*vec4f(scene.eye.xyz,1.);
  let clipD=scene.light*vec4f(d,0.);
  let uv0=(scene.eye.xz-scene.flood.xy)*scene.flood.zw;
  let duv=d.xz*scene.flood.zw;
  var sum=vec3f(0.);var tau=1.;var last=0.;
  textureStore(writeAir,id,vec4f(sum,tau));
  for(var j=1u;j<=u32(AIR_LAST);j++){
    let radius=f32(j)/AIR_LAST;
    let dist=AIR_RANGE*radius*radius;
    let mid=(dist+last)*.5;
    let h=scene.eye.y+d.y*mid;
    let clip=clip0+mid*clipD;
    let sm=clip.xyz*vec3f(.5,-.5,.5)+.5;
    let sunZ=clamp(sm.z-.0001,0.,1.);
    let sample=textureSampleCompareLevel(shadow,pcf,sm.xy,sunZ);
    let edge=min(sm.xy,1.-sm.xy);
    let lit=mix(1.,sample,smoothstep(.0,.05,min(edge.x,edge.y)));
    var source=ambient+lit*direct;
    var density=hazeDensity(h);
    if(night>0.){
      let coord=uv0+duv*mid;
      let f=textureSampleLevel(lamps,skyClamp,coord,0,0.);
      let above=f.g/max(.001,f.r)-h;
      let wash=f.r*smoothstep(-2.,2.5,above);
      let room=f.b*smoothstep(-.5,1.,f.a/max(.001,f.b)-h);
      source=sky*vec3f(.62,.76,.84);
      if(all(coord>=vec2f(0.)) && all(coord<=vec2f(1.))){
        let beam=textureSampleLevel(lamps,skyClamp,coord,1,0.);
        let reach=wash*wash*(.4+.6*lit);
        let facing=saturate(dot(d,beam.xyz));
        let scatter=.4+1.65*facing*facing;
        let warm=vec3f(.225,.143,.08);
        let cool=vec3f(.091,.115,.151);
        source+=reach*scatter*mix(cool,warm,beam.w)+room*vec3f(.10,.13,.18);
        // Resolve the individual beams near the driver. Sky and distant
        // surfaces share their integrated contribution through the rain.
        if(mid<62. && wash>.015){
          for(var k=0;k<3;k++){
            let lamp=scene.fixtures[k];
            let delta=lamp.xyz-(scene.eye.xyz+d*mid);
            let r2=dot(delta,delta)+.4;
            let l=delta*inverseSqrt(r2);
            let rack=scene.projector[k];
            let cone=smoothstep(.38,.92,l.y*.75-dot(l.xz,rack.xy)*.66)
                      *smoothstep(.0,.55,delta.y);
            let phaseL=saturate(dot(d,l));
            let bulb=mix(vec3f(1.,.493,.161),vec3f(1.,.68,.39),rack.w);
            let b=cone*lamp.w*(1.-smoothstep(28.,62.,mid));
            source+=bulb*(13.+30.*rain)*b*(.22+pow(phaseL,6.))/(3.+r2);
          }
        }
        density*=.8+.48*rain*smoothstep(-2.,6.,above);
      }
    }
    if(scene.bays.w>0.){
      let shelter=tunnelCell(scene.eye.xyz+d*mid).w;
      density*=1.-.68*shelter;
      source=mix(source,scene.tubeTint.rgb*.15,shelter);
    }
    source=mix(source,farSky,smoothstep(100.,AIR_RANGE,mid));
    let absorbed=1.-exp(-rate*density*(dist-last));
    sum+=tau*absorbed*source;
    tau*=1.-absorbed;
    textureStore(writeAir,vec3u(id.xy,j),vec4f(sum,tau));
    last=dist;
  }
}
`;
// One course upload serves the air, all surfaces and both particle systems.
// Unwrap the actual lamp rows into a strip. Each cell stores the fractional
// bay, distance across the road, fixture height and continuous heading. Both
// the car and its reflection can locate any lamp, even around a bend.
function lightStrip(width,height) {
  const {lamps:L,n,win}=TUN;
  const w=Math.min(width,TUN.nx),h=Math.min(height,TUN.nz);
  const sx=1/(win[2]*w), sz=1/(win[3]*h);
  const cells=new Uint16Array(w*h*4), near=new Float32Array(w*h).fill(Infinity);
  // Center the strip before packing. Three truncates halves toward zero,
  // so choose the closer neighbor instead of shifting every fixture.
  const {toHalfFloat,fromHalfFloat}=THREE.DataUtils;
  const half=x=>{
    const i=toHalfFloat(x);
    return Math.abs(x-fromHalfFloat(i))>Math.abs(x-fromHalfFloat(i+1))?i+1:i;
  };
  let az=0;
  for(let i=0;i<n;i++){
    const a=i*3,b=a+3*n;
    const x=(L[a]+L[b])*.5-win[0],z=(L[a+2]+L[b+2])*.5-win[1];
    let u=L[b]-L[a],v=L[b+2]-L[a+2];
    const d=Math.hypot(u,v);
    u/=d;v/=d;
    const j=i<n-1?3:-3;
    const side=(v*(L[a+j]-L[a])-u*(L[a+j+2]-L[a+2]))*j<0?-1:1;
    u*=side;v*=side;
    // On a bend, the outer row advances farther than the inner one.
    const step=r=>((L[r+j]-L[r])*v-(L[r+j+2]-L[r+2])*u)*Math.sign(j);
    const left=step(a),right=step(b),mid=(left+right)*.5,skew=(right-left)*side/d;
    const rise=(L[a+j+1]-L[a+1])*Math.sign(j);
    az+=angDiff(Math.atan2(-u,v),az);
    const x1=Math.min(w,Math.ceil((x+18)/sx)),z1=Math.min(h,Math.ceil((z+18)/sz));
    for(let k=Math.max(0,Math.floor((z-18)/sz));k<z1;k++){
      for(let l=Math.max(0,Math.floor((x-18)/sx));l<x1;l++){
        const dx=(l+.5)*sx-x, dz=(k+.5)*sz-z, r=k*w+l;
        const dist=dx*dx+dz*dz;
        if(dist>=near[r])continue;
        near[r]=dist;
        const along=dx*v-dz*u, across=dx*u+dz*v;
        const t=along/Math.max(1,mid+across*skew);
        cells[4*r]=half(i-(n-1)*.5+t);
        cells[4*r+1]=half(across);
        cells[4*r+2]=half(L[a+1]+t*rise);
        cells[4*r+3]=half(az);
      }
    }
  }
  return {w,h,cells,win:[win[0],win[1],1/(width*sx),1/(height*sz)]};
}
// The covered stretch has at most 90 lamp pairs. Pack two stations at a
// time so the shader evaluates four real fixtures together, including
// the difference in spacing between the inside and outside of a curve.
const ceilingGroups=48;
const ceilingStride=ceilingGroups*2+4;
const ceilingFloats=ceilingGroups*(12+2*ceilingStride);
function ceilingRows(L,n) {
  const data=new Float32Array(ceilingFloats),words=new Uint32Array(data.buffer);
  if(!L||n<2)return data;
  if(n>ceilingGroups*2)throw Error('Tunnel lamp capacity exceeded');
  const row=(i,c)=>.5*(L[3*i+c]+L[3*(i+n)+c]);
  const across=(i,c)=>(L[3*(i+n)+c]-L[3*i+c])/(W+3.2);
  const width=W*.5+3;
  const base=j=>ceilingGroups*12+ceilingStride*j;
  const pack=v=>Math.min(127,Math.max(-127,Math.round(v*8)))&255;
  for(let j=0;j<n;j++)words[base(j)]=ceilingGroups;
  for(let i=0;i<n;i++)for(let side=0;side<2;side++){
    const src=3*(i+side*n),dst=(i>>1)*12+(i&1)*2+side;
    const x=L[src],z=L[src+2],lane=((i&1)*2+side)*8;
    data[dst]=x;data[dst+4]=L[src+1];data[dst+8]=z;
    function store(j,lo,hi) {
      const b=base(j),k=b+4+(i>>1)*2;
      words[k]|=pack(lo)<<lane;
      words[k+1]|=pack(hi)<<lane;
      if(lo<=hi && lo<=width+1 && hi>=-width-1){
        words[b]=Math.min(words[b],i>>1);
        words[b+1]=Math.max(words[b+1],(i>>1)+1);
      }
    }
    store(i,-16,16);
    // Starting at this fixture, clip its field of view to the two ends
    // of each wall segment. A cross section sees a single lateral interval.
    for(const step of [-1,1]){
      let ax=0,az=0,bx=0,bz=0,blocked=false;
      for(let j=i+step;j>=0&&j<n;j+=step){
        if(blocked){store(j,16,-16);continue;}
        const dx=row(j,0)-x,dz=row(j,2)-z,ux=across(j,0),uz=across(j,2);
        let lo=-1e5,hi=1e5;
        function clip(c,m){
          if(m>0)lo=Math.max(lo,-c/m);
          else if(m<0)hi=Math.min(hi,-c/m);
          else if(c<0)blocked=true;
        }
        clip(ax*dz-az*dx,ax*uz-az*ux);
        clip(bz*dx-bx*dz,bz*ux-bx*uz);
        store(j,lo,hi);
        const lx=dx-ux*width*step,lz=dz-uz*width*step,rx=dx+ux*width*step,rz=dz+uz*width*step;
        if(j===i+step||ax*lz-az*lx>0){ax=lx;az=lz}
        if(j===i+step||bx*rz-bz*rx<0){bx=rx;bz=rz}
        blocked ||= ax*bz-az*bx<0;
      }
    }
  }
  if(n%2)for(let j=0;j<n;j++){
    const k=base(j)+4+(n>>1)*2;
    words[k]|=0x7f7f0000;words[k+1]|=0x81810000;
  }
  return data;
}
function createNativeLights(device) {
  let last, covered, texture, views;
  return function floodView(){
    const t=FLOOD.u.tFlood.value;
    if(last===t && covered===TUN.lamps) return views;
    const {width:w,height:h,data}=t.image;
    covered=TUN.lamps;
    const strip=covered?lightStrip(w,h):null;
    texture?.destroy();
    texture=device.createTexture({size:[w,h,t.userData.directions?9:strip?3:2],format:'rgba16float',
      usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.COPY_DST});
    if(data.length===4*w*h){
      device.queue.writeTexture({texture},data,{bytesPerRow:8*w},[w,h]);
      if(t.userData.beam) device.queue.writeTexture({texture,origin:[0,0,1]},t.userData.beam,{bytesPerRow:8*w},[w,h]);
    }
    if(t.userData.directions)device.queue.writeTexture({texture,origin:[0,0,3]},
      t.userData.directions,{bytesPerRow:8*w,rowsPerImage:h},[w,h,6]);
    if(strip)device.queue.writeTexture({texture,origin:[0,0,2]},strip.cells,{bytesPerRow:8*strip.w},[strip.w,strip.h]);
    last=t;
    views={strip:strip?.win,banks:texture.createView()};
    return views;
  };
}
function createNativeAir(device,module,frame,compare,clamp,wrap){
  const volume=device.createTexture({size:[112,64,33],dimension:'3d',format:'rgba16float',
    usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.STORAGE_BINDING}).createView();
  let pipeline;
  const ready=device.createComputePipelineAsync({label:'Light through air',layout:'auto',
    compute:{module,entryPoint:'traceAir'}}).then(p=>{pipeline=p;});
  let group,lastLight,lastShadow,lastSky;
  return {volume,ready,trace(encoder,shadow,light,sky){
    if(light!==lastLight || shadow!==lastShadow || sky!==lastSky){
      group=device.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries:[
        {binding:0,resource:{buffer:frame}},{binding:1,resource:light},
        {binding:2,resource:wrap},{binding:3,resource:shadow},{binding:4,resource:compare},
        {binding:10,resource:sky},
        {binding:18,resource:clamp},{binding:23,resource:volume}
      ]});
      lastLight=light;lastShadow=shadow;lastSky=sky;
    }
    const pass=encoder.beginComputePass({label:'Light through air'});
    pass.setPipeline(pipeline);pass.setBindGroup(0,group);pass.dispatchWorkgroups(14,8);pass.end();
  }};
}
