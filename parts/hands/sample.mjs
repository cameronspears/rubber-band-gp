// Run from the project root. Use a temporary folder for the packed positions.
import {game,selfThree} from '../../tools/engine.mjs'
import fs from 'node:fs'
const T=selfThree(),dir=process.argv[2]
const files=['lib/cockpit.js','lib/racer.js','lib/seated.js','lib/poses.js','lib/driver.js','lib/hardware.js']
const src=[game().pick(/^const (TAU|smooth|clamp|lerp) /),...files.map(f=>fs.readFileSync(f,'utf8'))].join('\n')
const {hardware,hand,arm,reference,rig}=new Function('THREE','phase',src+`
const pod=cockpitGeometry(), column=new THREE.Group()
column.position.copy(pod.mm(pod.origin))
column.rotation.z=pod.rake
return {reference:[fittedHand.left.cloth,fittedHand.cloth],hardware:wheelHardware(THREE),
  arm:scanDriver(THREE,column),hand:fitDriver(THREE,'clay'),rig:seatedScan.rig}`)(T,'racing')
const {wheel,fingers,strip,selector,thumbwheel,update}=hardware
wheel.add(fingers,strip,selector,thumbwheel)
const write=(name,values)=>fs.writeFileSync(dir+'/'+name,Buffer.from(values.buffer))
const positions=hand.palms.geometry.attributes.position.array
const handCount=positions.length/6
// Check the raw scan first. Even at centre the heel lines up with the arm
// and knuckles can flex. Every point within 2 mm of a control stays put.
const scans=reference.map(({v,d})=>({
  scan:new Int16Array(Uint8Array.from(atob(v),c=>c.charCodeAt(0)).buffer),
  gap:Uint8Array.from(atob(d),c=>c.charCodeAt(0))
}))
function checkGrip(deg){
  for(let i=0;i<positions.length;i++){
    const {scan,gap}=scans[i<positions.length/2?0:1]
    const vertex=Math.floor((i%scan.length)/3)
    if(deg!=null && gap[vertex]===200 && (scan[3*vertex]<-2900 || scan[3*vertex+2]>14200))continue
    const sign=i<scan.length && i%3===2?-1:1
    if(positions[i]!==Math.fround(sign*scan[i%scan.length]*.00001))
      throw Error('Grip slipped at '+deg+' degrees, component '+i)
  }
}
hand.pose(null,[0,0],0,0)
checkGrip(null)
const indices=hand.palms.geometry.index.array
write('faces',Int32Array.from(indices.slice(indices.length/2),i=>i-handCount))
const frameFile=fs.openSync(dir+'/motion','w')
const sequence=[]
arm.pose(0)
const rest=arm.arms.map(({shoulder,elbow})=>[shoulder.clone(),elbow.y])
const axis=new T.Vector3(1,0,0)
const lengths=rig.map(({arm})=>{
  const [s,e,w]=arm.map(p=>new T.Vector3(...p).multiplyScalar(.001))
  return [e.distanceTo(w),e.distanceTo(s)]
})
for(let i=-18;i<=18;i++)sequence.push([10*i,0,0,0,0,0])
for(let i=0;i<=32;i++)sequence.push([0,0,0,i/32,i/32,0])
for(let i=-18;i<=18;i++)sequence.push([10*i,.98,Math.cos(i*.7),Math.abs(Math.cos(i*.39)),Math.abs(Math.sin(i*.34)),Math.round(i/5)])
let objects,source
const meta=[]
for(const [deg,brake,bump,shift,reach,trim] of sequence){
  arm.pose(deg*Math.PI/180,brake,bump)
  update(11300,{biasStep:trim,paddleL:shift,paddleR:shift,bp:brake,vx:64,gear:6},1)
  hand.pose(arm.arms,wheel.userData.pulls,reach,brake)
  if(!shift&&!reach)checkGrip(deg)
  if(Math.abs(deg)>=30 && Math.abs(deg)<=80){
    const i=deg>0?0:1, high=arm.arms[i], low=arm.arms[1-i]
    // Undo wheel rotation before comparing the joints with the seated pose.
    const height=p=>p.clone().applyAxisAngle(axis,deg*Math.PI/180).y
    if(high.flex>=low.flex || height(high.shoulder)<=rest[i][0].y || height(high.elbow)<=rest[i][1])
      throw Error('Reaching arm failed to lift and extend at '+deg+' degrees')
  }
  // A correct grip can hide a dislocated shoulder. Compare the joints
  // in the seat frame, with the wheel rotation removed.
  if(arm.arms[0].elbow.distanceTo(arm.arms[1].elbow)<.12)
    throw Error('Elbows overlap at '+deg+' degrees')
  for(const [i,{wrist,elbow,shoulder,flex,pivot}] of arm.arms.entries()){
    const travel=shoulder.clone().applyAxisAngle(axis,deg*Math.PI/180).distanceTo(rest[i][0])
    if(!(travel<.05 && flex>20 && flex<90))throw Error('Shoulder or elbow out of range at '+deg+' degrees')
    const forearm=wrist.clone().sub(elbow), palm=pivot.clone().sub(wrist)
    if(!(forearm.angleTo(palm)<Math.PI/180 && Math.abs(palm.length()-.042)<1e-6))
      throw Error('Wrist out of line with the grip at '+deg+' degrees')
    if(!(Math.abs(wrist.distanceTo(elbow)-lengths[i][0])<1e-7 && Math.abs(elbow.distanceTo(shoulder)-lengths[i][1])<1e-7))
      throw Error('Arm length changed at '+deg+' degrees')
  }
  wheel.updateMatrixWorld(true)
  if(!objects){
    objects=[fingers,thumbwheel,selector]
    wheel.traverse(m=>{if(m.isMesh&&!objects.includes(m))objects.push(m)})
    source=objects.map((o,i)=>{
      const g=o.geometry
      write('index'+i,g.index?Int32Array.from(g.index.array):Int32Array.from({length:g.attributes.position.count},(_,i)=>i))
      if(i)write('position'+i,Float32Array.from(g.attributes.position.array))
      return o.name
    })
  }
  meta.push({deg,brake,bump,shift,reach,trim,matrix:objects.map(m=>m.matrixWorld.elements.slice())})
  fs.writeSync(frameFile,Buffer.from(positions.buffer))
  fs.writeSync(frameFile,Buffer.from(fingers.geometry.attributes.position.array.buffer))
}
fs.closeSync(frameFile)
fs.writeFileSync(dir+'/frames.json',JSON.stringify({source,meta,handCount,bladeCount:fingers.geometry.attributes.position.count}))
