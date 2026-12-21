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
    let slots=carBand(fract(p.x/.04)*.04-.02,.006,px)*top*step(.3,abs(p.z))*step(abs(p.z),.46)*step(-.95,p.x)*step(p.x,-.3)*step(.36,p.y);
    col*=1.-slots*.525;
  } else if(kind==2.){
    let q=mat2x2f(.707,.707,-.707,.707)*pp*650.;
    let fiber=sin(q.x)*sin(q.y)*(1.-smoothstep(.001,.006,px));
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
    let d=fract(q)-.5-.60*(fract(vec2f(41.,13.)*h)-.5);
    let r=.045+.138*h;
    let aa=clamp(px*18.,.018,.21);
    let bead=(1.-smoothstep(r-aa,r+aa,length(d)))*smoothstep(.31,.54,h)*(1.-smoothstep(.005,.022,px));
    if(kind==4.){col+=vec3f(.12*bead*wet);}
    else{*dew=vec3f(d/r*bead,bead)*wet;}
  }
  return col;
}
// A clear lacquer lobe above the coloured base. Wet lacquer is smoother,
// while the rubber shoulder and woven carbon return broader reflections.
fn carGloss(col:vec3f,base:vec3f,p:vec3f,n:vec3f,v:vec3f,kind:f32,wet:f32,night:f32,texUV:vec2f,illumination:f32,sunlight:vec3f,team:f32,baseRay:SkyRay,lampHeight:f32,slope:f32,floorMask:f32)->vec3f {
  let tire=kind==3. && obj.surface.z<.5;
  var normal=n;
  var ray=baseRay;
  var rubber=obj.surface.y;
  if(tire && rubber==1.){
    let tread=textureSample(relief,linearWrap,texUV).rg;
    rubber=tread.g;
    // Convert the tread height gradient to world space along the rotating crown.
    let x=dpdx(p);
    let y=dpdy(p);
    let a=cross(y,n);
    let b=cross(n,x);
    let det=dot(x,a);
    let grad=a*dpdx(tread.r)+b*dpdy(tread.r);
    normal=normalize(n-.0018*sign(det)*grad/max(abs(det),.000001));
    ray=skyRay(normal,v);
  }
  let carbon=kind==2.;
  let coat=select(1.,select(.48,.22,tire),carbon||tire);
  let finish=array<u32,11>(0,1,2,1,1,2,0,2,0,2,0)[u32(clamp(team,0.,10.))];
  let flakes=select(0.,.65,kind==1. && finish==1u);
  var rough=select(.12,.38,carbon||(kind==1. && finish==2u));
  if(tire){rough=clamp(rubber,.36,.86);}
  if(kind==4.){rough=.06;}
  let flooded=select(select(.075,.29,tire),.38*.51,carbon);
  rough=clamp(mix(rough,flooded,wet)+.24*slope,max(.06,.78*floorMask),.92);
  let nv=ray.facing;
  let r=ray.direction;
  let edge=ray.edge;
  let f0=mix(vec3f(.04),base,flakes);
  let fres=mix(f0,vec3f(1.),edge);
  // Bare carbon wets down without acquiring another coat of lacquer.
  let gain=mix(coat,1.,wet*select(.64,.18,carbon))*(1.-.72*rough);

  // Pick up real façades, kerbs and lamp cores along the reflected ray.
  // Blend to sky and asphalt beyond the camera, and on camera cuts.
  let ground=mix(vec3f(.058,.063,.072),vec3f(.012,.018,.029),night);
  let open=smoothstep(-.12-rough*.2,.19+rough*.23,r.y);
  var env=mix(ground,skyLight(r,rough,ray.ambient),open);
  let hit=scene.vp*vec4f(p+r*14.,1.);
  if(hit.w>1. && scene.film.z>0.){
    let uv=hit.xy/hit.w*vec2f(.5,-.5)+.5;
    let margin=min(uv,1.-uv);
    let coverage=smoothstep(0.,.12,min(margin.x,margin.y));
    let reflected=textureSampleLevel(history,linearWrap,clamp(uv,vec2f(.002),vec2f(.998)),0.).rgb;
    env=mix(env,min(reflected,vec3f(select(40./(1.+28.*rough*rough),5.,night>.5))),coverage*(.78-.4*rough));
  }

  // Direct sun or a track light. Use the flood map's average emitter
  // height to project the reflected ray back onto its actual pool.
  var direct=vec3f(0.);
  if(night>.5 && r.y>.015){
    let here=(p.xz-scene.flood.xy)*scene.flood.zw;
    let h=clamp(lampHeight,3.,14.);
    let uv=here+r.xz*scene.flood.zw*min(40.,h/r.y);
    let pool=textureSampleLevel(lamps,linearWrap,clamp(uv,vec2f(.001),vec2f(.999)),0.);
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
    let primary=select(rubber,select(.34,.26,finish==1u),kind==1. && finish!=0u);
    let width=clamp(primary*(1.-.49*wet)+slope,.052,1.);
    let metal=mix(vec3f(.04),base,max(flakes,obj.surface.z));
    var lobe=sunGlint(normal,v,width,metal);
    if(kind==1. || kind==4.){
      lobe=lobe*(1.-.04-.96*edge)+sunGlint(normal,v,min(1.,rough+.76*slope),vec3f(.04));
    }
    direct=sunlight*lobe*saturate(dot(normal,scene.sun.xyz));
  }
  // The three closest fixtures move across the body as the car passes
  // underneath. A wet shoulder reflects a much tighter band than a groove.
  let filmGloss=1.-smoothstep(.69,.84,rubber);
  if(night>0. && tire){
    // Directional highlights follow the rotating tread's actual roughness.
    let width=clamp(rubber*(1.-.49*wet*filmGloss)+slope,.052,1.);
    direct+=sunlight*(.03+illumination)*saturate(dot(normal,scene.sun.xyz))*sunGlint(normal,v,width,vec3f(.04));
  }
  let grazing=1.-nv;
  let rim=grazing*grazing;
  let coatLight=.029+select(.39,.44,tire)*rim*rim;
  var sparkle=mix(vec3f(.72,.87,1.),vec3f(.42,.57,.8),night)
              *smoothstep(-.12,.24,r.y)*(.57+.76*wet)*.6;
  if(night>0. && filmGloss>0.){
    let width=rubber*(1.-.49*wet*filmGloss);
    let scatter=.003+.094*width*width;
    var glints=0.;
    for(var i=0;i<3;i++){
      let delta=scene.fixtures[i].xyz-p;
      let inv=inverseSqrt(max(dot(delta,delta),1.));
      let lobe=scatter/(scatter+1.-min(1.,dot(r,delta*inv)));
      glints+=lobe*lobe*min(1.,230.*inv*inv);
    }
    let strip=1.-smoothstep(0.,.17,abs(r.y-.67));
    sparkle+=vec3f(1.,.63,.35)*glints*(10.+49.*wet)
             +vec3f(.73,.84,1.)*min(illumination,1.6)*(.35+2.8*wet)*strip*strip;
  }
  // Broad light from open sky above the city canyon. The body can sit
  // entirely in shade while its curved clearcoat still catches the skyline.
  let daylight=(1.-night)*(1.-wet);
  let skyStrip=smoothstep(.18,.65,r.y)*(1.-smoothstep(.72,1.,r.y));
  let tint=mix(vec3f(1.25,1.06,.88),vec3f(.27,.31,.39),night);
  let skyFacing=saturate(normal.y);
  // Concentrate the sky reflection into the clearcoat as the road dries.
  let indirect=base*(.2+.67*skyFacing)*(1.+.22*daylight)+vec3f(.05*rim);
  let clear=skyStrip*gain*(.07+rim*.27+daylight*skyStrip*(.014+.055*rim));
  // Polished bands in the tread catch more sky than the scrubbed rubber.
  // Use the filtered roughness map so this stays stable as the wheel spins.
  let sheen=saturate(1.44-2.1*rough);
  let treadLight=mix(vec3f(.165,.151,.136),vec3f(.085,.091,.102)*(.6+sheen),daylight)
                *skyFacing*(1.-.4*rough)+vec3f(.025,.023,.021)*nv;
  let returnLight=tint*select(indirect+clear,treadLight,tire)
                  *select(1.,.14,carbon)*(1.-select(.55,.23,tire)*daylight);
  let lacquer=kind==1. || kind==4.;
  let loss=select(.16*edge*gain,.04+.96*edge,lacquer);
  let under=col*(1.-.38*flakes)*(1.-loss);
  // The flood map already supplies diffuse bounce beneath each fixture.
  let fill=returnLight*(1.-select(.6,0.,tire)*night*saturate(illumination));
  return filmGloss*coatLight*sparkle+fill+under+gain*fres*(.86-.28*daylight)*env+direct;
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
      d=max(d,smoothstep(.2,.45,-n.x)*carMark(k+3u,p.zy,x.zy,y.zy,vec4f(-.48,.856,.48,.952),false));
    }
    d=max(d,side*carMark(k+9u,p.xy,x.xy,y.xy,vec4f(2.55,.14,2.95,.24),flip));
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
  }else if(kind==4.){
    let h=normalize(p-vec3f(0.,.1,0.));
    let a=atan2(h.z,h.x);
    let e=asin(clamp(h.y,-1.,1.));
    let uv=vec2f(-a,e);
    let dx=vec2f(length(x)*10.,0.);
    let dy=vec2f(0.,length(y)*10.);
    if(e>.165 && e<.29 && abs(a)<.95){
      col=vec3f(.02);
      d=carMark(k+3u,uv,dx,dy,vec4f(-.95,.165,.95,.29),false);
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
  }
  // A dark surround keeps lettering legible across a fading team colour.
  let fade=kind==1. && u32(team)%4u==2u;
  let bright=kind!=2. && !fade && dot(paint,vec3f(.2126,.7152,.0722))>.25;
  let ink=select(vec3f(.86,.86,.84),vec3f(.02),bright);
  let keyline=select(select(paint,vec3f(.012),fade),vec3f(.078,.082,.094),kind==2.);
  return mix(mix(mix(col,keyline,d.b),ink,d.r),vec3f(.85,.62,.1),d.g);
}
`;

function nativeDecals(){
  LIVERY.ensure();
  const rects=new Float32Array(220*4);
  for(let i=0;i<11;i++){
    const row=LIVERY.team(i).uDec.value;
    for(let j=0;j<20;j++)row[j].toArray(rects,(20*i+j)*4);
  }
  return rects;
}
