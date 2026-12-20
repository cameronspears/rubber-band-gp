// Native street surface. Unmodified strip UV spans 16 metres across and
// repeats every 14 metres along the lap. Keep samples in road coordinates.
const NATIVE_ROAD = `
fn roadHash(p:vec2f)->f32 {
  var q=fract(p.xyx*.1031);
  q+=dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
// Smooth value noise substitutes for the WebGL cloud atlas's grain channel.
fn roadPave(p:vec2f)->f32 {
  let i=floor(p);let f=fract(p);let u=f*f*(3.-2.*f);
  return mix(mix(roadHash(i),roadHash(i+vec2f(1.,0.)),u.x),
  mix(roadHash(i+vec2f(0.,1.)),roadHash(i+1.),u.x),u.y);
}
@diagnostic(off, derivative_uniformity)
fn asphalt(base:vec3f,p:vec3f,n:vec3f,uv:vec2f,wet:f32,road:vec4f)->vec4f {
  let x=road.x;let ax=abs(x);let s=uv.y*14.;
  let fw=max(.0001,length(fwidth(p.xz)));
  let detail=1.-smoothstep(.04,.2,fw);
  let age=roadPave(p.xz/31.+5.);
  let city=scene.roadInfo.y>.5;
  var c=base*(.94+.35*(roadPave(p.xz/8.)-.5)-.19*smoothstep(.58,.72,age));
  var seal=0.;
  var rubber=0.;
  if(road.z>.5){
    let drift=roadPave(p.xz/5.7)-.5;
    let course=x/4.+.009*drift;
    let joint=abs(fract(course+.5)-.5)*4.;
    let strip=roadPave(vec2f(floor(course)*7.,s/84.));
    let roll=roadPave(vec2f(x*3.,s*.21))-.5;
    let lane=roadPave(vec2f(14.*x,.85*s)+11.)-.5;
    c*=1.+.30*(strip-.5)+.41*roll;
    c*=1.+lane*.33*detail+.21*(smoothstep(.18,.8,age)-.5);
    seal=.43*(1.-smoothstep(.009,.024+fw,joint))*detail*(.36+age);
    let path=x-road.y;let stress=road.w;
    let distanceToLine=abs(path+drift*.74);
    let tyres=1.-smoothstep(.09,.72,abs(distanceToLine-.775));
    let line=1.-smoothstep(.65,2.42,distanceToLine);
    let polish=roadPave(vec2f(path*6.,s*.28));
    let streak=roadPave(vec2f(path*14.+drift,s*.13));
    rubber=saturate((.64*line+.41*tyres)*(.48+.62*polish+.28*age));
    rubber=saturate(rubber*(.91+.51*stress)+tyres*(stress+.24)*(streak-.29)*.71);
    if(city){
      let bay=s/74.+.17*floor(x*.25);
      let repair=roadHash(vec2f(floor(bay),floor(x*.25)));
      c*=.81+.29*repair-.22*detail*(1.-smoothstep(.025,.05+fw,abs(fract(bay+.5)-.5)*74.));
      rubber=min(1.,rubber+stress*tyres*(.11+.23*streak));
    }
    c*=(1.-.60*rubber)*(1.+(.24+.36*stress)*tyres*(streak-.5)*(1.-smoothstep(.18,.6,fw)));
    let pickup=smoothstep(1.55,3.25,distanceToLine)*smoothstep(3.8,6.2,ax);
    if(pickup*stress>.01 && fw<.13){
      let particles=vec2f(x*18.,s*12.);
      let crumb=1.-smoothstep(.14,.42,length(fract(particles)-.5));
      c*=1.-.75*pickup*stress*step(.81,roadHash(floor(particles)))*crumb*(1.-smoothstep(.04,.13,fw));
    }
    let cell=floor(s/23.);let h=roadHash(vec2f(cell,3.1));
    if(h<.32){
      let x0=-8.+13.*roadHash(vec2f(cell,5.7));let x1=x0+2.5+5.*roadHash(vec2f(cell,8.3));
      let s0=cell*23.+4.*roadHash(vec2f(cell,1.9));let s1=s0+5.+13.*roadHash(vec2f(cell,2.6));
      let e=min(min(x-x0,x1-x),min(s-s0,s1-s));
      c*=mix(1.,select(1.06,.88,h<.16)*(.95+.1*roadPave(p.xz/1.7+h*40.)),smoothstep(-.02,.06,e));
      seal=max(seal,.7*(1.-smoothstep(.025,.025+1.5*fw,abs(e)))*detail);
    }
    let skid=roadHash(vec2f(floor(s/41.),7.7));
    if(skid<.3){
      let sx=road.y+(roadHash(vec2f(floor(s/41.),4.4))-.5)*2.4+(roadPave(vec2f(s/30.,skid*50.))-.5)*1.4;
      let d=abs(abs(x-sx)-.8);let t=fract(s/41.);
      c*=1.-.32*(1.-smoothstep(.1,.2+fw,d))*smoothstep(.05,.2,t)*(1.-smoothstep(.45+.4*skid,.9,t))*(.5+.5*roadPave(vec2f(x*3.,s)));
    }
    c*=1.-.36*smoothstep(6.3,7.8,ax)*roadPave(p.xz/1.3+2.);
    if(city){
      c*=1.-smoothstep(6.8,7.9,ax)*(.14+.24*age);
      let drain=abs(fract(s/24.+.19*sign(x))-.5)*24.;
      let grate=(1.-smoothstep(.52,.56+fw,drain))*(1.-smoothstep(.10,.12+fw,abs(7.85-ax)));
      let slot=mix(.45,step(.42,fract(s*12.)),1.-smoothstep(.014,.055,fw));
      c*=1.-grate*(.31+.57*slot)*detail;
      let r=length(vec2f(ax-4.9,fract((s+sign(x)*17.)/86.)*86.-43.));
      let lid=(1.-smoothstep(.35,.37+fw,r))*detail;
      let rim=1.-smoothstep(.012,.024+fw,abs(r-.31));
      c=mix(c,vec3f(.081,.086,.088)*(.74+age-.86*rim),lid);
      seal=max(seal,lid*.56);
    }
    if(scene.roadInfo.z>.5){
      var paint=(1.-smoothstep(.075,.075+fw,ax))*step(fract(s/9.),.34);
      var closest=vec4f(1e5);
      for(var k=0;k<3;k++){closest=min(closest,abs(s-scene.zebra[k]));}
      let stripe=min(min(closest.x,closest.y),min(closest.z,closest.w));
      let bars=(fract(x/1.1-.25)-.5)*1.1;
      paint=max(paint,(1.-smoothstep(1.5,1.5+fw,stripe))*step(ax,7.)*smoothstep(-fw,fw+.001,.275-abs(bars)));
      let wear=(.4+.45*roadPave(p.xz/3.1+11.))*(1.-.75*rubber);
      let chips=smoothstep(.63,.84,roadPave(p.xz*22.))*detail;
      c=mix(c,vec3f(.86,.85,.8),paint*wear*(1.-.58*chips));
    }
  }else if(city){c*=vec3f(.84,.84,.82)*(.83+.31*age);}
  let crack=abs(roadPave(p.xz/2.3+17.)-.5);
  let metres=crack*fw/max(.00001,length(vec2f(dpdx(crack),dpdy(crack))));
  seal=max(seal,(1.-smoothstep(.012,.012+1.5*fw,metres))*smoothstep(.6,.7,roadPave(p.xz/19.+2.))*detail);
  c*=1.-.5*seal;
  // Starting slots, wheelspin and worn guide paint follow actual lap distance.
  let start=scene.roadInfo.x-s;
  let foot=max(fwidth(vec2f(x,start)),vec2f(.001));
  let gap=${GRID.gap.toFixed(1)};
  let pole=${GRID.pole.toFixed(1)};
  let rows=${GRID.rows.toFixed(1)};
  if(road.z>.5 && start<pole+2.*rows*gap){
    let dx=ax-${GRID.offset.toFixed(1)};
    let back=start-pole-step(0.,x)*gap;
    let row=clamp(floor((back+11.)/(2.*gap)),0.,rows-1.);
    let fwd=row*2.*gap-back;
    let wander=roadPave(vec2f(fwd*.31,row+sign(x)*7.))-.5;
    let tyre=abs(abs(dx+.13*wander)-.775);
    let pull=smoothstep(-2.2,-1.5,fwd)*(1.-smoothstep(1.,10.,fwd));
    let streak=roadPave(vec2f(dx*22.,fwd*.65));
    let launch=pull*(1.-smoothstep(.12,.32+foot.x,tyre))*(.37+.56*streak);
    c*=1.-launch;
    let edges=saturate((.06-abs(vec2f(abs(dx)-1.34,fwd-2.53)))/foot+.5)*min(vec2f(1.),.12/foot);
    let box=max(edges.x*step(-2.25,fwd)*step(fwd,2.53),edges.y*step(abs(dx),1.4));
    let guide=saturate((.06-abs(fwd-1.9))/foot.y+.5)*min(1.,.12/foot.y)*step(1.46,abs(dx))*step(abs(dx),2.25);
    let stripe=1.-smoothstep(.15,.15+foot.y,abs(start-.2));
    let wear=.96-.36*max(rubber,launch)-.14*streak;
    c=mix(c,vec3f(.68,.65,.59),max(box,stripe)*wear);
    c=mix(c,vec3f(.95,.53,.035),guide*wear);
  }
  let water=saturate(wet);
  let puddle=smoothstep(.1,.7,max(0.,water*2.-.7)+(roadPave(p.xz/2.7)-.5)*.7);
  let damp=saturate(water*2./.7);
  c*=mix(1.,.55,sqrt(damp))*mix(1.,.75,puddle);
  return vec4f(c,damp*mix(.16,1.,puddle));
}`;
