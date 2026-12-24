// Tileable noise shared by the offline material bakers.
const {abs,min,max,floor,imul}=Math, fract=x=>x-floor(x), mod=(x,n)=>x-floor(x/n)*n;
function hash(x,y) {
  let h=imul(x,374761393)+imul(y,668265263);
  h=imul(h^(h>>>13),1274126177);
  return ((h^(h>>>16))>>>0)/4294967296-.5;
}
function noise(u,v,w,h=w) {
  const x=u*w,y=v*h,i=floor(x),j=floor(y), a=fract(x),b=fract(y);
  const at=(dx,dy)=>hash(mod(i+dx,w),mod(j+dy,h));
  const line=k=>at(0,k)+(at(1,k)-at(0,k))*a*a*(3-2*a);
  return line(0)+(line(1)-line(0))*b*b*(3-2*b);
}
const edge=x=>abs(fract(x+.5)-.5), sat=x=>min(1,max(0,x));
export {hash,noise,edge,sat,fract,mod};
