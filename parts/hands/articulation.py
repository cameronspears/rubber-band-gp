"""Fit the hand rig once. The same joints drive glove, lining and skeleton."""
import sys, json, base64, subprocess
from pathlib import Path
import numpy as np
from scipy.spatial.transform import Rotation
from joints import fit_chain, fit_thumb

here=Path(__file__).resolve().parent
root=here.parents[1]
def skeleton(rig,p,f):
    h=np.array(rig['head']);t=np.array(rig['tail'])
    mats=[]
    for k,(q,parent) in enumerate(zip(rig['frames'][0],rig['parent'])):
        m=np.eye(4)
        m[:3,:3]=Rotation.from_quat(q[:4]).as_matrix()
        m[:3,3]=h[k]-m[:3,:3]@h[k]+q[4:]
        mats.append(mats[parent]@m if parent>=0 else m)
        h[k]=(mats[k]@np.r_[h[k],1])[:3]
        t[k]=(mats[k]@np.r_[t[k],1])[:3]
    for i,j in [(1,4),(4,8),(8,12),(12,16),(16,20)]:
        a=np.vstack((h[i:j],t[j-1]))
        if i==1:q=fit_thumb(p,f,a)
        else:
            seed=np.zeros_like(a)
            if i==4:seed[1]=[0,0,-6]
            q=fit_chain(p,f,a,[8,9,7,6,3.6],seed)
        h[i:j]=q[:-1];t[i:j]=q[1:]

    return dict(head=h[:20].tolist(),tail=t[:20].tolist(),parent=rig['parent'][:20],names=rig['names'][:20])

from scipy import sparse
def diffuse(idx,wt,f,p,steps):
    # Redirect each UV duplicate to the same continuous garment vertex.
    n=len(p)
    a=sparse.csr_matrix((np.ones(f.size),(f.ravel(),f[:,[1,2,0]].ravel())),shape=(n,n))
    a=sparse.diags(1/np.maximum(1,a.sum(1).A1))@a
    x,y,z=p.T
    blend=np.clip((z-128)/18,0,1)*np.clip((x+4)/18,0,1)*.58
    w=np.zeros((n,20))
    np.add.at(w,(np.arange(n)[:,None],idx),wt)
    for _ in range(steps):
        w+=blend[:,None]*(a@w-w)
    # Across a finger web, interpolate by distance between the metacarpal
    # rays. Nearest-surface weights jump at either side of a compressed pleat.
    radial=np.exp(-((x-21)/10)**2-((z-152)/9)**2-((y+5)/6)**2)
    ring=1/(1+np.exp((y+7)/2.8))
    guide=np.zeros_like(w)
    guide[:,9]=1-ring
    guide[:,13]=ring
    w+=radial[:,None]*(guide-w)
    keys=np.argsort(-w,axis=1)[:,:4]
    out=np.take_along_axis(w,keys,axis=1)
    return keys,out/out.sum(1)[:,None]

def unpack(v,t):
    return np.frombuffer(base64.b64decode(v),t)
def encode(a):
    return base64.b64encode(np.ascontiguousarray(a)).decode()

def evaluate(rig,poses,idx,wt,positions):
    data=dict(rig=rig, poses=poses, idx=encode(idx.astype('u1')),
              wt=encode(wt.astype('<f4')),positions=encode(positions.astype('<f4')))
    result=subprocess.run(['node',str(here/'pose.mjs')],input=json.dumps(data),
                          text=True,capture_output=True,check=True)
    rows=json.loads(result.stdout)
    if any(row['error']>1e-6 for row in rows):
        raise ValueError("Joint length changed")
    return [(np.array(row['points']),unpack(row['mesh'],'<f4').reshape(-1,3).astype(float)) for row in rows]

if __name__=='__main__':
    cache=Path(sys.argv[1])
    data=json.loads((root/'lib/poses.js').read_text().split('=',1)[1].strip().rstrip(';'))
    p=unpack(data['bare']['v'],'<i2').reshape(-1,3)*.01
    f=unpack(data['index'],'<u2').reshape(-1,3)
    rig=skeleton(json.loads((here/'Channels.json').read_text()),p,f)
    ix=np.load(cache/'opened.npz')['ids'][np.load(cache/'layout.npz')['mapping']]
    assert len(ix)==len(p)
    bind=np.load(here/'Binding.npz')
    weld=np.load(cache/'layout.npz')['mapping']
    _,unique=np.unique(weld,return_index=True)
    cloth=unpack(data["cloth"]["v"],"<i2").reshape(-1,3)*.01
    index,weight=diffuse(bind['idx'][ix[unique]],bind['wt'][ix[unique]],weld[f],cloth[unique],3)
    rig.update(weld=encode(weld.astype('<u2')),idx=encode(index[weld].astype('u1')),
               wt=encode(weight[weld].astype('<f4')))
    rig["presets"]={
        "Grip": {},
        "Release": {
            "opposition": -10,
            "abduction": 7,
            "mcp": -12,
            "ip": -21,
            "index": -12,
            "middle": -30,
            "ring": -53,
            "little": -54,
            "spread": 9,
            "cup": -4
        },
        "Point": {
            "index": -14,
            "spread": 7,
            "ip": -10
        },
        "Reach": {
            "opposition": -6,
            "abduction": 12,
            "ip": 6,
            "mcp": -7
        }
    }
    out=root/'evidence/rest'
    (out/'articulation.json').write_text(json.dumps(rig,separators=(',',':')))
    template=(here/'pose.html').read_text().replace('../../textures/knit.webp','data:image/webp;base64,'+encode(np.fromfile(root/'textures/knit.webp',dtype='u1')))
    for name in ('three.min','poses'):
        template=template.replace(f'<script src="../../lib/{name}.js"></script>',
                                  '<script>'+(root/'lib'/(name+'.js')).read_text()+'</script>')
    (out/'pose.html').write_text(template.replace('/* JOINTS */','const rig='+json.dumps(rig)).replace('/* SOLVER */',(here/'rig.mjs').read_text().replace('export function','function')))


    if '--verify' in sys.argv:
        import ctypes as ct
        lib=ct.CDLL(str(cache/'field.dylib'))
        def ptr(a):
            return ct.c_void_p(a.ctypes.data)
        faces=np.ascontiguousarray(weld[f],dtype='i')
        lengths=np.linalg.norm(np.array(rig['tail'])-rig['head'],axis=1)
        results={}
        for name,goal in rig['presets'].items():
            samples=[{k:v*(1-np.cos(t))/2 for k,v in goal.items()} for t in np.linspace(0,np.pi,97)]
            trials=evaluate(rig,samples,index,weight,cloth[unique])
            bad=[]
            error=0.
            for i,(q,pts) in enumerate(trials):
                h=np.zeros(len(faces),'i')
                lib.selfHits(ptr(pts),len(faces),ptr(faces),ptr(h))
                if h.any():
                    bad.append(i)
                error=max(error,abs(np.linalg.norm(q[:,0]-q[:,1],axis=1)-lengths).max())
            results[name]=dict(frames=len(samples),self=bad,lengthErrorMM=error,angles=goal)
        (out/'free.json').write_text(json.dumps(results,indent=2))
        if any(r['self'] for r in results.values()):
            raise ValueError("Glove intersects itself. See free.json")
