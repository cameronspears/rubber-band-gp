// Run without a DOM or network, using this revision's geometry and Three.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {game,run,selfThree} from './engine.mjs'
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8')
const T=selfThree(), V=T.Vector3, src=game()
const {cockpitGeometry,helmetGeo,HEAD,wheelHardware,carGeo,visorGlass,visorOpening}=run(T,[
  src.pick(/^const (TAU|clamp|lerp|smooth|angDiff) /),
  read('lib/helmet.js'),read('lib/cockpit.js'),read('lib/driver.js'),read('lib/hardware.js'),
  "const location={search:''},nativeMode=false, Pod=cockpitGeometry(location.search)",
  src.grab('function visorGlass(gpu)', 'post.mat = new THREE.ShaderMaterial'),
  src.grab('const CARDIM =','// Helmet paint, shared'),
  'for (const _ of carBodies()) {}'
].join('\n'),'cockpitGeometry,helmetGeo,HEAD,wheelHardware,carGeo,visorGlass,visorOpening')
const pod=cockpitGeometry(''), o=pod.optics
const centre=pod.eye, right=new V(0,0,1), d=new V(1,-pod.down,0).normalize()
const height=810, f=height/2/Math.tan(pod.fov*Math.PI/360)
const camera=new T.PerspectiveCamera(pod.fov,16/9,.05,30000)
const fmt=x=>+x.toFixed(4)
const parts=[]
pod.fit(parts,false)
function mesh(g){
  return new T.Mesh(g,new T.MeshBasicMaterial({side:T.DoubleSide}))
}
const pillar=mesh(parts.find(([,k])=>k==='pillar')[0])
const arch=mesh(parts.find(([,k])=>k==='arch')[0])
const helmet=mesh(helmetGeo.geo)
helmet.material=helmetGeo.keys.map(()=>helmet.material)
helmet.position.set(HEAD.x,HEAD.y,0);helmet.updateMatrixWorld()
const {wheel}=wheelHardware(T)
wheel.position.copy(pod.mm(pod.origin));wheel.rotation.z=pod.rake;wheel.updateMatrixWorld()
const ray=new T.Raycaster()
function hit(m,eye,target){
  const v=target.clone().sub(eye)
  ray.far=v.length()
  ray.set(eye,v.normalize())
  return ray.intersectObject(m,false)[0]
}
function eyes(c=centre,r=right,h=o.halfIPD){
  return [-h,h].map(b=>c.clone().addScaledVector(r,b))
}
function aperture(eye,azimuth){
  const a=azimuth*Math.PI/180
  const kinds=[]
  for(let j=-60;j<=60;j++){
    const v=new V(Math.cos(a),Math.tan(j*Math.PI/180),Math.sin(a))
    const h=hit(helmet,eye,v.add(eye))
    kinds.push(h?helmetGeo.keys[h.face.materialIndex]:'none')
  }
  const intervals=[]
  for(let i=0;i<kinds.length;i++){
    if(i===0||kinds[i]!==kinds[i-1])intervals.push([kinds[i],i-60,i-60])
    else intervals.at(-1)[2]=i-60
  }
  return intervals
}
const report={}
// Rear-light pixels retained at the *original* coordinates, never net red.
const csv=read('docs/halo.csv').trim().split(/\r?\n/).slice(1).map(s=>s.split(','))
report.archived={}
for(const kind of ['WebGL','WebGPU']){
  const crop=csv.filter(row=>row[0]===kind)
  assert.equal(crop.length,270)
  const clear=crop.filter(r=>+r[3]>50)
  const record={clear:clear.length,solid:clear.filter(r=>+r[4]>50).length,
    retained:clear.filter(r=>+r[5]>50).length,newRed:crop.filter(r=>+r[3]<=50&&+r[5]>50).length}
  assert.deepEqual(Object.values(record),kind==='WebGL'?[48,0,41,7]:[56,0,55,0])
  report.archived[kind]=record
}
report.pose={eyeMm:centre.toArray().map(x=>fmt(1000*x)),focalPx:f,verticalDeg:fmt(pod.fov),
  pitchDownDeg:fmt(Math.atan(pod.down)*180/Math.PI)}
assert.deepEqual(report.pose.eyeMm,[352.2,795,0])
for(const search of ['', '?visor', '?visor&webgl', '?webgpu', '?visor&optics']){
  const active=cockpitGeometry(search)
  assert(active.stereo && active.hidePost && active.optics,search)
  assert.equal(active.eye.z,0)
  for(const gpu of [true,false])assert(visorOpening(gpu,search).includes('through'))
}
const old=cockpitGeometry('?visor&optics=0')
assert.equal(old.eye.z,.046)
assert(!old.stereo && !old.hidePost && !old.optics)
assert.equal(old.visorPaint(new T.MeshPhysicalMaterial()).opacity,.205)
for(const gpu of [true,false])assert.equal(visorOpening(gpu,'?visor&optics=0'),'')
assert.equal(cockpitGeometry('?solid').eye.z,0)
for(const mode of ['legacy','solid','clear']){
  const m=cockpitGeometry('?halo='+mode)
  assert.equal(m.stereo,false)
  assert.deepEqual(m.eye,centre)
  assert.equal(m.hidePost,mode==='clear')
}
assert.equal(cockpitGeometry('?left').eye.z,-.032)
assert.equal(cockpitGeometry('?right').eye.z,.032)
assert.equal(cockpitGeometry('?ipd=0&pupil=NaN').optics.pupil,.003)
const outside=pod.exteriorShell(carGeo), inside=o.shell(carGeo)
assert.equal(outside.index,carGeo.geo.index)
assert.equal(inside.index,carGeo.geo.index)
assert(![outside,inside].some(g=>g.groups.some(s=>carGeo.keys[s.materialIndex]==='pillar')))
assert.equal(inside.groups.length,carGeo.geo.groups.length-1)
assert.equal(outside.groups.reduce((n,g)=>n+g.count,0),carGeo.geo.index.count)
const paint=pod.visorPaint(new T.MeshPhysicalMaterial())
assert(paint.transparent && !paint.depthWrite && paint.blendDstAlpha===T.OneFactor)
const shader={uniforms:{},fragmentShader:'#include <dithering_fragment>'}
paint.onBeforeCompile(shader)
assert(shader.fragmentShader.includes('gl_FragColor.a=binocularPost(vObj)'))
assert.equal(shader.uniforms.postRows.value,o.rows)
assert(o.rows.length+32<=768 && o.rows.length<=48*16)
assert(o.shader(true).includes('obj.bones'))
report.helmet=eyes().map((e,i)=>{
  const distance=hit(helmet,e,e.clone().add(new V(1,0,0))).distance
  const angles=[-50,-40,-30,-20,-10,0,10,20,30,40,50].map(a=>{
    const bands=aperture(e,a).filter(k=>k[0]==='visor')
    assert.equal(bands.length,1)
    return [a,...bands[0].slice(1)]
  })
  assert(distance>.05&&distance<.053)
  assert.equal(angles[5][2],10)
  const measured=[[0,-38,10],[10,-37,10],[20,-35,10],[30,-33,9],[40,-31,8],[50,-29,6]]
  const outside=[[10,-40,9],[20,-41,9],[30,-42,7],[40,-42,6],[50,-42,4]]
  for(const [a,lo,hi] of measured){
    const [,b,t]=angles[5+(i?-a:a)/10]
    assert(Math.abs(b-lo)<=1 && t===hi)
  }
  for(const [a,lo,hi] of outside)assert.deepEqual(angles[5+(i?a:-a)/10].slice(1),[lo,hi])
  return {eye:i?'R':'L',visorMm:fmt(distance*1000),azimuthLowHighDeg:angles}
})
// Scan the actual shell and instrument vertices. Percentiles describe the
// mesh, not a uniform sample of pixels or the driver's acuity.
const pos=wheel.geometry.attributes.position, depths=[]
for(let i=0;i<pos.count;i++)depths.push(new V().fromBufferAttribute(pos,i)
  .applyMatrix4(wheel.matrixWorld).sub(centre).dot(d))
const hub=wheel.position.clone().sub(centre)
const diam=(z,p=.003,F=35)=>f*p*Math.abs(1/z-1/F)
const [F,A]=o.lens(camera)
const z=hub.dot(d)
assert(Math.abs(2*A*height/720*Math.abs(1-F/z)-diam(z))<1e-9)
assert.equal(diam(z,.003,z),0)
assert(Math.abs(diam(z,.006)-2*diam(z))<1e-10)
assert(Math.abs(o.lens(new T.PerspectiveCamera(90))[1]*F-180*.003)<1e-8)
report.wheel={vertices:pos.count,rangeM:fmt(hub.length()),axialM:fmt(z),
  downDeg:fmt(Math.atan2(-hub.y,hub.x)*180/Math.PI),
  axialExtremaM:[Math.min(...depths),Math.max(...depths)].map(fmt),
  blurExtremaPx:[Math.max(...depths),Math.min(...depths)].map(v=>fmt(diam(v))),
  hubDiamPxAt2_3_5mm:[.002,.003,.005].map(p=>fmt(diam(z,p))),
  hubAngularDeg:fmt(diam(hub.length())/f*180/Math.PI)}
function limits(model,h){
  const i=(h-model.low)*(model.count-1)/(model.high-model.low),k=Math.floor(i)
  const out=[]
  for(let j=0;j<4;j++)out.push(model.rows[4*k+j]*(1-i+k)+model.rows[4*(k+1)+j]*(i-k))
  return out
}
function onPlane(c,dir,model,h,u){
  const v=new V(model.X,h,u).sub(c)
  return c.clone().addScaledVector(v,model.fix/v.dot(dir))
}
// Hold attitude fixed and vary only lateral camera position. Report
// signed azimuth endpoints to 0.01 degrees from pinhole triangle hits.
report.cameraSweep=[]
for(const offsetMm of [-32,0,32,46]){
  const e=centre.clone()
  e.z=offsetMm*.001
  const hits=[]
  for(let i=-700;i<=700;i++){
    const v=new V(1,0,Math.tan(i*Math.PI/18000))
    if(hit(pillar,e,v.add(e)))hits.push(i/100)
  }
  report.cameraSweep.push({offsetMm,firstDeg:hits[0],lastDeg:hits.at(-1)})
}
assert(report.cameraSweep[3].lastDeg<report.cameraSweep[2].lastDeg)
report.halo=[]
for(const [ipd,fix,roll,yaw,ride] of [[64,35,0,0,0],[55,5,0,0,0],[75,100,0,0,0],[64,.9,0,0,0],[64,12,.09,.17,.022],[64,12,-.09,-.17,-.022]]){
  const model=cockpitGeometry('?ipd='+ipd+'&fix='+fix).optics
  const q=new T.Quaternion().setFromEuler(new T.Euler(roll,yaw,0,'YXZ'))
  const r=right.clone().applyQuaternion(q), dir=d.clone().applyQuaternion(q)
  const neck=new V(HEAD.x,HEAD.y,0), c=centre.clone().sub(neck).applyQuaternion(q).add(neck)
  c.y+=ride
  model.project(c,dir,r)
  const pair=eyes(c,r,model.halfIPD)
  let mismatch=0,total=0,maxMm=0
  // Independent ray/triangle oracle. Bisect both silhouette edges per eye.
  for(const h of [.735,.75,.77,.795,.81,.83,.85,.87]){
    const bounds=limits(model,h)
    for(const [j,e] of pair.entries()){
      const blocked=u=>!!hit(pillar,e,onPlane(c,dir,model,h,u))
      const mid=(bounds[2*j]+bounds[2*j+1])/2
      assert(blocked(mid))
      for(const s of [-1,1]){
        let a=mid,b=mid+s*.16
        assert(!blocked(b))
        for(let k=0;k<16;k++){
          const test=.5*(a+b)
          if(blocked(test))a=test
          else b=test
        }
        const err=Math.abs(a-bounds[2*j+(s>0?1:0)])*1000
        maxMm=Math.max(maxMm,err)
        if(err>.5)mismatch++
        total++
      }
    }
  }
  assert(maxMm<.5,'silhouette error (mm) '+maxMm)
  const bounds=limits(model,c.y)
  const target=onPlane(c,dir,model,c.y,0)
  const centreHits=pair.map(e=>!!hit(pillar,e,target))
  report.halo.push({ipd,fix,roll,yaw,ride,centreHits,edges:total,mismatch,maxMm:fmt(maxMm),
    eyeLevelEdgesMm:bounds.map(a=>fmt(1000*a))})
}
assert.deepEqual(report.halo[0].centreHits,[false,false])
assert.deepEqual(report.halo[3].centreHits,[true,true])
assert(hit(pillar,centre,new V(35,centre.y,0)))
assert(eyes().every(e=>hit(arch,e,new V(.930,.929,0))))
o.project(centre,d,right)
report.haloAnglesDeg=limits(o,centre.y).map(u=>fmt(Math.atan2(u,o.X-centre.x)*180/Math.PI))
report.postBlurDiameterPx=fmt(diam(o.X-centre.x))
// A grid on the lamp's physical 120 x 60 mm face, not an RGB prediction.
report.lamp=[]
for(const lateral of [0,-.5,.5]){
  const counts=[0,0,0]
  for(let j=0;j<15;j++)for(let i=0;i<18;i++){
    const target=new V(centre.x+10,.31+(.5-(j+.5)/15)*.06,lateral+((i+.5)/18-.5)*.12)
    counts[eyes().filter(e=>hit(pillar,e,target)).length]++
  }
  assert.equal(counts[lateral===0?0:1],270)
  report.lamp.push({lateral,countsByEyesBlocked:counts})
}
// A translated and rotated car must yield the same chassis-local mask.
const saved=o.rows.slice(), body=new T.Group(),head=new T.Group()
body.position.set(100,.1,300)
body.rotation.set(.12,1.4,-.03)
body.add(head)
body.updateMatrixWorld()
camera.position.copy(centre).applyMatrix4(body.matrixWorld)
camera.lookAt(d.clone().add(centre).applyMatrix4(body.matrixWorld))
o.update(camera,body,head,false)
assert(o.rows.every((v,i)=>Math.abs(v-saved[i])<1e-5))
if(process.argv.includes('--es')){
  console.log(JSON.stringify({shader:o.shader(false)+'\n'+visorGlass(false),rows:Array.from(o.rows)}))
}else console.log(JSON.stringify(report,null,2))
