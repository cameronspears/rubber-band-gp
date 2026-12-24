"""Bake the wheel-fitted hand, paddle motion and garment into one mirrored draw."""
from pathlib import Path
import sys, json, gzip, base64, ctypes as ct, subprocess
import numpy as np
import trimesh, fast_simplification
from scipy.spatial import cKDTree
from scipy.spatial.transform import Rotation
from scipy import sparse

here=Path(__file__).resolve().parent
scratch=Path(sys.argv[1])
subprocess.run(['clang++','-std=c++17','-O3','-dynamiclib',str(here/'field.cpp'),'-o',str(scratch/'field.dylib')],check=True)
lib=ct.CDLL(str(scratch/'field.dylib'))
rig=json.loads((here/'Channels.json').read_text())
data=json.loads((here/'study.js').read_text().split('=',1)[1].strip().rstrip(';'))
def read(field,dtype):
    return np.frombuffer(gzip.decompress(base64.b64decode(data[field])),dtype=dtype)
nh,fh=data['nh'],data['fh']
points=read('v','<f4').reshape(-1,3).astype(float)
faces=read('index','<i4').cumsum().reshape(-1,3).astype('i')
wheel=points[nh:];wf=faces[fh:]-nh
ranges=json.loads((here/'ranges.json').read_text())
blade=np.zeros(len(wheel),bool)
from grasp import seat,grasp
start=0
for _,name,n in ranges:
    if name.startswith('rubber_'):
        rows=np.unique(wf[start:start+n])
        wheel[rows]=np.round(seat(wheel[rows]),2)
    if name=='Shift R':blade[wf[start:start+n]]=True
    start+=n
head=np.array(rig["head"]);tail=np.array(rig["tail"])

wrist=head[0]
axis=(tail[0]-wrist)/np.linalg.norm(tail[0]-wrist)
face=faces[:fh]
mask=np.max(((points[:nh]-wrist)*axis).sum(1)[face],1)>.03
cache=scratch/'opened.npz'
if not cache.exists():
    v,f=fast_simplification.simplify(points[:nh].copy(),face[mask].copy(),target_count=18700,agg=6)
    ids=cKDTree(points[:nh]).query(v)[1]
    np.savez(cache,v=v,f=f,ids=ids)
coarse=np.load(cache)
v=coarse['v'];f=coarse['f'].astype('i');ids=coarse['ids']
ao=read('ao','u1')[ids]/255.
bind=np.load(here/'Binding.npz')
idx,wt=bind['idx'][ids],bind['wt'][ids]
pads=np.load(here/'Pad.npz')
def frame(i):
    mats=[]
    for a,q,parent in zip(head,rig['frames'][i],rig['parent']):
        m=np.eye(4)
        rot=Rotation.from_quat(q[:4]).as_matrix()
        m[:3,:3]=rot
        m[:3,3]=a-rot@a+q[4:]
        if parent>=0:m=mats[parent]@m
        mats.append(m)
    return np.array(mats)
def transform(vertices,joints):
    m=(joints[idx]*wt[:,:,None,None]).sum(1)
    return np.einsum('ijk,ik->ij',m[:,:3,:3],vertices)+m[:,:3,3]
def driver(i):
    p=v.copy()
    dh=0 if i<33 else i-33
    if dh<10:
        delta=np.zeros((nh,3))
        delta[pads['ids']]=pads['offset'][dh]*.001
        p+=delta[ids]
    return transform(p,frame(i))
def triangles(i):
    q=wheel.copy()
    mat=frame(i)[-1]
    q[blade]=np.einsum('ij,kj->ik',q[blade],mat[:3,:3])+mat[:3,3]
    return np.ascontiguousarray(q[wf])
def ptr(a):
    assert a.flags.c_contiguous
    return ct.c_void_p(a.ctypes.data)
def probe(p,t):
    p=np.ascontiguousarray(p,float)
    d=np.empty(len(v));which=np.zeros(len(v),'i');hits=np.zeros(len(f),'i')
    lib.check(len(v),ptr(p),len(f),ptr(f),len(t),ptr(t),ptr(d),ptr(which),ptr(hits))
    return d,hits
def normals(p):
    return np.array(trimesh.Trimesh(p,f,process=False).vertex_normals)
def smooth(a,b,p):
    u=np.clip((p-a)/(b-a),0,1)
    return u*u*(3-2*u)
t=((v-wrist)*axis).sum(1)
print('bounds',v.min(0),v.max(0),'wrist',axis,t.min(),(t<1).sum(),'ao',ao.mean())
for i in [0,32,65]:
    p=driver(i);d,h=probe(p,triangles(i))
    print('pose',i,'wheel crossings',h.sum(),'thumb',p[idx[:,0]==3].min(0),p[idx[:,0]==3].max(0))
def cross(p):
    p=np.ascontiguousarray(p,float)
    hits=np.zeros(len(f),'i')
    lib.selfHits(ptr(p),len(f),ptr(f),ptr(hits))
    return hits
def glove_piece(name):
    raw=(here.parent/'gloves'/(name+'.js')).read_text()
    return json.loads(raw.split('=',1)[1].strip().rstrip(';'))
def decode(s):
    return np.frombuffer(base64.b64decode(s),'<i2').reshape(-1,3).astype(float)
shell=glove_piece('shell')
lining=glove_piece('last')
layer=decode(shell['poses'][1])*[.01,.01,-.01]
inner=decode(lining['poses'][1])*[.01,.01,-.01]
cut=decode(shell['attr'])/[1000,50,1]
thickness=np.linalg.norm(layer-inner,axis=1)
# Refit each pocket to the joint positions. Keep the panel cuts and
# compressed fabric thickness, rather than forcing the two hands to match.
region=np.take([0,1,1,1]+sum(([i]*4 for i in range(2,6)),[]),idx[:,0])
region[(v[:,0]<0)&(region>=2)]=0
region[t<60]=0
panel=np.zeros((len(v),4))
for k in range(6):
    ix=region==k
    mask=cut[:,2]==k
    src=inner[mask]
    query=v[ix].copy()
    if k>=2:
        reach=smooth(10,35,query[:,0])
        query[:,0]-=reach*(12+31*smooth(130,90,query[:,2]))
        query[:,2]+=reach*6
        query[:,1]+=2
    elif k==1:
        query[:,0]-=12
        query[:,1]-=5
    dist,near=cKDTree(src).query(query,k=12)
    weights=(dist+1)**-2
    weights/=weights.sum(1)[:,None]
    a,l,_=cut[mask].T
    piece=np.stack([np.cos(a),np.sin(a),l,thickness[mask]],1)
    panel[ix]=np.einsum('ij,ijk->ik',weights,piece[near])
adj=sparse.csr_matrix((np.ones(f.size),(f.ravel(),f[:,[1,2,0]].ravel())),shape=(len(v),len(v)))
adj=sparse.diags(1/np.maximum(1,adj.sum(1).A1))@adj
def relax(x,steps):
    for _ in range(steps):x=.44*x+.56*(adj@x)
    return x
base=driver(0)
n=normals(base)
x,y,z=v.T
seam=np.minimum(abs(z-139-.31*y+.19*(x+33)),abs(y-9+.18*(z-115)))

# The binding traps surplus fabric on the compressed side of the wrist.
# Fold crests sweep diagonally, ending where the glove is under tension.
def tuck(center,width):
    u=(t-center)/width
    return np.exp(-u*u)-.48*np.exp(-((u+1.35)**2))
slack=smooth(116,160,z)*smooth(62,36,t)
folds=(2.7*tuck(18+.20*(z-141)+.13*y,3.1)
       +1.8*tuck(30-.14*(z-148)+.09*y,2.5)
       +1.2*tuck(39-.19*(z-138)-.16*y,2.2))
offset=relax(panel[:,3].clip(.68,2.3),3)+.64*np.exp(-(seam/1.1)**2)*(x<0)
offset+=smooth(47,20,t)*(3.3+.084*(35-t))+slack*folds
# The gauntlet overlaps the sleeve. Build the rolled edge and two
# bias folds in the actual cloth, with the return tucked under the lip.
binding=t-.13*(z-142)+1.3*np.sin(y*.1)
offset+=smooth(44,30,t)*(3.4*np.exp(-((binding-21)/4.5)**2)
                       +3.9*np.exp(-((binding-9)/3.8)**2))
offset+=slack*2.4*tuck(36+.24*(z-152),3.1)
offset*=.4+.6*smooth(.25,.8,ao)
# Fold the thumb away from the aperture before rolling it over the encoder.
r=driver(65)
r[:,1]-=5.72*smooth(120,80,r[:,2])*smooth(1,-9,v[:,0])
xs=driver(32)
# Fit the bare mesh first. Reuse the same bone lengths throughout paddle travel.
bx,by,bz=base.T
poses=[grasp(p,base,head,reach) for p,reach in
       [(base,0),(xs,0),(driver(44),.55),(driver(65),1),(r,1)]]
# Fit an articulated chain inside the grasp before locating the slack
# underneath the proximal phalanx. Keep the control surfaces fixed.
from articulation import skeleton, evaluate
bones=skeleton(rig,poses[0],f)
tracks=[triangles(0),triangles(32)]
fixed=np.minimum.reduce([probe(p,tracks[i==1])[0] for i,p in enumerate(poses)])
free=smooth(.38,1.98,fixed)
# The inside of the glove bridges the fold rather than collapsing into it.
joint=bones['head'][3]
x0,y0,z0=poses[0].T.copy()
pad=smooth(-24,-39,x0)*smooth(-66,-40,x0)*smooth(117,94,z0)*smooth(11,-4,y0)
# The narrow contact query saturates at 2 mm. Use a wider surface sample
# to taper the asymmetry across the palm without a hard ledge at 2 mm.
surface=cKDTree(np.vstack((wheel,wheel[wf].mean(1))))
space=np.minimum.reduce([surface.query(p)[0] for p in poses])
freedom=smooth(2,10,relax(space,4))*smooth(1,2,fixed)
pad*=np.exp(-((y0-joint[1]+9)/16)**2)*freedom
# The index curls away from the driver. The crown is highest beside the
# grip, with a long sloping outside edge towards the extensor tendons.
crown=smooth(14,37,y0)*smooth(-27,-7,x0)*smooth(32,9,x0)*smooth(130,150,z0)
crest=smooth(13,24,y0)*smooth(-7,-23,x0)*smooth(114,90,z0)
knuckle=smooth(21,34,y0)*np.exp(-((z0-139)/9)**2)*smooth(-21,-3,x0)
knuckle=relax(freedom*(6.7*knuckle-7.7*crown),10)*free
foldIn=relax(freedom*smooth(-8,-23,x0)*smooth(6,17,y0)*smooth(120,137,z0)*smooth(159,143,z0),4)*free
for pose in poses:
    pose[:,1]+=knuckle-freedom*1.45*crest
    pose[:,2]-=freedom*4.1*crown*smooth(21,10,x0)
    pose[:,2]-=10.4*foldIn
    pose[:,2]-=2.8*relax(pad,6)*free
    pose[:,1]-=1.1*relax(pad,6)*free
# Unload and draw the thumb back before crossing the rim of the
# switch recess. Leave the grip and the final roller pose seated.
poses[2][:,0]-=8.2*smooth(118,81,bz)*smooth(-7,9,by)*smooth(5,-9,bx)

# Pose the hand from its embedded centres. Retain the grasp's loaded
# contact patches while the free tissue follows the articulated bones.
settings=[{},dict(opposition=.45,abduction=-.45,roll=-.8,mcp=-2.2,ip=-.65),
          dict(opposition=-1.1,abduction=-.5,roll=-1.3,mcp=.7,ip=1.3)]
neutral,left,rightPose=evaluate(bones,settings,idx,wt,poses[0])
support=freedom*smooth(105,86,z0)*smooth(-7,9,y0)
leftShift=(left[1]-neutral[1])*support[:,None]
rightShift=(rightPose[1]-neutral[1])*support[:,None]
for pose in poses:
    pose+=leftShift

def solve(p,tgt):
    d,_=probe(p,tgt)
    delta=np.minimum(offset,np.maximum(-.08,d-.12))
    normal=normals(p)
    delta-=.1*smooth(.65,.04,d)
    for _ in range(6):
        q=p+normal*delta[:,None]
        h=probe(q,tgt)[1]
        s=cross(q)
        if not h.any() and not s.any():break
        dh=np.zeros(len(v))
        dh[f[h>0].ravel()]=.17
        dh[f[s>0].ravel()]=np.maximum(dh[f[s>0].ravel()],np.maximum(.07,delta[f[s>0].ravel()]*.46))
        delta-=dh+.35*relax(dh,2)
    print('pose',h.sum(),s.sum(),np.round(delta.min(),3),np.round(delta.mean(),3))
    # Tension smooths the cloth between joint and nail without erasing the pad.
    zone=smooth(150,124,bz)*smooth(-26,3,by)*smooth(5,-20,bx)
    ridge=np.exp(-((bz-head[3,2])/6)**2)*smooth(8,22,by)
    blend=(zone*free*(.61-.45*ridge))[:,None]
    for _ in range(6):
        q+=blend*(relax(q,1)-q)
    gusset=(smooth(-23,-38,x0)*smooth(-72,-55,x0)*smooth(121,94,z0)*
            smooth(18,2,y0)*smooth(-44,-25,y0)*freedom)[:,None]
    for _ in range(12):
        q+=gusset*(relax(q,1)-q)
    return q
fitted=[solve(p,tracks[k==1]) for k,p in enumerate(poses)]
# Limit stretch and collapse along the sewn surface. Distribute each edge
# correction over its neighbours, pinning the contact patch at each key.
edges=np.unique(np.sort(np.concatenate([f[:,[0,1]],f[:,[1,2]],f[:,[2,0]]]),axis=1),axis=0)
a,b=edges.T
use=(bz[a]<145)&(bx[a]<0)&(by[a]>-45)
a,b=a[use],b[use]
# Relax overstretched yarn across all thumb poses, including the resting
# grip. A common panel must accommodate the shortest and longest span.
def spans(p):
    return np.linalg.norm(p[a]-p[b],axis=1)
restLength=spans(fitted[0])
limits=np.stack([spans(q) for q in fitted[2:]])
length=np.clip(restLength,limits.max(0)/1.23,limits.min(0)/.84)
for cloth in fitted:
    distance=probe(cloth,tracks[0])[0]
    movable=smooth(.65,2.6,distance)*smooth(146,127,bz)*smooth(0,-20,bx)*smooth(-44,-24,by)
    tolerance=.025 if cloth is fitted[0] or cloth is fitted[1] else .11
    for _ in range(240):
        edge=cloth[b]-cloth[a]
        size=np.maximum(.001,np.linalg.norm(edge,axis=1))
        change=(size-np.clip(size,(1-tolerance)*length,(1+tolerance)*length))/size
        active=np.flatnonzero(np.abs(change)>.0001)
        if not len(active):break
        lo,hi=a[active],b[active]
        correction=edge[active]*change[active,None]
        delta=np.zeros_like(cloth)
        np.add.at(delta,lo,correction)
        np.add.at(delta,hi,-correction)
        count=np.bincount(np.r_[lo,hi],minlength=len(v))
        cloth+=delta*(.65*movable/np.maximum(1,count))[:,None]
# Correct between keyframes with the complete faces, then inspect again.
pairs=[(0,1),(0,2),(2,3),(3,4)]
for _ in range(8):
    retreat=np.zeros(len(v))
    for a,b in pairs:
        for mid in (np.arange(.04,1,.04) if a==2 or b==2 else [.25,.5,.75]):
            p=(1-mid)*fitted[a]+mid*fitted[b]
            d,h=probe(p,triangles(int(mid*32) if b==1 else 0))
            retreat[f[h>0].ravel()]=.19
    if not retreat.any():break
    print('blend relief',np.count_nonzero(retreat))
    for p in fitted:p-=(retreat+.2*relax(retreat,2))[:,None]*normals(p)

# Spread any trapped folds across neighbouring triangles.
for p in fitted:
    for _ in range(12):
        h=cross(p)
        if not h.any():break
        patch=np.zeros(len(v))
        patch[f[h>0].ravel()]=1
        p+=np.maximum(patch,relax(patch,3))[:,None]*(relax(p,2)-p)

def encode(a,dtype):
    return base64.b64encode(np.ascontiguousarray(np.rint(a),dtype=dtype).tobytes()).decode()
import xatlas
cache=scratch/'layout.npz'
if not cache.exists() or 'unwrap' in sys.argv:
    atlas=xatlas.Atlas()
    atlas.add_mesh(fitted[0].astype('f'),f.astype('u4'))
    pack=xatlas.PackOptions()
    pack.resolution=1536
    pack.padding=8
    atlas.generate(pack_options=pack)
    mapping,indices,uv=atlas[0]
    np.savez(cache,mapping=mapping,indices=indices,uv=uv)
layout=np.load(cache)
mapping,indices,uv=[layout[k] for k in ('mapping','indices','uv')]
print('mesh',len(mapping),len(indices))
if 'knit' in sys.argv or 'print' in sys.argv:
    sys.path.insert(0,str(here.parents[1]/'tools'))
    from gauntlet import texture
    from PIL import Image
    length=np.take([18,60,76,80,76,67],region)
    arc=panel[:,2]
    dorsal=np.where(region==0,np.maximum(n[:,2],-n[:,0]),panel[:,1])
    side=panel[:,0]
    near=np.minimum.reduce([probe(p,tracks[i==1])[0] for i,p in enumerate(fitted)])
    purchase=smooth(.06,.42,relax(smooth(1.95,.8,near),5))
    # Integrate visibility on the posed glove against the actual recessed wheel.
    vertices=np.ascontiguousarray(np.vstack((fitted[0],wheel)),float)
    faces=np.ascontiguousarray(np.vstack((f,wf+len(v))),"i")
    vn=np.zeros_like(vertices)
    vn[:len(v)]=normals(fitted[0])
    bareLight=np.zeros(len(vertices),"f")
    mounted=np.zeros_like(bareLight)
    lib.light(len(vertices),len(v),len(faces),len(f),ptr(vertices),ptr(vn),
              ptr(faces),ptr(bareLight),ptr(mounted),96)
    visibility=relax(mounted[:len(v)],2)
    # Leave a little bounced light inside the wheel openings.
    irradiance=.07+.93*visibility**1.15
    # The gusset picks up reflected light from the red back panel.
    irradiance+=.17*pad*(1-irradiance)
    params=np.column_stack((region,arc,dorsal,side,length,irradiance,purchase))
    print('texture')
    color,weave=texture(fitted[0][mapping],indices,uv,params[mapping])
    for ar,name in [(color,'knit'),(weave,'relief')]:
        Image.fromarray(ar).save(here.parents[1]/'textures'/(name+'.webp'),quality=94)
    if 'print' in sys.argv:sys.exit(0)
release=grasp(base,base,head,0,0)-grasp(base,base,head,0)
# Support the heel above the lower spoke without moving the finger roots.
arch=smooth(-29,-49,x0)*smooth(-83,-56,x0)*smooth(135,105,z0)
heel=-6.4*arch*np.exp(-((y0+37)/13)**2)
release[:,2]-=heel
for layer in fitted+poses:layer[:,2]+=heel
def handLayer(frames):
    # Sparse deltas for independently actuated paddles and the balance adjustment.
    base=frames[0];n=normals(base)
    keys=[]
    # At high pronation the heel follows the forearm. Keep the pad planted.
    # The right hand sits lower and fractionally further out on its rest.
    loose=freedom*smooth(0,-26,bx)*smooth(-98,-49,bx)
    right=base.copy()
    right[:,2]+=loose*(3.1*smooth(141,103,bz)+3.0*smooth(-7,-31,y0))
    # The outboard knuckles sit at different depths. Let the right index
    # open slightly with the glove still seated on the grip.
    index=smooth(120,130,z0)*smooth(150,138,z0)*smooth(-29,-10,x0)*smooth(28,8,x0)
    right[:,2]+=relax(index*freedom,8)*smooth(4,21,y0)*2.1
    right[:,1]-=relax(index*freedom,6)*smooth(4,21,y0)*4.0
    right[:,1]-=freedom*3.3*smooth(25,37,y0)*np.exp(-((z0-139)/8)**2)
    right[:,1]-=loose*(2.7*smooth(150,120,bz)+3.5*smooth(130,145,bz))*smooth(-4,19,by)
    # Let tension redistribute the offset between the tip and the knuckle.
    shift=right-base
    mobile=(smooth(0.4,3.5,surface.query(base)[0])*smooth(126,98,z0))[:,None]
    for _ in range(20):
        shift+=.8*mobile*(relax(shift,1)-shift)
    right=base+shift+rightShift-leftShift
    for i,p in enumerate(frames+[base+release,right]):
        d,h=probe(p,tracks[i==1])
        print('final',i,'hardware',h.sum(),'self',cross(p).sum(),np.round([d[region==k].min() for k in range(1,6)],3))
        pos=np.rint(p*100)-np.rint(base*100)
        nn=np.rint((normals(p)-n)*100)
        contact=np.rint(d*100)
        if not i:dist=contact
        flags=(np.any(pos!=0,axis=1)|np.any(nn!=0,axis=1)|(contact!=dist))[mapping]
        rows=mapping[flags]
        keys.append([encode(np.where(flags)[0],'<u2'),encode(pos[rows],'<i2'),encode(nn[rows],'<i2'),encode((contact-dist)[rows],'<i2')])
    return dict(v=encode(base[mapping]*100,'<i2'),n=encode(n[mapping]*127,'i1'),d=encode(dist[mapping],'u1'),keys=keys[1:])
# Compression moves the lining inward at every contact point.
skin=[]
for p,original in zip(fitted,poses):
    normal=normals(p)
    # Keep the underlying hand posed by the anatomical rig. On contact,
    # seat it behind the crushed fabric rather than protruding through it.
    distance=((p-original)*normal).sum(1)
    compressed=original-normal*np.maximum(0,.5-distance)[:,None]
    lining=relax(compressed,1)*.2+compressed*.8
    for _ in range(10):
        hit=cross(lining)
        if not hit.any():break
        mask=np.zeros(len(lining))
        mask[f[hit>0].ravel()]=1
        lining+=np.maximum(mask,relax(mask,3))[:,None]*(relax(lining,2)-lining)
    skin.append(lining)
# The cuff shares the end frame of the forearm. Keep all controls outside its weights.
unwrapped=fitted[0]+release
weight=smooth(88,0,((unwrapped-wrist)*axis).sum(1))
data=dict(index=encode(indices,'<u2'),uv=encode(uv*65535,'<u2'),region=encode(region[mapping],'u1'),
    wrist=encode(weight[mapping]*255,'u1'),cloth=handLayer(fitted),bare=handLayer(skin))
(here.parents[1]/'lib'/'poses.js').write_text('// BodyParts3D, The Database Center for Life Science, CC BY-SA 2.1 Japan. See LICENSE for credits.\nconst fittedHand='+json.dumps(data,separators=(',',':'))+';\n')
