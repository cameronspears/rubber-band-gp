// node tools/bake-landmarks.mjs (needs cwebp). Tile order matches buildLandmark.
// RGB stores lightness, relief and roughness. Wrap 32 extra pixels on each
// side of the 192 px repeat so lower mip levels can filter across a joint.
import {hash,noise,edge,sat,fract,mod} from './surface-noise.mjs';
import {execFileSync} from 'node:child_process';
import {writeFileSync} from 'node:fs';
const side=1024, image=Buffer.alloc(side*side*3);
const {abs,min,max,floor,sin,PI}=Math;
function finish(k,u,v) {
  const dust=noise(u,v,150), pits=noise(u,v,60), cloud=noise(u,v,5), stain=noise(u,v,32,3);
  const grit=.13*dust+.13*pits+.1*cloud+.09*stain;
  let l=.68+grit,h=.51+grit,r=.83+grit;
  if(k===1 || k===2 || k===3) {
    const stone=k===1, roof=k===3, w=stone?6:9,n=stone?10:roof?11:18;
    const y=v*n+(stone?.081:.035)*pits;
    const row=mod(floor(y),n), x=u*w+.5*(row%2)+(stone?.24*hash(row,7)+.11*pits:.02*pits);
    const block=hash(mod(floor(x),w),row);
    const d=min(edge(x)*n/w,edge(y));
    const face=sat((d-(stone?.03:.045)-(stone?.066:.022)*dust)*24);
    l=(roof?.17:stone?.39:.86)*(1-face)+face*(.67+block*(roof?.29:.4))+grit;
    h=face*(.61+block*.21)+grit*.77;
    if(roof){ l*=.68+.36*fract(y); h-=.3*fract(y); }
    if(stone){ l-=.14*(1-sat(d*6)); h*=.66+.34*sat(d*8); }
  } else if(k===4) {
    const x=u*9, seam=sat(edge(x)*46),grain=noise(u+stain*.014,v,85,5);
    l=.65+.29*grain+.36*hash(floor(x),4)+grit-.3*(1-seam);
    h=seam*(.53+.2*grain+.22*stain+grit); r=.73+.17*grain;
  } else if(k===5 || k===6 || k===7) {
    const copper=k===7,plate=k===6;
    const x=u*(plate?2:6),y=v*(plate?3:copper?4:1);
    const d=min(edge(x),plate||copper?edge(y):1);
    const pin=plate?sat((.022-Math.hypot(edge(y*6)/6,edge(abs(edge(x))-.047)))*90):0;
    const seam=sat(1-d*(plate?110:22));
    const oxide=copper?noise(u,v,16)*.21+cloud*.34:0;
    l=.68+grit*.57+oxide-.26*seam+.15*pin+.14*stain;
    h=.46+grit*.34+seam*(plate?-.4:.42)+.46*pin;
    r=.47+grit+oxide;
  } else if(k===8) {
    const x=u*2,y=v*4;
    const hole=sat((.045-Math.hypot(edge(2*x-.5),edge(y-.5)))*70);
    const seam=sat(1-min(edge(x),edge(y))*70);
    l+=.108*hash(floor(x),floor(y))-.39*hole-.13*seam;
    h-=.41*hole+.25*seam;
  } else if(k===9) {
    const fold=sin(PI*8*u+noise(u,v,4)*.72);
    l=.72+.12*fold+grit*.6-.11*sat(1-36*edge(u*4)); h+=.25*fold;
  } else if(k===10 || k===12) {
    l=.7+.45*grit; h=.5+.29*grit; r=(k===12?.29:.48)+grit;
  } else if(k===11 || k===13 || k===14) {
    l=.68+.04*stain; h=.5+.022*cloud; r=.12+.04*stain;
  } else if(k===15) {
    l=.54+.46*cloud+.48*stain+.25*noise(u,v,89,6)+.18*noise(u,v,12,13);
    h=l; r=l;
  }
  return [l,h,r];
}
for(let y=0;y<side;y++) for(let x=0;x<side;x++){
  const u=fract((x%256-31.5)/192),v=fract((y%256-31.5)/192);
  const values=finish((x>>8)+4*(y>>8),u,v);
  const off=3*((side-1-y)*side+x);
  for(let j=0;j<3;j++) image[off+j]=Math.round(255*sat(values[j]));
}
const input=Buffer.concat([Buffer.from('P6\n1024 1024\n255\n'),image]);
const packed=execFileSync('cwebp',['-quiet','-q','96','-sharp_yuv','-m','5','-o','-','--','-'],{input,maxBuffer:4<<20});
writeFileSync(new URL('../textures/landmarks.webp',import.meta.url),packed);
