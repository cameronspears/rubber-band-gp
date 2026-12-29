// Each bit names one car. Store the union of each subset as cars arrive,
// so even an eight-car grid costs only 255 unions and 127 split tests.
// A near car alongside the camera can otherwise stretch the pack's box
// over most of the road. Reuse reflectionBounds' projection and padding.
const nativeCarBounds = (() => {
  const boxes = new Float64Array(4 * (1<<8)), side = new Float32Array(4);
  boxes.set([1,1,-1,-1]); // empty set
  let count = 0;
  function area(i,pad) {
    const w = Math.min(1,boxes[i+2]+pad)-Math.max(-1,boxes[i]-pad);
    const h = Math.min(1,boxes[i+3]+pad)-Math.max(-1,boxes[i+1]-pad);
    return w*h;
  }
  return {
    side,
    begin() {
      count = 1;
      side.fill(0); // missing poses and near-plane cuts keep the original single box
    },
    add(l,b,r,t) {
      const end = 4*count;
      count *= 2;
      if (end >= boxes.length) return; // larger grids keep the single box
      for (let i=0; i<end; i+=4) {
        const j = i+end;
        boxes[j] = Math.min(boxes[i],l);
        boxes[j+1] = Math.min(boxes[i+1],b);
        boxes[j+2] = Math.max(boxes[i+2],r);
        boxes[j+3] = Math.max(boxes[i+3],t);
      }
    },
    finish(main,pad) {
      if (count < 4 || 4*count > boxes.length) return;
      const all = (count-1)*4;
      let best = area(all,pad), pick = 0;
      for (let i=4; i<all-i; i+=4) {
        // Complementary masks partition the entire pack. Penalise overlap
        // by charging its area to both boxes.
        const cost = area(i,pad)+area(all-i,pad);
        if (cost < best) { best = cost; pick = i; }
      }
      if (!pick) return;
      const j = all-pick;
      main.set(boxes[j]-pad,boxes[j+1]-pad,boxes[j+2]+pad,boxes[j+3]+pad);
      side[0]=boxes[pick]-pad; side[1]=boxes[pick+1]-pad;
      side[2]=boxes[pick+2]+pad; side[3]=boxes[pick+3]+pad;
    }
  };
})();

// Native street surface. Unmodified strip UV spans 16 metres across and
// repeats every 14 metres along the lap. Keep samples in road coordinates.
const NATIVE_ROAD = `
@group(0) @binding(11) var laneWater:texture_2d<f32>;
@group(0) @binding(12) var previousZ:texture_2d<u32>;
fn roadDepth(uv:vec2f)->f32 {
  let size=vec2i(textureDimensions(previousZ));
  return bitcast<f32>(textureLoad(previousZ,clamp(vec2i(uv*vec2f(size)),vec2i(0),size-1),0).r);
}
// Integrate along the reflected image of the incidence plane. Reject
// moving-car tags here. reflectCars uses its own motion-corrected matrix.
fn reflectedStreet(limit:vec2f,span:vec2f,w:f32,t:f32,y:f32,rough:f32)->vec4f {
  let probe=limit+t*span;
  // Outside this rim no corrected hit can pass the residual test.
  if(t>=.995 || any(abs(probe-.5)>vec2f(.568))){return vec4f(0.);}
  let corrected=clamp(w/max(roadDepth(probe),.1),0.,1.);
  let hit=limit+corrected*span;
  let rim=min(hit,1.-hit);
  let residual=length(span)*abs(t-corrected);
  let trust=(1.-smoothstep(.009,.068,residual))*smoothstep(0.,.046,min(rim.x,rim.y))
            *(1.-smoothstep(.93,.995,t))*smoothstep(-.08,.025,y);
  if(trust<=0.){return vec4f(0.);}
  let spread=span*(.009+.37*rough*rough);
  let l=textureSampleLevel(history,canopySampler,hit-spread,0.);
  let m=textureSampleLevel(history,canopySampler,hit,0.);
  let h=textureSampleLevel(history,canopySampler,hit+spread,0.);
  let wt=trust*vec3f(.25,.5,.25)*(1.-smoothstep(vec3f(1.),vec3f(1.45),vec3f(l.a,m.a,h.a)));
  return vec4f(l.rgb*wt.x+m.rgb*wt.y+h.rgb*wt.z,wt.x+wt.y+wt.z);
}
// Follow a reflected ray in the previous camera. The water point is at
// t=1, the vanishing point is at t=0 and inverse eye depth is linear.
fn streetMirror(p:vec3f,r:vec3f,rough:f32,sky:vec3f)->vec3f {
  let prev=scene.lastView;
  let a=prev*vec4f(p,1.);
  let b=prev*vec4f(r,0.);
  var through=vec4f(0.);
  var parallax=mix(.037,.076,saturate(r.y));
  if(scene.film.z>.5 && a.w>.35 && b.w>.06 && r.y > -.08){
    let limit=vec2f(.5,-.5)*b.xy/b.w+.5;
    let span=vec2f(.5,-.5)*a.xy/a.w+.5-limit;
    // Probe below the skyline and closer to the road in parallel.
    let nearZ=roadDepth(limit+.58*span);
    let farZ=roadDepth(limit+.22*span);
    let depth=select(farZ,nearZ,.58*nearZ<=a.w);
    let t=clamp(a.w/max(depth,.1),0.,1.);
    through=reflectedStreet(limit,span,a.w,t,r.y,rough);
    if(through.a>=1.){return through.rgb;}
    // An upper storey can be above the camera's view. Use the visible
    // facade's distance to project that ray into the moving city probe.
    parallax=clamp(b.w/max(farZ-a.w,.01),1./145.,.10);
  }
  let shift=p-scene.probe.xyz;
  let city=localReflection(scene.probe.xyz,r+shift*parallax,rough,sky);
  let background=mix(city,sky,smoothstep(4.,26.,length(shift)));
  return through.rgb+background*(1.-through.a);
}
fn missesCars(a:vec2f,b:vec2f)->bool {
  let lo=min(a,b);
  let hi=max(a,b);
  let side=scene.carSide;
  return (any(hi<scene.carRect.xy)||any(lo>scene.carRect.zw)) &&
         (side.x>=side.z||any(hi<side.xy)||any(lo>side.zw));
}
// Reflect the pack at its previous camera position. Only pixels carrying a
// car motion tag are valid hits. Ambient occlusion already saved this depth.
fn reflectCars(p:vec3f,ray:vec3f,film:f32)->vec4f {
  if(film<=.02){return vec4f(0.);}
  let start=scene.roadVP*vec4f(p,1.);
  let stepRay=scene.roadVP*vec4f(ray,0.);
  if(stepRay.w<.1 || start.w<.5){return vec4f(0.);}
  let end=start+stepRay*8.;
  let a=start.xy/start.w;let b=end.xy/end.w;
  if(missesCars(a,b)){return vec4f(0.);}
  var t=.12;var lo=0.;var last=a;
  for(var i=0;i<7;i++){
    let q=start+stepRay*t;
    let projection=q.xy/q.w;
    var uv=projection*vec2f(.5,-.5)+.5;
    if(any(uv<=vec2f(0.))||any(uv>=vec2f(1.))||t>8.){break;}
    var gap=roadDepth(uv)-q.w;
    if(gap<=0.){
      // Only this interval is refined. Positive w makes each projected
      // coordinate monotone, so endpoints bound every possible car hit.
      if(missesCars(last,projection)){return vec4f(0.);}
      for(var j=0;j<4;j++){
        let mid=.5*(lo+t);
        let probe=start+stepRay*mid;
        let hit=probe.xy/probe.w*vec2f(.5,-.5)+.5;
        let dz=roadDepth(hit)-probe.w;
        if(dz>0.){lo=mid;}else{t=mid;uv=hit;gap=dz;}
      }
      let edge=min(uv,1.-uv);
      let weight=smoothstep(-.65,-.08,gap)*smoothstep(0.,.065,min(edge.x,edge.y));
      let car=textureSampleLevel(history,pavingSampler,uv,0.);
      return vec4f(car.rgb,film*weight*smoothstep(1.,2.,car.a)*(1.-smoothstep(4.,8.,t)));
    }
    lo=t;last=projection;
    t+=clamp(gap/stepRay.w,.16,.4+t*.58);
  }
  return vec4f(0.);
}
// Static wear of this course. A row follows the straight or corner,
// so marks continue across surface triangles and under a bridge.
// profile[0] holds length, number of stations, texture height and venue.
@group(0) @binding(25) var<storage,read> profile:array<vec4f>;
@fragment fn courseWear(@builtin(position) at:vec4f)->@location(0) vec4f {
  let x=at.x/32.-8.;
  let header=profile[0];
  let v=at.y/header.z;
  let place=v*header.y;
  let a=u32(place);
  let b=(a+1u)%u32(header.y);
  let line=mix(profile[a+1u],profile[b+1u],fract(place));
  let s=v*header.x;
  let load=line.y;
  let brake=line.z;
  let turn=line.w;
  let path=x-line.x;
  // Repeated passes converge towards a loaded apex. The two sides
  // carry different loads and trail braking leaves a pair of dark arcs.
  let wander=roadPave(vec2f(s*.036,2.2))-.5;
  let bend=path-(.30+.46*(1.-load))*wander;
  let side=sign(bend);
  let q=abs(bend)-.79;
  let width=1.22-.49*load;
  let pathNoise=roadPave(vec2f(path*5.8,s*.21));
  let streak=roadPave(vec2f(path*16.+wander,s*.13))-.5;
  let spread=1.-smoothstep(.08,width,abs(q));
  let heat=load*(1.+.2*side*turn);
  // The field takes different lines. A second, later turn-in leaves a
  // lighter fan of rubber. Only a slide prints an individual tread width.
  let late=bend+1.38*turn+(roadPave(vec2f(s*.023,8.))-.5)*1.9;
  let fan=1.-smoothstep(.08,1.02,abs(abs(late)-.8));
  let rubber=(1.-smoothstep(.56,3.15,abs(bend)))*(.17+.24*load)
    +spread*(.065+.15*heat+.21*streak)+fan*(.05+.12*load);
  let polished=rubber*(.64+.62*pathNoise+.25*streak);
  let locked=abs(abs(late-.48*turn-.46*wander)-.796);
  let dragNoise=roadPave(vec2f(s*.085,13.4));
  let dragged=(1.-smoothstep(.07,.19,locked))*brake*(.77+.23*side)
    *smoothstep(.19,.66,dragNoise)*(.83+.51*streak);
  let marks=saturate(polished+.36*dragged);
  // Repair passes follow old traffic lanes. Stagger their transverse
  // joints. Wider repaving sections use the whole carriageway.
  let lane=floor(x*.25);
  let street=header.w;
  let index=floor(s/93.+.19*lane);
  let age=roadHash(vec2f(index,lane));
  let repaved=roadHash(vec2f(floor(s/177.),21.8));
  let lift=mix(.15,.62,street)*(age-.5)+.40*(repaved-.5);
  let roll=roadPave(vec2f(x*3.,s*.21))-.5;
  // A roller pass leaves fine longitudinal combing in the older lift.
  // Its pitch and intensity change between paving runs.
  let comb=roadPave(vec2f(x*9.+.46*roll,s*.077))-.5;
  let groove=roadPave(vec2f(x*12.,s*.45))-.5;
  let band=roadPave(vec2f(lane*7.,s/84.))-.5;
  // Older lanes age together but their wheel paths scrub independently.
  let shoulder=abs(fract(x*.25)-.5)*4.;
  let tracks=1.-smoothstep(.13,.63,abs(shoulder-.78));
  let tone=1.+lift+.31*band+.31*roll+.19*groove+.26*comb*age-.13*street*tracks;
  let gloss=.29*roll+.17*groove-.53*lift+.22*marks;
  return vec4f(marks,.5*tone,.5+.5*gloss,dragged);
}

fn roadHash(p:vec2f)->f32 {
  var q=fract(p.xyx*.1031);
  q+=dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
// Same world-space grain as the racing surface in CLOUD.quad. The map
// is periodic over 256 cells and baked once, independent of the track.
@group(0) @binding(8) var surfaceImage:texture_2d<f32>;
@group(0) @binding(9) var pavingSampler:sampler;
fn tileHash(p:vec2f)->f32 {
  return fract(sin(dot(p,vec2f(127.1,311.7)))*43758.5453);
}
fn tileNoise(p:vec2f,period:f32)->f32 {
  let i=floor(p);
  let f=fract(p);
  let a=i-floor(i/period)*period;
  let b=a+1.-step(vec2f(period),a+1.)*period;
  let u=f*f*(3.-2.*f);
  return mix(mix(tileHash(a),tileHash(vec2f(b.x,a.y)),u.x),
             mix(tileHash(vec2f(a.x,b.y)),tileHash(b),u.x),u.y);
}
@fragment fn roadAtlas(@builtin(position) at:vec4f)->@location(0) f32 {
  let p=at.xy/8.;
  return .55*tileNoise(p,256.)+.3*tileNoise(p*2.+7.1,512.)+
         .15*tileNoise(p*4.+3.3,1024.);
}
fn roadPave(p:vec2f)->f32 {
  return textureSampleLevel(surfaceImage,pavingSampler,p/256.,0.).r;
}
// Keep the longer undulations in world metres. Superimpose the crest and
// trough of individual drops only where the camera resolves both.
fn wetSlope(p:vec2f,time:f32,rain:f32,footprint:f32)->vec2f {
  let wind=vec2f(.071,-.023)*time;
  let slope=vec2f(roadPave((p-wind)*5.3),roadPave((p+.55*wind).yx*7.7+31.))-.5;
  let coverage=rain*(1.-smoothstep(.014,.062,footprint));
  if(coverage<=0.){return slope;}
  // Stagger impacts on a rotated 36 cm lattice. A new centre only appears
  // once the old ring has faded. Its support fits inside its own cell.
  let turn=mat2x2f(.8,-.6,.6,.8);
  let grid=turn*p/.36;
  let seed=roadHash(floor(grid));
  let clock=time*2.8+seed;
  let age=fract(clock);
  let centre=.16*(fract(vec2f(47.,79.)*seed+vec2f(.614,.437)*floor(clock))-.5);
  let offset=fract(grid)-.5-centre;
  let radius=length(offset);
  let x=clamp((radius-.29*age)*8.,-1.,1.);
  let envelope=1.-x*x;
  let pulse=x*envelope*envelope*smoothstep(0.,.15,age)*(1.-age);
  return slope+(transpose(turn)*offset)*(1.45*coverage*pulse/max(.04,radius));
}
// Only tarmac, kerbs and painted lines sample the water lanes. A shower
// can leave standing water even after the rain itself has stopped.
fn wetRoad()->bool {
  return (family==2u || materialKind==19u || materialKind==20u) && scene.water.y>0.;
}
// Read the same lane sample once, before the relief map. If the film
// completely covers the aggregate, neither its normal nor gloss survives.
fn roadFilm(uv:vec2f,p:vec3f,course:f32)->vec2f {
  // wxCell stores a row at each track station, starting at s=0. Centre
  // the footprint there, so a cleared tyre path follows the right car.
  let size=vec2f(textureDimensions(laneWater));
  let v=uv.y*scene.water.x+.5/size.y;
  let lanes=f32(${WX.lanes});
  let across=clamp(uv.x*lanes,.5,lanes-.5)/size.x;
  let water=textureSampleLevel(laneWater,pavingSampler,vec2f(across,v),0.).r*4.;
  let trail=lanes+clamp(uv.x*(size.x-lanes),.5,size.x-lanes-.5);
  let wake=(textureSampleLevel(laneWater,pavingSampler,vec2f(trail/size.x,v),0.).r-128./255.)*step(.5,course);
  let poreDepth=${WX.tex.toFixed(3)};
  let depth=water-poreDepth;
  // Push a low ridge out to either side. Cleared aggregate stays wet.
  let film=depth*(1.-1.77*wake);
  if(film<=0.){return vec2f(water/poreDepth,0.);}
  let scatter=1.-smoothstep(.0,.39,wake)*.69;
  if(film>=1.75){return vec2f(1.,scatter);}
  // Free water joins up in hollows first. Thin ridges follow the roller
  // direction. Both disappear under deep water and on the drying line.
  let hollow=roadPave(p.xz/2.7)-.5;
  let ridge=roadPave(vec2f(uv.x*81.+hollow,uv.y*10.))-.5;
  let pool=smoothstep(.02,1.06,film+.95*hollow-.38*ridge);
  return vec2f(1.,scatter*pool*smoothstep(0.,.18,film));
}
// Pixel coverage of a stripe, including stripes narrower than a pixel.
fn paintBand(d:f32,halfWidth:f32,foot:f32)->f32 {
  return min(saturate((halfWidth-abs(d))/foot+.5),2.*halfWidth/foot);
}
@diagnostic(off, derivative_uniformity)
fn asphalt(base:vec3f,p:vec3f,uv:vec2f,film:vec2f,road:vec4f,rough:ptr<function,f32>,filmInfo:ptr<function,vec3f>)->vec3f {
  let x=road.x;let ax=abs(x);let s=uv.y*14.;
  let foot=max(fwidth(vec2f(x,s)),vec2f(.001));
  let fw=max(.0001,length(fwidth(p.xz)));
  let detail=1.-smoothstep(.04,.2,fw);
  let age=roadPave(p.xz/31.+5.);
  let city=scene.roadInfo.y>.5;
  let mixTone=.94+.35*(roadPave(p.xz/8.)-.5)-.19*smoothstep(.58,.72,age);
  var c=base*mixTone;
  var seal=0.;
  var rubber=0.;
  var enamel=0.;
  var polish=0.;
  if(road.z>.5){
    let drift=roadPave(p.xz/5.7)-.5;
    let course=x/4.+.009*drift;
    let joint=abs(fract(course+.5)-.5)*4.;
    // One read for the polished groove, heavy braking and previous
    // resurfacing. Thin stripes remain filtered across the road.
    let coverage=textureSampleLevel(groundDistance,skyClamp,vec2f(uv.x,s/max(1.,scene.roadInfo.x)),0.);
    let roll=roadPave(vec2f(x*3.,s*.21))-.5;
    let close=1.-smoothstep(.022,.09,foot.x);
    let path=x-road.y;
    let stress=road.w;
    let distanceToLine=abs(path+drift*.74);
    let lane=(roadPave(vec2f(14.*x+drift,.85*s)+11.)-.5)*close;
    rubber=coverage.r;
    polish=2.*coverage.b-1.+.25*lane;
    c*=2.*coverage.g*(1.+.185*lane+.17*(smoothstep(.18,.8,age)-.5));
    c*=1.-.58*rubber-.26*coverage.a+.09*roll;
    // Rollers leave larger bands in the stone than the rubber in the
    // wheel paths. Fade each scale as it falls below the pixel width.
    if(film.x<1. && detail>0.){
      let coarse=roadPave(p.xz*3.7)-.5;
      let grain=roadPave(vec2f(x*18.,s*14.)+drift)-.5;
      let mark=abs(abs(path+.13*drift)-.79);
      let wear=1.-smoothstep(.095,.29+foot.x,mark);
      let tracks=wear*(.085+.13*stress+.105*lane);
      let aggregate=.33*coarse+(.73*grain+.28*lane)*close;
      c*=1.+(1.-film.x)*detail*(aggregate-tracks+.16*roll);
      polish+=.21*wear*detail;
    }
    let ragged=.012*lane+.01*roll;
    seal=.66*paintBand(joint+ragged,.017,foot.x)*(.24+age);
    let bond=(1.-smoothstep(.03,.19,joint+ragged))*(.5+roll);
    c*=1.-.23*bond*detail;
    if(city){
      let bay=s/93.+.19*floor(x*.25);
      let cut=paintBand((fract(bay+.5)-.5)*93.,.046,foot.y);
      seal=max(seal,.75*cut);
    }
    let pickup=smoothstep(1.55,3.25,distanceToLine)*smoothstep(3.8,6.2,ax);
    if(pickup*stress>.01 && fw<.13){
      let particles=vec2f(x*14.,s*11.);
      let h=roadHash(floor(particles));
      let q=fract(particles)-.5+.32*(fract(h*vec2f(41.,73.))-.5);
      let crumb=1.-smoothstep(.010,.081,dot(q,q));
      c*=1.-.87*pickup*stress*step(.81-.52*roll,h)*crumb*(1.-smoothstep(.032,.103,fw));
    }
    let cell=floor(s/23.);let h=roadHash(vec2f(cell,3.1));
    if(h<.32){
      let x0=-8.+13.*roadHash(vec2f(cell,5.7));let x1=x0+2.5+5.*roadHash(vec2f(cell,8.3));
      let s0=cell*23.+4.*roadHash(vec2f(cell,1.9));let s1=s0+5.+13.*roadHash(vec2f(cell,2.6));
      let e=min(min(x-x0,x1-x),min(s-s0,s1-s));
      if(e>-.02){
        let extent=smoothstep(-.02,.06,e);
        c*=mix(1.,select(1.16,.60,h<.16)*(.93+.14*roadPave(p.xz/1.7+h*40.)),extent);
        polish+=extent*select(-.13,.26,h<.16);
      }
      seal=max(seal,.7*paintBand(e,.035,fw));
    }
    let skid=roadHash(vec2f(floor(s/41.),7.7));
    if(skid<.42 && stress>.06){
      let sx=road.y+(roadHash(vec2f(floor(s/41.),4.4))-.5)*2.4+(roadPave(vec2f(s/30.,skid*50.))-.5)*1.4;
      let d=abs(abs(x-sx)-.8);let t=fract(s/41.);
      let lock=paintBand(d,.16,foot.x)*smoothstep(.05,.2,t)*(1.-smoothstep(.45+.4*skid,.9,t))*(.5+.5*roadPave(vec2f(x*3.,s)))*smoothstep(.06,.86,stress);
      c*=1.-.38*lock;
      rubber=max(rubber,lock);
    }
    if(ax>6.3){
      let dirt=roadPave(p.xz/1.3+2.);
      c*=1.-.36*smoothstep(6.3,7.8,ax)*dirt;
      let margin=8.-ax;
      // A narrow bead closes the joint against concrete. On open verges
      // the last hand-worked strip instead has a dusty, irregular edge.
      let verge=select(1.-smoothstep(1.,1.25,road.z),0.,city);
      let lip=paintBand(margin-.016,.016,foot.x);
      seal=max(seal,(1.-verge)*lip*(.52+.38*dirt));
      let crumbs=roadPave(vec2f(x*23.,s*17.));
      let loose=verge*(1.-smoothstep(.02,.23,margin-.17*lane-.14*dirt-.26*(crumbs-.5)));
      c*=1.+vec3f(.43,.29,.11)*loose;
      c*=1.-.64*smoothstep(.73,.93,crumbs)*detail*smoothstep(6.3,7.7,ax);
      polish-=loose*.45;
    }
    if(city){
      c*=1.-smoothstep(6.8,7.9,ax)*(.14+.24*age);
      if(detail>0. && ax>7.5){
        let drain=abs(fract(s/24.+.19*sign(x))-.5)*24.;
        let grate=(1.-smoothstep(.52,.56+fw,drain))*(1.-smoothstep(.10,.12+fw,abs(7.85-ax)));
        let slot=mix(.58,paintBand((fract(s*12.)-.5)/12.,.024,foot.y),1.-smoothstep(.015,.07,foot.y));
        c*=1.-grate*(.31+.57*slot)*detail;
        polish+=grate*(.45-.8*slot)*detail;
      }
      if(detail>0. && abs(ax-4.9)<.6){
        let q=vec2f(ax-4.9,fract((s+sign(x)*17.)/86.)*86.-43.);
        if(dot(q,q)<.36){
          // Cast iron frame, two lifting slots and raised diagonal ribs.
          let r=length(q);
          let lid=paintBand(r,.36,fw)*detail;
          let rim=paintBand(r-.31,.016,fw);
          let slot=paintBand(abs(q.x)-.21,.024,foot.x)*paintBand(q.y,.046,foot.y);
          let diamond=fract(vec2f(q.x+q.y,q.x-q.y)*11.)-.5;
          let rib=paintBand(min(abs(diamond.x),abs(diamond.y)),.09,11.*fw)
                     *(1.-smoothstep(.009,.037,fw))*step(r,.28);
          let iron=vec3f(.071,.076,.081)*(.74+age+.38*rib)*(1.-.81*max(slot,rim));
          c=mix(c,iron,lid);
          polish+=lid*(.42+.3*rib);
          seal=max(seal,rim*.5*detail);
        }
      }
    }
    if(scene.roadInfo.z>.5){
      var paint=paintBand(x,.075,foot.x)*paintBand((fract((s+3.)/9.)-.5)*9.,1.5,foot.y);
      var closest=vec4f(1e5);
      for(var k=0;k<3;k++){closest=min(closest,abs(s-scene.zebra[k]));}
      let stripe=min(min(closest.x,closest.y),min(closest.z,closest.w));
      // Side streets are ten metres wide. Keep crossing paint, stop
      // bars and resurfacing joints on the same block as the openings.
      let bars=(fract(x/1.1-.25)-.5)*1.1;
      let crossing=paintBand(stripe,1.5,foot.y)*step(ax,7.)*paintBand(bars,.275,foot.x);
      let stop=paintBand(stripe-5.7,.205,foot.y)*paintBand(x,6.94,foot.x);
      let laneMark=paintBand(ax-3.65,.079,foot.x);
      let dash=paintBand((fract((s+2.)/10.)-.5)*10.,1.61,foot.y);
      let solid=1.-smoothstep(8.,29.,stripe);
      let broken=laneMark*mix(dash,1.,solid);
      let edge=paintBand(stripe-6.35,.055,foot.y);
      c*=1.-.19*paintBand(stripe,6.35,foot.y)-.32*edge;
      polish+=.16*edge;
      paint=max(max(paint,.73*broken)*smoothstep(5.,6.,stripe),max(stop,crossing));
      if(paint>0.){
        let wear=(.35+.59*roadPave(p.xz/3.1+11.))*(1.-.89*rubber);
        let chips=smoothstep(.54,.79,roadPave(p.xz*22.))*detail;
        enamel=paint*wear*(1.-.74*chips);
        c=mix(c,vec3f(.86,.85,.8),enamel);
      }
    }
  }else if(city){c*=vec3f(.84,.84,.82)*(.83+.31*age);}
  let crack=abs(roadPave(p.xz/2.3+17.)-.5);
  let metres=crack*fw/max(.00001,length(vec2f(dpdx(crack),dpdy(crack))));
  if(detail>0. && metres<.012+1.5*fw){
    seal=max(seal,(1.-smoothstep(.012,.012+1.5*fw,metres))*smoothstep(.6,.7,roadPave(p.xz/19.+2.))*detail);
  }
  c*=1.-.5*seal;
  // Starting slots, wheelspin and worn guide paint follow actual lap distance.
  let start=scene.roadInfo.x-s;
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
    rubber=max(rubber,launch);
    let edges=saturate((.06-abs(vec2f(abs(dx)-1.34,fwd-2.53)))/foot+.5)*min(vec2f(1.),.12/foot);
    let box=max(edges.x*step(-2.25,fwd)*step(fwd,2.53),edges.y*step(abs(dx),1.4));
    let guide=saturate((.06-abs(fwd-1.9))/foot.y+.5)*min(1.,.12/foot.y)*step(1.46,abs(dx))*step(abs(dx),2.25);
    let stripe=1.-smoothstep(.15,.15+foot.y,abs(start-.2));
    let wear=.96-.36*rubber-.14*streak;
    c=mix(c,vec3f(.68,.65,.59),max(box,stripe)*wear);
    c=mix(c,vec3f(.95,.53,.035),guide*wear);
    enamel=max(enamel,max(max(box,stripe),guide)*wear);
  }
  // The same road features shape the sun lobe in the dry and the lamp
  // streaks in rain. Water takes over the specular response as it deepens.
  *filmInfo=vec3f(mixTone+.69*polish+.10*rubber+.3*seal+.16*enamel,detail,fw);
  if(film.x<1.){
    // A rubbered lane can pick up the sky, while retaining a
    // broader highlight than standing water or fresh road paint.
    let stone=clamp(*rough-.099*rubber-.18*seal-.18*polish+.13*(mixTone-1.),.595,1.);
    *rough=mix(stone,.47,enamel);
  }
  if(wetRoad()){
    // Asphalt absorbs light under water. Paint and repair seams keep
    // reflecting the diffuse light that reaches the stone.
    let laid=max(enamel,seal);
    let under=mix(1.,.49,sqrt(film.x))*mix(1.,.49,film.y);
    c*=mix(under,mix(1.,.78,film.x),saturate(laid));
  }
  return c;
}`;


// One 4 MiB upload-free render per device. No cloud camera, CPU pixels
// or readback. Bilinear reconstruction matches the original noise atlas.
async function bakeNativeRoad(device,module) {
  const format='r8unorm';
  const view=device.createTexture({size:[2048,2048],format,
    usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.TEXTURE_BINDING}).createView();
  const pipeline=await device.createRenderPipelineAsync({layout:'auto',
    vertex:{module,entryPoint:'full'},fragment:{module,entryPoint:'roadAtlas',targets:[{format}]}});
  const encoder=device.createCommandEncoder();
  const pass=encoder.beginRenderPass({colorAttachments:[{view,loadOp:'clear',storeOp:'store'}]});
  pass.setPipeline(pipeline);pass.draw(3);pass.end();
  device.queue.submit([encoder.finish()]);
  return view;
}

// Store the coarse finish once per circuit. The fine aggregate, paint,
// cracks, standing water, tyre flecks and traffic stay in the live pass.
async function createCourseWear(device,module,paving,sampler) {
  const format='rgba8unorm';
  const [pipe,base]=await Promise.all([device.createRenderPipelineAsync({layout:'auto',vertex:{module,entryPoint:'full'},
    fragment:{module,entryPoint:'courseWear',targets:[{format}]}}),paving]);
  let course,atlas,view;
  return T=>{
    if(!T || !T.VT)return base;
    if(course===T)return view;
    const n=T.M,height=Math.min(8*n,device.limits.maxTextureDimension2D);
    const profile=new Float32Array(4*(n+1));
    const speed=T.dryLap??T.VT;
    profile.set([T.len,n,height,+(T.venue==='city')]);
    for(let i=0;i<n;i++){
      const v=speed[i],b=(v*v-speed[(i+1)%n]**2)/(2*T.LS[i]);
      const turn=v*v*T.LK[i];
      profile.set([T.LO[i],smooth(3,35,Math.max(0,b)+.68*Math.abs(turn)),smooth(8,38,b),clamp(turn/31,-1,1)],4*(i+1));
    }
    const stations=device.createBuffer({size:profile.byteLength,usage:GPUBufferUsage.STORAGE,mappedAtCreation:true});
    new Float32Array(stations.getMappedRange()).set(profile);
    stations.unmap();
    const group=device.createBindGroup({layout:pipe.getBindGroupLayout(0),entries:[
      {binding:8,resource:base},{binding:9,resource:sampler},{binding:25,resource:{buffer:stations}}
    ]});
    atlas?.destroy();
    atlas=device.createTexture({size:[512,height],format,usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.RENDER_ATTACHMENT});
    view=atlas.createView();
    const encoder=device.createCommandEncoder();
    const pass=encoder.beginRenderPass({colorAttachments:[{view,loadOp:'clear',storeOp:'store'}]});
    pass.setPipeline(pipe);pass.setBindGroup(0,group);pass.draw(3);pass.end();
    device.queue.submit([encoder.finish()]);
    stations.destroy();
    course=T;
    return view;
  };
}

// Water in the grooves scatters a reflection before rain fills the tread
// paths again. The 16 original drainage lanes keep the long-term depth.
// Use the recorded axles for the short-lived disturbance inside each lane.
function tyrePassages(maxRows){
  const scale=8, pixels=scale*W, stride=WX.lanes+pixels;
  let film,base,version,shown,source,circuit,texture;
  const x=REC_KEYS.indexOf('x'), z=REC_KEYS.indexOf('z'), h=REC_KEYS.indexOf('h');
  const idx=REC_KEYS.indexOf('idx'),vx=REC_KEYS.indexOf('vx');
  const recent=new WeakMap();
  // Project onto the same pair of road cross-sections as locate(). The
  // station number stays on the car's own deck, including at a bridge.
  function axles(T,f){
    let uv=recent.get(f);
    if(uv)return uv;
    const a=f.d;
    uv=new Float32Array(a.length/REC.K*8);
    for(let k=0,j=0;k<a.length;k+=REC.K){
      const c=Math.cos(a[k+h]),s=Math.sin(a[k+h]),i=a[k+idx];
      for(let w=0;w<4;w++){
        const along=w<2?CARDIM.front:CARDIM.rear;
        const side=(w<2?CARDIM.trackF:CARDIM.trackR)*(w&1?1:-1);
        const X=a[k+x]+along*c-side*s,Z=a[k+z]+along*s+side*c;
        const q=(X-T.X[i])*T.TX[i]+(Z-T.Z[i])*T.TZ[i];
        const dir=q<0?-1:1, l=(i+dir+T.M)%T.M;
        const r=(X-T.X[l])*T.TX[l]+(Z-T.Z[l])*T.TZ[l];
        const u=clamp(q/(q-r||1),0,1);
        const dx=X-lerp(T.X[i],T.X[l],u),dz=Z-lerp(T.Z[i],T.Z[l],u);
        const nx=lerp(T.NX[i],T.NX[l],u),nz=lerp(T.NZ[i],T.NZ[l],u);
        uv[j++]=(dx*nx+dz*nz)/(nx*nx+nz*nz);
        uv[j++]=(i+u*dir)/T.M;
      }
    }
    recent.set(f,uv);
    return uv;
  }
  function sweep(T,a,b,age,rows){
    const start=axles(T,a),end=axles(T,b);
    for(let j=0;j<start.length;j+=2){
      const id=j>>3;
      if(b.cuts&(1<<id))continue;
      const speed=Math.abs(b.d[id*REC.K+vx]);
      const load=Math.min(1,speed/22)*age;
      if(load<.02)continue;
      const from=start[j+1],delta=end[j+1]-from;
      const to=from+delta-Math.round(delta);
      const u=start[j],du=end[j]-u;
      if((to-from)**2*T.len**2+du**2>(speed*(b.t-a.t)*1.7+1)**2)continue;
      const half=(j&4?CARDIM.tyreR:CARDIM.tyreF)*scale*.5;
      const y0=rows*from,y1=rows*to;
      for(let y=Math.ceil(Math.min(y0,y1));y<Math.max(y0,y1);y++){
        const offset=((y+rows)%rows)*stride+WX.lanes;
        const centre=(u+du*(y-y0)/(y1-y0)+W*.5)*scale-.5;
        for(let i=Math.max(0,Math.ceil(centre-half-2));i<=Math.min(pixels-1,centre+half+2);i++){
          const edge=Math.abs(i-centre)-half;
          const pressure=Math.min(1,Math.max(0,.5-edge));
          const lip=Math.max(0,1-Math.abs(edge-.95));
          const value=load*(125*pressure-48*lip);
          const old=film[offset+i]-128;
          if(value>0?value>old:(old<=0 && value<old))film[offset+i]=128+value;
        }
      }
    }
  }
  return (T,water)=>{
    if(!water || !T || !T.wx?.W || water.image.height!==T.M)return null;
    const F=REC.f, end=replay?.i??F.length-1;
    const here=race && F[end];
    if(source!==water || T!==circuit){
      texture?.dispose();
      const rows=Math.min(maxRows,T.M*4);
      film=new Uint8Array(stride*rows);
      base=new Uint8Array(film.length).fill(128);
      texture=new THREE.DataTexture(film,stride,rows,THREE.RedFormat,THREE.UnsignedByteType);
      source=water;circuit=T;
      version=-1;
    }else if(shown===here && version===water.version)return texture;
    const {height:rows}=texture.image;
    if(version!==water.version){
      const d=water.image.data;
      for(let j=0;j<rows;j++){
        const v=j*T.M/rows,k=Math.floor(v),u=v-k;
        const a=WX.lanes*k,b=(a+WX.lanes)%d.length;
        for(let i=0;i<WX.lanes;i++)base[j*stride+i]=Math.round(lerp(d[a+i],d[b+i],u));
      }
      version=water.version;
    }
    film.set(base);
    if(here){
      const seconds=1.9;
      for(let i=end;i>=1;i--){
        const age=(here.t-F[i].t)/seconds;
        if(age>=1)break;
        sweep(T,F[i-1],F[i],(1-age)**2,rows);
      }
    }
    shown=here;
    texture.needsUpdate=true;
    return texture;
  };
}

