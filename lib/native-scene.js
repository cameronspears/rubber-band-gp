// The track, cars, lights and replay poses come from the game. No WebGL renderer
// or WebGL render targets are used as sources by these passes.
async function initNativeScene(surface) {
  const adapter=await navigator.gpu?.requestAdapter({powerPreference:'high-performance'});
  if (!adapter || adapter.info.isFallbackAdapter) throw Error('A hardware WebGPU adapter is required');
  const device=await adapter.requestDevice({requiredFeatures:['float32-filterable','texture-formats-tier1'].filter(f=>adapter.features.has(f))});
  const ctx=canvas.getContext('webgpu'),format=navigator.gpu.getPreferredCanvasFormat();
  // Film writes alpha 1, and both weather blends preserve it. This also
  // avoids asking the browser to clear alpha across the finished image.
  ctx.configure({device,format,alphaMode:'premultiplied'});
  surface.adapter=adapter.info.architecture;
  surface.frames=0;
  device.addEventListener('uncapturederror',e=>{if(!surface.failure){surface.failure=e.error.message;console.error(surface.failure)}});
  device.lost.then(info=>{surface.failure=info.message||'Device lost'});
  device.pushErrorScope('validation');
  const prepare=createNativeGeometry(device), mapView=createNativeTextures(device);
  const crowd=createNativeCrowd(device,mapView,prepare);
  const finish=createNativePost(device,format,createNativeWeather(device,format));
  const code=`diagnostic(off, derivative_uniformity);
struct View {
  vp:mat4x4f, light:mat4x4f, inverse:mat4x4f, eye:vec4f, sun:vec4f, flood:vec4f, film:vec4f,roadInfo:vec4f,zebra:array<vec4f,3>,beams:array<vec4f,4>,
  pano:vec4f, weather:vec4f, air:vec4f, fixtures:array<vec4f,3>, water:vec4f, roadVP:mat4x4f, carRect:vec4f, shadowInfo:vec4f, solar:vec4f, groundWin:vec4f, skyWin:vec4f, skyGrid:vec4f, skyTint:vec4f, openPos:vec4f, openNeg:vec4f
}
struct Draw {
  model:mat4x4f, color:vec4f, surface:vec4f, uv:vec4f, flags:vec4f,
  bones:array<mat4x4f,48>, livery:array<vec4f,16>
}
@group(0) @binding(0) var<uniform> scene:View;
@group(0) @binding(1) var lamps:texture_2d<f32>;
@group(0) @binding(2) var linearWrap:sampler;
@group(0) @binding(3) var shadow:texture_depth_2d;
@group(0) @binding(4) var pcf:sampler_comparison;
@group(0) @binding(5) var history:texture_2d<f32>;
@group(0) @binding(10) var panorama:texture_2d<f32>;
@group(0) @binding(13) var groundDistance:texture_2d<f32>;
@group(1) @binding(0) var<uniform> obj:Draw;
@group(1) @binding(1) var tex:texture_2d<f32>;
@group(1) @binding(2) var relief:texture_2d<f32>;
${NATIVE_CAR}
${NATIVE_CITY}
${NATIVE_ROAD}
${NATIVE_TREES}
${NATIVE_CROWD}
${NATIVE_SKYLIGHT}
struct Out {
  @builtin(position) clip:vec4f,@location(0) world:vec3f,@location(1) normal:vec3f,
  @location(2) uv:vec2f,@location(3) color:vec3f,@location(4) local:vec3f,@location(5) ln:vec3f,@location(6) road:vec4f
}
// Ordinary surfaces need neither the two local vectors used by car paint
// nor the centreline information carried by the asphalt strip.
struct Surface {
  @builtin(position) clip:vec4f,@location(0) world:vec3f,@location(1) normal:vec3f,
  @location(2) uv:vec2f,@location(3) color:vec3f
}
// A car uses the asphalt varying's slot for a flat RGB colour and team
// index. Flat interpolation keeps the number exact at every triangle edge.
struct CarSurface {
  @builtin(position) clip:vec4f,@location(0) world:vec3f,@location(1) normal:vec3f,
  @location(2) uv:vec2f,@location(3) color:vec3f,@location(4) local:vec3f,@location(5) ln:vec3f,
  @location(6) @interpolate(flat) paint:vec4f
}
struct Input {
  @builtin(instance_index) instance:u32,
  @location(0) p:vec3f,@location(1) n:vec3f,@location(2) uv:vec2f,@location(3) color:vec3f,
  @location(4) a:vec4f,@location(5) b:vec4f,@location(6) c:vec4f,@location(7) d:vec4f,
  @location(8) tint:vec3f,@location(9) joint:vec4f,@location(10) road:vec4f
}
// Remove unused transform branches at pipeline creation. A non-instanced
// draw already has its complete transform in the object uniform.
override transformMode:u32;
// Only a fallback tree, a nearby branch and a building front deform the
// standard vertex data. Select that work when compiling the pipeline.
override vertexRole:u32;
fn worldMatrix(i:Input)->mat4x4f {
  if(transformMode==0u){return obj.model;}
  if(transformMode==4u){return obj.bones[i.instance];}
  if(transformMode==5u){
    let first=i.instance*6u;
    return obj.bones[first]*obj.bones[first+1u+u32(i.joint.x)];
  }
  if(transformMode==2u){return obj.model*obj.bones[u32(i.joint.x)];}
  var inst=mat4x4f(i.a,i.b,i.c,i.d);
  if(transformMode!=3u){inst=obj.model*inst;}
  if(vertexRole==1u){return cityCard(inst,scene.eye.xyz);}
  return inst;
}
fn clipSpace(p:vec4f)->vec4f{return vec4f(p.xy,(p.z+p.w)*.5,p.w);}
@vertex fn surfaceVS(i:Input)->Surface{
  let o=projectVertex(i);
  return Surface(o.clip,o.world,o.normal,o.uv,o.color);
}
@vertex fn vs(i:Input)->Out{return projectVertex(i);}
@vertex fn racingVS(i:Input)->CarSurface{
  let v=projectVertex(i);
  return CarSurface(v.clip,v.world,v.normal,v.uv,v.color,v.local,v.ln,obj.livery[i.instance]);
}
fn projectVertex(source:Input)->Out{
  var i=source;
  let m=worldMatrix(i);
  if(vertexRole>=4u){
    // Each +X, +Y or +Z quad can turn to its opposite face. Rotate by
    // half a turn to match the other face's UVs, winding and diagonals.
    let axis=m[0].xyz*i.n.x+m[1].xyz*i.n.y+m[2].xyz*i.n.z;
    if(dot(axis,scene.eye.xyz-(m[3].xyz+.5*m[1].xyz))<0.){
      i.p=select(vec3f(-i.p.x,i.p.y,-i.p.z),vec3f(i.p.x,1.-i.p.y,-i.p.z),i.n.y!=0.);
      i.n=-i.n;
    }
  }
  let p=m*vec4f(i.p,1.);
  let a=m[0].xyz;let b=m[1].xyz;let c=m[2].xyz;
  let n=normalize(mat3x3f(a/max(dot(a,a),1e-9),b/max(dot(b,b),1e-9),c/max(dot(c,c),1e-9))*i.n);
  var strip=i.road;
  if(vertexRole==2u){strip.x=treeFade(m[3].xyz);}
  if(vertexRole==3u || vertexRole==7u){
    strip=facadeMetres(i.uv,i.n,i.a.xyz,i.b.xyz,i.c.xyz,i.d.xz);
  }
  return Out(clipSpace(scene.vp*p),p.xyz,n,i.uv,i.color*i.tint,i.p,i.n,strip);
}
// The sun uses the same transforms as the camera. Opaque casters need
// only positions plus the matrix or joint that moves each one.
struct PropDepth {
  @location(0) p:vec3f,
  @location(4) a:vec4f,@location(5) b:vec4f,@location(6) c:vec4f,@location(7) d:vec4f
}
fn propDepthMatrix(v:PropDepth)->mat4x4f{
  var i:Input;
  i.a=v.a;i.b=v.b;i.c=v.c;i.d=v.d;
  return worldMatrix(i);
}
@vertex fn propCaster(v:PropDepth)->@builtin(position) vec4f{
  return clipSpace(scene.light*propDepthMatrix(v)*vec4f(v.p,1.));
}
@vertex fn woodCaster(v:PropDepth)->Branch{
  let m=propDepthMatrix(v);
  return Branch(clipSpace(scene.light*m*vec4f(v.p,1.)),vec2f(0.),treeFade(m[3].xyz));
}
@vertex fn caster(@location(0) p:vec3f,@builtin(instance_index) id:u32)->@builtin(position) vec4f{
  var i:Input;
  i.instance=id;
  return clipSpace(scene.light*worldMatrix(i)*vec4f(p,1.));
}
@vertex fn jointCaster(@location(0) p:vec3f,@location(9) joint:vec4f,
                       @builtin(instance_index) id:u32)->@builtin(position) vec4f{
  var i:Input;
  i.instance=id;i.joint=joint;
  return clipSpace(scene.light*worldMatrix(i)*vec4f(p,1.));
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
// All sky paths use the same panorama, sun azimuth, cloud wind and haze
// that setTimeOfDay and weatherLook provide to the original renderer.
fn skyPhoto(d:vec3f)->vec3f {
  let altitude=atan2(d.y*scene.weather.w,max(length(d.xz),.00001));
  let azimuth=atan2(d.x,d.z);
  let uv=vec2f(azimuth/6.2831853+scene.pano.y,clamp((altitude+.10472)/1.67552,.0001,.9999));
  let encoded=textureSampleLevel(panorama,linearWrap,uv,0.).rgb;
  return exp2(encoded*scene.pano.w+scene.pano.z)*scene.pano.x;
}
fn skyPhotoWeight()->f32 {
  return select(0.,1.-smoothstep(.03,.55,scene.roadInfo.w),scene.pano.x>0.);
}
fn skyHorizon(d:vec3f)->vec3f {
  let clearSky=(1.-scene.roadInfo.w)*(1.-scene.sun.w);
  let facing=max(dot(d,scene.sun.xyz),0.);
  let phase=.026/max(.018,1.035-facing);
  let warm=1.-smoothstep(.06,.58,scene.sun.y);
  let beam=mix(vec3f(1.05,1.,.91),vec3f(1.5,.78,.42),warm);
  return scene.air.xyz*(1.+clearSky*(phase*beam+vec3f(-.13,-.04,.08)*(1.-facing)));
}
fn midnight(d:vec3f)->vec3f {
  let h=max(0.,d.y);
  let city=mix(vec3f(.11,.085,.07),vec3f(.018,.026,.055),smoothstep(0.,.12,h));
  var c=mix(city,vec3f(.003,.006,.02),smoothstep(.08,.6,h));
  let p=d*260.;
  let r=fract(sin(dot(floor(p),vec3f(127.1,311.7,74.7)))*43758.5453);
  c+=vec3f(.85,.9,1.)*step(r,.012)*(1.-smoothstep(.12,.3,length(fract(p)-.5)))*(.2+30.*r)*smoothstep(.08,.4,h);
  let m=dot(d,normalize(vec3f(-.55,.42,.72)));
  return c+vec3f(1.5,1.45,1.3)*smoothstep(.99988,.99993,m)+vec3f(.03,.035,.05)*pow(max(m,0.),300.);
}
fn skyNoise(p:vec2f)->f32 {
  let i=floor(p);
  let f=fract(p);
  let u=f*f*(3.-2.*f);
  let v=dot(i,vec2f(127.1,311.7));
  let r=fract(sin(v+vec4f(0.,127.1,311.7,438.8))*43758.5453);
  return mix(mix(r.x,r.y,u.x),mix(r.z,r.w,u.x),u.y);
}
fn weatherSky(d:vec3f)->vec3f {
  let cover=scene.roadInfo.w;
  let photo=skyPhotoWeight();
  var c=vec3f(0.);
  if(photo<1.){
    if(scene.sun.w>0.){c=midnight(d);}
    else{c=clearLight(d);}
    if(d.y>.005 && scene.eye.y<1800.){
      let t=(1800.-scene.eye.y)/d.y;
      if(t<42000.){
        let uv=(scene.eye.xz+d.xz*t)/1100.+scene.film.w*vec2f(.010,.004);
        let cloud=.55*skyNoise(uv)+.3*skyNoise(uv*2.03+7.1)+.15*skyNoise(uv*4.1+3.3);
        let fine=.6*skyNoise(uv*9.3)+.4*skyNoise(uv*23.);
        let billow=skyNoise(uv*5.1+vec2f(fine,1.-fine));
        let mask=smoothstep(.5-.5*cover,.72-.4*cover,cloud+(fine-.5)*.23+(billow-.5)*.1);
        let core=smoothstep(.56-.5*cover,.9-.45*cover,cloud);
        let cs=max(dot(d,scene.sun.xyz),0.);
        let edge=(1.-core)*smoothstep(.25,.88,mask);
        let lit=vec3f(1.,.97,.92)*(2.4+3.*pow(cs,12.)*(1.-core))*(.86+.34*billow+.48*edge);
        let shade=vec3f(.68,.77,.91)*(.83+.54*fine);
        let lum=max(.55,dot(c,vec3f(.2126,.7152,.0722)));
        let deck=mix(lit,shade,core*.75)*lum*(1.-.55*cover)*scene.weather.xyz;
        c=mix(c,deck,mask*(1.-smoothstep(9000.,42000.,t)));
      }
    }
  }
  if(photo>0.){c=mix(c,skyPhoto(d),photo);}
  c=mix(c,dot(c,vec3f(.2126,.7152,.0722))*vec3f(.62,.66,.72),cover*.55);
  return mix(skyHorizon(d),c,smoothstep(-.012,.105,d.y));
}
fn clearLight(r:vec3f)->vec3f {
  let blue=mix(vec3f(1.52,1.75,2.),vec3f(.21,.48,1.),sqrt(saturate(r.y)));
  let disk=pow(max(dot(r,scene.sun.xyz),0.),750.)*16.;
  return blue+disk;
}
// The rough lobe sees the broad sky. Only glass and clearcoat need
// the high-frequency features from the solar-aligned image.
fn skyAmbient(r:vec3f)->vec3f{
  let night=lampMode;
  let cover=max(night,scene.eye.w);
  var overcast=vec3f(0.);
  if(cover>0.){
    let cloud=sin(15.*r.z+sin(27.*r.x)+scene.film.w*.019)*sin(36.*r.y+2.*r.x);
    overcast=mix(vec3f(1.15,1.24,1.43),vec3f(.014,.018,.032),night)*(1.+.13*cloud);
    if(cover==1.){return overcast;}
  }
  return mix(clearLight(r),overcast,cover);
}
// Preserve the source panorama's bright sun on polished surfaces. Broader
// reflections spread that energy, keeping a rubbered racing line matte.
fn reflectedSky(d:vec3f,rough:f32)->vec3f {
  let peak=40./(1.+28.*rough*rough);
  return min(skyPhoto(d),vec3f(peak));
}
fn fifth(x:f32)->f32 {
  let sq=x*x;
  return sq*sq*x;
}
// The base and clearcoat normally share a ray. A textured tread is the
// exception, its grooves give the outer surface a different normal.
struct SkyRay { direction:vec3f, ambient:vec3f, facing:f32, edge:f32 }
fn skyRay(n:vec3f,v:vec3f)->SkyRay {
  let r=reflect(-v,n);
  let nv=saturate(dot(n,v));
  return SkyRay(r,skyAmbient(r),nv,fifth(1.-nv));
}
fn skyLight(r:vec3f,rough:f32,ambient:vec3f)->vec3f {
  let amount=skyPhotoWeight()*smoothstep(0.,.15,r.y);
  if(amount>0.){return mix(ambient,reflectedSky(r,rough),.84*amount);}
  return ambient;
}
@vertex fn full(@builtin(vertex_index) i:u32)->@builtin(position) vec4f{
  return vec4f(vec2f(f32((i<<1u)&2u),f32(i&2u))*2.-1.,1.,1.);
}
@fragment fn atmosphere(@builtin(position) p:vec4f)->@location(0) vec4f{
  let uv=p.xy/scene.film.xy;
  let q=scene.inverse*vec4f(uv*vec2f(2.,-2.)+vec2f(-1.,1.),0.,1.);
  return vec4f(weatherSky(normalize(q.xyz/q.w-scene.eye.xyz)),1.);
}
// The daylight BRDF uses the same GGX distribution and correlated Smith
// visibility as the standard material. The sun uniform already includes 1/pi.
fn sunGlint(n:vec3f,v:vec3f,rough:f32,f0:vec3f)->vec3f {
  let h=normalize(v+scene.sun.xyz);
  let nl=saturate(dot(n,scene.sun.xyz));
  let nv=saturate(dot(n,v));
  let nh=saturate(dot(n,h));
  let vh=saturate(dot(v,h));
  let a=max(.002025,rough*rough);
  let a2=a*a;
  let d=1.-nh*nh*(1.-a2);
  let cosine=vec2f(nv,nl);
  let sum=dot(cosine.yx,sqrt(cosine*cosine*(1.-a2)+a2));
  let f=mix(f0,vec3f(1.),exp2((-5.55473*vh-6.98316)*vh));
  return f*(.5*a2/(max(1.e-6,sum)*d*d));
}
override family:u32;
override materialKind:u32;
override mapped:bool;
override lampMode:f32;
@fragment fn surfaceFS(i:Surface,@builtin(front_facing) front:bool)->@location(0) vec4f{
  return finishSurface(Out(i.clip,i.world,i.normal,i.uv,i.color,vec3f(0.),vec3f(0.),vec4f(0.)),front);
}
@fragment fn shade(i:Out,@builtin(front_facing) front:bool)->@location(0) vec4f{
  return finishSurface(i,front);
}
fn finishSurface(i:Out,front:bool)->vec4f{
  return finishPaint(i,front,vec4f(obj.color.rgb,obj.surface.w));
}
@fragment fn racingFS(i:CarSurface,@builtin(front_facing) front:bool)->@location(0) vec4f{
  return finishPaint(Out(i.clip,i.world,i.normal,i.uv,i.color,i.local,i.ln,vec4f(0.)),front,i.paint);
}
fn finishPaint(i:Out,front:bool,paint:vec4f)->vec4f{
  let k=f32(materialKind);let night=lampMode;let wet=scene.eye.w;
  let p=i.world;let eye=scene.eye.xyz-p;let v=normalize(eye);
  var n=normalize(i.normal)*select(-1.,1.,front);
  let scan=obj.flags.w>0.;
  let uv=select(i.uv*obj.uv.xy+obj.uv.zw,p.xz/max(.01,obj.flags.w),scan);
  // The strip at the barrier foot multiplies the surface beneath it.
  // Its source is a soft alpha gradient stored in the green channel.
  if(k==24.){return vec4f(0.,0.,0.,textureSample(tex,canopySampler,uv).g*obj.color.a);}
  var filmDepth=vec2f(0.);
  if(wetRoad){filmDepth=roadFilm(i.uv,p);}
  var raw=vec4f(1.);
  // The city ground replaces the grass albedo in full. Its bump stays.
  if(mapped && !(family==0u && k==18. && scene.roadInfo.y>.5 && obj.color.a>=1.)){raw=textureSample(tex,linearWrap,uv);}
  var base=select(paint.rgb,obj.color.rgb,k==2.)*i.color*raw.rgb;
  var alpha=raw.a*obj.color.a;
  // The baked contact shadow is an unlit alpha mask. Reflections here
  // would light the road underneath the car.
  if(k==9.){return vec4f(base,alpha);}
  var rough=obj.surface.y;var metal=obj.surface.z;
  var surface=Frontage(base,n,vec3f(0.),0.,1.,1.);
  if(family==9u){
    surface.ao=i.road.x;
    surface.sun=mix(.45,1.,surface.ao);
  }
  if(family==10u){
    if(treeDither(i.clip.xy)<=i.road.x || alpha<obj.flags.y){discard;}
    if(obj.flags.y>0.){n=normalize(i.normal);}
  }
  if(scan){
    if(k==5.){
      let fade=1.-smoothstep(120.,500.,length(eye));
      base=obj.color.rgb*i.color*max(vec3f(0.),mix(vec3f(1.),raw.rgb*2.,1.25*fade));
      // Keep the original anisotropic footprint across puddle edges.
      let dx=dpdx(uv);let dy=dpdy(uv);
      if(filmDepth.y<1.){
        let detail=textureSampleGrad(relief,linearWrap,uv,dx,dy);
        let bump=vec3f(detail.x-.5,0.,detail.y-.5);
        rough=mix(rough,detail.a,.48*fade);
        if(n.y>.3){n=normalize(n+1.36*fade*bump);}
      }
    }else{
      let detail=textureSample(relief,linearWrap,uv);
      let bump=vec3f(detail.x-.5,0.,detail.y-.5);
      base*=2.;
      n=normalize(n+bump*.36);
    }
  }
  var dew=vec3f(0.);
  var floorMask=0.;
  var bodySlope=0.;
  if(family==1u){
    let film=scene.water.w;
    bodySlope=max(length(dpdx(n)),length(dpdy(n)));
    base=carPaint(base,i.local,i.ln,k,film,paint.w,paint.rgb,&dew);
    base=decalCar(base,i.local,i.ln,k,paint.w,paint.rgb);
    if(k==2.){floorMask=(1.-smoothstep(.08,.13,i.local.y))*step(i.local.x,1.45);}
    if(film>0. && (k==1. || k==2.)){
      // A water bead stays attached in car coordinates. Transform its slope
      // along the mesh tangent vectors before reflecting the nearest light.
      let axis=abs(i.ln);
      let slope=select(select(vec3f(0.,dew.y,dew.x),vec3f(dew.xy,0.),axis.z>axis.x),
                       vec3f(dew.x,0.,dew.y),axis.y>max(axis.x,axis.z));
      let x=dpdx(p);
      let tx=cross(dpdy(p),n);
      let ty=cross(n,x);
      let det=dot(x,tx);
      let grad=(tx*dot(dpdx(i.local),slope)+ty*dot(dpdy(i.local),slope))*sign(det)/max(1.e-10,abs(det));
      n=normalize(n+.72*grad);
      rough=mix(rough,.12,dew.z);
      rough=max(.78*floorMask,rough*(1.-.49*film*(1.-smoothstep(.69,.84,rough))));
    }
  }
  if(family==3u || family==8u){
    let c=citySurface(base,p,n,i.uv,k,night); base=c.rgb;alpha*=c.a;
    if(k==17. && alpha==0.){return vec4f(0.);}
  }
  if(family==3u && alpha<max(.45,obj.flags.y)){discard;}
  if(k==23. && abs(n.y)<.7){
    // The balcony panels carry bars at 11 cm centres. Average the subpixel
    // bars over the same temporal pattern as the canopy transition.
    let u=dot(p.xz,normalize(vec2f(-n.z,n.x)+.00001))/.11;
    let coverage=select(.22,step(fract(u),.22),fwidth(u)<.6);
    if(treeDither(i.clip.xy)>coverage){discard;}
  }
  if(family==4u && alpha<obj.flags.y){discard;}
  if(family==6u){
    surface=facade(base,p,n,v,k,i.road);
    base=surface.col;
    n=surface.normal;
    rough=mix(rough,.10,surface.glass);
    if(k==11.){metal=.7*surface.glass;}
  }
  if(family==7u){
    let c=streetMaterial(k,base,p,n,uv,rough);
    base=c.rgb;rough=c.a;
  }
  if(k==18. && scene.roadInfo.y>.5){
    // The shoulder follows the venue's distance field, independent of the
    // camera. Compacted asphalt gives way to paving behind the barrier.
    let xz=p.xz;
    let q=(xz-scene.groundWin.xy)*scene.groundWin.zw;
    var d=320.;
    if(all(q>=vec2f(0.)) && all(q<=vec2f(1.))){
      d=textureSampleLevel(groundDistance,canopySampler,q,0.).r*320.;
    }
    let shoulder=1.-smoothstep(10.9,12.3,d);
    let dirt=smoothstep(9.3,11.45,d)*shoulder;
    let grain=roadPave(xz*1.85+13.);
    let tone=roadPave(xz/41.+11.);
    let asphaltColor=vec3f(.16,.155,.152)*(.82+.25*tone+.16*grain)
                    *(1.-.44*dirt)*(1.-.48*scene.roadInfo.w);
    let slab=xz/.6;
    let line=abs(fract(slab+.5)-.5);
    let fw=max(vec2f(.001),fwidth(slab));
    let seam=(1.-smoothstep(0.,1.,.5*min(line.x/fw.x,line.y/fw.y)))*(1.-smoothstep(.15,.5,max(fw.x,fw.y)));
    let pavingColor=vec3f(.3,.285,.26)*(.9+.2*roadHash(floor(slab)))
                  *(1.-.35*seam)*(.85+.3*roadPave(xz/7.))*(1.-.27*scene.roadInfo.w);
    let paved=select(step(12.3,d),.8*smoothstep(.45,.55,roadPave(xz/60.)),d>=19.5);
    base=mix(asphaltColor*(1.+.07*night*shoulder*scene.roadInfo.w),pavingColor,paved);
    rough=mix(rough,.36+.19*roadPave(xz/5.3+3.),scene.roadInfo.w*(1.-smoothstep(12.,19.,d)));
  }
  if(k==25.){
    let face=abs(n);
    let q=select(vec2f(select(p.x,p.z,face.x>face.z),p.y),p.xz,face.y>.7);
    let zinc=roadPave(q/1.1+3.);
    let streak=smoothstep(.5,.9,roadPave(q*vec2f(4.,.3)))*step(face.y,.7);
    let grain=(roadPave(q*4.8)-.5)*(1.-smoothstep(.04,.115,length(fwidth(q))));
    base*=(.82+.3*zinc)*(1.-.18*streak)*(1.+.06*grain)
         *mix(vec3f(.62,.58,.52),vec3f(1.),smoothstep(0.,.9,p.y));
    rough=clamp(rough+(zinc-.5)*.4,.2,1.);
  }
  let mirror=filmDepth.y;
  var filmInfo=vec2f(1.);
  if(family==2u){
    base=asphalt(base,p,i.uv,filmDepth,i.road,&rough,&filmInfo);
    let damp=filmDepth.x;
    rough=mix(rough,mix(.32,.04,mirror),damp);
    let near=filmInfo.y;
    var ripple=vec2f(0.);
    if(mirror*near>0.){ripple=vec2f(roadPave(p.xz*5.3),roadPave(p.zx*7.7+31.))-.5;}
    n=normalize(mix(n,normalize(i.normal),max(mirror,damp*.6))+vec3f(ripple.x,0.,ripple.y)*.059*mirror*near);
  }
  // Sample the sun-facing side of the canopy, so its own shadow card
  // cannot cut across the face seen by the driver.
  let sn=normalize(i.normal);
  let bias=scene.shadowInfo;
  var receiver=p+sn*select(-bias.x,bias.x,dot(sn,scene.sun.xyz)>=0.);
  if(family==9u){receiver+=scene.sun.xyz*i.road.y;}
  let lp=scene.light*vec4f(receiver,1.);
  let sm=lp.xyz/lp.w*vec3f(.5,-.5,.5)+.5;
  // Bodywork also uses the shadow for reflected sunlight. Other materials
  // see no direct sun on their back face.
  let lambert=max(dot(n,scene.sun.xyz),0.);
  var vis=1.;
  if((lambert>0. || family==1u) && obj.flags.z>0. && all(sm>vec3f(0.))&&all(sm<vec3f(1.))){
    // The five points rotate with the same screen-space noise as the sun in the game.
    let coord=vec2f(i.clip.x,scene.film.y-i.clip.y)+5.588*bias.w;
    let phi=6.2831853*fract(52.9829189*fract(dot(coord,vec2f(.06711056,.00583715))));
    let v=vec2f(cos(phi),sin(phi))*bias.z;
    let disk=mat2x2f(v,vec2f(-v.y,v.x));
    let z=sm.z+bias.y;
    vis=.2*(
      textureSampleCompareLevel(shadow,pcf,sm.xy+disk*vec2f(0.316227766,-0.000000000),z)+
      textureSampleCompareLevel(shadow,pcf,sm.xy+disk*vec2f(-0.403873568,-0.369981271),z)+
      textureSampleCompareLevel(shadow,pcf,sm.xy+disk*vec2f(0.061819323,0.704399298),z)+
      textureSampleCompareLevel(shadow,pcf,sm.xy+disk*vec2f(0.509056473,-0.663974026),z)+
      textureSampleCompareLevel(shadow,pcf,sm.xy+disk*vec2f(-0.934181237,0.165243508),z));
  }
  var light=0.;
  var lampHeight=0.;
  var localLight=0.;
  if(night>0.){
    let luv=(p.xz-scene.flood.xy)*scene.flood.zw;
    if(all(luv>=vec2f(0.)) && all(luv<=vec2f(1.))){
      // RG stores the flood arrays. BA holds the shorter garage, pit and
      // service fixtures, with a separate height for each light pool.
      let f=textureSampleLevel(lamps,canopySampler,luv,0.);
      lampHeight=f.y/max(f.x,.001)-p.y;
      light=f.x*smoothstep(-2.,10.,lampHeight);
      localLight=f.z*smoothstep(-.02,.55,f.w/max(.001,f.z)-p.y);
    }
  }
  let sky=clamp(.54+.46*n.y,.08,1.);
  let skyFill=mix(vec3f(.62,.617,.64),vec3f(.58,.66,.79),1.-scene.roadInfo.w);
  let sunlight=scene.solar.rgb*scene.solar.w;
  let reflected=(sunlight*(.55*light)+localLight*vec3f(1.36,1.39,1.44))*.318309886;
  let local=trackFill(p,n,mix(skyFill*sky+.13,vec3f(.059,.075,.123)*sky+.029,night));
  var ambient=(local.rgb+reflected*night)*surface.ao;
  if(k==15.){ambient+=obj.bones[0][2].xyz*obj.bones[0][2].w;}
  let direct=sunlight*lambert*mix(1.,.03+light,night)*vis*surface.sun;
  let ray=skyRay(n,v);
  let r=ray.direction;
  let fres=ray.edge;
  var env=ray.ambient;
  var reflectedY=r.y;
  if(family==6u && surface.glass>0. && skyPhotoWeight()>0.){env=skyLight(r,rough,ray.ambient);}
  if(family==2u && skyPhotoWeight()>0.){
    // Rough stone integrates a broad area of sky. The reflected direction
    // moves toward the normal as the lobe widens, even on a dry road.
    let sampleDir=normalize(mix(r,n,rough*rough));
    reflectedY=sampleDir.y;
    let amount=skyPhotoWeight()*(1.-smoothstep(.42,.79,rough));
    if(amount>0.){env=mix(env,reflectedSky(sampleDir,rough),amount*smoothstep(.01,.13,sampleDir.y));}
  }
  let horizon=smoothstep(-.25,.38,reflectedY);
  let glass=family==6u || k==17.;
  env*=mix(select(.09,.54,glass && night==0.),.86,horizon)*local.a;
  let diffuse=base*(1.-mix(.53,1.,night)*metal);
  let f0=mix(vec3f(.04),base,metal);
  let foliage=family==9u || (family==10u && obj.flags.y>0.);
  let spec=select(1.,.12,foliage);
  let bounce=select(1.,.3*surface.ao,foliage);
  var sheen=1.-rough;
  if(night==0. && family==2u){
    // Rough aggregate broadens the reflection, but even the roughest patch
    // still returns the diffuse sky at grazing angles.
    sheen+=rough*rough*.16;
  }
  let indirect=diffuse*ambient+env*sheen*(f0+fres*.55)*bounce;
  var col=indirect+diffuse*direct;
  if(night>0. && lambert*vis>0.){
    let highlight=pow(saturate(dot(normalize(scene.sun.xyz+v),n)),mix(190.,6.,rough));
    col+=f0*(1.-rough)*direct*highlight*3.*spec;
  }else if(family!=1u && lambert*vis>0.){
    col+=direct*sunGlint(n,v,rough,f0)*spec;
  }
  if(family==9u){
    let rim=max(dot(-v,scene.sun.xyz),0.);
    let leaf=base*vec3f(1.15,1.,.51)*(.12+.50*base.g);
    col+=leaf*sunlight*3.14159265*(1.-night)*surface.ao*surface.ao*rim*rim*(.34+.66*rim);
  }
  if(family==1u){
    col=carGloss(col,base,p,n,v,k,scene.water.w,night,uv,light,sunlight*vis,paint.w,ray,lampHeight,bodySlope,floorMask);
    // The sidepod shades the flat centre of the floor more than its lips.
    col*=1.-floorMask*(.74-.38*smoothstep(.61,.8,abs(i.local.z)));
    // Warm light from a flooded road reaches even the shaded diffuser.
    col+=vec3f(.026,.022,.017)*floorMask*night*scene.water.w*saturate(light);
    let beadLight=max(0.,.31*dew.z-dew.y+.38*dew.x);
    col=col*(1.-.38*dew.z)+vec3f(.75,.88,1.)*beadLight*beadLight*(.18+.67*light);
  }
  if(wetRoad && mirror>0.){
    let st=i.clip.xy/scene.film.xy;
    let delta=max(0.,st.y-.44);
    let q=clamp(st-vec2f(n.x*.045,delta*1.41+n.z*.06),vec2f(.002),vec2f(.998));
    let wave=fract(sin(dot(p.xz,vec2f(11.7,35.4)))*845.123)-.5;
    let spread=vec2f(.004,.045)*wave;
    let refl=(textureSampleLevel(history,pavingSampler,q+spread,0.).rgb+
              textureSampleLevel(history,pavingSampler,q-spread,0.).rgb)*.5;
    // These hits are reflected radiance. A near-normal view through a
    // thin film returns far less of a tail lamp than a grazing view.
    let reflectance=.04+.96*fres;
    let trans=clamp(mirror*reflectance*.64,0.,.63)*scene.film.z;
    col=mix(col,refl,trans);
    let reflectedCars=reflectCars(col,p,r,scene.water.z*mirror*(1.-smoothstep(35.,60.,length(eye))));
    col=mix(col,reflectedCars,reflectance);
    // Project the nearest four working lamps below the local road plane.
    if(night>0. && light>0. && length(eye)<60. && dot(eye.xz,eye.xz)<3136.){
      let rel=-eye.xz;
      let h=max(.1,eye.y);
      let dist=length(rel);
      let grain=roadPave(vec2f(i.road.x*5.6,i.uv.y*112.))-.5;
      let spread=1./(.09+.031*dist);
      let m=transpose(mat4x4f(scene.beams[0],scene.beams[1],scene.beams[2],scene.beams[3]));
      let along=m[0]*rel.x+m[1]*rel.y;
      let across=m[1]*rel.x-m[0]*rel.y;
      let dx=across*spread+1.62*grain;
      let dy=.26*(along*m[2]*(m[3]-p.y+h)-h)*spread;
      let lobe=1./(1.+(dx*dx+dy*dy));
      let glint=dot(lobe*lobe*smoothstep(vec4f(1.),vec4f(5.),along),smoothstep(vec4f(.006),vec4f(.016),m[2]));
      let sparkle=clamp(1.+grain*2.1+(filmInfo.x-1.)*2.,.12,2.);
      col+=mix(vec3f(1.,.48,.16),vec3f(1.,.72,.39),smoothstep(.78,1.22,light))
        * (glint*4.1*mirror*sparkle*light*(1.-smoothstep(25.,56.,dist)));
    }
  }
  if(night==0.){
    // Compacted road and kerb paint keep their measured colour in shade.
    if(k==5.||k==19.||k==20.){col-=diffuse*direct*vec3f(.10,.13,.15);}
    if(k==21.){col*=vec3f(.64,.62,.60);}
  }
  if(k==6.){col=base;}
  if(k==7.){col=base*vec3f(5.,3.85,2.4);}
  if(family==6u){
    // Offices mirror a continuous slice of sky, broken up by their mullions.
    let reflection=mix(vec3f(.03,.048,.072),env,smoothstep(-.28,.38,r.y));
    let reflectance=select(.04,.26,k==11.);
    col+=reflection*surface.glass*reflectance*(1.-night)+surface.emit;
  }
  // The colour at the horizon is shared by all distant surfaces.
  let fog=1.-exp(-length(eye)*scene.air.w);
  var air=scene.air.xyz;
  if(night==0.){air=skyHorizon(-v);}
  col=mix(col,air,fog);
  // Only the indirect fraction is darkened by contact shading. Direct
  // sunlight, floodlighting and luminous surfaces retain their intensity.
  let luma=vec3f(.2126,.7152,.0722);
  let share=saturate(dot(indirect,luma)/max(.00001,dot(col,luma)));
  let lit=select(1.-share,1.,k==6.||k==7.);
  return vec4f(clamp(col,vec3f(0.),vec3f(40.)),select(obj.flags.x+lit,alpha,obj.color.a<1.||k==17.||k==8.));
}`;
  const module=device.createShaderModule({label:'S-25 scene',code});
  const frame=new Float32Array(168),draws=new Float32Array(128*8192);
  // The 48 matrix slots hold the eight suspension rigs (chassis and five
  // joints each). Wheel draws use the first 16. Pad the last small binding.
  const batchFloats=896;
  const sheet=nativeDecals();
  const cameraBytes=frame.byteLength+32; // Last two vec4s come from integrateOpen.
  const globals=device.createBindGroupLayout({entries:[
    {binding:0,visibility:3,buffer:{minBindingSize:cameraBytes}},
    {binding:1,visibility:2,texture:{}},{binding:2,visibility:2,sampler:{}},
    {binding:3,visibility:2,texture:{sampleType:'depth'}},{binding:4,visibility:2,sampler:{type:'comparison'}},
    {binding:5,visibility:2,texture:{}},{binding:6,visibility:2,texture:{}},{binding:7,visibility:2,buffer:{minBindingSize:sheet.byteLength}},
    {binding:8,visibility:2,texture:{}},{binding:9,visibility:2,sampler:{}},
    {binding:10,visibility:2,texture:{}},{binding:11,visibility:2,texture:{}},
    {binding:12,visibility:2,texture:{sampleType:'uint'}},{binding:13,visibility:2,texture:{}},
    {binding:14,visibility:2,texture:{}},
    ...[15,16,17].map(binding=>({binding,visibility:2,texture:{viewDimension:'3d'}})),
    {binding:18,visibility:2,sampler:{}},
    {binding:19,visibility:2,texture:{viewDimension:'2d-array'}}
  ]});
  const local=device.createBindGroupLayout({entries:[
    {binding:0,visibility:3,buffer:{hasDynamicOffset:true,minBindingSize:batchFloats*4}},
    {binding:1,visibility:2,texture:{}},{binding:2,visibility:2,texture:{}},{binding:3,visibility:2,sampler:{}}
  ]});
  const pipelineLayout=device.createPipelineLayout({bindGroupLayouts:[globals,local]});
  const skyPipeline=device.createRenderPipeline({
    layout:device.createPipelineLayout({bindGroupLayouts:[globals]}),
    multisample:{count:4},vertex:{module,entryPoint:'full'},fragment:{module,entryPoint:'atmosphere',targets:[{format:'rgba16float'}]},
    depthStencil:{format:'depth32float',depthWriteEnabled:false,depthCompare:'less-equal'}
  });
  const paving=bakeNativeRoad(device,module);
  const pavingSampler=device.createSampler({addressModeU:'repeat',addressModeV:'repeat',magFilter:'linear',minFilter:'linear'});
  const validation=await device.popErrorScope();
  if(validation)throw Error(validation.message);
  const sampler=device.createSampler({addressModeU:'repeat',addressModeV:'repeat',magFilter:'linear',minFilter:'linear',mipmapFilter:'linear',maxAnisotropy:8});
  const canopySampler=device.createSampler({magFilter:'linear',minFilter:'linear',mipmapFilter:'linear',maxAnisotropy:4});
  const compare=device.createSampler({compare:'less-equal',minFilter:'linear',magFilter:'linear'});
  const uniform=size=>device.createBuffer({size,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST});
  const frameBuffer=uniform(cameraBytes), drawBuffer=uniform(draws.byteLength+4*batchFloats);
  const skylight=surface.skylight=createNativeSkylight(device,prepare,mapView,module,frameBuffer,sampler);
  const rects=uniform(sheet.byteLength);
  device.queue.writeBuffer(rects,0,sheet);
  const target=(w,h,format='rgba16float',sampleCount=1)=>device.createTexture({size:[w,h],format,sampleCount,usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.TEXTURE_BINDING});
  const emptyDepth=target(1,1,'r32uint').createView();
  let lastDepth=emptyDepth;
  const dummy=target(1,1,'depth32float').createView();
  const bind=(layout,items)=>device.createBindGroup({layout,entries:items.map((resource,binding)=>({resource,binding}))});
  const materials=new WeakMap(),pipelines=new Map(),kinds=new WeakMap();
  const frustum=new THREE.Frustum(),vp=new THREE.Matrix4(),inv=new THREE.Matrix4(),light=new THREE.Matrix4();
  // Sweep the camera volume towards the sun. A shadow can reach a visible
  // receiver from outside the camera, but never from outside this volume.
  // Leave animated silhouettes on their original sphere test. The tighter
  // planes apply to conservative world bounds and to the shadow scissor.
  class CasterVolume extends THREE.Frustum {
    cuts=Array.from({length:15},()=>new THREE.Plane());
    count=0;
    inverse=new THREE.Matrix4();
    update(camera,projection,direction,shadow,size){
      this.setFromProjectionMatrix(projection);
      this.count=0;
      this.size=size;
      this.left=this.bottom=-1;
      this.right=this.top=1;
      const c=shadow.camera;
      if(!c.isOrthographicCamera)return;
      const pitch=Math.max(c.right-c.left,c.top-c.bottom)/(size*c.zoom);
      // Bias, the furthest rotated tap, bilinear neighbours and a guard
      // for roundoff. Canopy receivers move along the sweep direction.
      const pad=Math.abs(shadow.normalBias)+Math.abs(shadow.bias)*(c.far-c.near)+
        (Math.abs(shadow.radius)+2)*pitch+.5;
      this.inverse.copy(projection).invert();
      for(const p of camera.planes){
        const a=p.normal.dot(direction);
        if(a<0)continue;
        this.addCut(p,1,p,0,pad);
        if(a===0)continue;
        // Adjacent planes straddling the sun generate a silhouette plane.
        // The positive combination cancels the component along the ray.
        for(const q of camera.planes){
          const b=q.normal.dot(direction);
          if(b<0)this.addCut(p,-b,q,a,pad);
        }
      }
    }
    addCut(p,a,q,b,pad){
      const plane=this.cuts[this.count],n=plane.normal;
      n.copy(p.normal).multiplyScalar(a).addScaledVector(q.normal,b);
      const length=n.length();
      if(length<1e-6)return;
      n.divideScalar(length);
      plane.constant=(p.constant*a+q.constant*b)/length+pad;
      this.count++;
      // In light clip space a surviving texel satisfies A*x+B*y+C*z+D>=0.
      // Bound x and y independently using -1..1 for the remaining axes.
      const m=this.inverse.elements;
      const x=n.x*m[0]+n.y*m[1]+n.z*m[2],y=n.x*m[4]+n.y*m[5]+n.z*m[6];
      const d=plane.constant+n.x*m[12]+n.y*m[13]+n.z*m[14]+Math.abs(n.x*m[8]+n.y*m[9]+n.z*m[10]);
      if(x>0)this.left=Math.max(this.left,-(d+Math.abs(y))/x);
      if(x<0)this.right=Math.min(this.right,-(d+Math.abs(y))/x);
      if(y>0)this.bottom=Math.max(this.bottom,-(d+Math.abs(x))/y);
      if(y<0)this.top=Math.min(this.top,-(d+Math.abs(x))/y);
    }
    intersectsBox(box){
      if(!super.intersectsBox(box))return false;
      const lo=box.min,hi=box.max;
      for(let i=0;i<this.count;i++){
        const p=this.cuts[i],n=p.normal;
        if(n.x*(n.x>0?hi.x:lo.x)+n.y*(n.y>0?hi.y:lo.y)+n.z*(n.z>0?hi.z:lo.z)+p.constant<0)return false;
      }
      return true;
    }
    restrict(pass){
      const half=this.size*.5;
      const x=Math.floor((1+this.left)*half),y=Math.floor((1-this.top)*half);
      const w=Math.ceil((1+this.right)*half)-x,h=Math.ceil((1-this.bottom)*half)-y;
      if(w>0 && h>0)pass.setScissorRect(x,y,w,h);
    }
  }
  const lightBox=new CasterVolume();
  const joint=new THREE.Matrix4(),white=new THREE.Color(1,1,1);
  const names=['position','normal','uv','color','instanceMatrix','instanceColor','skinIndex','aRoad'];
  const rigidDepth=['position'],propDepth=['position',{name:'instanceMatrix',location:4}];
  const jointDepth=['position',{name:'skinIndex',location:9}];
  function shadowGeometry(o,mode,range,fixed){
    if(o.geometry.isInstancedBufferGeometry || o.instanceColor && o.instanceColor.count<o.count)
      return prepare(o,names,range,fixed);
    const attrs=mode===1||mode===3?propDepth:mode===2||mode===5?jointDepth:rigidDepth;
    return prepare(o,attrs,range,fixed,attrs!==jointDepth);
  }
  const types={'lit-grass-scan':18,tarmac:5,lamp:7,built:10,tower:11,town:12,block:13,modern:14,fence:17,
    kerb:19,line:20,ads:21,concrete:22,iron:23,contact:24,steel:25,back:25,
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
    const history=viewOf(previous), pano=mapView(sky.material.uniforms.uPano.value);
    const water=mapView(WATER.on.value?WATER.tex.value:null);
    const distance=mapView(GROUND.tDist.value);
    let cached=bindings.get(history);
    if(!cached || cached.shadow!==shadow || cached.lights!==lights || cached.livery!==livery || cached.pano!==pano || cached.water!==water || cached.lastDepth!==lastDepth || cached.distance!==distance || cached.sky!==skylight.views){
      const make=z=>bind(globals,[{buffer:frameBuffer},lights,sampler,z,compare,history,livery,{buffer:rects},paving,pavingSampler,pano,water,lastDepth,distance,...skylight.views]);
      cached={shadow,lights,livery,pano,water,lastDepth,distance,sky:skylight.views,main:make(shadow),depth:make(dummy)};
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
  function drawPipeline(g,mode,side,transformMode,family=0,materialKind=0,mapped=false){
    let id=layoutIds.get(g.layouts);
    if(!id){
      const signature=JSON.stringify(g.layouts);
      if(!layouts.has(signature))layouts.set(signature,layouts.size+1);
      id=layouts.get(signature);
      layoutIds.set(g.layouts,id);
    }
    // Each time of day uses either the sun or the flood rig for the entire race.
    const lampMode=mode===2 || family===5?0:TOD.t.night;
    const wetRoad=family===2 && !!WATER.on.value;
    const key=(id<<20)|(+g.faces<<19)|(+wetRoad<<18)|(lampMode<<17)|(materialKind<<12)|(+mapped<<11)|(transformMode<<8)|(mode<<6)|(side<<4)|family;
    if(pipelines.has(key))return pipelines.get(key);
    const cast=mode===2,halo=family===5,tree=family===9,branch=family===10;
    // Wheel paint and markings use texture coordinates and world normals.
    const surface=materialKind===3 || (family!==1 && family!==2 && family!==6 && !branch);
    const team=transformMode>=4 && family===1 && materialKind!==3;
    const wood=family===13,loadingTree=family===3;
    const depthVS=tree?'canopyCaster':branch||loadingTree?'branchCaster':wood?'woodCaster':
      transformMode===1||transformMode===3?'propCaster':transformMode===2||transformMode===5?'jointCaster':'caster';
    const vs=cast?depthVS:tree?'canopyVS':team?'racingVS':halo?'haloVS':surface?'surfaceVS':'vs';
    const vertexRole=(g.faces?4:0)+(materialKind===16?1:branch?2:family===6&&(transformMode===1||transformMode===3)?3:0);
    const desc={layout:pipelineLayout,vertex:{module,entryPoint:vs,buffers:g.layouts,constants:halo||tree?{}:{transformMode,vertexRole}},
      primitive:{cullMode:side===THREE.DoubleSide?'none':side===THREE.BackSide?'front':'back'},
      depthStencil:{format:'depth32float',depthWriteEnabled:mode!==1,depthCompare:'less-equal'}};
    const blend=mode===1?{color:{srcFactor:halo?'one':'src-alpha',dstFactor:halo?'one':'one-minus-src-alpha'},alpha:{srcFactor:'zero',dstFactor:'one'}}:undefined;
    desc.multisample={count:cast?1:4};
    if(!cast)desc.fragment={module,entryPoint:tree?'canopyFS':team?'racingFS':halo?'haloFS':surface?'surfaceFS':'shade',constants:halo?{}:{family,materialKind,mapped,lampMode,wetRoad},targets:[{format:'rgba16float',blend}]};
    else if(tree||branch||wood||loadingTree)desc.fragment={module,
      entryPoint:tree?'canopyDepth':loadingTree?'loadingTreeDepth':'branchDepth',targets:[]};
    if(family===11||family===12)crowd.configure(desc,cast,family===11);
    const pipeline=device.createRenderPipeline(desc);
    pipelines.set(key,pipeline);
    return pipeline;
  }
  const visible=[],transparent=[],casters=[];
  const carParts=new Map(),carCasters=new Map();
  function sameFinish(a,b,team){
    return a===b || a.map===b.map && a.normalMap===b.normalMap && a.bumpMap===b.bumpMap &&
      a.opacity===b.opacity && a.alphaTest===b.alphaTest && a.roughness===b.roughness &&
      a.metalness===b.metalness && (team || (a.color||white).equals(b.color||white));
  }
  // Match the game's shadow material. The back face casts unless
  // the author specified a side, as for the wheels and road.
  function shadowSide(m){
    return m.shadowSide??(m.side===THREE.DoubleSide?THREE.DoubleSide:1-m.side);
  }
  // Camera and sun see different subsets of the cars. Pack each list
  // independently. A material/axle/LOD change starts another batch.
  function packCar(o,range,m,k,info,depth){
    const key=range||o.geometry,side=depth?shadowSide(m):m.side;
    const table=depth?carCasters:carParts;
    const skin=!!o.isSkinnedMesh,mode=skin?5:4;
    const team=!depth && (k===1||k===2||k===4);
    let rec=table.get(key);
    if(!rec || rec.geometry!==o.geometry || rec.mode!==mode || rec.g.instances===(skin?8:16) || rec.side!==side ||
      !depth && (rec.k!==k || rec.motion!==info.motion || rec.receiveShadow!==o.receiveShadow || !sameFinish(rec.material,m,team))){
      const g=depth?shadowGeometry(o,mode,range,false):prepare(o,names,range);
      if(!g.count)return;
      const offset=cursor;cursor+=skin||team?batchFloats:320;
      if(cursor>draws.length)throw Error('Native draw capacity exceeded');
      const group=materialGroup(m,mapView(m.map),mapView(m.normalMap??m.bumpMap));
      rec={g,group,offset:4*offset,geometry:o.geometry,side,k,motion:info.motion,material:m,mode,receiveShadow:o.receiveShadow};
      g.instances=0;
      table.set(key,rec);
      writeMaterial(o,m,k,info,offset,0);
      if(depth){
        rec.shadow=drawPipeline(g,2,side,mode);
        casters.push(rec);
      }else{
        rec.pipe=drawPipeline(g,0,side,mode,k>=1&&k<=4?1:m.alphaTest?4:0,k,!!m.map);
        visible.push(rec);
      }
    }
    const j=rec.g.instances++,base=rec.offset/4;
    const at=base+32+(skin?96:16)*j;
    o.matrixWorld.toArray(draws,at);
    if(skin)writeJoints(o,at+16);
    if(team){
      const livery=base+800+4*j;
      // Carbon uses the same dark material across the field. Its trim varies by team.
      (k===2?info.paint:m.color||white).toArray(draws,livery);
      draws[livery+3]=info.team;
    }
  }
  const joints=new Map();
  function writeJoints(o,at){
    const s=o.skeleton,from=joints.get(o);
    if(from!==undefined){draws.copyWithin(at,from,from+16*s.bones.length);return;}
    joints.set(o,at);
    for(let j=0;j<s.bones.length;j++){
      joint.multiplyMatrices(o.bindMatrixInverse,s.bones[j].matrixWorld).multiply(s.boneInverses[j]).multiply(o.bindMatrix).toArray(draws,at+16*j);
    }
  }
  function materialGroup(m,tex,normal){
    let item=materials.get(m);
    if(!item||item.tex!==tex||item.normal!==normal){
      item={tex,normal,group:bind(local,[{buffer:drawBuffer,size:4*batchFloats},tex,normal,canopySampler])};
      materials.set(m,item);
    }
    return item.group;
  }
  function writeMaterial(o,m,k,carInfo,offset,scan){
    (m.color||white).toArray(draws,offset+16);
    draws[offset+19]=m.opacity;
    draws.set([k,m.roughness??.8,m.metalness||0,carInfo?.team??10,
      m.map?.repeat?.x??1,m.map?.repeat?.y??1,m.map?.offset?.x??0,m.map?.offset?.y??0,
      carInfo?.motion||0,m.alphaTest||0,+o.receiveShadow,scan],offset+20);
  }
  function collect(o){
    if(!o.isMesh || o===sky || !o.geometry.attributes.position || o===GRASS.mesh || o.count===0)return;
    const main=o.layers.test(cam.layers)&&(!o.frustumCulled||o.intersectsFrustum(frustum));
    const cast=o.castShadow && o.intersectsFrustum(lightBox);
    if(!main && !cast)return;
    const carInfo=cars.get(o);
    const identity=o.matrixWorld.equals(tileIdentity);
    const transformMode=o.isSkinnedMesh?2:o.isInstancedMesh?(identity?3:1):0;
    function part(m,range){
      if(!m?.visible)return;
      const spectator=o.crowd?(o.geometry===scnMats.card?11:12):0;
      const k=spectator?15:classify(m),scan=m.userData.scan;
      const hasScan=scan?.U.uScan.value;
      if(carInfo && (transformMode===0 || transformMode===2 && o.skeleton.bones.length===5) &&
          !o.geometry.isInstancedBufferGeometry && !m.transparent && !hasScan && (k<=4 || k===6)){
        if(cast)packCar(o,range,m,k,carInfo,true);
        if(main)packCar(o,range,m,k,carInfo,false);
        return;
      }
      const facade=(k===12||k===13)&&FAC_SCAN.uFacScan.value;
      const key=m.userData.want,atlas=k===16 && IMP_TEX[key];
      const tree=atlas && atlas.tImpA.value && atlas.tImpN.value && IMPOSTOR[key];
      const branch=o===NEAR.wood || o===NEAR.leaf;
      const card=spectator===11?crowd.maps():null;
      const tex=card?.[0]??mapView(spectator===12?fanFaces.tFaces.value:tree?atlas.tImpA.value:facade?FAC_SCAN.tFacA.value:hasScan?scan.U.tDet.value:m.map??m.alphaMap);
      const normal=card?.[1]??mapView(tree?atlas.tImpN.value:facade?FAC_SCAN.tFacN.value:hasScan?scan.U.tNrm.value:m.normalMap??m.bumpMap);
      const group=materialGroup(m,tex,normal);
      // The bounds below apply to static world-space data only. Billboards,
      // bones, lamp halos and moving objects can leave their source bounds.
      const fixed=(!o.isInstancedMesh||o.patches||branch) && !o.isSkinnedMesh &&
        !o.geometry.isInstancedBufferGeometry && k!==15 && k!==16 && m!==lampHalo &&
        o!==lineMesh && identity;
      // Alpha-tested foliage and impostors retain their full UV inputs.
      // Trunks keep the same transition noise as the foliage.
      const wood=branch && !m.alphaTest && (transformMode===1 || transformMode===3);
      const separate=cast && !spectator && k!==16 && (!branch||wood);
      const depth=separate?shadowGeometry(o,transformMode,range,fixed):null;
      const front=main && fixed && o.patches && o.geometry===PROP.box && m.side===THREE.FrontSide &&
        !branch && !spectator && !tree && (!cast||!!depth);
      const g=main||!depth?prepare(o,spectator===12?crowd.names:names,range,fixed,false,!!front):depth;
      if(!g.count || !g.instances)return;
      const offset=cursor;cursor+=128;
      if(cursor>draws.length)throw Error('Native draw capacity exceeded');
      o.matrixWorld.toArray(draws,offset);
      writeMaterial(o,m,k,carInfo,offset,hasScan?scan.tile:facade?-1:0);
      if(spectator)crowd.write(draws,offset+32,o.crowd.mat);
      if(tree||branch){
        if(tree){
          draws.set(tree.tint,offset+16);
          draws.set([tree.N,1/tree.h,tree.R],offset+32);
          draws.set(tree.ctr,offset+36);
          draws.set(tree.ao||[.7,1],offset+40);
        }
        NEAR.u.value.toArray(draws,offset+44);
        if(!branch && key!==NEAR.key)draws[offset+47]=0;
      }else if(o.isSkinnedMesh)writeJoints(o,offset+32);
      const rec={g,group,offset:4*offset};
      if(main){
        const blend=m.transparent||k===17;
        // Opaque city surfaces never enter the cutout pipeline, which can discard fragments.
        const family=spectator|| (tree?9:branch?10:m===lampHalo?5:k>=1&&k<=4?1:k===5?2:k===16?3:
          k>=11&&k<=14?6:k>=19&&k<=22?7:k===10||k===17?8:k===23||m.alphaTest?4:0);
        rec.pipe=drawPipeline(g,blend?1:0,m.side,transformMode,family,k,family!==6 && !!(hasScan||m.map));
        (blend?transparent:visible).push(rec);
      }
      if(cast){
        const caster=depth && main?{g:depth,group,offset:rec.offset}:rec;
        caster.shadow=drawPipeline(caster.g,2,shadowSide(m),transformMode,spectator|| (tree?9:k===16?3:wood?13:branch?10:0),k===16?16:0);
        casters.push(caster);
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
      pass.setBindGroup(1,item.group,[item.offset]);item.g.draw(pass,state,cast?lightBox:frustum);
    }
  }
  // The next animation callback is requested before this frame is submitted.
  // Keep the queue bounded without delaying a ready frame.
  let outstanding=0,resume=null;
  surface.nextFrame=fn=>{
    if(outstanding<2)requestAnimationFrame(fn);
    else resume=fn;
  };
  surface.draw=()=>{
    if(surface.failure)throw Error(surface.failure);
    const w=post.rt.width,h=post.rt.height;
    const resized=color?.width!==w||color.height!==h;
    if(resized){
      lastDepth=emptyDepth;
      color?.destroy();previous?.destroy();
      msColor?.destroy();msDepth?.destroy();
      // Only the resolved HDR image survives this pass. Keep the four
      // colour samples on chip when transient attachments are available.
      msColor=device.createTexture({size:[w,h],format:'rgba16float',sampleCount:4,
        usage:GPUTextureUsage.RENDER_ATTACHMENT|(GPUTextureUsage.TRANSIENT_ATTACHMENT??0)});
      msDepth=target(w,h,'depth32float',4);
      color=target(w,h);previous=target(w,h);
    }
    if(track!==cachedTrack){cachedTrack=track;identify();}
    for(const c of race?.cars||[]){
      const m=c===car?carMesh:c.mesh;
      if(!m||cars.has(m))continue;
      const color=c.drv?.color??track.color,team=TEAM_COLS.indexOf(color);
      const info={team:team<0?10:team,paint:paintOf(color),motion:2};
      m.traverse(x=>cars.set(x,info));
      for(const {wm} of m.userData.wheels)cars.set(wm,{...info,motion:4});
    }
    scene.updateMatrixWorld();cam.updateMatrixWorld();sun.target.updateMatrixWorld();
    sun.shadow.updateMatrices(sun);
    const sunSize=sun.shadow.mapSize.x;
    if(sunMap?.width!==sunSize){sunMap?.destroy();sunMap=target(sunSize,sunSize,'depth32float');}
    const sc=sun.shadow.camera;
    frame.set([sun.shadow.normalBias,sun.shadow.bias,sun.shadow.radius/sunSize,post.frame%64],144);
    light.multiplyMatrices(sc.projectionMatrix,sc.matrixWorldInverse);
    const [jx,jy]=post.jit[post.frame%8],p=cam.projectionMatrix.elements;
    p[8]+=2*jx/w;p[9]+=2*jy/h;
    vp.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse);frustum.setFromProjectionMatrix(vp);
    lightBox.update(frustum,light,SUN_DIR,sun.shadow,sunSize);
    p[8]-=2*jx/w;p[9]-=2*jy/h;
    vp.toArray(frame);light.toArray(frame,16);inv.copy(vp).invert().toArray(frame,32);
    cam.position.toArray(frame,48);frame[51]=Math.min(1,Math.sqrt(look.rain||0));
    SUN_DIR.toArray(frame,52);frame[55]=TOD.t.night;
    sun.color.toArray(frame,148);frame[151]=sun.intensity/Math.PI;
    GROUND.uDistWin.value.toArray(frame,152);
    const uSky=SKYV.u;
    uSky.uSkyWin.value.toArray(frame,156);
    frame.set([uSky.uSkyGrid.value.z,uSky.uSkyOff.value,uSky.uSunK.value,uSky.uSkyWin.value.z?uSky.uSkyFade.value:0],160);
    LIGHT.fill.value.toArray(frame,164);frame[167]=skylight.first;
    // Both road and car reflections must forget the previous camera on a cut.
    const historyValid=!resized && !post.cut && !post.taaReset && cam.position.distanceToSquared(post.lastPos)<=64;
    FLOOD.u.uFloodWin.value.toArray(frame,56);frame.set([w,h,+historyValid,worldTime.value],60);
    frame.set([STREET_U.grid.value,STREET_U.city.value,STREET_U.on.value,COVER.value],64);frame.set(STREET_U.z.value,68);
    if (TOD.t.night && track?.roadLamps) {
      roadLamps(track);
      frame.set(roadBeams.value,80);
      if(car)nearestLights(track.roadLamps,car);
      carLights.value.forEach((point,i)=>point.toArray(frame,108+i*4));
    }
    const u=sky.material.uniforms;
    frame[96]=u.uPanoK.value;
    frame[97]=u.uPanoU.value-u.uSunAz.value/(2*Math.PI);
    u.uPanoR.value.toArray(frame,98);
    u.uCloudTint.value.toArray(frame,100);
    frame[103]=u.uSlope.value;
    HAZE.value.toArray(frame,104);
    frame[107]=(1+5*COVER.value)*(1+(1-.52*TOD.t.night)*(1.18+1.4*COVER.value*TOD.t.night))/(HAZE_D.value*TOD.t.mist);
    const reflect=WATER.on.value && race && carMesh && historyValid;
    frame.set([WATER.v.value,WATER.on.value,+!!reflect,bodyWater.value],120);
    if(reflect){
      WATER.vp.value.copy(previousVP).multiply(post.carPrev).multiply(post.inv.copy(carMesh.userData.body.matrixWorld).invert()).toArray(frame,124);
      reflectionBounds();
      roadRect.value.toArray(frame,140);
    }
    post.lastPos.copy(cam.position);
    visible.length=transparent.length=casters.length=cursor=0;
    carParts.clear();carCasters.clear();joints.clear();
    scene.traverseVisible(collect);
    device.queue.writeBuffer(frameBuffer,0,frame);
    if(cursor)device.queue.writeBuffer(drawBuffer,0,draws,0,cursor);
    const encoder=device.createCommandEncoder();
    const z=view=>({view,depthLoadOp:'clear',depthClearValue:1,depthStoreOp:'store'});
    const view=viewOf(sunMap), common=globalsFor(view);
    const shadows=encoder.beginRenderPass({colorAttachments:[],depthStencilAttachment:z(view)});
    lightBox.restrict(shadows);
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
    lastDepth=finish(encoder,hdr,depthView,screen,canvas.width,canvas.height,w,h);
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
