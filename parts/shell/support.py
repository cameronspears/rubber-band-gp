"""Fit the two rubber inserts to the unchanged glove scans.
To rebake, pass the output directory of parts/hands/measure.py to model.py.
"""
import ctypes as ct
import json
from pathlib import Path

import numpy as np
import trimesh as tm
from scipy.sparse import csr_matrix,diags
from scipy.spatial import cKDTree

def dist(mesh,pts):
    tri=mesh.triangles
    near=cKDTree(tri.mean(1)).query(pts,k=10)[1]
    pairs=pts.repeat(10,axis=0)
    q=tm.triangles.closest_point(tri[near.ravel()],pairs)
    return np.linalg.norm(q-pairs,axis=1).reshape(-1,10).min(1)

def fit(g,d):
    sample=json.loads((d/'frames.json').read_text())
    n=sample['handCount']
    assert sample['meta'][37]['shift']==0 and sample['meta'][69]['shift']==1
    raw=np.memmap(d/'motion','<f4','r').reshape(len(sample["meta"]),-1,3)
    hf=np.fromfile(d/'faces','<i4').reshape(-1,3)
    def glove(side,i=37):
        return raw[i,side*n:(side+1)*n].astype(float)*[1000,1000,1000 if side else -1000]
    v=g.vertices.copy()
    x,y,z=v.T
    def fade(a,b,t):
        u=np.clip((t-a)/(b-a),0,1)
        return u*u*(3-2*u)
    # Leave the front control stack and the inboard paddle corridor clear.
    region=fade(108,122,z)*fade(47,31,y)*fade(-62,-45,y)*fade(22,15,x)
    region*=fade(-23,-12,x)
    depth=region*(3.8+3.6*np.exp(-((y-19)/15)**2))
    edges=g.edges
    adj=csr_matrix((np.ones(len(edges)),edges.T),shape=(len(v),)*2)
    adj=diags(1/adj.sum(1).A1)@adj
    normal=g.vertex_normals
    hulls=[tm.Trimesh(glove(side,i),hf,process=False) for side in (0,1) for i in (37,53,69)]
    def safe(pts):
        return np.minimum.reduce([dist(h,pts) for h in hulls])
    q=depth>0
    base=safe(v[q])
    lift=np.zeros(len(v))
    for k in range(5):
        p=v+normal*lift[:,None]
        gap=safe(p[q]) if k else base
        lift[q]=np.minimum(depth[q],lift[q]+np.maximum(gap-.37,0)*.94)
        for _ in range(6):
            lift=np.minimum(lift,.64*lift+.36*(adj@lift))
    lib=ct.CDLL(str(d/'field.dylib'))
    def ptr(a):return ct.c_void_p(a.ctypes.data)
    f=np.ascontiguousarray(g.faces,dtype='i')
    for step in range(6):
        rubber=np.ascontiguousarray(np.round(v+normal*lift[:,None],2))
        tri=np.ascontiguousarray(rubber[f])
        reduce=np.zeros(len(v))
        flags=np.zeros(len(f),'i')
        lib.selfHits(ptr(rubber),len(f),ptr(f),ptr(flags))
        reduce[f[flags>0]]=1.
        for side in (0,1):
            for i in range(37,70,4):
                h=glove(side,i)
                gap=np.empty(len(h));ids=np.zeros(len(h),'i');hits=np.zeros(len(hf),'i')
                lib.check(len(h),ptr(h),len(hf),ptr(hf),len(f),ptr(tri),ptr(gap),ptr(ids),ptr(hits))
                q=gap<.115
                if hits.any():q[hf[hits>0]]=True
                reduce[f[ids[q]]]=.3
        if not (reduce*lift).any():break
        lift=np.maximum(0,lift-np.maximum(reduce,adj@reduce))
    # Fair the rubber between finger grooves without exceeding the clearance envelope.
    cap=lift.copy()
    for _ in range(8):
        lift=np.minimum(cap,lift+.45*fade(1,-10,x)*(adj@lift-lift))
    return np.round(v+normal*lift[:,None],2)

def support(g,sample=None):
    path=Path(__file__).with_suffix('.npz')
    base=np.rint(g.vertices*100).astype('<i2')
    if sample:
        delta=np.rint(fit(g,Path(sample))*100).astype('<i2')-base
        changed=np.flatnonzero(delta.any(axis=1))
        np.savez_compressed(path,index=changed,base=base[changed],delta=delta[changed])
    with np.load(path) as data:
        i=data['index']
        assert np.array_equal(base[i],data['base']), 'Rebake the insert for this shell'
        base[i]+=data['delta']
    return base*.01


def upper_grips(mesh, folder):
    """Shape the shoulder and finger grooves independently for each hand."""
    d=Path(folder)
    sample=json.loads((d/'frames.json').read_text())
    n=sample['handCount']
    raw=np.memmap(d/'motion','<f4','r').reshape(len(sample['meta']),-1,3)
    hf=np.fromfile(d/'faces','<i4').reshape(-1,3)
    lib=ct.CDLL(str(d/'field.dylib'))
    def ptr(a):
        assert a.flags.c_contiguous
        return ct.c_void_p(a.ctypes.data)
    def fade(a,b,t):
        u=np.clip((t-a)/(b-a),0,1)
        return u*u*(3-2*u)
    faces=np.ascontiguousarray(mesh.faces,dtype='i')
    g=mesh.vertices.copy()
    x,y,z=g.T
    edges=mesh.edges
    adj=csr_matrix((np.ones(len(edges)),edges.T),shape=(len(g),)*2)
    adj=diags(1/adj.sum(1).A1)@adj

    neck=fade(0,20,y)*fade(50,32,y)*fade(109,130,z)
    # Relieve the driver-facing lip below the index knuckle. Retain the
    # rear shoulder to support the curled fingers through a paddle pull.
    lip=fade(102,132,z)*fade(12,0,x)*fade(17,23,y)*fade(36,22,y)
    support=fade(89,107,z)*fade(-59,-39,y)*fade(51,39,y)*fade(28,22,x)
    support*=fade(-24,-13,x)
    rear=fade(1,13,x)
    # Only the rear of the insert can grow back into the undercut.
    depth=support*(3.4+3.2*rear)*(1-fade(.03,.24,lip)*(1-fade(10,17,x)))*(1-lip)
    # Leave the outer lip under the index intact. The mould can
    # expand behind the rim without splitting the visible contact line.
    depth*=1-fade(116,128,z)*fade(-14,3,y)*fade(31,20,y)*fade(19,6,x)
    # Cushion the index against the retained lip, within its clearance.
    depth+=1.6*fade(115,128,z)*fade(-4,8,y)*fade(22,15,y)*fade(-9,2,x)*fade(16,11,x)
    # Carry the back of the rubber around the heel under the ring and
    # little fingers. Keep the paddle channel and the front face fixed.
    heel=fade(-20,-49,y)*fade(86,102,z)*fade(-20,1,x)*fade(27,21,x)
    depth+=heel*18
    active=depth>0
    assert [sample['meta'][i]['shift'] for i in (37,53,69)]==[0,.5,1]
    for side in (0,1):
        # The left thumb rolls the balance control. Scoop the front
        # shoulder here and leave the higher stop on the right.
        base=g.copy()
        if side:
            base[:,2]+=neck*5*fade(6,-8,x)*fade(8,32,y)
        else:
            base[:,2]+=neck*fade(7,-10,x)*(6*fade(7,35,y)-5.3)
        base[:,2]-=lip*(1.1 if side else 2.7)
        base=np.round(base,2)
        normal=tm.Trimesh(base,faces,process=False).vertex_normals.copy()
        # Limit the thickness below the little finger. Keep a rounded
        # lower edge inside the clearance to the thighs.
        normal[:,1]=np.maximum(normal[:,1],(-74-y)/np.maximum(depth,1))
        hands=[np.ascontiguousarray(raw[i,side*n:(side+1)*n]*[1000.,1000.,1000. if side else -1000.])
               for i in (37,53,69)]
        hulls=[tm.Trimesh(p,hf,process=False) for p in hands]
        # Recover load-bearing rubber on the rear of the grip, within
        # the space available at rest, half stroke and full stroke.
        lift=np.zeros(len(g))
        for _ in range(6):
            q=base+lift[:,None]*normal
            gap=np.minimum.reduce([dist(h,q[active]) for h in hulls])
            lift[active]=np.minimum(depth[active],lift[active]+.94*np.maximum(gap-.188,0))
            lift=np.minimum(lift,.78*lift+.22*(adj@lift))

        def constrain(q,safe):
            # Back off only the triangles that cross the glove or fold.
            # The larger final steps clear the 0.01 mm rounding threshold.
            for step in range(28):
                tri=np.ascontiguousarray(q[faces])
                reduce=np.zeros(len(q))
                selfhit=np.zeros(len(faces),'i')
                lib.selfHits(ptr(q),len(faces),ptr(faces),ptr(selfhit))
                reduce[faces[selfhit>0]]=1
                for p in hands:
                    gap=np.empty(len(p))
                    ids=np.empty(len(p),'i')
                    hits=np.zeros(len(hf),'i')
                    lib.check(len(p),ptr(p),len(hf),ptr(hf),len(tri),ptr(tri),ptr(gap),ptr(ids),ptr(hits))
                    bad=gap<.117
                    bad[hf[hits>0]]=True
                    reduce[faces[ids[bad]]]=1
                if not reduce.any():
                    return q
                rate=.18 if step<14 else .52
                scale=1-rate*np.maximum(reduce,adj@reduce)
                q=np.round(safe+(q-safe)*scale[:,None],2)
            raise ValueError('Grip crosses its clearance envelope')

        q=constrain(np.round(base+lift[:,None]*normal,2),base)
        # Blend the rubber between grooves, retaining the fitted shoulder.
        shift=q-base
        curvature=.13*rear[:,None]*(adj@base-base)
        for _ in range(4):
            shift=.61*shift+.39*(adj@shift)+curvature
            shift[~active]=0
        # Blend neighbouring grooves across the heel before the final
        # clearance check. Keep the thumb and index fitting unchanged.
        q=constrain(np.round(base+shift,2),q)
        for _ in range(4):
            rounded=q.copy()
            for _ in range(3):
                rounded+=.42*heel[:,None]*(adj@rounded-rounded)
            q=constrain(np.round(rounded,2),q)
        # Fill shallow gaps on the rear only. Limit each pass by the
        # closest glove pose, then recheck the rounded triangles.
        for _ in range(8):
            surface=tm.Trimesh(q,faces,process=False)
            back=fade(3,11,q[:,0])*fade(32,19,q[:,0])*fade(88,102,q[:,2])
            back*=fade(-62,-48,q[:,1])*fade(40,28,q[:,1])
            mask=back>0
            gap=np.minimum.reduce([dist(h,q[mask]) for h in hulls])
            step=np.zeros(len(q))
            step[mask]=np.clip(gap-.165,0,.45)*fade(4.5,1.5,gap)
            step*=back
            for _ in range(5):
                step=.5*step+.5*(adj@step)
            adjust=surface.vertex_normals*step[:,None]+.16*(adj@q-q)
            q=constrain(np.round(q+adjust*back[:,None],2),q)
        yield q
