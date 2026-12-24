// Wheel coordinates in mm. +X forward, +Y up, +Z right. The fairing
// stations use level chassis datums. Only the mount carries column rake.
function cockpitGeometry(){
  const V=THREE.Vector3, args=new URLSearchParams(globalThis.location?.search)
  const close=args.has('close'), solid=args.has('solid')||args.get('halo')==='solid'||args.has('left')||args.has('right')
  // Recess the front face 70 mm and trim the bottom above the floor.
  const seat=new V(177,481,0).add(new V(-55,28,0).applyAxisAngle(new V(0,0,1),.49))
  const rake=-.1943, origin=new V(735,645,0), axis=new V(0,0,1)
  const eye=new V(close?372:352.2,close?744:755.02,args.has('left')?-32:args.has('right')?32:0)
  const glassZ=close?416:521,glassY=close?744:760
  const f=close?935:858.15, down=(360-(close?328:248))/f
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
  // back along the arch. Both eye contours sample these same rings.
  const stem=[[1000,694,30,39],[998,711,24,34],[993,717,17,29],[984,735,13,25],
    [975,756,12,24],[962,800,12,24],[951,830,14,24],[944,853,19,25],
    [939,872,27,26],[936,886,39,26],[934,899,55,26],[933,907,78,26],
    [932,914,108,26],[931,920,151,25],[930,929,177,21],[930,946,152,17]]
  const rings=stem.map(([x,y,w,r])=>span(32,t=>{
    const z=w*Math.sin(t*TAU)
    return [x+r*Math.cos(t*TAU)-.0021*z*z,y-.00036*z*z-14*smooth(.0,1,(y-812)/100),z]
  }))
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
        for(const edge of [v=>v.y-.34,v=>v.x-.06,v=>1.01-v.x,v=>.224-v.z,v=>.224+v.z]){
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
    add(tube(hoop,28,far?24:76,far?6:14))
    add(skin(rings.slice(0,15),false),far?'pod':'pillar')
    add(skin(rings.slice(14)))
    // Continuous rounded coaming, from the seat round the dash.
    const edge=path([[86,633,221],[320,664,211],[560,684,201],[710,696,193],
      [823,701,191],[897,705,177],[942,707,132],[963,708,64],[966,709,0]])
    const stations=span(far?13:44,t=>{
      const p=edge.getPoint(t),d=edge.getTangent(t),out=t===1?new V(1,0,0):new V(-d.z,0,d.x).normalize()
      const row=(a,b)=>p.clone().addScaledVector(out,a).add(new V(0,b,0)).toArray()
      const reach=110+52*t
      return {row,top:[[0,-12],[0,-5],[2,-1],[6,1],[16,1],[reach*.62,-4],[reach*.87,-11],[reach,-29],[reach+7,-51],[reach-14,-120]].map(q=>row(...q)),
        inner:[[24,-376],[14,-235],[0,-69],[-3,-25],[-3,-16],[0,-12]].map(q=>row(...q))}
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
    add(box(929,479,0,58,388,416),'dark')
    add(box(498,306,0,967,29,462),'dark')
    add(box(0,0,0,31,315,393).rotateZ(.49).translate(...seat.toArray()),'dark')
    add(box(69,666,0,64,134,399),'dark')
    add(tube([[65,673,168],[226,675,175],[365,665,176],[475,633,201]],42,12,10),'dark',true)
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
  function focus(color){
    // Project the convex outline from each eye to a plane 35 m away,
    // then map it back to the cyclopean camera at the depth of the post.
    const data=new Uint8Array(128*4)
    for(let i=0;i<128;i++){
      const u=Math.abs((i+.5)/64-1)
      data.set([255,255,255,Math.round(255*(1-smooth(.28,1,u)))],4*i)
    }
    const map=new THREE.DataTexture(data,128,1)
    map.minFilter=map.magFilter=THREE.LinearFilter;map.needsUpdate=true
    const m=new THREE.MeshBasicMaterial({color:new THREE.Color(color).multiplyScalar(.55),
      map,transparent:true,opacity:.34,depthWrite:false,side:THREE.DoubleSide})
    const g=new THREE.Group()
    for(const e of [-32,32]){
      const rows=rings.slice(0,15).map((ring,i)=>{
        const [x]=stem[i],y=ring[0][1], d=x-eye.x
        const q=ring.map(([X,Y,Z])=>d*((Z-e)/(X-eye.x)+e/35000))
        const a=Math.min(...q),b=Math.max(...q),pad=7+(b-a)*.06
        return [[x,y,a-pad],[x,y,b+pad]]
      })
      g.add(new THREE.Mesh(skin(rows).scale(.001,.001,.001),m))
    }
    g.visible=false
    return g
  }
  const mounts={axis:[0,0,0],front:[-18,0,0],collar:[21,0,0],shaft:[261,0,0]}
  for(const [key,p] of Object.entries({eye,leftEye:new V(eye.x,eye.y,-32),rightEye:new V(eye.x,eye.y,32),
    leftStalk:new V(930,622,-237),rightStalk:new V(930,622,237),
    leftBrace:new V(977,502,-(glassZ-28)),rightBrace:new V(977,502,glassZ-28),
    post:new V(...stem[0].slice(0,2),0),leftRail:new V(-95,483,-315),rightRail:new V(-95,483,315),
    leftGlass:new V(1068,glassY,-glassZ),rightGlass:new V(1068,glassY,glassZ),seat}))mounts[key]=local(p).toArray()
  return {fit,gripSize,gripSpan,wheelView,surround,basis,haloBars,sunView,haloLines,projectHalo,haloShader,ridesWithCar,mm,box,tube,skin,span,focus,brow,close,solid,eye:mm(eye),down,fov:360/Math.PI*Math.atan(360/f),mounts,origin,rake}
}
