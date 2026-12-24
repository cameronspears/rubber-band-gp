// Millimetres in a stationary wheel frame. Positive lock drops the right hand.
function driverArms(T,wheel,suit) {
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
  // Rotate the rib cage about the reclined spine. The shoulder blades
  // can still glide up the back as the driver reaches across the wheel.
  const spine=new V(-seatY,seatX,0), forward=new V(seatX,seatY,0)
  const home=new V(-526,-211,0), centre=new V(), chest=new Q(), lean=new Q()
  function brace(angle,brake,bump,drag){
    const reach=ease((Math.abs(angle)-.92)/1.61)
    // The torso trails a change of direction and settles into the seat.
    const turn=.09*sin(.8*angle)+.25*drag
    chest.setFromAxisAngle(spine,-turn).multiply(lean.setFromAxisAngle(forward,.055*sin(angle)+.2*drag))
    const settle=1-ease(Math.abs(angle)/1.04)
    centre.set(77*reach-24*settle+3*brake,-18*reach-9*settle+3*bump,0).add(home)
  }
  // Beyond a quarter turn the forearms cross between the chin guard
  // and the hub. Guide them through that gap with the cockpit fits
  // from 80 to 180 degrees (elbow XYZ and shoulder XYZ, in mm).
  const crossing=[
    [
      [-273.36,-134.64,99.35,-529.33,-261.62,177.18],
      [-255.05,-86.59,93.49,-467.88,-260.64,172.51],
      [-226.09,-75.77,88.22,-442.89,-248.36,165.98],
      [-200.6,-76.83,79.74,-429.86,-233.43,162.46],
      [-180.42,-95.82,55.89,-429.15,-223.27,163.62],
      [-165.37,-115.61,24.66,-411.93,-219.17,170.51]
    ],
    [
      [-182.47,-128.71,109.29,-452.27,-209.37,158.55],
      [-212.96,-84.92,100.5,-448.25,-240.03,162.45],
      [-231.75,-47.94,95.57,-424.41,-262.27,166.36],
      [-231.02,-27.58,80.59,-396.8,-252.54,163.09],
      [-235.96,-30.59,61.8,-387.95,-248.46,167.76],
      [-240.88,-19.51,58.77,-382.86,-239.02,174.78]
    ]
  ]
  function guide(sweep,j){
    const path=crossing[+(sweep<0)]
    const u=Math.max(0,(Math.abs(sweep)/rad-80)/20), i=Math.floor(u), t=u-i
    const k=d=>path[Math.min(path.length-1,Math.max(0,i+d))][j]
    const p=k(0), q=k(1), m=(q-k(-1))/2, n=(k(2)-p)/2
    return p+(m+((3*(q-p)-2*m-n)+(m+n+2*(p-q))*t)*t)*t
  }
  // Resolve the elbow circle twice. The first pass estimates how far
  // the palm must roll. The second closes the arm at the moving wrist.
  const line=new V(),alongGrip=new V(),turnAxis=new V(),seam=new Q(),qHand=new Q()
  function solve(arm,angle,brake,bump){
    const {side:s,elbow:E,shoulder:S,wrist:W,hand,socket,pivot,roll}=arm
    W.copy(socket).applyAxisAngle(X,angle)
    const sweep=s*angle, raise=ease((W.y+75)/205)
    const pull=ease(sweep/1.3)
    // The lower hand pulls while the rising hand supports the turn.
    arm.grip=.38*ease(Math.abs(angle)/1.5)+.18*pull
    const draw=ease((sweep-.45)/.52)*(1-ease((sweep-1.10)/.53))
    const cross=ease((Math.abs(angle)/rad-76)/30)
    // The left and right wrist sockets on the fitted wheel differ
    // slightly. Square the elbows at rest, then let the scapulae glide.
    S.set(5*raise-1.1*s-(16-23*ease((sweep-1.04)/.35))*pull-6*draw,-18*pull,s*(174-18*raise-17*draw))
      .applyQuaternion(chest).add(centre).addScaledVector(spine,13*raise)
    const g=j=>guide(sweep,j)
    if(cross)S.lerp(E.set(g(3),g(4)+4*bump,s*g(5)),cross)

    const h=hand.clone(), f=new V(), start=S.clone()
    roll.identity()
    for(let pass=0;pass<2;pass++){
      const limit=upper+lower-2
      const minX=W.x-sqrt(limit*limit-(W.y-S.y)**2-(W.z-S.z)**2)
      const room=S.x-minX
      S.x=minX+(room>8?room:room> -8?(room+8)**2/32:0)
      line.subVectors(W,S)
      const distance=line.length()
      line.normalize()
      const along=(upper*upper-lower*lower+distance*distance)/(2*distance)
      const radius=sqrt(Math.max(0,upper*upper-along*along))
      // Lift the elbow out as the hand sweeps across the top. The
      // pulling arm folds in toward the lap on the way down.
      const flare=rad*(7*raise-15*ease((-sweep-.48)/.81)
        +38*ease(sweep/1.1)+81*ease((sweep-.61)/.87)+brake)
      E.set(0,-cos(flare),s*sin(flare)).applyQuaternion(chest).multiplyScalar(radius)
      if(cross)E.lerp(new V(g(0),g(1)+4*brake+3*bump,s*(g(2)+2*brake)).sub(S),cross)
      E.addScaledVector(line,-E.dot(line)).setLength(radius).addScaledVector(line,along).add(S)
      f.subVectors(W,E).normalize()
      if(pass)break
      alongGrip.copy(f).applyQuaternion(inverse)
      const bend=hand.angleTo(alongGrip)
      const excess=Math.max(0,bend-30*rad)
      if(!excess)break
      const swing=.8*excess*ease(excess/.24)*ease(Math.abs(angle)/.38)
      turnAxis.crossVectors(hand,alongGrip).normalize()
      roll.setFromAxisAngle(turnAxis,swing)
      h.applyQuaternion(roll)
      W.copy(socket).multiplyScalar(.001).sub(pivot).applyQuaternion(roll).add(pivot)
        .multiplyScalar(1000).applyAxisAngle(X,angle)
      S.copy(start)
    }
    // Transport the original wrist seam with the heel, including roll
    // about the hand axis. Share that twist along the forearm.
    seam.setFromUnitVectors(h,X).multiply(roll).multiply(qHand.setFromUnitVectors(X,hand))
    const swivel=angle+2*Math.atan2(seam.x,seam.w)
    const twist=swivel*.55+rad*(s*3+bump*3)
    const cuffTwist=swivel+rad*s*3
    h.applyAxisAngle(X,angle)
    const u=E.clone().sub(S).normalize()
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
  function textile({data,w,h}){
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
  const mat=textile(suit || suitPixels())
  // Fit the suit, collar and harness in seated coordinates. Each point
  // shares the same hip, chest and shoulder motion as its neighbours.
  function jacket(){
    const geo=new T.BufferGeometry(), idx=[],uv=[],dye=[],rest=[]
    const red=0xc31d25, inset=0x741322, ink=0x191c24, stitch=0xc5c4bc
    const tint=new T.Color()
    function vertex(h,x,z,color,shade=1){
      const point=new V(seatX*x-seatY*h,seatY*x+seatX*h,z)
      const shoulder=ease(Math.abs(z)/174)*ease((h+125)/125)
      // Keep the hips in the seat and meet the helmet at its neck pivot.
      const weight=ease((h+216)/210)*(1-.88*ease((h-36)/62))
      rest.push({point,base:point.clone().add(home),weight,side:z>0?1:0,shoulder})
      uv.push(.875+.11*sin((z+x)/40),.64+h/570)
      dye.push(...tint.setHex(color).multiplyScalar(shade).toArray())
    }
    function surface(rows,n,emit,closed=true){
      const first=rest.length
      for(const [i,row] of rows.entries())for(let j=0;j<n;j++){
        emit(row,j,i)
        if(!i||(!closed&&j===n-1))continue
        const a=first+(i-1)*n+j, b=a-j+(j+1)%n
        idx.push(a,a+n,b,b,a+n,b+n)
      }
    }
    // Seated cross sections from the underside of the pelvis to the
    // trapezius. The front flattens under the belts. The back follows
    // the seat while the shoulders round into the sleeves.
    const shape=[[-337,154,0,0],[-328,151,39,88],[-304,133,61,119],
      [-279,108,78,132],[-255,84,87,136],[-230,65,94,135],[-210,53,93,130],
      [-185,44,89,121],[-161,38,88,117],[-140,33,90,121],[-106,28,94,130],
      [-80,24,96,140],[-49,19,93,153],[-24,16,88,168],[-6,14,81,175],
      [12,14,71,173],[27,19,59,153],[37,29,50,121],[47,48,40,88],[55,60,32,66]]
    const rows=[]
    for(let i=1;i<shape.length;i++){
      const a=shape[i-1], b=shape[i], steps=Math.ceil((b[0]-a[0])/7)
      for(let j=0;j<steps;j++)rows.push(a.map((v,k)=>v+(b[k]-v)*j/steps))
    }
    rows.push(shape.at(-1))
    surface(rows,64,([h,x,r,w],j)=>{
      const a=2*PI*j/64, c=cos(a), s=sin(a)
      const side=Math.abs(s), front=Math.sign(c)*Math.abs(c)**.81
      const waist=ease((h+264)/65)*ease((-h-68)/55)
      const fold=waist*(2.6*sin(.24*h+5*side)+1.8*sin(.37*h-9*side))
      const panel=side>.88 && h<6
      const light=(panel?.66:1)*(.84+.16*c)*(1+fold*.038)
      vertex(h,x+(r+fold)*front,(w+fold)*s,panel?inset:red,light)
    })
    // The balaclava sits inside a turned collar. Both stay underneath
    // the chin guard even when the shoulder on one side lifts.
    surface([[11,38,65,90,ink],[22,47,65,86,ink],[25,50,65,83,stitch],
      [27,51,65,83,ink],[34,52,63,81,ink],[40,54,58,76,ink],
      [52,62,50,67,ink],[87,89,51,58,ink],[101,93,47,54,ink]],N,
      ([h,x,r,w,color],j)=>vertex(h,x+r*cos(2*PI*j/N),w*sin(2*PI*j/N),color))
    // Sewn centre placket and two lines of piping.
    const zip=rows.filter(([h])=>h>=-204&&h<37)
    surface(zip,7,([h,x,r],j)=>vertex(h,x+r+6,[-9,-7,-5,0,5,7,9][j],
      j===1||j===5?stitch:j===3?ink:inset),false)
    // Each shoulder belt wraps over a padded yoke and runs through a
    // metal adjuster to the lap buckle. Include the turned side edges.
    const band=[[-1,-6],[-1,-1],[-.94,0],[-.87,0],[-.81,0],[0,1],[.81,0],[.87,0],[.94,0],[1,-1],[1,-6]]
    for(const side of [-1,1]){
      const path=[[-243,179,20],[-221,162,37],[-198,150,51],[-168,135,64],
        [-140,127,74],[-105,121,83],[-73,117,90],[-46,111,95],[-22,103,98],
        [-1,96,99],[18,87,99],[35,73,99],[44,49,99],[43,27,98],[36,4,95],[20,-18,92],[-7,-32,87]]
      function strap(course,width,offset,webbing){
        surface(course,band.length,([h,x,z],j,i)=>{
          const [u,d]=band[j], a=course[Math.max(0,i-1)], b=course[Math.min(i+1,course.length-1)]
          const tilt=Math.atan2(b[1]-a[1],b[0]-a[0])
          const lift=offset+d-.27*u*width*side
          const color=webbing?(Math.abs(u)===.87?0x716f68:Math.abs(u)===1?ink:0x2d3036):0x111419
          vertex(h-lift*sin(tilt),x+lift*cos(tilt),side*z+u*width,color)
        },false)
      }
      strap(path.slice(6),32,-5,false)
      strap(path,25,3,true)
      // Folded harness webbing, buckle slides and shoulder tabs.
      const metal=0xb6bcca
      const hardware=[[-112,124,81],[-108,124,82],[-104,123,83],[-91,121,86],
        [-87,121,87],[-83,120,88],[-77,119,89],[-73,118,90]]
      surface(hardware,band.length,([h,x,z],j,i)=>{
        const [u,d]=band[j], bar=i<2||i===4||i>5
        vertex(h,x+9+d-8*u*side,side*z+u*30,bar||Math.abs(u)>.84?metal:ink)
      },false)
      surface([[15,59],[27,48],[38,28],[42,8],[34,-17]],5,([h,x],j)=>{
        vertex(h,x,side*143+(j-2)*11,j===1||j===3?inset:ink)
      },false)
      // Use the actual hip sections so the lap belt wraps the flank.
      const lap=rows.filter(([h])=>h>=-263&&h<=-209)
      if(side>0)lap.reverse()
      surface(Array.from({length:17},(_,i)=>.05+.124*i),lap.length,(a,j)=>{
        const [h,x,r,w]=lap[j]
        const c=cos(a),edge=j===0||j===lap.length-1
        const lift=edge?1:6
        vertex(h,x+(r+lift)*Math.sign(c)*Math.abs(c)**.81,side*(w+lift)*sin(a),edge?ink:0x30333a)
      },false)
    }
    // The round cam lock lies flat against the seat belt at the waist.
    surface([[174,31,ink],[187,32,ink],[190,29,0xc0c2c5],[192,25,ink],
      [193,18,0x272a32],[194,15,0xe53128],[194,0,0xe53128]],32,([x,r,color],j)=>{
      const a=2*PI*j/32
      vertex(-235+r*cos(a),x,-r*sin(a),color)
    })
    const p=new T.BufferAttribute(new Float32Array(rest.length*3),3)
    geo.setIndex(idx)
    geo.setAttribute('position',p.setUsage(T.DynamicDrawUsage))
    geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    geo.setAttribute('color',new T.Float32BufferAttribute(dye,3))
    const mesh=new T.Mesh(geo,mat), v=new V()
    mesh.name='Suit'
    mesh.frustumCulled=false
    mesh.receiveShadow=true
    mesh.scale.setScalar(.001)
    wheel.add(mesh)
    const sockets=[new V(),new V()]
    return ()=>{
      mesh.quaternion.copy(inverse)
      for(const [i,arm] of arms.entries()){
        sockets[i].set(0,0,174*arm.side).applyQuaternion(chest).add(centre)
        sockets[i].subVectors(arm.shoulder,sockets[i])
      }
      for(let i=0;i<rest.length;i++){
        const {point,base,weight,side,shoulder}=rest[i]
        v.copy(point).applyQuaternion(chest).add(centre).addScaledVector(sockets[side],shoulder)
        v.lerp(base,1-weight)
        p.setXYZ(i,v.x,v.y,v.z)
      }
      p.needsUpdate=true
      geo.computeVertexNormals()
    }
  }
  function make(side){
    const id=side<0?'L':'R'
    const m=side<0?fittedHand.left.mount:fittedHand.mount
    const hand=new V(m[3],m[4],side*m[5])
    const socket=new V(m[0],m[1],side*m[2]).multiplyScalar(1000)
    const arm={side,wrist:new V(),elbow:new V(),shoulder:new V(),
      hand,socket,pivot:socket.clone().addScaledVector(hand,18).multiplyScalar(.001),roll:new Q()}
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
        arm.folds.set([radius*selvage+piping+returnEdge+taper+darts-2.1*sewn+6.3*triceps+10*shoulder-3*underarm+(bindingFold*ease(c+.35)-pinch+tuck+roll*(2+.85*h)*ease(c+.25))*ease(1+bias)+gather*(1.25*l+.6*sin(5*h+s+d*.24)),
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
    const spread=96+72*ease((bend-.55)/.7),turn=24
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
      const cuff=1-ease((d+9)/spread)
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
      // Elbow flexion shortens and rounds the biceps under the sleeve.
      const curl=5*ease((d-287)/72)*ease((452-d)/64)*ease((arm.flex-28)/25)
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
      const flare=(18-4*arm.side)*ease((d-10)/14)*(1-ease((d-30)/42))*loose
      // The elastic draws the palm-side seam in and gathers fabric
      // against the glove. Forearm rotation takes up the spare cloth.
      const returnFold=5*loose*ease((d+16)/9)*(1-ease((d+5)/22))
      const takeIn=.75*loose*ease((d+16)/7)*(1-ease((d-12)/19))
      const slack=1+.16*ease(d/23)*gather*(1-ease(Math.abs(twist)/.79))
      for(let j=0;j<=N;j++){
        const i=k*6
        const strain=angles[j][0]*alongY+angles[j][1]*alongZ
        const smooth=(1-gather*(0.36*ease(strain)+0.86*ease(-strain)))
        const outer=ease((angles[j][1]*arm.side+.4)/1.4)
        const rise=17*outer+13*angles[j][0]
        // Leave room for the inner hem over the fixed glove edge.
        const inner=ease(-angles[j][1]*arm.side)
        const seam=inner*(2*gather-overlap*ease(.95-3*angles[j][0]))
        const compression=angles[j][0]*flexY+angles[j][1]*flexZ
        const slackSide=ease((compression+.08)/.58)
        const cloth=folds[i+3]*(.42+.68*ease(.49+compression+.13*brake))*(1-joint*(.78-.64*slackSide))
          +folds[i+4]*(.035+.72*slackSide)
        const biceps=curl*ease(angles[j][0]+.23)*ease(sign*angles[j][1]+.74)
        const fold=biceps+inner*(returnFold*ease(angles[j][0]/.75)-takeIn)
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
  const inverse=new Q(), dress=jacket()
  function pose(angle,brake=0,bump=0,clothDrag=0){
    inverse.setFromAxisAngle(X,-angle)
    brace(angle,brake,bump,clothDrag)
    for(const arm of arms)solve(arm,angle,brake,bump)
    dress()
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

// Bake the cuff ribbing, piping and elbow patch once. Both renderers
// sample the same filtered cloth map. The right margin holds plain twill.
// The gathered cuff stretches across more screen pixels per mm
// than the straight sleeve. Reserve four rows per original row
// between the turned edge and the end of the ribbing.
const cuffStart=-10, cuffLength=50, extraRows=3, atlasSpan=600+extraRows*cuffLength
function suitPixels(){
  const {sin,cos,PI}=Math
  const clamp=t=>Math.max(0,Math.min(1,t))
  const ease=t=>(t=clamp(t),t*t*(3-2*t))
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
      // The shoulder patch repeats the chevrons woven into the cuff.
      if(y>326){
        const piping=x-17-9*ease((y-388)/99)
        if(cap<0&&Math.abs(piping)<2.6)seam=.91*ease((2.6-Math.abs(piping))/1.3)
        if(cap>0&&piping>0)dye*=.57+.43*ease(piping/8)
        const patch=x-50
        const chevron=y-397-.57*Math.abs(patch)
        if(Math.abs(patch)<21&&Math.abs(Math.abs(chevron)-6.1)<3.6)seam=.96
        if(cap>5&&cap<12&&x>14&&x<77)seam=.86
      }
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
  return {data,w,h}
}

// The game starts this file in a worker while the renderer loads.
// The offline game and the measurement tools use the same pixels directly.
if(typeof DedicatedWorkerGlobalScope!=='undefined'){
  const suit=suitPixels()
  postMessage(suit,[suit.data.buffer])
  close()
}
