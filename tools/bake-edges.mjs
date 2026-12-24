// node tools/bake-edges.mjs with cwebp installed. Each row covers 12 m.
// The gutter above and below a row keeps adjacent finishes out of the mips.
import {execFileSync} from 'node:child_process';
import {writeFileSync} from 'node:fs';
import {hash,noise,edge,sat} from './surface-noise.mjs';
const {abs,floor,hypot,min,max,round,sin,PI}=Math;
const w=2048, h=1024, pixels=Buffer.alloc(w*h*3);
const cut=(d,r)=>sat(.5+(r-d)*165);
function bolt(x,y,r) {
  const d=hypot(x,y), k=y/r;
  if(d<r*.68) return 154+59*k;
  if(d<r*.82) return 52;
  if(d<r) return 161-73*k;
  if(hypot(x-.002,y+.006)<r+.001) return 42;
}
function concrete(u,v,grain) {
  const x=u*12,y=v*1.07,id=floor(x/3),joint=3*edge(x/3), dirt=noise(u,v,96,4);
  const stone=noise(u,v,690,64), stain=noise(u,v,28,2)+.68*dirt;
  const base=sat(1.-4.6*y+.57*dirt+.39*stone);
  const pits=sat((.93*stone+.54*grain-.47)*11);
  let l=181+18*hash(id,4)+28*stone+36*grain-58*pits
    +30*noise(u,v,7,3)+22*noise(u,v,48,8)-47*base-29*stain;
  // Runoff from the head and abrasion where cars have brushed this slab.
  l-=sat((dirt+.56*noise(u,v,354,2)-.06)*3)*39*v**2;
  const swipe=noise(u,v,9,128)+.41*grain;
  l-=sat(.34+noise(u,v,6,8))*sat(1.-5*abs(y-.5-.14*sin(2*PI*u)))*sat(.5+1.7*swipe)*113;
  const crack=abs(x-1.43-3*id-.13*noise(u,v,4,8)-.032*noise(u,v,7,40));
  if(id%2) l-=cut(crack,.005)*76*sat(.94-y+grain);
  const hole=hypot(joint-.24,abs(y-.61)-.285);
  l-=49*cut(hole,.023)+36*cut(hole,.015)+12*cut(hole,.032);
  // Chamfer, gap, lifting socket and the coupling at either end.
  const d=joint+.007*grain+.008*stone;
  l+=21*cut(d,.034)-57*cut(d,.024)-99*cut(d,.011);
  if(abs(y-.875)<.047 && abs(joint-.083)<.034) l=64+32*grain+(y<.848?73:0);
  if(abs(y-.135)<.039 && abs(joint-.925)<.12) l=38+16*grain+18*stone;
  if(y>1.043) l+=12;
  if(id===2 && abs(y-.973)<.031 && abs(joint-.14)<.065) return [201,114+grain*24,33];
  return [l+5,l+2-4*base,l-5-10*base];
}
function rail(u,v,grain) {
  const x=12*u, f=v*2, t=f-floor(f), y=t*.375, d=edge(x/4)*4;
  const splice=d<.095, p=abs(t-.5);
  // Folds at the shoulders catch the sky. Oxidation follows the joints.
  const oxide=sat(.54+noise(u,v,93,6))*sat(1.-d*7.5)*sat(1.2-t);
  let l=149+27*grain+37*noise(u,v,432,42)+15*noise(u,v,12,4)
    +16*noise(u,v,3,124)+7*sin(y*520)-39*oxide;
  l+=17*cut(abs(p-.234),.082)-32*cut(p,.092)-53*cut(.5-p,.05);
  if(splice) l+=7;
  if(abs(d-.095)<.008) l-=76;
  const b=bolt(d-.05,abs(y-.1875)-.105,.024)??bolt(edge(x/2)*2,y-.1875,.027);
  if(b!==undefined) l=b;
  return [l-7+36*oxide,l-6*oxide,l+6-19*oxide];
}
function belt(u,v,grain) {
  const x=u*12, y=1.1*v, d=edge(x);
  const bed=edge(1.5*x), seam=edge(y/.221);
  const dirt=noise(u,v,113,4)+.37*grain;
  let l=205+28*grain+24*dirt+19*noise(u,v,17,6)-48*sat(1.-3.9*v)-42*sat(1.-bed*4);
  if(y<.11 || y>1.026) {
    const a=27+36*bed+16*grain-21*cut(seam,.039);
    return [a,a+1,a+4];
  }
  const b=bolt(d-.083,abs(y-.567)-.337,.033);
  if(b!==undefined) return [b,b+2,b+6];
  l-=92*cut(d,.009)+43*cut(d,.022)+36*sat(.5+noise(u,v,7,76))*sat(1.-5*abs(y-.52));
  return floor(x/2)%2 ? [l*.93,l*.19,l*.15] : [l+4,l+1,l-3];
}
function stack(u,v,grain) {
  const x=(u*18-round(u*18-.5)-.5)*.667,y=(v*2-floor(v*2)-.5)*.6;
  const d=hypot(x,y), k=sin(d*390);
  let l=8;
  if(d<.308 && d>.182) l=42+20*grain+5*k+15*sat(1.-abs(d-.257)*28)
    +24*cut(abs(d-.196),.005)+14*cut(abs(d-.285),.003)+y*55;
  return [l,l+1,l+3];
}
const rows=[concrete,rail,belt,stack];
for(let y=0;y<h;y++) {
  const v=sat(((y%256+.5)/256-.1)/.8), sample=rows[y>>8];
  for(let x=0;x<w;x++){
    const rgb=sample((x+.5)/w,v,hash(x,y));
    const off=3*((h-1-y)*w+x);
    for(let j=0;j<3;j++) pixels[off+j]=round(min(255,max(0,rgb[j])));
  }
}
const input=Buffer.concat([Buffer.from('P6\n2048 1024\n255\n'),pixels]);
const packed=execFileSync('cwebp',['-quiet','-q','95','-sharp_yuv','-m','5','-o','-','--','-'],{input,maxBuffer:5<<20});
writeFileSync(new URL('../textures/trackside.webp',import.meta.url),packed);
