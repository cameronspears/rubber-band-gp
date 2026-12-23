// node tools/hand-bench.mjs > evidence/hands/raw/new-contact.json
// node tools/hand-bench.mjs evidence/hands/raw/baseline.html > evidence/hands/raw/old-contact.json
// Negative gaps measure intrusion. Area is a lower bound for the outer
// glove within 1 mm, without removing overlaps between legacy shells.
// Crossing pairs exclude shared vertices, coplanar and grazing contacts.
import {game,run,selfThree} from './engine.mjs';
import {existsSync,readFileSync} from 'node:fs';
const source=game(process.argv[2]), THREE=selfThree();
const hands=new URL('../lib/hands.js',import.meta.url);
const {steering:wheel}=run(THREE,[
  source.pick(/^const (TAU|clamp|lerp|smooth|angDiff|RIM_R) /),
  readFileSync(new URL('../lib/helmet.js',import.meta.url),'utf8'),
  source.grab('const CARDIM =','// Helmet paint, shared'),
  'const phase="racing";',
  existsSync(hands)&&source.html.includes('lib/hands.js')?readFileSync(hands,'utf8'):'',
  source.grab('function steeringRig()', 'function makeCar(')
].join('\n'),'steering');
const {Vector3:V,Triangle,Box3,Ray}=THREE;
const [palms,fingers]=wheel.children;
const roller=wheel.children.find(m=>m.position.z===-.084);
function triangles(m){
  const {attributes:{position},index}=m.geometry;
  const v=Array.from({length:position.count},(_,i)=>{
    const p=new V().fromBufferAttribute(position,i);
    if(m!==wheel)p.applyMatrix4(m.matrix);
    if(!Number.isFinite(p.lengthSq()))throw Error('Invalid geometry');
    return p.multiplyScalar(1000);
  });
  const out=[];
  for(let i=0;i<index.count;i+=3){
    const pts=[0,1,2].map(k=>v[index.getX(i+k)]);
    const t=new Triangle(...pts);
    if(t.getArea()<1e-10)continue;
    t.points=pts; t.box=new Box3().setFromPoints(pts);
    t.i=i; out.push(t);
  }
  return out;
}
function legacy(){
  const parts={};
  function patches(mesh,rows){
    let stop=0;
    const all=triangles(mesh);
    for(const [name,rings,n=16] of rows){
      const start=stop;
      stop+=12*n*(rings-1);
      parts[name]=all.filter(t=>t.i>=start&&t.i<stop);
    }
    if(stop!==mesh.geometry.groups[0].count)throw Error('Check glove rings');
    return all;
  }
  patches(palms,[['palm',24,32],['web',6,32],['thumb',23,32],['ring',17],['little',17]]);
  const moving=patches(fingers,[['index',18],['middle',18]]);
  parts.paddle=moving.filter(t=>t.i>=fingers.geometry.groups.at(-1).start);
  return parts;
}
function patches(){
  const {index,attributes:{region}}=palms.geometry;
  if(!region)return legacy();
  const names=['palm','thumb','index','middle','ring','little'];
  const parts=Object.fromEntries(names.map(n=>[n,[]]));
  for(const face of triangles(palms)){
    // Each triangle belongs to just one patch. A majority decides at
    // seams. Give a junction between three patches to the palm.
    const [a,b,c]=[0,1,2].map(k=>region.getX(index.getX(face.i+k)));
    const code=a===b||a===c?a:b===c?b:0;
    if(!names[code])throw Error('Unknown hand region '+code);
    parts[names[code]].push(face);
  }
  parts.paddle=triangles(fingers);
  return parts;
}
// Weld identical positions across UV splits. An oriented, closed surface
// uses every undirected edge twice, once in each direction.
function topology(faces){
  const ids=new Map(),edges=new Map(),roots=[];
  const root=i=>roots[i]===i?i:roots[i]=root(roots[i]);
  function id(p){
    const key=p.toArray().join(',');
    if(!ids.has(key)){ids.set(key,roots.length);roots.push(roots.length);}
    return ids.get(key);
  }
  for(const t of faces){
    const vs=t.points.map(id);
    for(let i=0;i<3;i++){
      const a=vs[i],b=vs[(i+1)%3];
      roots[root(a)]=root(b);
      const key=a<b?a+','+b:b+','+a;
      if(!edges.has(key))edges.set(key,{count:0,orientation:0});
      const e=edges.get(key);
      e.count++; e.orientation+=a<b?1:-1;
    }
  }
  const all=Array.from(edges.values());
  return {triangles:faces.length,vertices:ids.size,components:roots.filter((p,i)=>p===i).length,
    openEdges:all.filter(e=>e.count===1).length,nonManifoldEdges:all.filter(e=>e.count>2).length,
    reversedEdges:all.filter(e=>e.count===2&&e.orientation).length};
}
// Minimum between two closed triangles occurs on an edge pair, a vertex
// and a face, or an edge piercing a face. Ray directions have unit length.
const ray=new Ray(),hit=new V(),u=new V(),v=new V(),w=new V(),tmp=new V();
const unit=x=>Math.max(0,Math.min(1,x));
function edges(a,b,c,d){
  u.subVectors(b,a); v.subVectors(d,c); w.subVectors(a,c);
  const aa=u.dot(u),bb=v.dot(v),ab=u.dot(v),ac=u.dot(w),bc=v.dot(w);
  const det=aa*bb-ab*ab;
  let s=det>0?unit((ab*bc-ac*bb)/det):0;
  const t=unit((s*ab+bc)/bb);
  s=unit((t*ab-ac)/aa);
  return w.addScaledVector(u,s).addScaledVector(v,-t).lengthSq();
}
function pierces(a,b,strict=false){
  for(let i=0;i<3;i++){
    const p=a.points[i],q=a.points[(i+1)%3];
    ray.origin.copy(p); ray.direction.subVectors(q,p).normalize();
    if(!ray.intersectTriangle(b.a,b.b,b.c,false,hit)||hit.distanceToSquared(p)>p.distanceToSquared(q))continue;
    if(!strict)return true;
    if(hit.distanceToSquared(p)<1e-12||hit.distanceToSquared(q)<1e-12)continue;
    b.getBarycoord(hit,tmp);
    if(Math.min(tmp.x,tmp.y,tmp.z)>1e-7)return true;
  }
  return false;
}
function gap2(a,b){
  if(pierces(a,b)||pierces(b,a))return 0;
  let d=Infinity;
  for(let i=0;i<3;i++){
    const p=a.points[i],q=b.points[i];
    d=Math.min(d,b.closestPointToPoint(p,tmp).distanceToSquared(p),a.closestPointToPoint(q,tmp).distanceToSquared(q));
    for(let j=0;j<3;j++)d=Math.min(d,edges(p,a.points[(i+1)%3],b.points[j],b.points[(j+1)%3]));
  }
  return d;
}
function boxGap2(a,b){
  return Math.max(0,a.min.x-b.max.x,b.min.x-a.max.x)**2+
    Math.max(0,a.min.y-b.max.y,b.min.y-a.max.y)**2+
    Math.max(0,a.min.z-b.max.z,b.min.z-a.max.z)**2;
}
function gap(a,b){
  let d=Infinity;
  for(const p of a)for(const q of b){
    if(boxGap2(p.box,q.box)>=d)continue;
    d=Math.min(d,gap2(p,q));
    if(!d)return 0;
  }
  if(!Number.isFinite(d))throw Error('Missing surface');
  return Math.sqrt(d);
}
// Clip a triangle against the planes of a convex solid, inset by the test
// depth. Bisection finds the deepest interior point, including mid-edge.
function planes(mesh){
  const list=[];
  for(const t of mesh){
    const n=t.getNormal(new V()),h=n.dot(t.a);
    if(!list.some(p=>n.distanceTo(p.n)<1e-5&&Math.abs(h-p.h)<.001))list.push({n,h});
  }
  for(const {n,h} of list)for(const t of mesh)for(const p of t.points)
    if(n.dot(p)>h+.001)throw Error('Expected a convex control');
  return list;
}
function clip(poly,faces,offset){
  for(const {n,h} of faces){
    const limit=h+offset;
    if(poly.every(p=>p.dot(n)<=limit))continue;
    if(poly.every(p=>p.dot(n)>limit))return [];
    const next=[];
    let a=poly.at(-1),d=a.dot(n)-limit;
    for(const b of poly){
      const e=b.dot(n)-limit;
      if((d>0)!==(e>0))next.push(a.clone().lerp(b,d/(d-e)));
      if(e<=0)next.push(b);
      a=b; d=e;
    }
    poly=next;
  }
  return poly;
}
function area(poly){
  let s=0;
  for(let i=2;i<poly.length;i++)s+=u.subVectors(poly[i],poly[0]).cross(v.subVectors(poly[i-1],poly[0])).length()/2;
  return s;
}
function contact(part,target,faces,grip=false){
  const distance=gap(part,target);
  let depth=0,patch=0;
  if(distance<=1)for(const t of part){
    if(grip){
      // The 24-gon's corners grow by sec(pi/24) times its face offset.
      // Reject any end-cap overflow and exclude the whole buried portion.
      const near=clip(t.points,faces,.9914);
      if(!near.length)continue;
      if(near.some(p=>p.y>55||p.y< -52))throw Error('Check grip ends');
      patch+=area(near)-area(clip(t.points,faces,0));
    }
    if(distance||!clip(t.points,faces,-depth).length)continue;
    let hi=40;
    while(hi-depth>1e-5){
      const mid=(hi+depth)/2;
      if(clip(t.points,faces,-mid).length)depth=mid;
      else hi=mid;
    }
  }
  return {gapMm:distance-depth,...grip&&{areaWithin1mmSqMm:patch}};
}
// The thumbwheel is a drum and 12 separate raised bars. Record the
// deepest intrusion into any one piece. Their buried faces don't add up.
function rollerGap(thumb){
  const mesh=triangles(roller),drum=roller.geometry.groups[0].count;
  let result=gap(thumb,mesh);
  if(result)return result;
  for(let i=0;i<roller.geometry.index.count;i+=i===0?drum:36){
    const piece=mesh.filter(t=>t.i>=i&&t.i<i+(i?36:drum));
    result=Math.min(result,contact(thumb,piece,planes(piece)).gapMm);
  }
  return result;
}
function crossings(parts){
  const list=Object.entries(parts).flatMap(([name,arr])=>arr.map(t=>Object.assign(t,{name})));
  list.sort((a,b)=>a.box.min.x-b.box.min.x);
  const hits={};
  for(let i=0;i<list.length;i++){
    const a=list[i];
    for(let j=i+1;j<list.length;j++){
      const b=list[j];
      if(b.box.min.x>a.box.max.x)break;
      if(!a.box.intersectsBox(b.box)||a.points.some(p=>b.points.includes(p)))continue;
      if(pierces(a,b,true)||pierces(b,a,true)){
        const key=[a.name,b.name].sort().join('/');
        if(process.env.CONTACT_DEBUG&&!hits[key])console.error(poses.length-1,key,hit.toArray());
        hits[key]=(hits[key]||0)+1;
      }
    }
  }
  return hits;
}
const wheelFaces=triangles(wheel);
const sides=[-1,1].map(sign=>{
  const grip=wheelFaces.filter(t=>t.points.every(p=>p.z*sign>99&&Math.min(Math.abs(p.y+52),Math.abs(p.y-55))<.001));
  const buttons=wheelFaces.filter(t=>t.points.every(p=>p.x< -17&&p.z*sign>53&&p.z*sign<81&&p.y> -15&&p.y<55));
  const frame=[[56,99],[-51,98]].map(([y,z])=>wheelFaces.filter(t=>t.points.every(p=>
    Math.abs(Math.abs(p.x)-16)<.001&&Math.abs(Math.abs(p.y-y)-8)<.001&&Math.abs(Math.abs(p.z*sign-z)-23)<.001)));
  const hub=wheelFaces.slice(0,44).filter(t=>t.points.every(p=>Math.abs(Math.abs(p.x)-16)<.001));
  const walls=planes(grip);
  if(walls.length!==26||frame.some(f=>f.length!==12)||hub.length!==44)throw Error('Check wheel faces '+[walls.length,...frame.map(f=>f.length),hub.length]);
  return {sign,grip,walls,buttons,frame:[...frame,hub].map(f=>[f,planes(f)])};
});
const poses=[],ranges={},surfaces={};
function record(label,value){
  if(!Number.isFinite(value))throw Error('Invalid result '+label);
  const r=ranges[label]??={min:Infinity,max:-Infinity};
  if(value<r.min){r.min=value;r.minPose=poses.length-1;}
  if(value>r.max){r.max=value;r.maxPose=poses.length-1;}
}
function sample(steer,paddleL,paddleR,biasReach,biasStep,squeeze){
  const c={steer,paddleL,paddleR,biasReach,biasStep,bp:squeeze,gear:4,vx:60};
  wheel.userData.setRevs(10200,c,poses.length/60); wheel.updateMatrixWorld(true);
  const parts=patches();
  poses.push({turnDeg:wheel.rotation.x*180/Math.PI,paddleL,paddleR,biasReach,biasStep,squeeze});
  for(const {sign,grip,walls,buttons,frame} of sides){
    const side=sign<0?'L':'R',here=t=>t.a.z*sign>0;
    const {paddle,...skin}=Object.fromEntries(Object.entries(parts).map(([name,arr])=>[name,arr.filter(here)]));
    const plate=planes(paddle),whole=Object.values(skin).flat();
    record(side+'.paddle.faceXmm',Math.max(...paddle.map(t=>t.box.max.x)));
    surfaces[side]??=topology(whole);
    for(const [name,part] of Object.entries(skin)){
      for(const [metric,value] of Object.entries(contact(part,grip,walls,true)))record(side+'.'+name+'.grip.'+metric,value);
      if(name==='index'||name==='middle')record(side+'.'+name+'.paddle.gapMm',contact(part,paddle,plate).gapMm);
    }
    record(side+'.thumb.buttons.gapMm',gap(skin.thumb,buttons));
    if(sign<0)record('L.thumb.roller.'+(biasReach===1?'reach':biasReach===0?'rest':'moving')+'.gapMm',rollerGap(skin.thumb));
    frame.forEach(([mesh,faces],i)=>{
      const value=contact(whole,mesh,faces).gapMm;
      record(side+'.'+['top','bottom','hub'][i]+'.gapMm',value);
      if(value<0&&process.env.CONTACT_DEBUG)for(const [name,part] of Object.entries(skin)){
        const d=contact(part,mesh,faces).gapMm;
        if(d<0)console.error(i,name,d);
      }
    });
    const hits=crossings(skin);
    for(const a in skin)for(const b in skin)if(a<=b)
      record(side+'.crossingPairs.'+a+'/'+b,hits[a+'/'+b]||0);
    record(side+'.crossingPairs.total',Object.values(hits).reduce((a,b)=>a+b,0));
  }
}
sample(0,0,0,0,0,0);
if(!process.env.CONTACT_DEBUG){
  for(let i=0;i<=16;i++){
    const stroke=(i%9)/8;
    sample(.38*(i-8)/8,stroke,0,stroke,i%9-4,1-stroke);
    sample(-.38*(i-8)/8,0,stroke,1-stroke,4-i%9,stroke);
  }
  sample(0,0,0,0,0,1);
  for(const steer of [-.38,.38]){
    sample(steer,1,0,1,4,1);
    sample(steer,0,1,1,-4,1);
  }
}
for(const [key,r] of Object.entries(ranges))if(key.includes('/')&&!r.max)delete ranges[key];
// Keep an open seam, a folded web or a floating fingertip from
// passing silently when the model is rebuilt. Allow a legacy comparison.
if (!process.argv[2] && !process.env.CONTACT_DEBUG) {
  for(const [side,g] of Object.entries(surfaces)){
    if(g.components!==1||g.openEdges||g.nonManifoldEdges||g.reversedEdges)
      throw Error(side+' hand must be a single closed surface');
  }
  for(const [key,r] of Object.entries(ranges)){
    if(key.endsWith('gapMm')&&r.min<0) throw Error(key+' penetration in pose '+r.minPose);
    if(key.endsWith('crossingPairs.total')&&r.max>0) throw Error(key+' in pose '+r.maxPose);
    if(/(grip|paddle|roller\.reach)\.gapMm$/.test(key)&&r.max>.25)
      throw Error(key+' lost contact in pose '+r.maxPose);
  }
}
console.log(JSON.stringify({surfaces,poses,ranges},(k,x)=>typeof x==='number'?+x.toFixed(6):x,2));
