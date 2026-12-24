// Joint angles are offsets from the measured grip, in degrees.
// Matrices are in wheel space, in mm. The wrist and palm are the root.
export function articulate(T, rig, angles={}) {
  const V=T.Vector3, M=T.Matrix4, Q=T.Quaternion
  const head=rig.head.map(p=>new V(...p)), tail=rig.tail.map(p=>new V(...p))
  const axis=(a,b)=>new V().subVectors(a,b).normalize()
  const shaft=i=>axis(tail[i],head[i])
  const flex=new V(0,1,0), spread=new V(0,0,1)
  const joint=head.map(()=>new M())
  const turn=(i,around,degrees,center=head[i])=>{
    if(!degrees)return
    const m=new M().makeRotationAxis(around,degrees*Math.PI/180)
    m.setPosition(center.clone().sub(center.clone().applyMatrix4(m)))
    joint[i].multiply(m)
  }
  // Separate oblique thumb axes. The separation and tilt are estimates
  // in this specimen's local frame, not patient-specific measurements.
  if(rig.origin==='scan'){
    // In the open scan +X points along the middle finger, +Y to the
    // radius and -Z out of the palm. Flexion curls towards the palm.
    const hinge=new V(-shaft(1).y,shaft(1).x,0).normalize()
    turn(1,new V(0,0,-1),angles.opposition)
    turn(1,hinge,angles.abduction,head[1].clone().addScaledVector(shaft(1),4))
    turn(1,shaft(1),-angles.roll)
    // Both flexion hinges follow the rotated first ray. Project the
    // radial hinge into the transverse plane of each phalanx.
    for(const i of [2,3]){
      const h=new V(-.55,.42,-1).projectOnPlane(shaft(i)).normalize()
      turn(i,h,i===2?angles.mcp:angles.ip)
    }
  }else{
    const normal=new V().crossVectors(shaft(1),shaft(2)).normalize()
    const saddle=new V().crossVectors(shaft(1),normal).normalize()
    turn(1,normal,angles.opposition)
    turn(1,saddle.addScaledVector(normal,.22).normalize(),angles.abduction,head[1].clone().addScaledVector(shaft(1),4))
    turn(1,shaft(1),angles.roll)
    turn(2,normal,angles.mcp)
    turn(3,new V().crossVectors(shaft(2),shaft(3)).normalize(),angles.ip)
  }
  for(const [k,name] of ['index','middle','ring','little'].entries()){
    const i=4+4*k, curl=angles[name]||0
    // Ulnar metacarpals cup towards the thumb. A grasp can also
    // override the default linkage between the two distal joints.
    turn(i,flex,(angles.cup||0)*[0,0,.55,1][k])
    turn(i+1,spread,(angles.spread||0)*[1,.22,-.38,-.85][k])
    turn(i+1,flex,angles[name+'MCP']??curl*.54)
    turn(i+2,flex,angles[name+'PIP']??curl)
    turn(i+3,flex,angles[name+'DIP']??curl*.64)
  }
  for(let i=1;i<joint.length;i++)joint[i].premultiply(joint[rig.parent[i]])
  const points=head.map((p,i)=>[p.applyMatrix4(joint[i]),tail[i].applyMatrix4(joint[i])])
  // Dual-quaternion skinning avoids shrinking the finger during twist.
  const dq=joint.map(m=>{
    const r=new Q().setFromRotationMatrix(m),t=new V().setFromMatrixPosition(m)
    const d=new Q(t.x,t.y,t.z,0).multiply(r)
    return [...r.toArray(),...d.toArray()]
  })
  function skin(position,indices,weights){
    const out=new Float32Array(position.length), sum=new Float64Array(8)
    const v=new V(),r=new Q(),d=new Q()
    const stride=indices.length/(position.length/3)
    for(let i=0,j=0;i<position.length;i+=3,j+=stride){
      sum.fill(0)
      const ref=dq[indices[j]]
      for(let k=j;k<j+stride;k++){
        if(!weights[k])break
        const a=dq[indices[k]]
        const dot=ref[0]*a[0]+ref[1]*a[1]+ref[2]*a[2]+ref[3]*a[3]
        const w=dot<0?-weights[k]:weights[k]
        for(let n=0;n<8;n++)sum[n]+=a[n]*w
      }
      r.fromArray(sum)
      const length=r.length()
      r.normalize()
      v.fromArray(position,i).applyQuaternion(r)
      d.fromArray(sum,4).multiply(r.conjugate())
      out[i]=v.x+d.x/length
      out[i+1]=v.y+d.y/length
      out[i+2]=v.z+d.z/length
    }
    return out
  }
  return {points,skin}
}
