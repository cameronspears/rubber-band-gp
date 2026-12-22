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
  return fanPitch(p,1.44,tilt)+vec3f(0.,-.38,.127)*(1.-aim);
}
fn fanPose(pos:vec3f,nor:vec3f,part:f32,cloth:f32,sit:f32,h:f32,crew:f32,turn:f32,pitch:f32,raise:f32,beat:f32,aim:f32)->FanPose {
  let dy=-.37*sit;
  var rest=pos;var p=pos;var n=nor;
  if(cloth>=6. && aim<0.){return FanPose(vec3f(0.,1.58+dy,0.),n,rest);}
  if(cloth!=1.){
    rest.y-=dy;
    if(aim>=0. && (cloth>=6. || part>1.5)){
      let tilt=mix(-.48,pitch,aim);
      if(cloth>=6.){
        p=fanGrip(rest,aim,tilt);n=fanPitch(n,0.,tilt);
      }else{
        // Two rigid lengths. The trigger hand and the hand under the lens
        // constrain different triangles. The elbow stays down and out.
        let side=select(1.,-1.,part<2.5);
        let ax=side*mix(.198,.185,sit);
        let shoulder=vec3f(ax,1.35,0.);
        let hand=fanGrip(select(vec3f(.024,1.495,.322),vec3f(-.077,1.546,.168),side<0.),aim,tilt);
        let delta=hand-shoulder;let dir=normalize(delta);let down=vec3f(.72*side,-1.,0.);
        let a=(.276*.276-.347*.347+dot(delta,delta))/(2.*length(delta));
        let elbow=shoulder+a*dir+sqrt(max(0.,.276*.276-a*a))*normalize(down-dot(dir,down)*dir);
        let up=normalize(select(shoulder-elbow,elbow-hand,rest.y<1.074));
        let forward=normalize(cross(vec3f(1.,0.,0.),up));
        let basis=mat3x3f(cross(up,forward),up,forward);
        p=elbow+basis*(rest-vec3f(ax,1.074,0.));n=basis*n;
      }
      p.y+=dy;
    }
    p.y+=(p.y-dy-.84)*(.13*fract(h*17.3)-.065);
    p.x*=.87+.22*fract(h*6.8);
    p.z*=.88+.26*fract(h*6.8);
  }
  // Keep the portrait in rest space. The chin is about 24 cm below
  // the crown on a 1.76 m adult. The neck still meets the collar.
  if(part==1. && cloth<6.){
    p.x*=.84;p.z*=.89;
    p.y+=.18*(1.75-rest.y)*smoothstep(1.41,1.46,rest.y);
  }
  if((cloth==5. && h<.79 && crew<.5) || (cloth==4. && (fract(h*5.4)>.335 || crew>.5))){
    return FanPose(vec3f(0.,1.58+dy,0.),n,rest);
  }
  if(cloth==3. && h<.5 && crew<.5){return FanPose(vec3f(0.,1.62+dy,0.),n,rest);}
  if(part>1.5 && aim<0.){
    let side=select(1.,-1.,part<2.5);
    let shoulder=side*mix(.198,.185,sit)*(.87+.22*fract(h*6.8));
    let restBend=(1.-sit)*step(.53,fract(7.2*h+.19*side));
    let lift=raise*select(1.,.08,side<0. && fract(h*9.)<.48);
    // First the forearm, then the whole arm at the shoulder.
    if(rest.y<1.074){
      let bend=mix(.22+.28*h+.89*sit+1.14*restBend,.32+.23*sin(beat+side),lift);
      p=fanPitch(p,1.074+dy,bend);n=fanPitch(n,0.,bend);
    }
    let reach=mix(.075+.18*sit-.26*restBend+.16*sin(h*29.+side),2.55+.27*sin(beat+side),lift);
    p=fanPitch(p,1.35+dy,reach);n=fanPitch(n,0.,reach);
    let a=side*mix(-.012+.14*restBend+.084*sit,.22+.26*sin(beat+side*1.7),lift);
    let pivot=vec2f(shoulder,1.35+dy);
    p=vec3f(fanRot(p.xy-pivot,a)+pivot,p.z);n=vec3f(fanRot(n.xy,a),n.z);
  }
  if(cloth!=1.){
    if(part==1. && cloth<6.){p=fanPitch(p,1.44+dy,pitch);n=fanPitch(n,0.,pitch);}
    let yaw=select(turn*mix(.47,.24,sit),turn,part==1. || aim>=0.);
    p.x+=.056*sit*(p.y-.45)*sin(17.*h);
    p=fanYaw(p,yaw);n=fanYaw(n,yaw);
    let lean=(-.028+.184*h)*sit+.034*sin(beat*.31);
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
  if(cloth>6.5){
    if(p.z>.488 && length(p.xy-vec2f(.024,1.562))<.065){return vec4f(.011,.034,.043,0.);}
    let white=step(.218,p.z)*(1.-step(.39,p.z))*step(.012,abs(p.z-.29));
    return vec4f(mix(vec3f(.015),vec3f(.65,.62,.56),white),0.);
  }
  if(cloth>5.5){return vec4f(.017,.018,.02,0.);}
  let hair=select(select(vec3f(.22,.13,.061),vec3f(.065,.029,.014),k<.78),vec3f(.017,.011,.009),k<.47);
  if(cloth>4.5){return vec4f(select(vec3f(.08,.072,.053),vec3f(.015),p.y>1.61),.48);}
  if(cloth>3.5){return vec4f(hair*(.8+.24*sin(p.x*165.+p.y*8.)),0.);}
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
    if(y>1.653+.041*k-.032*smoothstep(.04,.095,x) || (p.z<-.023 && y>1.49)){return vec4f(hair,0.);}
    if(y<1.472){skin*=.57;}
    if(y<1.547 && p.z>.04 && h>.65 && crew<.5){
      skin=mix(skin,hair,.56*(1.-smoothstep(1.485,1.547,y+.032*max(0.,1.-x*15.))));
    }
    if(textureDimensions(tex).x>1u && p.z>.035 && y>1.46){
      let st=clamp(vec2f(.5+p.x*5.5,.69+(y-1.59)*5.45),vec2f(.045),vec2f(.955));
      let uv=(vec2f(floor(fract(5.31*h)*4.),row)+st)*.25;
      let face=textureSampleGrad(tex,canopySampler,uv,dx,dy).rgb;
      skin=mix(skin,face*1.12,smoothstep(.035,.086,p.z)*smoothstep(1.46,1.49,y));
    }else if(p.z>.068){
      let eyes=vec2f(x-.041,y-1.59);
      let eye=1.-smoothstep(.005,.014,length(eyes*vec2f(.54,1.)));
      let brow=1.-smoothstep(.003,.01,length((eyes-vec2f(0.,.018))*vec2f(.32,1.)));
      skin*=1.-.8*max(eye,brow);
      skin*=1.-.49*(1.-smoothstep(.003,.008,length(vec2f(x*.26,y-1.517))));
      if(fract(5.1*h)<.34 && y>1.561 && y<1.611 && (x>.01 || y>1.591)){
        skin=vec3f(.012,.019,.026)+smoothstep(1.585,1.613,y)*vec3f(.044,.069,.088);
      }
    }
    if(p.z>.068 && (h>=.5 || crew>.5)){skin*=1.-.55*smoothstep(1.55,1.64,y);}
    return vec4f(skin,0.);
  }
  if(cloth>.5){
    if(p.y<.102){return vec4f(vec3f(select(.018,.24,p.y<.038)),0.);}
    let jeans=select(select(vec3f(.22,.165,.112),vec3f(.025,.023,.023),k<.74),vec3f(.026,.045,.08),k<.48);
    return vec4f(jeans*(1.-crew)*(.67+.33*smoothstep(.1,.55,p.y)),crew*.72);
  }
  if(cloth<-.5 && p.y<1.18-.35*crew){return vec4f(mix(skin,vec3f(.028),crew),0.);}
  // A folded collar casts a short shadow on the upper chest.
  if(cloth>-.5 && p.z>.065){
    let collar=length(vec2f(p.x*.78,p.y-1.43));
    let seam=1.-smoothstep(.006,.015,abs(collar-.076));
    if(seam>.02){return vec4f(vec3f(.022*seam),.73*(1.-seam));}
  }
  let stripe=step(.54,k)*step(1.215,p.y)*step(p.y,1.26);
  let badge=step(.076,p.z)*step(abs(p.x-.072),.042)*step(abs(p.y-1.304),.017);
  let kit=fract(h*17.17);
  var trim=select(select(max(stripe,badge),badge,kit<.54),0.,kit<.28);
  if(kit>.8 && cloth>-.5){
    trim=max(badge,step(abs(p.x),.009)+step(.139,abs(p.x))*.65);
    if(p.y>1.342){trim=.82;}
  }
  if(p.z>.084 && cloth>-.5 && kit>.79 && abs(abs(p.x)-.046-(p.y-1.18)*.12)<.008 && p.y>1.13){
    return vec4f(.014,.018,.022,0.);
  }
  let fold=.91+.06*sin(p.y*57.+4.*sin(11.*p.x+h*30.));
  var shade=fold*(.51+.49*smoothstep(.82,1.24,p.y))*(1.-.22*smoothstep(.12,.18,abs(p.x)));
  if(p.y>1.396 || (cloth<-.5 && abs(p.y-1.19)<.014)){shade*=.38;}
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
  let aim=select(-1.,data[1].w*(1.-smoothstep(49.+h*210.,109.+h*190.,d-longShot)),h<.09 && data[0].y+data[0].z<.5);
  let watch=max(aim,data[1].w*(1.-smoothstep(50.,160.,d)));
  let turn=mix((h-.5)*.48,clamp(atan2(local.x,max(.5,local.z)),-1.36,1.36),watch)+mix(.12,.008,max(0.,aim))*sin(beat*.32+h*7.);
  let pitch=watch*clamp((toCar.y-1.05+.37*data[0].x)/max(4.,d),-.53,.3);
  let cheer=(1.-data[0].y)*data[1].w*step(.32,h)*(1.-smoothstep(29.+17.*h,55.+25.*h,d))*smoothstep(-.8,.48,sin(beat*.18+h*39.));
  let dye=fract(h*23.31);
  let shirt=mix(tint,vec3f(dot(tint,vec3f(.21,.72,.07))),.08+.25*dye)*(.78+.36*dye);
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
  var travel=0.;var lift=0.;var yaw=f.turn*select(mix(.47,.24,spec.x),1.,f.aim>=0.);
  let gesture=step(.28,f.cheer)+step(.8,f.cheer)*(1.+step(0.,sin(f.beat)));
  var row=spec.x*16.+select(4.*floor(f.h*4.)+gesture,1.+floor(f.aim*2.+.5),f.aim>=0.);
  if(spec.z>.5){
    let gait=fanWalk(f.h,span);
    travel=gait.travel;lift=abs(sin(gait.phase))*gait.pace*.03;
    yaw=gait.yaw;
    row=32.+step(.5,f.h)*4.+step(.5,gait.pace)*4.*fract(.25*floor(gait.phase*.63661977+.5));
  }else if(spec.y>.5){row=40.+step(.5,f.h);}
  let origin=vec3f(0.,1.05-.18*spec.x+lift,travel);
  let toEye=select(normalize(scene.eye.xyz-i.d.xyz-m*origin),scene.sun.xyz,sunView);
  let local=transpose(m)*toEye;
  let angle=atan2(local.x/scale,local.z/span)-yaw;
  let col=fract(floor(angle*1.27323954+.5)/8.)*8.+8.*step(.49,toEye.y);
  let uv=(vec2f(col,row)+i.uv)/vec2f(16.,42.);
  let right=normalize(vec3f(toEye.z+.000001,0.,-toEye.x));
  let up=cross(toEye,right);
  var offset=right*(i.p.x*1.8)+up*(i.p.y*2.4);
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

function createNativeCrowd(device,mapView,prepare){
  // 16 angles per row, 56 × 80 texels per pose. Standing and seated
  // people fill two sets of 16 rows, walkers eight and crew the final two.
  const names=['position','normal','aPart','aMat'];
  const liveNames=[...names,'instanceMatrix','instanceColor'];
  const size=[16*56,42*80],levels=1+Math.floor(Math.log2(size[1]));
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
      let col=f32(id%16u);let row=f32(id/16u);
      let walking=row>=16. && row<24.;
      let crew=step(24.,row);let wave=row%4.;
      var h=(floor(row/4.)+.5)*.25;
      if(crew>.5){h=.375+.25*(row-24.);}
      else if(walking){h=select(.625,.375,row<20.);}
      // The first quarter never cheers. Reuse its three spare rows.
      let aim=select(-1.,.5*(row-1.),row>=1. && row<=3.);
      let lift=select(min(wave*.55,1.),0.,walking || crew>.5 || aim>=0.);
      var body=fanPose(p,n,part,cloth,sit,h,crew,0.,0.,lift,wave*2.8,aim);
      if(walking){body=fanStride(body,part,cloth,sin(wave*1.570796));}
      body.p.y-=1.05-sit*.18;
      let a=-(col%8.)*.78539816;let e=-floor(col/8.)*1.02;
      let pos=fanPitch(fanYaw(body.p,a),0.,e);
      let normal=fanPitch(fanYaw(body.n,a),0.,e);
      let cell=vec2f(col,row+16.*(sit+step(16.,row)))+.5+pos.xy/vec2f(1.8,2.4);
      // Texture V and WebGPU framebuffer Y both increase down the atlas.
      let clip=vec4f(cell*vec2f(2./16.,-2./42.)+vec2f(-1.,1.),.5-.3*pos.z,1.);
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
  const reduce=device.createRenderPipeline({label:'Spectator mipmaps',layout:'auto',
    vertex:{module,entryPoint:'full'},fragment:{module,entryPoint:'reduce',targets}});
  const layers=targets.map(({format})=>device.createTexture({size,format,mipLevelCount:levels,usage}));
  const views=layers.map(t=>t.createView());
  const mips=Array.from({length:levels},(_,i)=>layers.map(t=>t.createView({baseMipLevel:i,mipLevelCount:1})));
  const bind=(pipeline,entries)=>device.createBindGroup({layout:pipeline.getBindGroupLayout(0),
    entries:entries.map((resource,binding)=>({resource,binding}))});
  let faces,models;
  function bake(portraits){
    models??=[scnMats.fanGeo,scnMats.fanSitGeo].map((geometry,i)=>{
      const g=prepare({geometry},names);
      g.instances=i?256:416;
      const pipeline=device.createRenderPipeline({
        label:i?'Seated spectators':'Standing spectators',layout:'auto',
        vertex:{module,entryPoint:'vs',buffers:g.layouts,constants:{seated:!!i}},
        fragment:{module,entryPoint:'fs',targets},
        depthStencil:{format:'depth24plus',depthWriteEnabled:true,depthCompare:'less-equal'}
      });
      return {g,pipeline};
    });
    const depth=device.createTexture({size,format:'depth24plus',usage:GPUTextureUsage.RENDER_ATTACHMENT});
    const encoder=device.createCommandEncoder();
    const attachments=i=>mips[i].map(view=>({view,loadOp:'clear',storeOp:'store'}));
    const pass=encoder.beginRenderPass({colorAttachments:attachments(0),
      depthStencilAttachment:{view:depth.createView(),depthClearValue:1,depthLoadOp:'clear',depthStoreOp:'discard'}});
    const state={vertices:[]};
    for(const {g,pipeline} of models){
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
      dst[offset+11]=(.19-.171*TOD.u.uFlood.value)*(1-LIGHT.flat.value);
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
