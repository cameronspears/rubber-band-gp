// Dimensions in metres. Fence UVs come from trackFace, with one U per 66 cm.
const NATIVE_CITY = `
// A unit plane is centred at zero. Props place the origin at the roots
// or the spectator's feet, and store height in the second matrix column.
fn cityCard(m:mat4x4f,kind:f32,eye:vec3f)->mat4x4f {
  if(kind!=15. && kind!=16.){return m;}
  let tree=kind==16.;
  let scaleY=length(m[1].xyz);
  let h=select(1.72,1.,tree)*scaleY;
  let width=select(.61,1.07,tree)*scaleY;
  let facing=normalize(vec3f(eye.x-m[3].x+.00001,0.,eye.z-m[3].z));
  let right=vec3f(facing.z,0.,-facing.x);
  return mat4x4f(vec4f(right*width,0.),vec4f(0.,h,0.,0.),
                vec4f(facing,0.),m[3]+vec4f(0.,.5*h,0.,0.));
}
fn cityHash(q:vec2f)->f32 {
  let a=fract(q.xyx*vec3f(.1031,.1030,.0973));
  let b=a+dot(a,a.yzx+33.33);
  return fract((b.x+b.y)*b.z);
}
fn cityNoise(q:vec2f)->f32 {
  let p=floor(q);
  let f=smoothstep(vec2f(0.),vec2f(1.),fract(q));
  return mix(mix(cityHash(p),cityHash(p+vec2f(1.,0.)),f.x),
             mix(cityHash(p+vec2f(0.,1.)),cityHash(p+1.),f.x),f.y);
}
fn cityWire(x:vec3f,w:vec3f)->vec3f {
  return floor(x)*w+clamp(fract(x)-1.+w,vec3f(0.),w);
}
fn citySurface(base:vec3f,p:vec3f,n:vec3f,uv:vec2f,kind:f32,night:f32)->vec4f {
  let vertical=vec2f(dot(p.xz,normalize(vec2f(n.z,-n.x)+vec2f(.00001))),p.y);
  let q=select(vertical,p.xz,abs(n.y)>.7);
  let fw=max(fwidth(q),vec2f(.0001));
  let fp=uv*vec2f(.66,1.);
  let wires=vec3f((fp.x+fp.y)*14.142,(fp.x-fp.y)*14.142,fp.y*2.);
  let dw=max(fwidth(wires),vec3f(.0001));
  if(kind==17.){
    let widths=vec3f(.106,.106,.033);
    let pulse=(cityWire(wires+.5*dw,widths)-cityWire(wires-.5*dw,widths))/dw;
    let mesh=1.-(1.-pulse.x)*(1.-pulse.y);
    let coverage=max(.9*mesh,pulse.z);
    let band=min(abs(fp.y-1.07),abs(fp.y-5.96));
    let rope=(1.-smoothstep(.012,.012+.5*dw.z,band))*min(1.,.048/dw.z);
    let steel=vec3f(.29,.312,.335)*(.85+.3*cityNoise(fp*vec2f(.4,1.5)));
    let wire=mix(steel,vec3f(.09,.11,.14),pulse.z/max(.001,coverage));
    return vec4f(wire*mix(.55,1.,smoothstep(.05,.7,fp.y)),max(coverage,rope*.94));
  }
  if(kind==16.){
    let x=uv.x-.5;
    let grain=cityNoise(uv*93.);
    let bough=cityNoise(uv*15.);
    let shade=cityNoise(uv*6.);
    let leaf=length(vec2f(x,(uv.y-.64)*1.17))-.34+.18*(bough-.5)+.12*(grain-.5);
    let trunk=abs(x-.014*sin(8.*uv.y))-(.023-.028*uv.y);
    let green=vec3f(.057,.116,.026)*(.35+.95*shade+.68*grain)*(.5+.76*uv.y);
    let bark=vec3f(.085,.05,.022)*(.55+grain);
    return vec4f(select(bark,green,leaf<0.),1.-smoothstep(-.012,.012,min(trunk,leaf)));
  }
  if(kind==15.){
    let x=abs(uv.x-.5);
    let y=uv.y;
    let head=length(vec2f(x,(y-.89)*2.65))-.245;
    let torso=max(x-.35-.10*smoothstep(.44,.75,y),abs(y-.60)-.19);
    let legs=max(abs(x-.18)-.128,y-.44);
    let dye=mix(vec3f(.022,.029,.047),base,smoothstep(.40,.42,y));
    let skin=mix(vec3f(.50,.25,.14),vec3f(.034,.018,.012),smoothstep(.91,.95,y));
    return vec4f(select(dye,skin,head<0.)*(1.-.35*x),1.-smoothstep(-.012,.012,min(head,min(torso,legs))));
  }
  let wallNoise=cityNoise(q/2.7);
  let damp=1.-smoothstep(.05,1.1,p.y-.35*wallNoise);
  let washes=cityNoise(q*vec2f(1.7,.15));
  var wall=base*(.90+.2*wallNoise)*(1.-.35*damp-.16*smoothstep(.55,.93,washes));
  if(abs(n.y)>.7){return vec4f(base*(.84+.16*wallNoise),1.);}
  if(kind==10.){
    let panels=vec2f(3.,1.2);
    let joint=abs(fract(q/panels+.5)-.5)*panels;
    let line=1.-smoothstep(.008,.008+length(fw),min(joint.x,joint.y));
    return vec4f(wall*(1.-.13*line*(1.-smoothstep(.05,.15,length(fw)))),1.);
  }
  let tower=kind==11.;
  let house=kind==12.;
  let block=kind==13.;
  let pitch=select(select(vec2f(3.,3.),vec2f(3.,3.6),block),
                   select(vec2f(2.8,3.1),vec2f(1.5,3.8),tower),tower||house);
  let store=(house||block) && p.y<pitch.y*1.15;
  let size=select(select(vec2f(.44,.60),vec2f(.42,.56),house),
                  select(vec2f(.86,.68),vec2f(.94,.78),tower),tower||store||kind==14.);
  let cell=q/pitch;
  let id=floor(cell)+floor(dot(p.xz,n.xz))*vec2f(.13,.91);
  let f=fract(cell);
  let filterWidth=fw/pitch;
  let detail=1.-smoothstep(.15,.50,max(filterWidth.x,filterWidth.y));
  let inset=.5*size-abs(f-.5);
  let edge=min(inset.x,inset.y);
  let glass=clamp((edge-.026)/max(.004,max(filterWidth.x,filterWidth.y))+.5,0.,1.);
  let mullion=select(.025,.01,tower);
  let divider=1.-smoothstep(mullion,mullion+filterWidth.x,abs(f.x-.5));
  let room=cityHash(id);
  let tint=cityHash(id.yx+29.);
  let shade=1.-.5*smoothstep(.48+.33*room,.52+.33*room,f.y);
  let occupied=step(select(.76,.57,tower||store),room);
  let bulb=mix(vec3f(1.45,.83,.38),vec3f(.64,.84,1.13),tint*tint);
  let reflection=vec3f(.038,.071,.109)*(.45+.65*cityNoise(q/9.)+.21*tint);
  let panes=mix(reflection,reflection*.22+bulb*occupied*shade,night);
  if(tower){wall*=.3;}
  if(block){wall*=1.+.14*(step(.94,f.y)-.5*step(f.y,.05));}
  let jamb=select(vec3f(.066,.074,.082),wall*1.13,house||block);
  let opening=mix(wall,jamb,step(0.,edge));
  let closeColor=mix(opening,panes,glass*(1.-.86*divider));
  let farColor=mix(wall,mix(vec3f(.04,.06,.09),vec3f(.20,.15,.095),night),size.x*size.y);
  return vec4f(mix(farColor,closeColor,detail),1.);
}`;
