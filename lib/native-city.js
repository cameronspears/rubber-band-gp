// Keep the skyline tied to the city's own commercial and historic centres.
// Rank the eligible crowns after lot placement. A street block on the
// other side of a district boundary still competes for the same skyline.
function cityDistricts(towers,fronts,walls,core,old,tone,raise){
  civicDistrict(towers,fronts);
  const crowns=[];
  const masonry=[0xe5c89d,0xb7b8b5,0x934932,0xdbc9ac];
  const glazing=[0x716254,0x396376,0x594d48,0x73848e];
  const canvas=[0x245448,0x203543,0x353435,0x822e24];
  function quarter(x,z){
    if((x-old[0])**2+(z-old[1])**2<260**2)return 0;
    if((x-core[0])**2+(z-core[1])**2<350**2)return 1;
    return Math.sin((x-core[0])*.014)+Math.sin((z-core[1])*.013)>0?2:3;
  }
  // The stone, trim and balconies belong to the same frontage. A few
  // individual brick or limestone lots survive each redevelopment.
  for(const f of fronts){
    const [kind,x,z]=f, col=f[7], lot=f[10];
    if(kind!=='block')continue;
    const zone=quarter(x,z);
    if(f[8]===1)lot.district=zone;
    if(((col>>>8)^Math.floor(x+z))%5===0)continue;
    walls[lot.wall]=f[7]=tone(col,.68,masonry[zone]);
    lot.awning=canvas[zone];
  }
  for(const t of towers.sort((a,b)=>b.h-a.h)){
    const {x,z,h,y,tiers,stone,q}=t;
    t.base.podium=true;
    const w=tiers[0][5], d=tiers[0][7];
    const W=Math.max(w,d), D=Math.min(w,d);
    const swept=!t.base.exchange && h-y>54 && q<.75 && (stone ? D>=21 && W<42 : D>=14 && q>=.46)
      && crowns.every(c=>(c.x-x)**2+(c.z-z)**2>340**2);
    if(swept)crowns.push(t);
    const zone=quarter(x,z);
    for(const tier of tiers){
      if(tier[0]==='paint')continue;
      tier[8]=tone(tier[8],.66,stone?masonry[zone]:glazing[zone]);
    }
    raise(t,swept);
  }
}

// One civic frontage. Walk the actual sequence of lots out from each
// broad office podium, stopping at open ground or a change of street.
function civicDistrict(towers,fronts){
  const street=fronts.filter(f=>f[0]==='block' && f[8]===1 && f[10].plinth!==undefined);
  const banks=new Map(towers.map(t=>[t.base,t]));
  let best;
  for(let i=0;i<street.length;i++){
    const bank=banks.get(street[i][10]);
    if(!bank)continue;
    const w=bank.tiers[0][5], d=bank.tiers[0][7], rise=bank.h-bank.y;
    if(w<27 || d<15 || rise<49 || rise>4.5*w)continue;
    for(const step of [-1,1]){
      const row=[];
      let span=0, frontage=0, hall, prominence=0;
      for(let j=i+step;street[j];j+=step){
        const a=street[j-step], b=street[j], dx=b[1]-a[1], dz=b[2]-a[2];
        const gap=Math.hypot(dx,dz);
        span+=gap;
        if(span>205 || banks.has(b[10]) || gap>(a[4]+b[4])/2+21 ||
           (dx*Math.cos(a[3])-dz*Math.sin(a[3]))*step<.7*gap ||
           Math.cos(a[3]-b[3])<.8)break;
        row.push(b);
        frontage+=b[4];
      }
      // The dome belongs to a wide lot on the curve, between two wings.
      for(let j=1;j<row.length-1;j++){
        const b=row[j];
        if(b[4]<15 || b[6]<12 || b[5]<18 || b[5]>25)continue;
        const score=b[4]+38*Math.abs(Math.sin(row[j-1][3]-row[j+1][3]));
        if(score>prominence){hall=b;prominence=score;}
      }
      const score=w*d*Math.min(frontage,120);
      if(hall && (!best || score>best.score))best={bank,row,hall,score,step};
    }
  }
  if(!best)return;
  const {bank,row,hall,step}=best;
  // Where the street opens into a square, the opposite corner can
  // carry a second wing. Keep all the open space between them.
  const end=row.at(-1), next=street[street.indexOf(end)+step];
  if(next && next[4]>=21 && !banks.has(next[10])){
    const gap=Math.hypot(next[1]-end[1],next[2]-end[2]);
    if(gap>40 && gap<145 && Math.cos(end[3]-next[3])>0)row.push(next);
  }
  bank.base.exchange=true;
  for(const b of row)if(b[5]>=12)b[10].gallery=b===hall?'rotunda':b[4]>=21?'wing':'loggia';
}

// Singapore's City Hall and former Supreme Court share a street wall.
// Set the windows behind a three-storey gallery and let each upper
// storey, roof and balcony stay with its own lot.
function civicFront(L,lot,P,yaw,w,h,depth,mark){
  const stone=0xeadfca, shade=0x9f907c, copper=0x417267;
  const hall=lot.gallery==='rotunda', wing=lot.gallery==='wing' && w>=15;
  // building() writes the plinth, string course, cornice and roof plant in order.
  const wall=lot.wall-7, sill=lot.plinth+8, roof=sill+8, trim=L.paint;
  const inset=Math.min(3,depth-4), eave=hall?3*Math.floor((h-2.2)/3)-.05:h;
  const beam=Math.min(eave-.06,14.94), rise=Math.floor(eave-4.8)+.7;
  const [x,z]=P(0,-(depth+inset)/2);
  // Leave the original shops at street level. The .7 suffix selects
  // upper-storey windows, including the rooms lit behind the pillars.
  L.block[wall+5]=4.02;
  L.block.push(x,eave-.07-rise,z,yaw,w,rise,depth-inset,0x8b8175);
  trim[sill+1]=4;
  trim[sill+5]=.87;
  trim[sill+7]=stone;
  // Balcony fronts stay put. Continue their floors and end rails back
  // to the new wall, leaving the spectators in their original seats.
  const [ox,oz]=P(0,0), [px,pz]=P(0,-inset/2);
  for(const [list,from] of mark){
    if(list!==trim && list!==L.iron)continue;
    for(let j=from;j<list.length;j+=8){
      if(hall && list[j+1]>eave-.2)continue;
      if(list===trim?list[j+5]!==.16:list[j+4]!==.03)continue;
      list[j]+=px-ox;
      list[j+2]+=pz-oz;
      list[j+6]+=inset;
    }
  }
  const [mx,mz]=P(0,-1.44);
  trim.push(mx,beam-1.15,mz,yaw,w,1.12,3.25,stone,
    mx,beam-.93,mz,yaw,w+.09,.19,3.4,shade);
  const bays=Math.round(w/(hall?3:4.5));
  for(let j=0;j<=bays;j++){
    const [a,b]=P((j/bays-.5)*(w-1.31),-.69);
    if(hall)L.disc.push(a,4.83,b,yaw,.52,beam-5.92,.52,stone);
    else trim.push(a,4.83,b,yaw,wing?1.17:.88,beam-5.92,1.29,stone);
    trim.push(a,beam-1.59,b,yaw,1.28,.46,1.37,stone);
  }
  if(!hall){
    // The broad corner keeps one projecting stair bay. The rest of
    // the roof edge and plant retreat behind the arcade.
    trim.splice(roof,8,x,h-.55,z,yaw,w+.6,.55,depth-inset+.6,stone);
    // A side-facing shop may have only six metres of roof. Leave at
    // least four for the largest lift room and seat it on the new slab.
    const c=Math.cos(yaw), s=Math.sin(yaw);
    for(let j=roof+8;j<lot.plantEnd;j+=8){
      const dx=trim[j]-ox, dz=trim[j+2]-oz, edge=(w-trim[j+4])/2, half=trim[j+6]/2;
      const u=Math.max(-edge,Math.min(edge,dx*c-dz*s));
      const back=Math.max(inset+half,Math.min(depth-half,dx*s+dz*c));
      const [a,b]=P(u,-back);
      trim.splice(j,4,a,h,b,yaw);
    }
    if(wing && h>beam+3){
      const [a,b]=P(w/2-3.05,-1.5), attic=Math.floor(h-beam)+.7;
      L.block.push(a,h-attic-.13,b,yaw,6,attic,3,0xbeb39d);
      trim.push(a,h-.56,b,yaw,6.1,.55,3.36,stone);
    }
    return;
  }
  // A lower roof terrace gives the copper dome its silhouette without
  // exceeding the old roof plant. Move the plant to the rear service strip.
  trim[roof+1]=eave-.55;
  trim[roof+7]=stone;
  const n=(lot.plantEnd-roof-8)/8;
  let rear=0;
  for(let k=0;k<n;k++){
    const j=roof+8*(k+1), d=trim[j+6];
    const [a,b]=P(w*((k+.5)/n-.5),d/2-depth);
    trim.splice(j,4,a,eave,b,yaw);
    rear=Math.max(rear,d);
  }
  const r=Math.min(.36*w,.46*(depth-rear)), [a,b]=P(0,-r-.29);
  L.disc.push(a,eave-.05,b,yaw,r,1.03,r,shade,
    a,eave+.71,b,yaw,r+.13,.37,r+.13,stone);
  L.dome.push(a,eave+1.06,b,yaw,r*.96,h-eave-.18,r*.96,copper);
}

// The building line is fixed. Each street has its own bay spacing,
// roof section and access to the upper floors. Locate every piece from
// the same front edge and foundation as the windows and balconies.
function streetWall(L,lot,P,yaw,w,h,d,color,stone){
  const {district,plinth,gallery,podium}=lot;
  if(plinth==null)return;
  const [x,z]=P(0,0), side=Math.sin(.17*x+.052*z)>0?1:-1;
  const old=district===0, works=district===2;
  const front=(u,v,y,width,height,depth,tint)=>{
    const [a,b]=P(u,v);
    L.paint.push(a,y,b,yaw,width,height,depth,tint);
  };
  const roof=plinth+16;
  if(gallery==='rotunda')return;
  if(gallery){
    // Full height piers carry the long cantilevered galleries.
    const step=w>=18?6:3, left=w>=21?w-6:w;
    if(h>16)for(let k=0;k<=left;k+=step){
      const end=k===0||k===left;
      const u=k-w/2+(end?(k?-.25:.25):0);
      front(u,-.21,14.63,end?.56:.29,h-14.68,.53,0xdbcdb6);
    }
    if(h>16)front((left-w)/2,-1.29,h-.76,left+.23,.62,3.75,0xeadcc6);
    return;
  }
  if(old && !podium && h<16 && d>=9){
    // Low shophouses keep the roof plant in a rear service strip.
    // Tile extends over the sheltered pavement up to the party wall.
    const run=Math.min(d-4,10.5), rise=run*.313;
    const [a,b]=P(0,-run/2);
    const clay=h<10?0x9e4f33:0xb2603f;
    const along=w>run;
    L.hip.push(a,h-.08,b,along?yaw:yaw+Math.PI/2,
      (Math.max(w,run)+.36)/1.12,rise,(Math.min(w,run)+.36)/1.12,clay);
    const count=(lot.plantEnd-roof-8)/8;
    for(let k=0;k<count;k++){
      const j=roof+8*(k+1), depth=L.paint[j+6];
      const [px,pz]=P((w-.3)*((k+.5)/count-.5),depth*.5-d+.04);
      L.paint.splice(j,4,px,h,pz,yaw);
      L.paint[j+4]=Math.min(L.paint[j+4],(w-.4)/count);
    }
    front(0,.17,h-.66,w,.12,1.15,0x593b2d);
    const bays=Math.max(1,Math.round(w/6));
    for(let k=0;k<=bays;k++){
      const u=(w-.3)*(k/bays-.5);
      front(u,.045,4.32,.32,h-4.52,.32,stone);
      front(u,.095,h-.99,.53,.39,.49,stone);
    }
    return;
  }
  if(!podium && w>=12 && d>=9 && h>10 && (district===3 || old && h<=20)){
    // Curved stair landings behind a continuous ribbon of glazing.
    // The canopy turns the corner with the stair. Lift access stops
    // under its own cap above the open terrace.
    const u=side*(w/2-1.83), [a,b]=P(u,-1.27), r=1.76;
    L.stair.push(a,4.21,b,yaw,2*r,h-2.08,2*r,0x476270);
    const ring=(y,radius,height,tint)=>L.disc.push(a,y,b,yaw,radius,height,radius,tint);
    for(let y=6;y<h-1.;y+=3){
      ring(y-.19,r+.32,.21,stone);
      front(0,.08,y-.18,w,.18,.56,stone);
    }
    ring(4.1,r+.46,.52,stone);
    ring(h+1.71,r+.21,.42,stone);
    ring(h+2.13,r+.35,.16,0x8d8e84);
    front(u-side*1.37,.06,4.12,.36,h-1.87,.48,stone);
    return;
  }
  // Brick warehouses break on double bays. Offices use deeper fins
  // on the sunny side and a recessed plant room behind the parapet.
  const step=works || w>=27?6:3;
  const depth=works?.33:.66, trim=works?color:stone;
  for(let k=0;k<=w;k+=3){
    const end=k===0||k===w;
    if(!end && k%step)continue;
    const u=k-w/2+(end?(k?-.25:.25):0);
    front(u,.32*depth,4.21,end?.53:works?.44:.26,h-4.36,depth,trim);
  }
  if(works && !podium){
    const width=w>=18?9:w>=12?6:3;
    front(0,-.21,h-.44,width+.64,1.26,.81,color);
    front(0,-.18,h+.82,width+.83,.21,.97,stone);
    front(0,-.19,h+.97,width-.61,.49,.55,color);
  }else if(w>=12){
    front(0,.17,h-.81,w+.46,.25,1.46,stone);
    for(const sign of [-1,1]){
      const [a,b]=P(sign*(w/2-.04),-d/2);
      L.paint.push(a,h-.82,b,yaw,.73,.27,d+.55,stone);
      for(let k=3;k<d;k+=step)front(sign*(w/2+.074),-k,4.2,.39,h-4.46,.32,stone);
    }
  }
}

// A covered footway belongs to the lot. Keep the same upper floors,
// roof and street boundary. Only the shop glazing steps back. The full
// wall behind it still hides the next street from the driver.
function coveredWalk(L,lot,P,yaw,nx,nz,width,height,stone,trim){
  const core=lot.district===1, old=lot.district===0;
  const depth=old?1.8:core?3.6:3;
  const wall=lot.wall-7;
  const across=Math.abs(nx*Math.cos(lot.yaw)-nz*Math.sin(lot.yaw))>.5;
  L.block[wall]-=nx*depth/2;
  L.block[wall+2]-=nz*depth/2;
  L.block[wall+(across?4:6)]-=depth;
  L.paint[lot.plinth+5]=.14;
  // The facade kit uses a .7 suffix for the upper floors.
  const rise=Math.round(height-4.7)+.7, floor=lot.gallery?4.08:height-rise;
  const [x,z]=P(0,-depth/2);
  if(!lot.gallery)L.block.push(x,floor,z,yaw,width,rise,depth,stone);
  const arch=core?0x28353b:trim;
  L.paint.push(x,3.18,z,yaw,width,floor-3.14,depth+.06,arch);
  const [lx,lz]=P(0,-.07);
  L.steel.push(lx,2.9,lz,yaw,width,.3,.24,core?0x3e484c:arch);
  const band=core?0x8a7556:old?0xc3ab8a:0x66584c;
  const n=Math.max(1,Math.round(width/(old?4.5:core?9:6)));
  const side=old?.37:core?.55:.48;
  for(let k=0;k<=n;k++){
    const u=(width-side-.12)*(k/n-.5);
    const [a,c]=P(u,-side*.5);
    L.paint.push(a,.1,c,yaw,side,3.12,side,arch,
      a,.12,c,yaw,side+.1,old?.71:.35,side+.1,band,
      a,2.89,c,yaw,side+.12,.31,side+.05,trim);
  }
  return depth;
}

// A building already owns its plot, height, roof equipment and random
// sequence. Shape only the visible upper floors inside that envelope.
function districtTower(tiers,count,stone,q,swept,exchange){
  const [kind,x,y,z,yaw,w,,d,col]=tiers[0];
  const last=tiers[count-1], top=last[2]+last[6], rise=top-y;
  if(rise<36 || Math.min(w,d)<9)return count;
  const roof=tiers.slice(count), accent=[];
  const along=w>=d;
  const W=along?w:d, D=along?d:w;
  const a=Math.cos(yaw), b=Math.sin(yaw);
  const flip=Math.sin(x*.071+z*.094)<0?-1:1;
  const tint=q>.54?0x354553:0x50616b;
  const side=(q<.5?-1:1)*flip;
  function add(list,material,base,end,width,depth,offset,front,colour){
    const u=along?offset:front, v=along?front:offset;
    list.push([material,x+a*u+b*v,base,z-b*u+a*v,yaw,along?width:depth,
      end-base,along?depth:width,colour]);
  }
  tiers.length=0;
  if(exchange){
    // Like the OCBC Centre, two rounded service cores carry three banks
    // of offices. The shaded slots between them are open at both ends.
    const granite=0xd1c7b6, glass=0x44616b, high=y+.89*rise;
    add(tiers,'tower',high,top,.48*W,.59*D,side*.166*W,0,glass);
    for(const j of [-1,1]){
      const end=j===side?top:high;
      add(accent,'disc',y,end,.109*W,.36*D,j*.385*W,0,granite);
      add(accent,'paint',y,end-.03,.119*W,.717*D,j*.329*W,0,granite);
    }
    add(accent,'tower',y,high,.29*W,.43*D,side*.055*W,0,0x303e47);
    for(const [lo,hi] of [[.075,.312],[.36,.599],[.647,.89]]){
      const start=y+lo*rise, end=y+hi*rise;
      add(accent,'tower',start,end,.616*W,.817*D,0,0,glass);
      add(accent,'paint',start-1.25,start+.23,.704*W,.96*D,0,0,granite);
      add(accent,'paint',end-.74,end,.683*W,.913*D,0,0,granite);
    }
  }else if(swept){
    // Continue the old stone street wall under a new curved office
    // addition. On all-glass plots the terrace is lower and wider.
    const deck=y+(stone ? Math.floor(rise*.45)+.7 : Math.round(rise*(.19+q*.21)/3.8)*3.8);
    add(tiers,kind,y,deck,W,D,0,0,col);
    add(tiers,'arc',deck,top,W*.93,D*.95,side*W*.025,0,stone?tint:col);
    if(stone)add(accent,'paint',deck-.65,deck+.08,W+.38,D+.38,0,0,0x837971);
  }else if(stone){
    // Split a broad stone block into shoulders and a narrower, recessed
    // head. The .7 suffix in the kit identifies office floors above shops.
    const shoulder=y+Math.floor(rise*(.47+.18*q))+.7;
    const belt=shoulder+Math.floor((top-shoulder)*.56)+.7;
    const fit=v=>Math.max(6,Math.round(v/3)*3);
    const waist=fit(W*.77), crown=fit(W*(.39+.22*q));
    const waistD=fit(D*.80), capD=fit(D*.59);
    const shift=(W-waist)*side*.24;
    add(tiers,kind,y,shoulder,W,D,0,0,col);
    add(tiers,kind,shoulder,belt,waist,waistD,shift,0,col);
    add(tiers,'tower',belt,top,crown,capD,shift,0,tint);
    const pier=Math.max(.74,.066*waist);
    for(const j of [-1,1]){
      const dx=shift+j*(crown/2-pier*.5);
      add(accent,'paint',belt,top+1.4,pier,capD+.45,dx,0,col);
    }
    add(accent,'paint',shoulder-.8,shoulder+.08,W+.38,D+.38,0,0,0x837971);
    add(accent,'paint',belt-.65,belt+.08,waist+.44,waistD+.44,shift,0,0x827973);
  }else if(q>=.46 && q<.75 && W>=16){
    // The street wall continues up to the first setback. Two further
    // terraces step away from the avenue towards a narrow glazed crown.
    const shoulder=y+Math.round(rise*(.31+.16*q)/3.8)*3.8;
    const belt=y+Math.round(rise*(.62+.18*q)/3.8)*3.8;
    add(tiers,kind,y,shoulder,W,D,0,0,col);
    add(tiers,kind,shoulder,belt,W*.72,D*.81,side*W*.115,0,col);
    add(tiers,kind,belt,top,W*.42,D*.63,side*W*.22,0,tint);
  }else if(q<.46 && W>=18){
    // Offices on either side of an inset lift core. One wing stops
    // early at a terrace, leaving the other blade clear against the sky.
    const deck=y+Math.round(rise*(.21+.20*q)/3.8)*3.8;
    const low=y+Math.round(rise*(.61+.31*q)/3.8)*3.8;
    const left=W*.39, right=W*.53;
    add(tiers,kind,y,deck,W,D,0,0,col);
    add(tiers,kind,deck,low,left,D*.86,-side*(W-left)/2,-D*.035,col);
    add(tiers,kind,deck,top,right,D*.93,side*(W-right)/2,D*.035,col);
    add(accent,'paint',deck,top-3.4,W*.10,D*.61,-side*W*.070,0,tint);
  }else{
    // Set a smaller upper shaft to one side. A double-height sky lobby
    // separates the two banks of offices. The roof deck shades its glass.
    const deck=y+Math.round(rise*(.47+.23*(q-.45))/3.8)*3.8;
    const width=W*(.68+.13*q), depth=D*.82;
    const shift=side*(W-width)*.45;
    const lobby=Math.min(6.8,.112*rise);
    add(tiers,kind,y,deck,W,D,0,0,col);
    add(tiers,kind,deck+lobby,top,width,depth,shift,0,col);
    add(accent,kind,deck,deck+lobby,width*.84,depth*.84,shift,0,tint);
    add(accent,'paint',deck+lobby-.5,deck+lobby+.13,width+.35,depth+.35,shift,0,0x8b9190);
  }
  const cap=tiers.at(-1);
  for(const r of roof){
    r[1]=cap[1];r[3]=cap[3];
    r[5]=Math.min(r[5],cap[5]*(swept ? .32 : .96));
    r[7]=Math.min(r[7],cap[7]*(swept ? .48 : .96));
    if(swept){
      // Sink the lift room into the lower edge of the roof plane. Its
      // flat lid clears the high side by the original equipment height.
      const tilt=.09*cap[6]*r[5]/cap[5];
      r[2]=top-cap[6]*.09-tilt-.05;
      r[6]+=2*tilt+.05;
    }
  }
  const levels=tiers.length;
  tiers.push(...roof,...accent);
  return levels;
}

// One shared curved skin per venue. Unroll each floor into a continuous
// strip. Duplicate edge vertices at the seam keep the windows in order.
function districtOfficeEnvelope(slope=.18){
  const g=new THREE.CylinderGeometry(.5,.5,1,16);
  const {position:p,normal:n,uv}=g.attributes;
  for(let i=0;i<p.count;i++){
    const y=p.getY(i)+.5;
    p.setY(i,y*(1.+slope*(p.getX(i)-.5)));
    if(n.getY(i)>0)n.setXYZ(i,-slope,1,0);
    else if(!n.getY(i))uv.setXY(i,-2-Math.PI*uv.getX(i),slope?p.getY(i):p.getY(i)-2);
  }
  g.userData.districtOffice=true;
  return g;
}

// The 4.75 m rafter centres give the supporters real attachment points.
// Keep the fabric above the last row, away from aisles and the service lane.
function dressGrandstand(prints,steel,stand,at,T,top,clubs){
  const {i,sg,o}=stand.stand;
  const beside=T.stands.some(([x,z])=>(x-stand.x)**2+(z-stand.z)**2<53**2);
  const side=Math.sin(i*17.12+sg*1.4)<0?-1:1;
  const bank=side<0?0:2;
  if(!beside || T.stands.length%2===0){
    const [x,z]=at(i,side*4.75,sg*(o-2.10));
    prints.push({base:stand,x,y:top+3.18,z,nx:-sg*T.NX[i],nz:-sg*T.NZ[i],
      w:9.24,h:1.9,id:clubs[bank]});
  }
  // The colours follow each seating block. Leave gaps between clubs,
  // especially where a line of roofs runs down the start straight.
  for(const bay of beside?[0,side*3]:[-3*side,0,2*side,3*side]){
    const [x,z]=at(i,4.75*bay,sg*(o-1.1));
    const middle=bay===0;
    const mast=roofLine(T.venue,bay*4.75,.08)+(middle?4.65:Math.abs(bay)===2?3.45:3.98);
    const h=middle?1.99:1.58, w=middle?3.62:2.88;
    steel.push(x,top+5.05,z,stand.yaw,.072,mast,.072,0x737b7e);
    const id=middle?7:clubs[bay<0?0:2];
    // All cloth follows the same wind as the street trees and water.
    prints.push({base:stand,x,y:top+5.05+mast-.10-h,z,nx:-8/17,nz:15/17,
      w,h,id,pole:true});
  }
}

// Keep the existing printed sheet and draw all of it with one indexed mesh.
// Only the top edge of a drape or the hoist of a flag is rigid. The shop
// signs sharing this atlas stay on their four original corners.
function hangSupporters(items,material,group,teams,home){
  const positions=[],normals=[],uv=[],colours=[],panels=[],ids=[];
  const dye=new THREE.Color();
  for(const item of items){
    const {base,nx,nz,id,pole,span}=item;
    let {x,y,z,w,h}=item;
    const fabric=id<8;
    if(fabric && span){
      // Extend an occupied balcony's banner only as far as its railing.
      // The bottom remains above the heads on the floor below.
      const start=item.start, top=y+h;
      const broad=span>4 && Math.sin(base.x*.65+base.z*.31+y)>.05;
      w=Math.min(span-.11,broad?6.4:3.45);
      h=Math.min(1.84,.34*w+.38);
      const room=(span-w)/2-.035, centre=Math.max(-room,Math.min(room,start));
      x+=nz*(start-centre);z-=nx*(start-centre);
      y=top-h;
    }
    const cols=!fabric?1:pole?16:w>6?22:10;
    const rows=!fabric?1:pole?4:h>1.3?3:2;
    const first=positions.length/3;
    dye.set(fabric?(id===7?home:teams[RIVALS[id].talent]):0xffffff);
    for(let r=0;r<=rows;r++)for(let j=0;j<=cols;j++){
      const u=j/cols,v=r/rows,s=pole?w*u:w*(u-.5);
      const sag=fabric && !pole ? .018*w*Math.sin(Math.PI*u) : 0;
      positions.push(x+nz*s,base.g+y+h*v-sag,z-nx*s);
      normals.push(nx,0,nz);
      if(pole)uv.push(u,(id===7?4:2)+v);
      else uv.push((id%2*512+4+504*u)/1024,1-(Math.floor(id/2)*128+124-120*v)/1024);
      colours.push(dye.r,dye.g,dye.b);
      panels.push(u,v,w,!fabric?0:pole?-h:h);
      if(r<rows && j<cols){
        const a=first+r*(cols+1)+j,b=a+cols+1;
        ids.push(a,a+1,b+1,a,b+1,b);
      }
    }
  }
  if(!ids.length)return;
  const g=new THREE.BufferGeometry();
  for(const [name,array,size] of [['position',positions,3],['normal',normals,3],
    ['uv',uv,2],['color',colours,3],['aRoad',panels,4]])
    g.setAttribute(name,new THREE.Float32BufferAttribute(array,size));
  g.setIndex(ids);
  g.computeBoundingSphere();g.boundingSphere.radius+=.85;
  g.userData.supporters=true;
  const mesh=new THREE.Mesh(g,material);
  mesh.receiveShadow=true;
  group.add(mesh);
}

// Fixed ground meshes leave their bone slots free. The same shoreline
// inputs place the quay, beaches, hills and boats in buildScenery.
function writeNativeLand(dst,offset){
  GROUND.uSeaDir.value.toArray(dst,offset);
  GROUND.uSeaC.value.toArray(dst,offset+4);
  dst[offset+6]=GROUND.uSea.value;
  dst[offset+7]=GROUND.uSand.value;
  GROUND.uHarb.value.toArray(dst,offset+8);
  dst[offset+12]=GROUND.uUrban.value;
  dst[offset+13]=HILL.uSnow.value;
  previousVP.toArray(dst,offset+16);
  if(GROUND.uUrban.value>0)GROUND.uPlanWin.value.toArray(dst,offset+32);
}

// Dimensions in metres. Fence UVs come from trackFace, with one U per 66 cm.
const NATIVE_CITY = `
// A shared gust reaches all supporters on the same street. The phase of each
// fold is set by its attachment, so a replay seek needs no cloth history.
fn supporterVertex(i:Input,m:mat4x4f)->Out {
  let p=m*vec4f(i.p,1.);
  let panel=i.road;
  let normal=normalize((m*vec4f(i.n,0.)).xyz);
  if(panel.w==0.){
    return Out(clipSpace(scene.vp*p),p.xyz,normal,i.uv,i.color,i.p,i.n,panel);
  }
  let u=panel.x;
  let v=panel.y;
  let span=panel.z;
  let tangent=vec3f(normal.z,0.,-normal.x);
  let up=vec3f(0.,1.,0.);
  let t=scene.film.w;
  let rain=scene.eye.w;
  let along=u*span;
  let anchor=p.xz-tangent.xz*along;
  let gust=windPulse(anchor,t);
  let phase=dot(anchor,vec2f(.31,.195))+.21*p.y;
  var q=p.xyz;
  var n=normal;
  if(panel.w<0.){
    // A dry flag snaps at its free end. The hoist stays on the pole.
    let wave=3.41*along+phase-(4.65+.9*rain)*t-.45*v;
    let detailWave=1.74*wave+1.22*v;
    let drive=(.15+.12*gust)*(1.-.17*rain);
    let billow=drive*(sin(wave)+.28*sin(detailWave));
    let slope=drive*3.41*(cos(wave)+.4872*cos(detailWave));
    let droop=.36-.21*gust+.10*rain+.08*cos(wave);
    let hem=u*u;
    q+=normal*(hem*billow)-up*(droop*hem)-tangent*(hem*(.14+.072*cos(detailWave)));
    n=normalize(n-tangent*(hem*slope+2.*u*billow/span)+up*(.1*hem*cos(wave)));
  }else{
    // The lower hem lifts clear of the rail. No point crosses behind it.
    let drop=1.-v;
    let heading=dot(tangent.xz,vec2f(15.,8.)/17.);
    let pleat=along*4.8+phase+.84*drop-1.85*t*heading;
    let curl=along*1.65+.67*phase+1.11*drop-2.45*t*heading;
    let amount=(.107+.078*gust)*(1.-.21*rain);
    let wave=amount*(1.+.53*sin(pleat)+.40*sin(curl));
    let slope=amount*(2.544*cos(pleat)+.66*cos(curl));
    q+=normal*wave*drop+up*(.15*drop*drop*wave);
    n=normalize(n-tangent*(drop*slope)+up*(wave/panel.w));
  }
  return Out(clipSpace(scene.vp*vec4f(q,1.)),q,n,i.uv,i.color,i.p,i.n,panel);
}
fn supporterDye(team:vec3f,cloth:vec3f,uv:vec2f)->vec3f {
  let paper=select(vec3f(.87,.83,.72),vec3f(.024,.04,.071),team.g>.41);
  let dye=team*.93+.016;
  var ink=0.;
  if(uv.y>1.5){
    // Broad diagonal bands read through the fencing without using a
    // marshal's solid flag colours. A narrow white tape wraps the hoist.
    let y=uv.y-select(2.,4.,uv.y>3.5);
    let diagonal=uv.x+.32*y;
    let aa=max(.002,fwidth(diagonal));
    let stripe=select(abs(diagonal-.62),abs(abs(diagonal-.62)-.105),uv.y>3.5);
    let halfWidth=select(.105,.048,uv.y>3.5);
    ink=max(saturate(.5+(.028-uv.x)/aa),saturate(.5+(halfWidth-stripe)/aa));
  }else{
    // The printed names are shared with the original trackside sheet.
    // The two pale swatches have dark lettering.
    let id=floor((1.-uv.y)*8.)*2.+floor(uv.x*2.);
    let k=dot(cloth,vec3f(.2126,.7152,.0722));
    ink=select(smoothstep(.23,.84,k),1.-smoothstep(.05,.71,k),id==2.||id==5.);
  }
  return mix(dye,paper,ink)*(1.-.22*scene.eye.w);
}

// BIRD_GEO stores radius and wingspan in different instance axes.
// The centre is fixed. Position and bank both follow the orbit.
fn birdFlight(i:Input,m:mat4x4f)->Out {
  let t=obj.bones[3][0].x;
  let radius=max(1.,length(m[0].xyz));
  let span=length(m[1].xyz);
  let phase=atan2(m[0].z,m[0].x);
  let a=9.*t/radius+phase;
  let radial=vec3f(cos(a),0.,sin(a));
  let heading=vec3f(-radial.z,0.,radial.x);
  let centre=m[3].xyz+radius*radial+vec3f(0.,3.*sin(.3*t+phase),0.);
  let gull=step(.5,span);
  let glide=smoothstep(-.3,.7,sin(.45*t+3.*phase));
  let flap=sin(t*mix(14.,8.,gull)+20.*phase)*mix(1.,glide,gull);
  let bank=atan(81./(9.81*radius));
  let up=vec3f(0.,1.,0.);
  let side=radial*cos(bank)+up*sin(bank);
  let back=up*cos(bank)-radial*sin(bank);
  let bend=sign(i.p.z)*.68*flap;
  let wing=side*cos(bend)+back*sin(bend);
  let tip=sign(i.p.z)*max(0.,abs(i.p.z)-.05);
  let p=centre+span*(heading*i.p.x+side*(i.p.z-tip)+wing*tip);
  let n=back*cos(bend)-side*sin(bend);
  return Out(clipSpace(scene.vp*vec4f(p,1.)),p,n,i.uv,i.color*i.tint,i.p,i.n,i.road);
}
// While the scan loads, the fallback card turns around the tree's root.
fn cityCard(m:mat4x4f,eye:vec3f)->mat4x4f {
  let h=length(m[1].xyz);
  let width=1.07*h;
  let facing=normalize(vec3f(eye.x-m[3].x+.00001,0.,eye.z-m[3].z));
  let right=vec3f(facing.z,0.,-facing.x);
  return mat4x4f(vec4f(right*width,0.),vec4f(0.,h,0.,0.),
                vec4f(facing,0.),m[3]+vec4f(0.,.5*h,0.,0.));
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
  if(kind==17.){
    // G80/4 mesh. Across the diagonal the opening is 80 mm, the wire
    // 4 mm. The horizontal tension cables have a separate 50 cm pitch.
    let wires=vec3f((fp.x+fp.y)*8.418,(fp.x-fp.y)*8.418,fp.y*2.);
    let dw=max(fwidth(wires),vec3f(.0001));
    let widths=vec3f(1./21.,1./21.,.028);
    let phase=fract(wires)+.5*widths;
    let pulse=(cityWire(phase+.5*dw,widths)-cityWire(phase-.5*dw,widths))/dw;
    let mesh=1.-(1.-pulse.x)*(1.-pulse.y);
    // Clip the cables to the mesh. Integrate the projected clip, wire
    // and rope widths before blending, including at oblique angles.
    let foot=max(fwidth(fp),vec2f(.0001));
    let d=abs(fract(fp*vec2f(1.,2.)+.5)-.5)*vec2f(1.,.5);
    let clip=saturate((vec2f(.018,.038)-d)/foot+.5)*min(vec2f(1.),vec2f(.036,.076)/foot);
    let band=min(abs(fp.y-1.07),abs(fp.y-5.96));
    let rope=saturate((.012-band)/foot.y+.5)*min(1.,.024/foot.y);
    let cable=max(max(rope,pulse.z),clip.x*clip.y);
    let coverage=mesh+cable*(1.-mesh);
    let zinc=roadPave(fp*vec2f(.4,1.5));
    let wire=mix(vec3f(.26,.28,.29)*(.71+.58*zinc),vec3f(.105,.114,.123),cable/max(.001,coverage));
    return vec4f(wire*mix(.55,1.,smoothstep(.05,.7,fp.y)),saturate(coverage));
  }
  if(kind==16.){return treeSilhouette(uv);}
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
  if(uv.x< -1.){
    let arc=(-uv.x-2.)*.5*(length(a)+length(c));
    if(uv.y<0.){return vec4f(arc,(uv.y+2.)*h,sd,h);}
    return vec4f(arc,uv.y*h,sd,-h*(.91+.09*n.x));
  }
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
  // A room keeps its fittings and temperature as the view moves across
  // the panes. Offices share cooler overhead light. Homes vary by bay.
  let bulb=select(mix(vec3f(1.,.49,.20),vec3f(.92,.91,.81),r1),
                  mix(vec3f(1.,.75,.55),vec3f(.62,.82,1.),r1),office);
  let lamp=bulb*lit*select(.4,.3,office)*(1.+2.5*night)*(.48+.84*r2);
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
// A second plane 65 cm behind the pane. Fixtures move against the room
// behind them at a different rate from the door stile and transom.
fn shopDisplay(room:vec3f,uv:vec2f,ray:vec2f,size:vec2f,fw:vec2f,sd:f32,night:f32)->vec3f {
  let rack=uv+.65*ray/size;
  let unit=roadHash(vec2f(floor(uv.x*.5),sd*87.));
  let lamp=select(vec3f(.60,.8,1.),vec3f(1.,.60,.28),sd<.72 || unit<.33);
  let width=fw*(1.+.32*abs(ray));
  let cafe=unit<.33;
  let centres=select(vec2f(3.,1.),vec2f(2.,1.),cafe);
  let drop=select(.676,.553,cafe);
  let fixture=bayPulse(rack*centres-vec2f(.39,drop),vec2f(.22,.04),width*centres);
  let pool=saturate(1.-4.3*abs(fract(rack.x*centres.x)-.5)*max(0.,rack.y-.19));
  let display=smoothstep(.19,.29,rack.y)*(1.-smoothstep(drop-.08,drop+.05,rack.y));
  var behind=room*(.14+.24*display)+lamp*pool*pool*display*(.12+.61*night);
  if(cafe){
    // Pendant cords, shaded lamps and a timber counter.
    let wire=bayPulse(rack*centres-vec2f(.491,.58),vec2f(.018,.28),width*centres);
    let counter=saturate((.32-rack.y)/width.y+.5);
    behind=mix(behind,vec3f(.12,.063,.03),counter);
    behind*=1.-wire.x*wire.y;
  }else{
    let shelves=bayPulse(rack*vec2f(4.,7.),vec2f(.088,.125),width*vec2f(4.,7.));
    let shelf=select(shelves.y,max(shelves.y,shelves.x),unit>.66);
    behind*=1.-.88*shelf*display;
    // A partly drawn roller grille on shops closed for the evening.
    if(unit>.79 && night>0.){
      let slat=bayPulse(uv*vec2f(1.,35.),vec2f(1.,.72),fw*vec2f(1.,35.));
      let down=smoothstep(.22,.35,uv.y)*night;
      behind=mix(behind,vec3f(.027,.03,.035),down*(.43+.52*slat.y));
    }
  }
  behind+=lamp*(.36+3.6*night)*fixture.x*fixture.y;
  let frame=bayPulse(uv-vec2f(.26+.42*step(.5,unit),.653),
                     vec2f(.027,.021),fw);
  return behind*(1.-.88*max(frame.x,frame.y));
}
struct Frontage {
  col:vec3f, normal:vec3f, emit:vec3f, glass:f32, ao:f32, sun:f32
}
// Sliding doors meet the same three-metre deck grid as the balconies.
// A household shares a shade colour across two bays. Each roller moves
// independently. Project the screen and the glass at different depths.
fn windowDress(surface:Frontage,u:vec2f,off:vec2f,fw:vec2f,sd:f32,detail:f32,stone:vec3f)->Frontage {
  var out=surface;
  let tenant=roadHash(floor(u*vec2f(.5,1.))+sd*83.);
  let shade=roadHash(floor(u)+sd*157.);
  let screen=u-off*.029;
  let behind=u-off*.06;
  let depth=.77*smoothstep(.47,.95,.58*tenant+.42*shade);
  let roller=bayPulse(screen-vec2f(.06,.84-depth),vec2f(.88,depth),fw);
  let slat=bayPulse(screen*vec2f(1.,44.),vec2f(1.,.27),fw*vec2f(1.,44.)).y;
  let covered=roller.x*roller.y*out.glass*detail;
  let linen=mix(vec3f(.78,.73,.62),vec3f(.32,.43,.43),step(.79,tenant));
  let jamb=bayPulse(behind-vec2f(.488,.754),vec2f(.024,.018),fw);
  let frame=max(jamb.x,jamb.y*step(.46,sd))*detail*out.glass;
  let join=bayPulse(u*vec2f(.5,1.)+vec2f(.02,.073),vec2f(.04,.068),fw*vec2f(.5,1.));
  let belt=select(.32,.61,sd>.66)*join.y;
  let glassTint=mix(vec3f(.024,.047,.061),vec3f(.067,.054,.039),step(.72,sd));
  out.col+=glassTint*(.37+.54*tenant)*out.glass;
  out.col=mix(out.col,select(vec3f(.052,.056,.061),stone*.84,sd>.57),frame);
  out.col=mix(out.col,linen*(.77-.23*slat),covered);
  out.col*=1.-.19*join.x-belt;
  let occlusion=(1.-covered)*(1.-frame);
  out.glass*=occlusion;
  out.emit*=occlusion;
  out.ao*=1.-.22*join.x-.3*join.y;
  return out;
}
fn facade(wall:vec3f,p:vec3f,n:vec3f,v:vec3f,kind:f32,fac:vec4f)->Frontage {
  let tower=kind==11.;
  let house=kind==12.;
  let block=kind==13.;
  let night=scene.sun.w;
  let size=select(select(vec2f(3.,3.),vec2f(3.,3.6),block),
                  select(vec2f(2.8,3.1),vec2f(1.5,3.8),tower),tower||house);
  let pos=fac.xy;
  let sd=round(fac.z*65536.)/65536.;
  let top=abs(fac.w);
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
  let drip=roadPave(pos*vec2f(1.6,.05)+vec2f(sd*30.,0.));
  let rain=smoothstep(.5,.8,drip)*exp(-max(top-pos.y,0.)/7.)*gk;
  let grime=(1.-.28*rise-.16*(1.-smoothstep(0.,.35,pos.y))-.3*rain)*
            (1.-(.10+.15*scene.eye.w)*smoothstep(.49,.8,drip)*gk);
  let tone=.9+.2*roadPave(p.xz/9.+p.y/7.);
  let stone=wall*select(tone*grime,.3,tower);
  let avg=select(vec3f(.15,.13,.11),vec3f(.3,.32,.34),tower)*
          mix(vec3f(.62,.55,.48),vec3f(1.4,1.15,.8),night);
  var out=Frontage(stone,n,vec3f(0.),0.,1.,1.);
  let dx=dpdx(pos)/vec2f(12.,6.);
  let dy=dpdy(pos)/vec2f(12.,6.);
  if(abs(n.y)>.7 || (tower && abs(n.y)>.01)){
    out.col=select(vec3f(.3,.3,.29)*(.8+.4*roadPave(p.xz/4.)),vec3f(.46,.2,.12),house);
    return out;
  }
  if(crown){
    let eave=top-pos.y;
    let coping=1.-smoothstep(.10,.14+fw.y,eave);
    let under=saturate((.09-abs(eave-.23))/fw.y+.5)*min(1.,.18/fw.y);
    out.col=mix(stone*1.15+.04,vec3f(.29,.285,.27),coping);
    out.ao=1.-.58*under;out.sun=1.-.62*under;
    if(night>0. && tower && ((top>40. && sd>.58) || fac.w<0.)){
      let w=max(.05,fw.y);
      let trim=saturate((.42-abs(top-pos.y-.58))/w+.5)*min(1.,.84/w);
      out.emit=select(vec3f(1.,.6,.27),vec3f(.45,.75,1.),sd<.78)*trim*1.5*night;
    }
    if(block && scene.roadInfo.y>.5){
      let wash=select(vec3f(.99,.64,.39),vec3f(.72,.83,.96),floorCode==7.);
      out.emit=wash*night*(.038+.17*under)*(.52+.64*sd);
      out.col=mix(out.col,vec3f(.32,.295,.256),.46*under);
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
    var paint=mix(a.rgb*grime,stone*brightness,plaster)/mix(1.,max(r.a,.35),.6);
    if(block && detail*plaster>0.){
      // Bonded brick and larger stone courses. Integrate the joints as
      // they shrink, so sunlight on the mortar never strobes on a pan.
      let brick=wall.r>1.7*wall.g;
      let course=select(vec2f(1.04,.50),vec2f(.23,.077),brick);
      let row=pos/course;
      let joint=bayPulse(row+vec2f(.5*floor(row.y),0.),vec2f(.011)/course,fw/course);
      let mortar=select(-.24,.43,brick);
      let seam=joint.x+joint.y-joint.x*joint.y;
      paint*=1.+mortar*seam*plaster*detail;
    }
    out.col=mix(paint,vec3f(.015),glass);
    out.glass=glass;
    out.ao=r.a;
    // A normal map filtered across a sash must not bend the whole pane
    // into a mirror ball. Keep the reveal deep but the glass planar.
    let xy=(r.xy*2.-1.)*(1.-.98*glass)*(.48+.52*detail);
    out.normal=normalize(vec3f(tangent.x*xy.x,xy.y,tangent.y*xy.x)+n*sqrt(max(0.,1.-dot(xy,xy))));
    var lit=avg;
    if(detail*glass>0.){lit=mix(avg,roomLight(bp*3.,vec2f(3.),ray,cell,sd,false,night,detail),detail);}
    out.emit=lit*glass*trans;
    if(block && glass>0. && cell.y>.5){
      let tenant=roadHash(cell+sd*119.);
      let blind=smoothstep(.39,.86,tenant)*.59;
      let drop=bp.y-(.83-blind);
      let shade=smoothstep(-fwc.y,fwc.y,drop)*glass*detail*step(.44,tenant);
      let reed=bayPulse(pos*19.,vec2f(1.,.26),fw*19.).y;
      let cloth=mix(vec3f(.19,.195,.19),vec3f(.41,.34,.25),tenant)*(.92-.25*reed);
      out.emit=mix(out.emit*(.58+.64*tenant),cloth*(.22+.22*night),shade);
      out.glass*=1.-.52*shade;
    }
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
    // The same window scan serves city blocks and Riviera houses.
    // Find the jambs from neighbouring glass and fit a louvred leaf
    // to each side. Open and closed leaves share the window's seed.
    if(house && detail>0. && cell.y>.5){
      let shift=vec2f(.19,0.);
      let left=origin+clamp(bp-shift,vec2f(.002),vec2f(.998))*tile;
      let right=origin+clamp(bp+shift,vec2f(.002),vec2f(.998))*tile;
      let gl=textureSampleGrad(tex,linearWrap,left,dx,dy).a;
      let gr=textureSampleGrad(tex,linearWrap,right,dx,dy).a;
      let neighbour=1.-smoothstep(vec2f(.1),vec2f(.3),vec2f(gl,gr));
      let side=abs(neighbour.x-neighbour.y)*(1.-glass);
      let sash=step(.5,bp.x+sign(gl-gr)*shift.x*side);
      let shut=step(.75,roadHash(vec2f(cell.x*2.+sash,cell.y+sd*53.)));
      let amount=mix(side,glass,shut)*detail;
      let paintwork=select(select(vec3f(.12,.22,.14),vec3f(.29,.36,.29),sd>.55),
                           select(vec3f(.27,.17,.10),vec3f(.16,.26,.32),sd>.9),sd>.75);
      let slat=bayPulse(pos*16.,vec2f(1.,.53),fw*16.).y;
      out.col=mix(out.col,paintwork*grime*(.73+.27*slat),amount);
      out.glass*=1.-amount;out.emit*=1.-amount;
      out.normal=normalize(mix(out.normal,n,amount));out.ao=mix(out.ao,1.,amount);
    }
  }else{
    let flat=kind==14.;
    let opening=vec2f(select(.78,.92,sd>.32),.82);
    let pane=select(select(opening,vec2f(.44,.6),block),vec2f(.42,.56),house);
    let box=select(select(pane,vec2f(.94,.78),tower),vec2f(.86,.74),shop);
    let mid=vec2f(.5,select(select(.52,.5,tower),.43,flat));
    let coverage=bayPulse(u-mid+.5*box,box,fwc);
    let win=coverage.x*coverage.y;
    let uv=(pos-off*select(select(.25,.12,tower),.18,flat))/size;
    let frame=vec2f(select(select(.07,.035,tower||shop),.023,flat));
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
        if(shop){lit=shopDisplay(lit,uv,ray,size,fwc,sd,night);}
        lit*=1.-.45*smoothstep(mid.y+box.y*.5-.14,mid.y+box.y*.5,fract(uv.y));
      }
      out.emit=mix(out.emit,lit*glass*trans,detail);
      if(tower){
        let hp=roadHash(floor(u)+sd*917.)-.5;
        let hq=roadHash(floor(u.yx)*1.7+sd*331.)-.5;
        out.normal=normalize(n+vec3f(tangent.x*hp,hq,tangent.y*hp)*.06*detail*win);
      }
    }
    if(flat){out=windowDress(out,u,off,fwc,sd,detail,stone);}
    if(shop && fract(u.y)>.76 && fract(u.y)<.9){
      out.col=select(vec3f(.5,.08,.07),vec3f(.12,.2,.3),roadHash(vec2f(floor(u.x),sd))<.5)*(.8+.2*step(.5,fract(pos.x*2.5)));
      out.glass=0.;out.emit=vec3f(0.);
    }
  }
  if(block && scene.roadInfo.y>.5 && !shop){
    // The commercial street has a two-storey base, deep masonry piers
    // on the kit's bay grid and a recessed attic. The older offices use
    // a narrower vertical order. Integrate the profiles at distance.
    let office=floorCode==7.;
    let brick=wall.r>1.7*wall.g;
    let bay=select(select(6.,9.,sd<.31),3.,office);
    let width=select(select(.40,.68,sd>.55),.66,office);
    let period=vec2f(bay,select(9.,6.,brick));
    let thickness=vec2f(width,select(.27,.40,brick));
    let edge=bayPulse((pos+.5*thickness)/period,thickness/period,fw/period);
    let groove=bayPulse((pos+.5*thickness+vec2f(.29,.33))/period,thickness/period,fw/period);
    let footing=1.-smoothstep(3.1,6.5,pos.y);
    let attic=1.-smoothstep(3.3,4.6,top-pos.y);
    let band=select(edge.y*.78,.16*edge.y,office);
    let pier=max(edge.x,band);
    let recess=max(groove.x,groove.y*select(.65,.16,office))*(1.-pier);
    let tint=select(vec3f(.54,.49,.42),vec3f(.155,.098,.072),brick);
    let surround=mix(stone,tint,select(.41,.63,office));
    let reveal=(1.-.49*recess)*(1.-.42*footing)*(1.-.14*attic);
    out.col=mix(out.col*.89,surround*(1.12+.19*edge.x),pier);
    out.col*=reveal;
    out.glass*=1.-pier;
    out.ao*=1.-.31*recess;
    out.sun*=1.-.37*recess;
    out.normal=normalize(mix(out.normal,n,pier));
    out.emit*=1.-pier;
    if(night>0.){
      let bank=roadHash(vec2f(floor(pos.y/6.),sd*61.));
      let suite=roadHash(floor(pos/vec2f(bay,3.))+sd*29.);
      let light=smoothstep(.42,.76,.63*bank+.37*suite);
      let lamps=select(vec3f(1.,.66,.37),vec3f(.73,.85,1.),office);
      let under=1.-smoothstep(.82,4.5,top-pos.y);
      let wash=.14*under+select(.025,.077,office);
      out.emit=out.emit*mix(.51,1.33,light)+lamps*night*
        (wash*pier+.18*light*trans*out.glass);
    }
  }
  if(night>0. && block && scene.roadInfo.y>.5){
    let lamp=select(vec3f(.56,.78,1.),vec3f(1.,.53,.23),sd<.72)*night;
    if(shop){
      let bars=bayPulse(u+vec2f(.02,-.675),vec2f(.04,.044),fwc)*detail;
      let fixture=step(.37,roadHash(vec2f(floor(u.x*.5),sd*87.)));
      out.emit=(out.emit+lamp*(.019+1.52*fixture*bars.y)*out.glass*trans)*(1.-bars.x);
    }
    let fall=max(0.,1.-abs(pos.y-3.7)*.135);
    let bay=fract(u.x)-.5;
    out.emit+=out.col*(1.-out.glass)*lamp*(.045+.6*fall*fall*(.3+2.4*bay*bay));
  }
  if(tower){
    // A whole office, not each pane, shares the lights and blinds. The
    // average occupancy persists when individual windows become subpixel.
    let floorID=floor(u.y);
    let floorLight=roadHash(vec2f(floorID,sd*173.));
    let tenant=roadHash(vec2f(floor(u.x/8.),floorID)+sd*313.);
    let lease=roadHash(vec2f(floor(floorID/3.),sd*83.));
    let occupied=smoothstep(.34,.72,.47*floorLight+.22*tenant+.31*lease);
    let pattern=1.-smoothstep(.32,1.24,fwc.y);
    let screen=.55*tenant;
    let split=bayPulse(vec2f(u.x*.5+.031,u.y-.85+screen),
                       vec2f(.062,screen),fwc*vec2f(.5,1.));
    let blind=split.y*pattern*out.glass;
    let fins=split.x*step(.46,sd);
    let high=smoothstep(12.,110.,p.y);
    let lamp=mix(vec3f(1.,.64,.36),vec3f(.57,.79,1.),smoothstep(.18,.79,.46*lease+.54*high));
    out.col=mix(out.col,wall*(.13+.075*floorLight+.19*high),.8*out.glass);
    out.col=mix(out.col,vec3f(.32,.325,.32),blind*.4*trans);
    // A ceiling trough runs the breadth of an occupied suite. Its
    // integrated light remains when the individual panes disappear.
    let floorMask=bayPulse(u+vec2f(.015,-.68),vec2f(.030,.125),fwc);
    let row=(.83+1.64*floorMask.y)*(1.-floorMask.x)*(1.-.72*blind);
    let suite=mix(.32,occupied,pattern);
    out.emit=out.emit*mix(.32,.045+.65*occupied,pattern)*(1.-.76*blind)+
             lamp*(.014+.61*suite*row)*night*trans*out.glass;
    out.col=mix(out.col,vec3f(.20,.21,.22),fins);
    out.glass*=1.-fins;out.emit*=1.-fins;
    if(fac.w<0.){
      // Vertical ribs rise past each mechanical floor.
      let pitch=vec2f(4.,11.);
      let frame=bayPulse((u+vec2f(.08,1.))/pitch,vec2f(.16,.96)/pitch,fwc/pitch);
      let panel=max(frame.x,frame.y);
      out.col=mix(out.col,mix(vec3f(.046,.071,.096),vec3f(.44,.43,.41),frame.x),panel);
      out.glass*=1.-panel;
      out.emit*=1.-panel;
    }
  }
  // Slight panel bow and installation tolerances break the continuous
  // mirror across a glazed wall. Fade the distortion with the pane size.
  if(out.glass>0. && detail>0.){
    let pane=fract(u)-.5;
    let tilt=vec2f(roadHash(floor(u)+sd),roadHash(floor(u)+sd+13.))-.5;
    let warp=(pane*.026+tilt*.015)*detail*out.glass;
    out.normal=normalize(out.normal+vec3f(tangent.x*warp.x,warp.y,tangent.y*warp.x));
  }
  return out;
}
struct LandPatch { color:vec3f, normal:vec3f, rough:f32, water:f32 }
// ROOF_GEO shares one unit plan between thin houses and deep towers.
// Pull in each ridge tip so the hip and the long slope have the same pitch.
fn roofPoint(p:vec3f,m:mat4x4f)->vec3f {
  if(p.y<.5){return p;}
  let ridge=max(0.,.56-.56*length(m[2].xyz)/max(.001,length(m[0].xyz)));
  return vec3f(sign(p.x)*ridge,p.yz);
}
fn tiledRoofVertex(i:Input,m:mat4x4f)->Out {
  let q=roofPoint(i.p,m);
  let p=m*vec4f(q,1.);
  let size=vec3f(length(m[0].xyz),length(m[1].xyz),length(m[2].xyz));
  let seed=cityHash(floor(8.*m[3].xz));
  let eaves=.56*size.xz;
  let run=select(eaves.y,min(eaves.x,eaves.y),abs(i.n.x)>.1);
  let horiz=sign(i.n.x)*m[0].xyz/size.x+sign(i.n.z)*m[2].xyz/size.z;
  let n=normalize(horiz*size.y+sign(i.n.y)*run*m[1].xyz/size.y);
  return Out(clipSpace(scene.vp*p),p.xyz,n,i.uv,i.color*i.tint,q*size,i.n,vec4f(eaves,seed,0.));
}
fn pantiles(base:vec3f,p:vec3f,n:vec3f,plan:vec4f,local:vec3f)->LandPatch {
  if(n.y<0.){return LandPatch(base*.42,n,.91,0.);}
  let across=normalize(vec3f(n.z,0.,-n.x)+vec3f(1e-6));
  let downhill=cross(n,across);
  // The scan contains 44 round tiles across and 12 courses down.
  let xy=vec2f(dot(p,across),dot(p,downhill));
  let seed=plan.z;
  let uv=xy/vec2f(44.*.21,12.*.31)+vec2f(seed,fract(seed*17.));
  let seen=textureSample(tex,linearWrap,uv).rgb;
  let clay=seen*(.53+base*1.22);
  let soot=roadPave(xy*.38+7.*seed);
  let color=mix(clay,vec3f(dot(clay,vec3f(.33,.49,.18))),.09+.22*seed);
  var tile=mix(base,color*(.78+.43*seed),select(0.,.86,textureDimensions(tex).x>1u));
  tile*=(.86+.28*soot);
  let edge=plan.xy-abs(local.xz);
  let hip=abs(edge.x-edge.y)*.7071;
  let capDist=select(hip,min(hip,abs(local.z)),edge.x>edge.y);
  let eave=min(edge.x,edge.y);
  let foot=max(.03,length(fwidth(local.xz)));
  let cap=saturate((.13-capDist)/foot+.5)*min(1.,.26/foot);
  let gutter=saturate((.10-eave)/foot+.5)*min(1.,.10/foot);
  tile=mix(tile,base*.94+.043,cap);
  tile=mix(tile,vec3f(.087,.082,.073),gutter)*(.74+.26*smoothstep(.0,.86,eave));
  let detail=(1.-smoothstep(.025,.092,fwidth(xy.x)))*(1.-max(cap,gutter));
  let slope=.59*detail*sin(6.283185*(44.*fract(uv.x)+.362));
  let wet=scene.eye.w;
  return LandPatch(tile*(1.-.19*wet),normalize(n+across*slope),.82-.27*wet,0.);
}
// Limestone outcrops and pines share a world-space field. Project into all
// three planes to keep near-vertical cliffs from smearing into columns.
fn coastEscarpment(base:vec3f,p:vec3f,n:vec3f)->LandPatch {
  let w=n*n;
  let q=p*vec3f(.008,.013,.008);
  let rock=vec3f(textureSample(tex,linearWrap,q.zy).g,
                 textureSample(tex,linearWrap,q.xz).g,
                 textureSample(tex,linearWrap,q.xy).g);
  let grain=dot(rock,w);
  let fine=textureSample(tex,linearWrap,q.xz*3.21+q.y*.55).g;
  let erosion=clamp(2.9*grain+1.7*fine,.24,1.85);
  let bare=smoothstep(.18,.51,1.-abs(n.y)+.34*(erosion-.84)+.09*smoothstep(140.,520.,p.y));
  let limestone=vec3f(.39,.365,.32)*(.18+.94*erosion);
  let canopy=p.xz+p.y*.36;
  let thicket=roadPave(canopy/103.);
  let crown=textureSample(relief,linearWrap,(canopy+vec2f(grain,fine)*8.)/156.);
  let grove=smoothstep(.23,.56,thicket+crown.b*.37-.06);
  let sunlit=saturate(.48+dot(crown.rg-.5,scene.sun.xz)*1.3);
  let pine=mix(vec3f(.013,.028,.018),vec3f(.103,.122,.045),crown.a)
          *(.14+2.07*crown.b)*(.32+1.38*sunlit);
  let scrub=base*(.26+.64*erosion);
  let color=mix(mix(scrub,pine,grove),limestone,bare*(1.-.38*grove));
  return LandPatch(select(base,color,textureDimensions(tex).x>1u),n,1.,0.);
}
// Express scale in metres. Unresolved outcrops and crowns average to
// their surrounding slope instead of sparkling as the camera moves.
fn hillNoise(p:vec2f,span:f32,foot:f32)->f32 {
  return mix(roadPave(p/span),.5,smoothstep(.46,1.14,foot/span));
}
fn highGround(base:vec3f,p:vec3f,n:vec3f,snow:f32,desert:f32)->LandPatch {
  let x=dpdx(p);let y=dpdy(p);
  let foot=max(length(x),length(y));
  // Interpolated grade, not the plane of the current triangle. Oblique
  // projections carry the rock across a vertical ledge without streaks.
  let q=p.xz+vec2f(.71,-.45)*p.y;
  let z=p.zx+vec2f(.39,.82)*p.y;
  let peak=1.-abs(roadPave(q/237.+3.)*2.-1.);
  let ridge=1.-abs(hillNoise(z,68.,foot)*2.-1.);
  let crag=hillNoise(q,22.,foot);
  let crack=hillNoise(z+ridge*9.,7.4,foot);
  let rain=roadPave(p.xz/340.+9.);
  let tilt=1.-abs(n.y);
  let incline=tilt+.25*(rain-.5)+.09*(ridge-.5)+.06*(crag-.5);
  let rock=smoothstep(.16,.46,incline);
  let strata=hillNoise(vec2f(dot(p.xz,vec2f(.074,.35)),p.y+16.*ridge),25.,foot);
  let grain=.59+.23*strata+.28*crag+.18*crack+.12*ridge;
  var color=base;
  var height=0.;
  if(desert>0.){
    // Weathered rock rises out of much smoother, wind-blown sand.
    let dry=smoothstep(45.,128.,p.y+(rain-.5)*66.);
    let face=dry*smoothstep(.01,.24,incline);
    let wash=smoothstep(.27,.68,peak*rain+.18*ridge);
    let sand=base*(.86+.16*rain+.15*strata);
    let cut=mix(vec3f(.25,.142,.085),vec3f(.59,.384,.205),wash)*grain;
    color=mix(sand,cut,face);
    height=face*(12.*peak+6.*ridge+2.*crag)+.8*strata;
  }else if(snow<1.e8){
    let chute=hillNoise(p.xz+vec2f(.09,-.12)*p.y+ridge*18.,85.,foot);
    let scree=smoothstep(.25,.69,peak+.37*(chute-.5)+.33*(crag-.5));
    let rockface=mix(vec3f(.063,.061,.065),vec3f(.27,.251,.242),scree)*grain*(.53+.61*ridge);
    let line=.82*snow+370.*(rain-.5)+120.*(1.-peak);
    let grove=roadPave((p.xz+p.y*.15)/134.)+.29*(ridge-.5)+.29*(crag-.5)+.22*(crack-.5);
    let treeLine=1.-smoothstep(line-176.,line+87.,p.y);
    let pines=smoothstep(.27,.62,grove)*treeLine*(1.-smoothstep(.18,.43,incline));
    let crown=hillNoise(z,4.9,foot);
    let forest=vec3f(.027,.05,.028)*(.21+.7*crown+.62*crack+.42*crag);
    let meadow=mix(base,vec3f(.128,.172,.069),.72*treeLine)*(.56+.42*rain+.25*crack+.21*crag);
    color=mix(mix(meadow,rockface,max(rock,1.-treeLine)),forest,pines);
    // Sheltered channels hold snow below the main snow line. The wind
    // scours projecting spurs, leaving bare rock right up to the crest.
    let runnel=hillNoise(p.xz+vec2f(.064,-.12)*p.y+ridge*14.,38.,foot);
    let shelter=.62*chute+.38*runnel+.31*(ridge-.5)+.23*(crag-.5);
    let drift=p.y+(rain-.5)*495.+481.*(shelter-.5)+130.*(crack-.5);
    let cap=smoothstep(.91*snow,1.04*snow,drift)*(1.-smoothstep(.15,.405,incline+.56*(.5-shelter)));
    let snowpack=vec3f(.84,.87,.93)*(.72+.21*peak+.11*strata+.11*chute);
    color=mix(color,snowpack,cap);
    let cliff=42.*peak*peak+14.*ridge+4.5*crag+1.1*crack;
    height=mix(cliff*(.08+.83*rock+.16*(1.-treeLine)),crag*3.+crown*1.6,pines);
  }else if(obj.bones[0][1].z==0. && obj.bones[0][3].x==0.){
    // Distant tree crowns merge into the hillside before the individual
    // woodlots do. Average the crowns over the pixel footprint on long shots.
    let leaf=hillNoise(z,8.,foot);
    let grove=smoothstep(.34,.65,rain+.23*(ridge-.5)+.12*(crag-.5)+.12*tilt);
    let pasture=base*(.68+.41*strata+.34*crag);
    let wood=vec3f(.028,.052,.024)*(.41+.79*leaf+.33*crag+.18*ridge);
    color=mix(pasture,wood,grove);
    height=grove*(2.1*leaf+2.7*crag)+ridge*2.;
  }else{
    color=mix(base,vec3f(.31,.29,.26)*grain,rock*smoothstep(24.,295.,p.y));
    height=rock*(12.*peak+5.*ridge+2.*crag);
  }
  let r1=cross(y,n);let r2=cross(n,x);let det=dot(x,r1);
  let slope=(dpdx(height)*r1+dpdy(height)*r2)*sign(det)/max(1.e-8,abs(det));
  return LandPatch(color,normalize(n-slope*min(1.,.8/max(length(slope),.001))),1.,0.);
}
fn streetGround(xz:vec2f,d:f32,wet:f32,night:f32)->vec3f {
  let shoulder=1.-smoothstep(10.9,12.3,d);
  let dirt=smoothstep(9.3,11.45,d)*shoulder;
  let grain=roadPave(xz*1.85+13.);
  let tone=roadPave(xz/41.+11.);
  let asphalt=vec3f(.16,.155,.152)*(.82+.25*tone+.16*grain)
             *(1.-.44*dirt)*(1.-.48*wet);
  let slab=xz/.6;
  let line=abs(fract(slab+.5)-.5);
  let fw=max(vec2f(.001),fwidth(slab));
  let seam=(1.-smoothstep(0.,1.,.5*min(line.x/fw.x,line.y/fw.y)))*(1.-smoothstep(.15,.5,max(fw.x,fw.y)));
  let pavingColor=vec3f(.3,.285,.26)*(.9+.2*roadHash(floor(slab)))
                 *(1.-.35*seam)*(.85+.3*roadPave(xz/7.))*(1.-.27*wet);
  // City and harbour share the planner's 2 m texels. The street
  // shoulder wins up to the building line, even through a hairpin.
  let win=obj.bones[2][0];
  let uv=(xz-win.xy)*win.zw;
  if(d>19.5 && win.z>0. && all(uv>vec2f(0.)) && all(uv<vec2f(1.))){
    let grid=textureSampleLevel(tex,canopySampler,uv,0.);
    let mask=saturate((grid-.5)/max(fwidth(grid),vec4f(.001))+.5);
    var color=mix(pavingColor,asphalt,mask.r);
    if(mask.g>0.){
      color=mix(color,vergeGrass(obj.color.rgb,xz,d,length(fwidth(xz)),1.,d),mask.g);
    }
    if(mask.b>0.){
      let size=vec2f(1.2,.8);
      let tile=xz/size+vec2f(.5*floor(xz.y/size.y),0.);
      let joint=bayPulse(tile+.01/size,vec2f(.02)/size,fw*.6/size);
      let stone=vec3f(.42,.39,.34)*(.88+.24*roadHash(floor(tile)))*
                (1.-.48*max(joint.x,joint.y))*(1.-.25*wet);
      color=mix(color,stone,mask.b);
    }
    if(mask.a>0.){
      let fine=1.-smoothstep(.024,.12,length(fw)*.6);
      let gravel=vec3f(.5,.45,.37)*(.85+.3*roadPave(xz/3.))*(1.-.28*wet)*
                 (1.+.22*fine*(roadPave(xz*9.)-.5));
      color=mix(color,gravel,mask.a);
    }
    return color;
  }
  let paved=select(step(12.3,d),.8*smoothstep(.45,.55,roadPave(xz/60.)),d>=19.5);
  return mix(asphalt*(1.+.07*night*shoulder*wet),pavingColor,paved);
}
fn vergeGrass(base:vec3f,xz:vec2f,d:f32,fw:f32,up:f32,offset:f32)->vec3f {
  let field=smoothstep(.3,.75,roadPave(xz/300.));
  let weed=roadPave(xz/5.3+3.);
  let tuft=roadPave(xz*1.85+13.);
  let straw=smoothstep(.54,.8,weed+(tuft-.5)*.48+.18*(1.-smoothstep(8.,12.,d)));
  var color=base*mix(vec3f(.80,.87,.87),vec3f(1.27,1.08,.91),field)*(.74+.52*roadPave(xz/41.+11.));
  color=mix(color,vec3f(.155,.138,.068)*(.52+tuft),straw*.72*(1.-smoothstep(.1,.6,fw)));
  // Opposite mower passes follow the road, including through hairpins.
  // Fade the cut where neighbouring turns disagree on the nearest road.
  let row=offset/3.6+.6*(roadPave(xz/37.)-.5);
  let foot=fwidth(row)+.0001;
  let band=saturate((abs(fract(row)-.5)-.25)/foot+.5);
  // Mowers stop before the wooded bank. Beyond the cut, irregular stands
  // of dry stems and damp undergrowth replace the alternating stripes.
  let swath=roadPave(xz/90.);
  let mown=(1.-smoothstep(26.,80.,d+25.*swath))*smoothstep(.78,.95,up);
  let strawBed=smoothstep(.34,.71,.55*swath+.45*weed);
  let growth=mix(vec3f(.43,.62,.54),vec3f(1.21,1.03,.82),strawBed);
  let cut=1.+.094*smoothstep(5.,11.,offset)*(1.-smoothstep(2.,6.,abs(offset-d)))
    *(2.*band-1.)*(1.-smoothstep(.12,.35,foot));
  let turf=color*mix(growth,vec3f(cut),mown);
  // Tyres tear up the first few inches. Vary the width of the exposed
  // soil independently of the mower so it breaks into patches.
  let grit=roadPave(xz*18.)-.5;
  let edgeDistance=mix(d,offset,1.-smoothstep(1.,4.,abs(offset-d)));
  let lip=edgeDistance-8.-.56*grit-.82*(tuft-.5)-1.6*(weed-.5);
  let scuff=(1.-smoothstep(.09,.58,lip))*(1.-smoothstep(.08,.36,fw));
  let loam=mix(vec3f(.082,.048,.026),vec3f(.244,.176,.082),tuft)*(.96+.71*grit);
  let clippings=roadPave(vec2f(xz.x*31.+xz.y*17.,xz.y*9.-xz.x*5.))-.5;
  return mix(turf,loam,scuff*.83)*(1.+(.32*clippings+.28*grit)*(1.-smoothstep(.03,.16,fw)));
}
fn duneSand(xz:vec2f,n:vec3f,fw:f32,beach:f32)->LandPatch {
  let wind=vec2f(15.,8.)/17.;
  let drift=roadPave(xz/9.);
  let swell=dot(xz,wind)+6.*drift;
  let ripple=dot(xz,wind)*32.+4.5*roadPave(xz*.6);
  let close=1.-smoothstep(.03,.10,fw);
  let mid=1.-smoothstep(.45,1.7,fw);
  let crest=roadPave(xz/160.);
  let grit=roadPave(xz*6.);
  let slope=.041*cos(swell)*mid+.096*cos(ripple)*close;
  let normal=normalize(n+vec3f(wind.x,0.,wind.y)*slope);
  let stripe=roadPave(vec2f(dot(xz,wind)*.21+2.*drift,dot(xz,vec2f(-wind.y,wind.x))*.019));
  let salt=smoothstep(.47,.87,stripe+.34*(grit-.5)*mid);
  let color=mix(vec3f(.45,.262,.134),vec3f(.654,.495,.324),crest)
            *mix(vec3f(.91,.84,.77),vec3f(1.14,1.19,1.26),salt)
            *(1.+.075*sin(swell)*mid+close*(.21*(grit-.5)+.06*sin(ripple)));
  return LandPatch(color*mix(vec3f(1.),vec3f(.52,.56,.61),beach),normal,.91-.55*beach,0.);
}
// As a wave's wavelength approaches a pixel, transfer the unresolved
// slopes to roughness instead of allowing a flickering specular dot.
fn openWater(xz:vec2f,fw:f32,w:f32,port:f32,pond:f32,t:f32)->LandPatch {
  let shelter=max(port,pond);
  let wind=vec2f(15.,8.)/17.;
  let gust=roadPave(xz/150.-wind*t*.008);
  let chop=(.32+1.05*smoothstep(.35,.7,gust))*(1.-.38*shelter)*(1.+.36*scene.eye.w);
  // Wavelengths 5.5, 3.41, 2.1142, 1.3108 m. Angular frequency sqrt(gk).
  let k=vec4f(1.142397,1.842576,2.971898,4.793384);
  let dx=vec4f(.764842,-.989992,.554374,.251260);
  let dz=vec4f(.644218,.141120,-.832267,.967920);
  let wave=1.-smoothstep(vec4f(.68),vec4f(2.52),k*fw);
  let phase=11.*roadPave(xz/8.4+2.)+4.*roadPave(xz/2.6+3.);
  let phases=(dx*xz.x+dz*xz.y)*k-sqrt(9.81*k)*t+phase*vec4f(.53,.74,.92,1.);
  let heights=vec4f(.044,.04,.036,.032)*cos(phases)*wave*chop;
  var slope=vec2f(dot(heights,dx),dot(heights,dz));
  let lost=1.-dot(wave,vec4f(.25));
  let deep=mix(vec3f(.004,.04,.11),vec3f(.015,.056,.064),pond);
  var blue=mix(vec3f(.03,.17,.17),deep,smoothstep(0.,70.,w));
  let exposed=1.-shelter;
  var foam=0.;
  if(exposed>0. && w<102.){
    // Sandbanks and beds of seagrass stay fixed beneath moving waves.
    let floorWide=roadPave(xz/43.+27.);
    let bed=.61*roadPave(xz/14.)+.39*floorWide;
    let depth=max(0.,w+(floorWide-.5)*26.+(bed-.5)*13.);
    let grass=smoothstep(.49,.69,bed)*smoothstep(2.,15.,w);
    let shoal=mix(vec3f(.047,.224,.211),vec3f(.008,.071,.062),grass);
    blue=mix(shoal,deep,smoothstep(0.,80.,depth));
    // Crests travel towards decreasing shore distance. Break up the lip
    // with spray left from the last wave. Quays and ponds stay sheltered.
    if(w<21.){
      let coast=obj.bones[0][0].xy;
      let shoaling=exposed*(1.-smoothstep(3.,21.,w))*(1.-smoothstep(.65,2.8,fw));
      let surge=w*.77+1.68*t+.35*phase;
      let crest=sin(surge);
      let lace=roadPave(xz*.52+coast*t*.36);
      let wash=1.-smoothstep(.24,2.3,w);
      let lip=smoothstep(.84,1.13,crest+.39*(lace-.43));
      foam=shoaling*max(lip,smoothstep(.31,.62,lace)*wash);
      slope+=coast*(.105*shoaling*cos(surge));
    }
  }
  let tint=mix(blue,vec3f(.006,.076,.087),port)*(.90+.20*roadPave(xz/60.-wind*t*.05));
  return LandPatch(mix(tint,vec3f(.48,.55,.54),.68*foam),normalize(vec3f(-slope.x,1.,-slope.y)),
                   .056+.15*lost+.029*chop+.18*foam,1.);
}
// aGrav carries metres from the kerb, lap distance and local trap depth.
// A path that runs wide curves across the strip. Hash its intercept on the
// kerb so the paired tyre marks survive all seven mesh divisions.
fn runoffSurface(k:f32,base:vec3f,p:vec3f,n:vec3f,g:vec3f)->LandPatch {
  let x=g.x;
  let fw=length(fwidth(p.xz));
  let near=1.-smoothstep(.1,.42,fw);
  let intercept=g.y-x*(2.76+.023*x);
  let cell=floor(intercept/52.);
  let seed=cityHash(vec2f(cell,7.));
  let drift=(seed-.48)*min(12.,x)*.86;
  let across=(intercept-52.*cell-10.-30.*seed+drift)/sqrt(1.+pow(2.76+.046*x,2.));
  let wheel=abs(abs(across)-.8);
  let width=max(.04,fwidth(across));
  let lengthM=(.36+.55*cityHash(vec2f(cell,19.)))*max(3.,g.z);
  let trace=(1.-smoothstep(.55*lengthM,lengthM,x))*step(.28,seed)*min(1.,.42/width);
  let rut=saturate((.17-wheel)/width+.5)*trace;
  let grit=roadPave(p.xz*8.4);
  let drag=roadPave(p.xz/6.4+3.);
  let wet=scene.water.y*saturate(.68*scene.roadInfo.w+.67*scene.eye.w);
  if(k==35.){
    // The physical surface switches at RUNOFF.blue. Integrate each colour
    // over the pixel so the 60 cm black separators remain stable in motion.
    let split=obj.surface.w*g.z;
    let q=vec2f(x/3.,(x-split)/2.4);
    let bands=bayPulse(q,vec2f(.80,.75),max(fwidth(q),vec2f(.0001)));
    let red=saturate((x-split)/max(.01,fwidth(x-split))+.5);
    let paint=mix(vec3f(.047,.222,.497),vec3f(.44,.047,.039),red);
    let abrasive=.78+.36*drag+.24*(grit-.5)*near;
    let tar=vec3f(.098,.097,.095)*(.84+.32*roadPave(p.xz/23.));
    let dust=smoothstep(.55,.81,roadPave(p.xz/2.7+7.));
    let band=mix(bands.x,bands.y,red);
    // Paint wears through first beside the kerb and on the tyre paths.
    let edge=1.-smoothstep(.1,2.8,x+drag-.5);
    let chip=smoothstep(.56,.82,grit+.12*drag)*near;
    let wear=saturate(.06+.24*dust+.21*edge+chip*(.22+.42*edge+.25*rut));
    let albedo=mix(tar,paint*abrasive,band*(1.-wear))*(1.-.31*dust)*(1.-rut*(.49-.18*grit));
    return LandPatch(albedo*(1.-.29*wet),n,.76+.07*band-.45*wet,0.);
  }
  // Normalised detail scans have a neutral grey mean. Give the stones
  // back their colour, then turn a second sample to break up tiling.
  var stones=base*vec3f(.61,.67,.83);
  if(obj.flags.w>0.){
    let uv=vec2f(dot(p.xz,vec2f(.8,.6)),dot(p.xz,vec2f(-.6,.8)))/6.075;
    let coarse=textureSample(tex,linearWrap,uv).g*2.;
    stones=base*vec3f(.377,.325,.255)*mix(1.,coarse,.46);
  }
  let teeth=x*9.+1.53*roadPave(p.xz/3.);
  let rake=.086*sin(teeth)*near+.077*sin(5.*teeth)*(1.-smoothstep(.016,.085,fw));
  let rows=sin(x*2.06+1.24*drag);
  // The car cuts the aggregate at its actual contact patches (showRuts).
  let ripple=sin(15.*x+2.36*drag)*near;
  let churn=roadPave(vec2f(x*.37,g.y*.084)+drag*.49);
  stones*=(.76+.35*drag+.17*churn)*(1.+rake+.055*rows+.068*ripple);
  let dust=1.-smoothstep(.0,1.65,x+.76*roadPave(p.xz));
  let bank=1.-smoothstep(0.,1.24,g.z-x);
  stones=mix(stones,vec3f(.128,.112,.103),.53*dust);
  stones*=(1.-.32*bank)*(1.-.27*wet);
  return LandPatch(stones,n,.97-.12*wet,0.);
}
fn venueLand(k:f32,base:vec3f,p:vec3f,n:vec3f,rough:f32,strip:vec4f,local:vec3f)->LandPatch {
  if(k==32.){return coastEscarpment(base,p,n);}
  if(k==33.){return pantiles(base,p,n,strip,local);}
  if(k==34. || k==35.){return runoffSurface(k,base,p,n,strip.xyz);}
  let data=obj.bones[0];
  let xz=p.xz;
  let fw=length(fwidth(xz));
  if(k==31.){return highGround(base,p,n,data[3].y,data[1].w);}
  let time=obj.bones[3][0].x;
  if(k==29.){return openWater(xz,fw,select(86.,26.,obj.surface.x==29.),0.,1.,time);}
  let uv=(xz-scene.groundWin.xy)*scene.groundWin.zw;
  var ground=vec4f(1.,0.,0.,0.);
  if(all(uv>=vec2f(0.)) && all(uv<=vec2f(1.))){
    ground=textureSampleLevel(groundDistance,canopySampler,uv,0.);
  }
  let d=ground.x*320.;
  let town=data[3].x;
  let sea=data[1].z;
  let desert=data[1].w;
  var land=LandPatch(base,n,rough,0.);
  if(town<1.){
    let offset=abs(dot(ground.ba,vec2f(255.,255./256.))-128.);
    land.color=vergeGrass(base,xz,d,fw,n.y,offset);
  }
  var sand=0.;
  if(desert>0.){sand=desert*smoothstep(26.,46.,d+(roadPave(xz/23.)-.5)*24.);}
  var damp=0.;
  var water=0.;
  var port=0.;
  var w=0.;
  if(sea>0. && ground.y<=.5 && d>51.){
    // Match shoreDistance and the exclusion band around the track.
    let shore=data[0];
    let h=data[2];
    let q=xz-data[1].xy;
    let u=dot(q,vec2f(-shore.y,shore.x));
    let edge=dot(q,shore.xy)-shore.z-150.*sin(u/700.+shore.w)-60.*sin(u/230.+2.3*shore.w);
    w=min(edge+(roadPave(xz/17.)-.5)*6.,d-70.);
    port=h.w*(1.-smoothstep(h.y-10.,h.y+10.,abs(u-h.x)))*(1.-smoothstep(h.z-10.,h.z+6.,w));
    let surge=.34*sin(1.68*time+.31*u)*(1.-port);
    water=sea*smoothstep(-.5,.5,w+surge)*smoothstep(70.,70.5,d);
    sand=sea*smoothstep(-16.,-9.,w);
    damp=smoothstep(-4.,-.5,w);
  }
  if(town>0. && water<1.){
    let wet=scene.roadInfo.w;
    let street=streetGround(xz,d,wet,scene.sun.w);
    land.color=mix(land.color,street,town);
    land.rough=mix(rough,.36+.19*roadPave(xz/5.3+3.),wet*town*(1.-smoothstep(12.,19.,d)));
  }
  if(sand>0. && water<1.){
    let beach=duneSand(xz,n,fw,damp);
    land.color=mix(land.color,beach.color,sand);
    land.normal=normalize(mix(n,beach.normal,sand));
    land.rough=mix(land.rough,beach.rough,sand);
  }
  if(water>0.){
    let bay=openWater(xz,fw,w,port,0.,time);
    land.color=mix(land.color,bay.color,water);
    land.normal=normalize(mix(land.normal,bay.normal,water));
    land.rough=mix(land.rough,bay.rough,water);
    land.water=water;
  }
  return land;
}
// Follow the reflection into the previous frame for quay and boat
// silhouettes. Off-screen rays and camera cuts see the same sky as the car.
fn waterSky(p:vec3f,r:vec3f,n:vec3f,rough:f32,env:vec3f)->vec3f {
  let sky=mix(skyHorizon(r),skyLight(r,rough,env),smoothstep(-.025,.08,r.y));
  let prev=obj.bones[1];
  let a=prev*vec4f(p,1.);
  let b=prev*vec4f(r,0.);
  if(scene.film.z<.5 || r.y<.012 || a.w<.7 || a.w>850. || b.w<.045){return sky;}
  var t=max(.6,.044*a.w);
  var lo=0.;
  for(var j=0;j<6;j++){
    let q=a+b*t;
    let uv=q.xy/q.w*vec2f(.5,-.5)+.5;
    if(any(uv<=vec2f(.001)) || any(uv>=vec2f(.999))){break;}
    let dz=roadDepth(uv)-q.w;
    if(dz<0. && lo>0.){
      var hit=uv;
      var gap=dz;
      for(var s=0;s<3;s++){
        let mid=.5*(lo+t);
        let test=a+b*mid;
        let st=test.xy/test.w*vec2f(.5,-.5)+.5;
        let delta=roadDepth(st)-test.w;
        if(delta>0.){lo=mid;}else{t=mid;gap=delta;hit=st;}
      }
      let rim=min(hit,1.-hit);
      let weight=smoothstep(-1.6-.036*a.w,0.,gap)*smoothstep(0.,.058,min(rim.x,rim.y));
      let clarity=1.-smoothstep(.05,.21,length(n.xz));
      return mix(sky,textureSampleLevel(history,canopySampler,hit,0.).rgb,.82*weight*clarity);
    }
    lo=t;t*=2.08;
  }
  return sky;
}
// Return the worn colour and micro-roughness of paint, concrete or cloth.
fn streetMaterial(k:f32,albedo:vec3f,p:vec3f,n:vec3f,uv:vec2f,rough:f32,wet:f32)->vec4f {
  let P=p.xz;
  let fw=length(fwidth(P));
  var c=albedo;
  if(k==19.){
    let q=uv*vec2f(1.5,2.);
    let near=1.-smoothstep(.04,.2,fw);
    let grit=1.+.07*(roadPave(P*4.8)-.5)*near;
    c*=grit*mix(vec3f(1.),vec3f(.55,.55,.58),smoothstep(.55,.8,roadPave(P/2.6+1.))*.7);
    c*=1.-.31*smoothstep(.5,.85,roadPave(q*vec2f(5.,.35)+3.))*(.4+.6*near);
    c=mix(c,vec3f(.36,.33,.28),.25*smoothstep(.45,.8,roadPave(P/3.1+8.)));
    // The tyre rides up a bevel and back down. Keep the black transfer
    // and the finer scuffs on the same sweep across the painted blocks.
    let wheel=q.x+.71*(roadPave(vec2f(q.y/9.,7.))-.5);
    let scar=smoothstep(.48,.75,roadPave(vec2f(wheel*17.,q.y*4.)))*near;
    let black=smoothstep(.49,.76,roadPave(vec2f(wheel*3.7,q.y*.18)));
    c=mix(c,vec3f(.24,.22,.2),scar*black*.66)*(1.-black*(.16+.24*scar));
    let lip=min(q.x,1.5-q.x);
    let chip=roadPave(P*4.5);
    let edge=1.-smoothstep(.03,.25,lip);
    let wear=edge*smoothstep(.28,.79,chip+.13*black);
    c=mix(c,vec3f(.22,.21,.195),wear*(.26+.35*near));
    let joint=abs(fract(uv.y+.5)-.5)*2.;
    let dust=roadPave(P*29.);
    let pit=near*smoothstep(.735,.96,dust+.18*edge+.22*scar);
    let seam=saturate((.012+.008*chip-joint)/max(.001,fw)+.5)*min(1.,.032/max(.001,fw));
    c=mix(c,vec3f(.117,.105,.087)*(.53+chip),pit);
    c*=(1.-.19*wet)*(1.-(.68+.17*wet*chip)*seam)*(1.+.32*(dust-.5)*near);
    c*=1.-.45*(1.-smoothstep(.014,.07,lip))*near;
    if(scene.roadInfo.y>.5){
      let exposed=(1.-smoothstep(.015,.085,lip+.16*(chip-.5)))*near;
      c=mix(c,vec3f(.24,.23,.22),exposed*.85);
      if(near>0.){
        // Recesses for the anchors of each removable two-metre section.
        let bolt=length(vec2f(lip-.27,joint-.16));
        let socket=(1.-smoothstep(.016,.037+fw*.3,bolt))*near;
        c=mix(c,vec3f(.035+.125*(1.-smoothstep(.008,.018,bolt))),socket);
      }
    }
    return vec4f(c,(rough+.08*wear-.06*black)*(1.-wet*(.41+.16*chip)));
  }
  if(k==20.){
    let near=1.-smoothstep(.05,.3,fw);
    let stain=smoothstep(.6,.8,roadPave(P*2.3+4.))*near;
    c*=(.86+.14*roadPave(P/1.7))*(1.-.38*stain)*(1.-.16*wet);
    // The paint chips first at the edges, exposing rough asphalt.
    let grit=roadPave(P*30.);
    let edge=1.-smoothstep(.012,.16,min(uv.x,1.-uv.x));
    let chip=smoothstep(.66,.88,grit+.23*edge+.12*stain)*(1.-smoothstep(.015,.067,fw));
    let scuff=roadPave(vec2f(uv.x*3.,uv.y*7.));
    c*=1.+.14*(grit-.5)*(1.-smoothstep(.01,.04,fw))-.09*edge-.22*scuff*near;
    return vec4f(mix(c,vec3f(.087,.083,.078),chip),rough*(1.-wet*(.39+.25*scuff)));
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
// All three views use the same species and atlas directions.
const NATIVE_TREE_VIEW = `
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
fn treeSilhouette(uv:vec2f)->vec4f {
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
fn treeRight(d:vec3f,x:vec3f)->vec3f {
  let r=vec3f(d.z,0.,-d.x);
  return select(x,normalize(r),length(r)>.001);
}
fn treeCell(look:vec3f,count:f32)->vec2f {
  let hp=look.xz/dot(abs(look),vec3f(1.));
  return (vec2f(hp.x+hp.y,hp.x-hp.y)*.5+.5)*(count-1.);
}
fn treeCorner(axes:mat3x3f,cell:vec2f,count:f32,corner:vec3f)->vec2f {
  let xy=cell/(count-1.)*2.-1.;
  let xz=vec2f(xy.x+xy.y,xy.x-xy.y)*.5;
  let normal=axes*normalize(vec3f(xz.x,1.-abs(xz.x)-abs(xz.y),xz.y));
  let side=treeRight(normal,axes[0]);
  return vec2f(dot(corner,side),dot(corner,cross(normal,side)))+.5;
}
fn treeTint(yaw:vec2f)->vec3f{
  return mix(vec3f(.68,.81,.87),vec3f(1.37,1.14,.78),fract(dot(yaw,vec2f(43.7,17.3))));
}
`;
const NATIVE_TREES = NATIVE_TREE_VIEW + `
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
// One front reaches the grass and canopy at the same time.
fn windPulse(xz:vec2f,t:f32)->f32 {
  let phase=dot(xz,vec2f(15.,8.)/17.)*.151;
  let gust=.5+.5*sin(.91*t-phase);
  return .18+.62*gust*gust+.20*sin(2.27*t+4.73*phase);
}
// The same seeded root drives the mesh, distant card and both shadows.
// Shear about the root so the card's interpolated trunk stays planted.
fn treeWind(p:vec4f,root:vec3f,leaf:bool)->vec4f {
  let t=obj.bones[3][0].x;
  let wind=vec2f(15.,8.)/17.;
  let sway=windPulse(root.xz,t);
  let height=p.y-root.y;
  let tilt=(.005+.014*scene.eye.w)*sway;
  var d=height*tilt;
  if(leaf){
    d+=saturate(height*.54)*tilt*sin(dot(p.xyz,vec3f(.83,1.14,.46))-5.7*t);
  }
  return p+vec4f(wind.x*d,0.,wind.y*d,0.);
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
  let p=root+obj.model*vec4f(offset+corner*select(0.,2.*span,fade>0.),0.);
  let world=treeWind(p,root.xyz,false).xyz;
  let at=treeCell(look,count);
  let oneView=sunView || distance(center,scene.eye.xyz)>=90.;
  var cell=min(floor(at),vec2f(count-2.));
  let f=at-cell;
  if(oneView){cell+=select(vec2f(0.),vec2f(1.),f>vec2f(.5));}
  var uv:array<vec2f,4>;
  for(var j=0u;j<4u;j++){
    if(oneView && j>0u){break;}
    uv[j]=treeCorner(axes,cell+vec2f(f32(j&1u),f32(j>>1u)),count,corner);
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
struct Branch {
  @builtin(position) clip:vec4f,
  @location(0) uv:vec2f, @location(1) @interpolate(flat) fade:f32
}
`;
const NATIVE_TREE_CUTOUTS = `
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
  let tint=treeTint(i.yaw);
  let range=obj.bones[0][2].xy;
  let ao=mix(.3,1.,smoothstep(range.x,range.y,nor.a));
  let n=nor.xyz*2.-1.;
  let normal=vec3f(i.yaw.x*n.x-i.yaw.y*n.z,n.y,i.yaw.y*n.x+i.yaw.x*n.z);
  return finishSurface(Out(i.clip,i.world,normal,vec2f(0.),albedo.rgb*tint,
    vec3f(0.),vec3f(0.),vec4f(ao,i.fade.z,0.,0.)),true);
}
@vertex fn branchCaster(i:Input)->Branch{
  let m=worldMatrix(i);
  let p=treeWind(m*vec4f(i.p,1.),m[3].xyz,obj.flags.y>0.);
  return Branch(clipSpace(scene.light*p),i.uv,treeFade(m[3].xyz));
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
