import {selfThree} from '../../tools/engine.mjs'
import {readFileSync,writeFileSync} from 'node:fs'
const T=selfThree()
const src=['poses','driver','hardware'].map(n=>readFileSync('lib/'+n+'.js','utf8')).join('\n')
const {wheel,hand}=new Function('T','phase',src+`
return {wheel:wheelHardware(T).wheel,hand:fitDriver(T,'clay')}`)(T,'racing')
const path=process.argv[2]
function dump(g,name,index=g.index.array){
 const {position,normal}=g.attributes
 for(const [tag,a] of Object.entries({p:position.array,n:normal.array,i:Uint32Array.from(index)}))
    writeFileSync(path+'/'+name+tag,Buffer.from(a.buffer,a.byteOffset,a.byteLength))
}
dump(wheel.geometry,'grip',wheel.userData.ranges.grip.flatMap(([a,b])=>Array.from(wheel.geometry.index.array.slice(a,b))))
for(const [i,t] of [0,.5,1,.25,.75,1,1].entries()){
 hand.pose(null,[t,t],t,0,i===5?-.5:i===6?.5:0)
 dump(hand.palms.geometry,'pose'+i)
}
