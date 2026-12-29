// A warm-up and the real draw can request the same layout. Reuse a finished
// program, and let the draw recover if the warm-up failed or came too late.
function nativePrograms(device){
  const ready=new Map(),pending=new Map(),waiting=[];
  // Even async compilation shares the GPU queue with the falling band.
  // Feed the compiler a few layouts at a time, in first-use order.
  async function prepare(key,desc){
    if(pending.size>=8)await new Promise(resolve=>waiting.push(resolve));
    if(ready.has(key))return;
    const pipeline=await device.createRenderPipelineAsync(desc);
    if(!ready.has(key))ready.set(key,pipeline);
  }
  function compile(key,desc,warm){
    if(warm){
      if(pending.has(key))return;
      // Release the slot after registration even if the device throws
      // before returning a promise. A real draw can retry a failed warm-up.
      const release=()=>{pending.delete(key);waiting.shift()?.();};
      pending.set(key,prepare(key,desc).then(release,release));
      return;
    }
    const pipeline=device.createRenderPipeline(desc);
    ready.set(key,pipeline);
    return pipeline;
  }
  return {ready,pending,compile};
}

// The track, cars, lights and replay poses come from the game. No WebGL renderer
// or WebGL render targets are used as sources by these passes.
async function initNativeScene(surface, startLand) {
  const {adapter,device}=await (startLand ? firstDevice : raceDevice());
  const contactReady=createCarLight(device);
  const ctx=canvas.getContext('webgpu'),format=navigator.gpu.getPreferredCanvasFormat();
  // Film writes alpha 1, and both weather blends preserve it. This also
  // avoids asking the browser to clear alpha across the finished image.
  ctx.configure({device,format,alphaMode:'premultiplied'});
  surface.adapter=adapter.info.architecture;
  surface.frames=0;
  device.addEventListener('uncapturederror',e=>{if(!surface.failure){surface.failure=e.error.message;console.error(surface.failure)}});
  device.lost.then(info=>{surface.failure=info.message||'Device lost';});
  surface.dispose=()=>device.destroy();
  device.pushErrorScope('validation');
  const prepare=createNativeGeometry(device), mapView=createNativeTextures(device);
  surface.upload=mapView;
  const crowdReady=createNativeCrowd(device,mapView,prepare);
  const floodView=createNativeLights(device);
  // Opaque fragments cannot discard. Keeping the cutout tests out of
  // their module lets the GPU reject hidden surfaces before shading.
  const haloData=new Float32Array(16+Pod.haloLines.length);
  const sceneCode=cutout=>`diagnostic(off, derivative_uniformity);
struct TrackLight { pos:vec4f, mount:vec4f }
struct Ceiling { x:vec4f,y:vec4f,z:vec4f }
struct Sight { limits:vec4u, span:array<vec4u,${ceilingGroups/2}> }
${Pod.haloShader(true)}
struct View {
  vp:mat4x4f, light:mat4x4f, inverse:mat4x4f, eye:vec4f, sun:vec4f, flood:vec4f, film:vec4f,roadInfo:vec4f,zebra:array<vec4f,3>,beams:array<vec4f,4>,
  pano:vec4f, weather:vec4f, air:vec4f, fixtures:array<vec4f,3>, water:vec4f, roadVP:mat4x4f, carRect:vec4f, shadowInfo:vec4f, solar:vec4f, groundWin:vec4f, skyWin:vec4f, skyGrid:vec4f, skyTint:vec4f, probe:vec4f, carSide:vec4f, projector:array<vec4f,3>, tunnel:vec4f, bays:vec4f, tubeTint:vec4f, lastView:mat4x4f,
  floorOf:array<mat4x4f,8>, hubs:array<vec4f,8>, hood:array<vec4u,64>, plane:vec4f, bankWeights:array<vec4f,${2*BANK_BINS}>, carLights:array<TrackLight,40>, wetCars:array<vec4f,2>, bar:array<vec4f,4>, hazeLayer:vec4f, rows:array<Ceiling,${ceilingGroups}>, sight:array<Sight,${2*ceilingGroups}>, sunView:mat4x4f, haloLines:array<vec4f,${Pod.haloLines.length/4}>, openPos:vec4f, openNeg:vec4f
}
struct Draw {
  model:mat4x4f, color:vec4f, surface:vec4f, uv:vec4f, flags:vec4f,
  bones:array<mat4x4f,48>, livery:array<vec4f,16>, owners:array<vec4f,4>, soil:array<vec4f,4>
}
@group(0) @binding(0) var<uniform> scene:View;
@group(0) @binding(1) var lamps:texture_2d_array<f32>;
@group(0) @binding(2) var linearWrap:sampler;
@group(0) @binding(3) var shadow:texture_depth_2d;
@group(0) @binding(4) var pcf:sampler_comparison;
@group(0) @binding(24) var depthClamp:sampler;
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
${NATIVE_AIR}
${NATIVE_REFLECTIONS}
${NATIVE_LOCAL_REFLECTION}
${cutout?NATIVE_TREE_CUTOUTS+NATIVE_GRASS+NATIVE_CROWD_CARDS+NATIVE_MIRROR_CAPTURE:''}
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
struct Fixture {
  @builtin(position) clip:vec4f,@location(0) world:vec3f,
  @location(1) @interpolate(flat) normal:vec3f,@location(3) color:vec3f
}
// Wheel materials read the UVs but no vertex colours. The body also needs
// local position and normal, plus one palette entry per car.
struct WheelSurface {
  @location(8) @interpolate(flat) driver:u32,
  @location(3) tread:vec4f,
  @location(6) shelter:vec4f,@location(7) direct:vec4f,
  @builtin(position) clip:vec4f,@location(0) world:vec3f,@location(1) normal:vec3f,@location(2) uv:vec2f
}
struct CarSurface {
  @location(8) @interpolate(flat) driver:u32,
  @location(6) shelter:vec4f,@location(7) direct:vec4f,
  @builtin(position) clip:vec4f,@location(0) world:vec3f,@location(1) normal:vec3f,
  @location(2) uv:vec2f,@location(3) local:vec3f,@location(4) ln:vec3f,
  @location(9) @interpolate(flat) dust:f32,
  @location(5) @interpolate(flat) paint:vec4f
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
  let inst=obj.model*mat4x4f(i.a,i.b,i.c,i.d);
  if(vertexRole==1u){return cityCard(inst,scene.eye.xyz);}
  return inst;
}
// The sun is orthographic. For the eye use reverse Z, computed from
// view distance directly. Subtracting two rounded clip coordinates
// loses the gap between tarmac and grass in an aerial shot.
override sunDepth:bool=false;
fn clipSpace(p:vec4f)->vec4f{
  if(sunDepth){return vec4f(p.xy,(p.z+p.w)*.5,p.w);}
  const n:f32=${cam.near};
  const f:f32=${cam.far};
  return vec4f(p.xy,(f-p.w)*(n/(f-n)),p.w);
}
// Only the guide uses this layout of the per-draw buffer. Projected
// vertices stay on the GPU when the colours or braking warning change.
struct Guide {
  model:mat4x4f, info:vec4f, palette:array<vec4f,3>,
  cues:array<vec4f,96>, points:array<vec4f,48>
}
@group(1) @binding(0) var<uniform> guide:Guide;
struct GuideVertex { @builtin(position) clip:vec4f, @location(0) paint:vec4f }
@vertex fn guideVS(@builtin(vertex_index) id:u32,@location(0) p:vec3f)->GuideVertex{
  let per=u32(guide.info.y);
  let cue=guide.cues[(id-u32(guide.info.x))/per];
  let i=id%per;
  let pair=guide.points[i/2u];
  let point=select(pair.xy,pair.zw,i%2u==1u);
  let pos=p+vec3f(0.,cue.y*(point.x+.5),0.);
  let paint=guide.palette[u32(cue.x)];
  let edge=saturate(point.y);
  let ink=.025+smoothstep(0.,.345,edge);
  return GuideVertex(clipSpace(scene.vp*guide.model*vec4f(pos,1.)),vec4f(paint.rgb*ink,cue.z*mix(paint.a,1.,edge)));
}
@fragment fn guideFS(i:GuideVertex)->@location(0) vec4f{return i.paint;}
@vertex fn surfaceVS(i:Input)->Surface{
  let o=projectVertex(i);
  return Surface(o.clip,o.world,o.normal,o.uv,o.color);
}
@vertex fn fixtureVS(i:Input)->Fixture{
  let o=projectVertex(i);
  return Fixture(o.clip,o.world,o.normal,o.color);
}
@vertex fn vs(i:Input)->Out{return projectVertex(i);}
// First tangent moment of blocked rays plus their cosine-weighted fraction.
fn carShelter(i:Input,code:f32)->vec4f {
  let bins=(vec4u(u32(code))>>vec4u(0,4,8,12))&vec4u(15);
  let bias=(vec3f(bins.xyz)-7.)*(1./32.);
  return vec4f((worldMatrix(i)*vec4f(bias,0.)).xyz,f32(bins.w)*(1./15.));
}
@vertex fn wheelVS(@location(3) code:vec3f,@location(0) p:vec3f,@location(1) n:vec3f,@location(2) uv:vec2f,
                   @builtin(instance_index) id:u32)->WheelSurface{
  var i:Input;
  i.p=p;i.n=n;i.instance=id;
  let v=projectVertex(i);
  let motion=obj.bones[16u+id/4u][id%4u];
  let centre=worldMatrix(i)[3].xyz;
  let compression=max(.0001,length(motion.xyz));
  let up=motion.xyz/compression;
  let height=dot(v.world-centre,up)+.36;
  let load=1.-smoothstep(.0,.116,height);
  let imprint=max(0.,min(height,compression))*load;
  let radial=worldMatrix(i)[2].xyz;
  let width=sign(i.p.z)*smoothstep(.01,.048,height)*smoothstep(.09,.15,abs(i.p.z));
  let pos=v.world-imprint*up+radial*(load*width*compression*.78);
  let crown=normalize(mix(v.normal,-up,load*(1.-smoothstep(.009,.055,height))*.57));
  let phase=obj.bones[20u+id/16u][(id/4u)%4u][id%4u];
  let fixed=select(code.z,code.y,phase>0.);
  // Rubber is axisymmetric. Rotate its grooves and printed sidewall
  // through a stationary patch of light from the wings and uprights.
  let slope=select(-1.,1.,obj.surface.y<1. && p.z>0.);
  let rolling=uv+vec2f((abs(phase)-1.)*slope,0.);
  let rubber=obj.surface.z==0.;
  let metres=obj.bones[21u][id/4u][id%4u];
  return WheelSurface(u32(obj.bones[22u][id/4u][id%4u]),vec4f(metres,height-imprint,motion.w,obj.bones[23u][id/4u][id%4u]),carShelter(i,code.x),
    carShelter(i,select(code.x,fixed,rubber)),clipSpace(scene.vp*vec4f(pos,1.)),pos,crown,select(uv,rolling,rubber));
}
@vertex fn racingVS(@location(3) code:vec3f,@location(0) p:vec3f,@location(1) n:vec3f,@location(2) uv:vec2f,
                    @location(9) joint:vec4f,@builtin(instance_index) id:u32)->CarSurface{
  var i:Input;
  i.p=p;i.n=n;i.instance=id;i.joint=joint;
  let v=projectVertex(i);
  return CarSurface(u32(obj.owners[id/4u][id%4u]),carShelter(i,code.x),carShelter(i,code.y),v.clip,v.world,v.normal,uv,p,n,obj.soil[id/4u][id%4u],obj.livery[id]);
}
fn projectVertex(source:Input)->Out{
  var i=source;
  let m=worldMatrix(i);
  if(vertexRole==8u){return birdFlight(i,m);}
  if(vertexRole==9u){return tiledRoofVertex(i,m);}
  if(vertexRole==10u){return supporterVertex(i,m);}
  if(vertexRole>=4u){
    // Each +X, +Y or +Z quad can turn to its opposite face. Rotate by
    // half a turn to match the other face's UVs, winding and diagonals.
    let axis=m[0].xyz*i.n.x+m[1].xyz*i.n.y+m[2].xyz*i.n.z;
    if(dot(axis,scene.eye.xyz-(m[3].xyz+.5*m[1].xyz))<0.){
      i.p=select(vec3f(-i.p.x,i.p.y,-i.p.z),vec3f(i.p.x,1.-i.p.y,-i.p.z),i.n.y!=0.);
      i.n=-i.n;
    }
  }
  var p=m*vec4f(i.p,1.);
  let a=m[0].xyz;let b=m[1].xyz;let c=m[2].xyz;
  let n=normalize(mat3x3f(a/max(dot(a,a),1e-9),b/max(dot(b,b),1e-9),c/max(dot(c,c),1e-9))*i.n);
  var strip=i.road;
  if(vertexRole==2u){
    strip.x=treeFade(m[3].xyz);
    p=treeWind(p,m[3].xyz,obj.flags.y>0.);
  }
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
  let m=propDepthMatrix(v);
  var p=v.p;
  if(vertexRole==9u){p=roofPoint(p,m);}
  return clipSpace(scene.light*m*vec4f(p,1.));
}
@vertex fn woodCaster(v:PropDepth)->Branch{
  let m=propDepthMatrix(v);
  let p=treeWind(m*vec4f(v.p,1.),m[3].xyz,false);
  return Branch(clipSpace(scene.light*p),vec2f(0.),treeFade(m[3].xyz));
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
  if(scene.sun.w>0.){return scene.air.xyz*vec3f(.54,.94,1.65);}
  return scene.air.xyz*(1.+clearSky*(phase*beam+vec3f(-.13,-.04,.08)*(1.-facing)));
}
fn midnight(d:vec3f)->vec3f {
  let h=max(0.,d.y);
  let city=mix(vec3f(.045,.071,.118),vec3f(.015,.032,.069),smoothstep(0.,.18,h));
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
  // Adjacent clouds must sample shared corners identically. Adding offsets
  // after the dot product exposed square seams while the sky loaded.
  let corners=vec4f(i,i+1.);
  let v=corners.xzxz*127.1+corners.yyww*311.7;
  let r=fract(sin(v)*43758.5453);
  return mix(mix(r.x,r.y,u.x),mix(r.z,r.w,u.x),u.y);
}
// A pixel in the sky and a shadow on the road both project to the
// same moving point on the cloud deck, 1,800 m above the circuit.
fn cloudDeck(q:vec2f,cover:f32)->vec4f {
  let uv=q/1100.+scene.film.w*vec2f(.010,.004);
  let cloud=.55*skyNoise(uv)+.3*skyNoise(uv*2.03+7.1)+.15*skyNoise(uv*4.1+3.3);
  let fine=.6*skyNoise(uv*9.3)+.4*skyNoise(uv*23.);
  let billow=skyNoise(uv*5.1+vec2f(fine,1.-fine));
  let mask=smoothstep(.5-.5*cover,.72-.4*cover,cloud+(fine-.5)*.23+(billow-.5)*.1);
  return vec4f(cloud,fine,billow,mask);
}
fn weatherSky(d:vec3f)->vec3f {
  let cover=scene.roadInfo.w;
  let photo=skyPhotoWeight();
  var c=vec3f(0.);
  if(photo<1.){
    if(scene.sun.w>0.){c=midnight(d);}
    else{c=clearLight(d,0.,1.);}
    if(d.y>.005 && scene.eye.y<1800.){
      let t=(1800.-scene.eye.y)/d.y;
      if(t<42000.){
        let field=cloudDeck(scene.eye.xz+d.xz*t,cover);
        let cloud=field.x;let fine=field.y;let billow=field.z;let mask=field.w;
        let core=smoothstep(.56-.5*cover,.9-.45*cover,cloud);
        let cs=max(dot(d,scene.sun.xyz),0.);
        let edge=(1.-core)*smoothstep(.25,.88,mask);
        let lit=vec3f(1.,.97,.92)*(2.4+3.*pow(cs,12.)*(1.-core))*(.86+.34*billow+.48*edge);
        let shade=vec3f(.68,.77,.91)*(.83+.54*fine);
        let lum=max(.55,dot(c,vec3f(.2126,.7152,.0722)));
        var deck=mix(lit,shade,core*.75)*lum*(1.-.55*cover)*scene.weather.xyz;
        if(scene.sun.w>0.){
          // Light from the city reaches the underside of the storm deck.
          let rim=1.-smoothstep(.02,.53,d.y);
          let base=.4+.95*rim+.72*fine+.62*billow-.67*core;
          deck*=vec3f(.76,1.28,1.9)*base;
        }
        c=mix(c,deck,mask*(1.-smoothstep(9000.,42000.,t)));
      }
    }
  }
  if(photo>0.){c=mix(c,skyPhoto(d),photo);}
  c=mix(c,dot(c,vec3f(.2126,.7152,.0722))*vec3f(.62,.66,.72),cover*.55);
  // Retain the real low cloud and the warm band below it. Below
  // the terrain and in storm conditions, let the air take over.
  let fair=photo*smoothstep(.29,.34,scene.sun.y);
  let seam=mix(smoothstep(-.012,.105,d.y),smoothstep(-.035,.009,d.y),fair);
  return mix(skyHorizon(d),c,seam);
}
fn clearLight(r:vec3f,rough:f32,vis:f32)->vec3f {
  let blue=mix(vec3f(1.52,1.75,2.),vec3f(.21,.48,1.),sqrt(saturate(r.y)));
  // Convolve the small solar disc with the surface slope distribution.
  // Its energy spreads over rough stone and goes to zero in shadow.
  let a=rough*rough;
  let width=1.+375.*a*a;
  let disk=pow(max(dot(r,scene.sun.xyz),0.),750./width)*(16.*vis/width);
  return blue+disk;
}
// The rough lobe sees the broad sky. Only glass and clearcoat need
// the high-frequency features from the solar-aligned image.
fn skyAmbient(r:vec3f,rough:f32,vis:f32)->vec3f{
  let night=scene.sun.w;
  let cover=max(night,scene.eye.w);
  var overcast=vec3f(0.);
  if(cover>0.){
    let cloud=sin(15.*r.z+sin(27.*r.x)+scene.film.w*.019)*sin(36.*r.y+2.*r.x);
    overcast=mix(vec3f(1.15,1.24,1.43),vec3f(.014,.018,.032),night)*(1.+.13*cloud);
    if(cover==1.){return overcast;}
  }
  return mix(clearLight(r,rough,vis),overcast,cover);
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
fn skyRay(n:vec3f,v:vec3f,rough:f32,vis:f32)->SkyRay {
  let r=reflect(-v,n);
  let nv=saturate(dot(n,v));
  return SkyRay(r,skyAmbient(r,rough,vis),nv,fifth(1.-nv));
}
fn skyLight(r:vec3f,rough:f32,ambient:vec3f)->vec3f {
  let amount=skyPhotoWeight()*smoothstep(0.,.15,r.y);
  if(amount>0.){return mix(ambient,reflectedSky(r,rough),.84*amount);}
  return ambient;
}
@vertex fn full(@builtin(vertex_index) i:u32)->@builtin(position) vec4f{
  return vec4f(vec2f(f32((i<<1u)&2u),f32(i&2u))*2.-1.,0.,1.);
}
@fragment fn atmosphere(@builtin(position) p:vec4f)->@location(0) vec4f{
  let uv=p.xy/scene.film.xy;
  let q=scene.inverse*vec4f(uv*vec2f(2.,-2.)+vec2f(-1.,1.),0.,1.);
  let d=normalize(q.xyz/q.w-scene.eye.xyz);
  return vec4f(throughAir(weatherSky(d),uv,d,AIR_RANGE),1.);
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
${NATIVE_CONTACT}
override family:u32;
override materialKind:u32;
override mapped:bool;
@fragment fn fixtureFS(i:Fixture,@builtin(front_facing) front:bool)->@location(0) vec4f{
  return finishSurface(Out(i.clip,i.world,i.normal,vec2f(0.),i.color,vec3f(0.),vec3f(0.),vec4f(0.)),front);
}
@fragment fn surfaceFS(i:Surface,@builtin(front_facing) front:bool)->@location(0) vec4f{
  return finishSurface(Out(i.clip,i.world,i.normal,i.uv,i.color,vec3f(0.),vec3f(0.),vec4f(0.)),front);
}
@fragment fn shade(i:Out,@builtin(front_facing) front:bool)->@location(0) vec4f{
  return finishSurface(i,front);
}
fn finishSurface(i:Out,front:bool)->vec4f{
  return finishPaint(i,front,vec4f(obj.color.rgb,obj.surface.w),vec4f(0.),0u);
}
@fragment fn wheelFS(i:WheelSurface,@builtin(front_facing) front:bool)->@location(0) vec4f{
  residue=i.tread.w;
  return finishPaint(Out(i.clip,i.world,i.normal,i.uv,vec3f(1.),i.tread.xyz,vec3f(0.),i.shelter),front,vec4f(obj.color.rgb,obj.surface.w),i.direct,i.driver);
}
@fragment fn racingFS(i:CarSurface,@builtin(front_facing) front:bool)->@location(0) vec4f{
  if(materialKind==41u){
    let light=wingMirror(i.world,i.local,i.driver);
    return vec4f(light,13.);
  }
  residue=i.dust;
  return finishPaint(Out(i.clip,i.world,i.normal,i.uv,vec3f(1.),i.local,i.ln,i.shelter),front,i.paint,i.direct,i.driver);
}
// Face each bank of lights before summing it. The mean direction of
// just the visible banks also sets the direction of the broad glint.
// The underside of a loaded car can sit below the usual shadow offset.
// Compare each of the four samples to the road plane at its own position.
// The remaining 4 mm leave room for pavement seams and surface paint.
fn pavementShadow(at:vec2f,z:f32,delta:vec2f,offset:vec2f)->f32 {
  // The sampler repeats its edge texel. Compare at that texel's centre.
  let sample=clamp(at+offset,vec2f(0.),vec2f(scene.plane.z-1.));
  let cell=floor(sample);
  let f=sample-cell;
  let depth=textureGather(shadow,depthClamp,(cell+1.)*scene.plane.w);
  let corner=z+dot(cell-at,delta);
  let plane=corner+vec4f(delta.y,delta.x+delta.y,delta.x,0.);
  let lit=step(plane,depth);
  return mix(mix(lit.w,lit.z,f.x),mix(lit.x,lit.y,f.x),f.y);
}
fn bankLight(n:vec3f,uv:vec2f,i:i32)->vec4f {
  let x=textureSampleLevel(lamps,skyClamp,uv,i,0.);
  let y=textureSampleLevel(lamps,skyClamp,uv,i+1,0.);
  let z=textureSampleLevel(lamps,skyClamp,uv,i+2,0.);
  let e=max(vec4f(0.),x*n.x+y*n.y+z*n.z);
  let g=e*inverseSqrt(max(vec4f(.000001),x*x+y*y+z*z));
  return vec4f(dot(g,x),dot(g,y),dot(g,z),dot(e,vec4f(1.)));
}
${Pod.stereo && cutout?Pod.optics.shader(true):''}
fn postAlpha(h:f32,facing:f32,strength:f32)->f32{ ${Pod.postFade(true)} }
fn finishPaint(i:Out,front:bool,paint:vec4f,shield:vec4f,driver:u32)->vec4f{
  let k=f32(materialKind);let night=scene.sun.w;let wet=scene.eye.w;
  let p=i.world;let eye=scene.eye.xyz-p;let v=normalize(eye);
  var n=normalize(i.normal)*select(-1.,1.,front);
  let scan=mapped && (k==5. || k==18. || k==34. || k==35.) && obj.flags.w>0.;
  let uv=select(i.uv*obj.uv.xy+obj.uv.zw,p.xz/max(.01,obj.flags.w),scan);
  // The strip at the barrier foot multiplies the surface beneath it.
  // Its source is a soft alpha gradient stored in the green channel.
  if(k==24.){return vec4f(0.,0.,0.,textureSample(tex,canopySampler,uv).g*obj.color.a);}
  if(k==37.){
    // The LED wall alternates the race feed and circuit map. Tap the last
    // complete frame before the camera pass so there is no second scene draw.
    let timing=obj.bones[0][0].xy;
    let t=timing.y%24.;
    let board=textureSample(tex,canopySampler,uv).rgb;
    let picture=textureSampleLevel(history,canopySampler,vec2f(uv.x,1.-uv.y),0.).rgb;
    let live=smoothstep(.6,1.1,t)*(1.-smoothstep(18.,18.5,t))*scene.film.z;
    let cols=uv*vec2f(896.,504.);
    let weight=1.-smoothstep(.25,1.,length(fwidth(cols)));
    let pixels=1.-weight*.47*smoothstep(.4,.5,max(abs(fract(cols.x)-.5),abs(fract(cols.y)-.5)));
    let emit=mix(board,saturate(picture/(picture+.64)),live)*timing.x*pixels;
    let depth=length(eye);
    let mist=1.-exp(-depth*scene.air.w*hazeMean(scene.eye.y,p.y));
    return vec4f(mix(emit,scene.air.xyz,mist),1.);
  }
  var filmDepth=vec2f(0.);
  if(wetRoad()){
    if(k==5.){
      filmDepth=roadFilm(i.uv,p,i.road.z);
    }else{
      // On each side, take the film from the same drainage lane as the
      // tarmac. The line repeats every ten metres, the kerb every two.
      let side=obj.bones[0][0].x;
      let kerb=k==19.;
      let metre=select(side*${(W/2-.45).toFixed(2)}+.30*(i.uv.x-.5),side*${(W*.5).toFixed(1)},kerb);
      let st=vec2f(.5+metre/${W.toFixed(1)},i.uv.y*select(10.,2.,kerb)/14.);
      if(side!=0.){filmDepth=roadFilm(st,p,select(1.,0.,kerb));}
      else{filmDepth=scene.eye.w*vec2f(1.,.37);}
    }
  }
  var raw=vec4f(1.);
  // The city ground replaces the grass albedo in full. Its bump stays.
  // A rival crossing the dry line carries a different film from a
  // car in standing water. Grid previews use the current weather.
  var coating=scene.water.w;
  if(family==1u && driver<8u){coating=scene.wetCars[driver/4u][driver%4u];}
  var pattern=vec3f(-1.);
  if(k==3. && obj.surface.z==0.){
    raw=vec4f(rollSum(tex,uv,i.local.z),1.);
    if(obj.surface.y==1.){
      pattern=rollSum(relief,uv,i.local.z);
      let travel=abs(i.local.z)*.5*f32(textureDimensions(relief,0).x);
      pattern.z=mix(1.-smoothstep(.06,.49,pattern.x),pattern.z,smoothstep(1.,3.,travel));
      // The scrubbed contact strip spreads toward the shoulders.
      // The last few millimetres curve away and seldom touch asphalt.
      let across=abs(uv.y-.5)*2.;
      let contact=1.-smoothstep(.68,.90,across);
      let metres=25.+55.*across*across;
      let run=smoothstep(0.,metres,i.local.x)*contact*(1.-pattern.z);
      let clean=.38+.64*(pattern.y-.46);
      let used=.69+.53*(pattern.y-.46);
      pattern.y=mix(mix(clean,used,run),pattern.y,coating);
    }
  }else if(k==45.){
    // Keep the derivative of the continuous coordinate, even across tile edges.
    let tile=floor(uv.x/256.);
    let origin=vec2f(fract(tile*.25)*4.,floor(tile*.25))*.25+.03125;
    let dx=dpdx(uv)*.1875;let dy=dpdy(uv)*.1875;
    let finish=textureSampleGrad(tex,linearWrap,origin+fract(uv)*.1875,dx,dy).rgb;
    let fade=smoothstep(.012,.053,max(length(dx),length(dy)));
    raw=vec4f(mix(finish,vec3f(.66,.5,.61),fade),1.);
  }else if(mapped && !(family==0u && k==18. && obj.bones[0][3].x>0.)){
    raw=textureSample(tex,linearWrap,uv);
  }
  let paintKind=select(k,obj.surface.x,family==1u && materialKind==1u);
  var base=select(paint.rgb,obj.color.rgb,paintKind==2.)*i.color*raw.rgb;
  // The tread carries its own measured rubber colour. Multiplying it by
  // the legacy blue-grey paint here used to absorb another 40% of the light.
  if(k==3. && obj.surface.y==1. && obj.surface.z==0.){base=raw.rgb;}
  if(k==38. && uv.y>.5){base=supporterDye(i.color,raw.rgb,uv);}
  var alpha=raw.a*obj.color.a;
${cutout?`  if(paintKind==1. && obj.color.a<1.){
    alpha=postAlpha(i.local.y,dot(n,v),obj.color.a);
    ${Pod.stereo?'if(obj.flags.w == -2.){alpha=binocularPost(i.local);}':''}
  }`:''}
${cutout?`  // The unlit Knockout sign has a transparent opening over the road.
  if(family==4u && alpha<obj.flags.y){discard;}`:''}
  if(k==6. || k==7.){
    var emit=base;
    var limit=40.;
    if(k==7.){
      // The white ceiling emitters share their spectrum and power
      // with the light on the track. Coloured signal boxes are separate.
      emit*=vec3f(5.,3.85,2.4);
      if(scene.bays.w>0. && all(i.color>vec3f(.995))){
        emit=tubeWhite();
        limit=96.;
      }
    }
    let light=throughAir(emit,i.clip.xy/scene.film.xy,-v,length(eye));
    let tag=select(obj.flags.x+1.,alpha,obj.color.a<1.);
    return vec4f(clamp(light,vec3f(0.),vec3f(limit)),tag);
  }
  var rough=obj.surface.y;var metal=obj.surface.z;
  if(k==45.){
    let tile=floor(uv.x/256.);
    let wear=uv*vec2f(.31,.17);
    let streak=textureSampleGrad(tex,linearWrap,vec2f(.78125)+fract(wear)*.1875,dpdx(wear)*.1875,dpdy(wear)*.1875).r;
    let porous=tile<=4. || tile==8.;
    let patina=select(0.,select(.28,.7,porous),tile<10.)*(streak-.54);
    base=i.color*max(.14,raw.r*1.49+patina)*vec3f(1.+patina*.12,1.,1.-patina*.24);
    rough=clamp(raw.b,.095,1.);
    metal=select(select(0.,.52,tile==5. || tile==7.),.92,tile==12.);
    let h=(raw.g-.5)*select(.009,select(.041,.085,tile==1.),porous);
    let u=cross(dpdy(p),n); let w=cross(n,dpdx(p));
    let det=dot(dpdx(p),u);
    let grad=(u*dpdx(h)+w*dpdy(h))*sign(det)/max(1.e-9,abs(det));
    n=normalize(n-grad/(1.+length(grad)));
  }
  let rubberGrip=k==44. && abs(uv.x-.485)<.0001 && uv.y<.031;
  if(rubberGrip){
    let wear=smoothstep(.01,.03,uv.y);
    base=base.rrr*vec3f(1.,1.,1.04)*mix(1.,2.15,wear);
    rough=mix(.97,.32,wear);metal=0.;
  }
  if(k==42. || k==43.){
    // The glove has a separate height map. The suit shares the model atlas.
    var h=.00032*raw.a;
    if(k==42.){
      base=paint.rgb*raw.rgb;
      // Surface gradient of the stitch, knit and silicone height field
      // in metres. The derivatives follow the live hand, including its
      // reflection for the opposite grip. Back off at grazing angles.
      let cloth=textureSample(relief,linearWrap,uv);
      let effort=i.color.b;
      let patchLoad=(1.-smoothstep(.18,1.85,i.color.g))*effort;
      h=.0008*(cloth.r-.4)*(1.-.78*patchLoad)
        +.0011*(cloth.b-.5)*effort-.00065*patchLoad;
      base*=1.+.42*(cloth.b-.5)*effort;
      rough=clamp(cloth.g-.1*patchLoad,.32,1.);
    }
    let u=cross(dpdy(p),n);
    let w=cross(n,dpdx(p));
    let det=dot(dpdx(p),u);
    let grad=(u*dpdx(h)+w*dpdy(h))*sign(det)/max(1.e-9,abs(det));
    n=normalize(n-grad/(1.+length(grad)));
  }
  var surface=Frontage(base,n,vec3f(0.),0.,1.,1.);
${cutout?`  if(family==9u){
    surface.ao=i.road.x;
    surface.sun=mix(.45,1.,surface.ao);
  }
  if(family==10u){
    if(treeDither(i.clip.xy)<=i.road.x || alpha<obj.flags.y){discard;}
    if(obj.flags.y>0.){n=normalize(i.normal);}
  }`:''}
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
    let film=coating;
    bodySlope=max(length(dpdx(n)),length(dpdy(n)));
    base=carPaint(base,i.local,i.ln,paintKind,film,paint.w,paint.rgb,&dew);
    base=decalCar(base,i.local,i.ln,paintKind,paint.w,paint.rgb);
    if(residue>0. && (paintKind==1. || paintKind==2. || (k==3. && obj.surface.z==0.))){
      // The tread rotates with its grains. The floor and rear-facing
      // edges catch more dirt than the crown of the engine cover.
      let dustUV=select(i.local,vec3f(uv*vec2f(2.26,.36),0.),k==3.);
      let blot=carHash(floor(dustUV*vec3f(14.,65.,44.)));
      let pixel=max(length(dpdx(dustUV)),length(dpdy(dustUV)));
      let speck=mix(carHash(floor(dustUV*290.)),.5,smoothstep(.001,.009,pixel));
      let reach=select((1.-smoothstep(.12,.85,i.local.y))*(.43+.51*smoothstep(-.8,.6,-i.ln.x)),
                       select(.36,1.,obj.surface.y==1.),k==3.);
      residue*=reach*(.26+.53*blot+.61*speck);
      base=mix(base,vec3f(.24,.175,.115)*(1.-.55*film),residue*.76);
    }else{residue=0.;}
    if(paintKind==2.){floorMask=(1.-smoothstep(.08,.13,i.local.y))*step(i.local.x,1.45);}
    if(film>0. && k!=3.){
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
    if(k==17.){
      if(alpha==0.){return vec4f(0.);}
      rough=.68;
    }
  }
${cutout?`  if(family==3u && alpha<max(.45,obj.flags.y)){discard;}
  if(k==23. && abs(n.y)<.7){
    // The balcony panels carry bars at 11 cm centres. Average the subpixel
    // bars over the same temporal pattern as the canopy transition.
    let u=dot(p.xz,normalize(vec2f(-n.z,n.x)+.00001))/.11;
    let coverage=select(.22,step(fract(u),.22),fwidth(u)<.6);
    if(treeDither(i.clip.xy)>coverage){discard;}
  }`:''}
  if(family==6u){
    surface=facade(base,p,n,v,k,i.road);
    base=surface.col;
    n=surface.normal;
    rough=mix(rough,select(.245,.155,k==11.),surface.glass);
    if(k==11.){metal=.7*surface.glass;}
  }
  if(family==7u){
    let c=streetMaterial(k,base,p,n,uv,rough,filmDepth.x);
    base=c.rgb;rough=c.a;
  }
  var lake=0.;
  if(k==18. || (k>=29. && k<=35.)){
    let land=venueLand(k,base,p,n,rough,i.road,i.local);
    base=land.color;n=land.normal;rough=land.rough;lake=land.water;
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
  var mirror=filmDepth.y;
  var filmInfo=vec3f(1.);
  if(wetRoad() && family==7u){
    // Smooth paint holds a thin sheen while the raised bevel drains.
    // Keep the geometric normal so reflections bend over the shoulder.
    let footprint=length(fwidth(p.xz));
    let slope=smoothstep(.004,.054,1.-abs(n.y));
    let wet=filmDepth.x;
    let intact=1.-smoothstep(.38,.79,rough);
    let border=k==19.;
    let layer=mix(.12,.42,intact)*smoothstep(.48,1.,wet);
    mirror=mix(layer,select(.94,.71,border),mirror)*(1.-.68*slope);
    let finish=roadPave(p.xz*6.1+4.)-.5;
    filmInfo=vec3f(1.+finish*.44-.39*rough,1.-smoothstep(.06,.27,footprint),footprint);
    rough=mix(rough,select(.095,.19,border)+.11*finish,mirror);
    if(mirror*filmInfo.y>0.){
      let ripple=wetSlope(p.xz,scene.film.w,scene.eye.w,footprint);
      n=normalize(n+vec3f(ripple.x,0.,ripple.y)*.045*mirror*filmInfo.y);
    }
  }
  if(family==2u){
    base=asphalt(base,p,i.uv,filmDepth,i.road,&rough,&filmInfo);
    let damp=filmDepth.x;
    // Water collects in hollows between the two polished wheel paths.
    // Use the same track coordinates for the streaks and their reflection.
    let open=1.-smoothstep(.08,.39,filmInfo.z);
    if(mirror>0. && open>0.){
      let x=i.road.x;
      let longWave=roadPave(vec2f(x*1.74,i.uv.y*2.4));
      let groove=roadPave(vec2f(x*10.6+longWave,i.uv.y*5.2));
      let water=smoothstep(.24,.73,.6*longWave+.4*groove+.19*(filmInfo.x-1.));
      let path=abs(abs(x-i.road.y)-.8);
      let drag=(1.-smoothstep(.115,.34,path))*.25;
      mirror*=1.-open*(.4*(1.-water)+drag*step(.5,i.road.z));
      filmInfo.x+=open*(water-.5)*.38;
      base*=1.+open*(.5-water)*.46;
    }
    let finish=clamp(1.42-.42*filmInfo.x,.72,1.48);
    rough=mix(rough,mix(.32,.04,mirror)*finish,damp);
    let near=filmInfo.y;
    var ripple=vec2f(0.);
    if(mirror*near>0.){ripple=wetSlope(p.xz,scene.film.w,scene.eye.w,filmInfo.z);}
    n=normalize(mix(n,normalize(i.normal),max(mirror,damp*.6))+vec3f(ripple.x,0.,ripple.y)*.059*mirror*near);
  }
  // Sample the sun-facing side of the canopy, so its own shadow card
  // cannot cut across the face seen by the driver.
  let sn=normalize(i.normal);
  var sleeve=vec2f(1.);
  if(materialKind==43u){
    base=paint.rgb*raw.rgb;
    if(i.color.r>.5){sleeve=sleeveLight(p,sn,i.color.g>.5);}
  }
  let bias=scene.shadowInfo;
  let cosine=dot(sn,scene.sun.xyz);
  // The pit stripes can have either winding. Keep the signed slope
  // but measure the clearance toward the sun on both sides.
  let roadPlane=night==0. && (k==5. || k==19. || k==20.) && abs(cosine)>.001;
  var receiver=p+sn*select(select(-bias.x,bias.x,cosine>=0.),0.,roadPlane);
  if(family==9u){receiver+=scene.sun.xyz*i.road.y;}
  let lp=scene.light*vec4f(receiver,1.);
  let sm=lp.xyz/lp.w*vec3f(.5,-.5,.5)+.5;
  // Bodywork also uses the shadow for reflected sunlight. Other materials
  // see no direct sun on their back face.
  var key=scene.sun.xyz;
  var lambert=max(dot(n,key),0.);
  // A backlit leaf transmits sunlight only when light reaches it.
  let foliage=family==9u || (family==10u && obj.flags.y>0.);
  let receives=lambert>0. || family==1u || (foliage && dot(-v,scene.sun.xyz)>0. && night==0.);
  var vis=1.;
  if(receives && obj.flags.z>0. && all(sm>vec3f(0.))&&all(sm<vec3f(1.))){
    // The five points rotate with the same screen-space noise as the sun in the game.
    let coord=vec2f(i.clip.x,scene.film.y-i.clip.y)+5.588*bias.w;
    let phi=6.2831853*fract(52.9829189*fract(dot(coord,vec2f(.06711056,.00583715))));
    let v=vec2f(cos(phi),sin(phi))*bias.z;
    let disk=mat2x2f(v,vec2f(-v.y,v.x));
    if(roadPlane){
      let span=scene.plane;
      let gradient=(scene.light*vec4f(sn,0.)).xy*vec2f(1.,-1.)*(span.x/cosine);
      let at=sm.xy*span.z-.5;
      let z=sm.z-span.y/abs(cosine);
      let taps=disk*span.z;
      vis=.2*(
        pavementShadow(at,z,gradient,taps*vec2f(0.316227766,-0.000000000))+
        pavementShadow(at,z,gradient,taps*vec2f(-0.403873568,-0.369981271))+
        pavementShadow(at,z,gradient,taps*vec2f(0.061819323,0.704399298))+
        pavementShadow(at,z,gradient,taps*vec2f(0.509056473,-0.663974026))+
        pavementShadow(at,z,gradient,taps*vec2f(-0.934181237,0.165243508)));
    }else{
      let z=sm.z+bias.y;
      vis=.2*(
        textureSampleCompareLevel(shadow,pcf,sm.xy+disk*vec2f(0.316227766,-0.000000000),z)+
        textureSampleCompareLevel(shadow,pcf,sm.xy+disk*vec2f(-0.403873568,-0.369981271),z)+
        textureSampleCompareLevel(shadow,pcf,sm.xy+disk*vec2f(0.061819323,0.704399298),z)+
        textureSampleCompareLevel(shadow,pcf,sm.xy+disk*vec2f(0.509056473,-0.663974026),z)+
        textureSampleCompareLevel(shadow,pcf,sm.xy+disk*vec2f(-0.934181237,0.165243508),z));
    }
  }
  if(night==0. && vis>0. && receives){
    if(materialKind>=42u && materialKind<=44u){
      vis=min(vis,haloSun(p,sn)*sleeve.x);
    }
    let clouds=1.-skyPhotoWeight();
    if(clouds>0. && scene.sun.y>.005){
      let t=(1800.-p.y)/scene.sun.y;
      if(t>0. && t<42000.){
        vis*=1.-.58*clouds*cloudDeck(p.xz+scene.sun.xz*t,scene.roadInfo.w).w*(1.-smoothstep(9000.,42000.,t));
      }
    }
    // Use the baked solar view past the moving shadow map. Let the
    // closer map handle passing traffic, fences and narrow branches.
    let edge=min(sm.xy,1.-sm.xy);
    let far=1.-smoothstep(.004,.078,min(edge.x,edge.y));
    if(far>0. && obj.flags.z>0. && scene.skyGrid.w>0.){
      vis*=mix(1.,sunAtDistance(receiver),far);
    }
  }
  let bay=tunnelCell(p);
  var contact=vec4f(1.);
  var tails=0.;
  let floorReceiver=obj.flags.x==0. && (k==5. || k==18. || k==19. || k==20. || (k>=29. && k<=35.) || k==0.);
  if(floorReceiver){
    let level=log2(max(.01,32.*max(length(dpdx(p)),length(dpdy(p)))));
    contact=packShade(p,bay,level,v,mirror,&tails);
  }
  vis*=1.-bay.w;
  var light=0.;
  var lampHeight=0.;
  var localLight=0.;
  var warmth=0.;
  if(night>0.){
    let luv=(p.xz-scene.flood.xy)*scene.flood.zw;
    if(all(luv>=vec2f(0.)) && all(luv<=vec2f(1.))){
      // RG stores the flood arrays. BA holds the shorter garage, pit and
      // service fixtures, with a separate height for each light pool.
      let f=textureSampleLevel(lamps,canopySampler,luv,0,0.);
      let beam=textureSampleLevel(lamps,canopySampler,luv,1,0.);
      key=normalize(beam.xyz+vec3f(0.,.08,0.));
      warmth=beam.a;
      // The map measures light on the road. A vertical panel sees
      // the bank across the street, a roof sees the one above it.
      lambert=max(dot(n,key),0.)/max(.48,key.y);
      if(family==1u){
        let banks=bankLight(n,luv,3);
        let extra=bankLight(n,luv,6);
        let lobes=banks+extra;
        if(lobes.w>0.){
          lambert=lobes.w;
          key=normalize(lobes.xyz+vec3f(0.,.0001,0.));
        }else if(f.x>0.){lambert=0.;}
      }
      lampHeight=f.y/max(f.x,.001)-p.y;
      light=f.x*smoothstep(.36,10.,lampHeight);
      localLight=f.z*smoothstep(-.02,.55,f.w/max(.001,f.z)-p.y);
    }
  }
  let sky=clamp(.54+.46*n.y,.08,1.);
  let skyFill=mix(vec3f(.62,.617,.64),vec3f(.58,.66,.79),1.-scene.roadInfo.w);
  var sunlight=scene.solar.rgb*scene.solar.w;
  if(night>0.){
    // Warm track projectors and a deeper amber centre on street circuits.
    // Its reflected image resolves all three. Diffuse light sums them.
    sunlight*=mix(vec3f(1.33,1.16,1.03),vec3f(1.77,1.31,.89),warmth);
  }
  let reflected=(sunlight*(.43*light)+localLight*vec3f(1.36,1.39,1.44))*.318309886;
  var local=trackFill(p,n,mix(skyFill*sky+.13,vec3f(.059,.075,.123)*sky+.029,night));
  var ambient=(local.rgb+reflected*night)*surface.ao;
  if(k==15.){ambient+=obj.bones[0][2].xyz*obj.bones[0][2].w;}

  // The night map contains car shadows cast from above. Only the
  // overhead component disappears when the surface turns away from it.
  // Lamps around the car also reach a vertical sidewall or a wing edge.
  if(family==1u && night>0.){
    let up=saturate(dot(sn,scene.sun.xyz));
    let overhead=up*up;
    let blocked=saturate(1.9*(shield.w+4.*dot(shield.xyz,key))-.45);
    vis=mix((1.-blocked)*(1.-bay.w),vis,overhead);
  }
  let keyLight=sunlight*lambert*mix(1.,.03+light,night)*vis*surface.sun;
  let attenuation=mix(1.,contact.a,night);
  var direct=keyLight*attenuation;
  var blockedLight=keyLight*(1.-attenuation);
  if(night>0. && floorReceiver && family!=1u){
    // Keep the live overhead shadow for the overhead source. Each flood
    // bank has its own direction and visibility through the car.
    let street=sunlight*lambert*surface.sun;
    let flood=light*(1.-bay.w);
    direct=street*(.03*vis+flood*contact.a);
    blockedLight=street*flood*(1.-contact.a);
  }
  if(bay.w>0.){
    // Car and road use the same indirect light. A downward-facing lip
    // sees the road, a sidewall sees the brighter row of glazed tiles.
    let lightInBay=tunnelFill(p,n,bay,contact);
    let diffuseBay=scene.tubeTint.rgb*lightInBay.x;
    local=mix(local,vec4f(diffuseBay,1.),bay.w);
    ambient=mix(ambient,diffuseBay*surface.ao,bay.w);
    direct+=scene.tubeTint.rgb*lightInBay.y*bay.w;
    blockedLight+=scene.tubeTint.rgb*lightInBay.z*bay.w;
  }
  // carGloss evaluates the solar disc with the actual material lobe.
  let ray=skyRay(n,v,rough,select(vis,0.,family==1u));
  let r=ray.direction;
  let fres=ray.edge;
  var env=ray.ambient;
  var reflectedY=r.y;
  let pane=k==45. && (floor(uv.x/256.)==11. || floor(uv.x/256.)==13.);
  if(((family==6u && surface.glass>0.) || pane) && skyPhotoWeight()>0.){env=skyLight(r,rough,ray.ambient);}
  if((family==2u || rubberGrip) && skyPhotoWeight()>0.){
    // Rough stone integrates a broad area of sky. The reflected direction
    // moves toward the normal as the lobe widens, even on a dry road.
    let sampleDir=normalize(mix(r,n,rough*rough));
    reflectedY=sampleDir.y;
    let amount=skyPhotoWeight()*(1.-smoothstep(.42,.79,rough));
    if(amount>0.){env=mix(env,reflectedSky(sampleDir,rough),amount*smoothstep(.01,.13,sampleDir.y));}
  }
  let fitting=materialKind==36u;
  if(fitting){env=localReflection(p,r,rough,skyLight(r,rough,env));}
  if(lake>0.){env=mix(env,waterSky(p,r,n,rough,env),lake);}
  let horizon=smoothstep(-.25,.38,reflectedY);
  let glass=family==6u;
  env*=mix(select(.09,.54,glass && night==0.),.86,horizon)*local.a;
  env=mix(env,scene.tubeTint.rgb*(.035+.057*horizon),bay.w);
  let diffuse=base*(1.-mix(.53,1.,night)*metal);
  let f0=mix(vec3f(.04),base,metal);
  let cavity=select(1.,min(1.,i.color.r/.008),rubberGrip);
  let spec=select(cavity,.12,foliage);
  let bounce=select(1.,.48*surface.ao,foliage);
  var sheen=1.-rough;
  if(night==0. && family==2u){
    // Rough aggregate broadens the reflection, but even the roughest patch
    // still returns the diffuse sky at grazing angles.
    sheen+=rough*rough*.16;
  }
  // Keep a bounce floor in deep recesses. The floor already carries
  // contact darkening. Direct light still comes from the live shadow map.
  var skyAccess=vec2f(1.);
  if(family==1u){
    let blocked=i.road;
    let up=blocked.w*.82+blocked.y*.62;
    let reflection=blocked.w*.8+dot(blocked.xyz,r)*1.95;
    skyAccess-=clamp(vec2f(up,reflection),vec2f(0.),vec2f(.76,.89))*(1.-.55*floorMask);
  }
  // Vehicle reflections use the surroundings sampled at the body, not
  // another sky reflection underneath the same optical interface.
  var unshaded=diffuse*ambient*skyAccess.x;
  if(rubberGrip){
    // Karis' dielectric environment fit. Even a fully rough grip reflects
    // a broad area of sky instead of losing its whole specular response.
    let gloss=1.-rough;
    let integral=.0425-.0275*rough+gloss*min(gloss*gloss,exp2(-9.28*ray.facing));
    unshaded+=env*(cavity*integral);
  }else if(family!=1u){unshaded+=env*sheen*(f0+fres*.55)*bounce*skyAccess.y;}
  var indirect=unshaded*contact.r*sleeve.y;
  // Light reflected from the opposite sleeve carries the blue fabric dye.
  if(materialKind==43u){
    indirect+=diffuse*ambient*vec3f(.043,.085,.31)*(1.-sleeve.y)*contact.r;
  }
  if(rubberGrip){indirect+=ambient*i.color.bbg*(.04+base.r);}
  if(k==42.){indirect*=mix(.12,1.,i.color.r);}
  var col=indirect+diffuse*direct;
  if(night==1. && fitting){
    col+=(1.-bay.w)*projectorLight(p,r,rough)*(.14+.21*scene.water.w)*mix(f0,vec3f(1.),fres);
  }
  if(night>0. && lambert*vis>0.){
    let highlight=pow(saturate(dot(normalize(key+v),n)),mix(190.,6.,rough));
    col+=f0*(1.-rough)*direct*highlight*3.*spec;
  }else if(family!=1u && lambert*vis>0.){
    col+=direct*sunGlint(n,v,rough,f0)*spec;
  }
  if(materialKind==42u || materialKind==43u){
    // Match Three's Charlie distribution and Neubelt visibility for
    // the suit and glove. The half vector rotates with the light and the driver.
    let nv=saturate(dot(n,v));
    let nh=saturate(dot(n,normalize(key+v)));
    let invAlpha=1./(.8*.8);
    let distribution=(2.+invAlpha)*pow(max(1.-nh*nh,.0001),.5*invAlpha)/6.2831853;
    let visibility=.25/max(.001,lambert+nv-lambert*nv);
    let yarn=select(vec3f(.018,.038,.14),raw.rgb*0.41,materialKind==42u);
    col=col*(1.-.157*max(yarn.r,max(yarn.g,yarn.b)))+yarn*direct*(3.14159265*distribution*visibility);
  }
  if(foliage){
    let rim=max(dot(-v,scene.sun.xyz),0.);
    // Transmitted light favours thin sunlit foliage over dark branches.
    let chlorophyll=smoothstep(.0,.052,base.g-min(base.r,base.b));
    let leaf=base*vec3f(1.21,1.,.46)*(.14+.54*base.g)*(.28+.9*chlorophyll);
    col+=leaf*vis*sunlight*3.14159265*(1.-night)*surface.ao*surface.ao*rim*rim*(.34+.66*rim);
  }
  if(family==1u){
    col=carGloss(col,base,p,n,v,paintKind,coating,night,uv,light,sunlight*vis,paint.w,ray,lampHeight,bodySlope,floorMask,key,localLight,bay,skyAccess,i.local.y,local,pattern,driver,&indirect);
    let beadLight=max(0.,.38*dew.z-dew.y+.38*dew.x);
    col=col*(1.-.44*dew.z)+vec3f(.75,.88,1.)*beadLight*beadLight*(.26+1.1*light+.42*vis*lambert);
  }
  if(wetRoad() && mirror>0.){
    let carRay=reflectCars(p,r,scene.water.z*(1.-smoothstep(35.,60.,length(eye))));
    // A lamp or building reflected in a puddle is hidden by a nearer car.
    let skyFilm=mix(streetMirror(p,r,rough,env),env,bay.w)*contact.r;
    let refl=mix(skyFilm,carRay.rgb,carRay.a);
    // The film replaces the aggregate's broad sky reflection. Keep the
    // diffuse asphalt below and the grazing-angle response of the water.
    let reflectance=.04+.96*fres;
    let body=max(vec3f(0.),col-env*sheen*(f0+fres*.55)*mirror*contact.r);
    // Break up the broad sky return where the water is disturbed.
    // The car and the road still share the same reflection ray.
    let offAxis=1.-ray.facing;
    let coat=reflectance+.12*offAxis*(1.-fres);
    col=mix(body,refl,mirror*coat);
    if(tails>0.){
      let red=vec3f(${RAIN_LED.r},${RAIN_LED.g},${RAIN_LED.b})*tails*reflectance;
      col+=red*mirror*clamp(.94+filmInfo.x*.97,.6,2.65);
    }
    // Project the nearest four working lamps below the local road plane.
    if(night>0. && light>0. && bay.w<1. && length(eye)<60. && dot(eye.xz,eye.xz)<3136.){
      // Measure both heights above the road's tangent plane, including
      // on a bank or a climb where the road rises above the camera.
      let plane=select(-sn,sn,sn.y>=0.);
      let h=dot(eye,plane);
      let rel=h*plane-eye;
      let dist=length(rel);
      let u=rel/max(.01,dist);
      let w=cross(u,plane);
      let m=transpose(mat4x4f(scene.beams[0],scene.beams[1],scene.beams[2],scene.beams[3]));
      let rack=transpose(mat4x4f(scene.bar[0],scene.bar[1],scene.bar[2],scene.bar[3]));
      let d=1./max(vec4f(.001),m[2]);
      let x=m[0]*d;
      let y=m[3]-scene.eye.y;
      let z=m[1]*d;
      // Resolve offsets in the reflection plane. The long dimension follows
      // the incidence plane as the road curves around the camera.
      let span=vec2f(dist,h)/max(.01,length(eye));
      let above=x*plane.x+y*plane.y+z*plane.z+2.*h;
      let along=x*u.x+y*u.y+z*u.z;
      let across=x*w.x+y*w.y+z*w.z;
      let range=max(vec4f(1.),along*span.x+above*span.y-length(eye));
      let transverse=rack[0]*w.x+rack[1]*w.z;
      let vertical=rack[0]*(plane.x*span.x-u.x*span.y)+rack[1]*(plane.z*span.x-u.z*span.y);
      let detail=select(vec2f(i.road.x*20.,i.uv.y*91.),p.xz*17.,family==7u);
      let grain=roadPave(detail)-.5;
      let micro=clamp(1.3-.44*filmInfo.x+.62*rough,.62,1.34);
      let blur=(.020*micro)*range;
      let width=.26+blur;
      let height=.34+4.6*blur;
      let dx=(across+grain*blur*3.4)/width;
      let dy=(above*span.x-along*span.y+grain*blur*2.4)/height;
      let sx=transverse/width;
      let sy=vertical/height;
      let centre=vec4f(1.)+dx*dx+dy*dy;
      let wing=centre+sx*sx+sy*sy;
      let delta=2.*(dx*sx+dy*sy);
      let core=1./(centre*centre);
      let l=1./(wing-delta);
      let rbar=1./(wing+delta);
      let shape=smoothstep(vec4f(.006),vec4f(.016),m[2])*smoothstep(vec4f(1.),vec4f(4.),along-dist);
      let aperture=rack[2]*shape/(width*height+.17);
      let warm=dot(core,aperture);
      let white=dot(l*l+rbar*rbar,aperture);
      let sparkle=clamp(.92+grain*3.2+(filmInfo.x-1.)*2.,.06,2.4);
      let flux=vec3f(1.,.42,.135)*warm+vec3f(1.,.649,.324)*white;
      col+=flux*(95.*reflectance*mirror*contact.a*sparkle*(1.-carRay.a)*light*(1.-bay.w)*(1.-smoothstep(25.,56.,dist)));
    }
  }
  if(night==0.){
    // Compacted road and kerb paint keep their measured colour in shade.
    if(k==5.||k==19.||k==20.){col-=diffuse*direct*vec3f(.10,.13,.15);}
    if(k==21.){col*=vec3f(.64,.62,.60);}
  }
  if(bay.w>0. && family!=1u){
    let coat=mix(f0,vec3f(1.),fres);
    col+=tunnelBars(p,r,rough,bay)*bay.w*coat*sheen*contact.r;
  }
  if(family==6u){
    // Offices mirror a continuous slice of sky, broken up by their mullions.
    let reflection=mix(vec3f(.03,.048,.072),env,smoothstep(-.28,.38,r.y));
    let reflectance=select(.04,.26,k==11.);
    col+=reflection*surface.glass*reflectance*(1.-night)+surface.emit;
  }
  if(k==45.){
    let tile=floor(uv.x/256.);
    if(pane){
      col+=mix(vec3f(.018,.029,.037),env,smoothstep(-.3,.36,r.y))*.16*(1.-night);
      if(tile==13.){col+=night*vec3f(1.,.54,.22)*clamp(i.color.g*10.,.21,1.);}
    }else if(night>0.){
      // Approximate the warm uplights at the base of each facade. Falloff
      // follows height above the local footing, even on an alpine circuit.
      let wall=p-obj.model[3].xyz;
      let pool=.5+.5*cos(.78*(dot(wall,obj.model[0].xyz)+dot(wall,obj.model[2].xyz)));
      let beam=pow(pool,3.)*(1.-smoothstep(0.,39.,abs(wall.y)))*max(0.,.83-n.y);
      col+=night*base*(vec3f(.076,.092,.14)+vec3f(.56,.31,.13)*beam);
    }
    if(tile==14.){col+=i.color*(.42+night*7.);}
  }
  // The distance panels have a translucent face and black numerals.
  // Keep the ink dark under the panel light, including through spray.
  if(k==39. && night>0.){col+=base*(.69+.13*uv.y);}
  col=throughAir(col,i.clip.xy/scene.film.xy,-v,length(eye));
  // Only the indirect fraction is darkened by contact shading. Direct
  // sunlight, floodlighting and luminous surfaces retain their intensity.
  let luma=vec3f(.2126,.7152,.0722);
  let share=saturate(dot(indirect,luma)/max(.00001,dot(col,luma)));
  var lit=1.-share;
  // Under the car, store the fraction of radiance lost to the occluder.
  // This is negative, distinct from positive direct light and car masks.
  // Direct light blocked by the wheel travels with the same shadow.
  if(contact.r<.998 || (night>0. && contact.a<.998)){
    let missing=dot(unshaded*(1.-contact.r)+diffuse*blockedLight,luma);
    let covered=missing/(.0009+dot(max(vec3f(0.),col),luma)+missing);
    lit=select(lit,-covered,covered>.004);
  }
  return vec4f(clamp(col,vec3f(0.),vec3f(40.)),select(obj.flags.x+lit,alpha,obj.color.a<1.||k==17.||k==8.));
}`;
  const module=device.createShaderModule({label:'S-25 scene',code:sceneCode(true)});
  const opaque=device.createShaderModule({label:'S-25 opaque',code:sceneCode(false)});
  const frame=new Float32Array(640+8*BANK_BINS+8*40+8+16),draws=new Float32Array(128*8192);
  // The 48 matrix slots hold the eight suspension rigs (chassis and five
  // joints each). Wheel draws use the first 16. Pad the last small binding.
  const placeShadows=packFootprints(frame);
  const bar=frame.subarray(-20,-4);
  const lightCars=trackLamps(frame,636+8*BANK_BINS);
  const batchFloats=896, guideKind=40;
  const sheet=nativeDecals();
  let ceiling;
  const haloOffset=frame.byteLength+4*ceilingFloats;
  const cameraBytes=haloOffset+haloData.byteLength+32; // integrateOpen owns the last two vec4s.
  const globals=device.createBindGroupLayout({entries:[
    {binding:0,visibility:3,buffer:{minBindingSize:cameraBytes}},
    {binding:1,visibility:2,texture:{viewDimension:'2d-array'}},{binding:2,visibility:2,sampler:{}},
    {binding:3,visibility:2,texture:{sampleType:'depth'}},{binding:4,visibility:2,sampler:{type:'comparison'}},
    {binding:5,visibility:2,texture:{}},{binding:6,visibility:2,texture:{}},{binding:7,visibility:2,buffer:{minBindingSize:sheet.byteLength}},
    {binding:8,visibility:2,texture:{}},{binding:9,visibility:2,sampler:{}},
    {binding:10,visibility:2,texture:{}},{binding:11,visibility:2,texture:{}},
    {binding:12,visibility:2,texture:{sampleType:'uint'}},{binding:13,visibility:2,texture:{}},
    {binding:14,visibility:2,texture:{}},
    ...[15,16,17].map(binding=>({binding,visibility:2,texture:{viewDimension:'3d'}})),
    {binding:18,visibility:2,sampler:{}},
    {binding:19,visibility:2,texture:{viewDimension:'2d-array'}},
    {binding:24,visibility:2,sampler:{type:'non-filtering'}}
  ]});
  const local=device.createBindGroupLayout({entries:[
    {binding:0,visibility:3,buffer:{hasDynamicOffset:true,minBindingSize:batchFloats*4}},
    {binding:1,visibility:2,texture:{}},{binding:2,visibility:2,texture:{}},{binding:3,visibility:2,sampler:{}}
  ]});
  const pipelineLayout=device.createPipelineLayout({bindGroupLayouts:[globals,local]});
  const skyReady=device.createRenderPipelineAsync({
    layout:device.createPipelineLayout({bindGroupLayouts:[globals]}),
    multisample:{count:4},vertex:{module,entryPoint:'full'},fragment:{module,entryPoint:'atmosphere',targets:[{format:'rgba16float'}]},
    depthStencil:{format:'depth32float',depthWriteEnabled:false,depthCompare:'greater-equal'}
  });
  const roadReady=bakeNativeRoad(device,module);
  const pavingSampler=device.createSampler({addressModeU:'repeat',addressModeV:'repeat',magFilter:'linear',minFilter:'linear'});
  const wearReady=createCourseWear(device,module,roadReady,pavingSampler);
  const tyreWater=tyrePassages(device.limits.maxTextureDimension2D);

  const sampler=device.createSampler({addressModeU:'repeat',addressModeV:'repeat',magFilter:'linear',minFilter:'linear',mipmapFilter:'linear',maxAnisotropy:8});
  const canopySampler=device.createSampler({magFilter:'linear',minFilter:'linear',mipmapFilter:'linear',maxAnisotropy:4});
  const depthClamp=device.createSampler();
  const compare=device.createSampler({compare:'less-equal',minFilter:'linear',magFilter:'linear'});
  const uniform=size=>device.createBuffer({size,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST});
  const frameBuffer=uniform(cameraBytes), drawBuffer=uniform(draws.byteLength+4*batchFloats);
  const air=createNativeAir(device,module,frameBuffer,compare,canopySampler,sampler);
  const postReady=createNativePost(device,format,createNativeWeather(device,'rgba16float',floodView,air.volume));
  const lightReady=createNativeSkylight(device,prepare,mapView,module,frameBuffer,sampler,air.volume);
  const mirrorReady=createNativeReflections(device,module,frameBuffer,classify);
  const rects=uniform(sheet.byteLength);
  device.queue.writeBuffer(rects,0,sheet);
  const target=(w,h,format='rgba16float',sampleCount=1)=>device.createTexture({size:[w,h],format,sampleCount,usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.TEXTURE_BINDING});
  const emptyDepth=target(1,1,'r32uint').createView();

  const dummy=target(1,1,'depth32float').createView();
  const bind=(layout,items,extra=[])=>device.createBindGroup({layout,entries:items.map((resource,binding)=>({resource,binding})).concat(extra)});
  // The cockpit uses the ground distance slot for a local solar map.
  // Max blending keeps the nearest surface without another depth buffer.
  const gripMap=target(Pod.gripSize,Pod.gripSize,'r16float').createView();
  const gripMatrix=uniform(64),rimMatrix=uniform(64),gripTransform=new Float32Array(16);
  const rimCaster=new THREE.Mesh(Pod.surround);
  const gripModule=device.createShaderModule({code:`
    @group(0) @binding(0) var<uniform> wheelView:mat4x4f;
    struct Solar { @builtin(position) clip:vec4f, @location(0) height:f32 }
    @vertex fn vs(@location(0) pos:vec3f)->Solar {
      let q=(wheelView*vec4f(pos,0.)).xyz/${Pod.gripSpan};
      // Distant mirrors can exceed the clip depth of the wheel.
      return Solar(vec4f(q.x*2.,-q.y*2.,.5,1.),.5+q.z);
    }
    @fragment fn fs(@location(0) height:f32)->@location(0) f32 {return height;}`});
  const maximum={operation:'max',srcFactor:'one',dstFactor:'one'};
  const gripReady=device.createRenderPipelineAsync({
    layout:'auto',vertex:{module:gripModule,entryPoint:'vs',buffers:[
      {arrayStride:12,attributes:[{format:'float32x3',offset:0,shaderLocation:0}]}]},
    fragment:{module:gripModule,entryPoint:'fs',targets:[
      {format:'r16float',blend:{color:maximum,alpha:maximum}}]}
  });
  const grassReady=createNativeGrass(device,module,globals,prepare,mapView,canopySampler);
  function drawGrip(encoder){
    Pod.wheelView.toArray(gripTransform);
    device.queue.writeBuffer(gripMatrix,0,gripTransform);
    device.queue.writeBuffer(rimMatrix,0,Pod.basis.toArray(gripTransform));
    const pass=encoder.beginRenderPass({label:'Wheel sunlight',colorAttachments:[
      {view:gripMap,loadOp:'clear',clearValue:[0,0,0,0],storeOp:'store'}]});
    pass.setPipeline(gripPipe);pass.setBindGroup(0,gripGroup);
    const state={vertices:[]};
    for(const mesh of [steering,...steering.userData.gripCasters])
      frameGeometry(mesh,rigidDepth,null,false,false,false,false,false).draw(pass,state);
    pass.setBindGroup(0,rimGroup);
    frameGeometry(rimCaster,rigidDepth,null,false,false,false,false,false).draw(pass,state);
    pass.end();
  }

  const materials=new WeakMap(),kinds=new WeakMap();
  const frustum=new THREE.Frustum(),vp=new THREE.Matrix4(),inv=new THREE.Matrix4(),light=new THREE.Matrix4();
  frustum.street=createNativeStreetView();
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
  const trapNames=[...names.slice(0,-1),'aGrav'];
  const wheels=['position','normal','uv','aShelter'],painted=[...wheels,{name:'skinIndex',location:9}];
  const rigidDepth=['position'],propDepth=['position',{name:'instanceMatrix',location:4}];
  const jointDepth=['position',{name:'skinIndex',location:9}];
  // Scene and shadow draws end together. The probes keep their own
  // geometry records because some of them span multiple frames.
  let used=0;
  const packets=[];
  function frameGeometry(o,attrs,range,cull,weld,box,flat,stage,card){
    const entry=stage?undefined:packets[used]??={};
    if(!stage)used++;
    // Upload static scenery in the same slices as its pipelines. The first
    // visible frame can reuse those buffers and the welded shadow indices.
    const planOnly=stage && !(stage.structures && !stage.rising && cull);
    return prepare(o,attrs,range,cull,weld,box,flat,planOnly,card,entry);
  }
  function shadowGeometry(o,mode,range,fixed,stage){
    if(o.geometry.isInstancedBufferGeometry || o.instanceColor && o.instanceColor.count<o.count)
      return frameGeometry(o,names,range,fixed,false,false,false,stage);
    const attrs=mode===1?propDepth:mode===2||mode===5?jointDepth:rigidDepth;
    return frameGeometry(o,attrs,range,fixed,attrs!==jointDepth,false,false,stage);
  }
  const types={bird:28,shallows:29,water:30,hills:31,'lit-grass-scan':18,tarmac:5,lamp:7,built:10,tower:11,town:12,block:13,modern:14,fence:17,
    coastRock:32,roof:33,gravel:34,runoff:35,'lit-distance':39,'lit-landmark':45,'sprint-ghost':6,
    kerb:19,line:20,ads:21,concrete:22,solid:22,retain:22,iron:23,contact:24,steel:25,back:25,
    'lit-crowd':15,'lit-livery-paint':1,'visor-post':1,'visor-binocular':1,'lit-livery-carbon':2,'lit-wheel':3,'lit-helm-shell':4,
    'lit-helm-visor':26,'lit-helm-visor-irid':27};
  const bodyMaterial=k=>(k>=1&&k<=4)||k===26||k===27||k===41;
  function identify(){
    for(const [name,m] of Object.entries({...mats,...sceneryMats()})){
      if(m?.isMaterial && types[name]) kinds.set(m,types[name]);
    }
  }
  let color,previous,sunMap,cachedTrack=null,msColor,msDepth;
  // The two history textures trade roles. Reuse their views and bind groups.
  const views=new WeakMap(), bindings=new WeakMap();
  function viewOf(texture){
    let v=views.get(texture);
    if(!v){v=texture.createView();views.set(texture,v);}
    return v;
  }
  function globalsFor(shadow){
    const lights=floodView().banks, livery=mapView(track && LIVERY.u.value);
    const history=viewOf(previous), pano=mapView(sky.material.uniforms.uPano.value);
    const water=mapView(tyreWater(track,WATER.on.value?WATER.tex.value:null));
    const distance=mapView(GROUND.tDist.value),wear=courseWear(track);
    let cached=bindings.get(history);
    if(!cached || cached.shadow!==shadow || cached.lights!==lights || cached.livery!==livery || cached.pano!==pano || cached.water!==water || cached.lastDepth!==lastDepth || cached.lastGlow!==lastGlow || cached.wear!==wear || cached.distance!==distance || cached.sky!==skylight.views){
      const make=(z,marks=livery,surface=paving,base=distance)=>bind(globals,[{buffer:frameBuffer},lights,sampler,z,compare,history,marks,{buffer:rects},surface,pavingSampler,pano,water,lastDepth,base,surroundings.view,...skylight.views],[{binding:24,resource:depthClamp}]);
      cached={shadow,lights,livery,pano,water,lastDepth,lastGlow,distance,wear,road:make(shadow,roadSheet,paving,wear),sky:skylight.views,main:make(shadow,roadSheet),cockpit:make(shadow,roadSheet,paving,gripMap),paint:make(shadow,livery,lastGlow),wheel:make(shadow,roadSheet,lastGlow),depth:make(dummy)};
      bindings.set(history,cached);
    }
    return cached;
  }
  const cars=new WeakMap();
  function classify(m){

    if(m.userData.suit)return 43;
    if(m.userData.cockpit)return 44;
    if(m.emissiveMap)return 37;
    if(!kinds.has(m)){
      const key=m.customProgramCacheKey();
      kinds.set(m,types[key]|| (key.startsWith('imp-')?16:m.transparent?8:m.isMeshBasicMaterial?6:0));
    }
    return kinds.get(m);
  }
  const layoutIds=new WeakMap(), layouts=new Map(), required=new Set();
  const {ready:pipelines,pending:compiling,compile}=nativePrograms(device);
  const chaseQueue=new Map(),chaseOffset=2**32;
  let chase=false;
  function drawPipeline(g,mode,side,transformMode,family=0,materialKind=0,mapped=false,stage,front=false){
    const single=front && !stage && chase;
    let id=layoutIds.get(g.layouts);
    if(!id){
      const signature=JSON.stringify(g.layouts);
      if(!layouts.has(signature))layouts.set(signature,layouts.size+1);
      id=layouts.get(signature);
      layoutIds.set(g.layouts,id);
    }
    // Lighting and water change together for the whole frame. Keep their
    // values in the view buffer so race setup can reuse the same programs.
    let key=(id<<20)|(+g.fixture<<19)|(+g.faces<<18)|(materialKind<<12)|(+mapped<<11)|(transformMode<<8)|(mode<<6)|(side<<4)|family;
    if(single)key+=chaseOffset;
    if(pipelines.has(key))return pipelines.get(key);
    // Re-requesting a pending layout synchronously blocks every frame
    // behind it. Only the road and cars must be present on their first draw.
    if(stage===opening || stage?.car || materialKind===guideKind)required.add(key);
    if(stage?.structures && mode===0 && transformMode===1)stage.structures.add(key);
    if(compiling.has(key) && (stage || !single && !required.has(key)))return;
    const cast=mode===2,tree=family===9,branch=family===10;
    // Wheel paint and markings use texture coordinates and world normals.
    const surface=materialKind===3 || (family!==1 && family!==2 && family!==6 && !branch && !(materialKind>=33 && materialKind<=35));
    const wheel=transformMode===4 && family===1 && materialKind===3;
    const team=transformMode>=4 && family===1 && materialKind!==3;
    const wood=family===13,loadingTree=family===3;
    const depthVS=tree?'canopyCaster':branch||loadingTree?'branchCaster':wood?'woodCaster':
      transformMode===1?'propCaster':transformMode===2||transformMode===5?'jointCaster':'caster';
    const vs=cast?depthVS:g.fixture?'fixtureVS':tree?'canopyVS':team?'racingVS':wheel?'wheelVS':surface?'surfaceVS':'vs';
    const vertexRole=materialKind===38?10:materialKind===33?9:materialKind===28?8:(g.faces?4:0)+(materialKind===16?1:branch?2:family===6&&transformMode===1?3:0);
    const desc={layout:pipelineLayout,vertex:{module,entryPoint:vs,buffers:g.layouts,constants:tree?{sunDepth:cast}:{transformMode,vertexRole,sunDepth:cast}},
      primitive:{cullMode:side===THREE.DoubleSide?'none':side===THREE.BackSide?'front':'back'},
      depthStencil:{format:'depth32float',depthWriteEnabled:mode!==1,depthCompare:cast?'less-equal':'greater-equal'}};
    const blend=mode===1?{color:{srcFactor:'src-alpha',dstFactor:'one-minus-src-alpha'},alpha:{srcFactor:'zero',dstFactor:'one'}}:undefined;
    desc.multisample={count:cast||single?1:4};
    if(!cast)desc.fragment={module:mode===0?opaque:module,entryPoint:g.fixture?'fixtureFS':tree?'canopyFS':team?'racingFS':wheel?'wheelFS':surface?'surfaceFS':'shade',constants:{family,materialKind,mapped},targets:[{format:'rgba16float',blend}]};
    else if(tree||branch||wood||loadingTree)desc.fragment={module,
      entryPoint:tree?'canopyDepth':loadingTree?'loadingTreeDepth':'branchDepth',targets:[]};
    if(family===11||family===12)crowd.configure(desc,cast,family===11);
    if(materialKind===guideKind){
      desc.vertex.entryPoint='guideVS';desc.vertex.constants={};
      desc.fragment.entryPoint='guideFS';desc.fragment.constants={};
    }
    // The grid can't see every wall around the first bend. Save the
    // Chase version of each layout as the circuit and cars load.
    if(front && !single && !pipelines.has(key+chaseOffset))
      chaseQueue.set(key+chaseOffset,{...desc,multisample:{count:1}});
    // A texture arriving during the reveal can add one more layout.
    return compile(key,desc,stage || (phase==='reveal' && !required.has(key)));
  }
  const visible=[],cutouts=[],transparent=[],casters=[];
  function queueMain(rec,side,transformMode,family,k,mapped,blend=false,stage){
    // Procedural leaves, cutout maps, tree cards, near branches, distant
    // spectators and balcony iron all test coverage. Solid fans do not.
    const masked=family===3 || family===4 || family===9 || family===10 || family===11 || k===23;
    const mode=blend?1:masked?3:0;
    // The car reuses the paving texture slot for filtered reflections.
    // This keeps all 16 sampled textures in the portable limit.
    rec.focus=transformMode>=4 || family===1 || family===2 || family===7 ||
      k===guideKind || k===39 || k===6 || k===7 || (k>=41 && k<=44);
    rec.lighting=k>=42&&k<=44?'cockpit':family===2?'road':family!==1?'main':k===3?'wheel':'paint';
    // Car finishes share a program, as do shallow and deep water.
    // writeMaterial keeps the actual kind in obj.surface.x for each draw.
    const kind=family===1 && k!==3 && k!==41?1:k===30?29:k;
    const front=mode===1 || (mode===0 && rec.focus);
    rec.pipe=drawPipeline(rec.g,mode,side,transformMode,family,kind,mapped,stage,front);
    if(stage)return;
    (blend?transparent:masked?cutouts:visible).push(rec);
  }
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
  const integrateWheel=wheelIntegrals();
  function packCar(o,range,m,k,info,depth,stage){
    const key=range||o.geometry,side=depth?shadowSide(m):m.side;
    const table=depth?carCasters:carParts;
    const skin=!!o.isSkinnedMesh,mode=skin?5:4;
    const team=!depth && bodyMaterial(k) && k!==3;
    let rec=table.get(key);
    if(!rec || rec.geometry!==o.geometry || rec.mode!==mode || rec.g.instances===(skin?8:16) || rec.side!==side ||
      !depth && (rec.k!==k || rec.motion!==info.motion || rec.receiveShadow!==o.receiveShadow || !sameFinish(rec.material,m,team))){
      if(!depth && (team || k===3) && !o.geometry.attributes.aShelter)bindCarShade(o.geometry);
      const g=depth?shadowGeometry(o,mode,range,false,stage):frameGeometry(o,team?painted:k===3&&!skin?wheels:names,range,false,false,false,false,stage);
      if(stage){
        if(depth)drawPipeline(g,2,side,mode,0,0,false,stage);
        else queueMain({g},side,mode,bodyMaterial(k)?1:m.alphaTest?4:0,k,!!m.map,false,stage);
        return;
      }
      if(!g.count)return;
      const offset=cursor;cursor+=skin||team?batchFloats:k===3?448:320;
      if(cursor>draws.length)throw Error('Native draw capacity exceeded');
      let color=m.map,relief=m.normalMap??m.bumpMap;
      if(k===3){
        if(m===carMats.tyre){
          color=integrateWheel(color);
          relief=integrateWheel(relief,true);
        }else if(m===carMats.sidewall){
          color=integrateWheel(color);
        }
      }
      const group=materialGroup(m,mapView(color),mapView(relief));
      rec={g,group,offset:4*offset,geometry:o.geometry,side,k,motion:info.motion,material:m,mode,receiveShadow:o.receiveShadow};
      g.instances=0;
      table.set(key,rec);
      writeMaterial(o,m,k,info,offset,0);
      if(depth){
        rec.shadow=drawPipeline(g,2,side,mode);
        casters.push(rec);
      }else{
        queueMain(rec,side,mode,bodyMaterial(k)?1:m.alphaTest?4:0,k,!!m.map);
      }
    }
    const j=rec.g.instances++,base=rec.offset/4;
    const at=base+32+(skin?96:16)*j;
    o.matrixWorld.toArray(draws,at);
    if(skin)writeJoints(o,at+16);
    if(!depth && k===3){
      // Spin the rubber under the light. The metal rim still turns in
      // the shutter pass. Filtering the sidewall there too smears it twice.
      const rubber=m===carMats.tyre || m===carMats.sidewall;
      if(rubber){
        draws[base+28]=12;
        o.parent.matrixWorld.toArray(draws,at);
      }
      draws[base+384+j]=info.owner.index;
      draws[base+400+j]=info.grit || 0;
      draws[base+352+j]=info.phase;
      draws[base+368+j]=info.metres;
      const start=base+288+4*j;
      draws[start]=info.x;draws[start+1]=info.y;draws[start+2]=info.z;
      draws[start+3]=rubber?info.turn:0;
    }
    if(team){
      const livery=base+800+4*j;
      // Carbon uses the same dark material across the field. Its trim varies by team.
      (k===2?info.paint:m.color||white).toArray(draws,livery);
      draws[livery+3]=info.team;
      draws[base+864+j]=info.owner.index;
      draws[base+880+j]=info.owner.soil || 0;
      if(k===41 && !j){
        // The glass has no joints. Reuse the free matrices for the field
        // colours and the next 56 m of circuit in each rearward view.
        draws.fill(0,base+288,base+320);
        for(let id=0;id<(race?.cars.length||0);id++){
          const c=race.cars[id],mesh=c===car?carMesh:c.mesh;
          if(!mesh?.visible)continue;
          cars.get(mesh).paint.toArray(draws,base+288+4*id);
          draws[base+291+4*id]=1;
          const direction=Math.cos(c.h)*track.TX[c.idx]+Math.sin(c.h)*track.TZ[c.idx]<0?-1:1;
          for(let s=0;s<8;s++){
            const n=(c.idx-direction*Math.round(s*8/track.ds)+track.M)%track.M;
            const at=base+320+32*id+s*4;
            draws[at]=track.X[n];draws[at+1]=track.Z[n];draws[at+2]=track.E[n]+ROAD_Y;
          }
        }
      }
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
    // Wheels and wings cast via separate proxy meshes. Their visible
    // materials must still receive the pit roof, other cars and the sun.
    const receive=o.receiveShadow||!!carInfo;
    draws[offset+20]=k; draws[offset+21]=m.roughness??.8; draws[offset+22]=m.metalness||0;
    draws[offset+23]=k===35?RUNOFF.blue:carInfo?.team??10;
    const map=m.map;
    draws[offset+24]=map?.repeat?.x??1; draws[offset+25]=map?.repeat?.y??1;
    draws[offset+26]=map?.offset?.x??0; draws[offset+27]=map?.offset?.y??0;
    draws[offset+28]=carInfo?.motion||0; draws[offset+29]=m.alphaTest||0;
    draws[offset+30]=+receive; draws[offset+31]=scan;
  }
  function collect(o,stage){
    if(!o.isMesh || o===sky || !o.geometry.attributes.position || o===GRASS.mesh || (!stage && o.count===0))return;
    const main=o.layers.test(cam.layers)&&(stage||!o.frustumCulled||o.intersectsFrustum(frustum));
    const cast=o.castShadow && (stage||o.intersectsFrustum(lightBox));
    if(!main && !cast)return;
    const carInfo=stage?stage.car:cars.get(o);
    const identity=!stage?.rising && o.matrixWorld.equals(tileIdentity);
    const transformMode=o.isSkinnedMesh?2:o.isInstancedMesh?1:0;
    const sections=Array.isArray(o.material)?o.geometry.groups:null;
    const n=sections?sections.length:1;
    for(let i=0;i<n;i++){
      const range=sections?.[i],m=range?o.material[range.materialIndex]:o.material;
      if(!m?.visible)continue;
      const spectator=o.crowd?(o.geometry===scnMats.card?11:12):0;
      const k=o===lineMesh?guideKind:spectator?15:o.geometry.userData?.supporters?38:m.userData.glove?42:classify(m),scan=m.userData.scan;
      const hasScan=scan?.U.uScan.value;
      if(carInfo && (transformMode===0 || transformMode===2 && o.skeleton.bones.length===5) &&
          !o.geometry.isInstancedBufferGeometry && !m.transparent && !hasScan && (k===0 || k===6 || bodyMaterial(k))){
        if(cast)packCar(o,range,m,k,carInfo,true,stage);
        if(main)packCar(o,range,m,m===carMats.mirror?41:k===0 && m.metalness>0?36:k,carInfo,false,stage);
        continue;
      }
      const facade=(k===12||k===13)&&FAC_SCAN.uFacScan.value;
      const key=m.userData.want,atlas=k===16 && IMP_TEX[key];
      const tree=atlas && atlas.tImpA.value && atlas.tImpN.value && IMPOSTOR[key];
      const branch=o===NEAR.wood || o===NEAR.leaf;
      // The bounds below apply to static world-space data only. Billboards,
      // bones and moving objects can leave their source bounds.
      const fixed=(!o.isInstancedMesh||o.patches||branch) && !o.isSkinnedMesh &&
        !o.geometry.isInstancedBufferGeometry && k!==15 && k!==16 && k!==38 &&
        o!==lineMesh && identity;
      // Alpha-tested foliage and impostors retain their full UV inputs.
      // Trunks keep the same transition noise as the foliage.
      const wood=branch && !m.alphaTest && transformMode===1;
      const separate=cast && !spectator && k!==16 && (!branch||wood);
      const depth=separate?shadowGeometry(o,transformMode,range,fixed,stage):null;
      const front=main && fixed && o.patches && o.geometry===PROP.box && m.side===THREE.FrontSide &&
        !branch && !spectator && !tree && (!cast||!!depth);
      const flat=main && fixed && o.patches && !front && !m.transparent && !m.map && !m.alphaMap &&
        !hasScan && !m.alphaTest && (k===23 || k===25 || k===0);
      const attrs=k===guideKind?rigidDepth:spectator===12?crowd.names:(k===34||k===35)&&o.geometry.attributes.aGrav?trapNames:names;
      // The camera can reject a whole card only after enclosing every
      // orientation, gust and gesture. The shadow pass retains the source.
      const cardBounds=identity && (spectator===11?o.crowd:tree);
      const g=main||!depth?frameGeometry(o,attrs,range,fixed,false,!!front,flat,stage,cardBounds):depth;
      if(!stage && (!g.count || !g.instances))continue;
      const rec={g};
      if(main){
        // Keep the front of a fold in the depth buffer until the band starts fading.
        const blend=o===bandMesh ? m.opacity<1 : m.transparent||k===17;
        if(!stage && front && g.faces && k>=11 && k<=14 && !blend && !m.alphaTest && m.opacity===1)
          frustum.street.add(o);
        // Opaque city surfaces never enter the cutout pipeline, which can discard fragments.
        const family=spectator|| (tree?9:branch?10:bodyMaterial(k)?1:k===5?2:k===16?3:
          k>=11&&k<=14?6:k>=19&&k<=22?7:k===10||k===17?8:k===23||m.alphaTest?4:0);
        // An incoming scan already has a white fallback. Use the final pipeline
        // from the start so receiving the image never forces a second compile.
        queueMain(rec,m.side,transformMode,family,k,family!==6 && !!(scan||m.map),blend,stage);
      }
      const caster=depth && main?{g:depth}:rec;
      if(cast){
        caster.shadow=drawPipeline(caster.g,2,shadowSide(m),transformMode,spectator|| (tree?9:k===16?3:wood?13:branch?10:0),k===16||k===33?k:0,false,stage);
        if(!stage)casters.push(caster);
      }
      // Both the temporary tree above and its scanned crown can be visible
      // on the first lap. Their colour and shadow layouts share the same mesh.
      if(stage && atlas && !tree){
        if(main)queueMain(rec,m.side,transformMode,9,k,!!m.map,m.transparent,stage);
        if(cast)drawPipeline(caster.g,2,shadowSide(m),transformMode,9,k,false,stage);
      }
      if(stage===opening || (stage && spectator===11))continue;
      const card=spectator===11?crowd.maps():null;
      const tex=card?.[0]??mapView(k===32?cliffScan.value:k===33?roofScan.value:k===18 && GROUND.uUrban.value>0?GROUND.tPlan.value:
        spectator===12?fanFaces.tFaces.value:tree?atlas.tImpA.value:facade?FAC_SCAN.tFacA.value:hasScan?scan.U.tDet.value:m.emissiveMap??m.map??m.alphaMap);
      const normal=card?.[1]??mapView(k===32?pineCrowns.value:tree?atlas.tImpN.value:facade?FAC_SCAN.tFacN.value:hasScan?scan.U.tNrm.value:m.normalMap??m.bumpMap);
      if(stage)continue;
      const group=materialGroup(m,tex,normal);
      rec.group=caster.group=group;
      rec.offset=caster.offset=4*cursor;
      const offset=cursor;cursor+=k===guideKind?640:m.userData.binocular?768:128;
      if(cursor>draws.length)throw Error('Native draw capacity exceeded');
      o.matrixWorld.toArray(draws,offset);
      if(k===guideKind){
        const {start,per,palette,cues,shape,count}=o.userData;
        if(count>96||per>96)throw Error('Braking guide exceeds its draw buffer');
        draws[offset+16]=start.value;draws[offset+17]=per;
        draws.set(palette,offset+20);
        // Each three-component cue occupies a full uniform row.
        for(let j=0,p=offset+32;j<cues.length;j+=3,p+=4){
          draws[p]=cues[j];draws[p+1]=cues[j+1];draws[p+2]=cues[j+2];
        }
        draws.set(shape,offset+32+96*4);
        continue;
      }
      writeMaterial(o,m,k,carInfo,offset,hasScan?scan.tile:facade?-1:0);
      // Only the rigid visor panel uses these otherwise idle joint slots.
      if(m.userData.binocular){
        draws[offset+31]=-2;
        draws.set(Pod.optics.rows,offset+32);
      }
      if(k===19 || k===20)draws[offset+32]=o.geometry.userData.roadSide||0;
      if(k===37){
        draws[offset+32]=m.emissiveIntensity;
        draws[offset+33]=reducedMotion?0:(replay?.t??race?.t??0);
      }
      const land=k===18 || (k>=29 && k<=31);
      if(land)writeNativeLand(draws,offset+32);
      if(spectator||tree||branch||land||k===28)draws[offset+80]=reducedMotion?0:(replay?.t??race?.t??worldTime.value);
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
    }
  }
  // Use the actual mesh ranges and material choices, without advancing
  // the camera, touching temporal history or submitting a hidden draw.
  surface.precompile=function*(group,car,venue){
    if(!device.createRenderPipelineAsync)return;
    if(venue)grass.precompile(venue);
    const meshes=[],scenery=group.userData.scenery;
    if(!car)identify();
    group.updateMatrixWorld();
    group.traverse(o=>{if(o.isMesh)meshes.push(o);});
    let mark=performance.now();
    const structures=scenery && new Set();
    const stage={car,structures},rising={...stage,rising:true};
    // The close trees download separately and can arrive after the venue.
    if(scenery)NEAR.ready.then(()=>{
      if(!NEAR.wood || surface.failure)return;
      collect(NEAR.wood,stage);
      collect(NEAR.leaf,stage);
    });
    // The first view of the stands uses distant spectators. The scene
    // still holds the close-up models while the band falls.
    const fan=meshes.find(o=>o.crowd && o.castShadow);
    if(fan){
      crowd.precompile();
      const card=Object.assign(Object.create(fan),{geometry:scnMats.card,material:fan.crowd.far});
      collect(card,stage);
    }
    for(const mesh of meshes){
      collect(mesh,stage);
      // Tiled scenery can use smaller vertex layouts once it stops moving.
      if(scenery && mesh.patches && mesh.isInstancedMesh && mesh.matrixWorld.equals(tileIdentity))
        collect(mesh,rising);
      if(performance.now()-mark>1){yield;mark=performance.now();}
    }
    // Reveal the solid parts together. A late cockpit or shadow should
    // never hold the buildings back, even if it belongs to this course.
    if(structures?.size){
      const data=group.userData;
      data.sceneryTime=null;
      Promise.all(Array.from(structures,key=>compiling.get(key))).then(()=>{
        if(data.sceneryTime===null)data.sceneryTime=0;
      });
    }
  };
  let cursor=0;
  const materialOffset=new Uint32Array(1);
  function renderList(pass,list,cast=false,common=null){
    let last, lighting='main';
    const state={vertices:[],index:null,format:null};
    for(const item of list){
      const pipe=cast?item.shadow:item.pipe;
      if(!pipe)continue;
      if(common && lighting!==item.lighting){
        lighting=item.lighting;
        pass.setBindGroup(0,common[lighting]);
      }
      if(last!==pipe){pass.setPipeline(pipe);last=pipe;}
      materialOffset[0]=item.offset;
      pass.setBindGroup(1,item.group,materialOffset,0,1);
      item.g.draw(pass,state,cast?lightBox:frustum);
    }
  }
  // A completion covers every earlier submission too. Never make a single
  // promise responsible for restarting the animation or noticing device loss.
  let completed=0, blocked=0, lastPoll=0, waitingFrame;
  function checkQueue(id) {
    device.queue.onSubmittedWorkDone().then(()=>{
      completed=Math.max(completed,id);
      if(waitingFrame && surface.frames-completed<3){
        const {ticket,draw}=waitingFrame;
        waitingFrame=null;
        if(phase==='racing' && !document.hidden && renderer===surface && !surface.failure){
          cancelAnimationFrame(ticket);
          draw(performance.now());
        }
      }
    },error=>{surface.failure ||= error.message||'Device lost';});
  }
  surface.canDraw=(now,ticket,draw)=>{
    // When the queue fills, the next refresh or a finished picture
    // can wake the race. The first one cancels the other.
    waitingFrame=null;
    if(surface.frames-completed<3){blocked=0;return true;}
    // Recheck the queue without submitting another draw. Count only visible
    // animation time, so returning to a background tab can't restart a drop.
    if(document.hidden){blocked=0;return false;}
    if(!blocked) checkQueue(surface.frames);
    if(phase==='racing' && ticket && draw)waitingFrame={ticket,draw};
    blocked+=Math.min(50,now-lastPoll);
    lastPoll=now;
    if(!race && renderPath==='auto' && blocked>1500) surface.failure='Graphics queue stopped responding';
    return false;
  };
  // A lens may follow another driver. Sample the street at the car
  // in focus and project it back into the wet road using its own motion.
  // The onboard and chase cameras always follow the player's car.
  function focusCar(){
    if(!race || !carMesh || !post.lens)return carMesh;
    let best=carMesh, d=carMesh.position.distanceToSquared(camLook);
    if(d<16)return best;
    for(const c of race.cars){
      if(c===car || !c.mesh?.visible)continue;
      const q=c.mesh.position.distanceToSquared(camLook);
      if(q<d){d=q; best=c.mesh;}
    }
    return best;
  }
  // Only the band and the hills can appear before the track is built.
  // Use the same layouts and draw keys as the first frame, without uploading
  // their changing vertex data or warming unrelated scenery during recovery.
  const opening={car:false};
  surface.prepareRoad=meshes=>{
    identify();
    for(const mesh of meshes)collect(mesh,opening);
  };
  if(startLand){
    collect(bandMesh,opening);
    collect(ground,opening);
    hillMesh.traverseVisible(o=>collect(o,opening));
  }
  const openingReady=Promise.all(compiling.values());
  let bindCarShade,roadSheet,crowd,grass;
  const models=Promise.all([contactReady,crowdReady,grassReady]).then(parts=>{
    [{attach:bindCarShade,ground:roadSheet},crowd,grass]=parts;
    // The driver and gate join the scene only on the grid. Either the
    // renderer or the driver's mesh can finish first on a slow connection.
    surface.prepareCockpit=()=>{
      if(!steering || camMode!=='Visor')return;
      const driver={car:true};
      steering.traverse(o=>collect(o,driver));
      collect(steering.userData.legs,driver);
    };
    surface.prepareGate=()=>{
      const gate={car:false};
      gateSign(5).traverse(o=>collect(o,gate));
    };
    surface.prepareCockpit();
    startLand?.();
  });
  // Draw the background once. The foreground uses the full scene grid,
  // even for a rival at the edge of the screen. Keep depth for occlusion.
  const backdrop=device.createShaderModule({label:'Chase scenery',code:`
@group(0) @binding(0) var image:texture_multisampled_2d<f32>;
@group(0) @binding(1) var depth:texture_depth_multisampled_2d;

struct ViewPoint {
  @builtin(position) p:vec4f,
  @location(0) uv:vec2f
}
@vertex fn tri(@builtin(vertex_index) n:u32)->ViewPoint{
  let uv=vec2f(f32((n<<1u)&2u),f32(n&2u));
  return ViewPoint(vec4f(uv*vec2f(2.,-2.)+vec2f(-1.,1.),0.,1.),uv);
}
struct Layer { @location(0) c:vec4f, @builtin(frag_depth) z:f32 }
@fragment fn fill(i:ViewPoint)->Layer{
  // Keep each subpixel's own light and depth. Averaging the four
  // colors here would spread a thin lamp across a dark building.
  let p=i.uv*vec2f(textureDimensions(image));
  let f=fract(p);
  let sample=select(0,1,f.x>=.5)+select(0,2,f.y>=.5);
  return Layer(textureLoad(image,vec2i(p),sample),textureLoad(depth,vec2i(p),sample));
}`});
  const layerReady=device.createRenderPipelineAsync({layout:'auto',label:'Chase scenery',
    vertex:{module:backdrop,entryPoint:'tri'},fragment:{module:backdrop,entryPoint:'fill',targets:[{format:'rgba16float'}]},
    depthStencil:{format:'depth32float',depthWriteEnabled:true,depthCompare:'always'}});
  const [skyPipeline,paving,courseWear,gripPipe,skylight,surroundings,finish,validation,layer]=await Promise.all([
    skyReady,roadReady,wearReady,gripReady,lightReady,mirrorReady,postReady,device.popErrorScope(),
    layerReady,openingReady,models,air.ready
  ]);
  if(validation)throw Error(validation.message);
  surface.skylight=skylight;
  let lastDepth=emptyDepth,lastGlow=paving,filmWidth=0,filmHeight=0;
  const gripGroup=bind(gripPipe.getBindGroupLayout(0),[{buffer:gripMatrix}]);
  const rimGroup=bind(gripPipe.getBindGroupLayout(0),[{buffer:rimMatrix}]);
  const nearby=[],land=[],lowSize=new Float32Array(2);
  let rim;
  function renderWorld(pass,list,common){
    pass.setBindGroup(0,common.main);
    renderList(pass,list,false,common);
    pass.setBindGroup(0,common.main);
    pass.setPipeline(skyPipeline);pass.draw(3);
    renderList(pass,cutouts);
    grass.draw(pass);
  }
  surface.draw=(sharp=false)=>{
    if(surface.failure)throw Error(surface.failure);
    if(phaseIs('flyin','countdown') && camMode==='Chase' && !reducedMotion && chaseQueue.size){
      for(const [key,desc] of chaseQueue)if(!pipelines.has(key))compile(key,desc,true);
      chaseQueue.clear();
    }
    // Keep drawing the grid while its Chase programs compile in the background.
    if (phase==='countdown' && compiling.size) sharp=false;
    chase=sharp;
    const w=post.rt.width,h=post.rt.height;
    const resized=color?.width!==w||color.height!==h;
    // A switch from replay close-up to chase can halve the canvas while
    // the MSAA targets stay the same size. Drop the old light pyramid
    // before the post pass reallocates and destroys its underlying image.
    const filmCut=canvas.width!==filmWidth || canvas.height!==filmHeight;
    if(filmCut){
      filmWidth=canvas.width;filmHeight=canvas.height;
      lastGlow=paving;
    }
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
      const team=LIVERY.index(c.drv?.color??track.color);
      const info={team,paint:LIVERY.team(team).uBase.value,motion:12,owner:{index:0}};
      m.traverse(x=>cars.set(x,info));
      for(const {wm} of m.userData.wheels)cars.set(wm,{...info,motion:60});
    }
    scene.updateMatrixWorld();cam.updateMatrixWorld();sun.target.updateMatrixWorld();
    if(race)lightCars(cars);
    for(const c of race?.cars||[]){
      const ud=(c===car?carMesh:c.mesh)?.userData;
      if(!ud)continue;
      cars.get(ud.body).owner.soil=c.soil;
      for(const {front,pivot,wm} of ud.wheels){
        const info=cars.get(wm);
        info.grit=c[PICKUP[(front?0:2)+(pivot.position.z>0?1:0)]];
        wheelStep(ud,front,pivot,wm,info,post.cut||post.taaReset||resized);
      }
    }
    sun.shadow.updateMatrices(sun);
    const sunSize=sun.shadow.mapSize.x;
    if(sunMap?.width!==sunSize){sunMap?.destroy();sunMap=target(sunSize,sunSize,'depth32float');}
    const sc=sun.shadow.camera;
    frame.set([sun.shadow.normalBias,sun.shadow.bias,sun.shadow.radius/sunSize,post.frame%64],144);
    const span=sc.far-sc.near, radius=sc.right;
    // Convert the projected normal into the change in shadow depth per texel.
    frame.set([2*radius*radius/(sunSize*span),.004/span,sunSize,1/sunSize],632);
    light.multiplyMatrices(sc.projectionMatrix,sc.matrixWorldInverse);
    const [jx,jy]=post.jit[post.frame%8],p=cam.projectionMatrix.elements;
    p[8]+=2*jx/w;p[9]+=2*jy/h;
    vp.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse);frustum.setFromProjectionMatrix(vp);
    frustum.street.begin(cam);
    lightBox.update(frustum,light,SUN_DIR,sun.shadow,sunSize);
    p[8]-=2*jx/w;p[9]-=2*jy/h;
    // Reproject into the exact sample grid that supplied history and depth.
    // Only velocity uses the previous unjittered camera in native-post.
    frame.copyWithin(200,0,16);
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
    const historyValid=!resized && !filmCut && !post.cut && !post.taaReset && cam.position.distanceToSquared(post.lastPos)<=64;
    FLOOD.u.uFloodWin.value.toArray(frame,56);frame.set([w,h,+historyValid,reducedMotion?0:(replay?.t??race?.t??worldTime.value)],60);
    frame.set([STREET_U.grid.value,STREET_U.city.value,STREET_U.on.value,COVER.value],64);frame.set(STREET_U.z.value,68);
    if (TOD.t.night && track?.roadLamps) {
      roadLamps(track,bar);
      frame.set(roadBeams.value,80);
      // Carry the actual rack orientation and spacing through to the
      // clearcoat. Tall poles overhang the road by one more metre.
      const heads=car && nearestLights(track.roadLamps,car);
      for(let i=0;i<3;i++){
        const lamp=heads?.[i], u=108+i*4, a=176+i*4;
        if(!lamp){frame[u+3]=0;continue;}
        const pitch=lamp[5]||0, tall=pitch===1.05;
        frame[u]=lamp[0];frame[u+1]=lamp[1];frame[u+2]=lamp[2];
        frame[u+3]=smooth(0,.14,1-lampDist[i]/Math.max(1,lampDist[3]));
        frame[a]=lamp[3];frame[a+1]=lamp[4];frame[a+2]=pitch;frame[a+3]=+tall;
      }
    }
    const u=sky.material.uniforms;
    frame[96]=u.uPanoK.value;
    frame[97]=u.uPanoU.value-u.uSunAz.value/(2*Math.PI);
    u.uPanoR.value.toArray(frame,98);
    u.uCloudTint.value.toArray(frame,100);
    frame[103]=u.uSlope.value;
    // Keep the layer anchored to the circuit as the camera climbs.
    frame[frame.length-4]=track?.gMid||0;
    HAZE.value.toArray(frame,104);
    frame[107]=(1+5*COVER.value)*(1+(1-.52*TOD.t.night)*(1.18+1.4*COVER.value*TOD.t.night))/(HAZE_D.value*TOD.t.mist);
    const subject=race && focusCar();
    const prior=subject===carMesh?post.carPrev:subject?.userData.prev;
    const reflect=WATER.on.value && subject && prior && historyValid;
    frame.set([WATER.v.value,WATER.on.value,+!!reflect,bodyWater.value],120);
    if(reflect){
      WATER.vp.value.fromArray(frame,200).multiply(prior).multiply(post.inv.copy(subject.userData.body.matrixWorld).invert()).toArray(frame,124);
      reflectionBounds(nativeCarBounds);
      frame.set(nativeCarBounds.side,172);
      roadRect.value.toArray(frame,140);
    }
    post.lastPos.copy(cam.position);
    visible.length=cutouts.length=transparent.length=casters.length=cursor=0;
    carParts.clear();carCasters.clear();joints.clear();
    used=0;
    scene.traverseVisible(collect);
    packets.length=used;
    surroundings.locate(frame,trackGroup,subject);
    const strip=floodView().strip;
    placeShadows();
    frame[195]=0;
    if(ceiling!==TUN.lamps){
      ceiling=TUN.lamps;
      if(ceiling)device.queue.writeBuffer(frameBuffer,frame.byteLength,ceilingRows(ceiling,TUN.n));
    }
    if(strip){
      frame.set(strip,188);
      frame.set([W/2+1.6,track?.ds??DS,0,TUN.n-1],192);
      TUN.u.uLamp.value.toArray(frame,196);
    }
    if(steering?.parent && steering.visible){
      Pod.projectHalo(steering.parent.matrixWorld,SUN_DIR,steering);
      Pod.sunView.toArray(haloData);
      haloData.set(Pod.haloLines,16);
      device.queue.writeBuffer(frameBuffer,haloOffset,haloData);
    }
    device.queue.writeBuffer(frameBuffer,0,frame);
    if(cursor)device.queue.writeBuffer(drawBuffer,0,draws,0,cursor);
    const setup=device.createCommandEncoder({label:'Shadows, air, probe'});
    const z=(view,depthClearValue)=>({view,depthLoadOp:'clear',depthClearValue,depthStoreOp:'store'});
    const view=viewOf(sunMap), common=globalsFor(view);
    if(steering?.parent && steering.visible && !TOD.t.night)drawGrip(setup);
    grass.update(setup);
    const shadows=setup.beginRenderPass({colorAttachments:[],depthStencilAttachment:z(view,1)});
    lightBox.restrict(shadows);
    shadows.setBindGroup(0,common.depth);renderList(shadows,casters,true);shadows.end();
    air.trace(setup,view,common.lights,common.pano);
    if(frame[171])surroundings.draw(setup);
    device.queue.submit([setup.finish()]);
    if(sharp){
      const rw=Math.ceil(w/2),rh=Math.ceil(h/2);
      if(!rim || resized){
        if(rim){rim.color.destroy();rim.depth.destroy();rim.front.destroy();}
        const color=target(rw,rh,'rgba16float',4),depth=target(rw,rh,'depth32float',4);
        rim={color,depth,front:target(w,h,'depth32float'),group:bind(layer.getBindGroupLayout(0),[viewOf(color),viewOf(depth)])};
      }
      // Only film dimensions differ between these draws. Restore them
      // before the road, vehicles and weather read the camera buffer.
      lowSize.set([rw,rh]);
      device.queue.writeBuffer(frameBuffer,60*4,lowSize);
      nearby.length=land.length=0;
      for(const item of visible)(item.focus?nearby:land).push(item);
      const outer=device.createCommandEncoder({label:'Scenery'});
      const side=outer.beginRenderPass({colorAttachments:[{view:viewOf(rim.color),loadOp:'clear',storeOp:'store'}],depthStencilAttachment:z(viewOf(rim.depth),0)});
      renderWorld(side,land,common);
      side.end();device.queue.submit([outer.finish()]);
      device.queue.writeBuffer(frameBuffer,60*4,frame,60,2);
    }else if(rim){
      rim.color.destroy();rim.depth.destroy();rim.front.destroy();rim=null;
    }
    const circuit=device.createCommandEncoder({label:'Circuit'});
    const hdr=viewOf(color),depthView=viewOf(msDepth);
    // Each scenery pixel keeps four color and depth samples. Its output
    // pixels each inherit one. The moving foreground gets its extra
    // samples from the camera's existing eight positions over time.
    const frontDepth=chase?viewOf(rim.front):null;
    const paint=chase?{view:hdr,loadOp:'clear',storeOp:'store'}:
      {view:viewOf(msColor),resolveTarget:hdr,loadOp:'clear',storeOp:'discard'};
    const pass=circuit.beginRenderPass({colorAttachments:[paint],depthStencilAttachment:z(frontDepth||depthView,0)});
    if(sharp){
      pass.setPipeline(layer);pass.setBindGroup(0,rim.group);pass.draw(3);
      pass.setBindGroup(0,common.main);renderList(pass,nearby,false,common);
    }else renderWorld(pass,visible,common);
    pass.setBindGroup(0,common.main);
    renderList(pass,transparent,false,common);pass.end();
    device.queue.submit([circuit.finish()]);
    const encoder=device.createCommandEncoder({label:'Film, weather'});
    const screen=ctx.getCurrentTexture().createView();
    ({depth:lastDepth,glow:lastGlow}=finish(encoder,hdr,depthView,screen,canvas.width,canvas.height,w,h,frontDepth,dummy));
    device.queue.submit([encoder.finish()]);
    [previous,color]=[color,previous];

    checkQueue(++surface.frames);
    post.frame++;
    surface.stats={visible:visible.length+cutouts.length,transparent:transparent.length,casters:casters.length,pipelines:pipelines.size};
  };
}
