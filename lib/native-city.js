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
  let tangent=normalize(vec2f(n.z,-n.x)+vec2f(.00001));
  let vertical=vec2f(dot(p.xz,tangent),p.y);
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
    let torso=max(x-.285-.07*smoothstep(.44,.75,y),abs(y-.59)-.19+.48*x*x);
    let arm=max(abs(x-.39+.10*(y-.52))-.073,abs(y-.564)-.148);
    let neck=max(x-.105,abs(y-.782)-.066);
    let legs=max(abs(x-.16)-.126+.035*(1.-y),y-.44);
    let dye=mix(vec3f(.022,.029,.047),base,smoothstep(.405,.427,y));
    let skin=mix(vec3f(.50,.25,.14),vec3f(.034,.018,.012),smoothstep(.91,.95,y));
    let c=select(dye,skin,min(head,neck)<0. || (arm<0. && y<.59));
    let silhouette=min(min(head,neck),min(arm,min(torso,legs)));
    return vec4f(c*(1.-.94*x)*(.65+.35*y),1.-smoothstep(-.012,.012,silhouette));
  }
  let wallNoise=cityNoise(q/2.7);
  let damp=1.-smoothstep(.05,1.1,p.y-.35*wallNoise);
  let washes=cityNoise(q*vec2f(1.7,.15));
  var wall=base*(.90+.2*wallNoise)*(1.-.35*damp-.16*smoothstep(.55,.93,washes));
  if(abs(n.y)>.7){return vec4f(base*(.84+.16*wallNoise)*select(1.,1.-.94*night,kind>=11.),1.);}
  if(kind==10.){
    let panels=vec2f(3.,1.2);
    let joint=abs(fract(q/panels+.5)-.5)*panels;
    let line=1.-smoothstep(.008,.008+length(fw),min(joint.x,joint.y));
    return vec4f(wall*(1.-.13*line*(1.-smoothstep(.05,.15,length(fw)))),1.);
  }
  let tower=kind==11.;
  let house=kind==12.;
  let block=kind==13.;
  let pitch=select(select(vec2f(3.,3.),vec2f(3.,3.),block),
                   select(vec2f(2.8,3.1),vec2f(1.5,3.8),tower),tower||house);
  let store=(house||block) && p.y<pitch.y*1.15;
  let size=select(select(vec2f(.67,.64),vec2f(.42,.56),house),
                  select(vec2f(.86,.68),vec2f(.94,.78),tower),tower||store||kind==14.);
  let cell=q/pitch;
  let id=floor(cell)+floor(dot(p.xz,n.xz))*vec2f(.13,.91);
  let f=fract(cell);
  let filterWidth=fw/pitch;
  let detail=1.-smoothstep(.15,.50,max(filterWidth.x,filterWidth.y));
  let inset=.5*size-abs(f-.5);
  let aa=max(filterWidth,vec2f(.001));
  let coverage=saturate(inset/aa+.5);
  let glass=coverage.x*coverage.y;
  let room=cityHash(id);
  let tint=cityHash(id.yx+29.);
  let view=normalize(scene.eye.xyz-p);
  let facing=max(dot(n,view),.05);
  let ray=-vec2f(dot(view.xz,tangent),view.y)/facing;
  let glassUV=f-.5+ray*select(.21,.09,tower)/pitch;
  let jamb=saturate((.5*size-abs(glassUV)-.018)/aa+.5);
  let frame=select(vec2f(.026,.019),vec2f(.009,.008),tower);
  let dividers=saturate((frame-abs(glassUV))/aa+.5)*min(vec2f(1.),2.*frame/aa);
  let clear=jamb.x*jamb.y*(1.-.89*dividers.x)*(1.-.86*dividers.y);
  // Intersect the view ray with the room walls, floor, ceiling and back wall.
  let inside=clamp(glassUV/size+.5,vec2f(0.),vec2f(1.));
  let span=pitch*size;
  let hit=abs(step(vec2f(0.),ray)-inside)*span/max(abs(ray),vec2f(.001));
  let depth=min(min(hit.x,hit.y),select(4.5,8.,tower));
  let ceiling=select(.74,1.14,hit.y<=depth && ray.y>0.);
  let shade=1.-.48*smoothstep(.48+.33*room,.52+.33*room,f.y);
  let occupied=step(select(.58,.36,tower||store),room);
  let bulb=mix(vec3f(.87,.61,.39),vec3f(.46,.55,.72),select(tint*tint,.84,tower));
  let reflection=vec3f(.035,.052,.078)*(.45+.65*cityNoise(q/9.)+.21*tint);
  let panes=mix(reflection*(1.-.13*depth*.7),reflection*.11+
      bulb*occupied*shade*ceiling*(.55+.45*facing),night);
  if(tower){wall*=.3;}
  if(block){wall*=1.+.14*(step(.94,f.y)-.5*step(f.y,.05));}
  wall*=1.-.943*night;
  let opening=wall*mix(.52,.19,clear);
  let closeColor=mix(wall,mix(opening,panes,clear),glass);
  let farColor=mix(wall,mix(vec3f(.035,.05,.072),vec3f(.13,.11,.09),night),glass);
  return vec4f(mix(farColor,closeColor,detail),1.);
}`;
