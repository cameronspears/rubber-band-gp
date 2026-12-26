// Wheel coordinates in mm. +X forward, +Y up, +Z right. The fairing
// stations use level chassis datums. Only the mount carries column rake.
// Visor uses binocular optics by default, including when switched to mid-race.
// Keep the December cheek camera, seal and lens together behind one opt-out.
function visorOpticsEnabled(args){
  return args.get('optics')!=='0'
}
function cockpitGeometry(search=globalThis.location?.search){
  const V=THREE.Vector3, args=new URLSearchParams(search)
  const close=args.has('close'), solid=args.has('solid')||args.get('halo')==='solid'
  const seat=new V(134,490,0)
  const rake=-.1943, origin=new V(735,572,0), axis=new V(0,0,1)
  // The legacy cheek camera and all old query switches stay available.
  const optical=visorOpticsEnabled(args), mode=solid?'solid':args.get('halo')
  const number=(key,lo,hi,fallback)=>{
    const v=Number(args.get(key))
    return v>=lo && v<=hi?v:fallback
  }
  const halfIPD=optical?number('ipd',45,80,64)/2:32
  const side=args.has('left')?-1:args.has('right')?1:0
  const stereo=optical && !side && !['solid','legacy','clear'].includes(mode)
  const eye=new V(close?372:352.2,795,side?side*halfIPD:optical?0:close||solid?0:46)
  const glassZ=close?416:521,glassY=close?744:760
  const f=close?708:628, down=(360-(close?146:229))/f
  const local=v=>v.clone().sub(origin).applyAxisAngle(axis,-rake)
  const column=(x,y=0,z=0)=>new V(x,y,z).applyAxisAngle(axis,rake).add(origin)
  const mm=v=>v.clone().multiplyScalar(.001)
  const path=p=>new THREE.CatmullRomCurve3(p.map(q=>new V(...q)))
  const span=(n,fn)=>Array.from({length:n+1},(_,i)=>fn(i/n))
  const box=(x,y,z,a,b,c)=>new THREE.BoxGeometry(a,b,c).translate(x,y,z)
  const tube=(p,r,n,s=8)=>new THREE.TubeGeometry(path(p),n,r,s)
  function skin(rows,reverse=false){
    const pos=[],uv=[],ix=[],w=rows[0].length
    rows.forEach((row,i)=>row.forEach((p,j)=>{
      const k=pos.length/3
      pos.push(...p);uv.push(j/(w-1),i/(rows.length-1))
      if(i&&j)ix.push(k-w-1,k-1,k,k-w-1,k,k-w)
    }))
    const g=new THREE.BufferGeometry()
    g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3))
    g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2))
    g.setIndex(reverse?ix.reverse():ix);g.computeVertexNormals()
    return g
  }
  function wedge(x,y,z,w,h,r,n=24){
    return span(n,t=>{
      const s=a=>Math.sign(a)*Math.abs(a)**r
      return [x,y+h*s(Math.cos(t*TAU)),z+w*s(Math.sin(t*TAU))]
    })
  }
  // Station X, height, half-width, half-depth. The crown sweeps
  // back along the arch.
  const stem=[[1000,694,30,39],[998,711,24,34],[993,717,17,29],[984,735,13,25],
    [975,756,12,24],[962,800,12,24],[951,830,14,24],[944,853,19,25],
    [939,872,27,26],[936,886,39,26],[934,899,55,26],[933,907,78,26],
    [932,914,108,26],[931,920,151,25],[930,929,177,21],[930,946,152,17]]
  const rings=stem.map(([x,y,w,r])=>span(32,t=>{
    const z=w*Math.sin(t*TAU)
    return [x+r*Math.cos(t*TAU)-.0021*z*z,y-.00036*z*z-14*smooth(.0,1,(y-812)/100),z]
  }))
  const optics=optical?visorOptics(skin(rings).scale(.001,.001,.001),halfIPD*.001,
    number('pupil',1,8,3)*.001,number('focus',.3,500,35),number('fix',.8,500,35)):null
  // Resolve the halo at the scale of the driver's hands. A full track
  // shadow texel can span the entire post. Use the same centreline as
  // the visible tube and approximate the tapered post with short capsules.
  const rail=[[-95,483,315],[-45,659,308],[155,805,299],[405,860,290],
    [635,888,267],[798,911,217],[890,924,135],[930,929,0]]
  const hoop=rail.concat(rail.slice(0,-1).reverse().map(([x,y,z])=>[x,y,-z]))
  const haloBars=[]
  function segment(a,b,r){
    haloBars.push([new V(...a).multiplyScalar(.001),new V(...b).multiplyScalar(.001),r*.001])
  }
  const arc=path(hoop).getSpacedPoints(26).map(v=>v.toArray())
  for(let i=1;i<arc.length;i++)segment(arc[i-1],arc[i],27.6)
  // A pair of narrower bars preserves the slim face of the post.
  segment([998,695,0],[989,716,0],20)
  for(const side of [-1,1]){
    segment([987+side*10,716,0],[946+side*10,847,0],12)
    segment([945,844,0],[937,876,side*20],16)
    segment([939,873,side*16],[917,894,side*76],16)
    segment([917,894,side*76],[885,900,side*137],15)
  }
  // Project the tube axes once per chassis pose. Depth along the
  // light ray keeps a hand in front of a bar out of its shadow.
  const sunView=new THREE.Matrix4(), inverse=new THREE.Matrix4(), basis=new THREE.Matrix4()
  // Five adjacent axes share a projected rectangle. Most pixels
  // can skip all the narrow tests, even in the cockpit.
  const groups=Math.ceil(haloBars.length/5)
  const barSize=haloBars.length*8+groups*4
  // Both renderers project the actual grip, paddle and glove triangles.
  // Steering centre and two forearm segments share the halo's light space.
  const armSlot=barSize+4
  const haloLines=new Float32Array(armSlot+16),wheelView=new THREE.Matrix4()
  const gripSize=1536,gripSpan=.416,normalBias=.3,depthBias=.00021
  const xAxis=new V(), yAxis=new V(), zAxis=new V(), start=new V(), delta=new V()
  function projectHalo(body,sun,wheel){
    inverse.copy(body).invert()
    zAxis.copy(sun).transformDirection(inverse)
    xAxis.set(1,0,0)
    if(Math.abs(zAxis.x)>.95)xAxis.set(0,1,0)
    xAxis.cross(zAxis).normalize()
    yAxis.crossVectors(zAxis,xAxis)
    basis.makeBasis(xAxis,yAxis,zAxis).transpose()
    sunView.multiplyMatrices(basis,inverse)
    if(wheel){
      wheelView.multiplyMatrices(basis,wheel.matrix)
      start.setFromMatrixPosition(wheelView).toArray(haloLines,barSize)
      wheelView.setPosition(0,0,0)
      haloLines[barSize+3]=1
      for(const arm of wheel.userData.arms){
        const slot=armSlot+(arm.side<0?0:8)
        haloLines[slot+3]=.034
        start.copy(arm.wrist).applyMatrix4(wheelView)
        delta.copy(arm.elbow).applyMatrix4(wheelView).sub(start)
        start.addScaledVector(delta,.1).toArray(haloLines,slot)
        delta.multiplyScalar(.81).toArray(haloLines,slot+4)
        haloLines[slot+7]=1/delta.lengthSq()
      }
    }
    let i=0
    for(const [a,b,r] of haloBars){
      start.copy(a).applyMatrix4(basis)
      delta.copy(b).applyMatrix4(basis).sub(start)
      start.toArray(haloLines,i)
      haloLines[i+3]=r
      delta.toArray(haloLines,i+4)
      haloLines[i+7]=1/Math.max(1e-10,delta.x**2+delta.y**2)
      i+=8
    }
    for(let k=0;k<haloBars.length;k+=5){
      let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity
      for(let j=k*8;j<Math.min(k+5,haloBars.length)*8;j+=8){
        const x=haloLines[j],y=haloLines[j+1],r=haloLines[j+3]+.012
        x0=Math.min(x0,x-r,x+haloLines[j+4]-r)
        y0=Math.min(y0,y-r,y+haloLines[j+5]-r)
        x1=Math.max(x1,x+r,x+haloLines[j+4]+r)
        y1=Math.max(y1,y+r,y+haloLines[j+5]+r)
      }
      haloLines[i++]=x0;haloLines[i++]=y0;haloLines[i++]=x1;haloLines[i++]=y1
    }
  }
  // Compare each texel with the tilted receiver plane. A single depth
  // across all four neighbours shadows the sides of the thumb at grazing angles.
  function haloShader(gpu){
    const count=haloLines.length/4
    // Keep the contact filter for fine detail. Farther occluders
    // cover a wider part of the solar disc as their distance grows.
    const scalar=gpu?'let':'float',vec=gpu?'vec2f':'vec2',pixel=gpu?'vec2i':'ivec2'
    const read=at=>gpu?`textureLoad(groundDistance,${at},0).r`:`texelFetch(gripDepth,${at},0).r`
    const taps=Array.from({length:8},(_,i)=>{
      const a=i*2.399963,r=Math.sqrt((i+.5)/8)
      const offset=`${vec}(${(r*Math.cos(a)).toFixed(5)},${(r*Math.sin(a)).toFixed(5)})`
      return `step(receiver+.06,${read(pixel+'(uv+.5+radius*'+offset+')')})`
    })
    const shade=`
        ${scalar} blocked=mix(mix(cover.x,cover.y,w.x),mix(cover.z,cover.w,w.x),w.y);
        ${gpu?'var':'float'} shadow=blocked;
        if(distanceToBlocker>.12){
          ${scalar} radius=min(11.,distanceToBlocker*${.00465*gripSize/gripSpan});
          shadow=mix(blocked,(${taps.join('+')})*.125,smoothstep(.12,.32,distanceToBlocker));
        }
        light=mix(light,1.-shadow,inMap);`
    return `${gpu?'fn haloSun(world:vec3f,normal:vec3f)->f32':`uniform mat4 sunView;
    uniform vec4 haloLines[${count}];
    uniform highp sampler2D gripDepth;
    float haloSun(vec3 world,vec3 normal)`}{
      ${gpu?'let p=(scene.sunView*vec4f(world,1.)).xyz;':'vec3 p=(sunView*vec4(world,1.)).xyz;'}
      ${gpu?'var':'float'} light=1.;
      ${gpu?`let centre=scene.haloLines[${barSize/4}];let axis=(scene.sunView*vec4f(normal,0.)).xyz;
      let local=p-centre.xyz+axis*${normalBias*gripSpan/gripSize};`:`vec4 centre=haloLines[${barSize/4}];vec3 axis=mat3(sunView)*normal;
      vec3 local=p-centre.xyz+axis*${normalBias*gripSpan/gripSize};`}
      ${scalar} inMap=centre.w*(1.-smoothstep(.187,.204,max(abs(local.z),max(abs(local.x),abs(local.y)))));
      if(inMap<1.){for(${gpu?'var':'int'} j=0;j<${groups};j++){
        ${gpu?'let box=scene.haloLines':'vec4 box=haloLines'}[${barSize/4-groups}+j];
        if(p.x<box.x || p.y<box.y || p.x>box.z || p.y>box.w){continue;}
        for(${gpu?'var':'int'} i=10*j;i<min(10*j+10,${barSize/4-groups});i+=2){
          ${gpu?'let a=scene.haloLines[i];':'vec4 a=haloLines[i];'}
          ${gpu?'let b=scene.haloLines[i+1];':'vec4 b=haloLines[i+1];'}
          ${gpu?'let':'float'} t=clamp(dot(p.xy-a.xy,b.xy)*b.w,0.,1.);
          ${gpu?'let':'vec3'} q=a.xyz+t*b.xyz-p;
          // Solar half-angle and a millimetre of reconstruction filtering.
          ${gpu?'let':'float'} blur=.001+.00465*max(q.z,0.);
          light=min(light,smoothstep(a.w-blur,a.w+blur,length(vec3${gpu?'f':''}(q.xy,min(q.z,0.)))));
        }
      }
      }
      if(inMap>0. && axis.z>0.){
        ${gpu?`var distanceToBlocker=0.;
        let uv=(local.xy/${gripSpan}+0.5)*${gripSize}.0-0.5;
        let at=vec2i(floor(uv));
        let receiver=.5+(local.z+${depthBias})/${gripSpan};
        var cover=vec4f(0.);
        for(var i=0;i<4;i++){
          let tap=at+vec2i(i%2,i/2);
          let dz=dot(uv-vec2f(tap),axis.xy)*${gripSpan/gripSize}/max(.15,axis.z);
          let depth=textureLoad(groundDistance,tap,0).r;
          distanceToBlocker=max(distanceToBlocker,(depth-receiver)*${gripSpan});
          cover[i]=step(receiver+clamp(dz,-.002,.002)/${gripSpan},depth);
        }
        let w=fract(uv);
        ${shade}`:`float distanceToBlocker=0.;
        vec2 uv=(local.xy/${gripSpan}+.5)*${gripSize}.0-.5;
        ivec2 at=ivec2(floor(uv));
        float receiver=.5+(local.z+${depthBias})/${gripSpan};
        vec4 cover;
        for(int i=0;i<4;i++){
          ivec2 tap=at+ivec2(i%2,i/2);
          float dz=dot(uv-vec2(tap),axis.xy)*${gripSpan/gripSize}/max(.15,axis.z);
          float depth=texelFetch(gripDepth,tap,0).r;
          distanceToBlocker=max(distanceToBlocker,(depth-receiver)*${gripSpan});
          cover[i]=step(receiver+clamp(dz,-.002,.002)/${gripSpan},depth);
        }
        vec2 w=fract(uv);
        ${shade}`}
      }
      return light;
    }
    // The opposite forearm blocks a cone of diffuse light and casts a
    // narrower solar shadow. Distances and radii here are in metres.
    ${gpu?'fn sleeveLight(world:vec3f,normal:vec3f,left:bool)->vec2f':
      'vec2 sleeveLight(vec3 world,vec3 normal,bool left)'}{
      ${gpu?`let i=select(${armSlot/4},${armSlot/4+2},left);
      let a=scene.haloLines[i];
      let b=scene.haloLines[i+1];
      if(a.w==0.){return vec2f(1.);}
      let r=a.xyz+scene.haloLines[${barSize/4}].xyz-(scene.sunView*vec4f(world,1.)).xyz;
      let n=(scene.sunView*vec4f(normal,0.)).xyz;`:
      `int i=left?${armSlot/4+2}:${armSlot/4};
      vec4 a=haloLines[i],b=haloLines[i+1];
      if(a.w==0.)return vec2(1.);
      vec3 r=a.xyz+haloLines[${barSize/4}].xyz-(sunView*vec4(world,1.)).xyz;
      vec3 n=mat3(sunView)*normal;`}
      ${gpu?'let':'float'} u=clamp(-dot(r,b.xyz)*b.w,0.,1.);
      ${gpu?'let':'vec3'} q=r+u*b.xyz;
      ${gpu?'let':'float'} d=max(length(q),.0001);
      ${gpu?'let':'float'} facing=dot(n,q)/d;
      // Projected width falls as 1/d. Beyond half the forearm length
      // the finite span reduces the visible solid angle to 1/d².
      ${gpu?'let':'float'} width=min(1.,(a.w+.005*u)/d);
      ${gpu?'let':'float'} diffuse=width*min(1.,.128/d)*max(0.,facing);
      ${gpu?'let':'float'} t=clamp(-dot(r.xy,b.xy)/max(1.e-9,dot(b.xy,b.xy)),0.,1.);
      ${gpu?'let':'vec3'} v=r+t*b.xyz;
      ${gpu?'let':'float'} gap=length(vec3${gpu?'f':''}(v.xy,min(v.z,0.)));
      ${gpu?'let':'float'} solar=smoothstep(0.,.008,.038+.005*t-gap)*smoothstep(-.45,0.,facing);
      return vec2${gpu?'f':''}(1.)-vec2${gpu?'f':''}(solar,diffuse);
    }`
  }
  // Batch the fixed cockpit occluders once, relative to the steering
  // centre. They share the solar map with the wheel but never its roll.
  const surround=new THREE.BufferGeometry()
  function shadowShell(shapes){
    const vertices=[],indices=[]
    for(const [g,,mirror] of shapes)for(const sign of mirror?[-1,1]:[1]){
      const offset=vertices.length/3,p=g.attributes.position
      for(let j=0;j<p.count;j++)
        vertices.push(p.getX(j)-origin.x*.001,p.getY(j)-origin.y*.001,sign*p.getZ(j))
      for(const i of g.index.array)indices.push(offset+i)
    }
    surround.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3))
    surround.setIndex(indices)
  }
  function fit(parts,far,...panels){
    const add=(g,k='pod',mirror=false)=>parts.push([g.scale(.001,.001,.001),k,mirror])
    // A single sidepod triangle spans 446 mm. Clip at the opening
    // itself so neither its inboard tip nor a hole survives the cut.
    for(const g of panels){
      const p=g.attributes.position,ids=g.index.array,n=g.attributes.normal,vertices=[],normals=[],indices=[]
      function keep(poly){
        if(poly.length<3)return
        const start=vertices.length/3
        for(const v of poly){vertices.push(...v.toArray());normals.push(...v.n.toArray())}
        for(let i=2;i<poly.length;i++)indices.push(start,start+i-1,start+i)
      }
      for(let i=0;i<ids.length;i+=3){
        let poly=[0,1,2].map(j=>Object.assign(new V().fromBufferAttribute(p,ids[i+j]),{n:new V().fromBufferAttribute(n,ids[i+j])}))
        for(const edge of [v=>v.y-.18,v=>v.x-.06,v=>1.01-v.x,v=>.224-v.z,v=>.224+v.z]){
          const inside=[],outside=[]
          let prev=poly.at(-1)
          for(const v of poly){
            const a=edge(prev),b=edge(v)
            if((a>0)!==(b>0)){
              const mid=prev.clone().lerp(v,a/(a-b))
              mid.n=prev.n.clone().lerp(v.n,a/(a-b)).normalize()
              inside.push(mid);outside.push(mid)
            }
            ;(b>0?inside:outside).push(v)
            prev=v
          }
          keep(outside);poly=inside
          if(!poly.length)break
        }
      }
      g.setIndex(indices)
      g.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3))
      g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3))
    }
    const haloStart=parts.length
    // Keep the original vertex order for baked light. Only the center
    // post changes material when the camera moves inside the helmet.
    add(tube(hoop,28,far?24:76,far?6:14),far?'pod':'arch')
    add(skin(rings),far?'pod':'pillar')
    // Continuous rounded coaming, from the seat round the dash.
    const edge=path([[86,633,221],[320,664,211],[560,684,201],[710,696,193],
      [823,701,191],[897,705,177],[942,707,132],[963,708,64],[966,709,0]])
    const stations=span(far?13:44,t=>{
      const p=edge.getPoint(t),d=edge.getTangent(t),out=t===1?new V(1,0,0):new V(-d.z,0,d.x).normalize()
      const row=(a,b)=>p.clone().addScaledVector(out,a).add(new V(0,b,0)).toArray()
      const reach=110+52*t
      return {row,top:[[0,-12],[0,-5],[2,-1],[6,1],[16,1],[reach*.62,-4],[reach*.87,-11],[reach,-29],[reach+7,-51],[reach-14,-120]].map(q=>row(...q)),
        inner:[[24,-551+304*smooth(.55,.77,t)],[14,-235+28*smooth(.58,.79,t)],[0,-69],[-3,-25],[-3,-16],[0,-12]].map(q=>row(...q))}
    })
    const rimStart=parts.length
    add(skin(stations.map(s=>s.top),true),'pod',true)
    add(skin(stations.map(s=>s.inner),true),'carbon',true)
    if(!far){
      add(tube(stations.map(s=>s.row(-1,-12)),2,40),'dark',true)
      add(tube(stations.slice(22,36).map(s=>s.row(-5,-44)),2,14),'dark',true)
      for(const i of [16,22,28]){
        const [x,y,z]=stations[i].row(-4,-57)
        add(new THREE.CylinderGeometry(6,6,3,12).rotateX(Math.PI/2).translate(x,y,z),'ti',true)
        add(new THREE.CylinderGeometry(3,3,2,6).rotateX(Math.PI/2).translate(x,y,z-2),'dark',true)
      }
    }
    // The dash ends above the shins. The heel rest is lower than
    // the knees and the seat pan runs all the way under the pelvis.
    add(box(929,538,0,58,270,416),'dark')
    add(box(811,96,0,1246,23,422),'dark')
    add(box(1450,328,0,18,455,362),'dark')
    // Close the sightline past either calf when the wheel turns.
    add(box(1107,256,182,686,323,40),'dark',true)
    add(box(1236,194,0,326,26,332),'dark')
    const pan=[[78,571],[112,519],[134,490],[176,434],[220,376],[268,312],
      [321,242],[365,184],[404,130],[431,113],[461,110],[516,114],
      [568,134],[634,148],[694,166],[745,193],[806,226],[856,234],[925,222]]
    add(skin(pan.map(([x,y])=>span(16,t=>{
      const z=(2*t-1)*198
      return [x,y+Math.max(0,Math.abs(z)-154)**2*.009,z]
    })),true),'dark')
    add(box(39,653,0,54,163,399),'dark')
    add(tube([[61,683,192],[190,691,190],[297,685,191],[362,676,201]],32,15,12),'dark',true)
    for(const [x,x2,r,k] of [[21,43,36,'ti'],[43,61,42,'dark'],[61,261,25,'carbon']]){
      add(new THREE.CylinderGeometry(r,r,x2-x,18).rotateZ(-Math.PI/2+rake).translate(...column((x+x2)/2).toArray()),k)
    }
    // Rolled mirror housings, recessed glass and twin-section stalks.
    const mirrorStart=parts.length
    const casing=[[1067,80,28],[1066,84,32],[1069,88,35],[1078,90,36],
      [1103,86,34],[1133,68,28],[1158,35,14],[1165,.1,.1]]
    add(skin(casing.map(([x,w,h])=>wedge(x,glassY,glassZ,w,h,.41,32)),true),'pod',true)
    add(skin([wedge(1070,glassY,glassZ,78,26,.4,32),wedge(1067,glassY,glassZ,80,28,.41,32)],true),'dark',true)
    const glass=skin([wedge(1068,glassY,glassZ,.01,.01,.4,32),wedge(1070,glassY,glassZ,78,26,.4,32)],true)
    const {normal,position}=glass.attributes
    for(let i=0;i<normal.count;i++){
      const v=new V(-1,(position.getY(i)-glassY)/360-.025,(position.getZ(i)-glassZ)/360-.195).normalize()
      normal.setXYZ(i,...v.toArray())
    }
    add(glass,'mirror',true)
    const foot=glassZ-48
    add(tube([[1099,glassY-24,foot],[1097,691,foot],[1091,650,foot],[1071,634,foot-20],[998,630,284],[930,622,237]],12,18,10),'pod',true)
    add(tube([[1106,658,foot],[1080,601,foot+10],[977,502,foot+20]],9,10),'pod',true)
    if(!far && !surround.index)
      shadowShell([...parts.slice(haloStart,rimStart+2),...parts.slice(mirrorStart)])
  }
  // Share the same vertices and baked light. Outside the helmet the arch,
  // post and cockpit rim take one draw, even on a full grid.
  function exteriorShell({geo,keys}){
    const shell=new THREE.BufferGeometry()
    shell.attributes=geo.attributes
    shell.index=geo.index
    shell.boundingSphere=geo.boundingSphere
    const pod=keys.indexOf('pod')
    for(const {start,count,materialIndex} of geo.groups){
      const key=keys[materialIndex],prev=shell.groups.at(-1)
      const slot=key==='arch'||key==='pillar'?pod:materialIndex
      if(prev?.materialIndex===slot)prev.count+=count
      else shell.addGroup(start,count,slot)
    }
    return shell
  }
  // At road height each eye sees past the narrow post. Soften its edges
  // and keep the broad joints solid. Both shaders use chassis meters.
  function postFade(gpu){
    const decl=gpu?'let':'float'
    return `${decl} cap=max(1.-smoothstep(.708,.748,h),smoothstep(.828,.898,h));
      return mix(strength*smoothstep(.08,.82,abs(facing)),1.,cap*cap);`
  }
  function visorPaint(paint){
    if(solid || (optical && side))return paint
    const m=paint.clone()
    m.transparent=true
    m.depthWrite=false
    // A value below one selects transparent car paint in native-scene.
    m.opacity=stereo ? .5 : .205
    m.userData.binocular=stereo
    m.customProgramCacheKey=()=>stereo?'visor-binocular':'visor-post'
    if(!nativeMode){
      // Preserve the motion and lighting of the road seen through the post.
      m.blending=THREE.CustomBlending
      m.blendSrcAlpha=THREE.ZeroFactor
      m.blendDstAlpha=THREE.OneFactor
      m.onBeforeCompile=shader=>{
        paint.onBeforeCompile(shader)
        if(stereo){
          shader.uniforms.postRows={value:optics.rows}
          shader.fragmentShader=optics.shader(false)+'\n'+shader.fragmentShader.replace(
            '#include <dithering_fragment>','#include <dithering_fragment>\n gl_FragColor.a=binocularPost(vObj);')
          return
        }
        shader.fragmentShader=`float postAlpha(float h,float facing,float strength){${postFade(false)}}\n`+
          shader.fragmentShader.replace('#include <dithering_fragment>',
            '#include <dithering_fragment>\n gl_FragColor.a=postAlpha(vObj.y,dot(normalize(vObjN),normalize(vObjV)),opacity);')
      }
    }
    return m
  }
  // WebGL uses alpha 2–3 to track cockpit motion through the shutter.
  // Without the tag a dash 40 cm away streaks like stationary scenery.
  function ridesWithCar(material){
    if(!nativeMode)material.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace('#include <fog_fragment>',
        '#include <fog_fragment>\n gl_FragColor.a=3.;')
    }
    return material
  }
  function brow(){
    const edge=span(36,t=>{
      const u=2*t-1
      const x=eye.x+181-42*u*u, y=eye.y+19+7*u*u, z=149*u
      return [[x,y+94,z],[x-4,y+4,z],[x,y,z],[x+9,y+2,z],[x+16,y+29,z]]
    })
    const m=new THREE.MeshBasicMaterial({color:0x100608,side:THREE.DoubleSide})
    return new THREE.Mesh(skin(edge).scale(.001,.001,.001),ridesWithCar(m))
  }
  const mounts={axis:[0,0,0],front:[-18,0,0],collar:[21,0,0],shaft:[261,0,0]}
  for(const [key,p] of Object.entries({eye,leftEye:new V(eye.x,eye.y,-halfIPD),rightEye:new V(eye.x,eye.y,halfIPD),
    leftStalk:new V(930,622,-237),rightStalk:new V(930,622,237),
    leftBrace:new V(977,502,-(glassZ-28)),rightBrace:new V(977,502,glassZ-28),
    post:new V(...stem[0].slice(0,2),0),leftRail:new V(-95,483,-315),rightRail:new V(-95,483,315),
    leftGlass:new V(1068,glassY,-glassZ),rightGlass:new V(1068,glassY,glassZ),seat}))mounts[key]=local(p).toArray()
  return {optics,stereo,hidePost:stereo || (optical && mode==='clear'),fit,exteriorShell,visorPaint,postFade,gripSize,gripSpan,wheelView,surround,basis,haloBars,sunView,haloLines,projectHalo,haloShader,ridesWithCar,mm,box,tube,skin,span,brow,close,eye:mm(eye),down,fov:360/Math.PI*Math.atan(360/f),mounts,origin,rake}
}

// Single-screen approximation. Project both opaque post silhouettes into the
// same fixation plane. The colour pass is one layer, even at the wide joints.
function visorOptics(mesh,halfIPD,pupil,focus,fix){
  const V=THREE.Vector3, centre=new V(), forward=new V(), right=new V()
  const X=.96, low=.67, high=.97, count=160, scale=(count-1)/(high-low)
  const p=mesh.attributes.position, ids=mesh.index.array
  const y=new Float32Array(p.count), z=new Float32Array(p.count)
  // Each scan line stores [left min, left max, right min, right max].
  // The final vec4 contains the paraxial pupil footprint radius.
  const rows=new Float32Array(4*(count+1))
  function edge(a,b,slot){
    if(y[a]>y[b]){const t=a;a=b;b=t}
    const end=Math.min(count-1,Math.floor(y[b]))
    const slope=(z[b]-z[a])/(y[b]-y[a] || 1)
    for(let i=Math.max(0,Math.ceil(y[a]));i<=end;i++){
      const u=z[a]+slope*(i-y[a]), k=4*i+slot
      if(u<rows[k])rows[k]=u
      if(u>rows[k+1])rows[k+1]=u
    }
  }
  function project(c,d,r){
    for(let i=0;i<4*count;i+=2){rows[i]=1;rows[i+1]=-1}
    for(const slot of [0,2]){
      const h=slot?halfIPD:-halfIPD, denom=fix-h*d.dot(r)
      for(let i=0;i<p.count;i++){
        const a=p.getX(i)-c.x,b=p.getY(i)-c.y,e=p.getZ(i)-c.z
        // Ray from C+hR through the vertex, intersected with D.(Q-C)=fix.
        // Project that intersection back from C onto the carrier X plane.
        const shift=h*(fix-(a*d.x+b*d.y+e*d.z))/denom
        const t=(X-c.x)/(a-shift*r.x)
        y[i]=(c.y+t*(b-shift*r.y)-low)*scale
        z[i]=c.z+t*(e-shift*r.z)
      }
      for(let i=0;i<ids.length;i+=3){
        const a=ids[i],b=ids[i+1],e=ids[i+2]
        edge(a,b,slot);edge(b,e,slot);edge(e,a,slot)
      }
    }
    for(let k=0;k<4*count;k+=2)if(rows[k]>rows[k+1])rows[k]=rows[k+1]=0
    rows[4*count]=.5*pupil*Math.abs(1-(X-c.x)/focus)
    return rows
  }
  function update(cam,body,head,still){
    body.updateWorldMatrix(true,false)
    worldToBody.copy(body.matrixWorld).invert()
    centre.copy(cam.position).applyMatrix4(worldToBody)
    cam.getWorldDirection(forward).transformDirection(worldToBody)
    right.set(0,0,1)
    if(!still)right.applyQuaternion(head.quaternion)
    project(centre,forward,right)
  }
  const worldToBody=new THREE.Matrix4()
  function shell({geo,keys}){
    const out=new THREE.BufferGeometry()
    out.attributes=geo.attributes;out.index=geo.index;out.boundingSphere=geo.boundingSphere
    for(const g of geo.groups)if(keys[g.materialIndex]!=='pillar')
      out.addGroup(g.start,g.count,g.materialIndex)
    return out
  }
  function panel(material){
    const g=new THREE.PlaneGeometry(.56,high-low).rotateY(-Math.PI/2).translate(X,(low+high)/2,0)
    const m=new THREE.Mesh(g,material)
    m.visible=false
    m.receiveShadow=true
    return m
  }
  function lens(cam){
    // Existing film shaders use *radius* at 720 lines, then scale by H/720.
    // f_px * pupil/2 * |1/z - 1/focus|, with z the view-axis depth.
    return [focus,180*cam.projectionMatrix.elements[5]*pupil/focus,32,1]
  }
  function shader(gpu){
    const v=gpu?'vec4f':'vec4', f=gpu?'let':'float', digits=n=>n.toFixed(8)
    // The edge ramp approximates a circular pupil's segment area. An
    // additional half-pixel footprint stabilizes a sharply focused post.
    return (gpu?`
      fn postRow(j:i32)->vec4f {return obj.bones[j/4][j%4];}
      fn binocularPost(p:vec3f)->f32 {`:`
      uniform vec4 postRows[${count+1}];
      vec4 postRow(int j){return postRows[j];}
      float binocularPost(vec3 p){`)+`
        ${f} t=clamp((p.y-${digits(low)})*${digits(scale)},0.,${count-1}.);
        ${gpu?'let j=min(i32(t)':'int j=min(int(t)'},${count-2});
        ${gpu?'let':'vec4'} edges=mix(postRow(j),postRow(j+1),t-${gpu?'f32':'float'}(j));
        ${f} rad=max(.000001,postRow(${count}).x+.5*fwidth(p.z));
        ${gpu?'let':'vec4'} occ=smoothstep(${v}(-rad),${v}(rad),${v}(p.z)-edges);
        return .5*((occ.x-occ.y)+(occ.z-occ.w));
      }`
  }
  return {rows,project,update,shader,lens,panel,shell,X,low,high,count,halfIPD,pupil,focus,fix}
}

// [lower L, lower R, upper L, upper R], degrees at 10-degree azimuth
// intervals. First-hit limits of HELMET_MESH's visor, rounded outwards
// by half the sampling step and symmetrised at zero. See optics-bench.
function visorOpening(gpu,search){
  const args=new URLSearchParams(search)
  if(!visorOpticsEnabled(args) || args.has('close'))return ''
  const vec=gpu?'vec4f':'vec4', scalar=gpu?'let':'float', pair=gpu?'vec2f':'vec2'
  const samples=[[-39,-39,10.5,10.5],[-37.5,-40.5,10.5,9.5],[-35.5,-41.5,10.5,9.5],
    [-33.5,-42.5,9.5,7.5],[-31.5,-42.5,8.5,6.5],[-29.5,-42.5,6.5,4.5]]
  let limits=vec+'('+samples[0].map(v=>v.toFixed(1)).join(',')+')'
  for(let i=1;i<samples.length;i++)
    limits=`mix(${limits},${vec}(${samples[i].join(',')}),clamp(abs(az)*.1-${i-1}.,0.,1.))`
  // Inverse pitch rotation. The standard camera looks down by atan(131/628).
  const down=131/628, hyp=Math.hypot(1,down)
  const eye=args.has('left')?'1.':args.has('right')?'0.':'.5'
  const pupil=Number(args.get('pupil')),focus=Number(args.get('focus'))
  const radius=.5*(pupil>=1&&pupil<=8?pupil:3)*.001*Math.abs(1/.0514-1/(focus>=.3&&focus<=500?focus:35))*180/Math.PI
  return `
    ${scalar} az=57.29578*atan(slope.x*${hyp}/max(.01,1.+${down}*slope.y));
    ${scalar} el=57.29578*atan((slope.y-${down})/length(${pair}(1.+${down}*slope.y,${hyp}*slope.x)));
    ${gpu?'let':'vec4'} lim=${limits};
    ${gpu?'let':'vec2'} gap=min(lim.zw-${pair}(el),${pair}(el)-lim.xy);
    ${gpu?'let':'vec2'} through=smoothstep(${pair}(-${radius.toFixed(6)}),${pair}(${radius.toFixed(6)}),gap);
    ${scalar} seal=1.-mix(through.y,through.x,mix(1.-${eye},${eye},step(0.,az)));`
}
