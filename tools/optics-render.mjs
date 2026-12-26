// Full-game render comparison. Start the static server in docs/optics.md.
// Uses the same Chrome launcher as frame-bench. No automatic GPU fallback.
import {launch} from './chrome.mjs'
import {mkdirSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'

const output=process.argv[2]||'optics-results'
mkdirSync(output,{recursive:true})
const failures=[]
const report={}
const csv=['backend,lateral_m,x,y,clear,solid,legacy,binocular,repeat_clear']
const modes=['clear','solid','legacy','binocular','repeat']
const backends=process.argv[3]?[process.argv[3]]:['webgl','webgpu']
assert(backends.every(k=>['webgl','webgpu'].includes(k)))

// Executed in the page. No frame progression during any capture. Align the
// centre of the actual lamp box, not the origin of the rival's car.
function freeze(backend){
  if(nativeMode!==(backend==='webgpu')||renderer.failure||linkOf()!=='m-204-storm')
    throw Error('Unexpected renderer or track: '+[renderPath,renderer.failure,linkOf()])
  setPhase('paused')
  stillDraws=0
  camMode='Visor'
  worldTime.value=1
  post.blur=false
  gov.pr=1
  sizePost(1440,810)
  const V=THREE.Vector3, ud=carMesh.userData, rivals=race.cars.filter(c=>c!==car&&c.mesh)
  const rival=rivals[0].mesh, r=rival.userData
  for(const c of rivals)c.mesh.visible=c.mesh===rival
  placeCars()
  ud.head.rotation.set(0,0,0)
  carMesh.updateMatrixWorld(true)
  r.body.position.copy(ud.body.position)
  r.body.quaternion.copy(ud.body.quaternion)
  r.frame.quaternion.copy(ud.frame.quaternion)
  rival.quaternion.copy(carMesh.quaternion)
  r.lamp.color.copy(RAIN_LED)
  const pose=visorPose()
  // Rectilinear coordinates let us predict the crop before seeing any reds.
  pose.barrel=0
  pose.shutter=0
  applyPose(pose,1)
  cam.updateMatrixWorld()
  const axis=new V(1,0,0).transformDirection(ud.body.matrixWorld)
  const right=new V(0,0,1).transformDirection(ud.body.matrixWorld)
  const up=new V(0,1,0).transformDirection(ud.body.matrixWorld)
  const lamp=new V(-2.33,.31,0)
  const slot=carGeo.keys.indexOf('pillar'), bodyPaint=ud.shell.material[carGeo.keys.indexOf('pod')]
  const legacy=carMat(cockpitGeometry('?halo=legacy').visorPaint(bodyPaint))
  const panel=ud.postImage, bare=visorShell.groups
  if(!panel||!bare||!rival.visible)throw Error('Fixture missing')
  const grab=document.createElement('canvas')
  grab.width=1440;grab.height=810
  const ctx=grab.getContext('2d',{willReadFrequently:true})
  const basis=()=>[...cam.matrixWorld.elements,...cam.projectionMatrix.elements]
  const locked=basis()
  window.captureOptics=async(mode,lateral)=>{
    const goal=cam.position.clone().addScaledVector(axis,10).addScaledVector(up,-.485)
      .addScaledVector(right,lateral)
    rival.position.set(0,0,0)
    rival.updateMatrixWorld(true)
    rival.position.copy(goal).sub(lamp.clone().applyMatrix4(r.body.matrixWorld))
    rival.updateMatrixWorld(true)
    if(lamp.clone().applyMatrix4(r.body.matrixWorld).distanceTo(goal)>1e-5)
      throw Error('Rival not aligned')
    const ndc=goal.clone().project(cam), x=Math.round(720*(1+ndc.x))-9,y=Math.round(405*(1-ndc.y))-7
    visorShell.groups=mode==='legacy'||mode==='solid'?carGeo.geo.groups:bare
    ud.shell.material[slot]=mode==='legacy'?legacy:bodyPaint
    panel.material.visible=mode==='binocular'
    post.cut=post.taaReset=true
    post.frame=0
    for(let i=0;i<16;i++){
      await new Promise(resolve=>requestAnimationFrame(resolve))
      stillDraws=0
      drawFrame()
    }
    // Read in the submitting callback, before a non-preserved buffer clears.
    ctx.drawImage(canvas,0,0)
    const a=ctx.getImageData(x,y,18,15).data, margins=[]
    for(let i=0;i<a.length;i+=4)margins.push(a[i]-Math.max(a[i+1],a[i+2]))
    const png=grab.toDataURL('image/png').split(',')[1]
    if(canvas.width!==1440||canvas.height!==810||post.rt.width!==1440||post.rt.height!==810||
        !basis().every((n,i)=>Math.abs(n-locked[i])<1e-8)||ud.head.visible||
        ud.shell.geometry!==visorShell||r.shell.geometry!==exteriorShell||!post.visorLens)
      throw Error('Unexpected resolution, pose or visibility')
    if(!nativeMode && renderer.getContext().getError()!==0)throw Error('GL error')
    await new Promise(resolve=>requestAnimationFrame(resolve))
    if(renderer.failure)throw Error(renderer.failure)
    return {x,y,margins,png}
  }
  window.checkExterior=()=>{
    camMode='Chase'
    applyPose(chasePose(0,true),1)
    drawFrame()
    if(!ud.head.visible||panel.visible||ud.shell.geometry!==exteriorShell||post.visorLens)
      throw Error('Visor leaked into Chase')
    return true
  }
  return {backend,link:linkOf(),locked,adapter:renderer.adapter||'WebGL2',ua:navigator.userAgent}
}

for(const kind of backends){
  const errors=[]
  let session
  try{
    session=await launch({tag:'optics-',flags:['--window-size=1440,900','--no-first-run',
      '--autoplay-policy=no-user-gesture-required'],onEvent:m=>{
      if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.text)
      if(m.method==='Runtime.consoleAPICalled'&&m.params.type==='error')
        errors.push(m.params.args.map(a=>a.value??a.description).join(' '))
    }})
    const {ev,send,until}=session
    await send('Runtime.enable')
    await send('Emulation.setDeviceMetricsOverride',{width:1440,height:810,deviceScaleFactor:1,mobile:false})
    await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]})
    await send('Page.navigate',{url:'http://127.0.0.1:8765/?'+kind+'&visor&fix=10#m-204-storm'})
    await until("typeof phase!=='undefined'&&phase==='pick'&&launch.stage==='ready'",90000)
    await ev("document.getElementById('dropBtn').click()")
    await until("phase==='track'",180000)
    await ev(`(()=>{
      const build=makeRace
      makeRace=(t,field,player)=>build(t,field,player,seed)
      try{document.getElementById('raceBtn').click()}finally{makeRace=build}
    })()`)
    await until("phase==='countdown'&&phaseT>.25",60000)
    const result=report[kind]=await ev('('+freeze+')('+JSON.stringify(kind)+')')
    for(const lateral of [0,-.5,.5]){
      const frames=[]
      for(const mode of modes){
        const snap=await ev('captureOptics('+JSON.stringify(mode)+','+lateral+')')
        writeFileSync(output+'/'+kind+'-'+lateral+'-'+mode+'.png',Buffer.from(snap.png,'base64'))
        frames.push(snap)
      }
      const {x,y,margins:clear}=frames[0]
      assert(frames.every(a=>a.x===x&&a.y===y&&a.margins.length===270))
      const mask=clear.map(v=>v>50)
      const stats=result[lateral]={x,y}
      for(let i=0;i<270;i++)csv.push([kind,lateral,x+i%18,y+Math.floor(i/18),...frames.map(a=>a.margins[i])].join(','))
      for(const [i,mode] of modes.entries()){
        const m=frames[i].margins
        const retained=m.filter((v,k)=>mask[k]&&v>50).length
        const lost=mask.filter(Boolean).length-retained
        const added=m.filter((v,k)=>!mask[k]&&v>50).length
        stats[mode]={retained,lost,added,marginSum:m.reduce((a,v,k)=>a+(mask[k]?v:0),0)}
      }
      if(stats.clear.retained<5)failures.push(kind+' '+lateral+' invalid lamp mask')
      if(stats.repeat.lost+stats.repeat.added>Math.max(3,stats.clear.retained*.1))
        failures.push(kind+' '+lateral+' unstable control')
      if(!lateral && (stats.solid.retained>=stats.clear.retained*.25||
          stats.binocular.retained<stats.clear.retained*.9))failures.push(kind+' centre visibility')
      if(lateral && stats.binocular.marginSum>=stats.clear.marginSum)
        failures.push(kind+' '+lateral+' missing monocular attenuation')
      console.log(kind,lateral,stats)
    }
    result.chase=await ev('checkExterior()')
    if(errors.length)throw Error(errors.join('\n'))
  }catch(e){failures.push(kind+' '+e.message);console.error(e)}
  finally{await session?.close()}
}
writeFileSync(output+'/pixels.csv',csv.join('\n')+'\n')
writeFileSync(output+'/summary.json',JSON.stringify({report,failures},null,2)+'\n')
assert.deepEqual(failures,[])
