// Camera-space post processing. All intermediates remain on the GPU.
// Positive alpha stores direct light plus 2 for bodywork or 4 for wheels.
// Negative alpha measures how much light the car blocks at the road.
async function createNativePost(device,format,weatherPass) {
  const shader=device.createShaderModule({label:'Race camera',code:`
struct Lens {
  res:vec4f, // width, height, tan(fov/2) by axis
  depth:vec4f, // near, far, cut, shutter
  settings:vec4f, // exposure, white balance, shutter limit factor, seed
  grade:vec4f, // exposure, contrast, saturation, sharpening
  focus:vec4f, // distance, aperture, circle limit, background
  motion:vec4f, // speed limit, barrel, spin, inverse mean temporal weight
  last:mat4x4f,
  centres:array<vec4f,8>,
  delta:array<mat4x4f,8>,
  wheel:array<vec4f,4>,
  axle:array<vec4f,4>,
  disk:array<vec4f,48>,
  grid:vec4f, // scene dimensions and image displacement in scene pixels
  meter:vec4f, // target grey, elapsed time, lower and upper exposure limits
  forward:array<vec4f,8>, weather:f32, tint:f32, cover:f32, aperture:f32,
  pipes:array<vec4f,8>, upTime:vec4f,
  hub:vec4f, rackDelta:mat4x4f, samples:vec4f
}
@group(0) @binding(0) var<uniform> lens:Lens;
@group(0) @binding(1) var img:texture_2d<f32>;
@group(0) @binding(2) var zbuf:texture_depth_multisampled_2d;
@group(0) @binding(15) var frontZ:texture_depth_2d;
@group(0) @binding(3) var bilinear:sampler;
@group(0) @binding(4) var history:texture_2d<f32>;
@group(0) @binding(5) var shade:texture_2d<f32>;
@group(0) @binding(6) var bloom:texture_2d<f32>;
@group(0) @binding(7) var cells:texture_2d<u32>;
@group(0) @binding(8) var<storage,read_write> iris:vec2f;
@group(0) @binding(9) var<storage,read> adaptation:vec2f;
// Chase computes motion once per scene point. Rain uses distance.
// The shutter and final image use the shift in scene pixels.
@group(0) @binding(16) var motionOut:texture_storage_2d<rgba16float,write>;
@group(0) @binding(17) var motionMap:texture_2d<f32>;
fn sharedMotion()->bool {return lens.samples.w==2.;}
override canDefocus:bool=true;

// Read the existing blurred light pyramid once, metering the road ahead.
// A small patch of sky or a lamp at the edge cannot expose the entire shot.
var<workgroup> lightBins:array<vec2f,64>;
@compute @workgroup_size(8,8) fn expose(@builtin(local_invocation_id) id:vec3u,
                                        @builtin(local_invocation_index) lane:u32){
  let uv=(vec2f(id.xy)+.5)/8.;
  // Centre-weight the lane under the vanishing point. At a tunnel exit
  // or in the shade of a tower, a strip of sunlight above it can be
  // many stops brighter than the surface a driver is steering onto.
  let pos=(uv-vec2f(.5,.607))*vec2f(1.33,1.81);
  let weight=max(.04,1.-dot(pos,pos));
  let radiance=textureSampleLevel(bloom,bilinear,uv,4.).rgb*lens.settings.x;
  let grey=dot(radiance,vec3f(.2126,.7152,.0722));
  lightBins[lane]=vec2f(log2(clamp(grey,.017,1.5)),1.)*weight*weight;
  workgroupBarrier();
  for(var step=32u;step>0u;step>>=1u){
    if(lane<step){lightBins[lane]+=lightBins[lane+step];}
    workgroupBarrier();
  }
  if(lane==0u){
    let m=lightBins[0];
    let goal=clamp(.7*(lens.meter.x-m.x/m.y),lens.meter.z,lens.meter.w);
    // Brightness changes faster on emerging from cover. On a cut the
    // new camera starts with its own reading, even on a replay seek.
    let rate=select(1.7,3.2,goal<iris.x);
    let a=select(1.-exp(-rate*lens.meter.y),1.,lens.depth.z>.5||iris.y==0.);
    let ev=mix(iris.x,goal,a);
    iris=vec2f(ev,exp2(ev));
  }
}
@vertex fn vs(@builtin(vertex_index) i:u32)->@builtin(position) vec4f {
  return vec4f(f32(i&1u)*4.-1.,f32(i>>1u)*4.-1.,0.,1.);
}
fn sampleAt(uv:vec2f)->vec4f {return textureSampleLevel(img,bilinear,uv,0.);}
fn surfaceZ(p:vec2i,foreground:bool)->f32 {
  // The four samples can straddle a passing car and the road. At its
  // silhouette use the depth of the foreground for both motion and focus.
  var z:f32;
  if(lens.samples.w>0.){
    z=textureLoad(frontZ,p,0);
  }else{
    z=textureLoad(zbuf,p,0);
    if(foreground){
      z=max(max(z,textureLoad(zbuf,p,1)),max(textureLoad(zbuf,p,2),textureLoad(zbuf,p,3)));
    }
  }
  let n=lens.depth.x; let f=lens.depth.y;
  return n*f/(n+(f-n)*z);
}
fn depthAt(p:vec2i)->f32 {
  return surfaceZ(p,false);
}
// Reconstruct from the same scene sample that supplied the body mask.
// At native size resolvePixel already uses the unshifted texel index.
fn sceneTexel(uv:vec2f)->vec2f {
  let grid=lens.grid.xy;
  let offset=select(vec2f(0.),lens.grid.zw,grid.x/lens.res.x<.999);
  return clamp(floor(uv*grid+offset),vec2f(0.),grid-1.);
}
fn eyeZ(uv:vec2f)->f32 {
  let p=vec2i(sceneTexel(uv));
  if(sharedMotion()){return textureLoad(motionMap,p,0).x;}
  return depthAt(p);
}
fn eye(uv:vec2f,w:f32)->vec3f {return vec3f((uv-.5)*vec2f(2.,-2.)*lens.res.zw,-1.)*w;}
fn pixelEye(uv:vec2f,w:f32)->vec3f {
  // Undo projection jitter to keep motion vectors stable over flat surfaces.
  return eye((sceneTexel(uv)+.5-lens.grid.zw)/lens.grid.xy,w);
}
fn screen(p:vec4f)->vec2f {return p.xy/p.w*vec2f(.5,-.5)+.5;}
fn previous(p:vec3f,isCar:bool)->vec3f {
  var old=vec4f(p,1.);
  if(lens.hub.w>0. && distance(p,lens.hub.xyz)<lens.hub.w){
    return vec3f(screen(lens.last*(lens.rackDelta*old)),1.);
  }
  if(isCar) {
    // The radius of one car also covers the next lane. Measure to
    // each chassis axis so a passing car keeps its own motion.
    var j=-1;var best=16.;
    for(var i=0;i<8;i++){
      let d=p-lens.centres[i].xyz;
      let dist=dot(d,d);
      if(dist<16.){
        let x=dot(d,lens.forward[i].xyz);
        let end=max(0.,abs(x-.28)-2.06);
        let score=dist-.986*x*x+end*end;
        if(score<best){best=score;j=i;}
      }
    }
    if(j<0){return vec3f(screen(lens.last*old),0.);}
    old=lens.delta[j]*old;
  }
  return vec3f(screen(lens.last*old),1.);
}
fn peak(c:vec3f)->f32{return max(c.x,max(c.y,c.z));}
fn bounded(c:vec3f)->vec3f{return c/(1.+peak(c));}
fn restore(c:vec3f)->vec3f{return c/max(.0001,1.-peak(c));}
fn yc(c:vec3f)->vec3f{return vec3f(.25*c.x+.5*c.y+.25*c.z,.5*(c.x-c.z),-.25*c.x+.5*c.y-.25*c.z);}
fn rgb(c:vec3f)->vec3f{return vec3f(c.x+c.y-c.z,c.x+c.z,c.x-c.y-c.z);}
fn lastAt(p:vec2f)->vec3f{return textureSampleLevel(history,bilinear,p,0.).rgb;}
fn cubic(uv:vec2f)->vec3f {
  let grid=lens.res.xy; let p=uv*grid; let t=floor(p-.5)+.5; let f=p-t;
  let a=f*(-.5+f*(1.-.5*f)); let b=1.+f*f*(-2.5+1.5*f);
  let c=f*(.5+f*(2.-1.5*f)); let d=f*f*(-.5+.5*f); let m=b+c;
  let lo=(t-1.)/grid; let hi=(t+2.)/grid; let v=(t+c/m)/grid;
  let s=lastAt(v)*(m.x*m.y)
    +lastAt(vec2f(v.x,lo.y))*(m.x*a.y)+lastAt(vec2f(lo.x,v.y))*(a.x*m.y)
    +lastAt(vec2f(v.x,hi.y))*(m.x*d.y)+lastAt(vec2f(hi.x,v.y))*(d.x*m.y);
  return max(vec3f(0.),s/(m.x*(a.y+m.y+d.y)+(a.x+d.x)*m.y));
}
// The per-sample light term lies between -1 and 1. A single car
// sample contributes 12/4, a rotating wheel 60/4. This leaves room
// for all four samples without confusing tyre coverage with a shadow.
fn surfaceTag(a:f32)->f32 {
  if(a<1.5){return a;}
  let count=round(a/3.);
  let rims=floor(count*.2);
  let body=count-5.*rims;
  // Reproject mixed pixels with the foreground silhouette. Rotate
  // only the exposed wheel, not the surrounding bodywork or road.
  return select(2.,4.,rims>=2. && rims>=body)+saturate(a-count*3.);
}
fn resolvePixel(p:vec2f)->vec4f {
  let size=lens.res.xy;let uv=p/size;
  let grid=lens.grid.xy;let jp=lens.grid.zw;
  let scale=grid.x/size.x;let up=scale<.999;
  let qi=uv*grid;let ti=floor(qi+jp)+.5;
  let ij=vec2i(floor(select(qi,ti,up)));
  let hi=vec2i(grid)-1;
  let src=textureLoad(img,clamp(ij,vec2i(0),hi),0);
  let c=vec4f(select(vec3f(0.),src.rgb,all(src.rgb<vec3f(1e5))),surfaceTag(src.a));
  let tag=round(src.a/3.);
  let coverage=tag-4.*floor(tag*.2);
  let z=surfaceZ(clamp(ij,vec2i(0),hi),coverage>0. && coverage<4.);
  let prev=previous(select(pixelEye(uv,z),eye(uv,z),up),c.a>1.5);
  if(sharedMotion()){
    // Keep the shift small enough to store at half precision. Subtract
    // the camera jitter before measuring how far the surface traveled.
    let shift=(prev.xy-(p-jp)/size)*size;
    textureStore(motionOut,ij,vec4f(z,shift,prev.z));
    storeGrid(vec2u(ij),z);
  }
  if(lens.depth.z>.5||any(prev.xy<vec2f(0.))||any(prev.xy>vec2f(1.))){
    if(up){
      let fresh=sampleAt((qi+jp)/grid).rgb;
      return vec4f(select(c.rgb,fresh,all(fresh<vec3f(1e5))),c.a);
    }
    return c;
  }
  let hist=cubic(prev.xy);
  let old=yc(bounded(select(c.rgb,hist,all(hist<vec3f(1e5)))));
  let cur=yc(bounded(c.rgb));
  var s=cur;var sq=cur*cur;
  for(var i=-1;i<=1;i++){for(var j=-1;j<=1;j++){
    if(i==0&&j==0){continue;}
    let q=clamp(ij+vec2i(i,j),vec2i(0),hi);
    let tap=textureLoad(img,q,0).rgb;
    let t=yc(bounded(select(vec3f(0.),tap,all(tap<vec3f(1e5)))));
    s+=t;sq+=t*t;
  }}
  let mu=s/9.;let sigma=sqrt(abs(sq/9.-mu*mu));let diff=old-mu;
  let clipped=mu+diff/max(1.,peak(abs(diff)/(sigma*1.25+.0001)));
  let motion=length((uv-prev.xy)*size);
  var a=select(.5,mix(.1,.3,saturate(motion/16.)),prev.z>.5);
  if(sharedMotion()){
    // Keep a steady history for fine fences. Trust the new sample more
    // on a turning wheel or where the current view differs from the last.
    let change=smoothstep(.024,.13,abs(cur.x-clipped.x));
    a=mix(a,.56,change*smoothstep(.5,5.,motion));
  }
  if(up){
    // Reconstruct detail from the eight subpixel locations with the original
    // distance weight and motion-dependent compensation.
    let dd=(qi-ti+jp)/scale;
    let g=exp(-2.29*dot(dd,dd));
    a=mix(a*max(.15,g),min(1.,a*g*lens.motion.w),smoothstep(.5,2.5,motion));
  }
  let resolved=restore(rgb(mix(clipped,cur,a)));
  return vec4f(select(c.rgb,resolved,all(resolved<vec3f(1e5))),c.a);
}
@group(0) @binding(10) var destination:texture_storage_2d<rgba16float,write>;
@compute @workgroup_size(16,8) fn temporal(@builtin(global_invocation_id) at:vec3u){
  if(all(at.xy<vec2u(lens.res.xy))){
    textureStore(destination,vec2i(at.xy),resolvePixel(vec2f(at.xy)+.5));
  }
}
// Every horizon lookup addresses an even scene texel. Store that exact grid
// once instead of repeatedly reading the multisample depth attachment.
@fragment fn depthGrid(@builtin(position) at:vec4f)->@location(0) u32 {
  return bitcast<u32>(depthAt(vec2i(at.xy)*2));
}
// In rain the overlapping cards all need the same soft intersection.
// Resolve it once per scene pixel. At even pixels also emit the unmodified
// horizon grid for ambient shadowing and the next frame's reflections.
@group(0) @binding(11) var cameraGridOut:texture_storage_2d<r32uint,write>;
fn storeGrid(p:vec2u,z:f32){
  if(((p.x|p.y)&1u)==0u){
    textureStore(cameraGridOut,p>>vec2u(1u),vec4u(bitcast<u32>(z),0u,0u,0u));
  }
}
@fragment fn weatherDepth(@builtin(position) at:vec4f)->@location(0) f32 {
  let p=vec2u(at.xy);
  let z=depthAt(vec2i(p));
  storeGrid(p,z);
  return z;
}
fn cell(uv:vec2f)->vec3f {
  let grid=ceil(lens.grid.xy*.5);let i=floor(uv*grid);
  let texel=clamp(vec2i(i),vec2i(0),vec2i(grid)-1);
  return eye((i+.5)/grid,bitcast<f32>(textureLoad(cells,texel,0).r));
}
fn jitter(p:vec2f)->f32{return fract(52.9829189*fract(dot(p,vec2f(.06711056,.00583715))));}
@fragment fn ambient(@builtin(position) at:vec4f)->@location(0) f32 {
  let stepUV=1./ceil(lens.grid.xy*.5);let uv=at.xy*stepUV;
  let p=cell(uv);let w=-p.z;
  if(w>20000.){return 1.;}
  let l=p-cell(uv-vec2f(stepUV.x,0.));let r=cell(uv+vec2f(stepUV.x,0.))-p;
  let a=p-cell(uv-vec2f(0.,stepUV.y));let b=cell(uv+vec2f(0.,stepUV.y))-p;
  let n=normalize(cross(select(a,b,abs(b.z)<abs(a.z)),select(l,r,abs(r.z)<abs(l.z))));
  let radius=max(6.,w*.02);let span=min(vec2f(.15),radius/w/lens.res.zw*.5);
  let rot=6.2832*jitter(at.xy);let jit=fract(rot*1.618);
  let invR2=1./(radius*radius);
  var occ=0.;
  for(var i=0;i<4;i++){
    let angle=rot+f32(i)*.7854;let dir=vec2f(cos(angle),sin(angle))*span;
    var horizon=vec2f(0.);
    for(var k=0;k<5;k++){
      let stepSize=(f32(k)+jit)/5.+.04;let off=dir*stepSize*stepSize;
      let fwd=cell(uv+off)-p;let back=cell(uv-off)-p;
      let l2=vec2f(dot(fwd,fwd),dot(back,back));
      let h=vec2f(dot(fwd,n),dot(back,n))*inverseSqrt(l2+.000001)-.05;
      horizon=max(horizon,h*max(vec2f(0.),1.-l2*invR2));
    }
    occ+=horizon.x+horizon.y;
  }
  return 1.-occ/8.;
}
@group(0) @binding(12) var waterInAir:texture_2d<f32>;
fn compositeWeather(c:vec3f,uv:vec2f)->vec3f {
  if(lens.weather==0.){return c;}
  let veil=textureSampleLevel(waterInAir,bilinear,uv,0.);
  return c*(1.-veil.a)+veil.rgb;
}
@fragment fn glare(@builtin(position) p:vec4f)->@location(0) vec4f {
  // Cover all sixteen pixels in each patch. A sparse sample can miss
  // a distant light completely as it crosses the road at speed.
  let grid=2.*ceil(lens.res.xy/8.);
  let uv=p.xy/grid;let t=vec2f(.25)/grid;
  let s=vec2f(t.x,-t.y);
  let light=(sampleAt(uv+t)+sampleAt(uv-t)+sampleAt(uv+s)+sampleAt(uv-s)).rgb*.25;
  // The glow needs only RGB. Store brightness in stops alongside it.
  // Successive mips average light in RGB and log luminance in alpha.
  let sky=compositeWeather(light,uv);
  return vec4f(sky,log2(max(.001,dot(sky,vec3f(.2126,.7152,.0722)))));
}
@group(0) @binding(13) var glints:texture_2d<f32>;
// Spread light in the lens after visibility, rain and smoke. Take
// a centre of light inside each small tile so distant sources move
// continuously. A white wall has little contrast with its surroundings.
struct Flare {
  @builtin(position) pos:vec4f, @location(0) offset:vec2f,
  @location(1) @interpolate(flat) radiant:vec3f,
  @location(2) @interpolate(flat) spread:vec2f
}
@vertex fn pupil(@builtin(vertex_index) vertex:u32,@builtin(instance_index) i:u32)->Flare {
  let grid=textureDimensions(img,1);
  let cell=vec2u(i%grid.x,i/grid.x);
  let uv=(vec2f(cell)+.5)/vec2f(grid);
  var v:Flare;
  v.pos=vec4f(2.,2.,0.,1.);
  let light=textureLoad(img,cell,1).rgb;
  let lum=peak(light);
  let ev=lens.settings.x*adaptation.y;
  if(lum*ev<.53){return v;}
  let field=textureSampleLevel(img,bilinear,uv,3.8).rgb;
  let gate=peak(field);
  let radiance=lum-max(.53/ev,gate*1.35);
  if(radiance<=0.){return v;}
  let p=cell*2u;
  let a=peak(textureLoad(img,p,0).rgb);
  let b=peak(textureLoad(img,p+vec2u(1,0),0).rgb);
  let c=peak(textureLoad(img,p+vec2u(0,1),0).rgb);
  let d=peak(textureLoad(img,p+vec2u(1,1),0).rgb);
  let shift=.25*vec2f(b+d-a-c,c+d-a-b)/(a+b+c+d);
  let scale=clamp(lens.res.y/900.,.7,2.4);
  let r=vec2f(f32(vertex&1u),f32(vertex>>1u))*2.-1.;
  let centre=uv+shift/vec2f(grid);
  let pos=centre+r*scale*56./lens.res.xy;
  v.pos=vec4f(pos*vec2f(2.,-2.)+vec2f(-1.,1.),0.,1.);
  v.offset=r;
  // Normalize by area. Outside a camera, retain the less regular
  // streaks of a wide pupil rather than a crisp, stopped-down iris.
  let compact=1.-smoothstep(.045,.43,gate/lum);
  let wings=mix(.25,1.,lens.aperture)*(.2+.8*compact);
  let warmth=lens.cover*lens.tint;
  v.radiant=light*((radiance/lum)/(scale*scale));
  v.spread=vec2f(wings,warmth);
  return v;
}
@fragment fn flare(f:Flare)->@location(0) vec4f{
  let r2=dot(f.offset,f.offset);
  let d=f.offset*56.;
  // Three pairs of wings with a softer, oblique fourth lobe. Integrate
  // patches of light rather than attaching stars to lamp coordinates.
  let u=vec4f(.082*d.x+.997*d.y,.891*d.x+.454*d.y,
              .818*d.x-.575*d.y,.448*d.x-.894*d.y);
  let q=1.+(r2*3.15)+u*u*vec4f(.46,.74,.55,.92);
  let rays=dot(vec4f(1.,.67,.69,.18),1./(q*q));
  let cloud=1.+r2*9.4;
  let inner=1.+r2*117.;
  let halo=(.0165/(cloud*cloud)+.037/(inner*inner))*(.49+1.65*f.spread.y);
  let edge=1.-smoothstep(.42,1.,r2);
  return vec4f(f.radiant*edge*(halo+.0026*f.spread.x*rays),0.);
}
// A hot jet displaces the background, even when the gas emits no visible
// light. Integrate the optical path deficit in the spare channel alongside
// the lens streaks. Small overlapping parcels approximate the mixing layer.
struct Jet {
  @builtin(position) pos:vec4f, @location(0) q:vec2f,
  @location(1) @interpolate(flat) gas:vec2f
}
@vertex fn exhaust(@builtin(vertex_index) vertex:u32,@builtin(instance_index) id:u32)->Jet {
  var v:Jet;
  v.pos=vec4f(2.,2.,0.,1.);
  let i=id/24u;
  let pipe=lens.pipes[i];
  if(pipe.w<=0.){return v;}
  let forward=lens.forward[i];
  let up=lens.upTime.xyz;
  let seed=f32(id)*2.39996;
  let age=fract(f32(id%24u)/24.+lens.upTime.w*2.1+.37*f32(i));
  let s=age*(.6+1.5*age);
  let mixRadius=.045+.138*s;
  let eddy=seed+age*12.;
  let swirl=up*sin(eddy*1.23)+cross(forward.xyz,up)*cos(eddy);
  let lift=s*(.07+.53*s/(1.+forward.w*.2));
  let p=pipe.xyz-forward.xyz*s+up*lift+swirl*(.064*s);
  let z=-p.z;
  if(z<lens.depth.x || z>180.){return v;}
  let q=vec2f(f32(vertex&1u),f32(vertex>>1u))*2.-1.;
  let radius=mixRadius*(.78+.22*cos(seed*5.));
  let focal=.5*lens.res.y/lens.res.w;
  let pixels=radius*focal/z;
  let fade=smoothstep(.04,.12,age)*(1.-smoothstep(.64,1.,age))*smoothstep(.65,2.,pixels);
  // Constant pressure, air as proxy. Gladstone-Dale K=2.23e-4 m^3/kg.
  // Mix entrained air into a ~1223 K full-load jet (McLaren Racing).
  let temp=293.+(150.+780.*pipe.w)*.045/mixRadius;
  let dn=.000223*1.204*(1.-293./temp);
  v.pos=vec4f((p.xy+radius*q)/(lens.res.zw*z),0.,1.);
  v.q=q;
  v.gas=vec2f(z,dn*pixels*focal*fade);
  return v;
}
@fragment fn refraction(v:Jet)->@location(0) vec4f{
  let uv=v.pos.xy/(4.*ceil(lens.res.xy/8.));
  let depth=surfaceZ(vec2i(sceneTexel(uv)),true);
  let core=saturate(1.-dot(v.q,v.q));
  // A foreground surface hides the gas. At equal range there is no
  // background displacement (background-oriented schlieren geometry).
  let path=v.gas.y*saturate(1.-v.gas.x/depth)*core*core*core;
  return vec4f(0.,0.,0.,path);
}
@fragment fn down(@builtin(position) p:vec4f)->@location(0) vec4f {
  return sampleAt(p.xy/vec2f(max(textureDimensions(img)/2u,vec2u(1u))));
}
// Roll off the three channels together on pigment and separately
// on the brightest lights. Both agree on greys and midtones.
fn shoulder(c:vec3f)->vec3f {
  let d=max(vec3f(0.),c-.53);
  return c-d*(d/(.47+d));
}
fn grade(c:vec3f,sky:f32)->vec3f {
  let wb=lens.settings.y;
  let g=lens.grade.xyz;
  let a=max(vec3f(0.),c*vec3f(1.-wb,1.,1.+1.6*wb)/(1.-.2126*wb+.1155*wb));
  let night=lens.tint;
  let y=max(dot(a,vec3f(.2126,.7152,.0722)),.00001);
  // A soft toe preserves detail in the tyre shadow. The slope and
  // brightness meet the middle of the curve at five percent grey.
  let x=min(.05,y);
  let grey=y-x*(.48-4.8*x);
  let contrast=g.y*mix(1.022,1.073,night);
  let level=mix(.196,.18,night)*g.x*pow(grey/.18,contrast);
  let v=a*(level/y);
  let ch=saturate((peak(v)+peak(-v))/max(.00001,peak(v)));
  let sat=(g.z-1.)*(1.-.5*sky)*smoothstep(.08,.3,ch);
  let dye=max(vec3f(0.),v+(v-level)*sat);
  // Use the per-channel brightness to keep lamp detail, then limit
  // hue drift by restoring a fraction of the original chromaticity.
  let exposed=shoulder(dye);
  let l=dot(exposed,vec3f(.2126,.7152,.0722));
  let tint=dye-level;
  let range=(1.-l)/max(.00001,peak(tint));
  let fade=1.-smoothstep(.57,3.2,level);
  let fixed=l+tint*min(range,fade*l/max(.00001,level));
  return mix(exposed,fixed,.63);
}
fn softSpill(halo:vec3f,close:vec3f,ev:f32)->vec3f{
  let centre=max(vec3f(0.),mix(halo,close,.48)-.56/ev);
  return centre*((.025+.032*lens.cover*lens.tint)/(1.+peak(centre)*ev*.12));
}
${visorGlass(true)}
fn circle(w:f32)->f32{return min(lens.focus.z,abs(1.-lens.focus.x/w)*lens.focus.y)*lens.res.y/720.;}
@fragment fn film(@builtin(position) pixel:vec4f)->@location(0) vec4f {
  let size=lens.res.xy;
  let aspect=vec2f(size.x/size.y,1.);
  let barrel=lens.motion.y;
  let offset=pixel.xy/size-.5;let d=offset*aspect;
  var uv=.5+offset*(1.+barrel*dot(d,d))/(1.+barrel*.25*dot(aspect,aspect));
  let optics=textureSampleLevel(glints,bilinear,uv,0.);
  let bend=vec2f(dpdx(optics.a),dpdy(optics.a));
  if(dot(bend,bend)>.0001){
    let displaced=uv-clamp(bend,vec2f(-2.),vec2f(2.))/size;
    let nearZ=eyeZ(uv);
    if(abs(eyeZ(displaced)-nearZ)<.08*nearZ){uv=displaced;}
  }
  let radial=length((uv-.5)*aspect);let rim=smoothstep(.18,.75,radial);
  let src=sampleAt(uv);
  let texel=sceneTexel(uv);
  var travel:vec4f;
  var w:f32;
  if(sharedMotion()){
    travel=textureLoad(motionMap,vec2i(texel),0);
    w=travel.x;
  }else{w=surfaceZ(vec2i(texel),src.a>1.5);}
  let body=saturate(src.a-1.);let tyre=saturate(src.a-3.);
  let share=saturate(src.a-2.*body-2.*tyre);
  let pixelStep=1./size;
  let du=vec2f(pixelStep.x,0.);let dv=vec2f(0.,pixelStep.y);
  let north=bounded(sampleAt(uv-dv).rgb);let west=bounded(sampleAt(uv-du).rgb);
  let east=bounded(sampleAt(uv+du).rgb);let south=bounded(sampleAt(uv+dv).rgb);
  let mn=min(vec3f(1.),min(min(north,west),min(east,south)));
  let mx=max(vec3f(0.),max(max(north,west),max(east,south)));
  let sum=north+west+east+south;
  var lobe=clamp(peak(max(-mn/(4.*mx+.00001),(1.-mx)/(4.*mn-4.00001))),-.1875,0.)*lens.grade.w;
  if(src.a<=1. && !sharedMotion()){
    lobe=mix(lobe,.19,lens.focus.w*(.18+.82*rim)*smoothstep(max(24.,lens.focus.x*2.),max(85.,lens.focus.x*5.),w));
  }
  var c=restore(clamp((lobe*sum+bounded(src.rgb))/(4.*lobe+1.),vec3f(0.),vec3f(.999)));
  let rush=lens.settings.z;let k=size.y/720.;
  let j=jitter(pixel.xy);var vel=vec2f(0.);
  if(lens.depth.w>0.){
    let sampleUV=(texel+.5-lens.grid.zw)/lens.grid.xy;
    let p=eye(sampleUV,w);
    var old:vec3f;
    if(sharedMotion()){old=vec3f(sampleUV+travel.yz/size,travel.w);}
    else{old=previous(p,body>.5);}
    vel=(select(uv,sampleUV,sharedMotion())-old.xy)*lens.depth.w*old.z;
    // Projected motion already increases toward the edge of the lens.
    // A second radial multiplier smeared passing cars and nearby signs.
    let cap=lens.motion.x*k*(1.+2.*rush);
    let speed=length(vel*size); let span=min(cap,speed);
    if(speed>cap){vel*=cap/speed;}
    var wi=-1;
    if(tyre>.5 && distance(p,lens.centres[0].xyz)<4. && abs(lens.motion.z)>.02){
      for(var i=0;i<4;i++){if(distance(p,lens.wheel[i].xyz)<.45){wi=i;}}
    }
    if(wi>=0){
      let centre=lens.wheel[wi].xyz;let axis=lens.axle[wi].xyz;let r=p-centre;
      var acc=vec4f(c,1.);
      for(var i=0;i<12;i++){
        let a=lens.motion.z*((f32(i)+j)/12.-.5);
        let q=centre+r*cos(a)+cross(axis,r)*sin(a)+axis*dot(axis,r)*(1.-cos(a));
        let t=sampleAt(.5+q.xy*vec2f(.5,-.5)/(-q.z*lens.res.zw));
        acc+=vec4f(t.rgb,1.)*saturate(t.a-3.);
      }
      c=acc.rgb/acc.a;
    }else if(span>1.){
      let count=select(12,24,span>48.*k);
      // The road runs past the camera. The shadow travels with its car.
      // Integrate the road with a denominator of received light, then
      // restore the exposure at this pixel. Every shutter tap still counts.
      let received=1.+min(src.a,0.);
      var acc=vec4f(c,received);
      // Submit four independent taps before processing their coverage.
      // The shutter samples and accumulation order stay unchanged.
      for(var i=0;i<count;i+=4){
        let d=.5-(vec4f(0.,1.,2.,3.)+f32(i)+j)/f32(count);
        let a=sampleAt(uv+vel*d.x);let b=sampleAt(uv+vel*d.y);
        let e=sampleAt(uv+vel*d.z);let f=sampleAt(uv+vel*d.w);
        let tags=vec4f(a.a,b.a,e.a,f.a);
        let blend=1.-abs(saturate(tags-1.)-body);
        let level=1.+min(tags,vec4f(0.));
        acc+=vec4f(a.rgb,level.x)*blend.x;acc+=vec4f(b.rgb,level.y)*blend.y;
        acc+=vec4f(e.rgb,level.z)*blend.z;acc+=vec4f(f.rgb,level.w)*blend.w;
      }
      c=mix(c,acc.rgb*(received/max(.001,acc.a)),smoothstep(1.,3.,span));
    }
  }
  let coc=circle(w);
  if(canDefocus && coc>.25){
    var acc=vec4f(0.);
    for(var i=0;i<48;i++){
      let t=lens.disk[i];let q=uv+t.xy*coc/size-vel*(fract(j+t.w)-.5);
      acc+=vec4f(sampleAt(q).rgb,1.)*saturate(circle(eyeZ(q))-t.z*coc+1.);
    }
    if(acc.a>.5){c=mix(c,acc.rgb/acc.a,smoothstep(.25,1.25,coc));}
  }
  if(share<.999 && w<12000.){
    let stepUV=2./lens.grid.xy;
    let other=vec2f(stepUV.x,-stepUV.y);
    let q0=uv-stepUV;let q1=uv+other;let q2=uv-other;let q3=uv+stepUV;
    let z=vec4f(eyeZ(q0),eyeZ(q1),eyeZ(q2),eyeZ(q3));
    let centre=textureSampleLevel(shade,bilinear,uv,0.).r;
    let nearby=vec4f(textureSampleLevel(shade,bilinear,q0,0.).r,
                     textureSampleLevel(shade,bilinear,q1,0.).r,
                     textureSampleLevel(shade,bilinear,q2,0.).r,
                     textureSampleLevel(shade,bilinear,q3,0.).r);
    let weight=1./(1.+40.*abs(z-w)/w);
    let values=nearby*weight;
    let s=centre+values.x+values.y+values.z+values.w;
    let n=1.+weight.x+weight.y+weight.z+weight.w;
    // The wheels appear in both the live horizon and the baked
    // chassis footprint. Only the extra obstruction casts a new shadow.
    let remaining=max(.001,1.+min(src.a,0.));
    let exposure=min(1.,s/(n*remaining));
    c*=1.-(1.-share)*(1.-exposure);
  }
  c=compositeWeather(c,uv);
  let fine=textureSampleLevel(bloom,bilinear,uv,.5);
  let mid=textureSampleLevel(bloom,bilinear,uv,2.);
  let wide=textureSampleLevel(bloom,bilinear,uv,3.5);
  let halo=.2*fine.rgb+.3*mid.rgb+.5*wide.rgb;
  // Protect detail at a tunnel exit or beneath the grandstand. Where
  // the bright and dark sides meet, restrict the footprint to this side.
  let similarity=1.-smoothstep(.65,2.9,abs(fine.a-wide.a));
  let field=mix(fine.a,.27*mid.a+.73*wide.a,similarity);
  let ev=lens.settings.x*adaptation.y;
  let stops=lens.meter.x-(field+log2(ev));
  // Preserve the silhouette of a lit object against a dark wet street.
  let night=lens.tint;
  let gain=mix(clamp(.098*stops,-.30,.55),clamp(.16*stops,-.32,.6),night);
  let glow=mix(.024+.025*smoothstep(.4,1.6,peak(halo)*ev),.033+.013*smoothstep(.41,1.44,peak(halo)*ev),night);
  let streak=optics.rgb;
  let fog=softSpill(halo,fine.rgb,ev);
  // Relative illumination follows cos^4 of the chief ray angle.
  // Model a partially corrected lens and apply falloff before the shoulder.
  let ray=2.*offset*lens.res.zw;
  let cos2=1./(1.+dot(ray,ray));
  c=(mix(c,halo,glow)+streak+fog)*ev*exp2(gain)*mix(1.,cos2*cos2,.29);
  if(lens.hub.w>0.){
    let echo=uv+vec2f(.031,-.047)*(uv-.5)+vec2f(.006,.018);
    c=shield(c,offset*vec2f(2.,-2.),textureSampleLevel(bloom,bilinear,echo,1.4).rgb*ev,(uv-.5)*vec2f(2.,-2.)*lens.res.zw);
  }
  if(sharedMotion()){
    // Separate the short-range contrast from the exposure of the block.
    // Limit the effect on bright sky and on light seen through spray.
    let delta=log2(max(.001,dot(c,vec3f(.2126,.7152,.0722))))-field-log2(ev)-gain;
    c*=exp2(.115*clamp(delta,-1.5,1.3)*similarity);
  }
  c=grade(c,smoothstep(12000.,25000.,w));
  let y=dot(c,vec3f(.2126,.7152,.0722));
  c=mix(c,vec3f(y),.28*(1.-smoothstep(.014,.11,y)));
  c=select(c*12.92,1.055*pow(c,vec3f(1./2.4))-.055,c>=vec3f(.0031308));
  let xy=vec2f(pixel.x,size.y-pixel.y)+lens.settings.w;
  let noise=fract(sin(dot(xy,vec2f(12.9898,78.233)))*43758.5453)-.5;
  return vec4f(c+noise*(1./255.+.022*sqrt(c)*(1.-c)),1.);
}
@group(0) @binding(14) var live:texture_2d<f32>;
fn fullColor(pixel:vec4f)->vec4f {
  let size=lens.samples.xy;
  let local=pixel.xy/size*lens.res.xy-.5;
  let top=vec2i(textureDimensions(live))-1;
  let i=vec2i(floor(local));
  let a=textureLoad(live,max(i,vec2i(0)),0).rgb;
  let b=textureLoad(live,clamp(i+vec2i(1,0),vec2i(0),top),0).rgb;
  let c=textureLoad(live,clamp(i+vec2i(0,1),vec2i(0),top),0).rgb;
  let e=textureLoad(live,min(i+1,top),0).rgb;
  let t0=fract(local);
  let f=mix(t0,t0*t0*(3.-2.*t0),.32);
  let base=mix(mix(a,b,f.x),mix(c,e,f.x),f.y);
  if(lens.samples.z==0.){return vec4f(base,1.);}
  let offset=pixel.xy/size-.5;
  let aspect=vec2f(size.x/size.y,1.);
  let k=lens.motion.y;
  let scale=1.+k*.25*dot(aspect,aspect);
  let p=offset*aspect;
  let uv=.5+offset*(1.+k*dot(p,p))/scale;
  let texel=vec2i(sceneTexel(uv));
  var prior:vec3f;
  if(sharedMotion()){
    // Anchor the shift at this output pixel. Interpolating two shifts
    // would drag the road along with a passing car at its silhouette.
    let travel=textureLoad(motionMap,texel,0);
    prior=vec3f(uv+travel.yz/lens.res.xy,travel.w);
  }else{
    let body=textureLoad(img,vec2i(lens.res.xy*uv),0).a>1.5;
    prior=previous(eye(uv,surfaceZ(texel,body)),body);
  }
  // Invert the old lens curve. Ignore out-of-view points and limit
  // each retained color to the range of the four current neighbors.
  var ray=prior.xy-.5;
  if(k!=0.){
    let t=ray*scale;
    ray=offset;
    for(var turn=0;turn<2;turn++){ray=t/(1.+k*dot(ray*aspect,ray*aspect));}
  }
  let old=lastAt(ray+.5);
  let lo=min(min(a,b),min(c,e));
  let hi=max(max(a,b),max(c,e));
  // Limit the new edge to the recorded colors. Keep the softer blend
  // on the boundary between a lamp and a dark background.
  let guide=.25*(a+b+c+e);
  let amount=.52*(1.-smoothstep(.14,.5,peak(hi-lo)));
  let detail=clamp(base+(base-guide)*amount,lo,hi);
  let safeOld=clamp(old,lo-.006,hi+.006);
  let weight=select(0.,.49*(1.-smoothstep(.04,.27,peak(abs(safeOld-old)))),prior.z>0.&&all(abs(ray)<vec2f(.5)));
  return vec4f(mix(detail,safeOld,weight),1.);
}
struct Picture { @location(0) screen:vec4f, @location(1) history:vec4f }
@fragment fn complete(@builtin(position) pixel:vec4f)->Picture {
  let color=fullColor(pixel);
  return Picture(color,color);
}`});
  const pipe=(entryPoint,target='rgba16float',constants={})=>device.createRenderPipelineAsync({
    label:entryPoint,layout:'auto',vertex:{module:shader,entryPoint:'vs'},
    fragment:{module:shader,entryPoint,constants,targets:entryPoint==='complete'?[{format},{format}]:[{format:target}]}
  });
  const temporal=device.createComputePipelineAsync({label:'temporal',layout:'auto',compute:{module:shader,entryPoint:'temporal'}});
  const sum={operation:'add',srcFactor:'one',dstFactor:'one'};
  const optics=(vertex,fragment)=>device.createRenderPipelineAsync({
    label:fragment,layout:'auto',primitive:{topology:'triangle-strip'},
    vertex:{module:shader,entryPoint:vertex},
    fragment:{module:shader,entryPoint:fragment,targets:[{format:'rgba16float',blend:{color:sum,alpha:sum}}]}
  });

  let sparkle,radiance,liveSamples,lastImage,sourceImage,targetImage,motionMap;

  const linear=device.createSampler({magFilter:'linear',minFilter:'linear',mipmapFilter:'linear'});
  const frame=new Float32Array(528);
  const exposurePass=device.createComputePipelineAsync({label:'Camera exposure',layout:'auto',compute:{module:shader,entryPoint:'expose'}});
  const [taa,scatter,jet,depth,wet,ao,film,sharp,glare,down,meter,drawWeather,complete]=await Promise.all([
    temporal,optics('pupil','flare'),optics('exhaust','refraction'),
    pipe('depthGrid','r32uint'),pipe('weatherDepth','r32float'),pipe('ambient','r8unorm'),
    pipe('film',format),pipe('film',format,{canDefocus:false}),pipe('glare'),pipe('down'),exposurePass,weatherPass,pipe('complete',format)
  ]);
  const exposure={buffer:device.createBuffer({size:8,usage:GPUBufferUsage.STORAGE})};
  let meterAt=0;
  frame.set(lensTaps,232);
  const uniform=device.createBuffer({size:frame.byteLength,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST});
  const lastVP=previousVP,matrix=new THREE.Matrix4(),centre=new THREE.Vector3(),lastEye=new THREE.Vector3();

  let w=0,h=0,sw=0,sh=0,ping,pong,ambient,grid,distance,glow,mips,spin=0;
  const live=[];
  const buf={buffer:uniform};
  // Keep one set per history side. Resize invalidates all view bindings.
  const passes=new Map();
  function bind(pipeline,bindings){
    const entries=bindings.flatMap((resource,binding)=>resource?[{resource,binding}]:[]);
    return device.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries});
  }
  function texture(x,y,fmt='rgba16float',mipLevelCount=1,usage=GPUTextureUsage.RENDER_ATTACHMENT){
    const t=device.createTexture({size:[x,y],format:fmt,mipLevelCount,
      usage:GPUTextureUsage.TEXTURE_BINDING|usage});
    live.push(t);return t;
  }
  return (encoder,colorView,depthView,outputView,width,height,sceneWidth=width,sceneHeight=height,frontDepth,dummy)=>{
    // Finish the rain and lighting once per scene pixel. On Chase the
    // previous picture can then supply detail between those samples.
    const rebuild=camMode==='Chase' && race && (frontDepth || (phase==='racing' && !race.launch)) &&
      !race.rewind && !post.lens && !reducedMotion && sceneWidth<width && sceneHeight<height;
    const outputWidth=width,outputHeight=height;
    if(rebuild){width=sceneWidth;height=sceneHeight;}
    const resized=w!==width || h!==height || !!lastImage!==rebuild ||
      (rebuild && (lastImage.width!==outputWidth || lastImage.height!==outputHeight));
    const cut=resized || post.cut || post.taaReset || lastEye.distanceTo(cam.position)>8;
    if(resized){
      for(const tex of live) tex.destroy();
      live.length=0; w=width; h=height; passes.clear();
      const history=()=>texture(w,h,'rgba16float',1,GPUTextureUsage.STORAGE_BINDING|GPUTextureUsage.RENDER_ATTACHMENT).createView();
      ping=history();pong=history();
      motionMap=texture(rebuild?w:1,rebuild?h:1,'rgba16float',1,GPUTextureUsage.STORAGE_BINDING).createView();
      liveSamples=lastImage=sourceImage=targetImage=null;
      if(rebuild){
        lastImage=texture(outputWidth,outputHeight,format);
        targetImage=texture(outputWidth,outputHeight,format).createView();
        sourceImage=lastImage.createView();
        liveSamples=texture(w,h,format).createView();
      }

      const x=Math.ceil(w/8),y=Math.ceil(h/8),levels=Math.min(6,2+Math.floor(Math.log2(Math.max(x,y))));
      const gl=texture(2*x,2*y,'rgba16float',levels);
      glow=gl.createView({baseMipLevel:1});
      radiance=gl.createView();
      sparkle=texture(4*x,4*y).createView();
      mips=Array.from({length:levels},(_,i)=>gl.createView({baseMipLevel:i,mipLevelCount:1}));
    }
    if(sw!==sceneWidth||sh!==sceneHeight){
      sw=sceneWidth;sh=sceneHeight;passes.clear();
      const layer=(fmt,scale,extra=0)=>{
        const texture=device.createTexture({size:[Math.ceil(sw/scale),Math.ceil(sh/scale)],format:fmt,
          usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.RENDER_ATTACHMENT|extra});
        return {texture,view:texture.createView()};
      };
      ambient?.texture.destroy();grid?.texture.destroy();distance?.texture.destroy();
      ambient=layer('r8unorm',2);grid=layer('r32uint',2,GPUTextureUsage.STORAGE_BINDING);
      distance=layer('r32float',1);
    }
    if(!passes.size){
      const rr=.5*w/sw, eg=Math.sqrt(Math.PI/2.29)*Math.tanh(1.202*Math.sqrt(2.29)*rr)/(2*rr);
      frame[23]=1/(eg*eg);
    }
    // WebGPU screen Y increases downwards, so projection jitter displaces
    // screen samples by (-jx,+jy), in contrast to the GL bottom-left grid.
    const [jx,jy]=post.jit[post.frame%8];
    frame.set([sw,sh,-jx,jy],424);
    const time=replay?.t??worldTime.value;
    const night=TOD.t.night;
    frame.set([Math.log2(night ? .131 : .187),reducedMotion?0:clamp(time-meterAt,0,.1),-.55,night ? .6 : 1.35],428);
    meterAt=time;
    const u=post.mat.uniforms,L=post.lens;
    const shutter=post.blur&&!cut?post.shutter:0;
    frame.set([w,h,1/cam.projectionMatrix.elements[0],1/cam.projectionMatrix.elements[5],
      cam.near,cam.far,+!!cut,shutter,u.exposure.value,u.wb.value,post.rush,reducedMotion?0:(post.frame%64)*7.31]);
    u.grade.value.toArray(frame,12);frame[15]=u.sharp.value;
    frame.set(L?[L.s,L.f*L.f*360/L.N/(Math.max(L.s-L.f,.01)*.024),28,0]:
      post.visorLens ?? [cam.position.distanceTo(camLook),25*post.dof,12,1-smooth(0,.05,post.dof)],16);
    frame[20]=post.blurCap;frame[21]=post.barrel;
    matrix.multiplyMatrices(lastVP,cam.matrixWorld).toArray(frame,24);
    lastVP.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse);
    lastEye.copy(cam.position);post.cut=post.taaReset=false;
    const vehicles=[car,...(race?race.cars.filter(c=>c!==car):[])];
    const hot=race&&!reducedMotion&&phaseIs('countdown','racing','replay','results','flyin');
    for(let i=0;i<8;i++){
      const c=vehicles[i],mesh=i?c?.mesh:carMesh,ud=mesh?.userData,body=ud?.body;
      frame[471+4*i]=0;
      if(!body){frame[40+4*i]=1e9;continue;}
      const prior=i ? (ud.prev ??= body.matrixWorld.clone()) : post.carPrev;
      relativeMotion(matrix,centre,prior,body.matrixWorld);
      centre.toArray(frame,40+4*i);matrix.toArray(frame,72+16*i);
      centre.setFromMatrixColumn(body.matrixWorld,0).transformDirection(cam.matrixWorldInverse).toArray(frame,432+4*i);
      if(hot && mesh.visible && c && c.eng!=='off'){
        centre.set(-2.372,.44,0).applyMatrix4(body.matrixWorld).applyMatrix4(cam.matrixWorldInverse).toArray(frame,468+4*i);
        frame[435+4*i]=Math.abs(c.vx);
        frame[471+4*i]=.015+.985*clamp(motorLoad(c)*motorRpm(c)/RPM_SHIFT,0,1);
      }
      if(!i){
        const rotation=ud.wheels[0].wm.rotation.z;
        frame[22]=clamp((rotation-spin)*shutter,-1.4,1.4);spin=rotation;
        ud.wheels.forEach(({wm},j)=>{
          centre.setFromMatrixPosition(wm.matrixWorld).applyMatrix4(cam.matrixWorldInverse).toArray(frame,200+4*j);
          centre.set(0,0,1).transformDirection(wm.matrixWorld).transformDirection(cam.matrixWorldInverse).toArray(frame,216+4*j);
        });
      }
    }
    const weather=rainMesh.visible||airMesh.visible||spray.mesh.geometry.instanceCount>0;
    frame[464]=+weather;
    frame[465]=+night;
    frame[466]=COVER.value;
    frame[467]=L?smooth(1.8,8,L.N):.52;
    centre.set(0,1,0).transformDirection(cam.matrixWorldInverse).toArray(frame,500);
    frame[503]=replay?.t??(phase==='racing'||phase==='results'?race.t:time);
    steeringMotion();
    rack.hub.toArray(frame,504);
    rack.delta.toArray(frame,508);
    // Other cameras can have several depths per pixel or a different
    // size for the scene and the shutter. They keep their own samples.
    const shared=rebuild && !!frontDepth;
    frame.set([outputWidth,outputHeight,+!cut,shared?2:+!!frontDepth],524);
    device.queue.writeBuffer(uniform,0,frame);
    let groups=passes.get(pong);
    if(!groups||groups.colorView!==colorView||groups.depthView!==depthView||groups.frontDepth!==frontDepth){
      const withDepth=(pipeline,bindings)=>{
        bindings[15]=frontDepth||dummy;
        if(pipeline===taa){bindings[11]=grid.view;bindings[16]=motionMap;}
        if(pipeline===film||pipeline===sharp||pipeline===complete)bindings[17]=motionMap;
        return bind(pipeline,bindings);
      };
      groups={colorView,depthView,frontDepth,
        complete:lastImage?withDepth(complete,[buf,pong,depthView,linear,sourceImage,null,null,null,null,null,null,null,null,null,liveSamples]):null,
        temporal:withDepth(taa,[buf,colorView,depthView,linear,ping,null,null,null,null,null,pong]),
        depth:withDepth(depth,[buf,null,depthView]),
        wet:withDepth(wet,[buf,null,depthView,null,null,null,null,null,null,null,null,grid.view]),
        ambient:bind(ao,[buf,null,null,null,null,null,null,grid.view]),
        glare:bind(glare,[buf,pong,null,linear,null,null,null,null,null,null,null,null,ping]),
        down:mips.slice(1).map((_,i)=>bind(down,[null,mips[i],null,linear])),
        scatter:bind(scatter,[buf,radiance,null,linear,null,null,null,null,null,exposure]),
        jet:withDepth(jet,[buf,null,depthView]),
        meter:bind(meter,[buf,null,null,linear,null,null,glow,null,exposure]),
        film:withDepth(film,[buf,pong,depthView,linear,null,ambient.view,glow,null,null,exposure,null,null,ping,sparkle]),
        sharp:withDepth(sharp,[buf,pong,depthView,linear,null,ambient.view,glow,null,null,exposure,null,null,ping,sparkle])};
      passes.set(pong,groups);
    }
    const draw=(pipeline,target,group,vertices=3,count=1)=>{
      const pass=encoder.beginRenderPass({colorAttachments:[{view:target,loadOp:'clear',storeOp:'store'}]});
      pass.setPipeline(pipeline);pass.setBindGroup(0,group);pass.draw(vertices,count);
      pass.end();
    };
    const resolve=encoder.beginComputePass({label:'Temporal reconstruction'});
    resolve.setPipeline(taa);resolve.setBindGroup(0,groups.temporal);
    resolve.dispatchWorkgroups(Math.ceil(w/16),Math.ceil(h/8));resolve.end();
    if(!shared){
      if(weather)draw(wet,distance.view,groups.wet);
      else draw(depth,grid.view,groups.depth);
    }
    // The prior history has already been read. Reuse it for this
    // frame's light in the air without feeding spray back into history.
    if(weather){
      const mist=encoder.beginRenderPass({label:'Light in spray',colorAttachments:[{view:ping,loadOp:'clear',storeOp:'store'}]});
      drawWeather(mist,shared?motionMap:distance.view,w,h);mist.end();
    }
    draw(ao,ambient.view,groups.ambient);
    draw(glare,mips[0],groups.glare);
    for(let i=1;i<mips.length;i++)draw(down,mips[i],groups.down[i-1]);
    const eye=encoder.beginComputePass({label:'Read scene luminance'});
    eye.setPipeline(meter);eye.setBindGroup(0,groups.meter);eye.dispatchWorkgroups(1);eye.end();
    const lensPass=encoder.beginRenderPass({colorAttachments:[{view:sparkle,loadOp:'clear',storeOp:'store'}]});
    lensPass.setPipeline(scatter);lensPass.setBindGroup(0,groups.scatter);
    lensPass.draw(4,Math.ceil(w/8)*Math.ceil(h/8));
    if(hot){
      lensPass.setPipeline(jet);lensPass.setBindGroup(0,groups.jet);
      lensPass.draw(4,24*vehicles.length);
    }
    lensPass.end();
    // At any depth >= near, |1-focus/depth| <= 1+focus/near.
    // Use the shorter shader only if no pixel can enter the 0.25 px branch.
    const inFocus=(1+frame[16]/frame[4])*frame[17]*h/720<.24;
    draw(inFocus?sharp:film,rebuild?liveSamples:outputView,inFocus?groups.sharp:groups.film);
    if(rebuild){
      // Send the same color to the display and the next frame in one
      // pass. Swap both histories together to keep the bindings paired.
      const present=encoder.beginRenderPass({colorAttachments:[
        {view:outputView,loadOp:'clear',storeOp:'store'},
        {view:targetImage,loadOp:'clear',storeOp:'store'}]});
      present.setPipeline(complete);present.setBindGroup(0,groups.complete);
      present.draw(3);present.end();
      [sourceImage,targetImage]=[targetImage,sourceImage];
    }
    [ping,pong]=[pong,ping];
    // Next frame's reflections reuse the light already filtered for bloom.
    return {depth:grid.view,glow};
  };
}
