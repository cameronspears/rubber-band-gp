"""Bind the open Artec scan in its own palm frame. All distances are mm."""
from pathlib import Path
import json
import numpy as np
from scipy.sparse import csr_matrix,diags
from articulation import encode
here=Path(__file__).resolve().parent
root=here.parents[1]
source=root/'evidence/human/source'
out=root/'evidence/rest'
info=json.loads((root/'tools/hand-source.json').read_text())
scan=np.load(source/'reduction.npz')
p,f=scan['v'],scan['f'].astype('i')
chains=[np.asarray(a)*1.075+[-27,4,164] for a in info['axes'].values()]
h=np.vstack([a[:-1] for a in chains])
t=np.vstack([a[1:] for a in chains])
parent=[-1,0,1,2,0,4,5,6,0,8,9,10,0,12,13,14,0,16,17,18]
# Weight seeds on the open hand keep the thumb pad separate from the heel.
# Diffuse over surface edges only, so adjacent fingers never share a seed
# across the air gap. Retain a rigid central palm under the four rays.
def bind(p,f):
    a,b=f.ravel(),np.roll(f,1,axis=1).ravel()
    inv=1/np.maximum(.25,np.linalg.norm(p[a]-p[b],axis=1))
    graph=csr_matrix((inv,(a,b)),shape=(len(p),len(p)))
    walk=diags(1/np.maximum(1e-12,graph.sum(1).A1))@graph
    distances=[]
    for start,end in zip(h,t):
        d=end-start
        u=np.clip(((p-start)*d).sum(1)/d.dot(d),0,1)
        distances.append(np.sum((p-start-u[:,None]*d)**2,1))
    d=np.column_stack(distances)
    w=np.exp((d.min(1)[:,None]-d)/32)
    w/=w.sum(1)[:,None]
    x,y,z=p.T
    u=np.clip((y-9+.19*(140-z))/35,0,1)
    palm=w[:,1]*(1-u*u*(3-2*u))
    w[:,0]+=palm
    w[:,1]-=palm
    fixed=w[:,[0,1,4,8,12,16]].sum(1)
    blend=.72*np.ones_like(fixed)
    for k in range(112):
        if k==12:
            web=np.clip((y-14)/13,0,1)*np.clip((-x-8)/17,0,1)
            blend*=np.maximum(fixed,web)
        w+=blend[:,None]*(walk@w-w)
    # The thenar pad moves as a unit. Blend the pull of the thumb
    # metacarpal into the heel instead of shearing the surface at its edge.
    pad=np.clip((-x-7)/18,0,1)*np.clip((y+10)/20,0,1)
    for _ in range(35):
        w+=.72*pad[:,None]*(walk@w-w)
    w[w<1e-6]=0
    ids=np.argsort(-w,axis=1)[:,:np.count_nonzero(w,axis=1).max()]
    weights=np.take_along_axis(w,ids,axis=1)
    return ids,weights/weights.sum(1)[:,None]

idx,wt=bind(p,f)
rig=dict(head=h.tolist(),tail=t.tolist(),parent=parent,origin="scan",
         idx=encode(idx.astype('u1')),wt=encode(wt.astype('<f4')),
         pos=encode(p.astype('<f4')),faces=encode(f.astype('<u2')))
rig['presets']={
    'Open':{},
    'Relax':dict(opposition=12,abduction=19,roll=12,mcp=9,ip=6,index=18,middle=26,ring=33,little=39,spread=-6,cup=4),
    'Grasp':dict(opposition=23,abduction=35,roll=39,mcp=16,ip=23,index=49,middle=58,ring=66,little=68,littleMCP=30,spread=-8,cup=6)}
data=json.dumps(rig,separators=(',',':'))
(out/'scan.json').write_text(data)
template=(here/'scan.html').read_text().replace('/* THREE */',(root/'lib/three.min.js').read_text())
(out/'scan.html').write_text(template.replace('/* SCAN */','const rig='+data).replace('/* RIG */',(here/'rig.mjs').read_text().replace('export function','function')))
