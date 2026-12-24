"""Fit the solar shadow volumes and verify them with independent mesh rays.

Run from the project root with an empty scratch folder as $dir.
clang++ -O3 -std=c++17 parts/hands/light.cpp -o "$dir/probe"
node parts/hands/shade.mjs "$dir"
python3 parts/hands/shade.py "$dir"
"""
import sys,json,subprocess
from pathlib import Path
import numpy as np
from scipy.spatial import cKDTree

root=Path(sys.argv[1])
def load(tag):
    def read(key,dtype='f4'):
        return np.fromfile(root/(tag+key),dtype).reshape(-1,3)
    return read('p')*1000,read('n'),read('i','u4')
grip=load('grip')
hands=[load('pose'+str(k)) for k in range(7)]

def fit(states,side,count):
    p,n,idx=states[0]
    ids=np.unique(idx)
    ids=ids[p[ids,2]*side>0]
    tree=cKDTree(p[ids])
    # Grow a ball inwards from the surface until the far side touches.
    a=ids[::3]
    lo=np.zeros(len(a))
    hi=lo+26
    for _ in range(9):
        r=(lo+hi)*.5
        h,k=tree.query(p[a]-n[a]*r[:,None])
        inside=h>r-.22
        lo=np.where(inside,r,lo)
        hi=np.where(inside,hi,r)
    b=ids[k]
    keep=(lo>3)&((n[a]*n[b]).sum(1)<-.25)
    pairs=np.stack([a[keep],b[keep]],1)
    radius=np.full(len(pairs),26.)
    for q,_,_ in states[:3]:
        centre=q[pairs].mean(1)
        radius=np.minimum(radius,cKDTree(q[ids]).query(centre)[0]-.45)
    c=p[pairs].mean(1)
    out=[]
    score=radius.copy()
    for _ in range(count):
        k=score.argmax()
        out.append([*map(int,pairs[k]),float(np.round(radius[k],2))])
        score=np.minimum(score,np.linalg.norm(c-c[k],axis=1)-radius[k]+.74*radius)
    return out


def probe(states,receivers,poses,seed):
    rng=np.random.default_rng(seed)
    rays=[]
    for pose in poses:
        p,n,idx=receivers[pose]
        caster,_,tri=states[pose]
        sel=rng.choice(np.unique(idx),32000)
        d=rng.normal(size=(len(sel),3))
        d/=np.linalg.norm(d,axis=1)[:,None]
        # Test the light-facing surface, with more rays on the driver's side.
        keep=((d*n[sel]).sum(1)>.08)&(d[:,0]<.72)
        sel,d=sel[keep],d[keep]
        o=p[sel]+.04*n[sel]
        data=np.int32([len(tri),len(sel)]).tobytes()+caster[tri].tobytes()+np.column_stack((o,d)).astype('f4').tobytes()
        truth=np.frombuffer(subprocess.check_output([root/'probe','0'],input=data),'u1')>0
        rays.append((caster,o,d,truth))
    return rays

def hits(pair,ray):
    p,o,d,truth=ray
    a,b,r=pair
    v=.5*(p[a]+p[b])-o
    t=(d*v).sum(1)
    edge=np.sqrt(np.maximum(0,(v*v).sum(1)-t*t))-r
    blur=np.minimum(2.5,.065*t)+.00465*t
    x=np.clip(.5+edge/(2*np.maximum(.00001,blur)),0,1)
    return np.where(t>0,1-x*x*(3-2*x),0)


volumes={}
results={}
for key,states,receivers,count in [('glove',hands,[grip]*7,32),('grip',[grip]*7,hands,20)]:
    training=probe(states,receivers,[0,1,2],812)
    volumes[key]=[]
    for side in (-1,1):
        candidates=fit(states,side,760)
        rays=[]
        for p,o,d,truth in training:
            keep=(o[:,2]*side>0)&truth
            rays.append((p,o[keep],d[keep],truth[keep]))
        mask=np.array([np.concatenate([hits(pair,r)>.5 for r in rays]) for pair in candidates])
        for _ in range(count):
            i=mask.sum(1).argmax()
            volumes[key].append(candidates[i])
            mask &= ~mask[i]
    rays=probe(states,receivers,range(7),407)
    truth=np.concatenate([r[3] for r in rays])
    visible=np.ones(len(truth))
    for pair in volumes[key]:
        visible*=1-np.concatenate([hits(pair,r) for r in rays])
    shadow=1-visible
    results[key]=dict(volumes=len(volumes[key]),samples=len(truth),blocked=int(truth.sum()),
                      caught=int(((shadow>.5)&truth).sum()),falseShadow=int(((shadow>.5)&~truth).sum()),
                      meanLossOnLitRays=shadow[~truth].mean(),meanError=np.abs(shadow-truth).mean(),
                      noLocalCasterError=truth.mean())
results['matchesBuild']=(root/'fit.json').read_text() in Path('lib/cockpit.js').read_text()
print(json.dumps(results,indent=2))
