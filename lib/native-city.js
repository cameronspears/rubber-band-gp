// Dimensions in metres. Fence UVs come from trackFace, with one U per 66 cm.
const NATIVE_CITY = `
// While the scan loads, the fallback card turns around the tree's root.
fn cityCard(m:mat4x4f,eye:vec3f)->mat4x4f {
  let h=length(m[1].xyz);
  let width=1.07*h;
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
    let widths=vec3f(.08,.08,.02);
    let pulse=(cityWire(wires+.5*dw,widths)-cityWire(wires-.5*dw,widths))/dw;
    let mesh=1.-(1.-pulse.x)*(1.-pulse.y);
    let coverage=max(.9*mesh,pulse.z);
    let band=min(abs(fp.y-1.07),abs(fp.y-5.96));
    let rope=(1.-smoothstep(.012,.012+.5*dw.z,band))*min(1.,.048/dw.z);
    let steel=vec3f(.60,.62,.64)*(.85+.3*roadPave(fp*vec2f(.4,1.5)));
    let wire=mix(steel,vec3f(.30,.31,.33),pulse.z/max(.001,coverage));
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
  return vec4f(wall,1.);
}
// Local metres along each face, plus a common seed and roof height.
// Reuse the strip coordinates, since a wall never has track markings.
fn facadeMetres(uv:vec2f,n:vec3f,a:vec3f,b:vec3f,c:vec3f,origin:vec2f)->vec4f {
  let h=length(b);
  let sd=fract(sin(dot(origin,vec2f(12.9898,78.233)))*43758.5453);
  return vec4f(uv*vec2f(length(select(a,c,abs(n.x)>.5)),h),sd,h);
}
fn bayPulse(x:vec2f,w:vec2f,fw:vec2f)->vec2f {
  let a=x-.5*fw;
  let b=x+.5*fw;
  return ((floor(b)-floor(a))*w+min(fract(b),w)-min(fract(a),w))/fw;
}
// Trace from the pane into the room. Office lights span several panes.
fn roomLight(p:vec2f,span:vec2f,ray:vec2f,cell:vec2f,sd:f32,office:bool,night:f32,detail:f32)->vec3f {
  let r3=roadHash(cell*1.9+sd*5.3+5.3);
  let lit=step(select(.8-.32*night,.45-.15*night,office),r3);
  // Both daylight and every lamp contribution vanish in a dark room.
  if(night==1. && lit==0.){return vec3f(0.);}
  let far=select(4.5,8.,office);
  let hit=abs(step(vec2f(0.),ray)*span-p)/max(abs(ray),vec2f(.001));
  let depth=min(min(hit.x,hit.y),far);
  let h=p+ray*depth;
  let r1=roadHash(cell+sd*71.);
  let r2=roadHash(cell.yx*3.1+sd*13.);
  let lamp=vec3f(1.,.8,.58)*lit*select(.4,.3,office)*(1.+2.5*night);
  let day=vec3f(.62,.55,.48)*(1.-night);
  let side=min(h,span-h);
  var col=select(mix(vec3f(.78,.74,.66),vec3f(.5,.56,.6),r1),vec3f(.68,.69,.7),office);
  var edge=min(side.x,side.y);
  let ceiling=hit.y<=depth && ray.y>0.;
  if(depth==far){
    let x=h.x/span.x;
    if(office){
      col=mix(col,vec3f(.22,.24,.27),step(h.y,1.15)*step(.35,fract(x*3.+r2)));
    }else{
      col=mix(col,vec3f(.2,.14,.1)*(.7+.6*r3),step(h.y,.9)*step(abs(x-r2),.28));
    }
  }else if(hit.y<=depth){
    edge=min(side.x,far-depth);
    col=select(select(vec3f(.34,.22,.13),vec3f(.3,.31,.33),office),vec3f(.85),ceiling);
  }else{
    edge=min(side.y,far-depth);
    col*=.82;
  }
  var light=col*(.4+.6*smoothstep(0.,.8,edge))*(.5*day*exp(-depth*select(.32,.18,office))+lamp);
  if(office){
    if(ceiling){
      light+=vec3f(2.2,2.25,2.3)*lit*detail*step(.8,fract(depth/2.4))*step(.35,fract(h.x/1.5));
    }
  }else if(r2>.55 && min(p.x,span.x-p.x)<span.x*(.16+.16*r1)){
    light=select(vec3f(.55,.4,.28),vec3f(.82,.78,.7),r1>.5)*(.55*day+lamp)*(1.-.075*detail*(1.+sin(p.x*30.)));
  }else if(r2<.55 && r3<.35 && p.y>span.y*(.85-.35*r1)){
    light=vec3f(.78,.76,.7)*(.6*day+lamp)*(1.-.12*detail*step(.5,fract(p.y*10.)));
  }
  return light;
}
struct Frontage {
  col:vec3f, normal:vec3f, emit:vec3f, glass:f32, ao:f32, sun:f32
}
fn facade(wall:vec3f,p:vec3f,n:vec3f,v:vec3f,kind:f32,fac:vec4f)->Frontage {
  let tower=kind==11.;
  let house=kind==12.;
  let block=kind==13.;
  let night=lampMode;
  let size=select(select(vec2f(3.,3.),vec2f(3.,3.6),block),
                  select(vec2f(2.8,3.1),vec2f(1.5,3.8),tower),tower||house);
  let pos=fac.xy;
  let sd=round(fac.z*65536.)/65536.;
  let top=fac.w;
  let floorCode=round(top*10.)%10.;
  let shop=((block && floorCode!=7.) || (house && floorCode%2.>0.)) && pos.y<size.y*1.15;
  let crown=pos.y>top-.9;
  let fw=max(fwidth(pos),vec2f(.0001));
  let fwc=max(fw/size,vec2f(.001));
  let detail=1.-smoothstep(.15,.45,max(fwc.x,fwc.y));
  let u=pos/size;
  let nDotV=max(0.,dot(n,v));
  let tangent=normalize(vec2f(n.z,-n.x)+.00001);
  let look=vec2f(dot(v.xz,tangent),v.y);
  let off=look/max(nDotV,.25);
  let ray=-look/max(nDotV,.05);
  let trans=.96*(1.-fifth(1.-nDotV));
  let gk=1.-smoothstep(.12,.5,fw.x*1.6);
  let rise=1.-smoothstep(0.,1.6,pos.y+.8*(roadPave(pos*vec2f(.7,.4)+vec2f(0.,sd*5.))-.5)*gk);
  let rain=smoothstep(.5,.8,roadPave(pos*vec2f(1.6,.05)+vec2f(sd*30.,0.)))*exp(-max(top-pos.y,0.)/7.)*gk;
  let grime=1.-.28*rise-.16*(1.-smoothstep(0.,.35,pos.y))-.3*rain;
  let tone=.9+.2*roadPave(p.xz/9.+p.y/7.);
  let stone=wall*select(tone*grime,.3,tower);
  let avg=select(vec3f(.15,.13,.11),vec3f(.3,.32,.34),tower)*
          mix(vec3f(.62,.55,.48),vec3f(1.4,1.15,.8),night);
  var out=Frontage(stone,n,vec3f(0.),0.,1.,1.);
  let dx=dpdx(pos)/vec2f(12.,6.);
  let dy=dpdy(pos)/vec2f(12.,6.);
  if(abs(n.y)>.7){
    out.col=select(vec3f(.3,.3,.29)*(.8+.4*roadPave(p.xz/4.)),vec3f(.46,.2,.12),house);
    return out;
  }
  if(crown){
    out.col=stone*1.25+.05;
    if(night>0. && tower && top>40. && sd>.58){
      let w=max(.05,fw.y);
      let trim=saturate((.42-abs(top-pos.y-.58))/w+.5)*min(1.,.84/w);
      out.emit=select(vec3f(1.,.6,.27),vec3f(.45,.75,1.),sd<.78)*trim*1.5*night;
    }
    return out;
  }
  if(obj.flags.w<0. && !shop){
    // The game's façade kit stores albedo, material classes, height and AO
    // in eight independent bays. Gradients stay continuous across tile edges.
    let cell=floor(pos/3.);
    let f=fract(pos/3.);
    var t=floor(roadHash(vec2f(sd*13.,1.))*5.);
    if(t==3.){t=5.;}
    let every=2.+floor(roadHash(vec2f(sd*29.,3.))*3.);
    if(cell.y>.5 && cell.x%every<.5 && roadHash(vec2f(sd*7.,9.))<.75){
      t=select(select(1.,4.,t==0.),2.,t==1.);
    }
    if(cell.y<.5){
      let g=roadHash(vec2f(cell.x,sd*77.));
      t=select(select(select(t,7.,g<.6),3.,g<.45),6.,g<.2);
    }else if(pos.y>top-4.2 && t==0.){t=4.;}
    let tile=vec2f(.25,.5);
    let origin=vec2f(t%4.,1.-floor(t*.25))*tile;
    let view=clamp(off,vec2f(-1.5),vec2f(1.5))*.2*detail;
    var bp=f;
    if(detail>0.){
      for(var j=0;j<2;j++){
        let h=textureSampleGrad(relief,linearWrap,origin+bp*tile,dx,dy).b;
        bp=clamp(f+view*(h*.5-.3),vec2f(.002),vec2f(.998));
      }
    }
    let a=textureSampleGrad(tex,linearWrap,origin+bp*tile,dx,dy);
    let r=textureSampleGrad(relief,linearWrap,origin+bp*tile,dx,dy);
    let plaster=smoothstep(.75,.95,a.a);
    let glass=1.-smoothstep(.1,.3,a.a);
    let brightness=dot(a.rgb,vec3f(.2126,.7152,.0722))/.168;
    let paint=mix(a.rgb*grime,stone*brightness,plaster)/mix(1.,max(r.a,.35),.6);
    out.col=mix(paint,vec3f(.015),glass);
    out.glass=glass;
    out.ao=r.a;
    let xy=r.xy*2.-1.;
    out.normal=normalize(vec3f(tangent.x*xy.x,xy.y,tangent.y*xy.x)+n*sqrt(max(0.,1.-dot(xy,xy))));
    var lit=avg;
    if(detail*glass>0.){lit=mix(avg,roomLight(bp*3.,vec2f(3.),ray,cell,sd,false,night,detail),detail);}
    out.emit=lit*glass*trans;
    let facing=dot(scene.sun.xyz,n);
    if(facing>.03 && detail>0. && glass<1.){
      let st=vec2f(dot(scene.sun.xz,tangent),scene.sun.y)/(3.*facing);
      for(var s=1;s<=3;s++){
        let dz=f32(s*s)*.035;
        let proj=clamp(bp+st*dz,vec2f(.002),vec2f(.998));
        let h=textureSampleGrad(relief,linearWrap,origin+proj*tile,dx,dy).b;
        out.sun=min(out.sun,1.-smoothstep(0.,.03,(h-r.b)*.5-dz)*detail);
      }
    }
  }else{
    let pane=select(select(vec2f(.86,.6),vec2f(.44,.6),block),vec2f(.42,.56),house);
    let box=select(select(pane,vec2f(.94,.78),tower),vec2f(.86,.74),shop);
    let mid=vec2f(.5,select(.52,.5,tower));
    let coverage=bayPulse(u-mid+.5*box,box,fwc);
    let win=coverage.x*coverage.y;
    let uv=(pos-off*select(.25,.12,tower))/size;
    let frame=vec2f(select(.07,.04,tower));
    let inner=max(abs(fract(uv)-mid),abs(fract(u)-mid))-.5*box+frame;
    let clear=saturate(.5-inner/fwc);
    let glass=min(win,clear.x*clear.y);
    let sash=select(vec3f(.85,.83,.78),vec3f(.16,.17,.18),tower||kind==14.);
    let reveal=select(.62,.5,tower);
    let rim=mix(sash,stone*reveal,step(.1,max(abs(off.x),abs(off.y))));
    out.col=mix(mix(stone,rim,detail*win),vec3f(.015),mix(win,glass,detail));
    out.glass=select(glass,max(glass,.85*(1.-win)),tower);
    out.emit=avg*win*trans;
    if(detail>0.){
      let span=select(size,vec2f(6.,size.y),tower);
      let cell=uv*size/span;
      var lit=vec3f(0.);
      if(glass>0.){
        lit=roomLight(fract(cell)*span,span,ray,floor(cell),sd,tower||shop,night,detail);
        lit*=1.-.45*smoothstep(mid.y+box.y*.5-.14,mid.y+box.y*.5,fract(uv.y));
      }
      out.emit=mix(out.emit,lit*glass*trans,detail);
      if(tower){
        let hp=roadHash(floor(u)+sd*917.)-.5;
        let hq=roadHash(floor(u.yx)*1.7+sd*331.)-.5;
        out.normal=normalize(n+vec3f(tangent.x*hp,hq,tangent.y*hp)*.06*detail*win);
      }
    }
    if(shop && fract(u.y)>.76 && fract(u.y)<.9){
      out.col=select(vec3f(.5,.08,.07),vec3f(.12,.2,.3),roadHash(vec2f(floor(u.x),sd))<.5)*(.8+.2*step(.5,fract(pos.x*2.5)));
      out.glass=0.;out.emit=vec3f(0.);
    }
  }
  if(night>0. && block && scene.roadInfo.y>.5){
    let lamp=select(vec3f(.56,.78,1.),vec3f(1.,.53,.23),sd<.72)*night;
    if(shop){
      let bars=bayPulse(u+vec2f(.02,-.675),vec2f(.04,.044),fwc)*detail;
      out.emit=(out.emit+lamp*(.21+1.8*bars.y)*out.glass*trans)*(1.-bars.x);
    }
    let fall=max(0.,1.-abs(pos.y-3.7)*.135);
    let bay=fract(u.x)-.5;
    out.emit+=out.col*(1.-out.glass)*lamp*(.045+.6*fall*fall*(.3+2.4*bay*bay));
  }
  return out;
}
// Return the worn colour and micro-roughness of paint, concrete or cloth.
fn streetMaterial(k:f32,albedo:vec3f,p:vec3f,n:vec3f,uv:vec2f,rough:f32)->vec4f {
  let P=p.xz;
  let fw=length(fwidth(P));
  let wet=scene.roadInfo.w*scene.roadInfo.y;
  var c=albedo;
  if(k==19.){
    let q=uv*vec2f(1.5,2.);
    let near=1.-smoothstep(.04,.2,fw);
    let grit=1.+.07*(roadPave(P*4.8)-.5)*near;
    c*=grit*mix(vec3f(1.),vec3f(.55,.55,.58),smoothstep(.55,.8,roadPave(P/2.6+1.))*.7);
    c*=1.-.55*smoothstep(.5,.85,roadPave(q*vec2f(5.,.35)+3.))*(.4+.6*near);
    c=mix(c,vec3f(.36,.33,.28),.25*smoothstep(.45,.8,roadPave(P/3.1+8.)));
    let scar=smoothstep(.48,.75,roadPave(q*vec2f(17.,4.)))*near;
    let black=smoothstep(.49,.76,roadPave(q*vec2f(3.7,.18)));
    c=mix(c,vec3f(.24,.22,.2),scar*black*.66)*(1.-black*(.16+.24*scar));
    if(scene.roadInfo.y>.5){
      let chip=roadPave(P*4.5);
      let lip=min(q.x,1.5-q.x);
      let joint=abs(fract(uv.y+.5)-.5)*2.;
      let exposed=(1.-smoothstep(.015,.085,lip+.16*(chip-.5)))*near;
      c=mix(c,vec3f(.24,.23,.22),exposed*.85);
      c*=(1.-(.52+.17*wet*chip)*(1.-smoothstep(.01,.04,joint))*near)*(1.-.19*wet);
    }
    return vec4f(c,rough*(1.-.48*wet));
  }
  if(k==20.){
    let stain=smoothstep(.6,.8,roadPave(P*2.3+4.))*(1.-smoothstep(.05,.3,fw));
    c*=(.86+.14*roadPave(P/1.7))*(1.-.38*stain)*(1.-.16*wet);
    c*=1.+.14*(roadPave(P*30.)-.5)*(1.-smoothstep(.01,.04,fw));
    return vec4f(c,rough*(1.-.52*wet));
  }
  if(k==21.){
    let m=uv.x*32.;
    let w=fwidth(m);
    let hm=uv.y*.75;
    if(uv.y<0.){
      let joint=abs(fract(m/2.5+.5)-.5)*2.5;
      let slot=max(abs(joint-.72)-.12,abs(hm+.218)-.042);
      c=vec3f(.56,.55,.52)*(.8+.3*roadPave(vec2f(m,p.y)*1.7));
      c*=.5+.5*smoothstep(.01,.02+w,joint);
      c*=mix(.55,1.,smoothstep(-.25,-.14,hm))*(.23+.77*smoothstep(-w,w+.002,slot));
    }else{
      let tone=dot(c,vec3f(.3,.55,.15));
      c=mix(c,vec3f(tone),.12+.1*roadPave(vec2f(m/7.,3.)));
      let span=fract(m/5.3333)*5.3333;
      let seam=min(span,5.3333-span);
      c*=1.-.5*(1.-smoothstep(.004,.012+w,seam))-.12*(1.-smoothstep(.01,.05+w,seam))*step(span,2.);
      let rub=abs(uv.y-.19-.09*roadPave(vec2f(m*.6,1.)));
      let brush=smoothstep(.48,.74,roadPave(vec2f(m*.28,uv.y*9.)));
      c*=1.-.45*brush*(1.-smoothstep(.04,.22,rub));
      let hem=min(hm,.75-hm);
      c*=.9+.1*smoothstep(.024,.028+w,hem);
      if(w<.02){
        let near=1.-smoothstep(.004,.02,w);
        let eye=vec2f((fract(m/.5)-.5)*.5,hem-.035);
        let r=length(eye);
        c=mix(c,vec3f(.03),(1.-smoothstep(.0035,.0035+w,abs(eye.x)))*step(eye.y,0.)*near);
        c=mix(c,vec3f(.72,.66,.5),(1.-smoothstep(.011,.011+w,r))*near);
        c=mix(c,vec3f(.05),(1.-smoothstep(.006,.006+w,r))*near);
      }
    }
    return vec4f(c,rough);
  }
  let side=abs(n.y)<.7;
  let q=select(P,vec2f(select(p.x,p.z,abs(n.x)>abs(n.z)),p.y),side);
  let w=length(fwidth(q));
  c*=(.79+.42*roadPave(q/3.3))*(.94+.12*roadPave(q/17.+4.));
  if(side){
    let joint=abs(fract(q.x/2.4+.5)-.5)*2.4;
    c*=1.-.16*(1.-smoothstep(.015,.04+w,joint))*(1.-smoothstep(.1,.4,w));
    c*=1.-.32*smoothstep(.45,.85,roadPave(q*vec2f(2.1,.12)+3.))*(1.-smoothstep(.3,1.2,w));
    c*=mix(vec3f(.72,.7,.66),vec3f(1.),smoothstep(.1,1.4,q.y-.25*roadPave(vec2f(q.x/1.7,0.))));
  }
  return vec4f(c,rough);
}
`;

// Project the four closest views from IMP_TEX. The species parameters use
// the first matrix in the draw's bone storage, unused by rigid scenery.
const NATIVE_TREES = `
@group(1) @binding(3) var canopySampler:sampler;
struct Canopy {
  @builtin(position) clip:vec4f,
  @location(0) world:vec3f,
  @location(1) uv01:vec4f, @location(2) uv23:vec4f,
  @location(3) @interpolate(flat) tile:vec4f,
  @location(4) @interpolate(flat) yaw:vec2f,
  @location(5) @interpolate(flat) fade:vec3f
}
fn treeFade(origin:vec3f)->f32 {
  let near=obj.bones[0][3];
  if(near.w<=0.){return 1.;}
  return smoothstep(.78*near.w,near.w,distance(near.xyz,origin));
}
fn treeDither(p:vec2f)->f32 {
  return fract(52.9829189*fract(dot(p,vec2f(.06711056,.00583715))));
}
fn treeRight(d:vec3f,x:vec3f)->vec3f {
  let r=vec3f(d.z,0.,-d.x);
  return select(x,normalize(r),length(r)>.001);
}
fn canopyVertex(i:Input,sunView:bool)->Canopy {
  let data=obj.bones[0];
  let count=data[0].x;
  let scale=length(i.b.xyz)*data[0].y;
  let span=data[0].z*scale;
  let axes=mat3x3f(normalize(i.a.xyz),normalize(i.b.xyz),normalize(i.c.xyz));
  let root=obj.model*i.d;
  let offset=axes*data[1].xyz*scale;
  let center=root.xyz+offset;
  let dir=select(normalize(scene.eye.xyz-center),scene.sun.xyz,sunView);
  let local=transpose(axes)*dir;
  let look=normalize(vec3f(local.x,max(local.y,.02),local.z));
  let facing=axes*look;
  let right=treeRight(facing,axes[0]);
  let corner=i.p.x*right+i.p.y*cross(facing,right);
  let fade=treeFade(root.xyz);
  let world=root.xyz+(obj.model*vec4f(offset+corner*select(0.,2.*span,fade>0.),0.)).xyz;
  let hp=look.xz/dot(abs(look),vec3f(1.));
  let at=(vec2f(hp.x+hp.y,hp.x-hp.y)*.5+.5)*(count-1.);
  let oneView=sunView || distance(center,scene.eye.xyz)>=90.;
  var cell=min(floor(at),vec2f(count-2.));
  let f=at-cell;
  if(oneView){cell+=select(vec2f(0.),vec2f(1.),f>vec2f(.5));}
  var uv:array<vec2f,4>;
  for(var j=0u;j<4u;j++){
    if(oneView && j>0u){break;}
    let xy=(cell+vec2f(f32(j&1u),f32(j>>1u)))/(count-1.)*2.-1.;
    let xz=vec2f(xy.x+xy.y,xy.x-xy.y)*.5;
    let normal=axes*normalize(vec3f(xz.x,1.-abs(xz.x)-abs(xz.y),xz.y));
    let side=treeRight(normal,axes[0]);
    uv[j]=vec2f(dot(corner,side),dot(corner,cross(normal,side)))+.5;
  }
  var clip=scene.vp*vec4f(world,1.);
  if(sunView){clip=scene.light*vec4f(world,1.);}
  return Canopy(clipSpace(clip),world,vec4f(uv[0],uv[1]),vec4f(uv[2],uv[3]),
    vec4f(cell,f),axes[0].xz,vec3f(fade,select(0.,1.,oneView),span*.6));
}
@vertex fn canopyVS(i:Input)->Canopy{return canopyVertex(i,false);}
@vertex fn canopyCaster(i:Input)->Canopy{return canopyVertex(i,true);}
fn treeUV(cell:vec2f,u:vec2f)->vec2f {
  return (cell+clamp(u,vec2f(.004),vec2f(.996)))/obj.bones[0][0].x;
}
@fragment fn canopyDepth(i:Canopy){
  let uv=treeUV(i.tile.xy,i.uv01.xy);
  if(textureSample(tex,canopySampler,uv).a<.5 || treeDither(i.clip.xy)>i.fade.x){discard;}
}
@fragment fn canopyFS(i:Canopy)->@location(0) vec4f {
  if(treeDither(i.clip.xy)>i.fade.x){discard;}
  let uv=treeUV(i.tile.xy,i.uv01.xy);
  var albedo=textureSample(tex,canopySampler,uv);
  var nor=textureSample(relief,canopySampler,uv);
  if(i.fade.y==0.){
    let f=i.tile.zw;
    let w=vec4f((1.-f.x)*(1.-f.y),f.x*(1.-f.y),(1.-f.x)*f.y,f.x*f.y);
    let cells=array<vec2f,4>(i.uv01.xy,i.uv01.zw,i.uv23.xy,i.uv23.zw);
    var sum=vec4f(albedo.rgb,1.)*(w.x*albedo.a);
    nor*=sum.a;
    for(var j=1u;j<4u;j++){
      let tap=treeUV(i.tile.xy+vec2f(f32(j&1u),f32(j>>1u)),cells[j]);
      let c=textureSample(tex,canopySampler,tap);
      sum+=vec4f(c.rgb,1.)*(w[j]*c.a);
      nor+=textureSample(relief,canopySampler,tap)*(w[j]*c.a);
    }
    let a=max(sum.a,.0001);
    albedo=vec4f(sum.rgb/a,sum.a);
    nor/=a;
  }
  if(albedo.a<.5){discard;}
  let tint=mix(vec3f(.68,.81,.87),vec3f(1.37,1.14,.78),fract(dot(i.yaw,vec2f(43.7,17.3))));
  let range=obj.bones[0][2].xy;
  let ao=mix(.3,1.,smoothstep(range.x,range.y,nor.a));
  let n=nor.xyz*2.-1.;
  let normal=vec3f(i.yaw.x*n.x-i.yaw.y*n.z,n.y,i.yaw.y*n.x+i.yaw.x*n.z);
  return finishSurface(Out(i.clip,i.world,normal,vec2f(0.),albedo.rgb*tint,
    vec3f(0.),vec3f(0.),vec4f(ao,i.fade.z,0.,0.)),true);
}
struct Branch {
  @builtin(position) clip:vec4f,
  @location(0) uv:vec2f, @location(1) @interpolate(flat) fade:f32
}
@vertex fn branchCaster(i:Input)->Branch{
  let m=worldMatrix(i);
  return Branch(clipSpace(scene.light*m*vec4f(i.p,1.)),i.uv,treeFade(m[3].xyz));
}
// Until the photographed tree is ready, the shadow must follow the
// procedural leaves and trunk instead of the edges of their rectangle.
@fragment fn loadingTreeDepth(i:Branch){
  let mask=citySurface(vec3f(1.),vec3f(0.),vec3f(0.,1.,0.),i.uv,16.,0.).a;
  if(mask*obj.color.a<max(.45,obj.flags.y)){discard;}
}
@fragment fn branchDepth(i:Branch){
  if(treeDither(i.clip.xy)<=i.fade){discard;}
  if(obj.flags.y>0. && textureSample(tex,linearWrap,i.uv).a<obj.flags.y){discard;}
}
`;
