// The six incident-light axes are stored separately so a bright street
// alongside a bridge cannot light the underside as if it were open sky.
const SKY_CUBE = `
fn irradiance(a:vec4f,b:vec4f,c:vec4f,n:vec3f,sunK:f32)->vec3f {
  let axis=select(vec3f(a.y,a.w,b.y),vec3f(a.x,a.z,b.x),n>vec3f(0.));
  let l=max(dot(c.rgb,vec3f(.2126,.7152,.0722)),1e-6);
  return c.rgb*(max(0.,dot(n*n,axis))/l*mix(1.,sunK,saturate(c.a/l)));
}`;

const NATIVE_SKYLIGHT = SKY_CUBE + `
@group(0) @binding(15) var skyA:texture_3d<f32>;
@group(0) @binding(16) var skyB:texture_3d<f32>;
@group(0) @binding(18) var skyClamp:sampler;
@group(0) @binding(19) var skyStreet:texture_2d_array<f32>;
fn sampleProbes(uv:vec2f,h:f32,n:vec3f,sunK:f32)->vec3f {
  // The first of sixteen samples sits at 1/32. Everything below
  // already clamps to it, including on banked roads and grass.
  if(h<=.03125) {
    // Select Y/Z before filtering. Each axis has the same interpolation
    // weights, so the unused opposite directions need no third read.
    let layer=select(0,1,n.y>0.)+select(0,2,n.z>0.);
    let axes=textureSampleLevel(skyStreet,skyClamp,uv,layer,0.);
    return irradiance(axes.xyzz,axes.wwww,textureSampleLevel(skyStreet,skyClamp,uv,4,0.),n,sunK);
  }
  // The two four-channel probe volumes occupy adjacent halves of one
  // texture. Keep the trilinear footprints on their own side of the seam.
  let z=clamp(h,.03125,.96875)*.5;
  return irradiance(textureSampleLevel(skyA,skyClamp,vec3f(uv,z),0.),
                    textureSampleLevel(skyB,skyClamp,vec3f(uv,h),0.),
                    textureSampleLevel(skyA,skyClamp,vec3f(uv,z+.5),0.),n,sunK);
}
fn sunAtDistance(p:vec3f)->f32 {
  let uv=(p.xz-scene.skyWin.xy)*scene.skyWin.zw;
  let edge=min(uv,1.-uv);
  let weight=smoothstep(0.,.025,min(edge.x,edge.y))*scene.skyGrid.w;
  if(weight==0.){return 1.;}
  let field=textureSampleLevel(skyStreet,skyClamp,uv,5,0.);
  let h=p.y-field.x;
  let ground=mix(field.y,field.z,smoothstep(1.,5.,h));
  let sun=mix(ground,field.w,smoothstep(5.,16.,h));
  return 1.-weight*(1.-smoothstep(16.,27.,h))*(1.-sun);
}
fn trackFill(p:vec3f,n:vec3f,open:vec3f)->vec4f {
  let g=scene.skyGrid;
  if(g.w<=0.){return vec4f(open,1.);}
  let q=p+n*vec3f(g.x,2.,g.x)*g.y;
  let uv=(q.xz-scene.skyWin.xy)*scene.skyWin.zw;
  let edge=min(uv,1.-uv);
  if(min(edge.x,edge.y)<=0.){return vec4f(open,1.);}
  // Every probe column clamps to its first centre below ground + 1 m.
  // Below the lowest such centre even the road needs no height lookup.
  var h=0.;
  if(q.y>scene.skyTint.w){h=(q.y-textureSampleLevel(skyStreet,skyClamp,uv,5,0.).r)/32.;}
  let weight=smoothstep(0.,.03,min(edge.x,edge.y))*(1.-smoothstep(.85,1.,h))*g.w;
  if(weight<=0.){return vec4f(open,1.);}
  let e=sampleProbes(uv,h,n,g.z)*.318309886;
  let y=vec3f(.2126,.7152,.0722);
  let full=select(scene.openNeg.xyz,scene.openPos.xyz,n>vec3f(0.));
  let visibility=saturate(dot(e,y)/max(.0001,dot(n*n,full)));
  return vec4f(mix(open,e,weight),mix(1.,visibility,weight));
}
// Average the original solid-angle patches over the same sky as the
// background. A workgroup integrates one column of skyPatches().
@group(0) @binding(21) var<storage,read> skyPatches:array<vec4f>;
@group(0) @binding(20) var<storage,read_write> skyRays:array<vec4f>;
var<workgroup> sums:array<vec4f,64>;
@compute @workgroup_size(64) fn integrateSky(@builtin(workgroup_id) id:vec3u,
                                           @builtin(local_invocation_index) lane:u32){
  let head=skyPatches[id.x];
  var sum=vec4f(0.);
  for(var j=lane+1u;j<=u32(head.x);j+=64u){
    let ray=skyPatches[id.x+j*arrayLength(&skyRays)];
    let a=(ray.xy-.5)*vec2f(6.283185307,3.141592654);
    let c=weatherSky(vec3f(cos(a.y)*cos(a.x),sin(a.y),cos(a.y)*sin(a.x)));
    sum+=vec4f(clamp(c,vec3f(0.),vec3f(40.)),1.)*ray.z;
  }
  sums[lane]=sum;
  workgroupBarrier();
  for(var stride=32u;stride>0u;stride>>=1u){
    if(lane<stride){sums[lane]+=sums[lane+stride];}
    workgroupBarrier();
  }
  if(lane==0u){
    skyRays[id.x]=vec4f(sums[0].rgb*scene.skyTint.xyz/max(.00001,sums[0].a),head.y);
  }
}
// Integrate the open environment on the same six axes as the local probes.
// Below the horizon the sky mesh contributes its haze, never a grass bounce.
@compute @workgroup_size(1) fn integrateOpen(){
  let count=arrayLength(&skyRays);
  let weight=4./f32(count); // solid angle divided by pi
  var up=vec3f(0.);
  var pos=vec3f(0.);
  var neg=vec3f(0.);
  for(var i=0u;i<count;i++){
    let h=1.-(f32(i)+.5)*weight*.5;
    let radius=sqrt(1.-h*h);
    let phi=2.399963*f32(i);
    let d=vec3f(radius*cos(phi),h,radius*sin(phi));
    var light=skyHorizon(d)*scene.skyTint.xyz;
    if(i<count/2u){
      let ray=skyRays[i];
      up+=ray.rgb*ray.a;
      light=ray.rgb;
    }
    let l=dot(light,vec3f(.2126,.7152,.0722))*weight;
    pos+=max(d,vec3f(0.))*l;
    neg+=max(-d,vec3f(0.))*l;
  }
  skyRays[count-3u]=vec4f(pos,0.);
  skyRays[count-2u]=vec4f(neg,0.);
  skyRays[count-1u]=vec4f(up,1.);
}`;

// The bake uses the game's meshes, including the graded road and every
// bridge deck. Four nearest planes per direction separate stacked surfaces.
const skyBakeCode = zFormat=>SKY_CUBE + NATIVE_TREE_VIEW + `
struct Photo {
  centre:vec4f, dir:vec4f, right:vec4f, down:vec4f,
  sun:vec4f, east:vec4f, south:vec4f, sunE:vec4f,
  win:vec4f, soil:vec4f, mode:vec4f
}
struct Material { model:mat4x4f, albedo:vec4f, scan:vec4f }
@group(0) @binding(22) var crown:texture_2d<f32>;
@group(0) @binding(0) var<uniform> photo:Photo;
@group(0) @binding(1) var<uniform> mat:Material;
@group(0) @binding(2) var prior:texture_2d<f32>;
// Specialize the opaque path. Only foliage needs alpha coverage.
override treeKind:u32=0u;
struct Sample {
  @builtin(position) clip:vec4f, @location(0) normal:vec3f,
  @location(1) @interpolate(flat) paint:f32,
  @location(2) uv:vec2f, @location(3) @interpolate(flat) tint:vec3f
}
@vertex fn project(@location(0) p:vec3f,@location(1) n:vec3f,
                   @location(2) a:vec4f,@location(3) b:vec4f,
                   @location(4) c:vec4f,@location(5) d:vec4f,
                   @location(6) tint:vec3f,@location(7) paint:vec3f)->Sample{
  let m=mat.model*mat4x4f(a,b,c,d);
  var rel=(m*vec4f(p,1.)).xyz-photo.centre.xyz;
  var uv=vec2f(0.);
  var leaf=vec3f(0.);
  if(treeKind>0u){
    // The sky and sun see the scanned crown from their own direction.
    // A lower-hemisphere view sees the same silhouette from behind.
    let axes=mat3x3f(normalize(m[0].xyz),normalize(m[1].xyz),normalize(m[2].xyz));
    let dir=photo.dir.xyz*select(-1.,1.,photo.dir.y>=0.);
    let d=transpose(axes)*dir;
    let aim=normalize(vec3f(d.x,max(.02,d.y),d.z));
    let toward=axes*aim;
    let right=treeRight(toward,axes[0]);
    let corner=right*p.x+cross(toward,right)*p.y;
    rel=m[3].xyz-photo.centre.xyz+length(m[1].xyz)*(axes[1]*mat.scan.y+corner*mat.scan.z);
    uv=p.xy+.5;
    leaf=vec3f(1.);
    if(treeKind==2u){
      let cell=round(treeCell(aim,mat.scan.x));
      let local=treeCorner(axes,cell,mat.scan.x,corner);
      uv=(cell+clamp(local,vec2f(.004),vec2f(.996)))/mat.scan.x;
      leaf=treeTint(axes[0].xz)*mat.albedo.rgb;
    }
  }
  let x=m[0].xyz;let y=m[1].xyz;let z=m[2].xyz;
  let normal=mat3x3f(x/max(dot(x,x),1e-10),y/max(dot(y,y),1e-10),z/max(dot(z,z),1e-10))*n;
  let centre=vec3f(dot(rel,photo.right.xyz),-dot(rel,photo.down.xyz),-dot(rel,photo.dir.xyz));
  let ndc=centre/photo.centre.w;
  // The material of every repeated building, kerb and guardrail can
  // be white. The coloured instance is what lights the next surface.
  let colourScale=tint*mix(vec3f(1.),paint,mat.albedo.w);
  let pigment=floor(saturate(mat.albedo.rgb*colourScale)*255.+.5);
  let colour=1.+dot(pigment,vec3f(1.,256.,65536.));
  return Sample(vec4f(ndc.xy,ndc.z*.5+.5,1.),normal,select(colour,-colour,dot(x,cross(y,z))<0.),uv,leaf);
}
// Signed 24-bit material colour and a two-component octahedral normal
// fit alongside the depth in one full-precision image.
fn fold(v:vec2f)->vec2f {
  return (1.-abs(v.yx))*select(vec2f(-1.),vec2f(1.),v>=vec2f(0.));
}
fn plane(s:Sample,front:bool)->vec4f{
  var m=select(s.normal,-s.normal,dot(s.normal,photo.dir.xyz)<0.);
  var paint=select(-s.paint,s.paint,front);
  if(treeKind>0u){
    var sample:vec4f;
    if(treeKind==2u){sample=textureSample(crown,linear,s.uv);}
    else{sample=treeSilhouette(s.uv);}
    // Coverage is fixed in light space across all four depth layers.
    // A distant branch can block part of a texel without sealing the
    // space around its leaves as if they were a solid building.
    let coverage=fract(52.9829189*fract(dot(s.clip.xy,vec2f(.06711056,.00583715))));
    if(sample.a<=coverage){discard;}
    m=photo.dir.xyz;
    let rgb=floor(saturate(sample.rgb*s.tint)*255.+.5);
    paint=-1.-dot(rgb,vec3f(1.,256.,65536.));
  }
  let n=m/max(dot(abs(m),vec3f(1.)),.000001);
  let depth=s.clip.z*(2.*photo.centre.w)+50.;
  return vec4f(depth,paint,select(fold(n.xz),n.xz,n.y>=0.));
}
@fragment fn first(s:Sample,@builtin(front_facing) front:bool)->@location(0) vec4f{
  return plane(s,front);
}
@fragment fn peel(s:Sample,@builtin(front_facing) front:bool)->@location(0) vec4f{
  let z=textureLoad(prior,vec2i(s.clip.xy),0).x;
  let t=plane(s,front);
  if(z<=0.||t.x<=z+.05){discard;}
  return t;
}

@group(0) @binding(3) var layer0:texture_2d<f32>;
@group(0) @binding(4) var layer1:texture_2d<f32>;
@group(0) @binding(5) var layer2:texture_2d<f32>;
@group(0) @binding(6) var layer3:texture_2d<f32>;
@group(0) @binding(7) var solar:texture_2d<f32>;
@group(0) @binding(8) var base:texture_2d<f32>;
@group(0) @binding(9) var linear:sampler;
@group(0) @binding(10) var incA:texture_3d<f32>;
@group(0) @binding(11) var incB:texture_3d<f32>;
@group(0) @binding(12) var incC:texture_3d<f32>;
@group(0) @binding(13) var<storage,read> rays:array<vec4f>;
// Same six half-float pairs as the three original additive targets.
struct Cube { a:vec4f, b:vec4f, c:vec4f }
struct Packed { x:vec2u, y:vec2u, z:vec2u }
@group(0) @binding(14) var<storage,read_write> partial:array<Packed>;
@group(0) @binding(15) var<storage,read_write> total:array<Packed>;
@group(0) @binding(16) var outA:texture_storage_3d<rgba16float,write>;
@group(0) @binding(17) var outB:texture_storage_3d<${zFormat},write>;
@group(0) @binding(18) var outC:texture_storage_3d<rgba16float,write>;
@group(0) @binding(19) var lastC:texture_3d<f32>;
@group(0) @binding(20) var street:texture_storage_2d_array<rgba16float,write>;
fn halfPair(c:vec4f)->vec2u{return vec2u(pack2x16float(c.xy),pack2x16float(c.zw));}
fn expand(c:vec2u)->vec4f{return vec4f(unpack2x16float(c.x),unpack2x16float(c.y));}
fn pack(c:Cube)->Packed{return Packed(halfPair(c.a),halfPair(c.b),halfPair(c.c));}
fn unpack(t:Packed)->Cube{return Cube(expand(t.x),expand(t.y),expand(t.z));}
fn add(a:Cube,b:Cube,k:f32)->Cube{return Cube(a.a+k*b.a,a.b+k*b.b,a.c+k*b.c);}
fn index(i:vec3u,grid:vec2u)->u32{return (i.z*grid.y+i.y)*grid.x+i.x;}
fn normal(t:vec4f)->vec3f{
  let y=1.-abs(t.z)-abs(t.w);
  let xz=select(fold(t.zw),t.zw,y>=0.);
  return normalize(vec3f(xz.x,y,xz.y));
}
fn ahead(t:vec4f,offset:vec3f,depth:f32,d:vec3f)->bool{
  return t.x>0. && dot(offset+d*(depth-t.x),normal(t))>.25;
}
fn terrain(uv:vec2f)->f32{return textureSampleLevel(base,linear,uv,0.).r;}
fn sunlight(p:vec3f)->f32{
  let q=p-photo.centre.xyz;
  let span=2.*photo.centre.w;
  let grid=f32(textureDimensions(solar).x);
  let xy=(.5+vec2f(dot(q,photo.east.xyz),dot(q,photo.south.xyz))/span)*grid;
  let s=floor(xy)+.5-xy;
  let v=textureLoad(solar,clamp(vec2i(xy),vec2i(0),vec2i(i32(grid)-1)),0);
  let off=(s.x*photo.east.xyz+s.y*photo.south.xyz)*(span/grid);
  return select(1.,0.,ahead(v,off,photo.centre.w+50.-dot(q,photo.sun.xyz),photo.sun.xyz));
}
fn previousBounce(p:vec3f,n:vec3f)->vec3f{
  let q=p+n*vec3f(photo.soil.w,2.,photo.soil.w)*photo.down.w;
  let uv=(q.xz-photo.win.xy)/photo.win.zw;
  if(any(uv<=vec2f(0.))||any(uv>=vec2f(1.))){
    if(photo.mode.x>1.){return vec3f(0.);}
    let up=rays[arrayLength(&rays)-1u].rgb;
    let ground=photo.soil.xyz*(up+photo.sunE.xyz*max(0.,photo.sun.y));
    return mix(ground,up,.5+.5*n.y);
  }
  let st=vec3f(uv,saturate((q.y-terrain(uv))/32.));
  return irradiance(textureSampleLevel(incA,linear,st,0.),textureSampleLevel(incB,linear,st,0.),
                    textureSampleLevel(incC,linear,st,0.),n,1.);
}
@compute @workgroup_size(8,8) fn gather(@builtin(global_invocation_id) id:vec3u){
  let grid=textureDimensions(base);
  if(any(id.xy>=grid)){return;}
  let uv=(vec2f(id.xy)+.5)/vec2f(grid);
  let height=(f32(id.z)+.5)*2.;
  let p=vec3f(photo.win.x+uv.x*photo.win.z,terrain(uv)+height,photo.win.y+uv.y*photo.win.w);
  let q=p-photo.centre.xyz;
  let d=photo.dir.xyz;
  let res=photo.right.w;
  let span=2.*photo.centre.w;
  let st=(.5+vec2f(dot(q,photo.right.xyz),dot(q,photo.down.xyz))/span)*res;
  let xy=clamp(vec2i(st),vec2i(0),vec2i(i32(res)-1));
  let ds=floor(st)+.5-st;
  let off=(photo.right.xyz*ds.x+photo.down.xyz*ds.y)*(span/res);
  let depth=photo.centre.w+50.-dot(q,d);
  let bounce=photo.mode.x;
  let t=textureLoad(layer0,xy,0);
  var hit=vec4f(0.);
  if(ahead(t,off,depth,d)){
    if(bounce==0.){return;}
    hit=t;
    let a=textureLoad(layer1,xy,0);
    let b=textureLoad(layer2,xy,0);
    let c=textureLoad(layer3,xy,0);
    if(ahead(a,off,depth,d)){hit=a;}
    if(ahead(b,off,depth,d)){hit=b;}
    if(ahead(c,off,depth,d)){hit=c;}
  }
  var L=vec3f(0.);
  var ls=vec3f(0.);
  var back=0.;
  if(bounce==0.){
    L=rays[u32(photo.mode.y)].rgb;
  }else{
    var h=vec3f(0.);
    var n=vec3f(0.,1.,0.);
    var alb=photo.soil.rgb;
    if(hit.x>0.){
      let planeN=normal(hit);
      let delta=depth-hit.x;
      let dn=dot(planeN,d);
      h=p+d*select(abs(delta),max(0.,dot(off+d*delta,planeN)/dn),abs(dn)>.05);
      n=select(planeN,-planeN,dn>0.);
      let code=abs(hit.y)-1.;
      let blue=floor(code/65536.);
      let rg=code-65536.*blue;
      let green=floor(rg/256.);
      alb=vec3f(rg-green*256.,green,blue)/255.;
      back=select(0.,1.,hit.y>0.);
    }else{
      if(d.y>=0.){return;}
      var dist=height/-d.y;
      for(var j=0;j<3;j++){
        let u=(p.xz+d.xz*dist-photo.win.xy)/photo.win.zw;
        dist=max(0.,(p.y-terrain(u))/-d.y);
      }
      h=p+d*dist;
    }
    if(bounce==1.){
      ls=alb*.318309886*photo.sunE.xyz*max(0.,dot(n,photo.sun.xyz))*sunlight(h+n*.3);
    }
    L=ls+alb*.318309886*previousBounce(h,n);
  }
  let y=vec3f(.2126,.7152,.0722);
  let l=dot(L,y);
  let a=max(d,vec3f(0.));let b=max(-d,vec3f(0.));
  let e=Cube(vec4f(a.x,b.x,a.y,b.y)*l,vec4f(a.z*l,b.z*l,back,0.),vec4f(L,dot(ls,y)));
  let i=index(id,grid);
  partial[i]=pack(add(unpack(partial[i]),e,photo.dir.w));
}
fn writeProbe(p:vec3u,v:Cube){
  textureStore(outA,p,v.a);
  textureStore(outB,p,v.b);
  textureStore(outC,p,v.c);
}
@compute @workgroup_size(8,8) fn classifyProbe(@builtin(global_invocation_id) id:vec3u){
  let grid=textureDimensions(base);
  if(any(id.xy>=grid)){return;}
  let j=index(id,grid);
  var v=unpack(partial[j]);
  if(v.b.z>5.65486678){
    var count=0.;
    var mean:Cube;
    for(var k=0u;k<6u;k++){
      var p=vec3i(id);
      p[k/2u]+=select(1,-1,(k&1u)!=0u);
      if(any(p<vec3i(0))||any(p>=vec3i(vec2i(grid),16))){continue;}
      let q=unpack(partial[index(vec3u(p),grid)]);
      if(q.b.z<=5.65486678){
        mean=add(mean,q,1.);
        count+=1.;
      }
    }
    if(count>0.){var zero:Cube;v=add(zero,mean,1./count);}
  }
  writeProbe(id,v);
  total[j]=pack(add(unpack(total[j]),v,1.));
}
// The last two bounces estimate the remaining diffuse energy. The cap
// prevents a small isolated bright sample from feeding back indefinitely.
@compute @workgroup_size(8,8) fn finishProbe(@builtin(global_invocation_id) id:vec3u){
  let grid=textureDimensions(base);
  if(any(id.xy>=grid)){return;}
  let p=vec3i(id)+vec3i(0,0,i32(photo.mode.z));
  let y=vec3f(.2126,.7152,.0722);
  var a=0.;var b=0.;
  for(var z=-1;z<=1;z++){for(var v=-1;v<=1;v++){for(var x=-1;x<=1;x++){
    let q=clamp(p+vec3i(x,v,z),vec3i(0),vec3i(vec2i(grid)-1,15));
    a+=dot(textureLoad(incC,q,0).rgb,y);
    b+=dot(textureLoad(lastC,q,0).rgb,y);
  }}}
  let r=clamp(a/max(b,1e-6),0.,.5);
  let tail=Cube(textureLoad(incA,p,0),textureLoad(incB,p,0),textureLoad(incC,p,0));
  let s=unpack(total[index(vec3u(p),grid)]);
  let v=add(s,tail,r/(1.-r));
  textureStore(outA,p,v.a);
  textureStore(outB,p,v.b);
  textureStore(outA,p+vec3i(0,0,16),v.c);
  if(p.z==0){
    textureStore(street,p.xy,0,vec4f(v.a.xyw,v.b.y));
    textureStore(street,p.xy,1,vec4f(v.a.xyz,v.b.y));
    textureStore(street,p.xy,2,vec4f(v.a.xyw,v.b.x));
    textureStore(street,p.xy,3,vec4f(v.a.xyz,v.b.x));
    textureStore(street,p.xy,4,v.c);
    // Height uses the same ground coordinates. Share the array so the
    // car can bind its surroundings even on a 16-texture device.
    let h=textureLoad(base,p.xy,0).x;
    let q=photo.win.xy+(vec2f(p.xy)+.5)*photo.soil.w;
    let low=sunlight(vec3f(q.x,h+1.,q.y));
    let mid=sunlight(vec3f(q.x,h+5.,q.y));
    let high=sunlight(vec3f(q.x,h+16.,q.y));
    textureStore(street,p.xy,5,vec4f(h,low,mid,high));
  }
}`;


async function createNativeSkylight(device,prepare,mapView,sceneModule,frameBuffer,wrap,air){
  // The classification flag belongs to the running sum. Only the two
  // Z-axis brightnesses are read back from the filtered volume.
  const zFormat=device.features.has('texture-formats-tier1')?'rg16float':'rgba16float';
  const shader=device.createShaderModule({label:'Track sky probes',code:skyBakeCode(zFormat)});
  const compute=(entryPoint,module=shader)=>device.createComputePipelineAsync({
    label:entryPoint,layout:'auto',compute:{module,entryPoint}
  });
  const [skyPass,openPass,gather,classify,finish]=await Promise.all([
    compute('integrateSky',sceneModule),compute('integrateOpen',sceneModule),
    compute('gather'),compute('classifyProbe'),compute('finishProbe')
  ]);
  const clamp=device.createSampler({minFilter:'linear',magFilter:'linear',mipmapFilter:'linear'});
  const sample=GPUTextureUsage.TEXTURE_BINDING;
  const cubeStub=device.createTexture({size:[1,1,1],dimension:'3d',format:'rgba16float',usage:sample}).createView();
  const streetStub=device.createTexture({size:[1,1,6],format:'rgba16float',usage:sample}).createView({dimension:'2d-array'});
  const empty=[cubeStub,cubeStub,air,clamp,streetStub];
  const api={bake,views:empty,first:-1e9};
  const modelLayout=device.createBindGroupLayout({entries:[
    {binding:0,visibility:3,buffer:{}},{binding:1,visibility:3,buffer:{hasDynamicOffset:true}},
    {binding:2,visibility:2,texture:{sampleType:'unfilterable-float'}},
    {binding:9,visibility:2,sampler:{}},{binding:22,visibility:2,texture:{}}
  ]});
  const layout=device.createPipelineLayout({bindGroupLayouts:[modelLayout]});
  const format='rgba32float',depthStencilFormat='depth32float';
  const streams=['position','normal','instanceMatrix','instanceColor','color'];
  const {ready:pipelines,pending:compiling,compile}=nativePrograms(device);
  function planePipeline(g,peel,scan,warm=false){
    const constants={treeKind:scan?2:scan===null?1:0};
    const key=constants.treeKind+':'+peel+JSON.stringify(g.layouts);
    if(pipelines.has(key))return pipelines.get(key);
    if(warm && compiling.has(key))return;
    const desc={
      label:peel?'Track depth peel':'Track depth',layout,
      vertex:{module:shader,constants,entryPoint:'project',buffers:g.layouts},
      fragment:{module:shader,constants,entryPoint:peel?'peel':'first',targets:[{format}]},
      depthStencil:{format:depthStencilFormat,depthWriteEnabled:true,depthCompare:'less-equal'}
    };
    return compile(key,desc,warm);
  }
  const bind=(pipeline,entries)=>device.createBindGroup({
    layout:pipeline.getBindGroupLayout(0),
    entries:Object.entries(entries).map(([k,resource])=>({binding:+k,resource}))
  });
  const submit=draw=>{
    const encoder=device.createCommandEncoder({label:'Track lighting'});
    draw(encoder);
    device.queue.submit([encoder.finish()]);
  };
  const run=(encoder,pipeline,group,x=1,y=1,z=1)=>{
    const pass=encoder.beginComputePass();
    pass.setPipeline(pipeline);
    pass.setBindGroup(0,group);
    pass.dispatchWorkgroups(x,y,z);
    pass.end();
  };
  function* bake(T){
    const start=performance.now(),U=SKYV.u,Q=SKYV.q,resources=new Set();
    const buffer=(size,usage,data)=>{
      const b=device.createBuffer({size,usage:usage|GPUBufferUsage.COPY_DST});
      resources.add(b);
      if(data)device.queue.writeBuffer(b,0,data);
      return {buffer:b};
    };
    const tex=(w,h,format,usage,layers=1,dimension=layers===1?'2d':'3d')=>{
      const t=device.createTexture({size:[w,h,layers],format,usage,dimension});
      resources.add(t);return {t,view:t.createView({dimension:dimension==='2d'&&layers>1?'2d-array':dimension})};
    };
    const free=t=>{resources.delete(t.t);t.t.destroy();};
    try {
      let x0=Infinity,x1=-Infinity,z0=Infinity,z1=-Infinity,y0=Infinity,y1=-Infinity;
      for(let i=0;i<T.M;i++){
        x0=Math.min(x0,T.X[i]);x1=Math.max(x1,T.X[i]);
        z0=Math.min(z0,T.Z[i]);z1=Math.max(z1,T.Z[i]);
        y0=Math.min(y0,T.E[i]);y1=Math.max(y1,T.E[i]);
      }
      x0-=90;z0-=90;x1+=90;z1+=90;
      const cell=Math.max(3,Math.ceil(Math.max(x1-x0,z1-z0)/(LOW?256:384)));
      const nx=Math.ceil((x1-x0)/cell),nz=Math.ceil((z1-z0)/cell);
      const X=Math.ceil(nx/8),Z=Math.ceil(nz/8),area=nx*nz;
      const R=Math.hypot(nx*cell,nz*cell,y1-y0+300)/2;
      const solid=[],flat=[],layers=new THREE.Layers();
      const ground=STREET_VENUES.includes(T.venue)?new THREE.Color(.13,.13,.13):new THREE.Color(0x9aa66a).multiplyScalar(1/2.9);
      visitStaticScene(o=>{
        if(o===NEAR.wood || o===NEAR.leaf)return;
        if(!o.isMesh||o.isSky||o.parent===hillMesh||o!==hillMesh&&!o.layers.test(layers)||
           [].concat(o.material).some(m=>m.transparent||!m.visible))return;
        const data=o.crowd?.bake??o.geometry;
        const g=data.isInstancedBufferGeometry&&!o.isInstancedMesh
          ? Object.assign(Object.create(data),{isInstancedBufferGeometry:false}) : data;
        if(!g.boundingBox)g.computeBoundingBox();
        const b=o.userData.bakeBounds||g.boundingBox;
        const floor=!o.isInstancedMesh&&b.max.y-b.min.y<1&&Math.min(b.max.x-b.min.x,b.max.z-b.min.z)>2*R;
        (floor?flat:solid).push({geometry:g,isInstancedMesh:o.isInstancedMesh,instanceMatrix:o.instanceMatrix,
          instanceColor:o.instanceColor,count:o.count,model:o.matrixWorld.clone(),material:o.material});
      });
      yield;
      const sunDirection=SUN_DIR.clone(),sunE=sun.color.clone().multiplyScalar(sun.intensity*(1-TOD.t.night));
      const dirs=(n,phi)=>Array.from({length:n},(_,i)=>{
        const y=1-(i+.5)*2/n,r=Math.sqrt(1-y*y),a=phi+i*2.399963;
        return new THREE.Vector3(r*Math.cos(a),y,r*Math.sin(a));
      });
      const primary=dirs(Q.dirs,0),secondary=dirs(Q.bdirs,1),later=dirs(Q.bdirs2,2);
      skyPatches(primary);
      const data=SKYV.unwrap.material.uniforms.tPatch.value.image.data;
      const patches=buffer(data.byteLength,GPUBufferUsage.STORAGE,data);
      const rays=buffer(Q.dirs*16,GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_SRC);
      const skyGroup=bind(skyPass,{0:{buffer:frameBuffer},2:wrap,10:mapView(sky.material.uniforms.uPano.value),21:patches,20:rays});
      submit(e=>{
        run(e,skyPass,skyGroup,Q.dirs/2);
        run(e,openPass,bind(openPass,{0:{buffer:frameBuffer},20:rays}));
        // The per-frame CPU upload leaves this 32-byte GPU-owned tail intact.
        e.copyBufferToBuffer(rays.buffer,(Q.dirs-3)*16,frameBuffer,frameBuffer.size-32,32);
      });
      let immediate=yield;
      yield* sampleMaterials(solid,flat,immediate);
      const heights=new Float32Array(area);
      for(let j=0;j<nz;j++){
        for(let i=0;i<nx;i++)heights[j*nx+i]=T.groundAt(x0+(i+.5)*cell,z0+(j+.5)*cell);
        if(j%32===31)yield;
      }
      const pad=Math.ceil(9/cell);
      for(let k=0;k<T.M;k++){
        const cx=Math.floor((T.X[k]-x0)/cell),cz=Math.floor((T.Z[k]-z0)/cell);
        for(let j=cz-pad;j<=cz+pad;j++)for(let i=cx-pad;i<=cx+pad;i++){
          const id=j*nx+i;
          heights[id]=Math.min(heights[id],T.E[k]-.2);
        }
      }
      let lowest=Infinity;
      for(const h of heights)lowest=Math.min(lowest,h);
      const base=tex(nx,nz,'r16float',sample|GPUTextureUsage.COPY_DST);
      device.queue.writeTexture({texture:base.t},Uint16Array.from(heights,THREE.DataUtils.toHalfFloat),
        {bytesPerRow:2*nx},[nx,nz]);
      yield;
      const photo=new Float32Array(44),camera=buffer(photo.byteLength,GPUBufferUsage.UNIFORM);
      photo.set([x0+nx*cell/2,(y0+y1)/2,z0+nz*cell/2,R]);
      photo.set([x0,z0,nx*cell,nz*cell],32);
      ground.toArray(photo,36);photo[39]=cell;photo[15]=U.uSkyOff.value;
      sunE.toArray(photo,28);
      const right=new THREE.Vector3(),down=new THREE.Vector3();
      function orient(d,res){
        right.set(0,1,0);
        if(Math.abs(d.y)>.99)right.set(1,0,0);
        right.cross(d).normalize();down.crossVectors(right,d);
        d.toArray(photo,4);right.toArray(photo,8);down.toArray(photo,12);photo[11]=res;
      }
      orient(sunDirection,Q.res);photo.copyWithin(16,4,16);
      const lists=[[],[]],colours=[];
      for(const [index,items] of [solid,flat].entries()){
        let mark=performance.now();
        for(const o of items){
          const multi=Array.isArray(o.material);
          for(const range of multi&&o.geometry.groups.length?o.geometry.groups:[null]){
            const g=prepare(o,streams,range);
            if(!g.count||!g.instances)continue;
            const m=multi?o.material[range?.materialIndex??0]:o.material;
            const block=new Float32Array(64);
            o.model.toArray(block);
            block.set(albedoOf(m),16);
            block[19]=+!!m.vertexColors;
            const key=m.userData.want,tree=IMPOSTOR[key],atlas=IMP_TEX[key];
            const scan=tree && (atlas.tImpN.value?atlas.tImpA.value:null);
            if(tree){
              block.set(tree.tint,16);
              block.set(scan?[tree.N,tree.ctr[1]/tree.h,2*tree.R/tree.h]:[1,.5,1.07],20);
            }
            if(!immediate){
              planePipeline(g,false,scan,true);
              if(!index)planePipeline(g,true,scan,true);
            }
            lists[index].push({g,offset:colours.length*256,scan});
            colours.push(block);
          }
          if(performance.now()-mark>1.25){yield;mark=performance.now();}
        }
      }
      const paint=new Float32Array(Math.max(1,colours.length)*64);
      colours.forEach((c,i)=>paint.set(c,i*64));
      const objects=buffer(paint.byteLength,GPUBufferUsage.UNIFORM,paint);
      const usage=sample|GPUTextureUsage.RENDER_ATTACHMENT;
      const solar=tex(Q.res,Q.res,format,usage),vis=tex(Q.res,Q.res,format,usage);
      const depth=n=>tex(n,n,depthStencilFormat,GPUTextureUsage.RENDER_ATTACHMENT|(GPUTextureUsage.TRANSIENT_ATTACHMENT??0));
      const fullZ=depth(Q.res),peelZ=depth(Q.bres);
      const peels=Array.from({length:4},()=>tex(Q.bres,Q.bres,format,usage));
      const record=(list,k)=>{
        const pass=device.createRenderBundleEncoder({colorFormats:[format],depthStencilFormat});
        const groups=new Map();
        const state={vertices:[],index:null,format:null};
        let last;
        for(const {g,offset,scan} of list){
          let group=groups.get(scan);
          if(!group){
            group=device.createBindGroup({layout:modelLayout,entries:[
              {binding:0,resource:camera},{binding:1,resource:{...objects,size:96}},
              {binding:2,resource:peels[k?k-1:3].view},{binding:9,resource:clamp},
              {binding:22,resource:mapView(scan)}
            ]});
            groups.set(scan,group);
          }
          const pipe=planePipeline(g,k>0,scan);
          if(last!==pipe){pass.setPipeline(pipe);last=pipe;}
          pass.setBindGroup(0,group,[offset]);
          g.draw(pass,state);
        }
        return pass.finish();
      };
      // The lighting can wait for its programs while the band keeps moving.
      // A device restore or an explicit inspection drains the bake in one call.
      while(compiling.size && !immediate)immediate=yield;
      const bundles=[];
      for(let k=0;k<4;k++){bundles.push(record(lists[0],k));yield;}
      const groundBundle=record(lists[1],0);
      const shoot=(encoder,targets,res)=>{
        for(let k=0;k<targets.length;k++){
          const all=targets.length===1;
          const pass=encoder.beginRenderPass({colorAttachments:[{
            view:targets[k].view,loadOp:'clear',storeOp:'store'
          }],depthStencilAttachment:{view:(all?fullZ:peelZ).view,depthLoadOp:'clear',depthClearValue:1,depthStoreOp:'discard'}});
          pass.setViewport(0,0,res,res,0,1);
          pass.executeBundles(all?[bundles[0],groundBundle]:[bundles[k]]);
          pass.end();
        }
      };
      device.queue.writeBuffer(camera.buffer,0,photo);
      submit(e=>shoot(e,[solar],Q.res));
      yield;
      const volume=()=>['rgba16float',zFormat,'rgba16float'].map(f=>tex(nx,nz,f,sample|GPUTextureUsage.STORAGE_BINDING,16));
      const partial=buffer(area*16*24,GPUBufferUsage.STORAGE);
      const total=buffer(area*16*24,GPUBufferUsage.STORAGE);
      let previous=volume(),light=volume();
      const read=v=>({10:v[0].view,11:v[1].view,12:v[2].view});
      const write=v=>({16:v[0].view,17:v[1].view,18:v[2].view});
      for(let bounce=0;bounce<=Q.bounces;bounce++){
        const ds=bounce===0?primary:bounce===1?secondary:later;
        const res=bounce===0?Q.res:bounce===1?Q.bres:Q.bres2;
        const targets=bounce?peels:[vis];
        const group=bind(gather,{0:camera,3:targets[0].view,4:peels[1].view,5:peels[2].view,6:peels[3].view,
          7:solar.view,8:base.view,9:clamp,...read(previous),13:rays,14:partial});
        photo[40]=bounce;photo[7]=4*Math.PI/ds.length;
        for(let i=0;i<(bounce?ds.length:ds.length/2);i++){
          orient(ds[i],res);photo[41]=i;
          device.queue.writeBuffer(camera.buffer,0,photo);
          submit(e=>{
            if(i===0)e.clearBuffer(partial.buffer);
            shoot(e,targets,res);
            run(e,gather,group,X,Z,16);
          });
          yield;
        }
        const probes=bind(classify,{8:base.view,14:partial,15:total,...write(light)});
        submit(e=>run(e,classify,probes,X,Z,16));
        if(!bounce){free(vis);free(fullZ);}
        [previous,light]=[light,previous];
        yield;
      }
      for(const t of [...peels,peelZ,light[0],light[1]])free(t);
      const out=[tex(nx,nz,'rgba16float',sample|GPUTextureUsage.STORAGE_BINDING,32),
                 tex(nx,nz,zFormat,sample|GPUTextureUsage.STORAGE_BINDING,16)];
      const street=tex(nx,nz,'rgba16float',sample|GPUTextureUsage.STORAGE_BINDING,6,'2d');
      const group=bind(finish,{0:camera,7:solar.view,8:base.view,...read(previous),15:total,16:out[0].view,17:out[1].view,19:light[2].view,20:street.view});
      for(let j=0;j<16;j+=2){
        photo[42]=j;
        device.queue.writeBuffer(camera.buffer,0,photo);
        submit(e=>run(e,finish,group,X,Z,2));
        yield;
      }
      const saved=[...out,street];
      for(const t of saved)resources.delete(t.t);
      api.first=THREE.DataUtils.fromHalfFloat(THREE.DataUtils.toHalfFloat(lowest))+.999;
      api.views=[...out.map(t=>t.view),air,clamp,street.view];
      SKYV.rts=[{dispose(){
        api.views=empty;
        for(const t of saved)t.t.destroy();
      }}];
      U.uSkyWin.value.set(x0,z0,1/(nx*cell),1/(nz*cell));
      U.uSkyGrid.value.set(2,16,cell);
      SKYV.grid=[nx,nz,16,cell];SKYV.ms=performance.now()-start;
    } finally {
      for(const r of resources)r.destroy();
    }
  }
  return api;
}
