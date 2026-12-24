"""Check the running arm, hand and wheel assets at the same instant.

After a wheel bake, use --contact to check glove distance colours.
Add --write to refresh just those colours in the pose asset.
"""
import ctypes as ct
import json
import subprocess
import sys
from pathlib import Path
import numpy as np

root=Path(__file__).resolve().parents[2]
d=Path(sys.argv[1])
subprocess.run(['node','parts/hands/sample.mjs',str(d)],cwd=root,check=True)
subprocess.run(['clang++','-std=c++17','-O3','-dynamiclib','parts/hands/field.cpp','-o',str(d/'field.dylib')],cwd=root,check=True)
lib=ct.CDLL(str(d/'field.dylib'))
def ptr(a):
    assert a.flags.c_contiguous
    return ct.c_void_p(a.ctypes.data)
data=json.loads((d/'frames.json').read_text())
frames=data['meta']
raw=np.fromfile(d/'motion','<f4').reshape(len(frames),-1,3)
n=data['handCount']
def read(name,dtype):return np.fromfile(d/name,dtype).reshape(-1,3)
# Remove only identical duplicates at UV cuts; retain all runtime triangles.
_,select,inverse=np.unique(raw[0,n:2*n],return_index=True,return_inverse=True,axis=0)
f=inverse.reshape(-1)[read('faces','<i4')].astype('i')
objects=range(len(data['source']))
ix=[read('index'+str(i),'<i4') for i in objects]
pos=[read('position'+str(i),'<f4') if i else None for i in objects]
labels=np.repeat(list(objects),[len(t) for t in ix])
def triangles(i):
    points=[]
    pos[0]=raw[i,2*n:]
    for p,m,j in zip(pos,frames[i]['matrix'],ix):
        matrix=np.array(m).reshape(4,4)
        world=np.einsum('ij,jk->ik',p,matrix[:3,:3])+matrix[3,:3]
        points.append(world[j])
    return np.ascontiguousarray(np.concatenate(points)*1000)
# After changing the mould, refresh the clearance colours in ?hands=contact
# without fitting or modifying any hand positions or normals.
if '--contact' in sys.argv:
    import base64
    path=root/'lib/poses.js'
    prefix,s=path.read_text().split('const fittedHand=')
    asset=json.loads(s.rstrip().removesuffix(';'))
    def pack(a):
        return base64.b64encode(a.tobytes()).decode()
    def read_array(s,dtype):
        return np.frombuffer(base64.b64decode(s),dtype)
    summary={}
    for label,hand,sign in [('left',asset['left']['cloth'],-1),('right',asset['cloth'],1)]:
        points=read_array(hand['v'],'<i2').reshape(-1,3)
        def distance(points,frame):
            t=triangles(frame)
            t[:,:,2]*=sign
            v=np.ascontiguousarray(points,dtype=float)*.01
            gap=np.empty(n)
            nearest=np.empty(n,'i')
            lib.check(n,ptr(v),0,None,len(t),ptr(t),ptr(gap),ptr(nearest),None)
            return np.rint(gap*100).astype('<i2')
        rest=distance(points,37)
        old=read_array(hand['d'],'u1')
        def category(a):
            return np.digitize(a,[25,100])
        summary[label]=dict(vertices=n,changedCategories=int((category(old)!=category(rest)).sum()))
        hand['d']=pack(rest.astype('u1'))
        # First and last keys are full and half paddle travel. The
        # intervening thumb poses use the stationary hardware.
        for i,key in enumerate(hand['keys']):
            ids=read_array(key[0],'<u2')
            q=points.copy()
            q[ids]+=read_array(key[1],'<i2').reshape(-1,3)
            frame=69 if i==0 else 53 if i==len(hand['keys'])-1 else 37
            delta=distance(q,frame)-rest
            # A colour-only refresh must preserve even the sparse motion
            # indices. A new moving patch requires a full asset bake.
            key[3]=pack(delta[ids])
            delta[ids]=0
            if delta.any():
                raise ValueError('Control motion changed outside the fitted keys')
    result=prefix+'const fittedHand='+json.dumps(asset,separators=(',',':'))+';\n'
    if '--write' in sys.argv:
        path.write_text(result)
    print(json.dumps(summary,indent=2))
    sys.exit(0)

def check(p,tri):
    h=np.zeros(len(f),'i')
    gap=np.empty(len(p))
    which=np.empty(len(p),'i')
    lib.check(len(p),ptr(p),len(f),ptr(f),len(tri),ptr(tri),ptr(gap),ptr(which),ptr(h))
    hw=int(h.sum())
    h.fill(0)
    lib.selfHits(ptr(p),len(f),ptr(f),ptr(h))
    def nearest(i):
        g=gap[(which>=0)&(labels[which]==i)]
        return round(g.min(),4) if len(g) else None
    return dict(hardware=hw,self=int(h.sum()),blade=nearest(0),balance=nearest(1))
for i,frame in enumerate(frames):
    tri=triangles(i)
    del frame['matrix']
    for label,side in [('right',1),('left',0)]:
        p=np.ascontiguousarray(raw[i,side*n:(side+1)*n][select],float)*1000
        if not side:
            p[:,2]*=-1
            tri[:,:,2]*=-1
        result=check(p,tri)
        frame[label]=result
        if result['hardware'] or result['self']:
            print(i,label,result,file=sys.stderr)
print(json.dumps(dict(handTriangles=len(f),hardwareTriangles=len(tri),frames=frames),indent=2))

if any(f[side]['hardware'] or f[side]['self'] for f in frames for side in ('left','right')):
    sys.exit(1)
