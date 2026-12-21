// Match lighting to the geometry it came from, including both distances.
function carShape(g){
  let hash=2166136261;
  for(const a of [g.attributes.position.array,g.attributes.normal.array,g.index.array]){
    for(let i=0;i<a.length;i++)hash=Math.imul(hash^Math.round(a[i]*1000),16777619);
  }
  return g.attributes.position.count+'-'+(hash>>>0);
}

async function createCarLight(device) {
  const response=await fetch('lib/car-light.bin');
  if(!response.ok)throw Error('Car lighting is missing');
  const stream=response.body.pipeThrough(new DecompressionStream('gzip'));
  const bytes=new Uint8Array(await new Response(stream).arrayBuffer());
  const line=bytes.indexOf(10);
  const {offsets,count}=JSON.parse(new TextDecoder().decode(bytes.subarray(0,line)));
  const data=new DataView(bytes.buffer,line+1,count*6);
  // The floor map contains independent light directions. A PNG upload can
  // premultiply RGB by the visibility of the overhead light in alpha.
  const width=256*(1+BANK_BINS/4);
  const map=device.createTexture({label:'Road lighting beneath the pack',size:[width,160],
    mipLevelCount:6,format:'rgba8unorm',usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.COPY_DST});
  let offset=line+1+count*6;
  for(let mipLevel=0;mipLevel<6;mipLevel++){
    const w=width>>mipLevel,h=160>>mipLevel;
    device.queue.writeTexture({texture:map,mipLevel},bytes.subarray(offset),{bytesPerRow:w*4},[w,h]);
    offset+=w*h*4;
  }
  if(offset!==bytes.length)throw Error('Unexpected car lighting size');
  function attach(g){
    const start=offsets[carShape(g)],codes=new Float32Array(3*g.attributes.position.count);
    if(start===undefined){
      console.warn('Rebake car lighting for changed geometry',g.uuid);
      codes.fill(0x777);
    }else{
      for(let i=0;i<codes.length;i++)codes[i]=data.getUint16(start*6+i*2,true);
    }
    g.setAttribute('aShelter',new THREE.BufferAttribute(codes,3));
  }
  return {attach,ground:map.createView()};
}

// The lamps move around the car as it turns. The bake stores visible
// fractions at three distances, in twelve directions around the wheels.
const BANK_STEPS=12, BANK_RADII=[.85,1.7,3.4];
const BANK_BINS=BANK_STEPS*BANK_RADII.length;
function floodWeights(weights,start,lamps,inverse,x,y,z){
  weights.fill(0,start,start+BANK_BINS);
  let total=0;
  for(const [lx,ly,lz,ax,az] of lamps){
    const dx=lx-x,dz=lz-z,d2=dx*dx+dz*dz;
    if(d2>=90*90 || ly<=y-2)continue;
    const d=Math.sqrt(d2);
    const f=(ax||az) ? .1+.9*smooth(-.35,.45,-(dx*ax+dz*az)/(d||1)):1;
    // Match floodMap's beam pattern and falloff at the car.
    const strength=f*smooth(-2,10,ly-y)*(1-smooth(54,90,d))/(1+d2/(24*24))**1.5;
    total+=strength;
    const dy=ly-y;
    const u=dx*inverse[0]+dy*inverse[4]+dz*inverse[8];
    const v=dx*inverse[2]+dy*inverse[6]+dz*inverse[10];
    const h=dx*inverse[1]+dy*inverse[5]+dz*inverse[9];
    const turn=(1+Math.atan2(v,u)/(2*Math.PI))*BANK_STEPS;
    const k=Math.floor(turn),next=turn-k;
    const slope=Math.sqrt(u*u+v*v)/Math.max(.1,h);
    let j=0;
    while(j<BANK_RADII.length-1 && slope>BANK_RADII[j])j++;
    const inner=j?BANK_RADII[j-1]:0;
    const mix=Math.min(1,(slope-inner)/(BANK_RADII[j]-inner));
    const a=start+k%BANK_STEPS+j*BANK_STEPS;
    const b=start+(k+1)%BANK_STEPS+j*BANK_STEPS;
    weights[a]+=strength*(1-next)*mix;
    weights[b]+=strength*next*mix;
    if(j){
      weights[a-BANK_STEPS]+=strength*(1-next)*(1-mix);
      weights[b-BANK_STEPS]+=strength*next*(1-mix);
    }
  }
  if(total>0)for(let k=start;k<start+BANK_BINS;k++)weights[k]/=total;
}

function packFootprints(frame) {
  // 8m cells wrap every 256 m. A wrapped address may add a candidate,
  // never replace it. Fragment height rejects any bridge deck above us.
  const tiles=new Uint8Array(frame.buffer,4*376,32*32);
  const local=new THREE.Matrix4();
  return ()=>{
    tiles.fill(0);
    if(!race)return;
    for(let i=0;i<race.cars.length && i<8;i++){
      const c=race.cars[i],m=c===car?carMesh:c.mesh;
      if(!m?.visible)continue;
      const ud=m.userData,b=ud.frame.matrixWorld;
      const e=b.elements, x=e[12],z=e[14];
      local.copy(b).invert().toArray(frame,216+i*16);
      if(TOD.t.night)floodWeights(frame,636+i*BANK_BINS,track.roadLamps||[],local.elements,x,e[13],z);
      const theta=ud.wheels[0].pivot.rotation.y;
      const sign=e[0]*track.TX[c.idx]+e[2]*track.TZ[c.idx];
      frame[344+i*4]=Math.cos(theta);frame[345+i*4]=-Math.sin(theta);
      frame[346+i*4]=sign<0?-1:1;
      frame[347+i*4]=ud.lamp?.color.r>1?1:0;
      for(let a=Math.floor((x-5)/8);a<=Math.floor((x+5)/8);a++){
        for(let b=Math.floor((z-5)/8);b<=Math.floor((z+5)/8);b++){
          tiles[(a&31)+(b&31)*32]|=1<<i;
        }
      }
    }
  };
}

// Reserve the last vector per wheel for the unsprung frame. The axis
// remains fixed as the rim spins. Load moves with braking and roll.
function wheelStep(ud,front,pivot,wm,info,cut){
  const spin=wm.rotation.z;
  info.turn=post.blur&&!cut?clamp((spin-(info.spin??spin))*post.shutter,-1.4,1.4)/(2*Math.PI):0;
  info.spin=spin;
  info.metres=ud.treadRun||0;
  const u=spin/(2*Math.PI);
  info.phase=(pivot.position.z>0?1:-1)*(1+(u-Math.floor(u)));
  const m=ud.frame.matrixWorld.elements;
  const z=pivot.position.z;
  const compression=clamp(.011-.31*ud.body.position.y-(front?.56:-.56)*ud.body.rotation.z+
    .34*z*ud.body.rotation.x,.004,.021);
  info.x=m[4]*compression; info.y=m[5]*compression; info.z=m[6]*compression;
}

const NATIVE_CONTACT = `
// R is the visible hemisphere, GB the left and right bays and A the
// light directly overhead. The tyre rotates above the road contact.
fn lightUnder(q:vec3f,i:u32,level:f32,cell:vec4f)->vec4f {
  let steer=scene.hubs[i];
  let axle=vec2f(1.9,select(-.8,.8,q.z>0.));
  let d=q.xz-axle;
  let rotated=vec2f(dot(d,steer.xy),dot(d,vec2f(-steer.y,steer.x)));
  let blend=(1.-smoothstep(.31,.53,length(d)))*smoothstep(.37,.60,abs(q.z));
  let local=q.xz+(rotated-d)*blend;
  let uv=.5+(local-vec2f(.25,0.))*vec2f(.125,-.2);
  // The first tile carries diffuse and tunnel visibility. The rest
  // describe the same car lit from the sides by the street fixtures.
  let pitch=1./f32(${1+BANK_BINS/4});
  let border=exp2(min(5.,max(0.,ceil(level))))*(.5/256.);
  let coord=vec2f(clamp(uv.x,border,1.-border)*pitch,uv.y);
  let mask=textureSampleLevel(liverySheet,skyClamp,coord,level);
  var flood=mask.a;
  if(lampMode==1. && cell.w<1.){
    var sum=vec4f(0.);
    for(var k=0u;k<${BANK_BINS/4}u;k++){
      let a=textureSampleLevel(liverySheet,skyClamp,coord+vec2f(f32(k+1u)*pitch,0.),level);
      sum+=(a-mask.w)*scene.bankWeights[i*${BANK_BINS/4}u+k];
    }
    flood=saturate(mask.w+dot(sum,vec4f(1.)));
  }
  let falloff=vec2f(4.,2.5)-abs(local-vec2f(.25,0.));
  let edge=smoothstep(.0,.55,min(falloff.x,falloff.y));
  let cover=(1.-smoothstep(.085,.33,abs(q.y)))*edge;
  let order=select(mask.bg,mask.gb,steer.z>0.);
  let ratio=saturate(vec2f(-cell.y,cell.y)/max(1.,scene.bays.x));
  let rows=mix(order,vec2f(mask.w),ratio);
  return mix(vec4f(1.),vec4f(mask.r,rows,flood),cover);
}
// Return from the live centre cluster and both strips in the wet road.
// Integrate the three finite sources in a frame aligned to the reflected
// viewing ray. At a grazing angle each image stretches along the road.
fn tailReturn(q:vec3f,eye:vec3f,depth:f32)->f32 {
  if(eye.x>-.12 || eye.y<.025 || q.x> -2.24){return 0.;}
  let dir=normalize(eye.xz);
  let deltaX=vec3f(-2.33,-2.522,-2.522)-q.x;
  let deltaZ=vec3f(0.,-.51,.51)-q.z;
  let along=-(deltaX*dir.x+deltaZ*dir.y);
  let across=deltaZ*dir.x-deltaX*dir.y;
  let above=(vec3f(.31,.68,.68)-q.y)*length(eye.xz)-along*eye.y;
  let collimation=mix(.25,.071,depth);
  let cone=max(vec3f(.018),collimation*along);
  let width=vec3f(.056,.013,.013);
  let height=vec3f(.031,.134,.134);
  let dx=max(abs(across)-width,vec3f(0.));
  let dy=max(abs(above)-height,vec3f(0.));
  let lobe=1./(1.+(dx*dx+dy*dy)/(cone*cone));
  let spread=width*height/((width+cone)*(height+cone));
  return dot(lobe*lobe,spread)*smoothstep(.12,.67,-eye.x);
}
fn packShade(p:vec3f,cell:vec4f,level:f32,v:vec3f,wet:f32,tails:ptr<function,f32>)->vec4f {
  let tile=vec2u(vec2i(floor(p.xz*.125))&vec2i(31));
  let index=tile.x+(tile.y<<5u);
  let live=scene.hood[index>>4u][(index>>2u)&3u]>>((index&3u)*8u);
  var hits=live&255u;
  var light=vec4f(1.);
  while(hits!=0u){
    let id=firstTrailingBit(hits);
    hits&=hits-1u;
    let q=scene.floorOf[id]*vec4f(p,1.);
    if(abs(q.y)<.33 && abs(q.z)<2.5 && abs(q.x-.25)<4.){
      light*=lightUnder(q.xyz,id,level,cell);
      if(wetRoad && wet>0. && scene.hubs[id].w>0.){
        let eye=(scene.floorOf[id]*vec4f(v,0.)).xyz;
        *tails+=tailReturn(q.xyz,eye,wet);
      }
    }
  }
  return light;
}
// At rest, a one-texel interval gives the ordinary bilinear sample.
// At speed, integrate every texel crossing the shutter, including grooves.
fn rollSum(t:texture_2d<f32>,uv:vec2f,turn:f32)->vec3f{
  let size=f32(textureDimensions(t,0).x)*.5;
  let arc=max(1.,abs(turn)*size);
  let edge=fract(uv.x+vec2f(-.5,.5)*arc/size);
  let x=.125+(edge+.5/size)*.5;
  let dx=dpdx(uv)*vec2f(.5,1.);
  let dy=dpdy(uv)*vec2f(.5,1.);
  let a=textureSampleGrad(t,linearWrap,vec2f(x.x,uv.y),dx,dy);
  let b=textureSampleGrad(t,linearWrap,vec2f(x.y,uv.y),dx,dy);
  let m=textureSampleGrad(t,linearWrap,vec2f(.875,uv.y),dx,dy);
  return clamp(m.rgb+(b.rgb-a.rgb)/arc,vec3f(0.),vec3f(1.));
}
`;

// For each strip around the tyre store a periodic integral. Subtracting
// its mean lets the strip wrap at the seam without a jump. A camera
// exposure then costs two ends of the sweep and the mean for that row.
function wheelIntegrals(){
  const saved=new WeakMap(),linear=new Float32Array(256);
  for(let i=0;i<256;i++){
    const c=i/255;
    linear[i]=c<=.04045?c/12.92:Math.pow((c+.055)/1.055,2.4);
  }
  return function integrate(t,data=false){
    if(saved.has(t))return saved.get(t);
    const image=t.image,w=image.width,h=image.height;
    const bytes=image.getContext('2d').getImageData(0,0,w,h).data;
    const pixels=new Uint16Array(w*h*8);
    const samples=new Float64Array(3*w),mean=new Float64Array(3);
    const half=THREE.DataUtils.toHalfFloat;
    for(let y=0;y<h;y++){
      mean.fill(0);
      for(let x=0;x<w;x++){
        const i=(x+w*y)*4,j=3*x;
        if(data){
          samples[j]=bytes[i]/255;
          samples[j+1]=bytes[i+1]/255;
          samples[j+2]=1-smooth(.06,.49,samples[j]);
        }else{
          for(let c=0;c<3;c++)samples[j+c]=linear[bytes[i+c]];
        }
        for(let c=0;c<3;c++)mean[c]+=samples[j+c];
      }
      // Leave a quarter-turn border on each end for derivative filtering.
      const start=y*w*8;
      for(let c=0;c<3;c++){
        const value=mean[c]/w;
        let sum=0;
        for(let x=0;x<w;x++){
          const j=start+w+x*4+c;
          pixels[j]=half(sum);
          sum+=samples[x*3+c]-value;
        }
        const m=half(value);
        for(let j=start+6*w+c;j<start+8*w;j+=4)pixels[j]=m;
      }
      pixels.copyWithin(start,start+4*w,start+5*w);
      pixels.copyWithin(start+5*w,start+w,start+2*w);
    }
    const map=new THREE.DataTexture(pixels,w*2,h,THREE.RGBAFormat,THREE.HalfFloatType);
    map.flipY=t.flipY;map.generateMipmaps=true;
    saved.set(t,map);
    return map;
  };
}

// A bank of stadium projectors and a shorter service light subtend
// very different angles. Carry their true centres and apertures with
// each car. The next candidate fades in as the previous one recedes.
function trackLamps(frame,start){
  const rank=new Float64Array(4), chosen=[];
  function lamps(list,car,offset,strip){
    const n=strip?2:3;
    rank.fill(strip?34*34:52*52);
    for(const l of list){
      if(!l[5])continue;
      const dx=l[0]-car[12],dy=l[1]-car[13],dz=l[2]-car[14];
      const d=dx*dx+dy*dy+dz*dz;
      if(d>=rank[n]||dy<=.5)continue;
      let j=n;
      while(j>0 && d<rank[j-1]){
        rank[j]=rank[j-1];chosen[j]=chosen[j-1];j--;
      }
      rank[j]=d;chosen[j]=l;
    }
    for(let j=0;j<n;j++,offset+=8){
      const weight=smooth(0,.14,1-rank[j]/rank[n]);
      frame[offset+3]=weight;
      if(!weight)continue;
      const l=chosen[j],tall=!strip && l[5]===1.05;
      frame[offset]=l[0]+(tall?l[3]:0);
      frame[offset+1]=l[1]-(strip?0:tall?.45:.30);
      frame[offset+2]=l[2]+(tall?l[4]:0);
      frame[offset+4]=l[3];
      frame[offset+5]=l[4];
      frame[offset+6]=l[5];
      frame[offset+7]=strip?l[6]:+tall;
    }
  }
  return links=>{
    for(let i=0;i<race.cars.length && i<8;i++){
      const c=race.cars[i],m=c===car?carMesh:c.mesh;
      if(!m)continue;
      links.get(m).owner.index=i;
      frame[start+8*40+i]=carFilm(c);
      if(!m.visible||!TOD.t.night)continue;
      const position=m.userData.frame.matrixWorld.elements;
      lamps(track.roadLamps||[],position,start+i*40,false);
      lamps(track.stripLights||[],position,start+i*40+24,true);
    }
  };
}
