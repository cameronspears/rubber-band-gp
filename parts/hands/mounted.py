from seat import *
from scipy.sparse import csr_matrix,diags
from articulation import encode
a,b=f.ravel(),np.roll(f,1,axis=1).ravel()
adj=csr_matrix((np.ones(len(a)),(a,b)),shape=(len(p),len(p)))
adj=diags(1/adj.sum(1).A1)@adj
def smooth(a,b,x):
    u=np.clip((x-a)/(b-a),0,1)
    return u*u*(3-2*u)
def relax(p,n):
    for _ in range(n):p=.48*p+.52*(adj@p)
    return p
def normals(p):
    t=p[f]
    fn=np.cross(t[:,1]-t[:,0],t[:,2]-t[:,0])
    n=np.stack([np.bincount(a,np.repeat(u,3),minlength=len(p)) for u in fn.T],1)
    return n/np.maximum(1e-10,np.linalg.norm(n,axis=1,keepdims=True))
def probe(q,tri):
    h=np.zeros(len(f),'i');u=np.zeros(len(f),'i')
    gap=np.empty(len(q));which=np.zeros(len(q),'i')
    lib.check(len(q),ptr(q),len(f),ptr(f),len(tri),ptr(tri),ptr(gap),ptr(which),ptr(h))
    lib.selfHits(ptr(q),len(f),ptr(f),ptr(u))
    return gap,h,u
def glove(v,tri):
    n=relax(normals(v),6)
    gap,_,_=probe(v,tri)
    band=smooth(-68,-100,p[:,0])
    extra=1.85+band*(3+3*np.exp(-((p[:,0]+91)/4)**2))
    offset=np.minimum(extra,gap-.16+smooth(1.8,2,gap)*extra)
    thickness=offset.copy()
    for _ in range(16):
        q=np.ascontiguousarray(v+n*thickness[:,None])
        gap,h,u=probe(q,tri)
        if not (h.any() or u.any()):break
        m=np.zeros(len(p));m[f[(h+u)>0].ravel()]=1
        thickness*=1-.36*np.maximum(m,relax(m,3))
    print('cloth',h.sum(),u.sum(),round(thickness.min(),3))
    return q,gap

def grip(side):
    x=np.load(d/(side+'.npy'))
    left=side=='left'
    def wheel(step):
        mesh=hardware(37+step)
        return mirror(mesh) if left else mesh
    x[17]+=1.25 if left else 1.4
    frames=[x.copy() for _ in range(5 if left else 2)]
    frames[1][17]+=2.15 if left else 2.6
    if left:
        for key,t in zip(frames[2:],(.33,.67,1)):
            key[6:11]+=t*np.array([-2.1,2.25,0,-.8,-2])
        # Fit the pad to either side of a 30 degree detent. These offsets
        # rotate the saddle and both phalanges relative to the contact pose.
        for angles_at_stop in ([3.776,.977,4.531,-2.603,.395],[-4.601,-.271,-2.487,3.5,2.505]):
            key=frames[4].copy()
            key[6:11]+=angles_at_stop
            frames.append(key)
    half=x.copy()
    half[17]+=.72 if left else .84
    frames.append(half)
    bare=[mount(u,x) for _,u in evaluate(rig,list(map(angles,frames)),idx,wt,p)]
    tracks=[wheel(0),wheel(32)]+[wheel(0)]*(len(frames)-2)
    tracks[-1]=wheel(16)
    cloth=[glove(u,m)[0] for u,m in zip(bare,tracks)]
    # Limit the fabric by the swept clearance, including between key poses.
    for a,b,offset in [(0,-1,0),(-1,1,16)]:
        for step in (0,4,8,12,16):
            t=step/16
            track=wheel(offset+step)
            for _ in range(8):
                q=np.round((1-t)*cloth[a]+t*cloth[b],2)
                gap,h,_=probe(q,track)
                patch=np.clip((.12-gap)/.25,0,1)
                patch[f[h>0].ravel()]=1
                if not patch.any():break
                scale=1-.13*np.maximum(patch,relax(patch,3))
                for j in (a,b):
                    cloth[j]=bare[j]+(cloth[j]-bare[j])*scale[:,None]
                if a==0:
                    for j in range(2,len(frames)-1):
                        cloth[j]=bare[j]+(cloth[j]-bare[j])*scale[:,None]
    for q in cloth:
        blend=smooth(-54,-88,p[:,0])[:,None]
        q+=blend*(relax(q,10)-q)
        q[:]=np.round(q,2)
        for _ in range(4):
            _,_,hit=probe(np.round(q,2),tri)
            if not hit.any():break
            ring=np.zeros(len(p))
            ring[f[hit>0].ravel()]=1
            q+=np.maximum(ring,relax(ring,2))[:,None]*(relax(q,2)-q)
    target=tracks[0]
    for j,k in ([(0,2),(2,3),(3,4),(4,5),(4,6)] if left else []):
        for t in (.25,.5,.75):
            for _ in range(8):
                q=np.round((1-t)*cloth[j]+t*cloth[k],2)
                _,hit,_=probe(q,target)
                if not hit.any(): break
                patch=np.zeros(len(p))
                patch[f[hit>0].ravel()]=1
                scale=1-.3*np.maximum(patch,relax(patch,3))
                for l in range(len(frames)):
                    cloth[l]=bare[l]+(cloth[l]-bare[l])*scale[:,None]
    return x,cloth,bare,tracks

def bake():
    right=grip('right')
    left=grip('left')
    cloth=right[1]
    region=np.array([0,1,1,1,0,2,2,2,0,3,3,3,0,4,4,4,0,5,5,5])[idx[:,0]]
    sys.path.insert(0,str(here.parents[1]/'tools'))
    from gauntlet import texture, knuckle_fields
    from PIL import Image
    cache=d/'scanlayout.npz'
    q=cloth[0]
    if not cache.exists():
        import xatlas
        atlas=xatlas.Atlas()
        atlas.add_mesh(q.astype('f'),f.astype('u4'))
        pack=xatlas.PackOptions()
        pack.resolution=1536
        pack.padding=8
        atlas.generate(pack_options=pack)
        np.savez(cache,*atlas[0])
    mapping,faces,uv=np.load(cache).values()
    print('uv',len(mapping))
    assert len(mapping)<32768
    head=np.array(rig['head'])
    delta=np.array(rig['tail'])-head
    size=np.linalg.norm(delta,axis=1)
    joint=idx[:,0]
    prior=np.cumsum(size.reshape(5,4)[:,1:],axis=1)
    arc=np.sum((p-head[joint])*delta[joint],axis=1)/size[joint]
    arc+=np.column_stack([np.zeros((5,2)),prior[:,:2]]).ravel()[joint]
    length=np.r_[18,prior[:,2]][region]
    normal=relax(normals(p),3)
    purchase=smooth(.06,.42,relax(smooth(1.95,.8,probe(q,tri)[0]),5))
    points,_=evaluate(rig,[angles(right[0])],idx,wt,p)[0]
    joints=mount(points.reshape(-1,3),right[0]).reshape(-1,2,3)
    tension,folds=knuckle_fields(p,right[2][0],f,joints)
    # Runtime contact lighting already accounts for the wheel and adjacent fingers.
    params=np.column_stack((region,arc,normal[:,2],normal[:,1],length,np.ones(len(p)),purchase,tension,folds))
    for ar,name in zip(texture(q[mapping],faces,uv,params[mapping]),['knit','relief']):
        path=d/(name+'.webp')
        Image.fromarray(ar).save(path,quality=94)
    def pack(x,cloth,bare,tracks):
        center=mount(np.array([-102,4,146]),x)*.001
        axis=Rotation.from_euler('xyz',x[3:6],degrees=True).apply([1,0,0])
        def layer(points):
            keys=[]
            base=points[0];n=normals(base)
            for i,(u,m) in enumerate(zip(points,tracks)):
                state,gap=inspect(u,m)
                if i==0:
                    dist=np.round(gap*100)
                    continue
                dp=np.rint(u*100)-np.rint(base*100)
                dn=np.rint((normals(u)-n)*100)
                dg=np.rint(gap*100)-dist
                flags=(np.any(dp!=0,axis=1)|np.any(dn!=0,axis=1)|(dg!=0))[mapping]
                rows=mapping[flags]
                keys.append([encode(np.where(flags)[0].astype('<u2')),encode(dp[rows].astype('<i2')),
                             encode(dn[rows].astype('<i2')),encode(dg[rows].astype('<i2'))])
            return dict(v=encode(np.rint(base[mapping]*100).astype('<i2')),n=encode(np.rint(n[mapping]*127).astype('i1')),
                        d=encode(dist[mapping].astype('u1')),keys=keys)
        return dict(mount=np.r_[center,axis].tolist(),cloth=layer(cloth),bare=layer(bare))
    data=dict(index=encode(faces.astype('<u2')),uv=encode(np.rint(uv*65535).astype('<u2')),
              region=encode(region[mapping].astype('u1')),left=pack(*left),**pack(*right))
    # Only the hand inspection view needs the mesh under the gloves.
    skin=dict(left=data['left'].pop('bare'),right=data.pop('bare'))
    credit='// Hand by Artec Group inc., CC BY 3.0. Mirrored, simplified and articulated. See LICENSE.\n'
    for file,name,payload in [('poses','fittedHand',data),('bare','bareHand',skin)]:
        asset=credit+'const '+name+'='+json.dumps(payload,separators=(',',':'))+';\n'
        (d/(file+'.js')).write_text(asset)
bake()
