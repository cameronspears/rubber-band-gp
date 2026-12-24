// Apply the same articulated rig as the interactive viewer at asset build time.
import fs from 'node:fs'
import {selfThree} from '../../tools/engine.mjs'
import {articulate} from './rig.mjs'
const T=selfThree()
const {rig,poses,idx,wt,positions}=JSON.parse(fs.readFileSync(0,'utf8'))
const decode=(s,type)=>new type(Uint8Array.from(Buffer.from(s,'base64')).buffer)
const index=decode(idx,Uint8Array),weights=decode(wt,Float32Array),base=decode(positions,Float32Array)
const result=poses.map(angles=>{
  const {points,skin}=articulate(T,rig,angles)
  const v=skin(base,index,weights)
  const errors=points.map(([a,b],i)=>Math.abs(a.distanceTo(b)-Math.hypot(...rig.head[i].map((x,j)=>x-rig.tail[i][j]))))
  return {points:points.map(([a,b])=>[a.toArray(),b.toArray()]),error:Math.max(...errors),mesh:Buffer.from(v.buffer).toString('base64')}
})
process.stdout.write(JSON.stringify(result))
