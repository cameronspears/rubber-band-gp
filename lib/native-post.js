// Camera-space post processing. All intermediates remain on the GPU.
// Scene alpha encodes sky contribution plus 2 for bodywork or 4 for wheels.
function createNativePost(device,format,weatherPass) {
  const shader=device.createShaderModule({label:'Race camera',code:`
struct Lens {
  res:vec4f, // width, height, tan(fov/2) by axis
  depth:vec4f, // near, far, cut, shutter
  settings:vec4f, // exposure, white balance, vignette speed, seed
  grade:vec4f, // exposure, contrast, saturation, sharpening
  focus:vec4f, // distance, aperture, circle limit, background
  motion:vec4f, // speed limit, barrel, spin, inverse mean temporal weight
  last:mat4x4f,
  centres:array<vec4f,8>,
  delta:array<mat4x4f,8>,
  wheel:array<vec4f,4>,
  axle:array<vec4f,4>,
  disk:array<vec4f,48>,
  grid:vec4f // scene dimensions and image displacement in scene pixels
}
@group(0) @binding(0) var<uniform> lens:Lens;
@group(0) @binding(1) var img:texture_2d<f32>;
@group(0) @binding(2) var zbuf:texture_depth_multisampled_2d;
@group(0) @binding(3) var bilinear:sampler;
@group(0) @binding(4) var history:texture_2d<f32>;
@group(0) @binding(5) var shade:texture_2d<f32>;
@group(0) @binding(6) var bloom:texture_2d<f32>;
@group(0) @binding(7) var cells:texture_2d<u32>;
override canDefocus:bool=true;

@vertex fn vs(@builtin(vertex_index) i:u32)->@builtin(position) vec4f {
  return vec4f(f32(i&1u)*4.-1.,f32(i>>1u)*4.-1.,0.,1.);
}
fn sampleAt(uv:vec2f)->vec4f {return textureSampleLevel(img,bilinear,uv,0.);}
fn depthAt(p:vec2i)->f32 {
  let n=lens.depth.x; let f=lens.depth.y;
  return n*f/(n+(f-n)*(1.-textureLoad(zbuf,p,0)));
}
fn eyeZ(uv:vec2f)->f32 {
  return depthAt(vec2i(clamp(uv*lens.grid.xy,vec2f(0.),lens.grid.xy-1.)));
}
fn eye(uv:vec2f,w:f32)->vec3f {return vec3f((uv-.5)*vec2f(2.,-2.)*lens.res.zw,-1.)*w;}
fn pixelEye(uv:vec2f,w:f32)->vec3f {
  // Undo projection jitter to keep motion vectors stable over flat surfaces.
  return eye((floor(uv*lens.grid.xy)+.5-lens.grid.zw)/lens.grid.xy,w);
}
fn screen(p:vec4f)->vec2f {return p.xy/p.w*vec2f(.5,-.5)+.5;}
fn previous(p:vec3f,isCar:bool)->vec3f {
  var old=vec4f(p,1.);
  if(isCar) {
    var j=-1;
    for(var k=0;k<8;k++){
      let i=select(8-k,0,k==0);
      if(distance(lens.centres[i].xyz,p)<4.){j=i;break;}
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
@fragment fn temporal(@builtin(position) p:vec4f)->@location(0) vec4f {
  let size=lens.res.xy;let uv=p.xy/size;
  let grid=lens.grid.xy;let jp=lens.grid.zw;
  let scale=grid.x/size.x;let up=scale<.999;
  let qi=uv*grid;let ti=floor(qi+jp)+.5;
  let ij=vec2i(floor(select(qi,ti,up)));
  let hi=vec2i(grid)-1;
  let src=textureLoad(img,clamp(ij,vec2i(0),hi),0);
  let c=vec4f(select(vec3f(0.),src.rgb,all(src.rgb<vec3f(1e5))),src.a);
  let z=depthAt(clamp(ij,vec2i(0),hi));
  let prev=previous(select(pixelEye(uv,z),eye(uv,z),up),c.a>1.5);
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
// Every horizon lookup addresses an even scene texel. Store that exact grid
// once instead of repeatedly reading the multisample depth attachment.
@fragment fn depthGrid(@builtin(position) at:vec4f)->@location(0) u32 {
  return bitcast<u32>(depthAt(vec2i(at.xy)*2));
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
@fragment fn glare(@builtin(position) p:vec4f)->@location(0) vec4f {
  let uv=p.xy/ceil(lens.res.xy/8.);let t=1.5/lens.res.xy;
  let s=vec2f(t.x,-t.y);
  return (sampleAt(uv+t)+sampleAt(uv-t)+sampleAt(uv+s)+sampleAt(uv-s))*.25;
}
@fragment fn down(@builtin(position) p:vec4f)->@location(0) vec4f {
  return sampleAt(p.xy/vec2f(max(textureDimensions(img)/2u,vec2u(1u))));
}
fn neutral(inputColor:vec3f)->vec3f {
  let x=-peak(-inputColor);var c=inputColor-select(.04,x-6.25*x*x,x<.08);
  let y=peak(c);if(y<.76){return c;}
  let z=1.-.0576/(y-.52);
  return mix(c*(z/y),vec3f(z),1.-1./(.15*(y-z)+1.));
}
fn grade(c:vec3f,sky:f32)->vec3f {
  let wb=lens.settings.y;let g=lens.grade.xyz;
  let a=c*vec3f(1.-wb,1.,1.+1.6*wb)/(1.-.2126*wb+.1155*wb);
  let y=max(dot(a,vec3f(.2126,.7152,.0722)),.00001);
  let base=.18*g.x*pow(y/.18,g.y);
  let level=select(.7+.3*tanh((base-.7)/.3),base,base<.7);
  let v=a*(level/y);let ch=saturate((peak(v)+peak(-v))/max(.00001,peak(v)));
  return max(vec3f(level)+(v-level)*(1.+(g.z-1.)*(1.-.5*sky)*smoothstep(.08,.3,ch)),vec3f(0.));
}
fn circle(w:f32)->f32{return min(lens.focus.z,abs(1.-lens.focus.x/w)*lens.focus.y)*lens.res.y/720.;}
@fragment fn film(@builtin(position) pixel:vec4f)->@location(0) vec4f {
  let size=lens.res.xy;
  let aspect=vec2f(size.x/size.y,1.);
  let barrel=lens.motion.y;
  let offset=pixel.xy/size-.5;let d=offset*aspect;
  let uv=.5+offset*(1.+barrel*dot(d,d))/(1.+barrel*.25*dot(aspect,aspect));
  let radial=length((uv-.5)*aspect);let rim=smoothstep(.18,.75,radial);
  let w=eyeZ(uv);let src=sampleAt(uv);
  let body=saturate(src.a-1.);let tyre=saturate(src.a-3.);
  let share=saturate(src.a-2.*body-2.*tyre);
  let side=array<vec2f,4>(vec2f(0.,-1.),vec2f(-1.,0.),vec2f(1.,0.),vec2f(0.,1.));
  var mn=vec3f(1.);var mx=vec3f(0.);var sum=vec3f(0.);
  for(var i=0;i<4;i++){
    let t=bounded(sampleAt(uv+side[i]/size).rgb);
    mn=min(mn,t);mx=max(mx,t);sum+=t;
  }
  var lobe=clamp(peak(max(-mn/(4.*mx+.00001),(1.-mx)/(4.*mn-4.00001))),-.1875,0.)*lens.grade.w;
  if(src.a<=1.){
    lobe=mix(lobe,.19,lens.focus.w*(.18+.82*rim)*smoothstep(max(24.,lens.focus.x*2.),max(85.,lens.focus.x*5.),w));
  }
  var c=restore(clamp((lobe*sum+bounded(src.rgb))/(4.*lobe+1.),vec3f(0.),vec3f(.999)));
  let rush=lens.settings.z;let k=size.y/720.;
  let j=jitter(pixel.xy);var vel=vec2f(0.);
  if(lens.depth.w>0.){
    let p=pixelEye(uv,w);let old=previous(p,body>.5);
    vel=(uv-old.xy)*lens.depth.w*old.z;
    if(body<.5){vel*=1.+rush*(2.25*rim-.25);}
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
      var acc=vec4f(c,1.);
      for(var i=0;i<count;i++){
        let t=sampleAt(uv+vel*(.5-(f32(i)+j)/f32(count)));
        acc+=vec4f(t.rgb,1.)*(1.-abs(saturate(t.a-1.)-body));
      }
      c=mix(c,acc.rgb/acc.a,smoothstep(1.,3.,span));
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
    var s=textureSampleLevel(shade,bilinear,uv,0.).r;var n=1.;
    // Match the four distinct diagonal neighbours of the original depth-aware filter.
    let stepUV=2./lens.grid.xy;
    for(var i=0;i<4;i++){
      let q=uv+(vec2f(f32(i&1),f32(i>>1u))*2.-1.)*stepUV;
      let weight=1./(1.+40.*abs(eyeZ(q)-w)/w);
      s+=textureSampleLevel(shade,bilinear,q,0.).r*weight;n+=weight;
    }
    c*=1.-(1.-share)*(1.-s/n);
  }
  let halo=textureSampleLevel(bloom,bilinear,uv,.5).rgb*.2+
    textureSampleLevel(bloom,bilinear,uv,2.).rgb*.3+textureSampleLevel(bloom,bilinear,uv,3.5).rgb*.5;
  c=mix(c,halo,.049)*lens.settings.x;
  let high=peak(c);
  c=grade(neutral(c),smoothstep(12000.,25000.,w));
  let y=dot(c,vec3f(.2126,.7152,.0722));
  c=mix(c,vec3f(y),.28*(1.-smoothstep(.014,.11,y)));
  c=mix(c,vec3f(1.),.81*smoothstep(1.08,5.4,high));
  c*=1.-(.22+.25*rush)*smoothstep(.45-.15*rush,1.15,radial);
  c=select(c*12.92,1.055*pow(c,vec3f(1./2.4))-.055,c>=vec3f(.0031308));
  let xy=vec2f(pixel.x,size.y-pixel.y)+lens.settings.w;
  let noise=fract(sin(dot(xy,vec2f(12.9898,78.233)))*43758.5453)-.5;
  return vec4f(c+noise*(1./255.+.022*sqrt(c)*(1.-c)),1.);
}`});
  const pipe=(entryPoint,target='rgba16float',constants={})=>device.createRenderPipeline({
    label:entryPoint,layout:'auto',vertex:{module:shader,entryPoint:'vs'},
    fragment:{module:shader,entryPoint,constants,targets:[{format:target}]}
  });
  const taa=pipe('temporal'),depth=pipe('depthGrid','r32uint'),ao=pipe('ambient','r8unorm');
  const film=pipe('film',format),sharp=pipe('film',format,{canDefocus:false}),glare=pipe('glare'),down=pipe('down');
  const linear=device.createSampler({magFilter:'linear',minFilter:'linear',mipmapFilter:'linear'});
  const frame=new Float32Array(428); // 24 scalars, VP, centres, deltas, wheels, axles, lens disk
  frame.set(lensTaps,232);
  const uniform=device.createBuffer({size:frame.byteLength,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST});
  const lastVP=previousVP,matrix=new THREE.Matrix4(),centre=new THREE.Vector3(),lastEye=new THREE.Vector3();

  let w=0,h=0,sw=0,sh=0,ping,pong,ambient,grid,glow,mips,spin=0;
  const live=[];
  const buf={buffer:uniform};
  // Keep one set per history side. Resize invalidates all view bindings.
  const passes=new Map();
  function bind(pipeline,bindings){
    const entries=bindings.flatMap((resource,binding)=>resource?[{resource,binding}]:[]);
    return device.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries});
  }
  function texture(x,y,fmt='rgba16float',mipLevelCount=1){
    const t=device.createTexture({size:[x,y],format:fmt,mipLevelCount,
      usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.RENDER_ATTACHMENT});
    live.push(t);return t;
  }
  return (encoder,colorView,depthView,outputView,width,height,sceneWidth=width,sceneHeight=height)=>{
    const cut=w!==width||h!==height||post.cut||post.taaReset||lastEye.distanceTo(cam.position)>8;
    if(w!==width||h!==height){
      for(const tex of live) tex.destroy();
      live.length=0; w=width; h=height; passes.clear();
      ping=texture(w,h).createView();pong=texture(w,h).createView();

      const x=Math.ceil(w/8),y=Math.ceil(h/8),levels=Math.min(5,1+Math.floor(Math.log2(Math.max(x,y))));
      const gl=texture(x,y,'rgba16float',levels);
      glow=gl.createView();
      mips=Array.from({length:levels},(_,i)=>gl.createView({baseMipLevel:i,mipLevelCount:1}));
    }
    if(sw!==sceneWidth||sh!==sceneHeight){
      sw=sceneWidth;sh=sceneHeight;passes.clear();
      const half=fmt=>{
        const texture=device.createTexture({size:[Math.ceil(sw/2),Math.ceil(sh/2)],format:fmt,
          usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.RENDER_ATTACHMENT});
        return {texture,view:texture.createView()};
      };
      ambient?.texture.destroy();grid?.texture.destroy();
      ambient=half('r8unorm');grid=half('r32uint');
    }
    if(!passes.size){
      const rr=.5*w/sw, eg=Math.sqrt(Math.PI/2.29)*Math.tanh(1.202*Math.sqrt(2.29)*rr)/(2*rr);
      frame[23]=1/(eg*eg);
    }
    // WebGPU screen Y increases downwards, so projection jitter displaces
    // screen samples by (-jx,+jy), in contrast to the GL bottom-left grid.
    const [jx,jy]=post.jit[post.frame%8];
    frame.set([sw,sh,-jx,jy],424);
    const u=post.mat.uniforms,L=post.lens;
    const shutter=post.blur&&!cut?post.shutter:0;
    frame.set([w,h,1/cam.projectionMatrix.elements[0],1/cam.projectionMatrix.elements[5],
      cam.near,cam.far,+!!cut,shutter,u.exposure.value,u.wb.value,post.rush,reducedMotion?0:(post.frame%64)*7.31]);
    u.grade.value.toArray(frame,12);frame[15]=u.sharp.value;
    frame.set(L?[L.s,L.f*L.f*360/L.N/(Math.max(L.s-L.f,.01)*.024),28,0]:
      [cam.position.distanceTo(camLook),25*post.dof,12,1-smooth(0,.05,post.dof)],16);
    frame[20]=post.blurCap;frame[21]=post.barrel;
    matrix.multiplyMatrices(lastVP,cam.matrixWorld).toArray(frame,24);
    lastVP.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse);
    lastEye.copy(cam.position);post.cut=post.taaReset=false;
    const vehicles=[carMesh,...(race?race.cars.filter(c=>c!==car).map(c=>c.mesh):[])];
    for(let i=0;i<8;i++){
      const ud=vehicles[i]?.userData,body=ud?.body;
      if(!body){frame[40+4*i]=1e9;continue;}
      const prior=i ? (ud.prev ??= body.matrixWorld.clone()) : post.carPrev;
      relativeMotion(matrix,centre,prior,body.matrixWorld);
      centre.toArray(frame,40+4*i);matrix.toArray(frame,72+16*i);
      if(!i){
        const rotation=ud.wheels[0].wm.rotation.z;
        frame[22]=clamp((rotation-spin)*shutter,-1.4,1.4);spin=rotation;
        ud.wheels.forEach(({wm},j)=>{
          centre.setFromMatrixPosition(wm.matrixWorld).applyMatrix4(cam.matrixWorldInverse).toArray(frame,200+4*j);
          centre.set(0,0,1).transformDirection(wm.matrixWorld).transformDirection(cam.matrixWorldInverse).toArray(frame,216+4*j);
        });
      }
    }
    device.queue.writeBuffer(uniform,0,frame);
    let groups=passes.get(pong);
    if(!groups||groups.colorView!==colorView||groups.depthView!==depthView){
      groups={colorView,depthView,
        temporal:bind(taa,[buf,colorView,depthView,linear,ping]),
        depth:bind(depth,[buf,null,depthView]),
        ambient:bind(ao,[buf,null,null,null,null,null,null,grid.view]),
        glare:bind(glare,[buf,pong,null,linear]),
        down:mips.slice(1).map((_,i)=>bind(down,[null,mips[i],null,linear])),
        film:bind(film,[buf,pong,depthView,linear,null,ambient.view,glow]),
        sharp:bind(sharp,[buf,pong,depthView,linear,null,ambient.view,glow])};
      passes.set(pong,groups);
    }
    const draw=(pipeline,target,group)=>{
      const pass=encoder.beginRenderPass({colorAttachments:[{view:target,loadOp:'clear',storeOp:'store'}]});
      pass.setPipeline(pipeline);pass.setBindGroup(0,group);pass.draw(3);
      // Composite rain and spray before storing the finished tile.
      if(pipeline===film||pipeline===sharp) weatherPass(pass,depthView,w,h);
      pass.end();
    };
    draw(taa,pong,groups.temporal);
    draw(depth,grid.view,groups.depth);
    draw(ao,ambient.view,groups.ambient);
    draw(glare,mips[0],groups.glare);
    for(let i=1;i<mips.length;i++)draw(down,mips[i],groups.down[i-1]);
    // At any depth >= near, |1-focus/depth| <= 1+focus/near.
    // Use the shorter shader only if no pixel can enter the 0.25 px branch.
    const inFocus=(1+frame[16]/frame[4])*frame[17]*h/720<.24;
    draw(inFocus?sharp:film,outputView,inFocus?groups.sharp:groups.film);
    [ping,pong]=[pong,ping];
    return grid.view;
  };
}
