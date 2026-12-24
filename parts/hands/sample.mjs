// Run from the project root. Use a temporary folder for the packed positions.
import {selfThree} from '../../tools/engine.mjs'
import fs from 'node:fs'
const T=selfThree(),dir=process.argv[2]
const files=['lib/arms.js','lib/poses.js','lib/driver.js','lib/hardware.js']
const src=files.map(f=>fs.readFileSync(f,'utf8')).join('\n')
const {hardware,hand,arm,reference}=new Function('T','phase',src+`
const hardware=wheelHardware(T)
return {reference:[fittedHand.left.cloth.v,fittedHand.cloth.v],hardware,arm:driverArms(T,new T.Group()),hand:fitDriver(T,'clay')}`)(T,'racing')
const {wheel,fingers,strip,selector,thumbwheel,update}=hardware
wheel.add(fingers,strip,selector,thumbwheel)
const write=(name,values)=>fs.writeFileSync(dir+'/'+name,Buffer.from(values.buffer))
const positions=hand.palms.geometry.attributes.position.array
const handCount=positions.length/6
// Steering, brake load and road input must never pull the scan toward a cuff.
const scans=reference.map(v=>new Int16Array(Uint8Array.from(atob(v),c=>c.charCodeAt(0)).buffer))
function checkGrip(deg){
  for(let i=0;i<positions.length;i++){
    const scan=scans[i<positions.length/2?0:1]
    const sign=i<scan.length && i%3===2?-1:1
    if(positions[i]!==Math.fround(sign*scan[i%scan.length]*.00001))
      throw Error('Hand changed shape at '+deg+' degrees, component '+i)
  }
}
const indices=hand.palms.geometry.index.array
write('faces',Int32Array.from(indices.slice(indices.length/2),i=>i-handCount))
const frameFile=fs.openSync(dir+'/motion','w')
const sequence=[]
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
  for(const {wrist,elbow,shoulder} of arm.arms){
    if(!(Math.abs(wrist.distanceTo(elbow)-.252)<1e-7 && Math.abs(elbow.distanceTo(shoulder)-.286)<1e-7))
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
