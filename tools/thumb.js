// Right glove, in wheel coordinates (mm). Mirror z for the left thumb.
// The nail faces +a, the pad faces -a, and a × b points toward the tip.
function thumbSections(reach=0) {
  const add=(v,u,t=1)=>v.map((x,i)=>x+t*u[i]);
  const sub=(v,u)=>add(v,u,-1);
  const unit=(v,r=1)=>v.map(x=>x*r/Math.hypot(...v));
  const dot=(v,u)=>v.reduce((s,x,i)=>s+x*u[i],0);
  const cross=([a,b,c],[x,y,z])=>[b*z-c*y,c*x-a*z,a*y-b*x];
  // The heel stays on the grip. Roll the proximal and distal phalanges
  // around the knuckle and the IP joint as the pad meets the roller.
  // The corner is a construction point. Section 10 is the MCP center.
  const cmc=[-71,7,138], corner=[-25.62,32,121];
  const base=unit(sub(corner,cmc));
  const proximal=unit([-8.88+.72*reach,3-3*reach,-27.8]);
  const distal=unit([-2+1.5*reach,-19-4*reach,-16+3*reach]);
  const ip=add(corner,proximal,29.4);
  const tip=add(ip,distal,25);
  // Round the inside of each bend. Straight segments meet the arcs
  // tangentially so the cloth can't double back through a knuckle.
  function bend(joint,u,v,r) {
    const c=dot(u,v), angle=Math.acos(c), d=r*Math.tan(angle/2);
    const start=add(joint,u,-d), normal=unit(add(v,u,-c));
    return f=>{
      const a=angle*f;
      return add(add(start,u,r*Math.sin(a)),normal,r*(1-Math.cos(a)));
    };
  }
  const first=bend(corner,base,proximal,16.8);
  const last=bend(ip,proximal,distal,13.5);
  const sections=[];
  function ring(p,depth,width,lift) {
    sections.push({p,depth,width,lift});
  }
  // Thenar mound, web and first knuckle. Radii include glove fabric.
  for(const [s,h,w] of [[-9,.2,.2],[0,12,13],[7,16,18],[15,18,21],[23,17,20],[29,16,18]])
    ring(add(cmc,base,s),h,w,1.1);
  for(const [i,h,w] of [[0,15,16],[1,14.8,15.6],[2,14.4,15],[3,14.1,14.4],[4,14,14.4],[5,13.2,13.5],[6,11.8,12.5],[7,11.2,11.8],[8,11,11.4]])
    ring(first(i/8),h,w,1.1-i*.065);
  // Section 18 spans the IP joint. Bodyspace, table 5.1 gives 22 mm depth and 23 mm width
  // for a median male thumb. Allow 1 mm of cloth on either side.
  for(const [i,h,w] of [[0,10.8,11.1],[1,11,11.3],[2,11.6,11.8],[3,11.9,12.1],[4,11.5,11.9],[5,10.9,11.1],[6,10.3,10.6]])
    ring(last(i/6),h,w,.58-i*.07);
  // Wide, blunt pad under the nail. Round the end in both planes.
  for(const [s,h,w] of [[12,9.8,10.3],[9,9.6,9.9],[6,8.9,9.3],[4,7.6,8.2],[2,5.7,6.6],[.7,4,4.6],[.15,1.9,2.1],[0,.1,.1]])
    ring(add(tip,distal,-s),h,w,.16);
  return sections.map(({p,depth,width,lift},i)=>{
    const t=unit(sub(sections[i+1]?.p||p,sections[i-1]?.p||p));
    const side=unit(cross(t,[-1,lift,0]));
    return {p,a:unit(cross(side,t),depth),b:unit(side,width)};
  });
}
