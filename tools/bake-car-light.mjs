// Run node tools/bake-car-light.mjs after changing car geometry.
// Trace the actual race meshes once. No runtime ray queries or browser required.
import {game,run,selfThree} from './engine.mjs';
import {readFileSync,writeFileSync} from 'node:fs';
import {gzipSync} from 'node:zlib';
const source=game(),path=name=>new URL('../lib/'+name,import.meta.url);
const text=[
  source.pick(/^const (TAU|clamp|lerp|smooth|angDiff|RIM_R) /),
  readFileSync(path('helmet.js'),'utf8'),
  readFileSync(path('driver.js'),'utf8'),
  readFileSync(path('cockpit.js'),'utf8'),
  source.grab('const Pod = cockpitGeometry()', '// Helmet paint, shared'),
  'for (const _ of carBodies()) {}',
  source.grab('const wheelGeo =','// The car reflects the sky above'),
  readFileSync(path('native-contact.js'),'utf8')
].join('\n');
const {CARDIM:C,HEAD:H,carShape,BANK_STEPS,BANK_RADII,BANK_BINS,...cars}=run(selfThree(),text,`
  CARDIM,HEAD,carShape,BANK_STEPS,BANK_RADII,BANK_BINS,body:carGeo,distant:distantBody,helmet:helmetGeo,susp:suspGeo,
  front:makeWheelGeo(CARDIM.tyreF),rear:makeWheelGeo(CARDIM.tyreR),
  ff:makeWheelGeo(CARDIM.tyreF,true),fr:makeWheelGeo(CARDIM.tyreR,true)`);
const head=[H.x,H.y,0], zero=[0,0,0], N=96;
function triangles(key,shift=zero){
  const {attributes:{position:p},index}=cars[key].geo, tris=[];
  for(let i=0;i<index.count;i+=3){
    const a=index.array[i],b=index.array[i+1],c=index.array[i+2];
    const x=p.getX(a)+shift[0],y=p.getY(a)+shift[1],z=p.getZ(a)+shift[2];
    const bx=p.getX(b)+shift[0],by=p.getY(b)+shift[1],bz=p.getZ(b)+shift[2];
    const cx=p.getX(c)+shift[0],cy=p.getY(c)+shift[1],cz=p.getZ(c)+shift[2];
    tris.push({x,y,z,u:bx-x,v:by-y,w:bz-z,d:cx-x,e:cy-y,f:cz-z,
      lo:[Math.min(x,bx,cx),Math.min(y,by,cy),Math.min(z,bz,cz)],
      hi:[Math.max(x,bx,cx),Math.max(y,by,cy),Math.max(z,bz,cz)]});
  }
  return tris;
}
function tree(ts){
  const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
  for(const t of ts)for(let a=0;a<3;a++){
    lo[a]=Math.min(lo[a],t.lo[a]);hi[a]=Math.max(hi[a],t.hi[a]);
  }
  const node={lo,hi,left:null,right:null,ts:null,axis:0};
  if(ts.length<=8)node.ts=ts;
  else{
    const sizes=hi.map((v,i)=>v-lo[i]),a=node.axis=sizes.indexOf(Math.max(...sizes));
    ts.sort((p,q)=>p.lo[a]+p.hi[a]-q.lo[a]-q.hi[a]);
    const m=ts.length>>1;
    node.left=tree(ts.slice(0,m));node.right=tree(ts.slice(m));
  }
  return node;
}
function assembly(far){
  const ts=[triangles(far?'distant':'body'),triangles('susp'),triangles('helmet',head)];
  for(const side of [-1,1]){
    ts.push(triangles(far?'ff':'front',[C.front,C.r,side*C.trackF]));
    ts.push(triangles(far?'fr':'rear',[C.rear,C.r,side*C.trackR]));
  }
  return tree(ts.flat());
}
const radius=.72;
function hit(t,x,y,z,a,b,c,ia,ib,ic,limit,ground=false){
  const x1=(t.lo[0]-x)*ia,x2=(t.hi[0]-x)*ia,y1=(t.lo[1]-y)*ib,y2=(t.hi[1]-y)*ib,z1=(t.lo[2]-z)*ic,z2=(t.hi[2]-z)*ic;
  if(Math.min(limit,Math.max(x1,x2),Math.max(y1,y2),Math.max(z1,z2))<Math.max(0,Math.min(x1,x2),Math.min(y1,y2),Math.min(z1,z2)))return limit;
  if(!t.ts){
    const low=(t.axis===0?a:t.axis===1?b:c)>0;
    limit=hit(low?t.left:t.right,x,y,z,a,b,c,ia,ib,ic,limit,ground);
    return (ground?limit<1:limit<=.025)?limit:hit(low?t.right:t.left,x,y,z,a,b,c,ia,ib,ic,limit,ground);
  }
  for(const q of t.ts){
    const px=b*q.f-c*q.e,py=c*q.d-a*q.f,pz=a*q.e-b*q.d;
    const det=q.u*px+q.v*py+q.w*pz;if(Math.abs(det)<1e-12)continue;
    const ax=x-q.x,ay=y-q.y,az=z-q.z,u=(ax*px+ay*py+az*pz)/det;
    if(u<0||u>1)continue;
    const rx=ay*q.w-az*q.v,ry=az*q.u-ax*q.w,rz=ax*q.v-ay*q.u;
    const v=(rx*a+ry*b+rz*c)/det;if(v<0||u+v>1)continue;
    const d=(q.d*rx+q.e*ry+q.f*rz)/det;
    if(d>(ground?1e-8:.0006)&&d<limit){
      if(ground)return d;
      limit=d;
    }
  }
  return limit;
}
const rays=Array.from({length:N},(_,i)=>{
  const r=Math.sqrt((i+.5)/N),theta=i*2.399963229728653;
  return [r*Math.cos(theta),r*Math.sin(theta),Math.sqrt(1-r*r)];
});
const chunks=[], offsets={};let count=0,err=0,base=0;
function trace(key,scene,offset=zero,axle=null){
  const geo=cars[key].geo,{position:p,normal:n}=geo.attributes;
  const signature=carShape(geo);
  if(signature in offsets)throw Error('signature collision');
  offsets[signature]=count;count+=p.count;
  const data=Buffer.alloc(p.count*6);
  for(let i=0;i<p.count;i++){
    const nx=n.getX(i),ny=n.getY(i),nz=n.getZ(i);
    const x=p.getX(i)+offset[0]+.0015*nx,y=p.getY(i)+offset[1]+.0015*ny,z=p.getZ(i)+offset[2]+.0015*nz;
    // Duff et al. orthonormal basis, stable at both poles.
    const sign=nz>=0?1:-1,k=-1/(sign+nz),j=nx*ny*k;
    let sx=0,sy=0,sz=0,oc=0;
    // Nearby occluders dominate diffuse bounce. A floodlight beyond
    // the whole car also casts through the wing and suspension.
    let ux=0,uy=0,uz=0,uo=0,lx=0,ly=0,lz=0,lo=0;
    const blocked=(dir1,dir2,dir3,ia,ib,ic,side)=>
      hit(full,x+axle[0],y+C.r,z+side*axle[1],dir1,dir2,dir3,ia,ib,ic,8)<8;
    for(const [u,v,w] of rays){
      const tx=(1+sign*nx*nx*k)*u+j*v,ty=sign*j*u+(sign+ny*ny*k)*v,tz=-sign*nx*u-ny*v;
      const a=tx+nx*w,b=ty+ny*w,c=tz+nz*w;
      const ia=1/(a||1e-20),ib=1/(b||1e-20),ic=1/(c||1e-20);
      const d=hit(scene,x,y,z,a,b,c,ia,ib,ic,8);
      if(axle?blocked(a,b,c,ia,ib,ic,1):d<8){ux+=tx;uy+=ty;uz+=tz;uo++;}
      if(axle&&blocked(a,b,c,ia,ib,ic,-1)){lx+=tx;ly+=ty;lz+=tz;lo++;}
      const r=Math.min(1,Math.max(0,(d-.025)/(radius-.025))),weight=(1-r)*(1-r);
      sx+=tx*weight;sy+=ty*weight;sz+=tz*weight;oc+=weight;
    }
    // Maximum tangent first moment of a blocked half disk is 2/(3*pi).
    const q=v=>Math.min(14,Math.max(0,Math.round(v*32/N)+7));
    const ao=Math.round(oc*15/N);
    const pack=(a,b,c,o)=>q(a)|(q(b)<<4)|(q(c)<<8)|(Math.round(o*15/N)<<12);
    data.writeUInt16LE(pack(sx,sy,sz,oc),6*i);
    data.writeUInt16LE(pack(ux,uy,uz,uo),6*i+2);
    if(axle)data.writeUInt16LE(pack(lx,ly,lz,lo),6*i+4);
    err+=(ao/15-oc/N)**2;base+=(oc/N)**2;
    if(!Number.isFinite(sx+sy+sz+oc))throw Error(key+' nonfinite');
  }
  chunks.push(data);
}
const full=assembly(false);
{
  const scene=full;
  trace('body',scene);trace('susp',scene);trace('helmet',scene,head);
}
trace('distant',assembly(true));
// A chassis shadow baked onto a spinning wheel would rotate through the tread.
let wheelRays=0;
for(const name of ['front','rear','ff','fr']){
  const axle=(name==='front'||name==='ff')?[C.front,C.trackF]:[C.rear,C.trackR];
  trace(name,tree(triangles(name)),zero,axle);
  wheelRays+=2*cars[name].geo.attributes.position.count*N;
}
// R: incident cosine-weighted sky. G/B: the two real tunnel rows.
// A: one row overhead, for a car that runs close to the wall.
// Angular transfer only. No gamma, artistic floor, sun or shadow tint.

const X=256,Z=160,levels=6,ppm=32,cx=.25, height=6.7, pitch=4, span=9.6;
const qty=56;
const fract=x=>x-Math.floor(x),TAU=Math.PI*2;
const visible=(x,z,a,b,c)=>+(hit(full,x,.00001,z,a,b,c,1/(a||1e-20),1/b,1/(c||1e-20),1,true)===1);
function samples(n,jitter){
  return Array.from({length:n},(_,i)=>{
    const r=Math.sqrt((i+.5)/n),theta=TAU*i*.6180339887498949;
    return {
      rx:(fract(i*.7548776662466927+.5)-.5)*jitter,
      rz:(fract(i*.5698402909980532+.5)-.5)*jitter,
      a:r*Math.cos(theta)*50,b:Math.sqrt(1-r*r)*50,c:r*Math.sin(theta)*50,
      len:(fract(i*.41421356237+.5)-.5)*1.1,
      width:(fract(i*.73205080756+.5)-.5)*.45
    };
  });
}
function transfer(x,z,sky,lamps,id){
  let free=0;
  const turn=TAU*fract(id*.6180339887498949),cs=Math.cos(turn),sn=Math.sin(turn);
  for(const s of sky){
    free+=visible(x+s.rx,z+s.rz,s.a*cs-s.c*sn,s.b,s.a*sn+s.c*cs);
  }
  const result=[free/sky.length];
  // Integrating phase over one bay and summing the three nearest
  // fixtures equals integrating a single offset over [-1.5, 1.5].
  for(const row of [-span,span,0]){
    let through=0,total=0;
    const start=fract(.5+id*.38196601125);
    for(let i=0;i<lamps.length;i++){
      const s=lamps[i],bay=(i+start)*3/lamps.length-1.5;
      const t=Math.min(1,Math.max(0,(Math.abs(bay)-.85)/.65));
      const dx=pitch*bay+s.len,dz=row+s.width-z-s.rz;
      const inv2=1/(dx*dx+dz*dz+height*height),focus=height*Math.sqrt(inv2);
      const weight=(1-t*t*(3-2*t))*focus*(.22+.78*focus)*inv2;
      total+=weight;
      through+=weight*visible(x+s.rx,z+s.rz,dx,height,dz);
    }
    result.push(through/total);
  }
  return result;
}
const sky=samples(qty*2,1/ppm),lamps=samples(qty,1/ppm);
// Trace a finite lamp at each azimuth and elevation in the same frame
// as floodWeights. The overhead response remains the central sample.
const banks=[];
for(const slope of BANK_RADII)for(let j=0;j<BANK_STEPS;j++){
  const a=TAU*j/BANK_STEPS;
  banks.push([11*slope*Math.cos(a),11*slope*Math.sin(a)]);
}
const area=samples(4,1/ppm);
const width=X*(1+BANK_BINS/4);
const field=new Float32Array(width*Z*4);
for(let j=0;j<Z;j++)for(let i=0;i<X;i++){
  const x=cx+(i+.5-X/2)/ppm,z=(Z/2-j-.5)/ppm;
  const pos=4*(i+j*width);
  field.set(transfer(x,z,sky,lamps,i+j*X),pos);
  for(let k=0;k<BANK_BINS;k++){
    const [dx,dz]=banks[k];
    let seen=0;
    for(const s of area)seen+=visible(x+s.rx,z+s.rz,dx+s.len-x,11,dz+s.width-z);
    field[pos+4*X*(1+(k>>2))+(k&3)]=seen/area.length;
  }
}
const chain=[];
let src=field,w=width,h=Z;
for(let m=0;m<levels;m++){
  const data=Buffer.alloc(w*h*4);
  for(let i=0;i<data.length;i++){
    if(!(src[i]>=0&&src[i]<=1.000001))throw Error('bad visibility');
    data[i]=Math.round(255*src[i]);
  }
  chain.push(data);
  if(m===levels-1)break;
  const next=new Float32Array(w*h);
  for(let j=0;j<h;j+=2)for(let i=0;i<w;i+=2)for(let k=0;k<4;k++){
    const p=(j*w+i)*4+k;
    next[(j*w/4+i/2)*4+k]=.25*(src[p]+src[p+4]+src[p+w*4]+src[p+w*4+4]);
  }
  src=next;w/=2;h/=2;
}

// A short JSON line maps each geometry signature to its first vertex.
// Each vertex takes six bytes. Six linear ground levels follow the vertices.
const header=Buffer.from(JSON.stringify({offsets,count})+'\n');
const data=gzipSync(Buffer.concat([header,...chunks,...chain]),{level:9});
writeFileSync(path('car-light.bin'),data);
console.log({vertices:count,vehicleRays:N*count+wheelRays,groundRays:X*Z*(qty*5+BANK_BINS*area.length),
  bytes:data.length,unoccludedError:Math.sqrt(base/count),quantizedError:Math.sqrt(err/count)});
