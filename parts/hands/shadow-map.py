"""Verify the wheel shadow filter against independent solar rays.
Build probe and export poses as in shade.py. Distances here are mm.
"""
from pathlib import Path
import json,sys,subprocess
import numpy as np
root=Path(sys.argv[1])
def load(tag):
    def read(key,dtype='f4'):
        return np.fromfile(root/(tag+key),dtype).reshape(-1,3)
    return read('p')*1000,read('n'),read('i','u4')
grip=load('grip')
hands=[load('pose'+str(k)) for k in range(7)]
def trace(tri,o,d):
    src=np.int32([len(tri),len(o)]).tobytes()+tri.tobytes()+np.column_stack((o,d)).astype('f4').tobytes()
    return np.frombuffer(subprocess.check_output([root/'probe','0'],input=src),'u1')>0

def check(states,receivers,size,bias):
    rng=np.random.default_rng(407)
    jitter=np.random.default_rng(627)
    samples=[]
    for (caster,_,tri),(p,n,idx) in zip(states,receivers):
        sel=rng.choice(np.unique(idx),32000)
        d=rng.normal(size=(len(sel),3))
        d/=np.linalg.norm(d,axis=1)[:,None]
        keep=((d*n[sel]).sum(1)>.08)&(d[:,0]<.72)
        sel,d=sel[keep],d[keep]
        # Compare both surfaces together as well as the opposite mesh alone.
        own=p[idx]
        other=caster[tri]
        origin=p[sel]+.04*n[sel]
        truth=trace(other,origin,d)
        selfhit=trace(own,origin,d)
        u=np.cross(d,[1,0,0])
        u/=np.linalg.norm(u,axis=1)[:,None]
        v=np.cross(d,u)
        # Random sub-texel phases. Each depth test is a parallel ray from
        # the receiver plane through the corresponding texel centre.
        phase=jitter.random((2,len(sel),1))
        pitch=416/size
        base=p[sel]+bias*pitch*n[sel]+.21*d
        shadow=np.zeros(len(d))
        both=np.zeros(len(d))
        for x,y in [(0,0),(1,0),(0,1),(1,1)]:
            dx,dy=x-phase[0],y-phase[1]
            delta=pitch*(dx*u+dy*v)
            slope=-(n[sel]*delta).sum(1)/(n[sel]*d).sum(1).clip(.15)
            point=base+delta
            if tilt: point+=np.clip(slope,-2.,2.)[:,None]*d
            w=((1-abs(dx))*(1-abs(dy))).ravel()
            blocked=trace(other,point,d)
            shadow+=w*blocked
            both+=w*(blocked|trace(own,point,d))
        samples.append(np.stack((truth,selfhit,shadow,both)))
    truth,selfhit,shadow,both=np.concatenate(samples,axis=1)
    full=np.maximum(truth,selfhit)
    return dict(samples=len(truth),blocked=int(truth.sum()),caught=int(((shadow>.5)&(truth>0)).sum()),
                falseShadow=int(((shadow>.5)&(truth==0)).sum()),meanError=np.abs(shadow-truth).mean(),
                combinedError=np.abs(both-full).mean(),selfAcne=int(((both>.5)&(full==0)).sum()))
tilt='--flat' not in sys.argv
size=int(sys.argv[2])
bias=float(sys.argv[3])
print(json.dumps(dict(receiverPlane=tilt,size=size,normalOffsetTexels=bias,glove=check(hands,[grip]*7,size,bias),
                      grip=check([grip]*7,hands,size,bias)),indent=2))
