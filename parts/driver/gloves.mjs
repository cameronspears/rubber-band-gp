// Run from the project root with Node and cwebp. Cut both sides of a new
// glove directly on the articulated Artec hand in its wheel contact pose.
import {readFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
const hand=JSON.parse(readFileSync('lib/poses.js','utf8').split('const fittedHand=')[1].trim().replace(/;$/,''))
const array=(data,Type)=>new Type(Uint8Array.from(Buffer.from(data,'base64')).buffer)
const v=array(hand.cloth.v,Int16Array),f=array(hand.index,Uint16Array),uv=array(hand.uv,Uint16Array)
const gap=array(hand.cloth.d,Uint8Array)
const N=1536,rgb=Buffer.alloc(3*N*N),cloth=Buffer.alloc(rgb.length),filled=new Uint8Array(N*N)
const {sin,cos,abs,exp,hypot,min,max,round}=Math
const sat=x=>min(1,max(0,x))
const line=(d,r)=>sat((r-abs(d))*2.6+.5)
const repeat=(t,p)=>t-p*round(t/p)
const soft=x=>exp(-x*x)
const thread=[59,78,143],leather=[33,46,93],knit=[39,55,111]
function shade(i,x,y,z,clear){
  // Rotate a tailor's tape around the hand. The facing runs diagonally
  // from the thumb saddle to the little finger side of the palm.
  const u=.8*x+.6*y, t=.8*y-.6*x
  const thumb=z-111+.45*(y-6)+.0035*(x+61)**2
  const thumbSeam=min(thumb,-x-14+.36*y)
  const edge=min(thumbSeam,z-123+.23*y)
  const cuff=u+88-.27*(z-132)
  const contact=sat(1-clear/1.97)
  const palm=sat(.7-.34*edge)*sat(.5+.32*cuff)
  // The model has a plain knit back and a blue seam along the thumb.
  const seam=abs(min(thumb+2,cuff+4))
  const dip=soft((x+49+.31*(y-4))/2.9)*sat((113-z)/9)
  const welt=soft((seam-1.1)/.74)
  const stitch=line(repeat(u+.65*z,2.3),.73)*line(seam-2.4,.29)
  const base=stitch>.5?thread:palm>.5?leather:knit
  const fold=soft((u+66+.28*t+2*sin(.3*z))/2.1)+.66*soft((u+58+.11*t+3*sin(.24*z))/1.7)
  const grip=soft(hypot(repeat(t+.3*z,3.1),repeat(u-.6*z,3.1))/1.03)*palm
  const yarn=sin(7.6*(u+.32*z)+1.3*sin(4*t))*sin(6.2*(t+.54*z)+.38*sin(3*x))
  const lint=sin(172.3*x+88*y)*cos(45*z-17*y)
  const relief=.39+.16*yarn+.065*lint+.24*grip+.21*welt+.24*stitch-.2*dip-.2*fold
  const top=.97+.114*yarn+.105*lint+.13*welt-.28*soft(seam/.78)-.25*dip-.14*fold+.38*grip
  const load=.55-.36*fold+.13*sin(1.4*u+.65*z)-.25*dip+.07*yarn
  for(let j=0;j<3;j++)rgb[3*i+j]=min(255,max(0,base[j]*top*(1-.18*contact)))
  cloth[3*i]=255*sat(relief)
  cloth[3*i+1]=255*sat(.88-.28*grip)
  cloth[3*i+2]=255*sat(load)
  filled[i]=1
}
const tex=Float32Array.from(uv,t=>N*t/65535-.5)
for(let k=0;k<f.length;k+=3){
  const a=f[k],b=f[k+1],c=f[k+2]
  const x=tex[2*a],y=tex[2*a+1]
  const u=tex[2*b]-x,t=tex[2*b+1]-y,s=tex[2*c]-x,w=tex[2*c+1]-y
  const det=u*w-t*s
  if(!det)continue
  const x1=min(N-1,x+max(0,u,s)),y1=min(N-1,y+max(0,t,w))
  for(let l=max(0,Math.ceil(y+min(0,t,w)));l<=y1;l++){
    for(let j=max(0,Math.ceil(x+min(0,u,s)));j<=x1;j++){
      const h=((j-x)*w-(l-y)*s)/det,m=((l-y)*u-(j-x)*t)/det,n=1-h-m
      if(min(h,m,n)<-.00001)continue
      const mm=p=>.01*(n*v[3*a+p]+h*v[3*b+p]+m*v[3*c+p])
      shade(l*N+j,mm(0),mm(1),mm(2),.01*(n*gap[a]+h*gap[b]+m*gap[c]))
    }
  }
}
// Extend all UV islands through a mip border.
for(let step=1;step<=9;step++)for(let j=N;j<filled.length-N;j++){
  if(filled[j])continue
  for(const k of [j-1,j+1,j-N,j+N])if(filled[k]&&filled[k]<=step){
    for(let i=0;i<3;i++){rgb[3*j+i]=rgb[3*k+i];cloth[3*j+i]=cloth[3*k+i]}
    filled[j]=step+1
    break
  }
}
for(const [file,data] of [['race-knit',rgb],['race-palm',cloth]]){
  const input=Buffer.concat([Buffer.from('P6\n'+N+' '+N+'\n255\n'),data])
  execFileSync('cwebp',['-quiet','-q','91','-m','5','-o','textures/'+file+'.webp','--','-'],{input})
}
