// The atlas and nearby spectators use the same original meshes, poses,
// faces and fabric. Only the atlas bakes the view direction into a texture.
const NATIVE_FAN_MODEL=`
struct FanPose { p:vec3f, n:vec3f, rest:vec3f }
fn fanRot(v:vec2f,a:f32)->vec2f {
  let c=cos(a);let s=sin(a);
  return vec2f(c*v.x+s*v.y,-s*v.x+c*v.y);
}
fn fanPitch(v:vec3f,y:f32,a:f32)->vec3f {
  let pivot=vec2f(y,0.);
  return vec3f(v.x,fanRot(v.yz-pivot,a)+pivot);
}
fn fanYaw(v:vec3f,a:f32)->vec3f {
  let xz=fanRot(v.xz,a);
  return vec3f(xz.x,v.y,xz.y);
}
fn fanStride(v:FanPose,part:f32,cloth:f32,stride:f32)->FanPose {
  if(part<=1.5 && cloth!=1.){return v;}
  let a=sign(v.rest.x)*stride*select(-.29,.4,part>1.5);
  return FanPose(fanPitch(v.p,select(.82,1.35,part>1.5),a),fanPitch(v.n,0.,a),v.rest);
}
// The body and both grips move together, from chest height to the finder.
fn fanGrip(p:vec3f,aim:f32,tilt:f32)->vec3f {
  return fanPitch(p,1.44,tilt)+vec3f(0.,-.38,.127)*(1.-aim)-vec3f(0.,.024*aim,0.);
}
fn fanPanel(p:vec3f,aim:f32,pitch:f32,scarf:bool)->vec3f {
  var q=p-vec3f(0.,1.5575,.31);
  if(scarf){
    q.y-=.027*(1.-15.*q.x*q.x);
    q.z+=.011*sin(53.*q.x);
    return q+vec3f(0.,1.13+.744*aim,.24+.11*sin(3.141593*aim));
  }
  q.x*=.31;q.y*=.6;
  return fanPitch(q,0.,mix(-.64,pitch,aim))+vec3f(0.,1.058+.49*aim,.342+.085*aim);
}
fn fanPose(pos:vec3f,nor:vec3f,part:f32,cloth:f32,sit:f32,h:f32,crew:f32,turn:f32,pitch:f32,raise:f32,beat:f32,aim:f32)->FanPose {
  let dy=-.37*sit;
  var rest=pos;var p=pos;var n=nor;
  let panel=h>=.055;let scarf=h>=.84;
  if(cloth>=6. && (aim<0. || (cloth>7.5)!=panel)){return FanPose(vec3f(0.,1.58+dy,0.),n,rest);}
  if(cloth==5.5 && crew<.5){return FanPose(vec3f(0.,1.58+dy,0.),n,rest);}
  let listen=crew>.5 && h<.24;let radio=listen && part>2.5;
  if(cloth!=1.){
    rest.y-=dy;
    if(radio || (aim>=0. && (cloth>=6. || part>1.5))){
      let tilt=mix(-.48,pitch,aim);
      if(cloth>=6.){
        p=select(fanGrip(rest,aim,tilt),fanPanel(rest,aim,pitch,scarf),panel);
        n=fanPitch(n,0.,select(tilt,0.,scarf));
      }else{
        // Two rigid lengths. The trigger hand and the hand under the lens
        // constrain different triangles. The elbow stays down and out.
        let side=select(1.,-1.,part<2.5);
        let ax=side*mix(.198,.185,sit);
        let shoulder=vec3f(ax,1.35,0.);
        var hand=fanGrip(select(vec3f(.024,1.495,.322),vec3f(-.077,1.546,.168),side<0.),aim,tilt);
        if(panel){hand=fanPanel(vec3f(side*select(.231,.213,scarf),1.554,.31),aim,pitch,scarf);}
        if(radio){hand=vec3f(.156,1.575,.035);}
        let delta=hand-shoulder;let dir=normalize(delta);let down=vec3f(mix(.58,.18,sit)*side,-1.,0.);
        let a=(.276*.276-.347*.347+dot(delta,delta))/(2.*length(delta));
        let elbow=shoulder+a*dir+sqrt(max(0.,.276*.276-a*a))*normalize(down-dot(dir,down)*dir);
        let up=normalize(select(shoulder-elbow,elbow-hand,rest.y<1.074));
        let forward=normalize(cross(vec3f(1.,0.,0.),up));
        let basis=mat3x3f(cross(up,forward),up,forward);
        p=elbow+basis*(rest-vec3f(ax,1.074,0.));n=basis*n;
      }
      p.y+=dy;
    }
    if(cloth==0.){
      let waist=(1.-smoothstep(.9,1.3,rest.y))*fract(h*32.16);
      p.x*=.96+.21*waist;
      p.z+=.071*waist*smoothstep(.84,.99,rest.y);
    }
  }
  // Keep the portrait in rest space. The chin is about 24 cm below
  // the crown on a 1.76 m adult. The neck still meets the collar.
  if(part==1. && cloth<6.){
    p.x*=.84+.095*fract(31.2*h);p.z*=.91;
    p.y+=(.18*(1.75-rest.y)-.036)*smoothstep(1.41,1.46,rest.y);
    if(cloth==4.){p.y+=max(0.,1.62-rest.y)*.84*fract(11.*h);}
  }
  if((cloth==5. && h<.79 && crew<.5) || (cloth==4. && (fract(h*5.4)>.335 || crew>.5))){
    return FanPose(vec3f(0.,1.58+dy,0.),n,rest);
  }
  if(cloth==3. && h<.5 && crew<.5){return FanPose(vec3f(0.,1.62+dy,0.),n,rest);}
  if(part>1.5 && aim<0. && !radio){
    let side=select(1.,-1.,part<2.5);
    let shoulder=side*mix(.198,.185,sit);
    let restBend=(1.-sit)*step(.53,fract(7.2*h+.19*side));
    let lap=sit*fract(14.71*h+.077*side);
    let lift=raise*select(1.,.08,side<0. && fract(h*9.)<.48);
    // First the forearm, then the whole arm at the shoulder.
    if(rest.y<1.074){
      let bend=mix(.22+.28*h+(.69+.51*lap)*sit+.94*restBend,.71+.31*sin(beat+side),lift)+2.4*lift*(1.-lift);
      p=fanPitch(p,1.074+dy,bend);n=fanPitch(n,0.,bend);
      let inward=-side*((.11+.51*lap)*sit+.19*restBend)*(1.-lift);
      let centre=vec3f(shoulder,0.,0.);
      p=fanYaw(p-centre,inward)+centre;n=fanYaw(n,inward);
    }
    let reach=mix(.075+.12*sit+.17*lap-.26*restBend+.12*sin(h*29.+side),2.42+.26*sin(beat+side),lift);
    p=fanPitch(p,1.35+dy,reach);n=fanPitch(n,0.,reach);
    let a=side*mix(-.012+.14*restBend+.084*sit,.22+.26*sin(beat+side*1.7),lift)*(1.-.79*sit);
    let pivot=vec2f(shoulder,1.35+dy);
    p=vec3f(fanRot(p.xy-pivot,a)+pivot,p.z);n=vec3f(fanRot(n.xy,a),n.z);
  }
  if(cloth!=1.){
    // Scale after rotating the limbs so joints stay attached at all heights.
    p.y+=(p.y-dy-.84)*(.13*fract(h*17.3)-.065);
    p.x*=.86+.23*fract(h*6.8);
    p.z*=.88+.26*fract(h*6.8);
    if(part==1. && cloth<6.){p=fanPitch(p,1.44+dy,pitch);n=fanPitch(n,0.,pitch);}
    let yaw=select(turn*mix(.47,.24,sit),turn,listen || part==1. || (aim>=0. && !scarf));
    p.x+=.056*sit*(p.y-.45)*sin(17.*h);
    p=fanYaw(p,yaw);n=fanYaw(n,yaw);
    let lean=(-.095+.42*fract(h*18.44))*sit+.038*sin(beat*.31);
    p.z+=(p.y-.82-dy)*lean;
  }
  // Shift the pelvis over one planted leg. Keep the feet still and
  // bring the shoulders partway back over the centre of the stance.
  let weight=(fract(h*8.62)-.5)*.13*(1.-sit);
  p.x+=weight*select(1.-.68*(p.y-.84),saturate(p.y*1.19),cloth==1.);
  return FanPose(p,n,rest);
}
// RGB is the shared albedo. Alpha is the weight of each instance's dye.
fn fanFabric(p:vec3f,cloth:f32,h:f32,crew:f32)->vec4f {
  let k=fract(h*7.13);let j=fract(h*13.7);
  let dx=dpdx(p.xy)*1.36;let dy=dpdy(p.xy)*1.36;
  if(cloth==5.5){return vec4f(.013,.014,.015,0.);}
  if(cloth>7.5){
    let x=abs(p.x);
    if(h<.84){
      if(p.z<.31 && x<.215 && abs(p.y-1.5575)<.057){return vec4f(.12,.21,.28,0.);}
      return vec4f(vec3f(.018+.13*step(.15,x)*step(1.566,p.y)),0.);
    }
    let white=max(step(.047,abs(p.y-1.5575)),step(.152,x)*step(x,.181));
    let fold=.77+.2*cos(53.*x);
    return vec4f(vec3f(.81*white*fold),(1.-white)*fold);
  }
  if(cloth>6.5){
    if(p.z>.488 && length(p.xy-vec2f(.024,1.562))<.065){return vec4f(.011,.034,.043,0.);}
    let white=step(.218,p.z)*(1.-step(.39,p.z))*step(.012,abs(p.z-.29));
    return vec4f(mix(vec3f(.015),vec3f(.65,.62,.56),white),0.);
  }
  if(cloth>5.5){return vec4f(.017,.018,.02,0.);}
  var hair=mix(vec3f(.025,.016,.011),vec3f(.38,.204,.084),k*k*k);
  if(fract(h*5.31)>.5 && fract(h*5.31)<.75){hair=mix(hair,vec3f(.37,.344,.31),fract(h*29.));}
  if(cloth>4.5){
    let lid=step(.135,abs(p.x))*step(.01,abs(p.y-1.565));
    return vec4f(vec3f(.012+.033*lid),.41*lid);
  }
  if(cloth>3.5){return vec4f(hair*(.9+.23*sin(p.x*165.+p.y*8.)+.09*sin(p.x*468.)),0.);}
  if(cloth>2.5){
    let emblem=step(.113,p.z)*step(abs(p.x),.034)*step(1.665,p.y)*step(p.y,1.695);
    if(h>.76 && crew<.5){return vec4f(vec3f(.016+.55*emblem),0.);}
    return vec4f(vec3f(.77*emblem),(1.-emblem)*mix(.6,1.,step(1.637,p.y)));
  }
  var skin=vec3f(.114,.054,.033);var row=0.;
  if(j<.24){skin=vec3f(.58,.35,.244);row=3.;}
  else if(j<.55){skin=vec3f(.41,.225,.136);row=2.;}
  else if(j<.78){skin=vec3f(.245,.115,.067);row=1.;}
  if(cloth>1.5){
    let x=abs(p.x);let y=p.y;
    if(y>1.653+.071*k-.046*smoothstep(.04,.095,x) || (p.z<-.023 && y>1.49+.064*k)){return vec4f(hair,0.);}
    skin*=.81+.34*smoothstep(1.43,1.505,y);
    if(y<1.547 && p.z>.04 && h>.65 && crew<.5){
      skin=mix(skin,hair,.56*(1.-smoothstep(1.485,1.547,y+.032*max(0.,1.-x*15.))));
    }
    if(textureDimensions(tex).x>1u && p.z>.035 && y>1.46){
      let st=clamp(vec2f(.5+p.x*5.5,.69+(y-1.59)*5.45),vec2f(.045),vec2f(.955));
      let uv=(vec2f(floor(fract(5.31*h)*4.),row)+st)*.25;
      let face=textureSampleGrad(tex,canopySampler,uv,dx,dy).rgb;
      skin=mix(skin,face*1.32,smoothstep(.035,.086,p.z)*smoothstep(1.46,1.49,y));
    }else if(p.z>.068){
      let eyes=vec2f(x-.041,y-1.59);
      let eye=1.-smoothstep(.005,.014,length(eyes*vec2f(.54,1.)));
      let brow=1.-smoothstep(.003,.01,length((eyes-vec2f(0.,.018))*vec2f(.32,1.)));
      skin*=1.-.8*max(eye,brow);
      skin*=1.-.49*(1.-smoothstep(.003,.008,length(vec2f(x*.26,y-1.517))));
    }
    if(p.z>.062 && fract(5.1*h)<.31 && y>1.564 && y<1.611 && (x>.01 || y>1.591)){
      let horizon=smoothstep(1.582,1.594,y+.08*x);
      skin=vec3f(.016,.019,.024)+horizon*vec3f(.093,.149,.189);
    }
    if(p.z>.068 && (h>=.5 || crew>.5)){skin*=1.-.42*smoothstep(1.55,1.64,y);}
    return vec4f(skin,0.);
  }
  if(crew>.5){
    let x=abs(p.x);let y=p.y;
    let sleeve=cloth<0.;let leg=cloth>.5;
    let weave=.84+.11*sin(y*86.+sin(p.z*28.+p.x*16.)*3.)+.038*cos(y*174.+p.x*29.);
    if(y<.119){
      let trim=step(y,.023)+step(.059,y)*step(y,.076)*step(.139,x);
      return vec4f(vec3f(.012+.118*trim),.16*trim);
    }
    if(sleeve && y<.854){
      let rib=step(.782,y)*step(y,.837);
      return vec4f(vec3f(.012+.035*rib+.017*step(.77,y)),.45*step(.83,y));
    }
    if(leg){
      let knee=smoothstep(.071,.079,max(abs(y-.47),.97*abs(x-.096)));
      let pocket=abs(x-.149)<.037 && abs(y-.689)<.073 && p.z>.014;
      if(pocket && abs(y-.737)<.01){return vec4f(vec3f(.067),.09);}
      if(x<.055 || pocket || (knee<.5 && p.z>.023)){return vec4f(vec3f(.018*weave),.046);}
      let welt=step(.164,x)*step(.49,y);
      return vec4f(vec3f(.012+welt*.34),(.046+.45*step(.153,x))*weave);
    }
    if(!sleeve && abs(y-.92)<.022){
      if(x<.035 && p.z>.08){return vec4f(vec3f(.142-.115*step(abs(y-.92),.01)*step(x,.023)),0.);}
      return vec4f(vec3f(.013+.022*step(.018,abs(y-.92))),.014);
    }
    let seam=y-1.33+.19*x;
    if(sleeve){
      if(abs(y-1.237)<.012 || (abs(y-1.272)<.019 && x>.233 && abs(p.z)<.052)){
        return vec4f(vec3f(.67*weave),0.);
      }
      if((abs(y-1.068)<.071 && p.z<0.) || y>1.35){return vec4f(vec3f(.017),.056);}
    }else{
      if(x<.008 && p.z>.06 && y>.93){return vec4f(vec3f(.019+.25*step(1.348,y)),0.);}
      if(p.z>.082 && abs(y-1.257)<.015 && abs(x-.081)<.041){
        let ink=step(.34,fract(x*71.+y*39.))*step(1.252,y);
        return vec4f(vec3f((.61-.42*ink)*weave*step(0.,p.x)+.72*ink*step(p.x,0.)),.16*step(p.x,0.));
      }
      if(p.z<-.071 && x<.128 && abs(y-1.251)<.035){
        let marking=step(.27,fract(x*39.))*step(.012,x);
        return vec4f(vec3f(.011+.68*marking),.18);
      }
      if(y>.95 && (abs(seam)<.007 || abs(x-.136-.19*(y-1.11))<.004)){return vec4f(vec3f(.58*weave),0.);}
      if(x>.138+.19*(y-1.11) || seam>.007 || y<.898){return vec4f(vec3f(.015*weave),.046);}
    }
    return vec4f(vec3f(.007),weave);
  }
  if(cloth>.5){
    if(p.y<.102){return vec4f(vec3f(select(.018,.24,p.y<.038)),0.);}
    let jeans=select(select(vec3f(.22,.165,.112),vec3f(.025,.023,.023),k<.74),vec3f(.026,.045,.08),k<.48);
    return vec4f(jeans*(.67+.33*smoothstep(.1,.55,p.y)),0.);
  }
  let kit=fract(h*17.17);
  if(cloth<-.5 && p.y<select(1.18,.83,kit>.71)){
    if(p.x<0. && abs(p.y-.823)<.016){return vec4f(.028,.029,.033,0.);}
    return vec4f(skin,0.);
  }
  // The ribbing follows the circular neck opening, including the back.
  if(cloth>-.5 && p.y>1.39){
    let collar=length(vec2f(p.x*.85,p.z));
    if(collar<.093){return vec4f(vec3f(.022),.57);}
  }
  let stripe=step(.54,k)*step(1.215,p.y)*step(p.y,1.26);
  let badge=step(.076,p.z)*step(abs(p.x-.072),.042)*step(abs(p.y-1.304),.017);
  var trim=select(select(max(stripe,badge),badge,kit<.54),0.,kit<.28);
  if(kit>.8 && cloth>-.5){
    trim=max(badge,step(abs(p.x),.009)+step(.139,abs(p.x))*.65);
    if(p.y>1.342){trim=.82;}
  }
  if(p.z>.084 && cloth>-.5 && kit>.89 && abs(abs(p.x)-.046-(p.y-1.18)*.12)<.005 && p.y>1.13){
    return vec4f(.014,.018,.022,0.);
  }
  let fold=.93+.095*sin(p.y*57.+4.*sin(11.*p.x+h*30.));
  var shade=fold*(.33+.67*smoothstep(.82,1.24,p.y))*(1.-.22*smoothstep(.12,.18,abs(p.x)));
  if(cloth<-.5 && abs(p.y-1.19)<.014 && kit<.71){shade*=.38;}
  if(kit>.33 && kit<.59 && p.z>.08 && cloth>-.5){
    if(abs(abs(p.x)-.071)<.039 && abs(p.y-1.276)<.014){trim=.43;}
    if(abs(p.x)<.006){shade*=.37;}
  }
  return vec4f(vec3f(trim*.73*shade),(1.-trim)*shade);
}
`;

const NATIVE_CROWD=`${NATIVE_FAN_MODEL}
struct FanReaction { h:f32, turn:f32, pitch:f32, cheer:f32, beat:f32, tint:vec3f, aim:f32 }
fn fanReaction(origin:vec3f,basis:mat3x3f,tint:vec3f)->FanReaction {
  let data=obj.bones[0];
  let h=fract(sin(dot(origin,vec3f(12.9898,3.67,78.233)))*43758.55);
  var toCar=data[1].xyz-origin;
  var d=length(toCar.xz);
  // Each spectator favours one driver. Keep the response tied to the
  // cars in a replay, even if the camera has left the pack.
  if(data[0].w>1.){
    let pick=u32(fract(h*31.57)*data[0].w);
    let driver=obj.bones[1u+(pick>>2u)][pick&3u].xyz-origin;
    let range=length(driver.xz);
    let handoff=smoothstep(32.,68.,range-d);
    // Opposite straights can cancel in the blended direction. Keep
    // distance independent so that an empty section never gets a cheer.
    toCar=mix(driver,toCar,handoff);
    d=mix(range,d,handoff);
  }
  let local=transpose(basis)*toCar;
  let beat=obj.bones[3][0].x*(3.6+3.5*h)+h*40.;
  let longShot=select(0.,268.*smoothstep(.05,.3,local.z/max(d,1.)),h<.023);
  var aim=select(-1.,data[1].w*(1.-smoothstep(35.+h*94.,93.+h*97.,d-longShot)),h<.21 && data[0].y+data[0].z<.5);
  // Friends turning to one another miss part of the pass. A photographer
  // continues to track the car even as the people beside them turn away.
  let glance=smoothstep(.43,.96,sin(beat*.21+7.*h))*step(.21,h)*(1.-step(.36,h));
  let watch=max(aim,data[1].w*(1.-smoothstep(50.,160.,d))*(1.-glance));
  var turn=mix((h-.5)*.48+glance*sign(h-.285),clamp(atan2(local.x,max(.5,local.z)),-1.29,1.29),watch)+mix(.18,.008,max(0.,aim))*sin(beat*.32+h*7.);
  var pitch=watch*clamp((toCar.y-1.05+.37*data[0].x)/max(4.,d),-.53,.3)+.059*sin(beat*.48)*(1.-max(aim,0.));
  let cheer=(1.-data[0].y)*data[1].w*step(.36,h)*(1.-smoothstep(29.+17.*h,55.+25.*h,d))*smoothstep(-.8,.48,sin(beat*.18+h*39.));
  if(h>=.84 && data[0].y+data[0].z<.5){aim=cheer;}
  if(data[0].y>.5){
    if(h<.24){turn=clamp(turn,-.55,.55);}
    if(h>=.24 && h<.50){
      aim=.23+.11*sin(beat*.24);
      pitch=-.44+.065*sin(beat*.29);
      turn*=.25;
    }
  }
  let dye=fract(h*23.31);
  let shirt=mix(tint,vec3f(dot(tint,vec3f(.21,.72,.07))),.025+.18*dye)*(.68+.53*dye);
  return FanReaction(h,turn,pitch,cheer,beat,shirt,aim);
}
struct FanInput {
  @location(0) p:vec3f,@location(1) n:vec3f,@location(2) part:f32,@location(3) cloth:f32,
  @location(4) a:vec4f,@location(5) b:vec4f,@location(6) c:vec4f,@location(7) d:vec4f,
  @location(8) tint:vec3f
}
struct NearFan {
  @builtin(position) clip:vec4f,@location(0) world:vec3f,@location(1) normal:vec3f,
  @location(2) rest:vec3f,@location(3) @interpolate(flat) cloth:vec2f,
  @location(4) @interpolate(flat) tint:vec3f
}
struct FanWalk { travel:f32, yaw:f32, phase:f32, pace:f32 }
fn fanWalk(h:f32,span:f32)->FanWalk {
  let s=(1.15+.35*h)*obj.bones[3][0].x/span+h*7.;
  let side=1.-2.*step(.5,fract(s*.5));
  let along=(fract(s)-.5)*side;
  // Turn within the footpath and slow to a stop over the last half-step.
  let ease=max(0.,1.-(.5-abs(along))*span/.36);
  let travel=along-sign(along)*.18*ease*ease/span;
  let pace=1.-ease;
  return FanWalk(travel,1.5707963*(pace*side-1.),s*span*4.5,pace);
}
fn fanVertex(i:FanInput)->NearFan {
  let spec=obj.bones[0][0];
  let m=mat3x3f(i.a.xyz,i.b.xyz,i.c.xyz);
  let f=fanReaction(i.d.xyz,m,i.tint);
  var body:FanPose;
  if(spec.z>.5){
    let scale=length(i.a.xyz);let span=length(i.c.xyz);
    let gait=fanWalk(f.h,span);let stride=sin(gait.phase)*gait.pace;
    body=fanPose(i.p,i.n,i.part,i.cloth,0.,f.h,0.,0.,0.,0.,f.beat,-1.);
    body=fanStride(body,i.part,i.cloth,stride);
    body.p.y+=abs(stride)*.03;
    body.p=fanYaw(body.p,gait.yaw);body.n=fanYaw(body.n,gait.yaw);
    body.p.z=body.p.z*scale/span+gait.travel;
    body.n.z*=span/scale;
  }else{
    body=fanPose(i.p,i.n,i.part,i.cloth,spec.x,f.h,spec.y,f.turn,f.pitch,f.cheer,f.beat,f.aim);
    body.p.y+=.095*(1.-spec.x)*f.cheer*abs(sin(f.beat));
  }
  let world=obj.model*vec4f(i.d.xyz+m*body.p,1.);
  let inv=vec3f(dot(m[0],m[0]),dot(m[1],m[1]),dot(m[2],m[2]));
  let normal=normalize((obj.model*vec4f(m*(body.n/inv),0.)).xyz);
  return NearFan(clipSpace(scene.vp*world),world.xyz,normal,body.rest,vec2f(i.cloth,f.h),f.tint);
}
@vertex fn fanVS(i:FanInput)->NearFan{return fanVertex(i);}
@vertex fn fanCaster(i:FanInput)->@builtin(position) vec4f {
  return clipSpace(scene.light*vec4f(fanVertex(i).world,1.));
}
@fragment fn fanFS(i:NearFan)->@location(0) vec4f {
  let dye=fanFabric(i.rest,i.cloth.x,i.cloth.y,obj.bones[0][0].y);
  return finishSurface(Out(i.clip,i.world,i.normal,vec2f(0.),dye.rgb+dye.a*i.tint,
    vec3f(0.),vec3f(0.),vec4f(0.)),true);
}

`;
const NATIVE_CROWD_CARDS=`
struct CrowdCard {
  @builtin(position) clip:vec4f,@location(0) world:vec3f,@location(1) uv:vec2f,
  @location(2) @interpolate(flat) right:vec3f,@location(3) @interpolate(flat) up:vec3f,
  @location(4) @interpolate(flat) tint:vec3f
}
fn crowdVertex(i:Input,sunView:bool)->CrowdCard {
  let spec=obj.bones[0][0];
  let m=mat3x3f(i.a.xyz,i.b.xyz,i.c.xyz);
  let f=fanReaction(i.d.xyz,m,i.tint);
  let scale=length(i.a.xyz);let span=length(i.c.xyz);
  var travel=0.;var lift=0.;var yaw=f.turn*select(mix(.47,.24,spec.x),1.,f.h<.21 && f.aim>=0.);
  // Camera, phone, two watchers, three cheers and the club scarf.
  var row=6.+step(.285,f.h);
  if(f.h<.21){row=3.*step(.055,f.h)+floor(f.aim*2.+.5);}
  if(f.h>=.36){row=8.+3.*floor((f.h-.36)*6.25)+floor(f.cheer*2.+.5);}
  row+=spec.x*20.;
  if(spec.z>.5){
    let gait=fanWalk(f.h,span);
    travel=gait.travel;lift=abs(sin(gait.phase))*gait.pace*.03;
    yaw=gait.yaw;
    row=40.+step(.5,f.h)*4.+step(.5,gait.pace)*4.*fract(.25*floor(gait.phase*.63661977+.5));
  }else if(spec.y>.5){row=48.+step(.24,f.h)+step(.5,f.h);}
  let origin=vec3f(0.,1.05-.18*spec.x+lift,travel);
  let toEye=select(normalize(scene.eye.xyz-i.d.xyz-m*origin),scene.sun.xyz,sunView);
  let local=transpose(m)*toEye;
  let angle=atan2(local.x/scale,local.z/span)-yaw;
  // Use the same occupational pose on both sides of the distance cut.
  // A second cast covers the eight track-level directions. Overhead
  // views and shadow casters share the original elevated set.
  let bank=select(16.*step(.5,fract(f.h*43.27)),8.,toEye.y>=.49);
  let col=fract(floor(angle*1.27323954+.5)/8.)*8.+bank;
  let uv=(vec2f(col,row)+i.uv)/vec2f(24.,51.);
  let right=normalize(vec3f(toEye.z+.000001,0.,-toEye.x));
  let up=cross(toEye,right);
  // Weight shifts and turns move the shoulders further than the feet.
  let sway=.027*sin(.34*f.beat)+.03*sin(f.turn)+.026*f.cheer*sin(f.beat);
  var offset=right*(i.p.x*1.62+sway*i.uv.y)+up*(i.p.y*2.4);
  offset.y+=.095*(1.-spec.x)*f.cheer*abs(sin(f.beat));
  var delta=transpose(m)*offset/scale;
  delta.z*=scale*scale/(span*span);
  let p=obj.model*vec4f(i.d.xyz+m*(origin+delta),1.);
  var clip=scene.vp*p;
  if(sunView){clip=scene.light*p;}
  return CrowdCard(clipSpace(clip),p.xyz,uv,right,up,f.tint);
}
@vertex fn crowdVS(i:Input)->CrowdCard{return crowdVertex(i,false);}
@vertex fn crowdCaster(i:Input)->CrowdCard{return crowdVertex(i,true);}
@fragment fn crowdDepth(i:CrowdCard){
  if(textureSample(tex,canopySampler,i.uv).a<.42){discard;}
}
@fragment fn crowdFS(i:CrowdCard)->@location(0) vec4f {
  let footprint=length(fwidth(i.uv)*vec2f(textureDimensions(tex)));
  let level=clamp(log2(max(.01,footprint)),0.,2.);
  let dye=textureSampleLevel(tex,canopySampler,i.uv,level);
  if(dye.a<.42){discard;}
  let facing=textureSampleLevel(relief,canopySampler,i.uv,level)/dye.a;
  let n=facing.xyz*2.-1.;
  let normal=normalize(i.right*n.x+i.up*n.y+cross(i.right,i.up)*n.z);
  return finishSurface(Out(i.clip,i.world,normal,vec2f(0.),dye.rgb/dye.a+facing.a*i.tint,
    vec3f(0.),vec3f(0.),vec4f(0.)),true);
}
`;

async function createNativeCrowd(device,mapView,prepare){
  // 16 angles per row, 48 × 80 texels per pose. Standing and seated
  // people fill two sets of 20 rows, walkers eight and crew the final two.
  const names=['position','normal','aPart','aMat'];
  const liveNames=[...names,'instanceMatrix','instanceColor'];
  const size=[24*40,51*80],levels=1+Math.floor(Math.log2(size[1]));
  const usage=GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.TEXTURE_BINDING;
  const module=device.createShaderModule({label:'Spectator atlas',code:`
    @group(0) @binding(0) var tex:texture_2d<f32>;
    @group(0) @binding(1) var canopySampler:sampler;
    @group(0) @binding(2) var direction:texture_2d<f32>;
    ${NATIVE_FAN_MODEL}
    override seated:bool;
    struct Print {
      @builtin(position) clip:vec4f,@location(0) normal:vec3f,@location(1) rest:vec3f,
      @location(2) @interpolate(flat) cloth:vec3f
    }
    @vertex fn vs(@location(0) p:vec3f,@location(1) n:vec3f,@location(2) part:f32,
                  @location(3) cloth:f32,@builtin(instance_index) id:u32)->Print {
      let sit=select(0.,1.,seated);
      let col=f32(id%24u);let row=f32(id/24u);
      let walking=row>=20. && row<28.;
      let crew=step(28.,row);let wave=row%4.;
      let slot=select(select(2.,3.,row>6.),4.+floor((row-8.)/3.),row>=8.);
      let idFan=select(slot,floor(row/3.),row<6.);
      let other=col>=16.;
      let person=min(7u,u32(idFan));
      var h=select(array<f32,8>(.04,.153,.247,.32,.416,.58,.719,.88)[person],
                   array<f32,8>(.016,.086,.277,.349,.497,.639,.818,.958)[person],other);
      if(crew>.5){
        let task=min(2u,u32(row-28.));
        h=select(array<f32,3>(.127,.375,.625)[task],array<f32,3>(.205,.477,.836)[task],other);
      }else if(walking){h=select(.625,.375,row<24.)+select(0.,.117,other);}
      let aim=select(-1.,.5*((row+step(17.,row))%3.),row<6. || (row>=17. && row<20.));
      let lift=select(0.,.5*((row+1.)%3.),row>=8. && row<17.);
      var body=fanPose(p,n,part,cloth,sit,h,crew,0.,select(select(.026,-.117,other),-.44,row==29.),lift,wave*2.8+select(0.,1.2,other),select(aim,.23,row==29.));
      if(walking){body=fanStride(body,part,cloth,sin(wave*1.570796));}
      body.p.y-=1.05-sit*.18;
      let a=-(col%8.)*.78539816;let e=select(0.,-1.02,col>=8. && !other);
      let pos=fanPitch(fanYaw(body.p,a),0.,e);
      let normal=fanPitch(fanYaw(body.n,a),0.,e);
      let cell=vec2f(col,row+20.*(sit+step(20.,row)))+.5+pos.xy/vec2f(1.62,2.4);
      // Texture V and WebGPU framebuffer Y both increase down the atlas.
      let clip=vec4f(cell*vec2f(2./24.,-2./51.)+vec2f(-1.,1.),.5-.3*pos.z,1.);
      return Print(clip,normal,body.rest,vec3f(cloth,h,crew));
    }
    struct Layers { @location(0) color:vec4f,@location(1) normals:vec4f }
    @fragment fn fs(i:Print)->Layers {
      let c=fanFabric(i.rest,i.cloth.x,i.cloth.y,i.cloth.z);
      return Layers(vec4f(c.rgb,1.),vec4f(.5+.5*normalize(i.normal),c.a));
    }
    struct Tile { @builtin(position) clip:vec4f,@location(0) uv:vec2f }
    @vertex fn full(@builtin(vertex_index) i:u32)->Tile{
      let uv=vec2f(f32((i<<1u)&2u),f32(i&2u));
      return Tile(vec4f(uv*vec2f(2.,-2.)+vec2f(-1.,1.),0.,1.),uv);
    }
    @fragment fn reduce(i:Tile)->Layers {
      return Layers(textureSampleLevel(tex,canopySampler,i.uv,0.),textureSampleLevel(direction,canopySampler,i.uv,0.));
    }
  `});
  const targets=[{format:'rgba8unorm'},{format:'rgba8unorm'}];
  const sampler=device.createSampler({magFilter:'linear',minFilter:'linear',mipmapFilter:'linear'});
  const reduce=await device.createRenderPipelineAsync({label:'Spectator mipmaps',layout:'auto',
    vertex:{module,entryPoint:'full'},fragment:{module,entryPoint:'reduce',targets}});
  const layers=targets.map(({format})=>device.createTexture({size,format,mipLevelCount:levels,usage}));
  const views=layers.map(t=>t.createView());
  const mips=Array.from({length:levels},(_,i)=>layers.map(t=>t.createView({baseMipLevel:i,mipLevelCount:1})));
  const bind=(pipeline,entries)=>device.createBindGroup({layout:pipeline.getBindGroupLayout(0),
    entries:entries.map((resource,binding)=>({resource,binding}))});
  let faces,models;
  const {ready,compile}=nativePrograms(device);
  function prepareModels(warm){
    models??=[scnMats.fanGeo,scnMats.fanSitGeo].map((geometry,i)=>{
      const g=prepare({geometry},names);
      g.instances=24*(i?20:31);
      const desc={
        label:i?'Seated spectators':'Standing spectators',layout:'auto',
        vertex:{module,entryPoint:'vs',buffers:g.layouts,constants:{seated:!!i}},
        fragment:{module,entryPoint:'fs',targets},
        depthStencil:{format:'depth24plus',depthWriteEnabled:true,depthCompare:'less-equal'}
      };
      return {g,desc};
    });
    for(const {g,desc} of models){
      if(!ready.has(g))compile(g,desc,warm);
    }
  }
  function bake(portraits){
    prepareModels(false);
    const depth=device.createTexture({size,format:'depth24plus',usage:GPUTextureUsage.RENDER_ATTACHMENT});
    const encoder=device.createCommandEncoder();
    const attachments=i=>mips[i].map(view=>({view,loadOp:'clear',storeOp:'store'}));
    const pass=encoder.beginRenderPass({colorAttachments:attachments(0),
      depthStencilAttachment:{view:depth.createView(),depthClearValue:1,depthLoadOp:'clear',depthStoreOp:'discard'}});
    const state={vertices:[]};
    for(const {g} of models){
      const pipeline=ready.get(g);
      pass.setPipeline(pipeline);pass.setBindGroup(0,bind(pipeline,[portraits,sampler]));
      g.draw(pass,state);
    }
    pass.end();
    for(let i=1;i<levels;i++){
      const down=encoder.beginRenderPass({colorAttachments:attachments(i)});
      down.setPipeline(reduce);
      down.setBindGroup(0,bind(reduce,[mips[i-1][0],sampler,mips[i-1][1]]));
      down.draw(3);down.end();
    }
    device.queue.submit([encoder.finish()]);
    depth.destroy();
  }
  return {
    names:liveNames,
    precompile(){prepareModels(true);},
    maps(){
      const next=mapView(fanFaces.tFaces.value);
      if(next!==faces){bake(next);faces=next;}
      return views;
    },
    write(dst,offset,m){
      dst[offset]=+(m===scnMats.fanSit);
      dst[offset+1]=+(m===scnMats.crew);
      dst[offset+2]=+!!m.userData.walk;
      FAN_LOOK.value.toArray(dst,offset+4);
      LIGHT.fill.value.toArray(dst,offset+8);
      // Tier faces and the open apron return daylight into the canopy.
      const apron=m===scnMats.fanSit?.39:.215;
      dst[offset+11]=(apron+(.019-apron)*TOD.u.uFlood.value)*(1-LIGHT.flat.value);
      // Two unused matrices hold eight delayed targets. No new bindings
      // or history needed on pause, rewind or replay seek.
      const cars=FAN_LOOK.value.w && race?.cars;
      const count=dst[offset+3]=cars?Math.min(8,cars.length):0;
      if(count>1)for(let i=0;i<count;i++){
        const c=cars[i],at=offset+16+i*4,ch=Math.cos(c.h),sh=Math.sin(c.h);
        dst[at]=c.x-.095*(ch*c.vx-sh*c.vy);
        dst[at+1]=c.y||0;
        dst[at+2]=c.z-.095*(sh*c.vx+ch*c.vy);
      }
    },
    configure(desc,cast,card){
      desc.vertex.entryPoint=card?(cast?'crowdCaster':'crowdVS'):(cast?'fanCaster':'fanVS');
      delete desc.vertex.constants;
      if(!cast)desc.fragment.entryPoint=card?'crowdFS':'fanFS';
      else if(card)desc.fragment={module:desc.vertex.module,entryPoint:'crowdDepth',targets:[]};
    }
  };
}
