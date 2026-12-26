// The jacket, limbs and cuffs share the seated model’s joint frames in millimetres.
// The whole suit stays in chassis space, including the boots and collar.
function scanDriver(T,wheel,neck={x:.267,y:.67}){
  const {Vector3:V,Quaternion:Q,Matrix4:M,MathUtils:{smoothstep:ease}}=T
  const {rig,position,index,uv,skin}=seatedScan
  const weld=new Uint32Array(driverBytes(seatedScan.weld).buffer)
  const points=new Int16Array(driverBytes(position).buffer)
  const joints=driverBytes(skin)
  const geo=new T.BufferGeometry()
  const dynamic=()=>new T.BufferAttribute(new Float32Array(points.length),3).setUsage(T.DynamicDrawUsage)
  const pos=dynamic(), normal=dynamic()
  geo.setAttribute('position',pos)
  geo.setAttribute('normal',normal)
  const steps=new Int16Array(driverBytes(index).buffer),corners=new Uint32Array(steps.length)
  for(let i=0,corner=0;i<steps.length;i++)corners[i]=corner+=steps[i]
  geo.setIndex(new T.BufferAttribute(corners,1))
  geo.setAttribute('uv',new T.BufferAttribute(new Uint16Array(driverBytes(uv).buffer),2,true))
  // Keep the original UV layout. These two flags identify the sleeve
  // and which arm blocks its light, independently of the texture.
  const colors=new Float32Array(points.length)
  for(let i=0;i<pos.count;i++){
    const bone=joints[2*i]
    colors[3*i]=bone>=5?1:0
    colors[3*i+1]=bone%2
  }
  geo.setAttribute('color',new T.BufferAttribute(colors,3))
  const fabric=raceTextile(T)
  const hood=raceHead(T,fabric.map,neck)
  const body=new T.Mesh(geo,fabric)
  body.name='Driver'
  body.receiveShadow=true
  body.frustumCulled=false
  const x=new V(1,0,0),z=new V(0,0,1)
  const head=new V(neck.x*1000,neck.y*1000,0)
  const column=wheel.position.clone().multiplyScalar(1000)
  const rake=new Q().setFromAxisAngle(z,wheel.rotation.z)
  const rim=new Q(),unwind=new Q()
  // The centre of the grip sits 42 mm beyond the wrist joint.
  const palm=42
  const arms=rig.map(({arm,ankle},i)=>{
    const [s,e,w]=arm.map(p=>new V(...p)),side=i?1:-1
    const m=i?fittedHand.mount:fittedHand.left.mount
    const socket=new V(m[0],m[1],m[2]*side)
    const hand=new V(m[3],m[4],m[5]*side)
    return {side,s,e,w,ankle:new V(...ankle),socket,hand,
      upper:e.distanceTo(s),lower:w.distanceTo(e),
      humerus:e.clone().sub(s).normalize(),radius:w.clone().sub(e).normalize(),
      pivot:socket.clone().addScaledVector(hand,palm*.001),roll:new Q(),
      shoulder:new V(),elbow:new V(),wrist:new V(),axis:new V()}
  })
  // Each transform maps a joint in the seated model to its live position.
  const transform=Array.from({length:9},()=>new M())
  const base=[0,0,1,0,0,1,1,5,6]
  const twist=Array.from({length:2},()=>Array.from({length:256},()=>new M()))
  const delta=new V(),q=new Q(),pronation=new Q()
  function place(matrix,rotation,from,to){
    delta.copy(from).applyQuaternion(rotation).negate().add(to)
    matrix.makeRotationFromQuaternion(rotation).setPosition(delta)
  }
  const direction=new V()
  function solve(i,angle,brake,bump,drag){
    const arm=arms[i]
    const {side,s,e,w,upper,lower,shoulder:S,elbow:E,wrist:W,hand,roll,pivot,axis:f}=arm
    const turn=side*angle, raised=ease(-turn,0,1.62), over=ease(Math.abs(turn),1.12,3)
    const down=ease(turn,0,1.4)
    arm.grip=.45*ease(Math.abs(angle),0,1.6)+.13*down
    S.copy(s).applyMatrix4(transform[1])
    // Keep the shoulder against the seat as the lower arm folds.
    S.x+=2*raised+12*down+over*(13+5*down+12*raised)+18*ease(turn,0,.84)*(1-over)
    S.y+=8*raised-5*down+over*(6*raised-12*down)
    S.z-=side*(4*raised+7*over)
    // Reach the fixed point inside the palm, then step back along
    // the forearm to the cuff. The elbow can bend without a kink at the wrist.
    const reachLength=lower+palm
    W.copy(pivot).multiplyScalar(1000).applyQuaternion(rim).add(column)
    // Protract the shoulder before the elbow would straighten. Solve
    // the two intersecting spheres without stretching either bone.
    const reach=Math.sqrt((upper+reachLength-9)**2-(W.y-S.y)**2-(W.z-S.z)**2)
    const gap=reach-W.x+S.x
    if(gap<14)S.x+=gap< -14?-gap:(14-gap)**2/56
    direction.subVectors(W,S)
    const span=direction.length()
    direction.divideScalar(span)
    const along=(span*span+upper*upper-reachLength*reachLength)/(2*span)
    const drop=Math.sqrt(Math.max(0,upper*upper-along*along))
    // At a hairpin the rising arm leads over the opposite elbow.
    const spread=-.06+.16*down-.13*raised+.51*ease(turn,.44,1.92)+over*(1.98*raised-.45*down)
    E.set(0,-Math.cos(spread),side*Math.sin(spread)).projectOnPlane(direction)
      .setLength(drop).addScaledVector(direction,along).add(S)
    f.subVectors(W,E).normalize()
    W.addScaledVector(f,-palm)
    roll.setFromUnitVectors(hand,delta.copy(f).applyQuaternion(unwind))
    direction.subVectors(E,S).normalize()
    arm.flex=direction.angleTo(f)*180/Math.PI
    place(transform[5+i],q.setFromUnitVectors(arm.humerus,direction),s,S)
    // Torsion spreads from the wrist along the radius. Interpolating
    // rotation instead of vertex positions keeps the cuff open at lock.
    const turnIn=.26*angle+.05*brake*side
    q.setFromUnitVectors(arm.radius,f).premultiply(pronation.setFromAxisAngle(f,turnIn))
    place(transform[7+i],q,e,E)
    // The glove turns with the rim. The sleeve rolls off near 81 degrees.
    const travel=1.46*Math.tanh(angle/1.46)-turnIn
    for(let j=0;j<256;j++){
      const t=j/255
      const swivel=t*travel+4*t*(1-t)*(drag+.026*bump)
      pronation.setFromAxisAngle(f,swivel).multiply(q)
      place(twist[i][j],pronation,w,W)
    }
  }

  const rotation=new Q(), angles=new T.Euler(),centre=new V(210,552,0),brace=new V()
  const plane=new V(),mid=new V(),pt=new V(),second=new V()
  const feet=[0,0]
  body.userData.pedals=(brake,gas)=>{
    if(feet[0]===brake && feet[1]===gas)return false
    feet[0]=brake
    feet[1]=gas
    return true
  }
  function pose(angle,brake=0,bump=0,drag=0,lean=0,gaze=0,nod=0){
    rim.copy(rake).multiply(q.setFromAxisAngle(x,angle))
    unwind.copy(rim).invert()
    brace.copy(centre).add(delta.set(6*brake,2*bump,20*lean))
    rotation.setFromEuler(angles.set(.03*Math.sin(angle),-.042*Math.sin(angle)+drag*.3,.015*brake,'YXZ'))
    place(transform[1],rotation,centre,brace)
    place(transform[2],rotation.setFromEuler(angles.set(lean,gaze,nod,'YXZ')),head,head)
    for(let i=0;i<2;i++){
      const a=arms[i].ankle
      place(transform[3+i],q.setFromAxisAngle(z,-feet[i]*(i?.142:.061)),a,a)
      solve(i,angle,brake,bump,drag)
    }
    // The common normal separates the two sleeves where the arms cross.
    const [left,right]=arms
    const cross=ease(Math.abs(angle),1.77,2.25)
    if(cross){
      plane.crossVectors(left.axis,right.axis).normalize()
      if(plane.dot(right.wrist)<plane.dot(left.wrist))plane.negate()
      mid.lerpVectors(left.wrist,right.wrist,.5)
    }
    for(let j=0,k=0;j<points.length;j+=3,k+=2){
      const bone=joints[k],w=joints[k+1]
      pt.set(points[j]*.05,points[j+1]*.05,points[j+2]*.05)
      if(bone>=9)pt.applyMatrix4(twist[bone-9][w])
      else{
        if(w<255)second.copy(pt).applyMatrix4(transform[base[bone]])
        pt.applyMatrix4(transform[bone||1])
        if(w<255)pt.lerp(second,1-w/255)
      }
      if(bone>=5){
        const side=bone%2?-1:1
        const wall=223-.045*pt.x+18*ease(pt.y,460,586)
        const excess=Math.abs(pt.z)-wall
        if(excess> -22)pt.z-=Math.sign(pt.z)*(excess+22)**2/(excess+44)
        if(cross && bone>=7){
          const fade=bone>=9?1-ease(w,104,236):ease(w,98,255)
          const distance=side*plane.dot(delta.subVectors(pt,mid))
          if(distance<6)pt.addScaledVector(plane,side*fade*cross*(6-distance)**2/(11-distance))
        }
      }
      pos.setXYZ(j/3,pt.x*.001,pt.y*.001,pt.z*.001)
    }
    pos.needsUpdate=true
    smoothSuit(geo.index.array,weld,pos.array,normal.array)
    normal.needsUpdate=true
    // Only the grip and its shadows use the rotating wheel frame.
    for(const arm of arms){
      for(const joint of [arm.shoulder,arm.elbow,arm.wrist])joint.sub(column).applyQuaternion(unwind).multiplyScalar(.001)
    }
  }
  return {body,arms,fabric,pose,hood}
}

// Share the light across texture cuts. Summing before normalizing gives
// small triangles at an inside seam the same weight per unit area.
function smoothSuit(f,weld,p,n){
  n.fill(0)
  for(let i=0;i<f.length;i+=3){
    const a=f[i]*3,b=f[i+1]*3,c=f[i+2]*3
    const x=p[b]-p[a],y=p[b+1]-p[a+1],z=p[b+2]-p[a+2]
    const u=p[c]-p[a],v=p[c+1]-p[a+1],w=p[c+2]-p[a+2]
    const dx=y*w-z*v,dy=z*u-x*w,dz=x*v-y*u
    n[a]+=dx;n[a+1]+=dy;n[a+2]+=dz
    n[b]+=dx;n[b+1]+=dy;n[b+2]+=dz
    n[c]+=dx;n[c+1]+=dy;n[c+2]+=dz
  }
  for(let i=0;i<weld.length;i+=2){
    const a=weld[i]*3,b=weld[i+1]*3
    n[b]+=n[a];n[b+1]+=n[a+1];n[b+2]+=n[a+2]
  }
  for(let i=0;i<n.length;i+=3){
    const x=n[i],y=n[i+1],z=n[i+2]
    const m=1/Math.sqrt(x*x+y*y+z*z+1e-28)
    n[i]=x*m;n[i+1]=y*m;n[i+2]=z*m
  }
  for(let i=0;i<weld.length;i+=2){
    const a=weld[i]*3,b=weld[i+1]*3
    n[a]=n[b];n[a+1]=n[b+1];n[a+2]=n[b+2]
  }
}

function raceTextile(T){
  let map=null
  if(typeof document!=='undefined'){
    map=new T.TextureLoader().load('textures/driver.webp')
    map.flipY=false
    map.colorSpace=T.SRGBColorSpace
    map.anisotropy=4
  }
  const mat=new T.MeshPhysicalMaterial({map,vertexColors:true,roughness:.77,
    sheen:1,sheenColor:new T.Color(.018,.038,.14),sheenRoughness:.8})
  mat.userData.suit=true
  return mat
}

// The face and hood share the suit's atlas. Keeping this mesh separate
// lets the onboard camera sit at eye level without looking through it.
function raceHead(T,map,neck){
  const {position,normal,index,uv}=seatedScan.hood
  const geo=new T.BufferGeometry()
  const points=new Int16Array(driverBytes(position).buffer),xyz=new Float32Array(points.length)
  for(let i=0;i<points.length;i++)xyz[i]=points[i]*.00005
  geo.setAttribute('position',new T.BufferAttribute(xyz,3))
  geo.setAttribute('normal',new T.BufferAttribute(new Int8Array(driverBytes(normal).buffer),3,true))
  geo.setAttribute('uv',new T.BufferAttribute(new Uint16Array(driverBytes(uv).buffer),2,true))
  geo.setIndex(new T.BufferAttribute(new Uint16Array(driverBytes(index).buffer),1))
  const hood=new T.Mesh(geo,new T.MeshStandardMaterial({map,roughness:.76}))
  hood.name='Balaclava'
  hood.position.set(neck.x,neck.y,0)
  hood.rotation.order='YXZ'
  hood.receiveShadow=hood.castShadow=true
  return hood
}
