// One 256-cell square of roots in world coordinates. The camera reads a
// smaller square in a fixed order, even when it crosses a cache boundary.
const NATIVE_GRASS = `
struct TurfCard { root:vec4f, span:vec4f, lean:vec4f }
@group(1) @binding(4) var<storage,read> meadow:array<TurfCard>;

@vertex fn turfVS(@builtin(vertex_index) v:u32,@builtin(instance_index) i:u32)->Surface {
  let grid=obj.model[0];
  let count=u32(grid.w);
  let cell=vec2u(i%count,i/count)+vec2u(floor(scene.eye.xz/grid.z)-grid.xy)-count/2u;
  let blade=meadow[cell.y*256u+cell.x];
  var out:Surface;
  out.clip=vec4f(0.,0.,-1.,1.);
  if(blade.root.w==0.){return out;}
  let radius=obj.model[1].x;
  let fade=1.-smoothstep(.65*radius,radius,distance(scene.eye.xz,blade.root.xz));
  if(fade==0.){return out;}
  let uv=vec2f(f32(v&1u),f32(v>>1u));
  // Only the two tips bend. Both corners use the same root and replay
  // clock, so a gust stays continuous over a placement cache shift.
  var lean=blade.lean.xyz;
  if(v>=2u){
    let wind=vec2f(15.,8.)/17.;
    let pulse=windPulse(blade.root.xz,scene.film.w);
    let bend=wind*(.106+.224*scene.eye.w)*pulse;
    let shortening=.5*dot(bend,bend);
    lean+=vec3f(bend.x,-shortening,bend.y)*blade.root.w;
  }
  let p=blade.root.xyz+fade*(blade.span.xyz*(uv.x-.5)+lean*uv.y);
  // The same colour across neighbouring stems, independent of which bit
  // of the scan they use. Wind changes the tip but never the root's hue.
  let width=select(.35,.175,any(blade.lean.xz!=vec2f(0.)));
  let dry=blade.lean.w;
  return Surface(clipSpace(scene.vp*vec4f(p,1.)),p,vec3f(0.,1.,0.),
    vec2f(blade.span.w+uv.x*width,uv.y),
    mix(vec3f(.81,1.16,1.39),vec3f(1.68,1.27,.78),dry*(.4+.6*uv.y)));
}
@fragment fn turfFS(s:Surface)->@location(0) vec4f {
  var i=s;
  i.color*=.6+.4*smoothstep(0.,.6,s.uv.y);
  // The upright cutout receives sun, sky and track shadows like horizontal turf.
  return finishSurface(Out(i.clip,i.world,i.normal,i.uv,i.color,vec3f(0.),vec3f(0.),vec4f(0.)),true);
}
`;

function createNativeGrass(device,module,globals,prepare,mapView,canopySampler) {
  const N=256, fields=['position','instanceMatrix'];
  const uniform=size=>device.createBuffer({size,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST});
  const bind=(layout,items)=>device.createBindGroup({layout,entries:items.map((resource,binding)=>({binding,resource}))});
  const grass=device.createShaderModule({label:'Grass placement',code:`
    struct Params { origin:vec4f, height:vec4f, distanceWindow:vec4f }
    @group(0) @binding(0) var<uniform> info:Params;
    @group(0) @binding(1) var linearClamp:sampler;
    @group(0) @binding(2) var built:texture_2d<f32>;
    @group(0) @binding(3) var road:texture_2d<f32>;
    @group(0) @binding(4) var terrain:texture_2d<f32>;
    struct Card { root:vec4f, span:vec4f, lean:vec4f }
    @group(0) @binding(5) var<storage,read_write> outputCards:array<Card>;
    fn gh(p:vec2f)->f32 {
      var q=fract(p.xyx*.1031);
      q+=vec3f(dot(q,q.yzx+33.33));
      return fract((q.x+q.y)*q.z);
    }
    fn mask(p:vec2f)->f32 {
      let uv=(p/info.origin.z-info.origin.xy)/256.;
      return textureSampleLevel(built,linearClamp,uv,0.).r;
    }
    // Follow the same diagonal as the two triangles of the ground mesh.
    fn altitude(p:vec2f)->f32 {
      let t=(p-info.height.xy)/info.height.z;
      let i=vec2i(floor(t));
      if(any(i<vec2i(0)) || any(i+1>=vec2i(textureDimensions(terrain,0)))){return 0.;}
      let f=fract(t);
      let b=textureLoad(terrain,i+vec2i(1,0),0).r;
      let c=textureLoad(terrain,i+vec2i(0,1),0).r;
      if(f.x+f.y<=1.){
        let a=textureLoad(terrain,i,0).r;
        return a+f.x*(b-a)+f.y*(c-a);
      }
      let d=textureLoad(terrain,i+1,0).r;
      return d+(1.-f.x)*(c-d)+(1.-f.y)*(b-d);
    }
    @compute @workgroup_size(8,8)
    fn plant(@builtin(global_invocation_id) id:vec3u) {
      let slot=id.y*256u+id.x;
      outputCards[slot].root=vec4f(0.);
      let cell=info.origin.xy+vec2f(id.xy);
      var p=(cell+vec2f(gh(cell),gh(cell+17.3)))*info.origin.z;
      if(mask(p)>=.04){return;}
      let uv=(p-info.distanceWindow.xy)*info.distanceWindow.zw;
      var d=320.;
      if(all(uv>vec2f(0.)) && all(uv<vec2f(1.))){
        d=320.*textureSampleLevel(road,linearClamp,uv,0.).r;
      }
      if(info.origin.w>.5 && d+8.*gh(cell+2.)>=30.){return;}
      let yaw=gh(cell+5.1)*6.2832;
      var dir=vec2f(cos(yaw),sin(yaw));
      var sampleDir=dir;
      var grad=vec2f(0.);
      for(var k=0;k<6;k++){
        grad+=sampleDir*mask(p+sampleDir*.65);
        sampleDir=mat2x2f(.5,.8660254,-.8660254,.5)*sampleDir;
      }
      let fringe=length(grad)>.2;
      var lean=vec2f(0.);
      if(fringe){
        lean=normalize(grad);
        var stepIn=0.;
        if(mask(p+lean*.5)<.04){stepIn=.48;}
        else if(mask(p+lean*.35)<.04){stepIn=.33;}
        else if(mask(p+lean*.2)<.04){stepIn=.18;}
        p+=lean*stepIn*(.75+.25*gh(cell+4.2));
        if(mask(p)>=.04){return;}
        dir=vec2f(-lean.y,lean.x)+lean*((gh(cell+8.1)-.5)*(.4/.55));
      }
      let tall=smoothstep(60.,110.,d+30.*gh(floor(p/40.)));
      // Leave a low cut beside the kerb. Sparse seed heads survive
      // further up the bank, between the verge and the tall meadow.
      let shortGrass=.082*smoothstep(9.,21.,d)*smoothstep(.48,.83,gh(cell+21.));
      if(!fringe && tall==0. && shortGrass==0.){return;}
      // Alternate by world column. A camera-relative parity flips every clump
      // by a quarter turn when the car advances a single cell.
      if((i32(cell.x)&1)!=0){
        dir=select(vec2f(-dir.y,dir.x),mat2x2f(.64,.77,-.77,.64)*dir,fringe);
      }
      let h=(.75+.5*gh(cell+9.7))*select(max(shortGrass,.38*tall),mix(.16,.38,tall),fringe);
      let width=select(4.,2.,fringe);
      let halfSpan=dir*(h*width*.5);
      if(!fringe && max(mask(p+halfSpan),mask(p-halfSpan))>=.04){return;}
      let slope=altitude(p+halfSpan)-altitude(p-halfSpan);
      let dry=clamp(.35+.24*sin(.31*p.x+.13*p.y)*sin(.53*p.y-.24*p.x)+.45*(gh(cell+16.8)-.5)+.32*info.origin.w,0.,1.);
      outputCards[slot]=Card(vec4f(p.x,altitude(p),p.y,h),
        vec4f(halfSpan.x*2.,slope,halfSpan.y*2.,gh(cell+3.3)*.65),
        vec4f(lean.x*.55*h,h,lean.y*.55*h,dry));
    }
  `});
  const plant=device.createComputePipeline({layout:'auto',compute:{module:grass,entryPoint:'plant'}});
  // A top-down pass ignores height. The entire footprint of a bridge deck
  // is excluded, even if the ground below it is much lower than the road.
  const maskShader=device.createShaderModule({label:'Grass exclusion',code:`
    @group(0) @binding(0) var<uniform> clip:mat4x4f;
    @vertex fn project(@location(0) p:vec3f,@location(1) a:vec4f,@location(2) b:vec4f,
      @location(3) c:vec4f,@location(4) d:vec4f)->@builtin(position) vec4f {
      return clip*mat4x4f(a,b,c,d)*vec4f(p,1.);
    }
    @fragment fn cover()->@location(0) f32 {return 1.;}
  `});
  const maskLayout=device.createBindGroupLayout({entries:[{binding:0,visibility:1,buffer:{hasDynamicOffset:true}}]});
  const maskPipeline=device.createPipelineLayout({bindGroupLayouts:[maskLayout]});
  const layouts=new Map(),pipelines=new Map();
  const local=device.createBindGroupLayout({entries:[
    {binding:0,visibility:3,buffer:{}},{binding:1,visibility:2,texture:{}},
    {binding:2,visibility:2,texture:{}},{binding:3,visibility:2,sampler:{}},
    {binding:4,visibility:1,buffer:{type:'read-only-storage'}}
  ]});
  const layout=device.createPipelineLayout({bindGroupLayouts:[globals,local]});
  const params=new Float32Array(12),material=new Float32Array(896);
  const projection=new THREE.Matrix4(),combined=new THREE.Matrix4(),bounds=new THREE.Box3();
  let transforms,matrices,models,meadow,settings,draw,mask,group,pipe,source,previous;
  const pieces=[];
  function gather(o){
    if(o===trackGroup.userData.scenery || o===lineMesh || o.userData.verge)return;
    if(o.isMesh && o.geometry.attributes.position)pieces.push(o);
    for(const child of o.children)gather(child);
  }
  function build(){
    pieces.length=0;
    gather(trackGroup);
    // Garage shells and footbridges live in scenery, along with the trees
    // and spectators. Include only the solid building and deck footprints.
    const positions=[];
    for(const s of track.solid){
      if(s.k!==2)continue;
      for(const j of [0,1,2,2,1,3]){
        const u=j&1?s.hx:-s.hx,v=j&2?s.hz:-s.hz;
        positions.push(s.x+s.c*u+s.s*v,0,s.z-s.s*u+s.c*v);
      }
    }
    if(positions.length){
      const geo=new THREE.BufferGeometry();
      geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
      pieces.push({geometry:geo,matrixWorld:new THREE.Matrix4()});
    }
    if(!transforms || transforms.length<64*pieces.length){
      matrices?.destroy();
      transforms=new Float32Array(64*pieces.length);
      matrices=uniform(transforms.byteLength);
      models=bind(maskLayout,[{buffer:matrices,size:64}]);
    }
    if(!meadow){
      meadow=device.createBuffer({size:N*N*48,usage:GPUBufferUsage.STORAGE});
      settings=uniform(params.byteLength);
      draw=uniform(material.byteLength);
      mask=device.createTexture({size:[N*2,N*2],format:'r8unorm',
        usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.TEXTURE_BINDING}).createView();
    }
  }
  function place(encoder,x,z){
    const cell=GRASS.cell,span=N*cell;
    const x0=Math.floor(x/cell)-N/2,z0=Math.floor(z/cell)-N/2;
    params.set([x0,z0,cell,+!!VENUES[track.venue].sand]);
    GROUND.uHgtWin.value.toArray(params,4);
    GROUND.uDistWin.value.toArray(params,8);
    device.queue.writeBuffer(settings,0,params);
    material.set([x0,z0,cell,GRASS.N,GRASS.R]);
    material.set([1,1,1,1,0,1,0,0,1,1,0,0,0,.5,1,0],16);
    device.queue.writeBuffer(draw,0,material);
    projection.set(2/span,0,0,-1-2*x0/N,0,0,-2/span,1+2*z0/N,0,0,0,0,0,0,0,1);
    bounds.min.set(x0*cell,-Infinity,z0*cell);
    bounds.max.set(x0*cell+span,Infinity,z0*cell+span);
    const pass=encoder.beginRenderPass({colorAttachments:[{view:mask,loadOp:'clear',storeOp:'store'}]});
    const state={vertices:[],index:null,format:null};
    let count=0,last;
    for(const o of pieces){
      const g=prepare(o,fields,null,o.matrixWorld.equals(identity));
      if(!g.count || !g.instances)continue;
      const key=JSON.stringify(g.layouts);
      if(!layouts.has(key))layouts.set(key,device.createRenderPipeline({layout:maskPipeline,
        vertex:{module:maskShader,entryPoint:'project',buffers:g.layouts},
        fragment:{module:maskShader,entryPoint:'cover',targets:[{format:'r8unorm'}]}}));
      const pipeline=layouts.get(key);
      if(last!==pipeline){pass.setPipeline(pipeline);last=pipeline;}
      combined.multiplyMatrices(projection,o.matrixWorld).toArray(transforms,count*64);
      pass.setBindGroup(0,models,[count++*256]);
      g.draw(pass,state,bounds);
    }
    pass.end();
    if(count)device.queue.writeBuffer(matrices,0,transforms,0,count*64);
    const compute=encoder.beginComputePass();
    compute.setPipeline(plant);
    compute.setBindGroup(0,bind(plant.getBindGroupLayout(0),[{buffer:settings},canopySampler,mask,
      mapView(GROUND.tDist.value),mapView(GROUND.tHgt.value),{buffer:meadow}]));
    compute.dispatchWorkgroups(N/8,N/8);
    compute.end();
  }
  const identity=new THREE.Matrix4();
  const grassy=venue=>venue && !venue.street && !venue.sea;
  const descriptor=lampMode=>({
    label:'Grass',layout,vertex:{module,entryPoint:'turfVS'},primitive:{topology:'triangle-strip'},
    fragment:{module,entryPoint:'turfFS',constants:{family:4,materialKind:0,mapped:true,lampMode,wetRoad:false},targets:[{format:'rgba16float'}]},
    depthStencil:{format:'depth32float',depthWriteEnabled:true,depthCompare:'greater-equal'},multisample:{count:4}});
  function precompile(venue){
    const mode=TOD.t.night;
    if(!grassy(venue) || pipelines.has(mode))return;
    // If the grass appears first, update builds the pipeline itself.
    device.createRenderPipelineAsync(descriptor(mode)).then(p=>{
      if(!pipelines.has(mode))pipelines.set(mode,p);
    },()=>{});
  }
  function update(encoder){
    const photo=GRASS.U.tGrass.value;
    // Ground uniforms fade in during the reveal. Cache the actual venue,
    // otherwise a desert keeps its first frame's grass until the next cut.
    const venue=trackGroup && VENUES[track.venue];
    if(!grassy(venue) || !photo || !trackGroup.userData.details.visible){
      pipe=null;
      previous=null;
      pieces.length=0;
      return;
    }
    const changed=previous!==trackGroup;
    if(changed){build();previous=trackGroup;}
    const {x,z}=cam.position,cell=GRASS.cell;
    const shift=Math.max(Math.abs(x-(params[0]+N/2)*cell),Math.abs(z-(params[1]+N/2)*cell));
    if(changed || shift>(N/2-GRASS.N/2-2)*cell)place(encoder,x,z);
    const tex=mapView(photo);
    if(source!==tex){source=tex;group=bind(local,[{buffer:draw},tex,tex,canopySampler,{buffer:meadow}]);}
    const lampMode=TOD.t.night;
    if(!pipelines.has(lampMode))pipelines.set(lampMode,device.createRenderPipeline(descriptor(lampMode)));
    pipe=pipelines.get(lampMode);
  }
  return {precompile,update,draw(pass){
    if(!pipe)return;
    pass.setPipeline(pipe);pass.setBindGroup(1,group);pass.draw(4,GRASS.N*GRASS.N);
  }};
}
