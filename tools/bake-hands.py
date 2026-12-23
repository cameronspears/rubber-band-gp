"""Build the right glove in wheel millimetres. Run from the project root.
Requires numpy, scipy, fast-simplification, xatlas, Pillow and Node.
Pass an output folder to also export editable source for hand-studio.py.
"""
import base64, json, subprocess, sys
from pathlib import Path
import numpy as np
from scipy.interpolate import CubicSpline
from scipy.spatial import cKDTree
import fast_simplification as reduce_mesh
import xatlas
from PIL import Image

norm = lambda v: np.linalg.norm(v, axis=-1)
unit = lambda v: v / np.maximum(norm(v)[...,None], .0001)
dot = lambda a,b: np.einsum('ij,ij->i',a,b)
def smooth(a,b,x):
    t=np.clip((x-a)/(b-a),0,1)
    return t*t*(3-2*t)

# A sweep has two continuously rotating axes. Keep arc length as a
# material coordinate so a stitch stays on the same piece of fabric.
class Sweep:
    def __init__(self,sections,root=1):
        self.p=sections[:,:3]
        length=np.r_[0,np.cumsum(norm(np.diff(self.p,axis=0)))]
        self.s=np.linspace(0,length[-1],int(length[-1]*4))
        self.data=CubicSpline(length,sections)(self.s)
        self.tree=cKDTree(self.data[:,:3])
        self.s-=length[root]
    def sample(self,v):
        _,i=self.tree.query(v)
        c,a,b=np.split(self.data[i],3,axis=1)
        d=v-c
        h,w=norm(a),norm(b)
        u=dot(d,a)/h**2
        t=dot(d,b)/w**2
        r=np.maximum(.0001,np.hypot(u,t))
        # Rounded tips are represented by decreasing radii.
        dist=(r-1)*np.minimum(w,h)
        end=(i==0)|(i==len(self.s)-1)
        dist[end]=norm(d[end])-.04
        return dist,i,u/r,t/r

def loft(points):
    p=np.array(points,float)
    tangent=unit(np.gradient(p[:,:3],axis=0))
    b=unit(np.cross([0,0,1],tangent))
    return Sweep(np.c_[p[:,:3],unit(np.cross(tangent,b))*p[:,3,None],b*p[:,4,None]])

def thumb(reach):
    command=Path('tools/thumb.js').read_text()+f'\nconsole.log(JSON.stringify(thumbSections({reach})))'
    rings=json.loads(subprocess.check_output(['node','-e',command]))
    return Sweep(np.array([r['p']+r['a']+r['b'] for r in rings]))

# A shallow transverse arch and mobile fourth/fifth metacarpals.
# The index and middle pads stay against the rear faces of the paddles.
palm=loft([[-89,-9,131,.3,.3],[-84,-9,131,17,24],[-76,-8,131,21,30],
           [-62,-6,133,22,35],[-48,-4,137,20,39],[-31,-2,140,17.8,43],
           [-18,0,142,15,44],[-8,1,143,12.4,41],[-3,2,144,10,37],
           [1,3,144,7,28],[4,3,144,.3,.3]])
def finger(points):
    p=np.array(points,float)
    a=unit(np.cross(np.gradient(p[:,:3],axis=0),[0,1,0]))
    return Sweep(np.c_[p[:,:3],a*p[:,3,None],np.tile([0,1,0],(len(p),1))*p[:,4,None]])
digits=[palm,thumb(0)]
for y,mcp,tip,r,dy in [(33,-9,91,9.8,-3.5),(11,-5,84,10.2,-1.2)]:
    digits.append(finger([[-27,y-1,142,2,3],[mcp,y,144,13,r+.6],
       [7,y+.6,143,11,r],[19,y,139,10,r-.25],[30,y-.2,132,11,r+.1],
       [37,y+.3*dy,120,9.6,r-.35],[39,y+.45*dy,tip+20,9.8,r-.7],
       [38,y+.7*dy,tip+10,9.6,r-.9],[36,y+dy,tip,8.9,r-1.5],
       [35,y+dy,tip-5,6.6,r-3],[34,y+dy,tip-8,.35,.4]]))
for y,mcp,x,r,dy in [(-11,-9,27,9.7,1),(-31,-17,25,8.7,3)]:
    bend=6 if y<-24 else 0
    digits.append(finger([[-32,y+1,140,3,4],[mcp,y,143,12,r+.5],
        [3,y-.3,142,10.6,r],[14,y-.6,138,10,r-.4],[x-3,y,129,10.4,r],
        [x,y+.4*dy,119,10,r-.6],[x-1,y+.8*dy,108,9.5,r-.75],
        [x-6,y+dy,101+bend*.48,8,r-1],[x-10,y+dy,99+bend,5.8,r-2],[x-14,y+dy,98+bend,.4,.45]]))

def field(v):
    # Compact smooth union at the web, never between free phalanges.
    d=digits[0].sample(v)[0]
    for k,part in enumerate(digits[1:]):
        p=part.p
        mask=((v>p.min(0)-24)&(v<p.max(0)+24)).all(1)
        a,b=d[mask],part.sample(v[mask])[0]
        w=10 if k==0 else .01+6*smooth(10,-12,v[mask,0])
        d[mask]=np.minimum(a,b)-.25*np.maximum(0,w-abs(a-b))**2/w
    return d

def surface(step):
    # Dual grid, one vertex per boundary cell. Each crossing of a grid
    # edge contributes a quad and a point to its four neighbouring cells.
    origin=np.array([-96,-54,61])
    shape=np.ceil(([58,57,169]-origin)/step).astype(int)
    grid=np.indices(shape).reshape(3,-1).T
    d=np.concatenate([field(chunk*step+origin) for chunk in np.array_split(grid,22)]).reshape(shape)
    quads,points=[],[]
    stride=np.array([shape[2]*shape[1],shape[2],1])
    for axis in range(3):
        i=np.array(np.nonzero(np.diff(d<0,axis=axis))).T
        j,k=stride[(axis+1)%3],stride[(axis+2)%3]
        q=(i@stride)[:,None]-[0,j,j+k,k]
        a=d[tuple(i.T)]
        b=d.ravel()[i@stride+stride[axis]]
        q[a>0]=q[a>0,::-1]
        x=i.astype(float)
        x[:,axis]+=a/(a-b)
        points.append(x)
        quads.append(q)
    _,ids=np.unique(np.vstack(quads).ravel(),return_inverse=True)
    points=np.repeat(np.vstack(points),4,axis=0)
    v=np.column_stack([np.bincount(ids,t)/np.bincount(ids) for t in points.T])*step+origin
    f=ids.reshape(-1,4)[:,[0,1,2,2,3,0]].reshape(-1,3)
    for _ in range(3):
        u=f.ravel()
        avg=np.column_stack([np.bincount(u,t[np.roll(f,1,axis=1).ravel()])/np.bincount(u) for t in v.T])
        v=.52*v+.48*avg
    return reduce_mesh.simplify(v,f.astype('int32'),target_count=15400,agg=5)

def normals(v,f):
    a,b,c=v[f].transpose(1,0,2)
    return unit(np.column_stack([np.bincount(f.ravel(),np.repeat(t,3),len(v)) for t in np.cross(b-a,c-a).T]))

v,f=surface(1.18)
n=normals(v,f)
samples=[part.sample(v) for part in digits]
region=np.argmin([s[0] for s in samples],0)
arc,length,dorsal,across=np.zeros((4,len(v)))
for k,(part,(_,i,u,t)) in enumerate(zip(digits,samples)):
    m=region==k
    arc[m],length[m]=part.s[i[m]],part.s[-1]
    dorsal[m],across[m]=u[m],t[m]
x,y,z=v.T
# Raise the extensor tendons towards each knuckle. Let the cloth
# gather on the flexor side of the IP joints.
tendon=np.exp(-((y-11-0.04*x+11)%22-11)**2/12)*smooth(-70,-22,x)*smooth(0,-19,x)
fold=np.cos((arc-length+24+1.5*across)*1.5)*np.exp(-((arc-length+24)/6)**2)
seam=np.exp(-((dorsal-.16)/.12)**2)
offset=np.where(region==0,.95*tendon*smooth(.3,.8,dorsal),
    .45*fold*smooth(.65,-.3,dorsal)+.48*seam*smooth(-5,15,arc))
# Reinforced flex zone on the thumb. Leave the loaded pad broad.
thumb_joint=np.exp(-((length-arc-23)/5)**2)*(region==1)
offset+=thumb_joint*(.78*np.cos(1.15*(length-arc)+across)*smooth(.8,.08,dorsal)+.38*dorsal)
offset+=.36*np.sin(y*.72+.13*x)*smooth(-12,-39,x)*smooth(-85,-64,x)
v=v+n*offset[:,None]
x,y,z=v.T
# Material correspondence across opposition. Propagate the rotation
# into the web, keeping the base of the palm planted.
rest=digits[1]
other=thumb(1)
_,i,u,t=samples[1]
def project(s):
    a,b,c=np.split(s.data[np.round(i*(len(s.s)-1)/(len(rest.s)-1)).astype(int)],3,axis=1)
    return a+b*u[:,None]+c*t[:,None]
reach=(project(other)-project(rest))*smooth(9,-1,samples[1][0])[:,None]
pull=np.zeros_like(v)
pull[:,0]=-5*smooth(7,34,x)*smooth(136,101,z)*((region==2)|(region==3))
pull[:,1]=-.65*smooth(5,30,x)*smooth(102,119,z)*(region==2)
# Squeeze raises the knuckles and takes up slack on the pad sides.
pressure=.6*smooth(25,15,np.hypot(x,z-116))+.22
tight=n*(pressure*(.8*dorsal+.3)+.18*fold)[:,None]*smooth(-71,-24,x)[:,None]
def seat(v,paddle,amount):
    v=v.copy()
    x,y,z=v.T
    # Compress the thenar pad against the inboard shoulder. A shift
    # loads the index pad, while opposition rolls the thumb tip in.
    r=np.hypot(x,z-116)
    squeeze=(1.85+.32*amount)*smooth(25,16,r)*(region==1)
    x-=x*squeeze/r
    z-=(z-116)*squeeze/r
    r=np.hypot(x,z-116)
    # Seat the cloth on the 33 mm handle. Retain the round silhouette
    # across facets. Leave room for chords spanning adjacent samples.
    factor=np.maximum(1,(16.58-.025*amount)/r)
    x*=factor
    z[:]=116+(z-116)*factor
    pad=((region==2)|(region==3))&(x>17)&(z<100)
    x[pad]=np.maximum(x[pad],28.018-5*paddle)
    rim=(z<91.5)&(z>76.5)&(x<-20)
    x[rim]=np.minimum(x[rim],-19-np.sqrt(np.maximum(0,6.14**2-(y[rim]-15)**2)))
    # A fingertip can flatten on the housing without cutting through it.
    lower=(region>=4)&(x<17)
    z[lower]=np.maximum(94.45,z[lower])
    # A straight triangle edge spans a chord inside the cylinder.
    # Project both endpoints out by just the missing sagitta.
    a,b=f.ravel(),np.roll(f,1,axis=1).ravel()
    for _ in range(2):
        radial=v[:,[0,2]]-[0,116]
        e=radial[b]-radial[a]
        t=np.clip(-dot(e,radial[a])/(dot(e,e)+1e-12),0,1)
        deficit=16.55-norm(radial[a]+e*t[:,None])
        lift=np.zeros(len(v))
        np.maximum.at(lift,a,deficit)
        np.maximum.at(lift,b,deficit)
        v[:,[0,2]]+=unit(radial)*lift[:,None]
    return v
reach[:,0]+=.36*smooth(96,84,z)*(region==1)
poses=[seat(v,0,0),seat(v+reach,0,0),seat(v+pull,1,0),seat(v+tight,0,1)]
compression=np.maximum(0,norm((poses[3]-v-tight)[:,[0,2]])-norm((poses[0]-v)[:,[0,2]]))
v=poses[0]
n=normals(v,f)
# The skin loses the raised binding and the free volume of the glove.
# Flatten the nail bed, with a raised fold around the cuticle.
nail=smooth(17,13,length-arc)*smooth(.48,.84,dorsal)*(region>0)
bare=v-n*(1.4+offset+.28*nail+.45*smooth(-40,-70,x))[:,None]
ao=.96-.4*smooth(22,16,np.hypot(x,z-116))-.14*smooth(0,1,abs(across))*(region>0)
params=np.column_stack((region,arc,dorsal,across,length,ao))
bones=[['wrist','',[-90,-9,131],[-72,-7,133],0]]
for k,name in enumerate(['thumb','index','middle','ring','little'],1):
    p=digits[k].p
    chain=p[[1,10,18,-2]] if k==1 else np.vstack(([-70,(k-3.4)*-10,134],p[[1,4,6,-2]]))
    parent='wrist'
    for j,(a,b) in enumerate(zip(chain,chain[1:])):
        bone=name+'.'+str(j+1)
        bones.append([bone,parent,a,b,k])
        parent=bone
# Keep UV duplicates mapped to their original normals and deformation.
atlas=xatlas.Atlas()
atlas.add_mesh(v.astype('float32'),f.astype('uint32'))
pack=xatlas.PackOptions()
pack.resolution=1024
pack.padding=6
atlas.generate(pack_options=pack)
mapping,indices,uv=atlas[0]
if len(sys.argv)>1:
    asset=dict(v=v,f=f,bare=bare,reach=poses[1],pull=poses[2],squeeze=poses[3],region=region,
               rgb=ao[:,None]*np.where(dorsal[:,None]>.05,[.73,.72,.66],[.026,.03,.044]),bones=bones)
    assert np.array_equal(mapping[indices],f)
    asset['uv']=uv[indices].reshape(-1,2)
    Path(sys.argv[1],'studio.json').write_text(json.dumps(asset,default=lambda a:a.tolist()))

from gauntlet import texture
rgb=texture(v[mapping],indices,uv,params[mapping])
Image.fromarray(rgb).save('textures/gauntlet.webp',quality=94,method=6)
def pack_array(a,dtype):
    return base64.b64encode(np.round(a).astype(dtype).tobytes()).decode()
data=dict(index=pack_array(indices,'<u2'),uv=pack_array(uv*65535,'<u2'),
          region=pack_array(region[mapping],'u1'),compression=pack_array(np.clip(compression[mapping]*255,0,255),"u1"),nail=pack_array(nail[mapping]*255,'u1'),
          skin=pack_array((bare-v)[mapping]*100,'<i2'),base=pack_array(v[mapping]*100,'<i2'),
          normals=pack_array(n[mapping]*127,'i1'))
for key,p in zip(['reach','pull','squeeze'],poses[1:]):
    data[key]=pack_array((p-v)[mapping]*100,'<i2')
    data[key+'N']=pack_array((normals(p,f)-n)[mapping]*100,'<i2')
Path('lib/hands.js').write_text('// Generated by tools/bake-hands.py. Right glove, 0.01 mm units.\nconst DRIVER_HAND='+json.dumps(data,indent=2)+';\n')
print(len(v),'vertices,',len(f),'triangles,',len(mapping),'UV vertices')
