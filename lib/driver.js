// Decode each packed mesh straight into its final buffer.
function driverBytes(s){
  if(Uint8Array.fromBase64)return Uint8Array.fromBase64(s)
  const raw=atob(s),data=new Uint8Array(raw.length)
  for(let i=0;i<raw.length;i++)data[i]=raw.charCodeAt(i)
  return data
}
// Both fits share the same UV layout. Measurements and interpolation
// are in wheel coordinates. The left hand reverses winding along with Z.
function fitDriver(T,mode){
  const bare=mode==='bare', contact=mode==='contact';
  const bytes=driverBytes;
  const unpack=(s,type=Int16Array)=>new type(bytes(s).buffer);
  function decode(fit,side){
    const hand=bare?bareHand[side]:fit.cloth;
    const base=unpack(hand.v),n=unpack(hand.n,Int8Array),d=bytes(hand.d);
    const keys=hand.keys.map(([ids,vectors,normals,gaps])=>({
      ids:unpack(ids,Uint16Array),vectors:unpack(vectors),normals:unpack(normals),gaps:unpack(gaps)
    }));
    // The heel rolls with the forearm. Fade its influence before the
    // wrapped fingers and the thumb pad, which follow the controls.
    const m=fit.mount, heel=new Float32Array(d.length), knuckle=new Float32Array(d.length)
    const smooth=T.MathUtils.smoothstep
    for(let i=0,k=0;i<heel.length;i++,k+=3){
      if(d[i]<200)continue  // Preserve the measured 2 mm contact envelope.
      const x=base[k]*.01,y=base[k+1]*.01,z=base[k+2]*.01
      const depth=(x-1000*m[0])*m[3]+(y-1000*m[1])*m[4]+(z-1000*m[2])*m[5]
      heel[i]=(1-smooth(depth,12,65))*smooth(-x,29,54)*smooth(-y,1,43)
      // Only the back of the glove gives under load. Keep the wrap
      // around the rim and the fitted finger pads intact.
      knuckle[i]=smooth(z,142,154)*smooth(x,-11,2)*(1-smooth(x,15,31))
    }
    return {base,n,d,keys,heel,knuckle};
  }
  const fits=[decode(fittedHand.left,'left'),decode(fittedHand,'right')]
  const region=bytes(fittedHand.region), count=region.length;
  const geo=new T.BufferGeometry(), faces=unpack(fittedHand.index,Uint16Array);
  const index=new Uint16Array(faces.length*2);
  for(let i=0;i<faces.length;i++){
    index[i]=faces[i-i%3+2-i%3];
    index[i+faces.length]=faces[i]+count;
  }
  geo.setIndex(new T.BufferAttribute(index,1));
  const attr=(name,size,type=Float32Array,normalize=false)=>{
    const a=new T.BufferAttribute(new type(2*count*size),size,normalize);
    geo.setAttribute(name,a);return a;
  };
  const position=attr('position',3),normal=attr('normal',3),color=attr('color',3);
  const uv=attr('uv',2),labels=attr('region',1,Uint8Array);
  const cloth=!bare&&!contact&&mode!=='clay';
  const material=cloth
    ?new T.MeshPhysicalMaterial({vertexColors:true,sheen:1,sheenColor:new T.Color(0.41,0.41,0.41),sheenRoughness:.8})
    :new T.MeshStandardMaterial({vertexColors:true,roughness:bare?.68:.88});
  if(cloth && typeof document!=='undefined'){
    const load=name=>{
      const tex=new T.TextureLoader().load('textures/'+name+'.webp');
      tex.anisotropy=4;tex.flipY=false;return tex;
    };
    material.sheenColorMap=material.map=load('knit');
    material.map.colorSpace=T.SRGBColorSpace;
    material.bumpMap=material.roughnessMap=load('relief');
    material.bumpScale=.0008;
    material.roughness=1;
    material.userData.glove=true;
  }
  const palms=new T.Mesh(geo,material);
  const dye=new T.Color(bare?0xbc7858:cloth?0xffffff:0xa8a8a8);
  const coords=unpack(fittedHand.uv,Uint16Array);
  for(let i=0;i<count*2;i++){
    const j=i%count;
    uv.setXY(i,coords[2*j]/65535,coords[2*j+1]/65535);
    labels.setX(i,region[j]);color.setXYZ(i,dye.r,dye.g,dye.b);
  }
  const binding=cloth&&outerBinding(T,fits,geo,material);
  if(binding)palms.add(binding.edge);
  const pressure=new Float32Array(6);
  const p=new Float32Array(count*3),q=new Float32Array(count*3),gap=new Float32Array(count);
  function apply(keys,k,weight){
    if(!weight)return;
    const {ids,vectors,normals,gaps}=keys[k];
    for(let j=0;j<ids.length;j++){
      const i=ids[j];
      gap[i]+=weight*gaps[j];
      for(let m=i*3,a=j*3;m<i*3+3;m++,a++){
        p[m]+=weight*vectors[a];q[m]+=weight*normals[a]*1.27;
      }
    }
  }
  const point=new T.Vector3(),dir=new T.Vector3(),swing=new T.Quaternion();
  // Integrate the linear pose weights over a short interval either side of
  // each corner. Tangents join continuously and the pad stays inside the
  // envelope of the fitted poses. Endpoints remain exact.
  function bend(x){
    const radius=.58;
    if(x<=-radius)return 0;
    if(x>=radius)return x;
    const t=(x+radius)/(2*radius);
    return radius*t*t*t*(2-t);
  }
  function pose(arms,pulls,reach,squeeze,dial=0){
    for(let side=0;side<2;side++){
      const sign=side?1:-1;
      const {base,n,d,keys,heel,knuckle}=fits[side];
      const arm=arms?.[side], roll=arm?.roll;
      p.set(base);q.set(n);gap.set(d);
      // Sample the curved paddle travel at rest, half and full pull.
      const pull=2*pulls[side],end=Math.max(0,pull-1);
      apply(keys,keys.length-1,pull-2*end);
      apply(keys,0,end);
      if(!side){
        const step=Math.max(0,Math.min(3,reach*3));
        const lift=bend(step-1),rollIn=bend(step-2);
        apply(keys,1,step-2*lift+rollIn);
        apply(keys,2,lift-2*rollIn);
        const travel=Math.min(rollIn,2*Math.abs(dial));
        apply(keys,3,rollIn-travel);
        apply(keys,dial<0?4:5,travel);
      }
      const offset=side*count;
      // Approximate relative finger forces from PMID 9607650. Transfer
      // load to the remaining digits during shifts and thumb reaches.
      const thumb=side?0:reach, indexPull=pulls[side];
      const load=Math.min(1,(arm?.grip||0)+.72*squeeze);
      const hold=load+.16*thumb+.13*indexPull;
      pressure[0]=load;
      pressure[1]=load*(1-.62*thumb);
      pressure[2]=load*(1-.58*indexPull);
      pressure[3]=Math.min(1,1.35*hold);
      pressure[4]=Math.min(1,hold);
      pressure[5]=Math.min(1,.6*hold);
      for(let i=0,j=0;i<count;i++,j+=3){
        const at=i+offset;
        point.set(p[j]*.00001,p[j+1]*.00001,sign*p[j+2]*.00001);
        dir.set(q[j],q[j+1],sign*q[j+2]).normalize();
        if(roll && roll.w<1 && heel[i]){
          const w=heel[i];
          swing.set(w*roll.x,w*roll.y,w*roll.z,1+w*(roll.w-1)).normalize();
          point.sub(arm.pivot).applyQuaternion(swing).add(arm.pivot)
          dir.applyQuaternion(swing)
        }
        const effort=pressure[region[i]];
        if(knuckle[i]&&!bare&&gap[i]>=200)point.z-=sign*.00055*knuckle[i]*effort;
        point.toArray(position.array,at*3);dir.toArray(normal.array,at*3);
        if(cloth){
          color.array[at*3+1]=gap[i]*.01;
          color.array[at*3+2]=.28+.72*effort;
        }else if(contact){
          dye.setHex(gap[i]<25?0xffa520:gap[i]<100?0x14e2bc:0x374259);
          color.setXYZ(at,dye.r,dye.g,dye.b);
        }
      }
    }
    position.needsUpdate=normal.needsUpdate=true;
    if(cloth){
      binding.update();
      material.userData.updateSky?.(pulls,reach);
    }
    if(cloth||contact)color.needsUpdate=true;
  }
  return {palms,pose,contact};
}

// Cloth vertices carry sky visibility, hardware clearance in mm and
// grip effort. Only a small subset changes sky visibility during a shift.
function lightGrip(T,palms,wheel){
  const m=palms.material
  if(!m.userData.glove||typeof gripLight==='undefined')return
  const color=palms.geometry.attributes.color
  const bytes=driverBytes
  const base=bytes(gripLight.rest)
  if(base.length!==color.count)throw Error('Rebake grip lighting for this glove')
  color.setUsage(T.DynamicDrawUsage)
  for(let i=0;i<base.length;i++)color.setX(i,base[i]/255)
  const shift=bytes(gripLight.shift),thumb=bytes(gripLight.reach)
  const half=color.count/2
  m.userData.updateSky=(pulls,reach)=>{
    for(const data of [shift,thumb]){
      for(let j=0;j<data.length;j+=4){
        const i=data[j]+256*data[j+1]
        const travel=2*(data===thumb?reach:pulls[i<half?0:1])
        const mid=data[j+2]
        const value=travel<1?base[i]+(mid-base[i])*travel:mid+(data[j+3]-mid)*(travel-1)
        color.setX(i,value/255)
      }
    }
  }
  // Preserve the wheel's printed colors. Both grips share one vertex buffer.
  const rubber=bytes(gripLight.rubber),tint=bytes(gripLight.returnLight),seen=new Set()
  if(tint.length!==rubber.length*2)throw Error('Rebake glove reflections')
  const g=wheel.geometry,rgb=g.attributes.color
  for(const [start,end] of wheel.userData.ranges.grip){
    for(let j=start;j<end;j++){
      const i=g.index.getX(j)
      if(seen.has(i))continue
      const k=seen.size,gain=.2+.8*rubber[k]/255
      seen.add(i)
      // Near-black rubber needs one albedo channel. The two remaining
      // channels carry incident light from the dyed knit and neutral trim.
      rgb.setXYZ(i,rgb.getX(i)*gain,(tint[2*k]/255)**2,(tint[2*k+1]/255)**2)
    }
  }
  if(seen.size!==rubber.length)throw Error('Rebake lighting for this steering wheel')
  const compile=m.onBeforeCompile
  m.customProgramCacheKey=()=>'grip-light'
  m.onBeforeCompile=(shader,renderer)=>{
    compile.call(m,shader,renderer)
    shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>','')
      .replace('#include <normal_fragment_maps>',`
        vec3 weave=texture2D(bumpMap,vBumpMapUv).rgb;
        float effort=vColor.b;
        float patchLoad=(1.-smoothstep(.18,1.85,vColor.g))*effort;
        float height=bumpScale*(weave.r-.4)*(1.-.78*patchLoad)
          +.0011*(weave.b-.5)*effort-.00065*patchLoad;
        vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
        vec3 u=cross(dy,normal),w=cross(normal,dx);
        float det=dot(dx,u);
        vec3 grad=(u*dFdx(height)+w*dFdy(height))*sign(det)/max(1.e-9,abs(det));
        normal=normalize(normal-grad/(1.+length(grad)));
        roughnessFactor=clamp(roughnessFactor-.1*patchLoad,.32,1.);
        diffuseColor.rgb*=1.+.42*(weave.b-.5)*effort;`)
      .replace('#include <aomap_fragment>',`
        float visibleSky=mix(.12,1.,vColor.r);
        reflectedLight.indirectDiffuse*=visibleSky;
        reflectedLight.indirectSpecular*=visibleSky;`)
  }
}

// Cut the reinforcement from the same pattern as the glove. Keep both
// UV islands at a seam coincident, including the folded-under border.
function outerBinding(T,fits,source,cloth){
  const anchors=[],lift=[],uv=[],rgb=[],tri=[]
  const smooth=T.MathUtils.smoothstep
  const count=source.attributes.uv.count/2,faces=source.index.array
  for(const [side,fit] of fits.entries()){
    const sign=side?1:-1
    const mark=new Int32Array(count).fill(-1)
    const h=new Float32Array(count)
    for(let i=0;i<count;i++){
      const x=fit.base[3*i]*.01,y=fit.base[3*i+1]*.01,z=fit.base[3*i+2]*.01
      const centre=.84*y-23
      const width=x-centre
      const band=smooth(y,-51,-27)*(1-smooth(y,18,30))
      const wrap=smooth(z-.24*x,141,155)*(1-smooth(Math.abs(width),8,21))
      const fold=(side?4.7:3.45)+(side?4.1:3)*smooth(y,side?-4:4,13)+(side?2.1:6.1)*(1-smooth(y,-26,-6))
      h[i]=band*wrap*fold-.45
    }
    const start=side*faces.length/2
    for(let k=start;k<start+faces.length/2;k+=3){
      if(h[faces[k]%count]<=0&&h[faces[k+1]%count]<=0&&h[faces[k+2]%count]<=0)continue
      for(let j=k;j<k+3;j++){
        const i=faces[j]%count
        if(mark[i]<0){
          mark[i]=anchors.length
          anchors.push(faces[j])
          lift.push(sign*h[i]*.001)
          uv.push(source.attributes.uv.getX(i),source.attributes.uv.getY(i))
          rgb.push(1,1,1)
        }
        tri.push(mark[i])
      }
    }
  }
  const g=new T.BufferGeometry()
  const p=new T.BufferAttribute(new Float32Array(anchors.length*3),3)
  g.setAttribute('position',p)
  g.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setIndex(tri)
  // The stitched border follows the same moving vertices as the glove.
  function update(){
    const base=source.attributes.position
    for(let j=0;j<anchors.length;j++){
      const i=anchors[j]
      p.setXYZ(j,base.getX(i),base.getY(i),base.getZ(i)+lift[j])
    }
    p.needsUpdate=true
    g.computeVertexNormals()
  }
  const m=cloth.clone()
  m.userData={suit:true}
  const edge=new T.Mesh(g,m)
  edge.receiveShadow=true
  return {edge,update}
}
