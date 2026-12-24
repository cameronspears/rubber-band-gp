// Compact support clay brushes and wheel occupancy. All distances are mm.
#include <cmath>
#include <algorithm>
#include <vector>
using namespace std;
using V=double __attribute__((ext_vector_type(3)));
V fetch(const double* p){return {p[0],p[1],p[2]};}
double dot(V a,V b){V q=a*b;return q.x+q.y+q.z;}
V cross(V a,V b){return a.yzx*b.zxy-a.zxy*b.yzx;}
double len(V p){return sqrt(dot(p,p));}
double sat(double u){return clamp(u,0.,1.);}
double lo(double a,double b,double r){
 double t=max(r-abs(a-b),0.);
 return min(a,b)-.25*t*t/r;
}
extern "C" void sweep(int* shape,double *o,double h,float* field,int count,double* row,double blend){
 // Distance to a loft with an elliptic cross-section normal to each segment.
 // Cache the union of the strokes first to keep the radius independent of resolution.
 bool finger=blend<0; blend=abs(blend);
 int nx=shape[0],ny=shape[1],nz=shape[2];
 V origin=fetch(o);
 int a=nx,b=ny,c=nz,d=0,e=0,f=0;
 for(int s=0;s<count;s++){
   double* t=row+s*12;
   V p=(fetch(t)-origin)/h;
   double r=(max({t[9],t[10],t[11]})+blend+3)/h;
   a=min(a,max(0,int(p.x-r)));b=min(b,max(0,int(p.y-r)));c=min(c,max(0,int(p.z-r)));
   d=max(d,min(nx,int(p.x+r+1)));e=max(e,min(ny,int(p.y+r+1)));f=max(f,min(nz,int(p.z+r+1)));
 }
 if(a>=d||b>=e||c>=f)return;
 vector<float> work((d-a)*(e-b)*(f-c),100);
 for(int s=0;s<count;s++){
  double* t=row+s*12;
  V center=fetch(t),u=fetch(t+3),v=fetch(t+6),w=cross(u,v),R=fetch(t+9);
  V p=(center-origin)/h;
  V reach=(u*u*R.x*R.x+v*v*R.y*R.y+w*w*R.z*R.z);
  for(int l=0;l<3;l++)reach[l]=(sqrt(reach[l])+blend+2)/h;
  u/=R.x;v/=R.y;w/=R.z;
  double factor=min({R.x,R.y,R.z});
  for(int i=max(a,int(p.x-reach.x));i<min(d,int(p.x+reach.x+1));i++)
   for(int j=max(b,int(p.y-reach.y));j<min(e,int(p.y+reach.y+1));j++){
    V rel=origin+V{double(i)*h,double(j)*h,0.}-center;
    V base={dot(rel,u),dot(rel,v),dot(rel,w)},z={u.z*h,v.z*h,w.z*h};
    int addr=((i-a)*(e-b)+(j-b))*(f-c)-c;
    for(int k=max(c,int(p.z-reach.z));k<min(f,int(p.z+reach.z+1));k++){
      V x=base+z*double(k);
      if(finger){
        // Broader plane over bone, more volume in pulp below it.
        double lateral=x.y*x.y;
        x.z+=x.z>0 ? .026-.133*min(.78,lateral) : .065;
      }
      double r=len(x);
      double dist=(r-1.)*r/max(1e-7,len(x/R));
      if(r<.5)dist=min(dist,-.50*factor);
      work[addr+k]=min(work[addr+k],float(dist));
    }
   }
 }
 int l=0;
 for(int i=a;i<d;i++)for(int j=b;j<e;j++)for(int k=c;k<f;k++){
  int idx=(i*ny+j)*nz+k;
  double t=work[l++];if(t<blend+2)field[idx]=lo(field[idx],t,blend);
 }
}
extern "C" void fill(int* shape,double *o,double h,signed char* field,int n,double* triangles){
 int nx=shape[0],ny=shape[1],nz=shape[2];
 V origin=fetch(o);
 for(int l=0;l<n;l++){
  double* t=triangles+l*9;
  V a=(fetch(t)-origin)/h,b=(fetch(t+3)-origin)/h,c=(fetch(t+6)-origin)/h;
  V u=b-a,v=c-a;
  double det=u.y*v.z-u.z*v.y;
  if(abs(det)<1e-12)continue;
  for(int j=max(0,int(ceil(min({a.y,b.y,c.y}))));j<=min(ny-1,int(max({a.y,b.y,c.y})));j++)
   for(int k=max(0,int(ceil(min({a.z,b.z,c.z}))));k<=min(nz-1,int(max({a.z,b.z,c.z})));k++){
    double s=((j-a.y)*v.z-(k-a.z)*v.y)/det,r=(u.y*(k-a.z)-u.z*(j-a.y))/det;
    if(s>=0&&r>=0&&s+r<=1){
     int i=max(0,int(ceil(a.x+s*u.x+r*v.x)));
     if(i<nx)field[(i*ny+j)*nz+k]+=(det<0?1:-1);
    }
   }
 }
}
// Narrow phase tests use original triangles, without sampling a distance field.
double segment(V x,V a,V b){
 V u=b-a;
 return len(x-a-u*sat(dot(x-a,u)/max(1e-20,dot(u,u))));
}
double distanceTo(V p,V a,V b,V c){
 V n=cross(b-a,c-a);
 if(dot(n,cross(b-a,p-a))>=0&&dot(n,cross(c-b,p-b))>=0&&dot(n,cross(a-c,p-c))>=0)
    return abs(dot(p-a,n))/max(1e-15,len(n));
 return min({segment(p,a,b),segment(p,b,c),segment(p,c,a)});
}
bool pierce(V p,V q,V a,V b,V c){
 V u=b-a,v=c-a,d=q-p,t=p-a,h=cross(d,v);
 double k=dot(u,h);
 if(abs(k)<1e-11)return false;
 double x=dot(t,h)/k;if(x<0||x>1)return false;
 V w=cross(t,u);
 double y=dot(d,w)/k;if(y<0||x+y>1)return false;
 double z=dot(v,w)/k;return z>=0&&z<=1;
}
extern "C" void check(int np,double* pts,int nf,int* faces,int nt,double* tris,double* distances,int* ids,int* hits){
 const int N=72;const double size=4.;
 vector<vector<int>> bins(N*N*N);
 auto cell=[=](V q,int i){return clamp(int((q[i]+(i==2?10:160))/size),0,N-1);};
 for(int l=0;l<nt;l++){
  V a=fetch(tris+l*9),b=fetch(tris+l*9+3),c=fetch(tris+l*9+6);
  if(max({a.z,b.z,c.z})<35)continue;
  int low[3],hi[3];
  for(int i=0;i<3;i++){
   low[i]=min({cell(a-2.,i),cell(b-2.,i),cell(c-2.,i)});
   hi[i]=max({cell(a+2.,i),cell(b+2.,i),cell(c+2.,i)});
  }
  for(int i=low[0];i<=hi[0];i++)for(int j=low[1];j<=hi[1];j++)for(int k=low[2];k<=hi[2];k++)
    bins[(i*N+j)*N+k].push_back(l);
 }
 auto bucket=[&](V p)->const vector<int>&{return bins[(cell(p,0)*N+cell(p,1))*N+cell(p,2)];};
 for(int i=0;i<np;i++){
   V p=fetch(pts+3*i);distances[i]=2.;ids[i]=-1;
   for(int l:bucket(p)){
    double* t=tris+9*l;
    double d=distanceTo(p,fetch(t),fetch(t+3),fetch(t+6));
    if(d<distances[i]){distances[i]=d;ids[i]=l;}
   }
 }
 for(int i=0;i<nf;i++){
   V a=fetch(pts+3*faces[i*3]),b=fetch(pts+3*faces[i*3+1]),c=fetch(pts+3*faces[i*3+2]);
   if(min({distances[faces[3*i]],distances[faces[3*i+1]],distances[faces[3*i+2]]})>max({len(a-b),len(a-c),len(b-c)}))continue;
   V mid=(a+b+c)/3.;
   int r=int(max({len(a-mid),len(b-mid),len(c-mid)})/size)+1;
   V ext=max({len(a-mid),len(b-mid),len(c-mid)})<=1.99?V{0,0,0}:V{1,1,1}*double(r)*size;
   hits[i]=0;
   for(int x=cell(mid-ext,0);x<=cell(mid+ext,0);x++)
    for(int y=cell(mid-ext,1);y<=cell(mid+ext,1);y++)
     for(int z=cell(mid-ext,2);z<=cell(mid+ext,2);z++)
      for(int l:bins[(x*N+y)*N+z]){
       double* p=tris+l*9;
       V d=fetch(p),e=fetch(p+3),g=fetch(p+6);
       if(pierce(a,b,d,e,g)||pierce(b,c,d,e,g)||pierce(c,a,d,e,g)||pierce(d,e,a,b,c)||pierce(e,g,a,b,c)||pierce(g,d,a,b,c)){hits[i]=1;break;}
      }
 }
}

// Adjacent triangles share edges. Only count penetration by non-neighbours.
extern "C" void selfHits(const double* pts,int nf,const int* faces,int* hits){
 const int N=148;
 vector<vector<int>> bins(N*N*N);
 auto cell=[=](V q,int i){return clamp(int((q[i]+(i==2?0:143))/1.6),0,N-1);};
 for(int l=0;l<nf;l++){
  auto face=faces+3*l;
  V a=fetch(pts+3*face[0]),b=fetch(pts+3*face[1]),c=fetch(pts+3*face[2]);
  int low[3],hi[3];
  for(int i=0;i<3;i++){
   low[i]=min({cell(a,i),cell(b,i),cell(c,i)});
   hi[i]=max({cell(a,i),cell(b,i),cell(c,i)});
  }
  for(int i=low[0];i<=hi[0];i++)for(int j=low[1];j<=hi[1];j++)for(int k=low[2];k<=hi[2];k++){
   auto& bucket=bins[(i*N+j)*N+k];
   for(int t:bucket){
    auto p=faces+3*t;
    bool adjacent=false;
    for(int y=0;y<3;y++)for(int x=0;x<3;x++)adjacent|=p[y]==face[x];
    if(adjacent)continue;
    V d=fetch(pts+3*p[0]),e=fetch(pts+3*p[1]),g=fetch(pts+3*p[2]);
    if(pierce(a,b,d,e,g)||pierce(b,c,d,e,g)||pierce(c,a,d,e,g)||pierce(d,e,a,b,c)||pierce(e,g,a,b,c)||pierce(g,d,a,b,c))hits[l]=hits[t]=1;
   }
   bucket.push_back(l);
  }
 }
}
// Diffuse visibility of the scan, with and without the wheel in place.
extern "C" void light(int nv,int nh,int nf,int fh,const double* v,const double* n,const int* f,float* solo,float* full,int samples){
 constexpr int W=1600;
 vector<float> depth(W*W);
 vector<V> p(nv);
 vector<double> total(nv);
 for(int k=0;k<samples;k++){
  double t=(k+.5)*2/samples-1,r=sqrt(1-t*t),a=k*2.39996322972865;
  V z={r*cos(a),t,r*sin(a)},x={-sin(a),0,cos(a)},y=cross(z,x);
  for(int i=0;i<nv;i++){
   V u=fetch(v+3*i)-V{-17,-14,27};
   p[i]={W*.5+4*dot(u,x),W*.5+4*dot(u,y),dot(u,z)};
  }
  fill(depth.begin(),depth.end(),-1000.f);
  for(int phase=0;phase<2;phase++){
   for(int i=phase?fh:0;i<(phase?nf:fh);i++){
    V a=p[f[i*3]],b=p[f[i*3+1]],c=p[f[i*3+2]],d=b-a,e=c-a;
    double det=d.x*e.y-e.x*d.y;
    if(abs(det)<1e-7)continue;
    int x0=max(0,int(ceil(min({a.x,b.x,c.x})))),x1=min(W-1,int(max({a.x,b.x,c.x})));
    int y0=max(0,int(ceil(min({a.y,b.y,c.y})))),y1=min(W-1,int(max({a.y,b.y,c.y})));
    for(int j=y0;j<=y1;j++)for(int h=x0;h<=x1;h++){
     double u=((h-a.x)*e.y-(j-a.y)*e.x)/det, w=((j-a.y)*d.x-(h-a.x)*d.y)/det;
     if(u>=0&&w>=0&&u+w<=1){
      float& at=depth[j*W+h];
      at=max(at,float(a.z+u*d.z+w*e.z));
     }
    }
   }
   for(int i=0;i<(phase?nv:nh);i++){
    double l=dot(fetch(n+3*i),z);
    if(l<=0)continue;
    if(phase)total[i]+=l;
    V q=p[i];
    int j=clamp(int(q.y+.5),0,W-1)*W+clamp(int(q.x+.5),0,W-1);
    if(depth[j]<q.z+.18/l)(phase?full:solo)[i]+=l;
   }
  }
 }
 for(int i=0;i<nv;i++){
  full[i]/=max(1e-6,total[i]);
  if(i<nh)solo[i]/=max(1e-6,total[i]);
 }
}
