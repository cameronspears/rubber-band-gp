// Offline cosine-weighted visibility for a short range of incident light.
// Build with clang++ -O3 -std=c++17 parts/hands/light.cpp -o <scratch>/light
#include <algorithm>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <vector>
using namespace std;
struct V {
    float x,y,z;
    float at(int i) const { return i==0?x:i==1?y:z; }
    V operator+(V b) const {return {x+b.x,y+b.y,z+b.z};}
    V operator-(V b) const {return {x-b.x,y-b.y,z-b.z};}
    V operator*(float k) const {return {x*k,y*k,z*k};}
    V cross(V b) const {return {y*b.z-z*b.y,z*b.x-x*b.z,x*b.y-y*b.x};}
    float dot(V b) const {return x*b.x+y*b.y+z*b.z;}
    V unit() const {return *this*(1.f/sqrtf(max(1e-18f,dot(*this))));}
};
struct Tri { V a,b,c,light; };
struct Node {
    V lo{1e8,1e8,1e8},hi{-1e8,-1e8,-1e8};
    int begin,end,left=-1,right=-1;
    void include(V p){
        lo={min(lo.x,p.x),min(lo.y,p.y),min(lo.z,p.z)};
        hi={max(hi.x,p.x),max(hi.y,p.y),max(hi.z,p.z)};
    }
};
vector<Tri> tris;
vector<Node> nodes;
int build(int a,int b){
    Node n;
    n.begin=a;n.end=b;
    for(int i=a;i<b;i++){n.include(tris[i].a);n.include(tris[i].b);n.include(tris[i].c);}
    if(b-a>6){
        V size=n.hi-n.lo;
        int axis=size.x>size.y?0:1;
        if(size.z>size.at(axis))axis=2;
        auto center=[=](const Tri& t){return (t.a+t.b+t.c).at(axis);};
        int m=(a+b)/2;
        nth_element(tris.begin()+a,tris.begin()+m,tris.begin()+b,
            [&](const Tri& u,const Tri& v){return center(u)<center(v);});
        n.left=build(a,m);n.right=build(m,b);
    }
    nodes.push_back(n);
    return int(nodes.size())-1;
}
void trace(int id,V o,V d,V inv,float& dist,V* reflected=nullptr){
    const Node& n=nodes[id];
    float start=0,end=dist;
    for(int i=0;i<3;i++){
        float a=(n.lo.at(i)-o.at(i))*inv.at(i),b=(n.hi.at(i)-o.at(i))*inv.at(i);
        start=max(start,min(a,b));end=min(end,max(a,b));
        if(end<start)return;
    }
    if(n.left>=0){
        trace(n.left,o,d,inv,dist,reflected);
        trace(n.right,o,d,inv,dist,reflected);
        return;
    }
    for(int i=n.begin;i<n.end;i++){
        auto& t=tris[i];
        V e=t.b-t.a,f=t.c-t.a,h=d.cross(f),s=o-t.a;
        float det=e.dot(h);
        if(abs(det)<1e-8f)continue;
        float u=s.dot(h)/det;
        if(u<0||u>1)continue;
        V q=s.cross(e);
        float v=d.dot(q)/det;
        if(v<0||u+v>1)continue;
        float z=f.dot(q)/det;
        if(z>0 && z<dist){
            dist=z;
            if(reflected)*reflected=t.light;
        }
    }
}
float reciprocal(float v){return abs(v)<1e-10f?copysignf(1e10f,v):1.f/v;}
int main(int argc,char** argv){
    if(argc!=2 && argc!=3)return 1;
    const bool sky=argc==3 && strcmp(argv[2],"sky")==0;
    const bool bounce=argc==3 && !sky;
    int rays=atoi(argv[1]);
    int header[2];
    if(rays<0||fread(header,4,2,stdin)!=2)return 2;
    tris.resize(header[0]);
    for(auto& t:tris)if(fread(&t,sizeof(V),3,stdin)!=3)return 3;
    if(bounce)for(auto& t:tris)if(fread(&t.light,sizeof(V),1,stdin)!=1)return 3;
    int root=build(0,tris.size());
    vector<V> sample;
    for(int j=0;j<rays;j++){
        float a=2.39996323f*j,r=sqrtf((j+.5f)/rays);
        sample.push_back({r*cosf(a),r*sinf(a),sqrtf(1-r*r)});
    }
    for(int i=0;i<header[1];i++){
        V p,n;
        if(fread(&p,sizeof(V),1,stdin)!=1||fread(&n,sizeof(V),1,stdin)!=1)return 4;
        if(!rays){
            // Single solar ray from a receiver on the opposite mesh.
            float dist=500;
            trace(root,p,n,{reciprocal(n.x),reciprocal(n.y),reciprocal(n.z)},dist);
            putchar(dist<500);
            continue;
        }
        V u=n.cross(abs(n.x)<.85f?V{1,0,0}:V{0,1,0}).unit(),v=n.cross(u);
        float sum=0;
        V light{};
        for(auto a:sample){
            V d=u*a.x+v*a.y+n*a.z;
            V inv={reciprocal(d.x),reciprocal(d.y),reciprocal(d.z)};
            float dist=sky?1200:(bounce?500:44);
            V incoming{};
            trace(root,p+n*.045f,d,inv,dist,bounce?&incoming:nullptr);
            if(bounce){light=light+incoming;continue;}
            if(sky){sum+=dist>=1200;continue;}
            float x=dist/44.f;
            sum+=x*x*(3-2*x);
        }
        if(bounce){
            light=light*(1.f/rays);
            fwrite(&light,sizeof(V),1,stdout);
        }else putchar(int(round(255*sum/rays)));
    }
}
