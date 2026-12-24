// Car-local dimensions in metres, matching the paint, carbon, helmet and tyre meshes.
const NATIVE_CAR = `
fn carHash(v:vec3f)->f32 {
  var q=fract(v*.1031);
  q+=vec3f(dot(q,q.zyx+31.32));
  return fract((q.x+q.y)*q.z);
}
fn carBand(d:f32,r:f32,px:f32)->f32 {
  return saturate(min((r-abs(d))/px+.5,2.*r/px));
}
// Car paint and its clearcoat share these per-fragment masks. Keep them in
// registers so the lighting pass needn't sample the decal atlas again.
struct CarFinish { foil:f32, weave:f32, joint:f32, vinyl:f32, flake:f32, lens:bool }
var<private> finishMask:CarFinish;
var<private> residue:f32;
fn carPaint(base:vec3f,p:vec3f,n:vec3f,kind:f32,wet:f32,team:f32,teamPaint:vec3f,dew:ptr<function,vec3f>)->vec3f {
  let px=max(.0001,length(fwidth(p)));
  let side=abs(n.z)>abs(n.y);
  let pp=select(p.xz,p.xy,side);
  let top=smoothstep(.55,.8,n.y);
  let blur=smoothstep(.008,.03,px);
  let i=u32(clamp(team,0.,10.));
  let acc=select(vec3f(.86,.86,.84),vec3f(.02),dot(base,vec3f(.2126,.7152,.0722))>.25);
  let tri=array<vec3f,11>(${[0xffc81e,0xff5fa2,0x1e9bd7,0xc6f23a,0x00b2a9,0x52e252,0xff4d2e,0xd9b45a,0xe8202a,0xeeeeee,0xffc81e].map(c=>'vec3f('+[16,8,0].map(k=>{const x=((c>>k)&255)/255;return (x<=.04045?x/12.92:((x+.055)/1.055)**2.4).toFixed(6)}).join(',')+')').join(',')})[i];
  let dark=vec3f(.018,.019,.022);
  var col=base;
  if(kind==1.){
    let rear=saturate((.9-p.x)/2.6);
    var mask=saturate((p.x-2.5)/px+.5);
    var line=0.;
    var edgeInk=0.;
    var fade=0.;
    switch(i%4u){
      case 0u:{
        let sw=p.y-.3-.12*saturate((.6-p.x)/2.2);
        mask=max(mask,saturate(.5-sw/px)*step(-1.6,p.x)*step(p.x,1.));
        mask=max(mask,carBand(p.z,.03,px)*step(.6,p.y)*step(-2.,p.x)*step(p.x,.1)*top);
        let zone=step(-1.8,p.x)*step(p.x,1.2);
        line=carBand(sw-.035,.012,px)*zone;
        edgeInk=carBand(sw-.066,.005,px)*zone;
      }
      case 1u:{
        let sp=p.y-.6+.14*saturate((-.1-p.x)/1.9);
        mask=max(mask,saturate(.5+sp/px)*step(p.x,.2));
        let zone=step(p.x,.2)*step(-2.,p.x);
        line=carBand(sp+.02,.008,px)*zone;
        edgeInk=carBand(sp+.042,.005,px)*zone;
      }
      case 2u:{
        let t=saturate((.2-p.x)/1.8);
        let cell=(fract(pp/.025)-.5)*.025;
        fade=mix(saturate((.0178*t-length(cell))/px+.5),t*t,smoothstep(.006,.02,px));
        line=carBand(p.y-.58-.1*saturate(p.x-.3),.006,px)*step(.3,p.x)*step(p.x,1.45)*smoothstep(.5,.8,abs(n.z));
      }
      default:{
        let bl=p.y-.15-(.9-p.x)*.15;
        let zone=step(-1.5,p.x)*step(p.x,.95);
        mask=max(mask,max(carBand(bl-.08,.07,px)*zone,carBand(p.z,.05,px)*top*step(1.,p.x)));
        line=carBand(bl-.165,.008,px)*zone;
        edgeInk=carBand(bl-.19,.005,px)*zone;
      }
    }
    col=mix(base,acc,mask);
    // Fade the four repeating patterns to their mean coverage below one pixel.
    var pat=0.;
    switch((i*3u+1u)%4u){
      case 0u:{ pat=mix(step(1.-.6*rear,carHash(vec3f(floor(pp/.04),3.))),.6*rear,blur); }
      case 1u:{ pat=mix(carBand(fract((pp.x+1.6*pp.y)/.07)*.07-.035,.005,px),.14,blur)*rear; }
      case 2u:{
        let q=abs(fract(pp/.05)-.5)*.05;
        let r=.019*rear;
        pat=mix(saturate(.5+(r-q.x-q.y)/px),2.*r*r/.0025,blur);
      }
      default:{ pat=mix(carBand(fract((pp.x+1.2*abs(pp.y-.3))/.09)*.09-.045,.012,px),.27,blur)*rear; }
    }
    let patternColor=select(mix(base,vec3f(1.),.16),base*.78,dot(base,vec3f(.2126,.7152,.0722))>.35);
    col=mix(col,patternColor,pat*(1.-mask)*.85);
    let geo=array<u32,11>(0,2,6,2,5,1,4,0,1,5,3)[i];
    let zone=step(-2.5,p.x)*step(p.x,1.3)*(1.-mask);
    switch(geo){
      case 0u:{
        let r=length((pp-vec2f(1.15,.38))*vec2f(1.,1.7));
        let w=.011*(1.-smoothstep(.2,2.2,r));
        let ring=mix(carBand(fract(r/.065)*.065-.0325,w,px),w/.0325,blur)*step(.25,r)*step(r,2.5);
        col=mix(mix(col,dark,smoothstep(1.5,2.3,r)*step(.22,p.y)*(1.-mask)),tri,ring*(1.-mask*.5));
      }
      case 1u:{
        let row=floor(pp.y/.05);
        let q=vec2f((pp.x+.7*pp.y+carHash(vec3f(row,1.,2.)))/.22,pp.y/.05);
        let dens=(.18+.62*rear)*zone*step(.2,p.y);
        let h=carHash(vec3f(floor(q),5.));
        let f=abs(fract(q)-.5);
        col=mix(col,select(tri,acc,fract(h*7.3)>.5),mix(step(h,dens)*step(f.x,.44)*step(f.y,.36),dens*.5,blur));
      }
      case 2u:{
        var q=pp/vec2f(.05,.035);
        q.x+=fract(floor(q.y)*.5);
        let f=fract(q)-vec2f(.5,0.);
        let r=length(f*vec2f(.05,.07))-.03;
        let scale=mix(tri,base*.7,saturate((p.x+2.2)/2.5+.25*carHash(vec3f(floor(q),6.))));
        col=mix(col,mix(mix(base,scale,saturate(.5-r/px)),tri,carBand(r,.0018,px)),zone*step(.3,p.y)*(1.-.5*blur));
      }
      case 3u:{
        var camo=vec3f(0.);
        let e=px*.35;
        for(var k=0;k<4;k++){
          let point=pp+array<vec2f,4>(vec2f(e,0.),vec2f(-e,0.),vec2f(0.,e),vec2f(0.,-e))[k];
          let a=mat2x2f(.94,.34,-.34,.94)*point;
          let b=mat2x2f(.5,-.87,.87,.5)*point;
          let v=floor((carHash(vec3f(floor(a/vec2f(.34,.11)),1.))+carHash(vec3f(floor(b/vec2f(.22,.15)),2.)))*2.);
          camo+=select(select(col,dark,v>.5),select(mix(base,dark,.55),tri,v>2.5),v>1.5);
        }
        col=mix(col,.25*camo,smoothstep(-2.6,-2.,p.x)*step(p.x,2.45)*step(.2,p.y)*(1.-mask));
      }
      case 4u:{
        let ln=.26+(1.-p.x)*.1185;
        col=mix(col,vec3f(.078,.082,.094),zone*step(.24,p.y)*step(p.y,ln));
        col=mix(col,tri,max(zone*carBand(p.y-ln-.028,.01,px),carBand(p.x-1.85-abs(p.z)*1.3,.025,px)*step(1.5,p.x)));
      }
      case 5u:{
        let a=(p.x-.5)*.9;
        let q=mat2x2f(cos(a),sin(a),-sin(a),cos(a))*(pp-vec2f(0.,.4))/.055;
        let ch=fract(.5*(floor(q.x)+floor(q.y)))*2.;
        col=mix(col,mix(dark,tri,mix(ch,.5,blur)),zone*carBand(pp.y-.42+(p.x+.3)*.07,.11+.05*rear,px));
      }
      default:{
        let q=mat2x2f(.87,.5,-.5,.87)*pp/.055;
        let f=fract(q);
        let h=carHash(vec3f(floor(q),7.+step(f.y,f.x)));
        let fill=saturate(1.-abs(p.y-.34-.22*saturate((.6-p.x)/2.2))/.24)*zone;
        col=mix(col,mix(select(tri,acc,fract(h*13.7)>.5),mix(tri,acc,.3),blur),mix(step(h,fill*(.7+.3*rear)),fill*.6,blur));
      }
    }
    col=mix(mix(mix(col,vec3f(.012),fade),tri,line*.95),acc,edgeInk);
    if(p.x>2.3){
      // Keep the team colour visible as the crash structure curves down
      // to the mainplane. The pinstripe follows the edges of the nose.
      let border=.115+.045*saturate((2.94-p.x)/.5)-abs(p.z);
      let upper=smoothstep(.12,.42,n.y+.5*n.x);
      let band=smoothstep(2.3,2.51,p.x)*upper;
      col=mix(col,base,band*saturate(.5+(border-.01)/px));
      col=mix(col,tri,band*carBand(border-.003,.003,px));
    }
    let slots=carBand(fract(p.x/.04)*.04-.02,.006,px)*top*step(.3,abs(p.z))*step(abs(p.z),.46)*step(-.95,p.x)*step(p.x,-.3)*step(.36,p.y);
    col*=1.-slots*.525;
  } else if(kind==2.){
    // Two over, two under. A 4 mm tow catches the light along its rounded
    // crown. Average to the resin finish once the weave is smaller than a pixel.
    let face=select(pp,p.zy,abs(n.x)>max(abs(n.y),abs(n.z)));
    let q=face*250.;
    let crosswise=fract((floor(q.x)+floor(q.y))*.25)>=.5;
    let crown=sin(3.14159265*fract(select(q.y,q.x,crosswise)));
    let fiber=(crown-.637+select(-.28,.28,crosswise))*(1.-smoothstep(.002,.008,px));
    finishMask.weave=fiber;
    // The resin skin on the aerofoils is polished. The diffuser and
    // suspension keep the coarser finish of exposed moulded carbon.
    finishMask.foil=select(0.,1.,(p.x < -2.08 && p.y>.70 && abs(p.z)<.501) ||
                                   (p.x>2.3 && p.y<.35));
    let lip=1.-smoothstep(.004,.014+px,abs(abs(p.z)-.789));
    col*=(1.+.22*fiber)*(1.+(1.-smoothstep(.08,.13,p.y))*step(p.x,1.45)*(lip*.9-.21));
    // The outer front flap, its pinstripe and the leading edge carry the
    // same paint as the nose. Keep the carbon weave on the inboard flap.
    if(p.x>=2.3 || abs(p.x-3.031)<px*.5+.011){
      let zone=smoothstep(.5,.8,n.y)*step(p.y,.35)*step(2.3,p.x);
      let stripe=abs(p.z)-.62-(p.x-2.6)*.4;
      col=mix(col,teamPaint,zone*saturate((stripe-.012)/px+.5));
      col=mix(col,tri,zone*carBand(stripe,.008,px));
      let leading=carBand(p.x-3.031,.011,px)*step(abs(p.z),.98);
      let sideTrim=smoothstep(.5,.8,abs(n.z))*step(.98,abs(p.z))*step(2.5,p.x)*carBand(p.y-.082,.009,px);
      col=mix(col,teamPaint*1.12,max(leading,sideTrim));
    }
    // Continue the nose colour over the tips of both rear planes.
    // The sweep clears the dark central field behind the team lettering.
    if(p.x < -1.90 && p.y>.70){
      let span=abs(p.z);
      let chord=saturate((p.y-.805)*7.4);
      let tip=span-(.291+.053*chord+.015*f32(i%3u));
      let lead=carBand(p.x+1.936,.013,px);
      let fill=saturate(tip/px+.5);
      col=mix(col,teamPaint,max(lead,fill));
      col=mix(col,tri,carBand(tip+.019,.009,px));
    }
    let ex=p-vec3f(-2.42,.44,0.);
    let soot=exp(-dot(ex,ex)/.015)+.6*exp(-dot(ex.yz,ex.yz)/.01)*step(p.x,-2.3);
    col*=1.-.7*saturate(soot);
  // Tyre grooves, scuffs and compound markings already come from TREAD and SIDEWALL.
  } else if(kind==4.){
    let d=normalize(p-vec3f(0.,.1,0.));
    let a=abs(atan2(d.z,d.x));
    let e=asin(clamp(d.y,-1.,1.));
    let crown=e-(.62-.55*smoothstep(.7,2.8,a)+.05*sin(a*3.));
    let swoosh=e+.28-.42*smoothstep(.55,2.4,a);
    col=mix(acc,base,max(saturate(.5+.1*crown/px),carBand(swoosh,.11,px*10.)));
    col=mix(col,tri,carBand(crown+.07,.024,px*10.));
  }
  if(wet>0. && kind!=3. && px<.022){
    var q=select(pp,p.zy,abs(n.x)>max(abs(n.y),abs(n.z)))*vec2f(68.,94.);
    q.x+=.37*q.y;
    let h=carHash(vec3f(floor(q),7.));
    let d=fract(q)-.5-.57*(fract(vec2f(41.,13.)*h)-.5);
    let r=.054+.145*h;
    let aa=clamp(px*25.,.018,.21);
    let bead=(1.-smoothstep(r-aa,r+aa,length(d)))*smoothstep(.31,.54,h)*(1.-smoothstep(.005,.022,px));
    *dew=vec3f(d/r*bead,bead)*wet;
  }
  return col;
}
// Three.js evalIridescence for helmShell's fixed film (IOR 1.8, 650 nm,
// substrate F0 = .32/.36/.42). Fit at nine Chebyshev nodes in cos(theta)
// instead of integrating the spectrum per pixel. Max linear error < .00038.
fn visorFilm(nv:f32)->vec3f {
  let x=2.*nv-1.;
  var f=vec3f(.191077,-.077985,.087873);
  f=f*x+vec3f(.001974,.014999,.047121);
  f=f*x+vec3f(-.469340,.252654,-.078388);
  f=f*x+vec3f(-.139049,-.105838,-.193421);
  f=f*x+vec3f(.273626,.093651,-.009044);
  f=f*x+vec3f(.021806,-.398366,-.199764);
  f=f*x+vec3f(.670876,.034711,.443146);
  f=f*x+vec3f(-.227825,.072974,-.015230);
  return saturate(f*x+vec3f(-.009233,.280652,.195036));
}
// Project the reflected ray onto the tilted glass. Its footprint and
// the surface finish together determine how broad the highlight is.
fn reflectedRack(p:vec3f,r:vec3f,rough:f32,driver:u32)->vec3f {
  var colour=vec3f(0.);
  let spread=.019+.60*rough*rough;
  for(var i=0;i<3;i++){
    var lamp=scene.fixtures[i];var mount=scene.projector[i];
    if(driver<8u){
      let light=scene.carLights[5u*driver+u32(i)];
      lamp=light.pos;mount=light.mount;
    }
    let d=lamp.xyz-p;
    let along=dot(d,r);
    if(along<2. || lamp.w==0.){continue;}
    let axis=vec3f(mount.y,0.,-mount.x);
    let ra=dot(r,axis);
    let u=(along*ra-dot(d,axis))/max(.001,1.-ra*ra);
    let side=select(0.,sign(u)*mount.z,abs(u)>.5*mount.z);
    let x=clamp(u-side,-.313,.313);
    let q=d+axis*(x+side);
    let miss=q-r*dot(q,r);
    let up=vec3f(.75*mount.x,.66,.75*mount.y);
    let vertical=up-r*dot(up,r);
    let gap=miss-vertical*clamp(dot(miss,vertical)/max(.001,dot(vertical,vertical)),-.29,.29);
    let dist2=dot(q,q);
    let cone=spread*spread*dist2;
    let lobe=cone/(cone+dot(gap,gap));
    let face=saturate(.75*r.y-.66*dot(mount.xy,r.xz));
    let area=.23*face;
    let attenuation=area/(area+cone);
    let white=mix(vec3f(1.,.47,.145),vec3f(1.,.66,.32),select(mount.w,1.,side!=0.));
    colour+=white*(490.*lobe*lobe*lamp.w*attenuation);
  }
  if(driver>=8u){return colour;}
  // Evaluate the nearest point of each narrow LED strip, then widen
  // that reflection by the roughness of the paint or rubber.
  for(var i=3u;i<5u;i++){
    let head=scene.carLights[5u*driver+i];
    if(head.pos.w==0.){continue;}
    let d=head.pos.xyz-p;
    let axis=vec3f(head.mount.x,0.,head.mount.y);
    let dotA=dot(axis,r);
    let halfLength=.5*head.mount.z;
    let a=clamp((dot(d,r)*dotA-dot(d,axis))/max(.001,1.-dotA*dotA),-halfLength,halfLength);
    let q=d+a*axis;
    let along=dot(q,r);
    if(along<.5){continue;}
    let miss=q-along*r;
    let cone=spread*spread*dot(q,q);
    let extent=.12*halfLength*saturate(r.y+.18);
    let lobe=cone/(cone+dot(miss,miss));
    let power=clamp(.6+2.*head.mount.w,.5,1.6);
    // The short cantilever lights carry warm glass. The service strips
    // and the narrow ceiling lights inside the harbour tunnel stay white.
    let tint=select(vec3f(.85,.92,1.),vec3f(1.,.61,.257),head.mount.z==.75);
    colour+=tint*(420.*head.pos.w*power*lobe*lobe*extent/(extent+cone));
  }
  return colour;
}
fn projectorLight(p:vec3f,r:vec3f,rough:f32)->vec3f {
  return reflectedRack(p,r,rough,8u);
}
// Look for the ground a downward ray actually reaches. Keep the local
// irradiance estimate where a car, grass bank or bridge hides that surface.
fn groundRay(point:vec3f,h:f32,expect:vec3f)->vec3f {
  if(scene.film.z==0.){return expect;}
  let q=scene.lastView*vec4f(point,1.);
  if(q.w<.15){return expect;}
  let uv=q.xy/q.w*vec2f(.5,-.5)+.5;
  let edge=min(uv,1.-uv);
  let border=min(edge.x,edge.y);
  if(border<0.){return expect;}
  let hit=textureSampleLevel(history,pavingSampler,uv,0.);
  let delta=abs(roadDepth(uv)-q.w);
  let seen=(1.-smoothstep(.15,.52+h*.21,delta))*(1.-smoothstep(.96,1.35,hit.a));
  // A reflected LED or a highlight on the water occupies a tiny part
  // of the hemisphere. Limit its energy without clipping its colour.
  let peak=max(hit.r,max(hit.g,hit.b));
  let cap=.18+dot(expect,vec3f(1.23));
  let floor=hit.rgb*min(1.,cap/max(peak,.001));
  return mix(expect,floor,smoothstep(.01,.09,border)*seen);
}
// The same lamp rows light both sides of the wall. A high reflected ray
// catches the illuminated tiles, a low one sees the rails and dark tarmac.
// The sharp image of a panel belongs on a polished wing. On rubber or
// unpainted carbon the same reflection spans several panels, sometimes
// both rows. Sum their GGX responses before applying the surface tint.
fn ceilingGlints(p:vec3f,n:vec3f,v:vec3f,rough:f32,bay:vec4f,f0:vec3f)->vec3f {
  let a2=rough*rough*rough*rough;
  let nv=max(.001,dot(n,v));
  var plain=vec4f(0.);
  var edge=vec4f(0.);
  // Each station stores the lateral interval that can see each fixture.
  // Interpolate across the car's true position, including on a bend.
  let s=clamp(bay.x,0.,scene.bays.w);
  let j=min(u32(s),u32(scene.bays.w)-1u);
  let t=s-f32(j);
  let a=scene.sight[j].limits;
  let b=scene.sight[j+1u].limits;
  for(var i=min(a.x,b.x);i<max(a.y,b.y);i++){
    let lane=(i&1u)*2u;
    let row0=scene.sight[j].span[i>>1u];
    let row1=scene.sight[j+1u].span[i>>1u];
    let lo=mix(unpack4x8snorm(row0[lane]),unpack4x8snorm(row1[lane]),t)*15.875;
    let hi=mix(unpack4x8snorm(row0[lane+1u]),unpack4x8snorm(row1[lane+1u]),t)*15.875;
    // The diffuser is 45 cm across. Fade as it passes the wall edge.
    let visible=saturate(.5+2.*min(bay.y-lo,hi-bay.y));
    if(all(visible==vec4f(0.))){continue;}
    let lights=scene.rows[i];
    let x=lights.x-p.x;let y=lights.y-p.y;let z=lights.z-p.z;
    let facing=x*n.x+y*n.y+z*n.z;
    if(all(facing*visible<=vec4f(0.))){continue;}
    let d2=1./max(vec4f(.25),x*x+y*y+z*z);
    let inv=sqrt(d2);
    let nl=saturate(facing*inv);
    let vl=(x*v.x+y*v.y+z*v.z)*inv;
    let vh=sqrt(max(vec4f(.000001),.5+.5*vl));
    let nh=saturate(.5*(nl+nv)/vh);
    // Spread the lobe by the angular size of a 1.10 × 0.45 m diffuser.
    let width=a2+.036*d2;
    let q=1.-nh*nh*(1.-width);
    let smith=nl*sqrt(nv*nv*(1.-width)+width)+nv*sqrt(nl*nl*(1.-width)+width);
    let energy=visible*(.22+.78*saturate(y*inv))*d2;
    let lobe=.5*energy*nl*width/(max(vec4f(.000001),smith)*q*q);
    let cosEdge=1.-saturate(vh);let t=cosEdge*cosEdge;
    let f=t*t*cosEdge;
    plain+=lobe*(1.-f);
    edge+=lobe*f;
  }
  return 6.3*scene.tubeTint.rgb*(f0*dot(plain,vec4f(1.))+dot(edge,vec4f(1.)));
}
fn lining(r:vec3f,h:f32,t:vec2f,cell:vec4f,rough:f32,ground:vec3f)->vec3f {
  let dir=dot(r.xz,t);
  // Project each strip into the reflected lobe. Use inverse distance
  // so a ray along the tunnel sees no infinitely bright band at the end.
  let reach=abs(dir)/max(.1,scene.bays.x+1.4-cell.y*sign(dir));
  let y=h*reach+r.y;
  let w=.08*reach+.68*rough*rough+.008;
  let floor=smoothstep(-w,w,y);
  let cut=y-vec4f(1.,3.3,4.6,7.2)*reach;
  let strip=smoothstep(vec4f(-w),vec4f(w),cut);
  let spans=vec4f(floor,strip.xyz)-strip;
  let wall=dot(spans,vec4f(.053,.22,.336,.19))+.065*strip.w;
  return (1.-floor)*ground+wall*scene.tubeTint.rgb;
}
// Integrated GGX response to filtered scene light. Karis's split-sum fit
// includes masking at grazing angles, strongest on rough rubber.
fn carResponse(f0:vec3f,nv:f32,rough:f32)->vec3f {
  let fit=vec4f(1.,.0425,1.04,-.04)+rough*vec4f(-1.,-.0275,-.572,.022);
  let a=min(fit.x*fit.x,exp2(-9.28*nv))*fit.x+fit.y;
  let ab=vec2f(-1.04,1.04)*a+fit.zw;
  return saturate(f0*ab.x+ab.y);
}
// Project into the last camera. Use a nearby and a distant sample to
// bracket the street. Always check depth again at the projected hit.
fn visibleStreet(p:vec3f,r:vec3f,rough:f32,driver:u32,env:vec3f,open:f32)->vec3f {
  if(scene.film.z<=0. || open<=0.){return env;}
  let a=scene.lastView*vec4f(p,1.);
  let b=scene.lastView*vec4f(r,0.);
  if(a.w<.35){return env;}
  let first=a+b*2.8;
  let second=a+b*23.;
  let toUV=vec2f(.5,-.5);
  let close=first.xy/max(.1,first.w)*toUV+.5;
  let far=second.xy/max(.1,second.w)*toUV+.5;
  let nearZ=roadDepth(close);
  let farZ=roadDepth(far);
  let short=first.w>.4 && all(abs(close-.5)<vec2f(.5)) && abs(nearZ-first.w)<max(.7,1.9*abs(b.w));
  let depth=select(farZ,nearZ,short);
  let trial=select(23.,2.8,short);
  let t=trial+(depth-a.w-trial*b.w)*b.w/max(.04,b.w*b.w);
  let range=clamp(t,1.,92.);
  let point=a+b*range;
  let uv=point.xy/max(.1,point.w)*toUV+.5;
  let margin=min(uv,1.-uv);
  if(point.w<.3 || any(margin<=vec2f(0.))){return env;}
  let d=roadDepth(uv);
  let coverage=smoothstep(0.,.09,min(margin.x,margin.y));
  let dz=abs(d-point.w);
  let tol=.36+point.w*(.014+.07*rough);
  let trust=(1.-smoothstep(tol,4.*tol,dz))*smoothstep(.6,1.6,t);
  if(trust<=0.){return env;}
  let sample=textureSampleLevel(history,skyClamp,uv,0.);
  let car=smoothstep(1.1,2.,sample.a);
  if(car>0.){
    // Avoid a reflection of last frame's silhouette on its own bonnet.
    let local=abs((scene.floorOf[driver]*vec4f(p+r*range,1.)).xyz);
    if(all(local<vec3f(3.45,1.61,1.39))){return env;}
  }
  let span=rough*rough*range*scene.film.y/max(1.,point.w);
  var reflected=sample.rgb;
  if(span>2.){
    let filtered=textureSampleLevel(surfaceImage,canopySampler,uv,max(0.,log2(.125*span)));
    reflected=mix(reflected,filtered.rgb,smoothstep(2.,8.,span));
  }
  let local=scene.probe.w*(1.-smoothstep(4.,26.,length(p-scene.probe.xyz)));
  let weight=open*coverage*(.78-.4*rough)*(1.-.51*local*(1.-car));
  let limit=select(40./(1.+28.*rough*rough),5.,scene.sun.w>.5);
  return mix(env,min(reflected,vec3f(limit)),trust*weight);
}
// A clear lacquer lobe above the coloured base. Wet lacquer is smoother,
// while the rubber shoulder and woven carbon return broader reflections.
fn carGloss(col:vec3f,base:vec3f,p:vec3f,n:vec3f,v:vec3f,kind:f32,wet:f32,night:f32,texUV:vec2f,illumination:f32,sunlight:vec3f,team:f32,baseRay:SkyRay,lampHeight:f32,slope:f32,floorMask:f32,beam:vec3f,localLight:f32,bay:vec4f,skyAccess:vec2f,alt:f32,local:vec4f,pattern:vec3f,driver:u32,indirectLight:ptr<function,vec3f>)->vec3f {
  // The satin wheel cover uses the same wheel pipeline as the tyre and rim.
  let tire=kind==3. && obj.surface.z==0.;
  let cover=kind==3. && obj.surface.z>0. && obj.surface.z<.5;
  var normal=n;
  var ray=baseRay;
  var rubber=obj.surface.y-.095*finishMask.weave;
  var channel=0.;
  var scrub=0.;
  if(tire && rubber==1.){
    let tread=pattern;
    rubber=tread.g;
    // The same relief map rotates with the wheel. The slick's height stays
    // above .5, whereas the rain tyre's drainage channels drop to .05.
    channel=tread.z;
    scrub=smoothstep(.33,.54,rubber)*(1.-channel);
    // Convert the tread height gradient to world space along the rotating crown.
    let x=dpdx(p);
    let y=dpdy(p);
    let a=cross(y,n);
    let b=cross(n,x);
    let det=dot(x,a);
    let grad=a*dpdx(tread.r)+b*dpdy(tread.r);
    // Texture v measures distance over the profile. A two millimetre
    // crown across the contact strip bends the reflection between shoulders.
    let across=a*dpdx(texUV.y)+b*dpdy(texUV.y);
    let u=texUV.y-.5;
    // Narrow bands of abraded rubber interrupt the highlight where
    // the shoulder rolls off the road. The tread map follows rotation.
    let shoulder=smoothstep(.25,.35,abs(u))*(1.-smoothstep(.36,.46,abs(u)));
    rubber=clamp(rubber+shoulder*scrub*(.09+.22*(tread.r-.5)),.1,.94);
    let crown=.022*u*(1.-smoothstep(.34,.47,abs(u)));
    normal=normalize(n+sign(det)*(across*crown-.0018*grad)/max(abs(det),.000001));
    ray=skyRay(normal,v,rubber,0.);
  }
  let carbon=kind==2.;
  let foil=finishMask.foil;
  let coat=select(select(1.,.48,cover),select(.55+.43*foil,.57,tire),carbon||tire);
  let finish=array<u32,11>(0,1,2,1,1,2,0,2,0,2,0)[u32(clamp(team,0.,10.))];
  let flakes=select(0.,.65*(1.-finishMask.vinyl),kind==1. && finish==1u);
  var rough=select(.12,.38,cover||carbon||(kind==1. && finish==2u));
  rough=mix(mix(rough,.17,foil)-.095*finishMask.weave,.09,finishMask.vinyl);
  rough=mix(rough,.52,finishMask.joint);
  if(tire){rough=clamp(rubber,.34,.86);}
  if(kind==4.){rough=.06;}
  if(finishMask.lens){rough=.07;}
  let flooded=select(select(.069,.176+.108*scrub+.42*channel,tire),.194-.101*foil,carbon||cover);
  rough=clamp(mix(rough,flooded,wet)+.24*slope,max(.06,.5*floorMask),.92);
  let nv=ray.facing;
  let r=ray.direction;
  let edge=ray.edge;
  rough=mix(rough,.84,residue);
  let filmGloss=1.-smoothstep(.69,.84,rubber);
  // Water has n=1.33, clear resin about 1.5. A wet exposed surface
  // replaces its air interface with the water film. Metal keeps its tint.
  let water=wet*filmGloss;
  let dielectric=mix(.04,.0201,water);
  let f0=mix(vec3f(.04),base,flakes);
  // Accumulate the visible fixtures before evaluating the street
  // and paint. No per-pixel paint state needs to cross the lamp loop.
  var sharp=vec3f(0.);
  var ceiling=vec3f(0.);
  var ceilingWeight=0.;
  if(bay.w>0.){
    ceilingWeight=smoothstep(.15,select(.30,.176,tire||carbon),rough);
    if(ceilingWeight<1.){sharp=tunnelBars(p,r,rough,bay);}
    if(ceilingWeight>0.){
      let wetLayer=select(f0,vec3f(dielectric),tire||carbon);
      ceiling=ceilingGlints(p,normal,v,rough,bay,wetLayer)*skyAccess.y;
    }
  }
  var fres=mix(f0,vec3f(1.),edge);
  if(kind==27. && finishMask.lens){
    // The neutral outer coat reflects first. Only transmitted light reaches the film.
    fres=mix(visorFilm(nv),vec3f(1.),.04+.96*edge);
  }
  // Bare carbon wets down without acquiring another coat of lacquer.
  let gain=(1.-.78*residue)*mix(coat,1.,wet*select(.75,.33,carbon))*(1.-.63*rough)*(1.-.76*finishMask.joint);

  // Pick up real façades, kerbs and lamp cores along the reflected ray.
  // Blend to sky and asphalt beyond the camera, and on camera cuts.
  let h=max(.012,select(alt,.85,kind>=4.));
  let tarmac=vec3f(.067,.069,.076)*(local.rgb+sunlight*scene.sun.y*(1.-night)+illumination*.87*night);
  var ground=mix(tarmac,.078*scene.tubeTint.rgb,bay.w);
  // Broader lobes sample closer to the normal. Keep lamp and sun
  // directions specular, including the actual water-channel normal.
  let dir=normalize(mix(r,normal,rough*rough));
  let down=smoothstep(-.24,.55,-dir.y+.15);
  let open=smoothstep(-.12-rough*.2,.19+rough*.23,dir.y);
  let hitRoad=p+vec3f(dir.x,0.,dir.z)*min(4.,h/max(.07,-dir.y))-vec3f(0.,h,0.);
  // The probe looking down already includes the asphalt albedo and
  // visibility of the sun at the road. A wing can sit in shadow and
  // still reflect a brightly lit piece of street beyond its edge.
  let useRoad=(1.-night)*(1.-bay.w)*scene.skyGrid.w;
  if(useRoad>0.){
    // Offset the lookup to the first probe above this deck. trackFill
    // shifts a downward query by two metres times the normal bias.
    let at=vec3f(mix(hitRoad.x,p.x,open),hitRoad.y+1.+2.*scene.skyGrid.y,mix(hitRoad.z,p.z,open));
    let bounce=trackFill(at,vec3f(0.,-1.,0.),tarmac);
    ground=mix(bounce.rgb,.078*scene.tubeTint.rgb,bay.w);
  }
  if(down>0.){
    // A GGX lobe covers a patch of road. Its width grows with the
    // angular spread and the distance from the panel to the ground.
    let width=2.*rough*rough*min(4.,h/max(.07,-dir.y));
    let texels=32.*width;
    if(kind==3. && useRoad>0.){
      // The static street probe has no moving cars. Where the camera
      // cannot see under this wheel, reflect the same shadow the road
      // receives. Sample its mip for the reflection cone, not one pixel.
      var unused=0.;
      let cover=packShade(hitRoad,bay,log2(max(1.,texels)),v,0.,&unused).r;
      ground*=mix(1.,cover,useRoad*down);
    }
    if(length(p-scene.eye.xyz)<42.){
      // A single visible sample is representative on polished paint.
      // On a rough finish the rest of the lobe comes from the probe.
      let confidence=1./sqrt(1.+texels*texels);
      ground=mix(ground,groundRay(hitRoad,h,ground),.84*down*mix(1.,confidence,useRoad));
    }
  }
  // Only the sky sees the panel's sky visibility. The captured street
  // has already passed its own visibility test.
  let visibility=.48+.52*local.w;
  let skyWeight=mix(visibility,1.,night*open);
  var env=mix(ground*mix(skyWeight,1.,useRoad),skyLight(dir,rough,ray.ambient)*skyWeight,open);
  // Keep the actual local silhouette on polished surfaces. Reserve more
  // of the previous image for distant reflections beyond the moving probe.
  env=localReflection(p,dir,rough,env);
  env=visibleStreet(p,dir,rough,driver,env,open);

  // Direct sun or a track light. Use the flood map's average emitter
  // height to project the reflected ray back onto its actual pool.
  var direct=vec3f(0.);
  if(night>.5 && r.y>.015){
    let here=(p.xz-scene.flood.xy)*scene.flood.zw;
    let h=clamp(lampHeight,3.,14.);
    let uv=here+r.xz*scene.flood.zw*min(40.,h/r.y);
    let pool=textureSampleLevel(lamps,linearWrap,clamp(uv,vec2f(.001),vec2f(.999)),0,0.);
    let bulb=pow(saturate(pool.r*.89),mix(9.,2.,rough));
    direct=vec3f(5.6,4.3,3.15)*bulb*smoothstep(.015,.24,r.y);
    // The flood map describes a whole pool of light. Only the apparent
    // width of the 1.1 m bar contributes to a sharp reflection on lacquer.
    let angularWidth=1.1*r.y/h;
    let aperture=angularWidth/(angularWidth+.24+rough*rough);
    direct*=gain*fres*select(aperture,1.,tire);
  }else if(night<.5 && sunlight.x>0.){
    // The coloured base and transparent lacquer share a single shadow test.
    // Spread both lobes by the normal variation within the current pixel.
    let primary=select(rubber,select(.34,.26+.15*finishMask.flake,finish==1u),kind==1. && finish!=0u);
    // Rubber and carbon each have one reflecting interface. Match the
    // finish used for the surroundings and the ceiling, with the same
    // pixel-width compensation as the clearcoat on the nose.
    let width=clamp(select(primary*(1.-.49*wet)+slope,rough+.76*slope,carbon||tire),.052,1.);
    let metal=mix(vec3f(select(.04,dielectric,tire)),base,max(flakes,obj.surface.z));
    var lobe=sunGlint(normal,v,width,metal);
    if(finishMask.lens){
      lobe=sunGlint(normal,v,min(1.,rough+.76*slope),vec3f(1.))*fres;
    }else if(kind==1. || kind==4.){
      lobe=lobe*(1.-.04-.96*edge)+sunGlint(normal,v,min(1.,rough+.76*slope),vec3f(.04));
    }
    direct=sunlight*lobe*saturate(dot(normal,scene.sun.xyz))*(1.-.8*finishMask.joint);
  }
  if(bay.w>0.){
    let phi=textureSampleLevel(lamps,skyClamp,(p.xz-scene.tunnel.xy)*scene.tunnel.zw,2,0.).w;
    let wall=lining(dir,h,vec2f(-sin(phi),cos(phi)),bay,rough,ground);
    env=mix(env,wall,bay.w);
    let bars=mix(sharp*gain*fres,ceiling,ceilingWeight);
    direct=mix(direct,bars,bay.w);
  }
  if(finishMask.lens){
    // The mirror has no diffuse base. Keep the smoke tint on uncoated lenses.
    // Both reflect the actual scene and lamps without painted highlights.
    let smoke=select(vec3f(0.),col*(1.-fres),kind==26.);
    let lensReflection=gain*fres*env*skyAccess.y;
    *indirectLight=select(vec3f(0.),(*indirectLight)*(1.-fres),kind==26.)+lensReflection;
    return smoke+lensReflection+direct;
  }
  // The clear film reflects first. Its transmission attenuates the
  // coloured substrate on entry and again on its way out to the eye.
  let lacquer=kind==1. || kind==4.;
  let film=select(.38*wet,1.,lacquer)*filmGloss;
  let boundary=mix(vec3f(dielectric),base,obj.surface.z);
  let response=carResponse(boundary,nv,rough)*(1.-.76*finishMask.joint);
  let transmission=1.-film*response;
  // The probe integrates the street as well as the sky. Split the energy
  // left by the outer reflection between pigment and flake coverage.
  let fallback=(1.-.38*flakes)*transmission*transmission;
  let passLight=mix(fallback,(1.-response)*(1.-flakes),useRoad);
  let under=col*passLight;
  let polish=saturate(1.38-2.1*rough);
  // The broad return comes from the same sky and buildings as the
  // sharp coat. In open sky a tyre shoulder glints. Beside a wall the
  // silhouette crosses the tread, instead of a fixed band of light.
  let facing=saturate(normal.y);
  let broad=mix(mix(ground,local.rgb,open),env,.74);
  let returnFromFloor=ground*(.5-.5*normal.y);
  let indirect=base*(returnFromFloor+local.rgb*(.055+.052*facing));
  let tread=base*(returnFromFloor+(.08+.38*facing)*broad)
            *(.72+.26*polish)*(1.-.51*scrub);
  // Only estimate diffuse bounce when the probe doesn't provide it.
  // A reflected ray depends on the camera, diffuse irradiance does not.
  let fill=select(indirect,tread,tire)*(1.-useRoad);
  // Metallic particles behind the lacquer receive the broad return
  // through the coat. The exposed rubber and carbon have one interface.
  let particles=flakes*base*broad*mix(fallback,1.-response,useRoad);
  let coatLight=.04+.96*edge;
  var sparkle=vec3f(0.);
  if(night>0. && filmGloss>0.){
    // The wide tail follows the measured flood direction and the
    // nearest fixtures give a second, much tighter image of the bars.
    let width=.036+.37*rough*rough;
    let scatter=width/(width+1.-saturate(dot(r,beam)));
    let pool=illumination*sunlight*scatter*scatter*(1.-bay.w);
    let garage=vec3f(1.36,1.39,1.44)*localLight*facing*(1.-bay.w);
    let glints=reflectedRack(p,r,rough,driver)*(1.-bay.w);
    sparkle=filmGloss*coatLight*gain*(glints*(.9+.27*wet)+pool*(1.8+wet)+garage);
    if(tire){
      let gloss=min(1.,rough+.76*slope);
      direct+=sunlight*(.03+illumination)*saturate(dot(normal,scene.sun.xyz))*sunGlint(normal,v,gloss,vec3f(dielectric));
    }
  }
  let reflectedLight=fill*skyAccess.x+(particles+response*env)*skyAccess.y;
  let surfaceLight=reflectedLight+sparkle+direct;
  let edgeLight=smoothstep(.0,.16,h);
  let opening=mix(.11,1.,edgeLight);
  let shade=select(1.-.27*floorMask,opening,tire);
  *indirectLight=shade*((*indirectLight)*passLight+reflectedLight*(1.-.84*channel));
  return shade*(under+surfaceLight*(1.-.84*channel));
}
@group(0) @binding(6) var liverySheet:texture_2d<f32>;
@group(0) @binding(7) var<uniform> decalRects:array<vec4f,220>;

fn carMark(k:u32,p:vec2f,x:vec2f,y:vec2f,b:vec4f,flip:bool)->vec3f {
  if(any(p<b.xy)||any(p>b.zw)){ return vec3f(0.); }
  let r=decalRects[k];
  var sc=(r.zw-r.xy)/(b.zw-b.xy);
  var t=(p-b.xy)*sc;
  if(flip){ t.x=r.z-r.x-t.x;sc.x=-sc.x; }
  return textureSampleGrad(liverySheet,linearWrap,r.xy+t,x*sc,y*sc).rgb;
}
fn decalCar(c:vec3f,p:vec3f,n:vec3f,kind:f32,team:f32,paint:vec3f)->vec3f {
  let x=dpdx(p);
  let y=dpdy(p);
  let k=u32(clamp(team,0.,10.))*20u;
  let side=smoothstep(.5,.8,abs(n.z));
  let top=smoothstep(.55,.8,n.y);
  let flip=n.z<=0.;
  let z=sign(p.z);
  let q=vec2f(z*p.x,-abs(p.z));
  let sx=vec2f(z*x.x,-z*x.z);
  let sy=vec2f(z*y.x,-z*y.z);
  var d=vec3f(0.);
  var col=c;
  if(kind==1.){
    if(side>0.){
      ${[
        [0,-.45,.3,.75,.5],[1,-1.35,.48,-.4,.725],[5,1.6,.3,2,.4],
        [4,-1.98,.6,-1.72,.86],[8,-1.65,.62,-1.25,.72],[14,.975,.6875,1.075,.7125],
        [11,-1.3,.43,-1,.505],[12,-.95,.43,-.65,.505]
      ].map(([id,...bounds])=>'d=max(d,carMark(k+'+id+'u,p.xy,x.xy,y.xy,vec4f('+bounds.join(',')+'),flip));').join('\n      ')}
      if(p.z*n.z>0.){
        d=max(d,carMark(k+2u,p.xy,x.xy,y.xy,vec4f(-2.5,.45,-2.06,.82),flip));
      }else{
        d=max(d,carMark(k+19u,p.xy,x.xy,y.xy,vec4f(-2.45,.62,-2.1,.7075),flip));
      }
      d*=side;
    }
    if(top>0.){
      d=max(d,top*carMark(k+4u,-p.zx,-x.zx,-y.zx,vec4f(-.2,-2.45,.2,-2.05),false));
      d=max(d,top*carMark(k+17u,-p.zx,-x.zx,-y.zx,vec4f(-.12,-1.86,.12,-1.8),false));
      d=max(d,top*carMark(k+18u,-p.zx,-x.zx,-y.zx,vec4f(-.12,-1.76,.12,-1.7),false));
      d=max(d,top*carMark(k+7u,q-vec2f(.2*z,0.),sx,sy,vec4f(-.35,-.62,.35,-.44),false));
    }
  }else if(kind==2.){
    if(p.y>.7){
      d=top*carMark(k+6u,p.zx,x.zx,y.zx,vec4f(-.48,-2.36,.48,-2.113),false);
      // Print on the inside of the halo tube. Arc length follows the bend,
      // so a logo never projects onto the centre pillar or rear wing.
      if(p.x>.32 && p.x<.79 && p.y>.81 && abs(p.z)<.32){
        let u=p.z+z*(.735-p.x)*.78;
        let v=p.y-.88+.06*abs(p.z);
        let dx=vec2f(x.z-.78*z*x.x,x.y+.06*z*x.z);
        let dy=vec2f(y.z-.78*z*y.x,y.y+.06*z*y.z);
        let facing=smoothstep(.3,.75,dot(n,normalize(vec3f(-1.,.16,-z*.85))));
        let mark=select(11u,12u,z>0.);
        d=max(d,facing*carMark(k+mark,vec2f(u-.217*z,v),dx,dy,vec4f(-.108,-.013,.108,.014),false));
      }
      if(p.x < -1.9){d=max(d,smoothstep(.2,.45,-n.x)*carMark(k+3u,p.zy,x.zy,y.zy,vec4f(-.48,.856,.48,.952),false));}
    }
    // Both faces of the endplate (|z| = .98–1 m), clear of the vanes and nose supports.
    if(abs(p.z)>.97){
      d=max(d,side*carMark(k+9u,p.xy,x.xy,y.xy,vec4f(2.55,.14,2.95,.24),flip));
    }
    if(p.y<.35){
      d=max(d,top*carMark(k+10u,-p.zx,-x.zx,-y.zx,vec4f(.32,-3.,.92,-2.85),false));
      d=max(d,top*carMark(k+10u,-p.zx,-x.zx,-y.zx,vec4f(-.92,-3.,-.32,-2.85),false));
    }
    if(p.y>.6){
      d=max(d,top*carMark(k+13u,q-vec2f(.25*z,0.),sx,sy,vec4f(-.25,-.335,.25,-.285),false));
    }
    let r=decalRects[k+15u];
    let sc=(r.zw-r.xy)/.12;
    col*=1.+.24*top*textureSampleGrad(liverySheet,linearWrap,r.xy+fract(p.zx/.12)*(r.zw-r.xy),x.zx*sc,y.zx*sc).r;
  }else if(kind==4. || kind==26. || kind==27.){
    let h=normalize(p-vec3f(0.,.1,0.));
    let a=atan2(h.z,h.x);
    let e=asin(clamp(h.y,-1.,1.));
    let uv=vec2f(-a,e);
    let dx=vec2f(length(x)*10.,0.);
    let dy=vec2f(0.,length(y)*10.);
    if(e>.165 && e<.29 && abs(a)<.95){
      d=carMark(k+3u,uv,dx,dy,vec4f(-.95,.165,.95,.29),false);
      finishMask.vinyl=max(d.r,d.g);
      return mix(vec3f(.02+.9*d.r),vec3f(.85,.62,.1),.9*d.g);
    }
    if(kind!=4.){
      finishMask.lens=true;
      return select(vec3f(.012,.013,.015),vec3f(.32,.36,.42),kind==27.);
    }
    if(h.y>.8){d=max(d,carMark(k,p.zx,x.zx,y.zx,vec4f(-.065,-.012,.065,.012),false));}
    let cheek=vec2f(abs(a),e);
    d=max(d,carMark(k+1u,cheek,dx,dy,vec4f(1.6,.2,2.65,.44),a>0.));
    d=max(d,carMark(k+5u,cheek,dx,dy,vec4f(1.85,.48,2.45,.57),a>0.));
    d=max(d,carMark(k+6u,cheek,dx,dy,vec4f(1.55,-.46,2.5,-.24),a>0.));
    d=max(d,carMark(k+4u,cheek,dx,dy,vec4f(.52,-.62,.82,-.42),a>0.));
    d=max(d,carMark(k,uv,dx,dy,vec4f(-.42,-.66,.42,-.5),false));
    let backUV=vec2f(sign(a)*(3.14159-abs(a)),e);
    d=max(d,carMark(k+4u,backUV,dx,dy,vec4f(-.39,-.42,.39,-.05),false));
    d=max(d,carMark(k+3u,backUV,dx,dy,vec4f(-.54,-.62,.54,-.46),false));
  }
  let px=max(.0001,length(abs(x)+abs(y)));
  if(kind==1. || kind==2.){
    let zone=(1.-smoothstep(.1,.38,p.y))*(1.-smoothstep(1.2,1.75,p.x))*smoothstep(-1.6,.4,p.x)
      +(1.-smoothstep(.2,.6,p.y))*(1.-smoothstep(-2.2,-1.9,p.x));
    let marbles=mix(step(.88,carHash(floor(p*220.))),.12,smoothstep(.003,.01,px));
    col*=1.-.5*zone*marbles*(1.-d.b);
  }
  if(kind==1.){
    let az=abs(p.z);
    var seam=max(carBand(p.x-1.55,.0012,px),carBand(p.x+.25,.0012,px)*step(.5,p.y))*step(az,.3);
    let ring=length(vec2f(p.x+.225,fract(p.y/.09)*.09-.045))-.006;
    seam=max(seam,step(.45,az)*max(carBand(p.x+.2,.0012,px)*step(p.y,.58),
      carBand(ring,.0012,px)*step(.12,p.y)*step(p.y,.54)));
    col*=1.-.6*seam*(1.-d.b);
    let sill=.2+.1*saturate((.3-p.x)/1.6);
    col=mix(col,vec3f(.078,.082,.094),saturate((sill-p.y)/px+.5));
    finishMask.joint=seam*(1.-d.b);
    finishMask.flake=(carHash(floor(p*900.))-.5)*(1.-smoothstep(.0008,.003,px));
  }
  finishMask.vinyl=max(d.r,d.g);
  // A dark surround keeps lettering legible across a fading team colour.
  let fade=kind==1. && u32(team)%4u==2u;
  let bright=kind!=2. && !fade && dot(paint,vec3f(.2126,.7152,.0722))>.25;
  let ink=select(vec3f(.86,.86,.84),vec3f(.02),bright);
  let keyline=select(select(paint,vec3f(.012),fade),vec3f(.078,.082,.094),kind==2.);
  return mix(mix(mix(col,keyline,d.b),ink,d.r),vec3f(.85,.62,.1),d.g);
}
`;

function nativeDecals(){
  const rects=new Float32Array(220*4);
  for(let i=0;i<11;i++){
    const row=LIVERY.team(i).uDec.value;
    for(let j=0;j<20;j++)row[j].toArray(rects,(20*i+j)*4);
  }
  return rects;
}
