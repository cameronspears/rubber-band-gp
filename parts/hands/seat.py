"""Seat the measured hand on the complete wheel. Use sample.mjs output in argv[1]."""
import ctypes as ct
import json
from pathlib import Path
import sys
import numpy as np
from scipy.ndimage import distance_transform_edt
from scipy.optimize import minimize
from scipy.spatial.transform import Rotation
from articulation import evaluate, unpack

here=Path(__file__).resolve().parent
out=here.parents[1]/'evidence/rest'
d=Path(sys.argv[1])
lib=ct.CDLL(str(d/'field.dylib'))
def ptr(a):
    assert a.flags.c_contiguous
    return ct.c_void_p(a.ctypes.data)
rig=json.loads((out/'scan.json').read_text())
p=unpack(rig.pop('pos'),'<f4').reshape(-1,3)
idx=unpack(rig.pop('idx'),'u1').reshape(len(p),-1)
wt=unpack(rig.pop('wt'),'<f4').reshape(len(p),-1)
f=unpack(rig.pop('faces'),'<u2').reshape(-1,3).astype('i')
data=json.loads((d/'frames.json').read_text())
motion=np.memmap(d/'motion','<f4','r').reshape(len(data['meta']),-1,3)
def hardware(frame):
    parts=[]
    for i,m in enumerate(data['meta'][frame]['matrix']):
        matrix=np.array(m).reshape(4,4)
        v=np.fromfile(d/f'position{i}','<f4').reshape(-1,3) if i else motion[frame,2*data['handCount']:]
        world=np.einsum('ij,jk->ik',v,matrix[:3,:3])+matrix[3,:3]
        parts.append(world[np.fromfile(d/f'index{i}','<i4').reshape(-1,3)]*1000)
    return np.ascontiguousarray(np.concatenate(parts))

def inspect(v,tri):
    v=np.ascontiguousarray(v,float)
    h=np.zeros(len(f),'i')
    dist=np.empty(len(v));which=np.zeros(len(v),'i')
    lib.check(len(v),ptr(v),len(f),ptr(f),len(tri),ptr(tri),ptr(dist),ptr(which),ptr(h))
    crossings=int(h.sum())
    h.fill(0)
    lib.selfHits(ptr(v),len(f),ptr(f),ptr(h))
    return dict(wheel=crossings,self=int(h.sum())),dist

# Distance field for the search only. Test the result on original faces.
origin=np.array([-95.133,-87.197,32.237])
spacing=.85
def field(tri):
    dims=np.array([204,200,180],dtype='i')
    hits=np.zeros(dims,'i1')
    lib.fill(ptr(dims),ptr(origin),ct.c_double(spacing),ptr(hits),len(tri),ptr(tri))
    solid=np.cumsum(hits,axis=0,dtype='i2')!=0
    s=distance_transform_edt(~solid)-distance_transform_edt(solid)
    return (s-.5*np.sign(s))*spacing
names=['opposition','abduction','roll','mcp','ip','spread','cup']
for digit in ['index','middle','ring','little']:
    names.extend(digit+suffix for suffix in ['MCP','PIP','DIP'])
initial=np.array([6,-2,6,0,-7,10, 14,43,39,6,13,-8,6, 26,49,31, 31,58,37, 36,66,42, 30,68,44],float)
limits=np.array([26,32,25,32,32,36, 41,27,30,42,44,16,10]+[18,29,22]*4)
pivot=np.array([-8,0,143.])
def angles(x):
    return dict(zip(names,x[6:]))
def mount(v,x):
    return Rotation.from_euler('xyz',x[3:6],degrees=True).apply(v-pivot)+pivot+x[:3]
def pose(x):
    q,v=evaluate(rig,[angles(x)],idx,wt,p)[0]
    return mount(v,x)
def mirror(tri):
    return np.ascontiguousarray(tri[:,:,[0,1,2]]*[1,1,-1])
tri=hardware(37)
from scipy.spatial import cKDTree


def project(v):
    a,b,c=v.transpose(2,0,1)
    X=393+.97906*a+.20357*b
    Y=-111-.20357*a+.97906*b
    return np.stack([640-877.18*c/(X-.128736*Y),360-870*(Y+.128736*X)/(X-.128736*Y)],2)

def contours(poses,groups,scale,side):
    # Measured left and reflected right contours at 1280 by 720.
    # Allow for a 2 mm glove over the scan and a thicker cuff.
    uv=project(poses)
    px,py=uv[0].T
    palm=np.isin(groups,[0,1,2,3,4,8,12,16])
    inner=np.flatnonzero(palm & (poses[0,:,0]<-24))
    ids=[];normal=[];target=[]
    line,top=[
        ([468,460,453,446,439,435,433,431,429,425,421,416,412,407,402,396,390],
         [427,422,415,406,400,451,469,476,472,464,455,447,442,439,441,445]),
        ([455,448,441,434,427,422,419,415,414,412,408,405,401,397,394,388,380],
         [427,421,414,433,459,473,483,478,470,460,453,449,447,446,451,458])
    ][side]
    for i,u in enumerate(line):
        y=480+10*i
        slope=(line[min(16,i+1)]-line[max(0,i-1)])/(10 if i in (0,16) else 20)
        r=inner[np.argmax(px[inner]-slope*(py[inner]-y)-.04*(py[inner]-y)**2)]
        ids.append(r);normal.append([1,-slope]);target.append(u-slope*y-(4 if i<7 else 6))
    for i,y in enumerate(top):
        x=310+10*i
        if i==5 or (side and i in (3,4)):continue
        candidates=np.flatnonzero(np.isin(groups,[4,5,6,7]) if i<5 else np.isin(groups,[1,2,3]))
        r=candidates[np.argmin(py[candidates]+.05*(px[candidates]-x)**2)]
        ids.append(r);normal.append([0,1]);target.append(y+6)
    base=np.sum(uv[:,ids]*normal,axis=2)
    return base[0]-target,(base[1:]-base[0])*10*scale[:,None]

def fit(x,s,side,steps=12):
    # Linearise skinning about the current pose, then resample after
    # each bounded joint update. The controls stay in angle space.
    sample=np.arange(0,len(p),4)
    groups=idx[sample,0]
    contact=[np.flatnonzero(np.isin(groups,ids)) for ids in
             [[2,3],[4,8,12,16],[5],[7],[9],[11],[13,14],[15],[17,18],[19]]]
    digit=np.array([0,1,1,1,0,2,2,2,0,3,3,3,0,4,4,4,0,5,5,5])[groups]
    blade=cKDTree(tri[:np.fromfile(d/'index0','<i4').size//3].reshape(-1,3))
    def sample_field(u):
        q=np.clip((u-origin)/spacing,0,np.array(s.shape)-1.001)
        i=q.astype(int)
        x,y,z=i.T
        a,b,c=(q-i).T
        corners=[s[x+j,y+k,z+l] for j in (0,1) for k in (0,1) for l in (0,1)]
        fa,fb,fc,fd=[corners[j]*(1-c)+corners[j+1]*c for j in (0,2,4,6)]
        left=fa*(1-b)+fb*b
        right=fc*(1-b)+fd*b
        da=right-left
        db=(fb-fa)*(1-a)+(fd-fc)*a
        u,v,w,t=[corners[j+1]-corners[j] for j in (0,2,4,6)]
        dc=(u*(1-b)+v*b)*(1-a)+(w*(1-b)+t*b)*a
        return left+a*da,np.stack([da,db,dc],1)/spacing
    def anchor(x):
        return mount(np.array(rig['head'])[0],x)
    scale=np.array([3]*3+[4]*3+[4]*7+[4,6,6]*4)
    for step in range(steps):
        test=[x]+[x+e*.1 for e in np.eye(len(x))]
        rows=evaluate(rig,[angles(r) for r in test[:1]+test[7:]],idx[sample],wt[sample],p[sample])
        poses=np.stack([mount(rows[max(0,i-6)][1],r) for i,r in enumerate(test)])
        v=poses[0]
        J=(poses[1:]-v)*10*scale[:,None,None]
        a,b=cKDTree(v).query_pairs(6,output_type='ndarray').T
        mask=(digit[a]!=digit[b])&(digit[a]!=0)&(digit[b]!=0)&(np.linalg.norm(p[sample[a]]-p[sample[b]],axis=1)>10)
        a,b=a[mask],b[mask]
        wrist=anchor(x)
        wristJ=(np.array([anchor(r) for r in test[1:]])-wrist)*10*scale[:,None]
        padMask=groups==11
        pad=poses[0,padMask].mean(0)
        padJ=J[:,padMask].mean(1)
        tipMask=groups==3
        tip=poses[0,tipMask].mean(0)
        tipJ=J[:,tipMask].mean(1)
        residual,tangent=contours(poses,groups,scale,side)
        def loss(delta):
            u=v+np.einsum('i,ijk->jk',delta,J)
            dist,grad=sample_field(u)
            pen=np.minimum(dist-1.62,0)
            weight=3 if step<4 else 13
            energy=weight*np.sum(pen**2)
            g=2*weight*pen
            for ids in contact:
                z=dist[ids]
                w=np.exp((z.min()-z)/.7);w/=w.sum()
                target=max(0,np.sum(w*z)-1.7)
                energy+=3*target**2
                g[ids]+=6*target*w*(1-(z-np.sum(w*z))/.7)
            dv=grad*g[:,None]
            reach,nn=blade.query(u[padMask])
            k=np.argmin(reach)
            r=np.flatnonzero(padMask)[k]
            diff=u[r]-blade.data[nn[k]]
            need=reach[k]-1.45
            energy+=120*need**2
            dv[r]+=240*need*diff/reach[k]
            dif=u[a]-u[b]
            length=np.linalg.norm(dif,axis=1)
            short=np.minimum(0,length-2.8)
            energy+=10*np.sum(short**2)
            force=20*dif*(short/np.maximum(.001,length))[:,None]
            np.add.at(dv,a,force);np.add.at(dv,b,-force)
            miss=pad+np.einsum('i,ij->j',delta,padJ)-[46,10,98]
            energy+=4.0*np.sum(miss**2)
            aim=tip+np.einsum('i,ij->j',delta,tipJ)-[-37,8,85]
            energy+=2.0*np.sum(aim**2)
            err=wrist+np.einsum('i,ij->j',delta,wristJ)-[-95,-67,104]
            energy+=2*np.sum(err**2)
            change=(x+scale*delta-initial)/limits
            energy+=3*np.sum(change**2)+.5*np.sum(delta**2)
            gradient=np.einsum('ijk,jk->i',J,dv)+6*change*scale/limits+delta
            gradient+=4.0*np.einsum('ij,j->i',wristJ,err)
            gradient+=8.0*np.einsum('ij,j->i',padJ,miss)
            gradient+=4.0*np.einsum('ij,j->i',tipJ,aim)
            pixels=residual+delta@tangent
            strength=.68 if step<8 else .52
            energy+=strength*np.sum(pixels**2)
            gradient+=2*strength*(tangent@pixels)
            return energy,gradient
        bounds=list(zip(np.maximum(-1,(initial-limits-x)/scale),np.minimum(1,(initial+limits-x)/scale)))
        bounds[6]=(bounds[6][0],min(1,(24-x[6])/scale[6]))
        res=minimize(loss,np.zeros_like(x),method='L-BFGS-B',jac=True,bounds=bounds,options=dict(maxiter=30,ftol=1e-6))
        x=x+res.x*scale
        state=pose(x)
        print(step,round(res.fun,1),inspect(state,tri)[0],x[:6].round(2),flush=True)
    return x
if __name__=='__main__':
    seed=np.array([3.51,-22,8.51,-.57,-13.14,31.33,-12,51,31,34,45,-.89,2.69,28.5,34.04,25.32,39.87,38.82,15,40.14,83.42,43.22,48,97,51.02])
    for side,name in enumerate(['left','right']):
        if len(sys.argv)>2 and name!=sys.argv[2]:continue
        x=fit(seed,field(tri if side else mirror(tri)),side,16)
        np.save(d/name,x)
        print(name,x.round(2))
