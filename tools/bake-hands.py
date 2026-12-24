"""Fit Artec Group's CC BY 3.0 Hand to the wheel. From the project root:
Unpack the archive specified in hand-source.json into evidence/human/source
and run python3 tools/bake-hands.py evidence/human. Uses trimesh, NumPy,
SciPy, fast-simplification, xatlas and Pillow. All positions here are mm.
"""
import base64, hashlib, json, sys
from pathlib import Path
import numpy as np
import trimesh
from scipy.sparse import csr_matrix, diags
from scipy.spatial.transform import Rotation
from scipy.spatial import cKDTree
import fast_simplification
import xatlas
from PIL import Image

out=Path(sys.argv[1])
info=json.loads(Path('tools/hand-source.json').read_text())
path=out/'source/Hand.ply'
if not path.is_file():
    path=next(p for p in (out/'source').rglob('Hand.ply') if p.is_file())
assert hashlib.sha256(path.read_bytes()).hexdigest()==info['sha256'], 'Check Artec source'
def norm(v):
    return np.linalg.norm(v,axis=-1)
def unit(v):
    return v/np.maximum(1.e-10,norm(v)[...,None])
def dot(u,v):
    return (u*v).sum(-1)
def smooth(a,b,x):
    t=np.clip((x-a)/(b-a),0,1)
    return t*t*(3-2*t)
def save(file,data):
    file.write_text(json.dumps(data,separators=(',',':'),default=lambda a:a.tolist()))

# Reflect the scanned left hand for the right grip. The racing driver
# wears a slightly larger glove. Preserve proportions across every bone.
scale=1.075
def orient(v):
    return v*scale+[-27,4,164]
mesh=trimesh.load(path,process=False)
assert mesh.is_watertight and len(mesh.faces)==800000
xyz=orient(mesh.vertices[:,[1,0,2]]*[1,-1,-1])
triangles=np.ascontiguousarray(mesh.faces[:,::-1],dtype=np.int32)
def reduce(n):
    return fast_simplification.simplify(xyz.copy(),triangles.copy(),target_count=n,agg=7)
hi,hi_f=reduce(98000)
save(out/'high.json',dict(v=hi.round(4),f=hi_f))
source,f=reduce(16100)
del mesh,xyz,triangles
a,b=f.ravel(),np.roll(f,1,axis=1).ravel()
adj=csr_matrix((np.ones(len(a)),(a,b)),shape=(len(source),)*2)
adj=diags(1/np.maximum(1,np.asarray(adj.sum(axis=1)).ravel()))@adj
def relax(v,steps,rate=.45):
    for _ in range(steps):
        v=v+rate*(adj@v-v)
    return v
def normals(v):
    u,w,q=v[f].transpose(1,0,2)
    return unit(np.column_stack([np.bincount(a,np.repeat(t,3),len(v)) for t in np.cross(w-u,q-u).T]))
def volume(v):
    r,s,t=v[f].transpose(1,0,2)
    return dot(r,np.cross(s,t)).sum()/6
rest=[orient(np.array(p)) for p in info['axes'].values()]
names=list(info['axes'])
bone_digits=np.repeat(np.arange(6),[1,3,4,4,4,4])
def segments(chains):
    return np.array([[a,b] for chain in chains for a,b in zip(chain,chain[1:])])
def bone_list(chains,rotations=None):
    bones=[]
    for i,chain in enumerate(chains):
        parent='wrist' if i else ''
        for j,(p,q) in enumerate(zip(chain,chain[1:])):
            name=names[i]+('.'+str(j+1) if i else '')
            bones.append([name,parent,p,q,i,np.eye(3) if rotations is None else rotations[len(bones)]])
            parent=name
    return bones

# Surface diffusion across the web keeps the neighboring phalanges
# independent even when they later share a contact patch.
def bind(v):
    distances=[]
    for h,t in segments(rest):
        d=t-h
        s=np.clip(dot(v-h,d)/dot(d,d),0,1)
        distances.append(norm(v-h-s[:,None]*d))
    d=np.stack(distances,axis=1)
    # Use hard seeds in the middle of shafts, then diffuse along the
    # scanned topology so no weights leak across air between fingers.
    chain=d.argmin(1)
    w=np.exp((d.min(1)[:,None]**2-d*d)/37)
    w/=w.sum(1)[:,None]
    root=np.isin(chain,[0,1,4,8,12,16])
    base=relax(w,32,.75)
    w=relax(w,9,.7)
    k=relax(root.astype(float),14)
    w+=k[:,None]*(base-w)
    w[w<.00015]=0
    return w/w.sum(1)[:,None]
weights=bind(source)
# The trapezium supports the thumb at the radial edge of the carpus.
# Keep the hypothenar heel bound to the wrist as the thumb opposes.
heel=weights[:,1]*smooth(28,-12,source[:,1])
weights[:,1]-=heel
weights[:,0]+=heel
region=bone_digits[weights.argmax(1)]
region[np.isin(weights.argmax(1),[4,8,12,16])]=0
def frame(axis,normal):
    t=unit(axis)
    b=unit(np.cross(normal,t))
    return np.stack([t,b,np.cross(t,b)],axis=-1)
def bases(chains,closed=False,roll=0):
    result=[]
    for j,chain in enumerate(chains):
        for k,(p,q) in enumerate(zip(chain,chain[1:])):
            if j==1:
                # Roll the nail into opposition as the pad rounds the inside
                # of the handle. A single world-space axis overtwists the tip.
                guide=([-1,.36,.42] if k==0 else [-1,.52+roll,-.36] if k==1 else [-1,.58+roll,-1.36+roll]) if closed else [-.65,.34,1]
            else:
                # Rotation around the transverse axis, with a different
                # finger cascade at the ulnar edge.
                guide=np.cross(q-p,[0,1,0])
            result.append(frame(q-p,guide))
    return np.array(result)
initial=bases(rest)
def pose(pull=0,reach=0,squeeze=0):
    # IK goals for knuckles, finger bends and control points. Conserve
    # length along the chain, including the distal link on each shift.
    wrist=np.array([[-101,-5,131],[-77,-3,135]],float)
    # The MCP sits on the driver's side of the handle. The tip goes
    # through the opening, opposing the index finger in depth.
    goals=[
        [[-71,11,136],[-32,23-3*reach,116+reach],[-18-21*reach,22-reach,89-2*reach],[8-45*reach,17,83-23*reach]],
        [[-10,31.4,146],[28-3*pull,35-1.4*pull,132+2*pull],[40-2*pull,32,108],[33-10*pull,26+1.6*pull,92]],
        [[-6,10.3,147],[33-3*pull,11+1.4*pull,133+1.4*pull],[41-2.5*pull,9,106],[32-9*pull,7+1.8*pull,83]],
        [[-10,-11.5,146],[26,-13,128],[24,-11,104],[8,-7,96]],
        [[-19,-31.7,143],[12,-36,137],[24,-32,122],[19,-25,103]]]
    chains=[wrist]
    for i,g in enumerate(goals,1):
        L=norm(np.diff(rest[i],axis=0))
        g=np.array(g,float)
        if i==1:
            h=g[0]
        else:
            g[1,2]-=squeeze*1.15
            g[2,0]-=squeeze*.48
            h=g[0]-L[0]*unit(g[0]-[-79,16-10.8*(i-2),135])
            g=np.vstack([h,g])
        pts=[h]
        for l,q in zip(L,g[1:]):
            pts.append(pts[-1]+l*unit(q-pts[-1]))
        chains.append(np.array(pts))
    return chains

def transform(chains,amount,roll=0):
    # Interpolate in joint space, then forward-kinematics down each
    # chain. A normalized quaternion blend preserves digital pads.
    R=bases(chains,True,roll)@initial.transpose(0,2,1)
    rot=Rotation.from_rotvec(Rotation.from_matrix(R).as_rotvec()*amount)
    matrices=rot.as_matrix()
    joints=[]
    for i,(orig,target) in enumerate(zip(rest,chains)):
        pts=[orig[0]*(1-amount)+target[0]*amount]
        for r,d in zip(matrices[bone_digits==i],np.diff(orig,axis=0)):
            pts.append(pts[-1]+r@d)
        joints.append(np.array(pts))
    q=rot.as_quat()
    q[q[:,3]<0]*=-1
    v=segments(rest)[:,0]
    h=segments(joints)[:,0]
    # Dual-quaternion skinning. Align antipodal rotations before
    # blending. The dual part interpolates joint translations.
    def product(a,b):
        u,w=a[:,:3],a[:,3:]
        v,z=b[:,:3],b[:,3:]
        return np.c_[u*z+w*v+np.cross(u,v),w*z-dot(u,v)[:,None]]
    def mix(x):
        return np.einsum("ij,jk->ik",weights,x)
    q0=mix(q)
    t=h-rot.apply(v)
    q1=mix(product(np.c_[t,np.zeros(len(t))],q))
    trans=product(q1,q0*[-1,-1,-1,1])[:,:3]/dot(q0,q0)[:,None]
    blend=Rotation.from_quat(q0)
    def skin(points):
        return blend.apply(points)+trans
    return skin,joints,matrices,blend

# Signed distance from the measured pad to a convex 24-facet handle.
# The inboard lip carries the thenar pad. The finger side is slimmer.
az=np.arange(24)*np.pi/12
rim=np.round(np.c_[17.45*np.sin(az)-1.12-.64*np.cos(az),116+16.5*np.cos(az)],2)
edge=np.roll(rim,-1,axis=0)-rim
walls=unit(np.c_[-edge[:,1],edge[:,0]])
support=dot(walls,rim)
def distance(xz):
    dist=np.einsum('ij,kj->ik',xz,walls)-support
    k=dist.argmax(1)
    return dist[np.arange(len(xz)),k],walls[k]
circle=np.vstack([np.c_[rim[:,0],np.full(24,y),rim[:,1]] for y in [-58,55]])
rim_faces=[]
for i in range(24):
    j=(i+1)%24
    rim_faces.extend([[i,j,j+24],[i,j+24,i+24]])
    if 0<i<23:
        rim_faces.extend([[0,j,i],[24,i+24,j+24]])

# Retain local scan detail and smooth the compressive folds where
# rotations differ across the thumb web. Solve for a displacement
# whose edges follow both neighboring bone rotations.
from scipy.sparse.linalg import factorized
confidence=np.clip(weights.max(1),0,1)
lambda0=.012+.14*confidence**4
L=diags(1+lambda0)-adj
solve=factorized(L.tocsc())
def tissue(v,rot):
    e=source[a]-source[b]
    m=rot.as_matrix()
    e=np.einsum('ijk,ik->ij',(m[a]+m[b])*.5,e)
    d=np.stack([np.bincount(a,t) for t in e.T],1)/np.bincount(a)[:,None]
    return solve(d+lambda0[:,None]*v)

# Intrinsic coordinates on the unposed scan, measured along each ray.
axis,side,arc,length=np.zeros((4,len(source)))
for i,chain in enumerate(rest):
    selected=np.where(region==i)[0]
    if not len(selected):continue
    lengths=norm(np.diff(chain,axis=0))
    start=np.r_[0,lengths.cumsum()]-(lengths[0] if i>1 else 0)
    length[selected]=start[-1]
    for j,idx in enumerate(np.where(bone_digits==i)[0]):
        ids=selected[weights[selected].argmax(1)==idx]
        if i==0:ids=selected
        if not len(ids):continue
        coords=np.einsum('ij,jk->ik',source[ids]-chain[j],initial[idx])
        arc[ids]=start[j]+coords[:,0]
        side[ids],axis[ids]=unit(coords[:,1:]).T
arc[region==0]=source[region==0,0]+98
tip=length-arc
nail=(region>0)*smooth(17,12,tip)*smooth(-1,3,tip)*smooth(.43,.8,axis)
# Clearance between fingers for the seam allowances, ramped from the
# knuckle towards each independent fingertip.
finger=region>=2
lo=np.array([-50,-50,21.25,-.15,-21,-42])[region]
hi=np.array([50,50,43,20.25,-1.15,-22])[region]
pad=(region==2)|(region==3)
def separate(v,extra):
    y=v[:,1]
    t=finger*smooth(-1,12,arc)
    y+=t*(np.clip(y,lo+extra,hi-extra)-y)
def compress(v,margin,pull=0,reach=0):
    x,y,z=v.T
    # Project both grip faces and their chord midpoints. No fillet
    # can run through the handle between two valid vertices.
    xz=v[:,[0,2]]
    mask=(norm(xz-[0,116])<23)&(y<58)&(y>-59)
    d,g=distance(xz[mask])
    xz[mask]+=g*np.maximum(0,margin-d)[:,None]
    v[:,[0,2]]=xz
    # The housing has a bevel below the ring and little fingertips.
    lower=(region>=4)&(x<18+margin)
    z[lower]=np.maximum(z[lower],94.2+margin)
    press=pad&(x>18)&(z<100)
    x[press]=np.maximum(x[press],28-5*pull+margin)
    # The thumb bears on the bridge at the base of its opening.
    # Flatten the loaded patch, with a rounded falloff on both sides.
    spur=(region==1)&(z<103)&(z>67)
    dy=np.maximum(0,11.1+margin-y)
    falloff=smooth(-25,-17,x)*smooth(10,1,x)
    y[spur]+=(dy*falloff)[spur]
    # Keep the loaded pad clear of the control cluster and roller.
    # Only the reaching thumb passes over the dial.
    roller=(region==1)&(z<83)&(x<(-24+16*reach))
    height=np.sqrt(np.maximum(0,(6.18+margin)**2-(y[roller]-18)**2))
    limit=-19-height*smooth(83,78,z[roller])
    x[roller]=np.minimum(x[roller],limit)
    button=(region==1)&(z<70)&(x<-16)
    x[button]=np.minimum(x[button],-20-8.4*smooth(70,62,z[button])-margin)
    return v
def fabric(bare,effort):
    normal=unit(relax(normals(bare),4))
    # A tensioned shell bridges hollows between the phalanges. The
    # offset depends on the panel and the side of the flexion crease.
    fold=np.cos(1.42*(tip+side))*np.exp(-((tip-23)/5.8)**2)
    seam=np.exp(-((axis-.39)/.17)**2)*(region>0)*smooth(2,16,arc)
    slack=(1.89+.35*seam+.31*fold*smooth(.7,-.1,axis)-effort*.28)
    # Allow extra material over the cuff and the first web.
    slack+=.92*smooth(-48,-83,source[:,0])
    outer=bare+normal*slack[:,None]
    outer+=.68*(relax(outer,4)-outer)
    return outer
def chords(v):
    xz=v[:,[0,2]]
    d=norm(xz-[0,116])
    close=(d[a]<23)&(d[b]<23)&(v[a,1]<58)&(v[b,1]<58)
    first,last=a[close],b[close]
    for _ in range(2):
        lift=np.zeros(len(v))
        for t in (.2,.4,.6,.8):
            q=xz[first]*t+xz[last]*(1-t)
            gap,_=distance(q)
            np.maximum.at(lift,first,.077-gap)
            np.maximum.at(lift,last,.077-gap)
        xz+=unit(xz-[0,116])*lift[:,None]
    v[:,[0,2]]=xz
# Keep the web clear by redistributing the load over its neighborhood.
# A local, smoothed pressure restores lost palm volume where the pad
# is not constrained by the handle or adjacent fingers.
web=relax(smooth(26,6,arc)*finger,18)
palm=relax(np.isin(weights.argmax(1),[0,1,4,8,12,16]).astype(float),25)
def settle(v,weight):
    inflated=unit(relax(normals(v),30))
    # Leave the concave web free of outward pressure.
    inward=smooth(150,127,source[:,2])*smooth(-75,-50,source[:,0])
    webbing=smooth(44,18,norm(source-[-45,24,124]))
    weight*=1-.92*inward*webbing
    strength=.2+.8*palm
    v+=inflated*(strength*weight)[:,None]
    v+=np.maximum(palm,web)[:,None]*(relax(v,9)-v)*.55
    return v

def deform(amount=1,pull=0,reach=0,force=0):
    skin,joints,rot,blend=transform(pose(pull,reach,force),amount,1.08*reach)
    raw=skin(source)
    bare=tissue(raw,blend) if amount else source.copy()
    # Bring the palm to the wheel from outside. Keep the open
    # palm clear of the handle while the fingers are extending.
    approach=np.array([0,0,15*(1-smooth(.31,.85,amount))])
    bare+=approach
    joints=[p+approach for p in joints]
    # The base of the thumb shares the thenar pad with the palm.
    # Spread the rotation across it before fitting the garment.
    thenar=smooth(48,18,norm(source-[-46,24,123]))
    # Protect the dorsal joint caps from the smoothing on the palmar side.
    cap=smooth(21,6,norm(source-[-50,58,143]))
    thenar*=1-.82*cap
    bare+=thenar[:,None]*amount*(relax(bare,55)-bare)
    bare[:,0]+=amount*1.05*smooth(33,8,norm(source-[-36,54,131]))
    active=smooth(.4,.98,amount)
    bare=bare+active*(relax(bare,4)-bare)*.36
    bare=settle(bare,amount*4.45) if amount else bare
    # The extensor tendon lies close to the joint on the radial side.
    # Carry the crest with the scan and keep the concave web compliant.
    distal=smooth(14,4,norm(source-[-31,79,139]))
    tendon=smooth(19,7,norm(source-[-42,69,140]))
    bare+=unit(relax(normals(bare),6))*((1.78*cap+.94*distal-.82*tendon)*amount)[:,None]
    # Along the first web, volume displaced by the MCP crease rounds
    # the transition into the proximal phalanx.
    fan=smooth(19,5,norm(source-[-48,62,124]))
    bare+=unit(relax(normals(bare),9))*((1.7+reach)*fan*amount)[:,None]
    for _ in range(3):
        if active:
            offset=compress(bare.copy(),1.32,pull,reach)
            separate(offset,1)
            bare+=active*(offset-bare)
            bare+=.32*(relax(bare,2)-bare)
    # Fit the wheel only after the naked fingers have closed.
    glove=fabric(bare,force)
    # When open the glove bridges the narrow valley in the first web.
    # Do not extrude two independent panels into the same fold.
    gusset=smooth(23,8,norm(source-[-31,44,135]))*(1-active)
    glove+=gusset[:,None]*(relax(glove,24)-glove)
    if active:
        # Seat the distal pads on the moving paddle as a unit.
        for i in (2,3):
            select=(region==i)&(glove[:,2]<96.8)
            if not np.any(select):continue
            travel=np.clip(glove[select,0].min()-(27.4-5*pull),-4,4)
            w=(region==i)*smooth(120,98,glove[:,2])
            glove[:,0]-=travel*w*active
            bare[:,0]-=travel*w*active
        for _ in range(3):
            offset=compress(glove.copy(),.058,pull,reach)
            separate(offset,0)
            glove+=active*(offset-glove)
            glove+=.35*(relax(glove,2)-glove)
        offset=compress(glove.copy(),.048,pull,reach)
        separate(offset,0)
        glove+=active*(offset-glove)
        if active==1:
            chords(glove)
        # Under wrist rotation the web and finger roots have the
        # highest shear. Use curvature flow there, retaining distal creases.
        border=smooth(25,5,arc)*finger
        mask=np.maximum.reduce([thenar,smooth(26,5,norm(source-[-48,44,131])),border])
        mask=relax(mask,14)
        mcp=smooth(28,7,norm(source-[-49,54,134]))
        glove+=.74*mcp[:,None]*(relax(glove,15)-glove)
        glove+=thenar[:,None]*(relax(glove,42)-glove)
        glove+=mask[:,None]*(relax(glove,14)-glove)
        glove[:,0]+=2.3*active*smooth(25,8,norm(source-[-34,54,129]))
        # Enforce the lining clearance using surface-normal separation.
        # The handle and blade are rigid. Distribute the remaining
        # corrective displacement into the compliant skin.
        for _ in range(3):
            u=unit(relax(normals(bare),2))
            lift=np.maximum(0,.63-dot(glove-bare,u))
            correction=u*lift[:,None]
            glove+=.7*correction
            bare-=.35*correction
            compress(glove,.065,pull,reach)
        # The glove lining bridges the crease where the thumb rotates
        # away from the index metacarpal. Redistribute its allowance.
        crease=smooth(22,7,norm(source-[-34,46,129]))
        for points in (glove,bare):
            points+=crease[:,None]*(relax(points,47)-points)
        # The thumb base rolls over the trapezium. Spread compression
        # across the skin below the first metacarpal.
        root=smooth(19,5,norm(source-[-71,15,117]))
        bare+=root[:,None]*(relax(bare,18)-bare)
        compress(glove,.065,pull,reach)
        chords(glove)
    # Bridge the concave fold in the thumb gusset during closure.
    valley=smooth(15,5,norm(source-[-16,89,121]))*smooth(.27,.5,amount)*smooth(.74,.5,amount)
    glove+=valley[:,None]*(relax(glove,10)-glove)
    # The hand settles down the vertical handle as the thumb stays
    # on the shelf. The pad and finger contacts stop the movement.
    for layer in (bare,glove):
        x,y,z=layer.T
        slide=smooth(-10,-32,x)*smooth(99,116,z)*smooth(-88,-50,x)
        palm=smooth(99,120,z)*smooth(18,-17,x)
        y-=amount*(10*slide*smooth(-10,22,y)+11*palm)
        # The first web sinks below the index knuckle when the thumb
        # opposes it. Keep the loaded pad on the shelf, and take up the
        # excess high on the inside of the glove, away from the dial.
        heel=smooth(-61,-36,x)
        web=heel*smooth(84,113,z)*smooth(139,116,z)
        free=smooth(-19,-32,x)*smooth(94,107,z)
        y-=amount*(1-.40*reach)*web*(7.8*free*smooth(-19,6,y)
            +(1-free)*6.9*smooth(12,30,y))*smooth(1,-24,x)
        # Lift the index knuckle above the web. The back of the hand
        # spreads over the outside of the rubber, then tapers into the
        # unchanged wrist section. Both layers share the displacement.
        knuckle=smooth(132.8,145,z)*smooth(-64,-23,x)
        y+=amount*4.1*knuckle*smooth(10,32,y)*smooth(22,-4,x)
        span=smooth(-88,-57,x)*smooth(18,-14,x)
        z+=amount*7.6*span*smooth(133,158,z)
        crown=smooth(99,81,z)*smooth(21,31,y)*smooth(-37,-19,x)*smooth(13,-5,x)
        z+=amount*(1-reach)*2.3*crown
        # Ease the nail panel over the tip. Its lower edge stays in
        # the thumb well, clear of the rotating barrel.
        cap=smooth(102,87,z)*smooth(17,30,y)*smooth(4,-9,x)
        y+=amount*(1-reach)*cap*(1.85*smooth(92,82,z)-.65)
        layer+=.75*amount*cap[:,None]*(relax(layer,4)-layer)
    # Keep the two adjacent bone lengths exact while the thumb rolls.
    # Project the MCP onto the circle found by intersecting the two
    # spheres centred on the CMC and IP joints.
    for chain in joints:
        x,y,z=chain.T
        y-=amount*11*smooth(99,120,z)*smooth(18,-17,x)
    for chain,original in zip(joints,rest):
        for k,l in enumerate(norm(np.diff(original,axis=0))):
            chain[k+1]=chain[k]+unit(chain[k+1]-chain[k])*l
    cmc,mcp,ip,_=joints[1].copy()
    shaft=unit(ip-cmc)
    pivot=cmc+shaft*dot(mcp-cmc,shaft)
    radial=mcp-pivot
    u=smooth(-10,-32,mcp[0])*smooth(99,116,mcp[2])*smooth(-88,-50,mcp[0])
    guide=radial-[0,amount*(10*u+4.4*(1-.4*reach)),0]
    center=pivot+norm(radial)*unit(guide-dot(guide,shaft)*shaft)
    joints[1][1]=center
    edges=segments(rest)
    for i,(a,b) in enumerate(segments(joints)):
        d=b-a
        r=rot[i]
        rot[i]=frame(d,r[:,2])@frame(r@(edges[i,1]-edges[i,0]),r[:,2]).T@r
    # The index pad sweeps the chamfer of the paddle under load.
    clearance=.083*(region==2)*smooth(101,97,glove[:,2])
    glove[:,0]+=clearance
    return dict(v=glove,bare=bare,bones=bone_list(joints,rot))

grip=deform()
v=grip['v']
n=normals(v)
poses=[v]
motions=[deform(reach=1),deform(pull=1),deform(force=1)]
# The loaded pad stays still when it is pinned against a rolling detent.
mask=np.maximum(smooth(105,90,v[:,2])*(region==1),pad*smooth(109,100,v[:,2]))
offset=mask[:,None]*(v-motions[2]['v'])
motions[2]['v']+=offset
motions[2]['bare']+=offset*pad[:,None]
# Stabilize the patch under the metacarpal while the distal pad
# rolls. Carry its tangent positions through the linear pose blend.
anchor=(region==1)*smooth(87,61,arc)*smooth(4,.3,distance(v[:,[0,2]])[0])
for move in motions:
    for dim in [0,2]:
        shift=anchor*(v[:,dim]-move['v'][:,dim])
        move['v'][:,dim]+=shift
        move['bare'][:,dim]+=shift
    poses.append(move['v'])
atlas=xatlas.Atlas()
atlas.add_mesh(v.astype('float32'),f.astype('uint32'))
pack=xatlas.PackOptions()
pack.resolution=1536
pack.padding=8
atlas.generate(pack_options=pack)
mapping,indices,uv=atlas[0]
assert np.array_equal(mapping[indices],f)
from gauntlet import texture
# Integrate the local solid angle of the grip, glove and actual controls.
# Large hardware triangles need extra samples to catch a flat paddle
# or the shelf just below the thumb. Store the result in the fabric.
def visibility(points,n):
    groups=[points[f]]
    for obj in hardware.values():
        tri=np.array(obj['v'])[np.array(obj['f'])]
        tri=tri[tri[:,:,2].max(axis=1)>50]
        for _ in range(6):
            large=norm(np.cross(tri[:,1]-tri[:,0],tri[:,2]-tri[:,0]))>12
            groups.append(tri[~large])
            if not large.any():break
            u,w,q=tri[large].transpose(1,0,2)
            a,b,c=(u+w)/2,(w+q)/2,(u+q)/2
            tri=np.concatenate([np.stack(x,1) for x in [[u,a,c],[a,w,b],[b,q,c],[a,b,c]]])
        else:groups.append(tri)
    tri=np.concatenate(groups)
    face=np.cross(tri[:,1]-tri[:,0],tri[:,2]-tri[:,0])
    center=tri.mean(axis=1)
    tree=cKDTree(center)
    result=[]
    for start in range(0,len(points),512):
        v0=points[start:start+512]
        d,idx=tree.query(v0,k=192)
        ray=unit(center[idx]-v0[:,None])
        up=np.maximum(0,dot(ray,n[start:start+512,None,:]))
        down=np.maximum(0,-dot(face[idx],ray))
        weight=up*down/(2*np.pi*(d*d+1.25))
        result.append((weight*smooth(24,5,d)).sum(axis=1))
    return 1-.55*relax(np.clip(np.concatenate(result),0,1),3)

# Node constructs the same finished wheel as the game in millimetres.
import subprocess
hardware=json.loads(subprocess.check_output(['node','tools/hand-bench.mjs','--wheel']))
save(out/'wheel.json',hardware)
ao=visibility(v,n)*(.99-.22*smooth(22,16,norm(v[:,[0,2]]-[0,116]))-.06*smooth(0,1,abs(side))*(region>0))
params=np.column_stack((region,arc,axis,side,length,ao))
rgb,relief=texture(v[mapping],indices,uv,params[mapping])
Image.fromarray(rgb).save('textures/gauntlet.webp',quality=94,method=6)
Image.fromarray(relief).save('textures/weave.webp',quality=90,method=6)
closing=[deform(step/8) for step in range(9)]
asset=dict(**grip,source=source,open=closing[0]['v'],restBones=bone_list(rest),weights=weights,
           mapping=mapping,region=region,f=f,closing=closing,uv=uv[indices].reshape(-1,2),
           grip=dict(v=circle,f=rim_faces),rgb=ao[:,None]*np.where(axis[:,None]>.05,[.73,.72,.66],[.026,.03,.044]))
for key,frame in zip(['reach','pull','squeeze'],motions):
    asset[key]=frame['v']
    asset['bare'+key.title()]=frame['bare']
    asset[key+'Bones']=frame['bones']
save(out/'studio.json',asset)
compression=np.clip(norm(poses[-1]-v),0,1)
bare=grip['bare']

def pack_array(a,dtype):
    return base64.b64encode(np.round(a).astype(dtype).tobytes()).decode()
data=dict(grip=pack_array(rim*100,'<i2'),index=pack_array(indices,'<u2'),uv=pack_array(uv*65535,'<u2'),
          region=pack_array(region[mapping],'u1'),compression=pack_array(np.clip(compression[mapping]*255,0,255),"u1"),nail=pack_array(nail[mapping]*255,'u1'),
          base=pack_array(v[mapping]*100,'<i2'),normals=pack_array(n[mapping]*127,'i1'),
          skinbase=pack_array(bare[mapping]*100,'<i2'),skinnormals=pack_array(normals(bare)[mapping]*127,'i1'))
for key,move in zip(['reach','pull','squeeze'],motions):
    for name,points,ref in [(key,move['v'],v),('skin'+key,move['bare'],bare)]:
        data[name]=pack_array((points-ref)[mapping]*100,'<i2')
        data[name+'N']=pack_array((normals(points)-normals(ref))[mapping]*100,'<i2')
Path('lib/hands.js').write_text('// Hand by Artec Group inc. https://www.artec3d.com/3d-models/hand CC BY 3.0 https://creativecommons.org/licenses/by/3.0/ Mirrored, rigged, posed and clothed by tools/bake-hands.py.\nconst DRIVER_HAND='+json.dumps(data,indent=2)+';\n')
print(len(v),'vertices,',len(f),'triangles,',len(mapping),'UV vertices')
