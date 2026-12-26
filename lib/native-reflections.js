// A view from the car in the four compass directions and straight up.
// Pack the five views side by side. Their edges share a small overscan
// so the glossy lobe can sample either side of a diagonal without a seam.
const NATIVE_REFLECTIONS = `
struct Surround {
  foot:vec4f, axes:vec4f, color:vec4f
}
struct MirrorPoint {
  @builtin(position) clip:vec4f,
  @location(0) world:vec3f, @location(1) local:vec3f,
  @location(2) @interpolate(flat) index:u32
}
@group(0) @binding(22) var<storage,read> surrounds:array<Surround>;
@group(0) @binding(14) var scenery:texture_2d<f32>;
fn mirrorFace(ray:vec3f,face:u32)->vec3f {
  switch face {
    case 0u:{return ray;}
    case 1u:{return vec3f(-ray.z,ray.y,ray.x);}
    case 2u:{return vec3f(-ray.x,ray.y,-ray.z);}
    case 3u:{return vec3f(ray.z,ray.y,-ray.x);}
    default:{return vec3f(ray.x,-ray.z,ray.y);}
  }
}
@vertex fn mirrorVS(@builtin(vertex_index) id:u32,@location(0) packed:u32)->MirrorPoint {
  let index=packed>>3u;
  let obj3=surrounds[index];
  let a=obj3.axes;
  let pos=vec3f(f32(id&1u)-.5,f32((id>>1u)&1u),f32(id>>2u)-.5);
  let h=pos.y*obj3.foot.w;
  let side=a.xy*pos.x+a.zw*pos.z;
  let world=obj3.foot.xyz+vec3f(side.x,h,side.y);
  let q=mirrorFace(world-scene.probe.xyz,packed&7u);
  let clip=vec4f(q.xy*.91,q.z-.25,q.z);
  return MirrorPoint(clip,world,pos,index);
}
`;
const NATIVE_MIRROR_CAPTURE=`
@fragment fn mirrorFS(i:MirrorPoint)->@location(0) vec4f {
  let item=surrounds[i.index];
  let key=item.color.w;
  let night=scene.sun.w;
  let delta=i.world-scene.probe.xyz;
  let dist=length(delta);
  let wall=key>=11. && key<=14.;
  let sun=scene.solar.rgb*scene.solar.w;
  let a=dpdx(i.world);
  let b=dpdy(i.world);
  let n=normalize(cross(b,a));
  let normal=n*select(1.,-1.,dot(n,delta)>0.);
  let daylight=vec3f(.32,.39,.53)+sun*max(dot(normal,scene.sun.xyz),0.);
  var result=item.color.rgb*mix(daylight,vec3f(.061,.07,.096),night);
  var fade=1.-smoothstep(65.,89.,dist);
  if(key==7.){
    // The light bar is much smaller than its pool on the asphalt.
    result=item.color.rgb*night;
    fade*=night;
  }else if(key==16.){
    let shape=(i.local-vec3f(0.,.5,0.))*2.;
    let cover=dot(shape,shape)-max(max(shape.x*shape.x,shape.z*shape.z),shape.y*shape.y);
    if(cover>.79+.41*cityHash(floor(i.world.xz*5.)+floor(i.world.y*5.))){discard;}
    result=vec3f(.04,.086,.031)*mix(daylight,vec3f(.14,.21,.18),night);
  }else if(wall){
    fade=1.-smoothstep(140.,190.,dist);
    if(abs(normal.y)<.8){
      let span=select(item.axes.xy,item.axes.zw,abs(i.local.x)>.4999);
      let xy=vec2f(dot(i.world.xz-item.foot.xz,vec2f(normal.z,-normal.x))+.5*length(span),i.world.y-item.foot.y);
      let bay=select(select(vec2f(3.,3.),vec2f(3.,3.6),key==13.),
                     select(vec2f(2.8,3.1),vec2f(1.5,3.8),key==11.),key<13.);
      let uv=xy/bay;
      let office=key==11.;
      let g=select(select(vec2f(.86,.60),vec2f(.44,.60),key==13.),
                   select(vec2f(.42,.56),vec2f(.94,.78),office),key<=12.);
      let fw=max(fwidth(uv),vec2f(.01));
      let pane=bayPulse(uv+.5*g-.5,g,fw);
      let glass=pane.x*pane.y;
      // The reflection sees the same rooms through the same bays as
      // the street camera. At distance, integrate unresolved windows.
      let origin=fract(sin(dot(item.foot.xz,vec2f(12.9898,78.233)))*43758.5453);
      let sd=round(origin*65536.)/65536.;
      let ray=delta/dist;
      let facing=saturate(-dot(ray,normal));
      let view=vec2f(dot(ray.xz,vec2f(normal.z,-normal.x)),ray.y);
      let width=select(bay,vec2f(6.,bay.y),office);
      let cell=(xy+view/max(.25,facing)*select(.25,.12,office))/width;
      let detail=1.-smoothstep(.15,.45,max(fw.x,fw.y));
      var room=select(vec3f(.15,.13,.11),vec3f(.3,.32,.34),office)*
               mix(vec3f(.62,.55,.48),vec3f(1.4,1.15,.8),night);
      if(glass*detail>0.){
        room=mix(room,roomLight(fract(cell)*width,width,view/max(.05,facing),floor(cell),sd,office,night,detail),detail);
      }
      let reflected=reflect(ray,normal);
      let sky=mix(vec3f(.03,.048,.072),skyHorizon(reflected),smoothstep(-.28,.38,reflected.y));
      let fresnel=mix(select(.04,.26,office),1.,fifth(1.-facing));
      result=mix(result,mix(room,sky,fresnel),glass);
    }
  }
  // RGB holds the reflected light. A zero alpha leaves a clear view of
  // the original panorama through gaps between buildings and trees.
  // The probe looks away from the lens. Its incoming ray crosses its
  // own column of air before the car reflects it back to the camera.
  let depth=dist*extinction()*hazeMean(scene.probe.y,i.world.y);
  let light=mix(skyHorizon(delta/dist),result,exp(-depth));
  return vec4f(light*fade,fade);
}
`;
const NATIVE_LOCAL_REFLECTION=`
fn localReflection(p:vec3f,r:vec3f,rough:f32,sky:vec3f)->vec3f {
  let shift=p-scene.probe.xyz;
  let weight=scene.probe.w*(1.-smoothstep(4.,26.,length(shift)))*(1.-smoothstep(.44,.91,rough))*smoothstep(-.73,-.14, r.y);
  if(weight<=0.){return sky;}
  // Move the ray origin across the curved surface. The city façades
  // mostly line the far sidewalk, while the floodlights are closer.
  let q=r+shift*mix(.037,.076,saturate(r.y));
  let side=select(select(2u,0u,q.z>0.),select(3u,1u,q.x>0.),abs(q.x)>abs(q.z));
  let face=select(side,4u,q.y>max(abs(q.x),abs(q.z)));
  let t=mirrorFace(q,face);
  let lod=min(4.,log2(1.+72.*rough*rough));
  // The last mip has eight texels per face. Keep the bilinear footprint
  // within its face even beside the last column of the packed image.
  let border=select(.045,.0625,lod>3.);
  let uv=clamp(.5+vec2f(.455,-.455)*t.xy/max(t.z,.001),vec2f(border),vec2f(1.-border));
  let sample=textureSampleLevel(scenery,linearWrap,vec2f((f32(face)+uv.x)*.2,uv.y),lod);
  return mix(sky,sample.rgb+sky*(1.-sample.a),weight);
}
// A screen-space ray cannot see a following car. For the tiny image in
// the wing mirror, intersect simplified solids in each car's own frame.
fn glassBox(p:vec3f,inv:vec3f,h:vec3f)->f32{
  let a=-p*inv;
  let b=h*abs(inv);
  let lo=a-b;
  let hi=a+b;
  let t=max(lo.x,max(lo.y,lo.z));
  return select(1e4,t,t>.02 && t<min(hi.x,min(hi.y,hi.z)));
}
fn glassAxle(q:vec3f,d:vec3f,zi:f32,axle:vec3f)->f32{
  // Both tyres share a cylindrical surface cut at four sidewalls.
  let p=q.xy-vec2f(axle.x,.36);
  let a=max(.000001,dot(d.xy,d.xy));
  let t=-dot(p,d.xy)/a;
  let closest=p+t*d.xy;
  let span=.36*.36-dot(closest,closest);
  if(span<=0.){return 1e4;}
  let halfChord=sqrt(span/a);
  let centre=(vec2f(-axle.y,axle.y)-q.z)*zi;
  let extent=abs(zi)*axle.z;
  let enter=max(centre-extent,vec2f(t-halfChord));
  let leave=min(centre+extent,vec2f(t+halfChord));
  let hit=select(vec2f(1e4),enter,(enter<leave)&(enter>vec2f(.02)));
  return min(hit.x,hit.y);
}
fn glassPod(p:vec3f,d:vec3f,r:vec3f)->f32{
  let q=p/r;
  let v=d/r;
  let inv=1./dot(v,v);
  let t=-dot(v,q)*inv;
  let nearest=q+t*v;
  let span=1.-dot(nearest,nearest);
  return select(1e4,t-sqrt(max(.0,span*inv)),span>0. && t>.02);
}
fn wingMirror(p:vec3f,local:vec3f,owner:u32)->vec3f{
  let frame=scene.floorOf[owner];
  let side=sign(local.z);
  let centre=vec3f(1.068,${Pod.close?".744,.416":".760,.521"}*side);
  // Aim the optical axis behind the rear tyre. The normal bisects the
  // rear ray and the line to the onboard camera. Convex glass broadens it.
  let aim=normalize(vec3f(-1.,-.038,.43*side));
  // Pick the mount once, not the instantaneous head position. The driver
  // can lean to look past the edge of the rear tyre.
  let eye=(frame*vec4f(scene.eye.xyz,1.)).xyz;
  let visor=distance(eye,vec3f(${Pod.eye.toArray().map(v=>v.toFixed(3)).join(',')}))<.14;
  let mount=select(vec3f(.014,1.04,-.081),vec3f(${Pod.eye.toArray().map(v=>v.toFixed(3)).join(',')}),visor);
  let facing=normalize(mount-centre);
  let normal=normalize(normalize(aim+facing)+(local-centre)/.36);
  let n=(transpose(frame)*vec4f(normal,0.)).xyz;
  let r=reflect(normalize(p-scene.eye.xyz),n);
  var light=localReflection(p,r,.116,weatherSky(r));
  let tunnel=tunnelCell(p);
  if(tunnel.w>0.){
    light=mix(light,tubeWhite()*.08+tunnelBars(p,r,.08,tunnel),tunnel.w);
  }
  var hit=1e4;
  var material=vec3f(0.);
  // Intersect each grade separately so the track can vanish over a crest.
  let first=18u+owner*2u;
  var a=obj.bones[first][0].xyz;
  for(var i=1u;i<8u;i++){
    let b=obj.bones[first+i/4u][i%4u].xyz;
    let d=b-a;
    let s=d.xy/max(.01,dot(d.xy,d.xy));
    let u=dot(p.xz-a.xy,s);
    let v=dot(r.xz,s);
    let t=(p.y-a.z-u*d.z)/max(.0001,d.z*v-r.y);
    let f=u+t*v;
    if(t>.01 && t<hit && f>=select(0.,-.5,i==1u) && f<1.){
      let across=length(p.xz+r.xz*t-(a.xy+d.xy*f));
      let paint=1.-smoothstep(.08,.09+.006*t,abs(across-7.55));
      let wear=.94+.16*fract(across*.8)+.11*smoothstep(3.,6.,across);
      let edge=mix(vec3f(.072,.111,.042),vec3f(.107,.1,.095),scene.roadInfo.y);
      material=mix(vec3f(.108,.102,.1)*wear+.32*paint,edge,smoothstep(8.,9.,across));
      hit=t;
    }
    a=b;
  }
  for(var i=0u;i<8u;i++){
    let tint=obj.bones[16u+i/4u][i%4u];
    if(tint.a==0.){continue;}
    let q=(scene.floorOf[i]*vec4f(p,1.)).xyz;
    let dir=(scene.floorOf[i]*vec4f(r,0.)).xyz;
    let inv=select(vec3f(-1.),vec3f(1.),dir>=vec3f(0.))/max(abs(dir),vec3f(.00001));
    if(i!=owner && glassBox(q-vec3f(.25,.52,0.),inv,vec3f(2.85,.55,1.04))>=hit){continue;}
    var rubber=glassAxle(q,dir,inv.z,vec3f(-1.7,.775,.2025));
    var body=glassBox(q-vec3f(-2.21,.89,0.),inv,vec3f(.19,.079,.54));
    if(i!=owner){
      rubber=min(rubber,glassAxle(q,dir,inv.z,vec3f(1.9,.8,.1525)));
      body=min(body,glassPod(q-vec3f(-.24,.31,0.),dir,vec3f(1.58,.29,.76)));
      body=min(body,glassPod(q-vec3f(.14,.49,0.),dir,vec3f(1.86,.21,.34)));
      body=min(body,glassPod(q-vec3f(-.18,.63,0.),dir,vec3f(.53,.34,.18)));
      body=min(body,glassPod(q-vec3f(1.93,.33,0.),dir,vec3f(1.07,.14,.16)));
      body=min(body,glassBox(q-vec3f(2.75,.14,0.),inv,vec3f(.29,.055,.98)));
    }
    if(min(rubber,body)<hit){
      hit=min(rubber,body);
      let point=q+dir*hit;
      let h=saturate(point.y/.72);
      let shoulder=smoothstep(.12,.178,abs(abs(point.z)-.775));
      let tread=mix(vec3f(.012,.014,.019),vec3f(.101,.11,.134),h*h*h*h*(1.-shoulder));
      let lacquer=mix(tint.rgb,vec3f(.085,.103,.118),.27);
      let panel=select(lacquer,vec3f(.027,.028,.036),point.y<.19 || abs(point.x)>2.08);
      let bodyLight=panel*(.20+.53*h)+vec3f(.14,.16,.17)*smoothstep(.49,.64,point.y)*(1.-smoothstep(.64,.82,point.y));
      material=select(bodyLight,tread,rubber<body);
    }
  }
  if(hit<1e4){
    let point=p+r*hit;
    let daylight=vec3f(.57,.63,.72)+scene.solar.rgb*scene.solar.w*max(.0,scene.sun.y)*sunAtDistance(point);
    let irradiance=mix(daylight,vec3f(.45,.46,.52),max(tunnel.w,scene.sun.w));
    light=mix(material*irradiance,light,max(smoothstep(40.,56.,hit),1.-exp(-extinction()*hit)));
  }
  // Focus is on the circuit. The small convex mirror forms a much
  // nearer virtual image with reduced contrast and a dark bevel.
  let edge=max(abs(local.z-centre.z)/.08,abs(local.y-centre.y)/.027);
  let bevel=1.-.76*smoothstep(.85,1.,edge);
  let glare=skyHorizon(r)*.025;
  let compressed=light/(1.+.32*dot(light,vec3f(.2126,.7152,.0722)));
  return (compressed*vec3f(.68,.72,.76)+glare)*bevel;
}
`;

// A whole 16×16 block fits in one workgroup. Each lane reads its four
// source pixels once. Successive levels share those sums on the GPU.
const REFLECTION_FILTER = `
@group(0) @binding(0) var fullSize:texture_2d<f32>;
@group(0) @binding(1) var halfSize:texture_storage_2d<rgba16float,write>;
@group(0) @binding(2) var fourth:texture_storage_2d<rgba16float,write>;
@group(0) @binding(3) var eighth:texture_storage_2d<rgba16float,write>;
@group(0) @binding(4) var sixteenth:texture_storage_2d<rgba16float,write>;
var<workgroup> taps:array<vec4f,64>;
@compute @workgroup_size(8,8) fn filterGloss(@builtin(global_invocation_id) id:vec3u,
                                           @builtin(local_invocation_index) k:u32){
  let p=vec2i(id.xy);
  let q=p*2;
  let a=(textureLoad(fullSize,q,0)+textureLoad(fullSize,q+vec2i(1,0),0)
        +textureLoad(fullSize,q+vec2i(0,1),0)+textureLoad(fullSize,q+vec2i(1),0))*.25;
  textureStore(halfSize,p,a);
  taps[k]=a;
  workgroupBarrier();
  if(all((id.xy&vec2u(1))==vec2u(0))){
    let b=(a+taps[k+1u]+taps[k+8u]+taps[k+9u])*.25;
    textureStore(fourth,p/2,b);
    taps[k]=b;
  }
  workgroupBarrier();
  if(all((id.xy&vec2u(3))==vec2u(0))){
    let c=(taps[k]+taps[k+2u]+taps[k+16u]+taps[k+18u])*.25;
    textureStore(eighth,p/4,c);
    taps[k]=c;
  }
  workgroupBarrier();
  if(k==0u){
    textureStore(sixteenth,p/8,(taps[0]+taps[4]+taps[32]+taps[36])*.25);
  }
}
`;

async function createNativeReflections(device,module,frameBuffer,classify){
  const face=128, size=[face*5,face], format='rgba16float';
  const image=device.createTexture({size,format,mipLevelCount:5,
    usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.STORAGE_BINDING});
  const levels=[0,1,2,3,4].map(baseMipLevel=>image.createView({baseMipLevel,mipLevelCount:1}));
  const depth=device.createTexture({size,format:'depth24plus',usage:GPUTextureUsage.RENDER_ATTACHMENT}).createView();
  const [pipeline,filter]=await Promise.all([device.createRenderPipelineAsync({label:'Track around the car',layout:'auto',
    vertex:{module,entryPoint:'mirrorVS',buffers:[{arrayStride:4,stepMode:'instance',
      attributes:[{shaderLocation:0,format:'uint32',offset:0}]}]},
    fragment:{module,entryPoint:'mirrorFS',targets:[{format}]},
    primitive:{cullMode:'none'},depthStencil:{format:'depth24plus',depthCompare:'less',depthWriteEnabled:true}}),
  device.createComputePipelineAsync({label:'Polished and rough reflections',layout:'auto',
    compute:{module:device.createShaderModule({code:REFLECTION_FILTER}),entryPoint:'filterGloss'}})]);
  const mips=device.createBindGroup({layout:filter.getBindGroupLayout(0),
    entries:levels.map((resource,binding)=>({resource,binding}))});
  const indices=new Uint16Array([
    0,1,3,0,3,2, 4,6,7,4,7,5, 0,2,6,0,6,4, 1,5,7,1,7,3,
    0,4,5,0,5,1, 2,3,7,2,7,6
  ]);
  const index=device.createBuffer({size:indices.byteLength,usage:GPUBufferUsage.INDEX|GPUBufferUsage.COPY_DST});
  device.queue.writeBuffer(index,0,indices);
  // Store each transform once. Preserve traversal order and the original
  // distance selection, including occluders whose fragment alpha is zero.
  const tiles=new Map(),cache=new Map(),cell=24,stepY=8;
  const tile=(x,z)=>x*65536+z;
  const key=(x,y,z)=>tile(x,z)*65536+y;
  let source,here,instances,stream,group,bounds,ids,total,active;
  let next,row,lastX,lastY,lastZ;
  const sizes=new Uint32Array(5);
  function* build(root){
    source=root;here=next=active=lastX=undefined;
    tiles.clear();cache.clear();
    instances?.destroy();stream?.destroy();
    instances=stream=group=bounds=ids=null;
    total=0;
    if(!root)return;
    const meshes=[];
    root.traverse(o=>{if(o.isInstancedMesh && o.material?.isMaterial)meshes.push(o);});
    let remaining=2048;
    for(const o of meshes){
      const k=o.material===FLOOD.head?7:classify(o.material);
      const tree=k===16;
      if(!tree && ((o.geometry!==PROP.box && !o.geometry.userData.districtOffice) || !(k===7||k>=10&&k<=14)))continue;
      const m=o.instanceMatrix.array,c=o.instanceColor?.array,mat=o.material.color;
      for(let j=0;j<o.count;j++){
        if(!--remaining){remaining=2048;yield;}
        const a=j*16,x=m[a+12],y=m[a+13],z=m[a+14],h=m[a+5];
        const reach=Math.max(Math.abs(m[a]),Math.abs(m[a+2]),Math.abs(m[a+8]),Math.abs(m[a+10]));
        if(k===10 && (h*reach<2.6 || reach<1.))continue;
        if(tree && h<2.)continue;
        const key=tile(Math.floor(x/cell),Math.floor(z/cell));
        let list=tiles.get(key);
        if(!list){list=[];tiles.set(key,list);}
        const extent=tree?h*.65:0;
        const tint=j*3;
        list.push(x,tree?y+.32*h:y,z,tree ? .72*h : h,
          tree?extent:m[a],tree?0:m[a+2],tree?0:m[a+8],tree?extent:m[a+10],
          (c?.[tint]??1)*(mat?.r??1),(c?.[tint+1]??1)*(mat?.g??1),(c?.[tint+2]??1)*(mat?.b??1),k);
      }
    }
    for(const list of tiles.values())total+=list.length/12;
    if(!total)return;
    const block=new Float32Array(total*12);
    bounds=new Float32Array(total*11);
    ids=new Uint32Array(total*5);
    let i=0;
    for(const [key,list] of tiles){
      const end=i+list.length/12;
      block.set(list,i*12);
      tiles.set(key,[i,end]);
      // Support distances of the rotated box, expanded by the entire
      // probe tile. The four oblique planes use mirrorVS's .91 overscan.
      for(;i<end;i++){
        if(!--remaining){remaining=2048;yield;}
        const a=i*12,b=i*11;
        const x=block[a],y=block[a+1],z=block[a+2],h=block[a+3],k=block[a+11];
        const ux=block[a+4],uz=block[a+5],vx=block[a+6],vz=block[a+7];
        // Round outwards even when world coordinates are large in f32.
        const err=2e-6*(256+Math.abs(x)+Math.abs(z)+Math.abs(y)+Math.abs(h)+
          Math.abs(ux)+Math.abs(vx)+Math.abs(uz)+Math.abs(vz));
        const pad=cell*.5+err;
        bounds[b]=x;bounds[b+1]=z;
        bounds[b+2]=Math.min(y,y+h)-err; bounds[b+3]=Math.max(y,y+h)+err;
        bounds[b+4]=pad+.5*(Math.abs(ux)+Math.abs(vx));
        bounds[b+5]=pad+.5*(Math.abs(uz)+Math.abs(vz));
        bounds[b+6]=1.91*pad+.5*(Math.abs(uz+.91*ux)+Math.abs(vz+.91*vx));
        bounds[b+7]=1.91*pad+.5*(Math.abs(uz-.91*ux)+Math.abs(vz-.91*vx));
        bounds[b+8]=1.91*pad+.5*(Math.abs(ux+.91*uz)+Math.abs(vx+.91*vz));
        bounds[b+9]=1.91*pad+.5*(Math.abs(ux-.91*uz)+Math.abs(vx-.91*vz));
        bounds[b+10]=k>=11&&k<=14?99:32;
      }
    }
    instances=device.createBuffer({size:block.byteLength,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_DST});
    stream=device.createBuffer({size:ids.byteLength,usage:GPUBufferUsage.VERTEX|GPUBufferUsage.COPY_DST});
    device.queue.writeBuffer(instances,0,block);
    group=device.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries:[
      {binding:0,resource:{buffer:frameBuffer}},{binding:22,resource:{buffer:instances}}]});
  }
  function selectTile(cx,cy,cz,limit){
    const at=key(cx,cy,cz);
    const ready=cache.get(at);
    if(ready)return ready;
    if(at!==next){next=at;row=-9;sizes.fill(0);}
    const x0=(cx+.5)*cell,y0=cy*stepY,z0=(cz+.5)*cell;
    const stop=Math.min(10,row+limit),b=bounds;
    for(;row<stop;row++)for(let v=-9;v<=9;v++){
      const d=row*row+v*v;
      if(d>99)continue;
      const list=tiles.get(tile(cx+row,cz+v));
      if(!list)continue;
      for(let i=list[0];i<list[1];i++){
        const a=i*11;
        if(d>b[a+10])continue;
        const x=b[a]-x0,z=b[a+1]-z0;
        const top=b[a+3]-y0,low=b[a+2]-y0-stepY;
        const dx=b[a+4],dz=b[a+5];
        // Reject only if an entire box misses the same clip plane for
        // every probe in this volume. Test the near and vertical planes
        // together, then both diagonals. Preserve overlap at each seam.
        const near=Math.max(.25,.91*low,-.91*top);
        const zp=z+.91*x,zm=z-.91*x,xp=x+.91*z,xm=x-.91*z;
        const id=i*8;
        if(z+dz>=near && zp>=-b[a+6] && zm>=-b[a+7])ids[sizes[0]++]=id;
        if(x+dx>=near && xp>=-b[a+8] && xm>=-b[a+9])ids[total+sizes[1]++]=id+1;
        if(dz-z>=near && zp<=b[a+6] && zm<=b[a+7])ids[total*2+sizes[2]++]=id+2;
        if(dx-x>=near && xp<=b[a+8] && xm<=b[a+9])ids[total*3+sizes[3]++]=id+3;
        if(top>=Math.max(.25,.91*(Math.abs(x)-dx),.91*(Math.abs(z)-dz)))ids[total*4+sizes[4]++]=id+4;
      }
    }
    if(row<10)return;
    // Pack the new cell into a single small, non-blocking write.
    let length=0;
    for(let f=0;f<5;f++){
      ids.copyWithin(length,f*total,f*total+sizes[f]);
      length+=sizes[f];
    }
    const packet={sizes:sizes.slice(),data:ids.slice(0,length)};
    if(cache.size>=64)cache.delete(cache.keys().next().value);
    cache.set(at,packet);
    next=undefined;
    return packet;
  }
  // The car arrives after the reveal. Index the scenery a little per
  // frame until then. A restored renderer can finish on the first draw.
  let building;
  function locate(frame,root,car){
    frame[171]=0;
    if(root!==source)building=build(root);
    if(building){
      const start=performance.now();
      do {
        if(building.next().done){building=null;break;}
      } while(car || performance.now()-start<1);
    }
    if(!car||!total)return;
    const m=car.matrixWorld.elements,x=m[12],y=m[13]+.68,z=m[14];
    const cx=Math.floor(x/cell),cy=Math.floor(y/stepY),cz=Math.floor(z/cell);
    const at=key(cx,cy,cz);
    if(at!==here){
      active=selectTile(cx,cy,cz,19);
      here=at;
      if(active.data.length)device.queue.writeBuffer(stream,0,active.data);
    }
    // Prepare at most five rows per frame ahead of an ordinary crossing.
    // A camera cut or teleport can always finish the correct list now.
    const dx=x-lastX,dy=y-lastY,dz=z-lastZ;
    lastX=x;lastY=y;lastZ=z;
    if(dx*dx+dy*dy+dz*dz<25){
      const u=Math.floor((x+10*dx)/cell),h=Math.floor((y+10*dy)/stepY),v=Math.floor((z+10*dz)/cell);
      if(key(u,h,v)!==at){
        // At a corner the car may enter the adjacent tile for just
        // one frame before the diagonal. Prepare them in crossing order.
        const tx=u===cx?Infinity:((dx>0?cx+1:cx)*cell-x)/dx;
        const ty=h===cy?Infinity:((dy>0?cy+1:cy)*stepY-y)/dy;
        const tz=v===cz?Infinity:((dz>0?cz+1:cz)*cell-z)/dz;
        const t=Math.min(tx,ty,tz)+.001;
        const q=tx<t?u:cx,r=ty<t?h:cy,s=tz<t?v:cz;
        if(cache.has(key(q,r,s)))selectTile(u,h,v,5);
        else selectTile(q,r,s,5);
      }
    }
    if(!active.data.length)return;
    frame[168]=x;frame[169]=y;frame[170]=z;frame[171]=1;
  }
  function draw(encoder){
    const p=encoder.beginRenderPass({label:'Local reflection',
      colorAttachments:[{view:levels[0],loadOp:'clear',storeOp:'store'}],
      depthStencilAttachment:{view:depth,depthLoadOp:'clear',depthClearValue:1,depthStoreOp:'discard'}});
    p.setPipeline(pipeline);p.setBindGroup(0,group);p.setIndexBuffer(index,'uint16');
    p.setVertexBuffer(0,stream);
    let first=0;
    for(let i=0;i<5;i++){
      p.setViewport(i*face,0,face,face,0,1);
      p.setScissorRect(i*face,0,face,face);
      p.drawIndexed(indices.length,active.sizes[i],0,0,first);
      first+=active.sizes[i];
    }
    p.end();
    const blur=encoder.beginComputePass({label:'Gloss filter'});
    blur.setPipeline(filter);blur.setBindGroup(0,mips);
    blur.dispatchWorkgroups(size[0]/16,size[1]/16);
    blur.end();
  }
  return {view:image.createView(),locate,draw};
}
