// Millimetres in a stationary wheel frame. Positive lock drops the right hand.
function driverArms(T,wheel) {
  const V=T.Vector3, Q=T.Quaternion, X=new V(1,0,0), Y=new V(0,1,0)
  const {sin,cos,sqrt,PI}=Math, rad=PI/180, N=40
  const clamp=t=>Math.max(0,Math.min(1,t))
  const ease=t=>(t=clamp(t),t*t*(3-2*t))
  // Project the seat pad into the stationary column frame. The arm
  // inspection scene uses an unmounted wheel.
  const seatAngle=.49-(wheel.rotation.z || -.1943)
  const seatX=cos(seatAngle), seatY=sin(seatAngle)
  const seatOffset=(735-177)*cos(.49)+(645-481)*sin(.49)+39.5
  const upper=286, lower=252
  // Elbow and shoulder centres in mm, every 10 degrees. Mirrored
  // for the opposite lock. The elbow sets the plane of the arm.
  const guides=[
    [-240.8752,-19.5128,58.7666,-382.8616,-239.0242,174.7814],
    [-239.2696,-25.0029,59.2911,-384.9289,-243.8731,171.9087],
    [-235.9561,-30.5853,61.801,-387.9516,-248.4646,167.7599],
    [-231.069,-30.7558,71.0085,-391.419,-250.6197,164.0481],
    [-231.0244,-27.5751,80.5881,-396.7997,-252.5444,163.0923],
    [-235.4764,-30.5049,88.6926,-407.7215,-259.8069,165.8503],
    [-231.7535,-47.9363,95.5674,-424.4131,-262.2675,166.3638],
    [-224.1511,-66.0473,97.9383,-438.6623,-253.8986,164.6331],
    [-212.9555,-84.9218,100.5025,-448.2475,-240.0273,162.4512],
    [-198.0002,-105.9907,104.9361,-452.6006,-224.3917,160.7867],
    [-182.4705,-128.7084,109.2877,-452.2724,-209.3718,158.5493],
    [-169.5127,-151.6205,114.5652,-448.6998,-197.1034,156.383],
    [-160.4779,-174.6481,120.6054,-444.1908,-188.4149,155.005],
    [-156.0056,-197.815,126.3347,-440.9659,-182.9395,155.0175],
    [-156.2428,-220.6994,129.4891,-440.8883,-179.9013,156.7286],
    [-160.4991,-242.5221,127.384,-445.3673,-180.0804,159.7018],
    [-167.7406,-262.3339,119.7907,-454.788,-184.6006,163.4824],
    [-177.8786,-277.5225,111.4341,-467.7939,-192.4466,166.4075],
    [-189.1575,-287.9666,110.466,-478.387,-196.8335,167.6111],
    [-202.0826,-291.1935,120.0882,-486.6734,-196.1011,167.9527],
    [-215.4126,-287.6268,131.7232,-497.4445,-199.9513,167.1887],
    [-229.3291,-273.1241,135.2368,-514.3841,-206.0334,167.1534],
    [-243.2241,-246.4739,125.7195,-537.3504,-214.0451,169.1289],
    [-256.2832,-215.6668,109.97,-558.7872,-222.8674,172.391],
    [-267.2935,-193.3574,99.485,-567.8755,-233.1576,175.3423],
    [-274.2001,-168.0634,97.3117,-558.9584,-248.2688,177.1058],
    [-273.3628,-134.6412,99.3461,-529.3336,-261.619,177.1848],
    [-266.2852,-105.1273,97.5749,-493.039,-264.6777,175.4227],
    [-255.0512,-86.589,93.4857,-467.8775,-260.6395,172.5078],
    [-240.752,-77.7516,90.7573,-452.7632,-254.9631,169.1873],
    [-226.0941,-75.772,88.2153,-442.8939,-248.3613,165.9798],
    [-212.5597,-76.4928,84.5345,-435.6181,-240.7605,163.2726],
    [-200.5986,-76.8268,79.736,-429.8649,-233.4329,162.4567],
    [-189.8817,-84.8239,70.1503,-430.063,-227.2466,162.0905],
    [-180.4218,-95.819,55.8907,-429.1541,-223.2675,163.616],
    [-172.3027,-106.5742,39.8749,-423.045,-221.0186,167.7834],
    [-165.3712,-115.6067,24.6568,-411.9283,-219.1688,170.5082]
  ]
  function guide(a,j){
    const u=18+a/10, i=Math.floor(u), t=u-i
    const k=d=>guides[Math.min(36,Math.max(0,i+d))][j]
    const p=k(0), q=k(1), m=(q-k(-1))/2, n=(k(2)-p)/2
    return p+(m+((3*(q-p)-2*m-n)+(m+n+2*(p-q))*t)*t)*t
  }
  function solve(arm,angle,brake,bump){
    const {side:s,elbow:E,shoulder:S,wrist:W}=arm
    const g=j=>guide(angle*s/rad,j)
    // The wheel carries the hand. Its scanned wrist socket is the
    // endpoint for the forearm, even when the driver crosses arms.
    const m=s<0?fittedHand.left.mount:fittedHand.mount
    W.set(m[0],m[1],s*m[2]).multiplyScalar(1000).applyAxisAngle(X,angle)
    S.set(g(3),g(4)+bump*4,s*g(5))
    // Intersect the two fixed-length bone spheres. The elbow can
    // swing in this circle without moving either attachment.
    const span=upper+lower-2
    const reach=W.x-sqrt(span*span-(S.y-W.y)**2-(S.z-W.z)**2)
    const room=S.x-reach
    S.x=reach+(room>8?room:room> -8?(room+8)**2/32:0)
    const line=W.clone().sub(S)
    const distance=line.length()
    line.normalize()
    const along=(upper*upper-lower*lower+distance*distance)/(2*distance)
    const radius=sqrt(Math.max(0,upper*upper-along*along))
    E.set(g(0),g(1)+brake*4+bump*3,s*(g(2)+brake*2)).sub(S)
    E.addScaledVector(line,-E.dot(line)).setLength(radius).addScaledVector(line,along).add(S)
    const h=new V(m[3],m[4],m[5]*s).applyAxisAngle(X,angle)
    const f=W.clone().sub(E).normalize(),u=E.clone().sub(S).normalize()
    const twist=angle*.55+rad*(s*3+bump*3)
    const cuffTwist=angle+rad*s*3
    arm.flex=u.angleTo(f)/rad
    arm.axis={u,f,h,cuffTwist,twist}
  }
  // Distance from the wrist, half-depth and half-width. Fold returns are
  // separate samples so the cuff lip and its shadow survive a silhouette.
  const profile=[
    [-16,31,22],[-14,34,26],[-12,36,28],[-10,37,29],[-7,37,29],[-4,36,29],
    [0,39,31],[4,40,32],[8,40,32],[11,39,31],[14,37,30],[16,36,29],
    [20,37,30],[25,37,31],[29,36,31],[33,35,30],[36,34,30],
    [40,36,31],[43,37,32],[45,35,30],[47,32,27],[50,33,28],
    [54,36,31],[58,37,32],[63,35,30],[67,34,29],[72,36,31],
    [79,38,32],[85,38,32],[94,37,32],[110,38,33],[128,41,35],
    [149,43,36],[166,44,36],[182,44,36],[198,43,35],[215,41,34],
    [232,39,33],[252,38,33],[273,39,34],[295,42,36],[317,43,36],
    [344,45,37],[375,46,38],[408,46,39],[436,45,39],[466,43,38],
    [496,42,37],[524,41,36],[538,39,35],[550,36,33],[561,29,28],[568,17,17],[571,0,0]
  ]
  const rings=[]
  for(let i=1;i<profile.length;i++){
    const prev=profile[i-1], next=profile[i], steps=Math.ceil((next[0]-prev[0])/7)
    for(let k=0;k<steps;k++)rings.push(prev.map((p,j)=>p+(next[j]-p)*k/steps))
  }
  rings.push(profile.at(-1))
  // Bake the cuff ribbing, piping and elbow patch once. Both renderers
  // sample the same filtered cloth map. The right margin holds plain twill.
  // The gathered cuff stretches across more screen pixels per mm
  // than the straight sleeve. Reserve four rows per original row
  // between the turned edge and the end of the ribbing.
  const cuffStart=-10, cuffLength=50, extraRows=3, atlasSpan=600+extraRows*cuffLength
  function textile(){
    const w=768,h=1920,span=w*.75,data=new Uint8Array(w*h*4)
    let seed=19
    for(let j=0;j<h;j++)for(let i=0;i<w;i++){
      const x=((i+.5)/span-.5)*62*PI, row=(j+.5)*atlasSpan/h-24
      const y=row-extraRows*Math.min(cuffLength,Math.max(0,(row-cuffStart)/(1+extraRows)))
      const panel=Math.abs(y-264)/65+.26*cos(x/16)
      const rib=y<45
      const thread=sin(x*3.2)>0
      let seam=0,dye=1,knit=0
      if(i<span){
        if(rib){
          // Paired legs of each knitted loop lean in opposite directions.
          // Small changes in stitch spacing keep adjacent rows out of phase.
          const course=5.3*y+.74*sin(.33*x+.23*y)+.32*cos(.68*x-.52*y)
          const wale=2.72*x+.46*sin(.65*y+.12*x)+.45*cos(.34*x-.53*y)
          const loop=cos(2*wale-1.55*sin(course)+.22*sin(.47*x))
          knit=.15*cos(wale)+.08*loop
          dye*=.86+.153*cos(wale)+.134*loop+.13*cos(course)
          const rim=y-9.1+.65*sin(3*x/31)+.17*cos(.42*x)
          // The elastic rolls over the gathered knit. Its underside
          // gets less light than the rounded crown facing the glove.
          const crown=ease(1-Math.abs(rim+3.4)/3.9)
          const hollow=ease(1-Math.abs(rim)/3.1)
          const curl=ease(1-Math.abs(y+1+.7*sin(.17*x))/9)
          dye*=1+.19*crown-.765*hollow+curl*(.16*cos(2.83*x+.61*sin(y))+.12*cos(1.77*y+.65*sin(x))-.23)
          knit+=.18*crown-.13*hollow
          const ridge=y-16.32+1.63*sin(3*x/31)+.22*cos(x*.54)
          const settle=sin(.33*x+.21*y)*sin(.52*x-.07*y)
          dye*=1+.13*settle-.68*ease(1-Math.abs(y-6+.9*sin(3*x/31))/1.5)
          const returnLip=ease(1-Math.abs(ridge-2.3)/2.2)
          const crease=ease(1-Math.abs(ridge)/2.15)
          dye*=1-.86*crease+.15*returnLip
          knit+=.14*returnLip-.09*crease
          const pleat=y-24+3.8*sin(x/31)+2*cos(x/31)+.47*sin(.33*x)
          const ribFold=ease(1-Math.abs(pleat+2.3)/3.1)-1.3*ease(1-Math.abs(pleat)/3.7)
          dye*=1+.46*ribFold*ease((x+34)/17)*(.65+.35*sin(.15*x+.8))
          knit+=.11*ribFold
          const valley=y-32+3.5*sin(x/31)-1.7*sin(3*x/31)
          dye*=.61+.39*ease(Math.abs(valley)/4.1)
        }
        if(thread&&Math.abs(Math.abs(y-7)-24)<.6)dye*=.5
        if(panel<.97)dye*=.41+.044*cos(4.6*y+.92*sin(x*.32+.38*y)+.8*cos(.2*x-.6*y))
        const cap=y-457-17*cos(x/31+.5)
        if(Math.abs(cap)<1.55)dye*=.54
        if(cap>1.5&&cap<2.6&&thread)dye*=.67
        if(y>80&&cap<0){
          const join=x-26+7*ease((y-80)/92)-12*ease((y-180)/105)
          if(Math.abs(join)<1.25)dye*=.72
          if(Math.abs(join-2)<.46&&sin(y*2.8)>.05)dye*=.62
          if(Math.abs(join+.7)<.39&&sin(y*2.8)>.1)dye*=1.72
        }
        if(thread&&Math.abs(panel-1.03)<.015)dye*=.45
        // The facing turns under the sleeve at the elastic.
        if(y>36&&y<80&&Math.abs(x-26)<1.25)seam=.82
        const welt=y-43+.43*sin(x*.31)
        if(Math.abs(welt+2)<.48&&thread)dye*=.63
        // The elbow patch covers the end of the piping and its stitching.
        const pipe=x+14-2*ease((y-12)/26)-1.4*ease((y-15)/6)+.9*ease((y-22)/8)+.16*sin(y*.35)+6*ease((y-35)/35)
        if(y>10&&y<264&&panel>=.97)seam=Math.max(seam,.97*ease((1.55-Math.abs(pipe))/.64))
        if(Math.abs(panel-.97)<.025)dye*=.56
        if(y>43&&y<47)dye*=.91
        if(Math.abs(y-41)<.72&&thread)dye*=.71
        if(y>18&&y<264&&panel>=.97&&Math.abs(Math.abs(pipe)-2.3)<.32&&sin(y*3.1)>0)dye*=.73
      }
      seed=(Math.imul(seed,1664525)+1013904223)>>>0
      // Two yarns pass over, one under. Stagger the next row by one
      // yarn. Filter the twill and the irregular fibre density together.
      const grain=seed/4294967296-.5
      // Let the warp and weft drift slightly under tension instead of
      // repeating on the same three pixels around the entire sleeve.
      const tension=sin(x*.37+y*.24)+.7*cos(y*.54-x*.11)
      const twill=cos((i+j)*2*PI/3+1.3*tension+(rib?0:.82*sin(x*.8-y*.65)+grain))
      // Alpha stores relief over a 0.32 mm range. Dye and the colour
      // of the piping don't determine how far a thread sticks out.
      const relief=rib?knit:(.055+.013*tension)*twill+.023*grain
      const weave=rib ? .46*grain+.095*twill : .54*grain+.08*twill
      const light=255*clamp(dye*(.83+weave*(1-.66*seam)))
      const a=(j*w+i)*4
      // Woven tab sewn between the two elastic rows. Repeat the
      // split chevrons from the glove in dark thread on gold.
      if(Math.abs(x-6)<7 && Math.abs(y-12.1)<5){
        const u=x-6,v=y-11.9+.16*u
        const edge=Math.max(Math.abs(u)-5,Math.abs(v)-2.9)
        if(edge<.5){
          const mark=v-.44*Math.abs(u)
          const stitch=Math.abs(edge+.44)<.19 && sin(4*(u+v))>0
          const dark=edge>0 || stitch || (Math.abs(u)<3.1 && Math.abs(Math.abs(mark+.68)-.8)<.45)
          data[a]=light*(dark?.09:1)
          data[a+1]=light*(dark?.055:.69)
          data[a+2]=light*(dark?.035:.042)
          data[a+3]=stitch?230:184
          continue
        }
      }
      const ink=i>=span?1:seam
      const scarlet=rib ? .6:.69
      data[a]=light*(scarlet+(1-scarlet)*ink)
      data[a+1]=light*(ink+(1-ink)*(rib ? .009:.026))
      data[a+2]=light*(ink+(1-ink)*(rib ? .015:.04))
      data[a+3]=255*(.37+relief+.34*seam)
    }
    const map=new T.DataTexture(data,w,h)
    map.anisotropy=4
    map.generateMipmaps=true
    map.minFilter=T.LinearMipmapLinearFilter
    map.magFilter=T.LinearFilter
    map.needsUpdate=true
    const suit=new T.MeshPhysicalMaterial({map,bumpMap:map,bumpScale:.00032,vertexColors:true,roughness:.85,
      sheen:1,sheenColor:new T.Color(.14,.009,.014),sheenRoughness:.8})
    suit.userData.suit=true
    suit.onBeforeCompile=shader=>{
      // Keep the surface derivatives in metres, as in the WebGPU pass.
      shader.fragmentShader=shader.fragmentShader.replace('#include <bumpmap_pars_fragment>',`
        uniform sampler2D bumpMap;
        uniform float bumpScale;
        vec2 dHdxy_fwd(){
          float height=texture2D(bumpMap,vBumpMapUv).a*bumpScale;
          return vec2(dFdx(height),dFdy(height));
        }
        vec3 perturbNormalArb(vec3 p,vec3 n,vec2 dh,float face){
          vec3 u=cross(dFdy(p),n),w=cross(n,dFdx(p));
          float det=dot(dFdx(p),u)*face;
          vec3 grad=(u*dh.x+w*dh.y)*sign(det)/max(1.e-9,abs(det));
          return normalize(n-grad/(1.+length(grad)));
        }`)
    }
    return suit
  }
  const mat=textile()
  function make(side){
    const id=side<0?'L':'R'
    const arm={side,wrist:new V(),elbow:new V(),shoulder:new V()}
    const geo=new T.BufferGeometry(), idx=[], uv=[], colors=[]
    const pos=new T.BufferAttribute(new Float32Array(rings.length*(N+1)*3),3)
    for(let i=0;i<rings.length;i++)for(let j=0;j<=N;j++){
      const a=i*(N+1)+j,b=a+N+1,d=rings[i][0], t=2*PI*j/N-PI
      // Offset the ribbing with the diagonal pull of each cuff.
      const draw=side*(.9+1.4*sin(3*t))*ease((d-14)/6)*(1-ease((d-25)/12))
      uv.push((.5+t*side/(2*PI))*.75,(d+draw*(1+extraRows)+24+extraRows*Math.min(cuffLength,Math.max(0,d-cuffStart)))/atlasSpan)

      // Collar peaks catch sky light. The recessed fold stays dark
      // where the elastic turns under the gauntlet.
      const panel=d>90&&d<510&&cos(t+side*.7)<-.68
      const c=new T.Color(panel?0xbfbfbf:d<47?0xdedede:0xd2d2d2)
      const shade=d===-16 ? .13 : d===16 ? .54 : d===47 ? .33 :
        d===-14||d===36||d===-12||d===50||d===67 ? .64 :
        d===-10 ? .47 : d===-7 ? .69 : d===-4 ? .92 : d===11 ? .78 : d===4 ? .54 : d===20 ? .8 : d===14 ? .8 : d>200 ? .89 : 1
      colors.push(...c.multiplyScalar(shade).toArray())
      if(i&&j<N)idx.push(a-N-1,a,a+1,a-N-1,a+1,a-N)
    }
    geo.setIndex(idx)
    geo.setAttribute('position',pos.setUsage(T.DynamicDrawUsage))
    geo.setAttribute('normal',new T.BufferAttribute(new Float32Array(pos.count*3),3).setUsage(T.DynamicDrawUsage))
    geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    const mesh=arm.lower=arm.upper=new T.Mesh(geo,mat)
    mesh.name='Sleeve.'+id
    mesh.frustumCulled=false
    mesh.receiveShadow=true
    mesh.scale.setScalar(.001)
    wheel.add(mesh)
    // Expand sin(phase + load) once. Each pose supplies only the load angle.
    arm.folds=new Float32Array(pos.count*6)
    let k=0
    const tuckAt=(distance,width)=>{
      const x=distance/width
      return .34*Math.exp(-((x-1.7)**2))-Math.exp(-x*x)
    }
    // Outer cuff pattern in mm. Each row gives the distance from
    // the wrist, half width, radial allowance and lengthwise draw.
    const pattern=side<0 ? [
      [-4,7,.05,2.51],[4,7,.32,3.73],[9,6,-3.33,3.77],[14,6,2.33,4.24],
      [20,7,-3.98,1.48],[27,9,1.17,3.08],[36,12,.72,2.2]
    ] : [
      [-4,7,1.88,1.06],[4,7,-.26,.95],[9,6,-.79,1.12],[14,6,3.52,1.66],
      [20,7,-3,-2.2],[27,9,3.33,.01],[36,12,1.99,.06]
    ]
    for(const [d] of rings){
      let radius=0,draw=0
      if(d<48)for(const [offset,width,allowance,length] of pattern){
        const w=ease(1-Math.abs(d-offset)/width)
        radius+=allowance*w
        draw+=length*w
      }
      const gather=ease((d+16)/20)*(1-ease((d-62)/80)), elbow=Math.exp(-(((d-247)/49)**2))
      // The left and right cuffs sit at different angles after tightening.
      // The elastic gathers the back of the cuff into short darts.
      // Keep the palm side clear of the underlying glove.
      const roll=ease((d-4)/4)*(1-ease((d-9)/5))
      const elastic=ease((d+4)/11)*(1-ease((d-23)/19))
      const rim=ease((d+16)/6)*(1-ease((d-7)/9))
      const band=ease((d-4)/11)*(1-ease((d-22)/18))
      for(const [c,s,h,l] of angles){
        const bias=side*s
        const selvage=ease((bias+.03)/.84)*ease((c+.55)/.62)
        const dart=sin(12*s+side*2+.09*d+1.4*c)
        const lip=ease((c-.38)/.52)
        const piping=lip*(1.65*ease(1-Math.abs(d-5)/6)-.7*ease(1-Math.abs(d-11)/3))
        const returnEdge=ease((c-.67)/.3)*(1.2+.55*l)*ease(1-Math.abs(d-20)/5)
        const pinch=elastic*ease(c)*ease(bias+.8)*(4.2+1.55*dart)
        const bindingFold=3.7*tuckAt(d-3.5+1.65*h*side+.75*c,3.4)
          +3.6*tuckAt(d-15+2*side*h,4)+2.1*tuckAt(d-23+3*bias+2*c,3.6)
          +3.6*tuckAt(d-32+3.5*bias-1.7*side*h,3.8)
        const tuck=side<0 ? rim*(.45*h-.35*l)+.35*rim*ease(bias)+band*(.9*h+.45)+1.4*band*ease(bias)
                          : rim*(.41*h-.25*l)-.2*rim*ease(bias)-band*(.7*l+.95)
        const gatherEdge=band*(1.7*h+1.3*bias)+rim*(side<0?.85*l:1.1*h)
        const cuff=.24*d+2*s+side*h+.65*side*l
        // The sewn sleeve has spare length below the elbow. Two diagonal
        // tucks meet at the seam. Store the pleats in fabric coordinates
        // so they turn with the cloth and never slide around the arm.
        const excess=ease((d-80)/40)*(1-ease((d-478)/42))
        const upperFold=tuckAt(d-174+20*bias+10*c+6*l,7)
        const lowerFold=tuckAt(d-143-19*bias+8*c-6*l,8)
        const ripples=excess*(2.6*upperFold*ease(c+1.05)+4.3*lowerFold*ease(1.23-c)
          +3.4*tuckAt(d-111+19*c+7*bias,8)+3.4*tuckAt(d-340+22*bias-13*c,10)
          +2.9*tuckAt(d-379-21*c+6*l,10)*ease(1-bias)+3.3*tuckAt(d-422+17*bias,12)
          +2.8*tuckAt(d-458-14*c+16*bias,9))
        const crook=elbow*(3.6*tuckAt(d-215+22*bias+7*l,7)
          +4.1*tuckAt(d-239-12*c+10*h,7)+3.7*tuckAt(d-263+18*bias-6*l,7)
          +3.3*tuckAt(d-285-16*bias+4*h,7))
        // The sewn-in tucks shelter the yarn between their ridges.
        // Bake diffuse visibility once in the same coordinates as the folds.
        if(d>54){
          const p=k/6
          const tucks=ripples*(1-ease((d-148)/46)*ease((339-d)/44))+3*tuckAt(d-83+9*bias-9*h,7)
          const visible=geo.attributes.color.getX(p)*(.44+.56*ease(1+tucks/5))
          geo.attributes.color.setXYZ(p,visible,visible,visible)
        }
        // The muscle belly fills the outside of the forearm near the elbow.
        // Short folds radiate from the piping where the panels are
        // stitched together. They taper out before crossing the arm.
        const sewn=ease((d-96)/36)*ease((226-d)/40)*ease(c+.16)
        const outward=1.85*tuckAt(d-158+34*bias+5*h*side,6)*ease(.58-bias)
        const inward=1.4*tuckAt(d-148-27*bias+6*l,5.8)*ease(1.1+bias)
          +1.1*tuckAt(d-174-19*bias-7*h*side,6)
        const darts=sewn*(outward+inward)
        // Taking up fabric at a diagonal seam draws the yarn and
        // piping sideways. Keep this in the pattern as the arm turns.
        if(sewn){
          const st=geo.attributes.uv, j=k/6
          st.setX(j,st.getX(j)+.75*sewn*(outward-inward)*.78/(62*PI))
        }
        const taper=ease((d-110)/70)*(1-ease((d-193)/58))*(2.1*bias-1.7*l-.9)
          +ease((d-289)/75)*(1-ease((d-414)/64))*(2.4*c-1.7*bias-1.2)

        // Triceps behind the upper arm, with a narrower insertion
        // under the cap of the deltoid. Leave the inner arm flat.
        const triceps=ease((d-289)/80)*(1-ease((d-396)/69))*ease(.42-c)*ease(1+bias)
        const shoulder=ease((d-415)/93)*(1-ease((d-524)/43))*ease(.64+.8*bias+.54*c)
        const underarm=ease((d-361)/58)*(1-ease((d-449)/51))
        arm.folds.set([radius*selvage+piping+returnEdge+taper+darts-2.1*sewn+6.3*triceps+9*shoulder-3*underarm+(bindingFold*ease(c+.35)-pinch+tuck+roll*(2+.85*h)*ease(c+.25))*ease(1+bias)+gather*(1.25*l+.6*sin(5*h+s+d*.24)),
          gather*(1.55+.55*c)*sin(cuff),gather*(1.55+.55*c)*cos(cuff),
          ripples,crook,
          draw*selvage+gatherEdge*ease(1+bias)+gather*(1.7*h+2.6*s+1.2*l+1.6*side*c)+elbow*(4*s-2*l)],k)
        k+=6
      }
    }
    return arm
  }
  const angles=Array.from({length:N+1},(_,i)=>{
    const t=2*PI*i/N-PI
    return [cos(t),sin(t),sin(3*t),cos(2*t)]
  })
  // The common normal of the forearm axes gives the contact plane.
  // Compress only the sleeve fabric, leaving the cuff and elbow free.
  const normal=new V(),midpoint=new V()
  function skin(arm,brake,bump,contact,clothDrag){
    const sign=arm.side
    const offset=normal.dot(midpoint)
    const {folds,axis:{u,f,h,cuffTwist,twist},lower:mesh}=arm
    const W=arm.wrist,E=arm.elbow
    const geo=mesh.geometry,p=geo.attributes.position
    const center=new V(),axis=new V(),y=new V(),z=new V(),q=new Q(),r=new Q()
    // A tighter turn needs a longer stretch of fabric over the wrist.
    const bend=h.angleTo(f)
    const tight=ease((bend-1.13)/.3)
    // As the forearm rolls, align the fabric with it sooner. Leaving
    // the rings parallel to the hand cuts through the inside of the bend.
    const wrap=tight*ease((Math.abs(twist)-.34)/.095)
    const spread=96+72*ease((bend-.55)/.7)-48*wrap
    const turn=24+42*tight+6*wrap
    const half=Math.min(96,72*Math.tan(arm.flex*rad/2)+16)
    const start=E.clone().addScaledVector(f,half),end=E.clone().addScaledVector(u,-half)
    const load=brake*1.6+bump*2.2,sl=sin(load),cl=cos(load)
    let k=0
    for(const [d,ry,rz] of rings){
      const t=clamp((d-lower+half)/(2*half)), a=1-t
      // Carry the sleeve over the wrist with continuous tangents at
      // both ends. The glove seam remains in the hand frame.
      if(d<turn){
        const v=(d+16)/(turn+16), w=1-v
        center.copy(W).addScaledVector(h,16*w*w).addScaledVector(f,-turn*v*v)
      }
      else if(t===0)center.copy(W).addScaledVector(f,-d)
      else if(t===1)center.copy(E).addScaledVector(u,lower-d)
      else center.copy(start).multiplyScalar(a*a).addScaledVector(E,2*t*a).addScaledVector(end,t*t)
      const loose=1-ease(Math.abs(twist)/.65)
      const lap=ease((d+16)/34)*(1-ease((d-28)/78))*loose
      center.addScaledVector(f,16*lap).addScaledVector(h,-16*lap)
      // The cuff follows the hand through the full wheel angle. Only
      // the suit fabric transitions to the forearm frame.
      const cuff=1-ease((d+9-14*tight+21*wrap)/spread)
      axis.copy(f).lerp(u,t).normalize().lerp(h,cuff).normalize()
      const winding=(twist+(1-ease(d/125))*(cuffTwist-twist))*(1-ease((d-15)/275))
      // Pin the glove edge. Tension takes up the slack near lock.
      const drag=clothDrag*loose*ease((d-6)/35)*(1-ease((d-52)/72))
      q.setFromUnitVectors(X,axis).multiply(r.setFromAxisAngle(X,winding+drag))
      y.copy(Y).applyQuaternion(q)
      z.crossVectors(axis,y)
      center.addScaledVector(z,arm.side*lap*(10+6*ease(d/40)))
      const gather=ease((d+16)/20)*(1-ease((d-62)/80))
      const fit=1-.16*ease((d-267)/72)*(1-ease((d-452)/75))
      // The difference between the two unit bone directions points
      // into the elbow. Its length grows as the elbow closes.
      // The outside of the elbow pulls straight while the inside
      // gathers. Keep a little slack near the two stitched ends.
      const joint=ease((d-122)/53)*ease((339-d)/44)
      const flexY=y.dot(f)-y.dot(u),flexZ=z.dot(f)-z.dot(u)
      const alongY=y.dot(h)-y.dot(f),alongZ=z.dot(h)-z.dot(f)
      // Excess cloth gathers on the short side of the bend.
      const hem=1-ease((d+10)/54)
      const binding=-(2+sign)*loose*ease((d-10)/10)*(1-ease((d-21)/18))
        -3*ease((d+16)/17)*(1-ease((d-12)/17))+2*gather*ease(d/35)*(1-ease((d-51)/24))
      const extra=6*ease((d+16)/9)*(1-ease((d-12)/35))
      // Extra length behind the binding gathers on the short side of
      // the bent wrist. Forearm rotation pulls the folds flat.
      const overlap=(arm.side<0?.48:1.57)*ease((d+16)/4)*(1-ease((d-10)/12))
      const gatherBand=ease((d-65)/34)*(1-ease((d-98)/60))
      const fullness=(14+5*arm.side)*gatherBand*ease(bend/.65)*(1-ease(Math.abs(twist)/.79))
      // Spare fabric behind the elastic sits on the outside of each
      // cuff. Rotation pulls it flat as the sleeve winds up.
      // Turn the open edge under the glove. The right cuff sits
      // closer along the little finger side of the grip.
      const facing=9*(1-ease((d+16)/6))
      const roll=(1+3.8*sign)*ease((d+4)/9)*(1-ease((d-10)/15))
        +(sign<0?2.3:-.6)*loose*ease((d+4)/10)*(1-ease((d-8)/8))
      // The elastic holds the top against the wrist. Spare cloth
      // rolls out along the side before it meets the forearm.
      const rollover=(17+3*sign)*(1-ease(Math.abs(twist)/.41))*ease((d-12)/11)*(1-ease((d-33)/24))
      const lip=31-4*ease((d-4)/25)
      const flare=(18-4*arm.side)*ease((d-10)/14)*(1-ease((d-30)/42))*loose
      // The elastic draws the palm-side seam in and gathers fabric
      // against the glove. Forearm rotation takes up the spare cloth.
      const returnFold=5*loose*ease((d+16)/9)*(1-ease((d+5)/22))
      const takeIn=.75*loose*ease((d+16)/7)*(1-ease((d-12)/19))
      const slack=1+.16*ease(d/23)*gather*(1-ease(Math.abs(twist)/.79))
      for(let j=0;j<=N;j++){
        const i=k*6
        const strain=angles[j][0]*alongY+angles[j][1]*alongZ
        const smooth=(1-gather*(0.36*ease(strain)+0.86*ease(-strain)))*(1-.78*tight*gather)
        const outer=ease((angles[j][1]*arm.side+.4)/1.4)
        const rise=lip*outer+13*angles[j][0]
        // Leave room for the inner hem over the fixed glove edge.
        const inner=ease(-angles[j][1]*arm.side)
        const seam=inner*(2*gather-overlap*ease(.95-3*angles[j][0]))
        const compression=angles[j][0]*flexY+angles[j][1]*flexZ
        const slackSide=ease((compression+.08)/.58)
        const cloth=folds[i+3]*(.42+.68*ease(.49+compression+.13*brake))*(1-joint*(.78-.64*slackSide))
          +folds[i+4]*(.035+.72*slackSide)
        const fold=inner*(returnFold*ease(angles[j][0]/.75)-takeIn)
          +4*lap+(2+7*ease(d/38))*lap*outer+cloth+(flare*ease(.45+angles[j][0])+rollover*ease((.8-angles[j][0])/.55)+fullness+binding-facing-roll)*outer-seam+extra*ease(strain)
          +smooth*(folds[i]+folds[i+1]*cl+folds[i+2]*sl)
        const v=angles[j][0]*(ry+fold)*slack/Math.sqrt(fit),w=angles[j][1]*(rz+fold)*fit*slack
        const pleat=hem*rise+smooth*(folds[i+5]+gather*load)
        const px=center.x+y.x*v+z.x*w+axis.x*pleat
        let py=center.y+y.y*v+z.y*w+axis.y*pleat
        // The crossed upper arm brushes the chin guard. Its lower
        // edge rises at the nose. Limit compression to the loose cloth.
        if(d>205 && py>-142 && twist*arm.side>1){
          const lip=-136+.014*Math.max(0,px+296)**2
          const depth=py-lip+5
          if(depth>0)py-=12*Math.tanh(depth*depth/(12*(5+depth)))*ease((twist*arm.side-1)/.24)*ease((d-205)/50)
        }
        // Compress the last folds against the reclined seat. The plane in
        // shaft coordinates includes the column rake and the recessed seat face.
        const gap=seatX*px+seatY*py+seatOffset
        const push=gap<10?(10-gap)**2/(20-gap):0
        let pz=center.z+y.z*v+z.z*w+axis.z*pleat
        // The rolled side wall tapers towards the front of the cockpit.
        // Let the loose fabric yield in the last few mm before contact.
        if(d<115){
          const room=186-.055*px-.055*py-arm.side*pz
          if(room<5)pz-=arm.side*(5-room)**2/(10-room)
        }
        let x=px+seatX*push
        py+=seatY*push
        if(contact && d>42 && d<252){
          const gap=sign*(x*normal.x+py*normal.y+pz*normal.z-offset)
          if(gap<4){
            const press=sign*contact*ease((d-42)/35)*ease((252-d)/43)
              *(4-gap)**2/(7.8-gap)
            x+=press*normal.x
            py+=press*normal.y
            pz+=press*normal.z
          }
        }
        p.setXYZ(k++,x,py,pz)
      }
    }
    p.needsUpdate=true
    // Central differences across the UV cut avoid a visible lighting seam.
    const n=geo.attributes.normal, stride=N+1, last=p.count-stride
    const pts=p.array
    for(let i=0;i<last;i+=stride){
      for(let j=0;j<N;j++){
        const a=3*(i+(j+1)%N),b=3*(i+(j+N-1)%N)
        const c=3*(i+stride+j),d=3*(Math.max(0,i-stride)+j)
        y.set(pts[c]-pts[d],pts[c+1]-pts[d+1],pts[c+2]-pts[d+2])
        z.set(pts[a]-pts[b],pts[a+1]-pts[b+1],pts[a+2]-pts[b+2])
        y.cross(z).normalize()
        n.setXYZ(i+j,y.x,y.y,y.z)
        if(!j)n.setXYZ(i+N,y.x,y.y,y.z)
      }
    }
    for(let i=last;i<p.count;i++)n.setXYZ(i,-u.x,-u.y,-u.z)
    n.needsUpdate=true
  }
  const arms=[make(-1),make(1)]
  const inverse=new Q()
  function pose(angle,brake=0,bump=0,clothDrag=0){
    inverse.setFromAxisAngle(X,-angle)
    for(const arm of arms)solve(arm,angle,brake,bump)
    const contact=ease((Math.abs(angle)/rad-105)/25)
    if(contact){
      const [left,right]=arms
      normal.crossVectors(left.axis.f,right.axis.f).normalize()
      if(normal.dot(right.wrist)<normal.dot(left.wrist))normal.negate()
      midpoint.lerpVectors(left.wrist,right.wrist,.5)
    }
    for(const arm of arms){
      skin(arm,brake,bump,contact,clothDrag)
      // The wheel inherits the column rake. Undo only the steering
      // angle so the shoulders stay in the seat as the driver turns.
      arm.lower.quaternion.copy(inverse)
      for(const joint of [arm.wrist,arm.elbow,arm.shoulder])joint.applyQuaternion(inverse).multiplyScalar(.001)
    }
  }
  return {arms,pose,fabric:mat}
}
