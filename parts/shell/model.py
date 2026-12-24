"""Rebuild the packed steering wheel moulds. All dimensions are wheel-local mm."""
from pathlib import Path
import json,base64,sys
import numpy as np
import trimesh as tm
import manifold3d as mc
from math import pi,cos,sin

from collections import defaultdict
from wear import finish

here=Path(__file__).resolve().parent
parts=[]
if len(sys.argv)>2 and (len(sys.argv)!=3 or sys.argv[1]!='--upper'):
    raise SystemExit('Usage: model.py [[--upper] sample-directory]')
def add(name,vertices,faces):
    mesh=tm.Trimesh(np.round(vertices,2),faces,process=False)
    mesh.merge_vertices()
    mesh.update_faces(mesh.nondegenerate_faces())
    if mesh.volume<0: mesh.invert()
    assert mesh.is_volume and mesh.area_faces.min()>0, (name,mesh.is_watertight,mesh.is_winding_consistent, mesh.area_faces.min())

    parts.append(dict(name=name,v=mesh.vertices.tolist(),f=mesh.faces.tolist()))
    return mesh

def subdivide(v,faces):
    # Catmull-Clark for a closed cage, including the saddle's two branching rails.
    v=np.asarray(v)
    centers=np.array([v[f].mean(0) for f in faces])
    edges=defaultdict(list)
    vf=defaultdict(list)
    for i,f in enumerate(faces):
        for a,b in zip(f,f[1:]+f[:1]):
            edges[min(a,b),max(a,b)].append(i)
            vf[a].append(i)
    mid={}
    points=[]
    ve=defaultdict(list)
    for (a,b),(i,j) in edges.items():
        mid[a,b]=mid[b,a]=len(v)+len(faces)+len(points)
        points.append((v[a]+v[b]+centers[i]+centers[j])/4)
        ve[a].append(b)
        ve[b].append(a)
    new=v.copy()
    for a,neighbours in ve.items():
        n=len(neighbours)
        new[a]=(centers[vf[a]].mean(0)+v[neighbours].mean(0)+(n-2)*v[a])/n
    quads=[]
    for i,f in enumerate(faces):
        for j,a in enumerate(f):
            quads.append([a,mid[a,f[(j+1)%len(f)]],len(v)+i,mid[a,f[j-1]]])
    return np.vstack([new,centers,points]),quads

def bridge(f,a,b,skip=()):
    n=len(a)
    for j in range(n):
        if j not in skip:f.append([a[j],a[(j+1)%n],b[(j+1)%n],b[j]])

def grip():
    # Pairs of inner and outer rails (Z,Y), face X, back X, section exponent, twist.
    # Steeper sections carry the heel around the bottom and into the shell.
    rails=[
    (74,36,88,62,-14,13,.79,0),(80,34,99,62,-15,14,.8,0),
    (86,33.7,111,59,-17.5,16,.75,0),(92,30,119,49,-18.3,17,.77,-1),
    (98,21,124,39,-24.6,18,.72,-1.2),(100,13,128,29,-20,18,.83,-1.7),
    (99,5.6,131,16,-20,19,.87,-2.8),(97,3.5,133,5,-22,20,.91,-2.6),
    (96,-3,134.49,-4,-24,21,.95,-2),
    (96,-10,134.45,-12,-25,22,.95,-1.6),
    (93,-17,133.7,-20,-25,21.8,.95,-1.4),
    (92,-22,132,-29,-24.7,21,.93,-1.1),
    (95,-24,129,-39,-24.8,19.5,.9,-1),
    (97,-32,125,-50,-25.4,17.5,.86,-1),
    (94,-42,119,-62,-26.7,15,.83,-1),
    (91,-46,112,-70,-28,12.5,.8,-1),
    (85,-44,102,-72.7,-28,10.5,.79,-1),
    (80,-41,88,-73.56,-26,10,.8,-1),
    (77,-39,74,-72.8,-22,10,.71,0),
    (73,-37,68,-71.6,-17,11,.74,0),
    (68,-37,63,-70,-15,12,.74,0)]
    n=16
    v=[]; f=[]
    def power(x,p):return np.sign(x)*abs(x)**p
    for i,(zi,yi,zo,yo,front,back,p,twist) in enumerate(rails):
        for j in range(n):
            a=j*2*pi/n
            u=power(cos(a),p)
            t=(1-u)/2
            x=(front+back)/2+(back-front)/2*power(sin(a),p)+twist*u
            v.append([x,yi+(yo-yi)*t,zi+(zo-zi)*t])
    def ring(i):return [i*n+j for j in range(n)]
    f.append(ring(0)[::-1])
    f.append(ring(len(rails)-1))
    for i in range(len(rails)-1):
        bridge(f,ring(i),ring(i+1),[13,14,15,0,1,2] if 7<=i<11 else [])
    # Replace the inner wall with a thumb saddle. Its upper valley scoops toward the driver.
    rim=ring(7)[-3:]+ring(7)[:4]+[ring(i)[3] for i in (8,9,10)]+[ring(11)[j] for j in range(3,-4,-1)]+[ring(i)[-3] for i in (10,9,8)]
    for z,top,bottom,front,back,p in [(92,3.3,-21.7,-22,15,.78),(88,5,-22.3,-20,13,.78),
                                         (80,12.5,-25.4,-16.5,13,.74),(74,12,-29,-15.5,12,.69),(65,9,-25,-14,11,.72)]:
        nxt=[]
        for j in range(len(rim)):
            a=(j-3)*2*pi/len(rim)
            s,c=power(sin(a),p),power(cos(a),p)
            nxt.append(len(v))
            v.append([(back+front+(back-front)*s)/2-1.3*c,(top+bottom+(top-bottom)*c)/2,z])
        bridge(f,rim,nxt)
        rim=nxt
    f.append(rim)
    for _ in range(2):v,f=subdivide(v,f)
    f=np.array(f)
    tri=np.vstack([f[:,[0,1,2]],f[:,[0,2,3]]])
    g=tm.Trimesh(v,tri,process=False)
    g.remove_unreferenced_vertices()
    g.fix_normals()
    sys.path.insert(0,str(here.parent/'hands'))
    from grasp import seat
    from support import support
    base=tm.Trimesh(np.round(seat(g.vertices),2),g.faces,process=False)
    base.merge_vertices()
    base.update_faces(base.nondegenerate_faces())
    if base.volume<0:base.invert()
    return add('rubber',support(base,sys.argv[1] if len(sys.argv)==2 else None),base.faces)

def outline():
    # Bezier spans keep the shoulders tangent to the flat crown.
    pts=[(0,82)]
    def arc(a,b,c,n):
        p,q,r,s=np.array([pts[-1],a,b,c])
        for t in np.linspace(0,1,n+1)[1:]:
            pts.append(p*(1-t)**3+3*q*t*(1-t)**2+3*r*t*t*(1-t)+s*t**3)
    arc((22,82),(45,82),(56,81.6),3)
    arc((68,81.5),(63,71.6),(71,70),8)
    arc((79,68),(94,69),(103,65),6)
    arc((112,61.5),(118,51),(111,45.6),9)
    arc((105,40),(91,39),(83,32),6)
    arc((74,26),(72.2,20),(73.5,12),6)
    arc((74,7),(78,4),(78,-6),4)
    arc((78,-18),(72,-24),(73.5,-31),6)
    arc((74,-35),(82,-41),(82,-43),5)
    arc((80,-52),(77,-63),(74,-70),3)
    arc((73,-73),(72,-72.6),(65,-72),4)
    arc((42,-70),(22,-68),(0,-68),6)
    return np.array(pts+[( -z,y) for z,y in pts[-2:0:-1]])
def case(name,curve,profile):
    d=curve-np.roll(curve,1,axis=0)
    d=d/np.linalg.norm(d,axis=1)[:,None]
    normal=d+np.roll(d,-1,axis=0)
    normal=normal[:,::-1]*[1,-1]*2/(normal**2).sum(1)[:,None]
    v=[];f=[];n=len(curve)
    for i,(x,inset) in enumerate(profile):
        zy=curve+inset*normal
        v.extend([[x,y,z] for z,y in zy])
        if i:bridge(f,list(range((i-1)*n,i*n)),list(range(i*n,(i+1)*n)))
    triangles=np.array(f)
    tri=np.vstack([triangles[:,[0,1,2]],triangles[:,[0,2,3]]])
    for offset,direction in [(0,1),((len(profile)-1)*n,-1)]:
        polygon=np.array(v[offset:offset+n])[:,1:]
        cap=mc.triangulate([polygon],allow_convex=False)
        tri=np.vstack([tri,offset+cap[:,::-direction]])
    # Roll the rear heel inward below the clutch mounts. Slice before bending
    # so the flat bolt plane above it stays planar across broad triangles.
    if name in ('core','rear'):
        vertices=list(map(np.array,v))
        for level in [-44.37,-53.37,-62.37]:
            cuts={}; faces=[]
            def split(a,b):
                pair=min(a,b),max(a,b)
                if pair not in cuts:
                    u,w=vertices[a],vertices[b]
                    cuts[pair]=len(vertices)
                    vertices.append(u+(w-u)*(level-u[1])/(w[1]-u[1]))
                return cuts[pair]
            for face in tri:
                a,b,c=face
                high=[vertices[i][1]>level for i in face]
                if high.count(True) in (0,3):
                    faces.append(face)
                    continue
                j=high.index(high.count(True)==1)
                a,b,c=np.roll(face,-j)
                u,w=split(a,b),split(a,c)
                faces.extend([[a,u,w],[u,b,c],[u,c,w]])
            tri=faces
        v=np.array(vertices)
        v[:,0]-=np.maximum(0,(-44-v[:,1])/28)**2 * np.clip((v[:,0]+14)/32,0,1)*10
    return add(name,v,tri)

g=grip()
curve=outline()
case('front',curve,[(-18,2.05),(-17.87,1.24),(-17.45,.57),(-16.8,.14),(-16,0),(-14.45,0),(-14,.33),(-13.9,.6)])
case('core',curve,[(-14.1,.86),(-13,.68),(-7,.68),(10,1.25),(14.1,1.58)])
case('rear',curve,[(13.9,1.3),(14.2,.93),(15,.92),(16.4,1.12),(17.25,1.46),(17.79,1.85),(18,2.16)])
# A separate rolled ferrule covers the parting line on the lower return.
def ferrule():
    # Roll under at each end so the strip follows the heel in depth.
    profile=[(1,-41.4,-14,79.6),(2.15,-42.1,-18.6,80.2),(2.6,-44,-21.7,80.3),
             (2.7,-47,-24.2,79.6),(2.7,-51,-25.25,78.5),(2.7,-57,-24.55,77),
             (2.7,-62,-23.0,75.8),(2.7,-67,-20.6,74.4),(2.7,-70.2,-17.9,73.6),
             (2.5,-71.4,-16,73.3),(2,-71.8,-13,73.1)]
    v=[];f=[]
    for i,(r,y,x,z) in enumerate(profile):
        a=np.arctan2(profile[min(i+1,len(profile)-1)][2]-profile[max(i-1,0)][2],
                     profile[max(i-1,0)][1]-profile[min(i+1,len(profile)-1)][1])
        for u,t in [(-1,1.4),(-1,.52),(-.94,.18),(-.8,0),(.79,0),(.94,.18),(1,.52),(1,1.4),(.9,3.3),(-.9,3.3)]:
            d=t-u*1.15
            v.append((x+d*cos(a),y+d*sin(a),z+u*r))
        if i:bridge(f,list(range(10*i-10,10*i)),list(range(10*i,10*i+10)))
    f.append(list(range(9,-1,-1)))
    f.append(list(range(len(v)-10,len(v))))
    for _ in range(1):v,f=subdivide(v,f)
    f=np.array(f)
    add('band',v,np.vstack([f[:,[0,1,2]],f[:,[0,2,3]]]))
ferrule()
def both():
    for p in parts:
        yield p
        if p['name'] in ['rubber','band']:
            yield dict(name=p['name'],v=(np.array(p['v'])*[1,1,-1]).tolist(),f=np.array(p['f'])[:,::-1].tolist())
allparts=list(both())
v=np.vstack([p['v'] for p in allparts])
print(v.min(0),v.max(0),np.ptp(v,axis=0),sum(len(p['f']) for p in allparts))
assert np.allclose(np.ptp(v,axis=0)[1:],[155,272.02])

def packed(a,dtype):
    return base64.b64encode(np.asarray(a,dtype=dtype).tobytes()).decode()
data=[[p['name'],packed(np.rint(np.array(p['v'])*100),'<i2'),packed(p['f'],'<u2')] for p in parts]
# Bake with model.py --upper <measure.py output directory>. The two
# moulds share topology. Only store coordinates that differ between them.
from support import upper_grips
cache=here/'upper.npz'
original=np.rint(g.vertices*100).astype('<i2')
if len(sys.argv)>1:
    left,right=upper_grips(g,sys.argv[-1])
    left,right=[np.rint(points*100).astype('<i2') for points in (left,right)]
    changed=np.flatnonzero(((left!=original)|(right!=original)).any(axis=1))
    np.savez_compressed(cache,index=changed,base=original[changed],left=left[changed],right=right[changed])
with np.load(cache) as saved:
    changed=saved['index']
    assert np.array_equal(saved['base'],original[changed])
    left,right=original.copy(),original.copy()
    left[changed],right[changed]=saved['left'],saved['right']
    for points in [left,right]:
        assert tm.Trimesh(points,g.faces,process=False).is_volume
    different=np.flatnonzero((left!=right).any(axis=1))
    data[0][1]=packed(right,'<i2')
    insert=packed(np.column_stack((different,left[different])),'<i2')
target=here.parents[1]/'lib'/'hardware.js'
prefix,marker,rest=target.read_text().partition('const wheelShellData=')
assert marker
_,end,methods=rest.partition(';\n')
assert end
target.write_text(prefix+marker+json.dumps(dict(meshes=data,leftGrip=insert,finish=finish(left,right)),separators=(',',':'))+end+methods)
