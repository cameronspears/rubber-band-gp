// node parts/hands/light.mjs <scratch>/light [rays per vertex]
import {selfThree} from '../../tools/engine.mjs'
import {readFileSync,writeFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
const T=selfThree()
const src=['poses','driver','hardware'].map(n=>readFileSync('lib/'+n+'.js','utf8')).join('\n')
const {hardware,hand}=new Function('T','phase',src+`
return {hardware:wheelHardware(T),hand:fitDriver(T,'clay')}`)(T,'racing')
const {wheel,fingers,strip,selector,thumbwheel,update}=hardware
wheel.add(fingers,strip,selector,thumbwheel,hand.palms)
const geo=hand.palms.geometry
const pos=geo.attributes.position,norm=geo.attributes.normal
const count=pos.count
const rubber=new Set()
for(const [start,end] of wheel.userData.ranges.grip)
  for(let j=start;j<end;j++)rubber.add(wheel.geometry.index.getX(j))
const ids=Uint32Array.from(rubber)
const open=Buffer.alloc(ids.length)
// Read linear cloth reflectance once, with the same V orientation as the game.
// A 512 px mip averages the yarn over a small patch of the sewn surface.
const dye=execFileSync('python3',['-c',`
from PIL import Image
import numpy as np,sys
x=np.asarray(Image.open("textures/race-knit.webp").convert("RGB"))/255.
linear=np.where(x<.04045,x/12.92,((x+.055)/1.055)**2.4)
for channel in linear.transpose(2,0,1):
    sys.stdout.buffer.write(np.asarray(Image.fromarray(channel.astype('f4')).resize((512,512),Image.Resampling.BOX)).tobytes())
`],{maxBuffer:4*1024*1024})
const reflectance=new Float32Array(dye.buffer,dye.byteOffset,dye.length/4)
const transfer=[]
function sample(shift,reach){
  update(11300,{biasStep:0,paddleL:shift,paddleR:shift,bp:0,vx:64,gear:6},1)
  hand.pose(null,[shift,shift],reach,0)
  wheel.updateMatrixWorld(true)
  const data=[],p=new T.Vector3()
  let handStart=0
  wheel.traverse(obj=>{
    if(!obj.isMesh)return
    const g=obj.geometry,attr=g.attributes.position
    const triangles=new Float32Array(3*(g.index?.count??attr.count))
    for(let i=0;i<triangles.length/3;i++)
      p.fromBufferAttribute(attr,g.index?g.index.getX(i):i).applyMatrix4(obj.matrixWorld).multiplyScalar(1000).toArray(triangles,3*i)
    if(obj===hand.palms)handStart=data.reduce((n,b)=>n+b.length,0)/36
    data.push(Buffer.from(triangles.buffer))
  })
  const tris=Buffer.concat(data)
  const input=new Float32Array((count+ids.length)*6)
  for(let i=0;i<count;i++){
    p.fromBufferAttribute(pos,i).multiplyScalar(1000).toArray(input,6*i)
    p.fromBufferAttribute(norm,i).toArray(input,6*i+3)
  }
  const grip=wheel.geometry.attributes
  for(let k=0;k<ids.length;k++){
    p.fromBufferAttribute(grip.position,ids[k]).multiplyScalar(1000).toArray(input,6*(count+k))
    p.fromBufferAttribute(grip.normal,ids[k]).normalize().toArray(input,6*(count+k)+3)
  }
  const header=Buffer.from(new Int32Array([tris.length/36,count+ids.length]).buffer)
  const ao=execFileSync(process.argv[2],[process.argv[3]||'128'],{input:Buffer.concat([header,tris,Buffer.from(input.buffer)])})
  if(ao.length!==count+ids.length)throw Error('Incomplete visibility bake')
  for(let j=0;j<ids.length;j++)open[j]=Math.max(open[j],ao[count+j])
  // Only the cloth emits a first bounce here. Controls and paddles
  // participate in visibility, including at partial thumb travel.
  const emit=new Float32Array(tris.length/12),uv=geo.attributes.uv
  for(let j=0;j<geo.index.count;j++){
    const i=geo.index.getX(j)
    const texel=Math.min(511,Math.floor(uv.getX(i)*512))+512*Math.min(511,Math.floor(uv.getY(i)*512))
    const sky=.12+.88*ao[i]/255
    for(let k=0;k<3;k++)emit[3*(handStart+Math.floor(j/3))+k]+=reflectance[texel+k*512*512]*sky/3
  }
  header.writeInt32LE(ids.length,4)
  const incoming=execFileSync(process.argv[2],[process.argv[3]||'128','bounce'],{
    input:Buffer.concat([header,tris,Buffer.from(emit.buffer),Buffer.from(input.buffer,24*count)])})
  if(incoming.length!==ids.length*12)throw Error('Incomplete grip bounce')
  const light=new Float32Array(incoming.buffer,incoming.byteOffset,incoming.length/4)
  transfer.push(light)
  const avg=ao.subarray(0,count).reduce((a,b)=>a+b,0)/count/255
  console.log({shift,reach,count,triangles:tris.length/36,avg})
  return ao.subarray(0,count)
}
const rest=sample(0,0)
const shift=sample(1,0),reach=sample(0,1)
const half=sample(.5,.5)
const bake={rest:rest.toString('base64'),rubber:open.toString('base64')}
// Rubber uses two channels for the blue knit and neutral thread return.
const tint=Buffer.alloc(ids.length*2)
for(let i=0;i<ids.length;i++){
  const a=transfer[0]
  tint[2*i]=Math.round(255*Math.sqrt(a[3*i+2]))
  tint[2*i+1]=Math.round(255*Math.sqrt((a[3*i]+a[3*i+1])*.5))
}
bake.returnLight=tint.toString('base64')
const keys=[[],[]]
for(let i=0;i<count;i++){
  const pull=Math.abs(shift[i]-rest[i]),thumb=Math.abs(reach[i]-rest[i])
  if(Math.max(pull,thumb,Math.abs(half[i]-rest[i]))<5)continue
  // Both controls can cast the same shadow at the thumb seam.
  if(Math.min(pull,thumb)>=5 && (shift[i]!==reach[i] || shift[i]!==half[i]))
    throw Error('Overlapping control patches')
  // A point can cross a shadow in the middle of the movement.
  const useThumb=thumb>pull || (thumb===pull && i<count/2 && pos.getX(i)<0)
  keys[+useThumb].push(i&255,i>>8,half[i],useThumb?reach[i]:shift[i])
}
;[bake.shift,bake.reach]=keys.map(k=>Buffer.from(k).toString('base64'))
writeFileSync(process.env.GRIP_OUTPUT||'lib/grip-light.js','// Generated by parts/hands/light.mjs\nconst gripLight='+JSON.stringify(bake)+';\n')

// Hold the quarter positions out of the bake.
if(process.argv[4]){
  const report={count,rays:+(process.argv[3]||128),gripVertices:ids.length,keys:keys.map(k=>k.length/4),checks:[]}
  for(const t of [.25,.75]){
    const actual=sample(t,t)
    let flat=0,linear=0,corrected=0,worst=0,vertex=0
    for(const key of keys)for(let k=0;k<key.length;k+=4){
      const i=key[k]+256*key[k+1],a=rest[i],b=key[k+2],c=key[k+3]
      const err=Math.abs(.5*((t<.5?a:c)+b)-actual[i])
      if(err>worst){worst=err;vertex=i}
      flat+=255-actual[i]
      linear+=Math.abs((1-t)*a+t*c-actual[i])
      corrected+=err
    }
    const scale=255*(report.keys[0]+report.keys[1])
    report.checks.push({t,flat:flat/scale,linear:linear/scale,corrected:corrected/scale,worst:worst/255,vertex})
  }
  report.bounce=transfer.map(a=>{
    const mean=[0,0,0],max=[0,0,0]
    let unchangedError=0
    for(let i=0;i<a.length;i++){
      mean[i%3]+=a[i]/ids.length
      max[i%3]=Math.max(max[i%3],a[i])
      unchangedError+=Math.abs(a[i]-transfer[0][i])/a.length
    }
    return {mean,max,unchangedError}
  })
  writeFileSync(process.argv[4],JSON.stringify(report,null,2))
}
