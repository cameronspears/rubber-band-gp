"""Fit fixed-length digit centrelines to a posed, open-cuff hand. Dimensions are mm."""
import json
import numpy as np
from scipy.optimize import minimize
from scipy.spatial import cKDTree
from trimesh.triangles import closest_point


def hand_surfaces(root):
    def read(name):
        packed=(root/'lib'/(name+'.js')).read_text()
        return json.loads(packed.split('=',1)[1].strip().rstrip(';'))
    data=read('poses')
    data['bare']=read('bare')['right']
    return data


def _inside(tri, point):
    # Count crossings in several directions because the wrist is open.
    # Offset the rays from the axes to avoid hitting shared triangle edges.
    o, b, c = tri.transpose(1, 0, 2)
    e, f, s = b-o, c-o, point-o
    r = np.cross(s, e)
    dot = lambda a,b: np.einsum('ij,ij->i', a, b)
    num = dot(f, r)
    votes = 0
    for ray in ((1,.013,.029),(.023,1,-.017),(.019,-1,.053),
                (.039,.013,1),(.019,.031,-1)):
        h = np.cross(ray, f)
        det = dot(e, h)
        det[np.abs(det)<1e-10] = np.inf
        u, v = dot(s,h)/det, np.einsum('ij,j->i',r,ray)/det
        votes += np.count_nonzero((u>=0)&(v>=0)&(u+v<=1)&(num/det>0)) % 2
    return votes >= 3


def fit_thumb(points, faces, centers):
    """Return the CMC, MCP, IP and tip with all three shaft lengths fixed."""
    return fit_chain(points,faces,centers,[13,9,8,4.5],[[0,-5,0],[-5,-13,-5],[-2,-7,-1],[-1,-3,0]])

def fit_chain(points,faces,centers,radii,offsets):
    original = np.asarray(centers, dtype=float).reshape(-1,3)
    count=len(original)
    lengths = np.linalg.norm(np.diff(original, axis=0),axis=1)
    tri = np.asarray(points,float)[faces]
    # Probe the shafts too. A line between two embedded joints can leave
    # the hand at the crease between the first metacarpal and the index.
    samples = np.linspace(0,count-1,4*count-3)
    blend = np.maximum(0,1-np.abs(samples[:,None]-np.arange(count)))
    # Relative clearance preferences, not measured cartilage radii.
    target = np.interp(samples, np.arange(count), radii)
    cloud = cKDTree(np.vstack((points,tri.mean(axis=1))))
    def loss(x):
        q = x.reshape(count,3)
        sample = blend@q
        # A smooth lower envelope avoids jumping from one side of the
        # phalanx to the other as the centreline approaches the middle.
        d, ix = cloud.query(sample, k=24)
        w = np.exp((d[:,:1]-d)/.45)
        gap = d[:,0]-.45*np.log(w.sum(axis=1))
        w /= w.sum(axis=1)[:,None]
        grad = ((sample[:,None]-cloud.data[ix])*(w/np.maximum(d,1e-8))[:,:,None]).sum(axis=1)
        short = np.minimum(0,gap-target)
        delta = q-original
        value = np.sum(delta**2)+24*short@short
        g = 2*delta+48*blend.T@(short[:,None]*grad)
        return value,g.ravel()
    def lengths_error(x):
        return np.linalg.norm(np.diff(x.reshape(count,3),axis=0),axis=1)-lengths
    # Start on the palm side of the depressed web. The old MCP can be
    # outside the posed skin, where an unsigned distance would repel it.
    seed = original+offsets
    result = minimize(loss,seed.ravel(),jac=True,method='SLSQP',
                      constraints={'type':'eq','fun':lengths_error},
                      bounds=list(zip(seed.ravel()-5,seed.ravel()+5)),
                      options={'maxiter':160,'ftol':1e-7})
    error = abs(lengths_error(result.x)).max()
    if not result.success or error>1e-4:
        raise ValueError(f'Joint fit failed: {result.message}, length error {error}')
    fitted = result.x.reshape(count,3)
    clearance = []
    for s, p in zip(samples,blend@fitted):
        if not _inside(tri,p):
            raise ValueError(f'Bone exits hand at sample {s}: {p}')
        nearest = closest_point(tri,np.broadcast_to(p,(len(tri),3)))
        clearance.append(np.linalg.norm(nearest-p,axis=1).min())
    print('joint clearance mm', np.round(clearance[::4],3),
          'minimum sampled mm',round(min(clearance),3),'length error mm',round(error,7))
    return fitted


if __name__ == '__main__':
    import base64
    from pathlib import Path
    from scipy.spatial.transform import Rotation

    here = Path(__file__).resolve().parent
    rig = json.loads((here/'Channels.json').read_text())
    mats = []
    for a,q,parent in zip(np.array(rig['head']),rig['frames'][0],rig['parent']):
        m = np.eye(4)
        m[:3,:3] = Rotation.from_quat(q[:4]).as_matrix()
        m[:3,3] = a-m[:3,:3]@a+q[4:]
        mats.append(mats[parent]@m if parent>=0 else m)
    centers = [(mats[i]@np.r_[rig['head'][i],1])[:3] for i in (1,2,3)]
    centers.append((mats[3]@np.r_[rig['tail'][3],1])[:3])
    data = hand_surfaces(here.parents[1])
    faces = np.frombuffer(base64.b64decode(data['index']),'<u2').reshape(-1,3)
    points = np.frombuffer(base64.b64decode(data['bare']['v']),'<i2').reshape(-1,3)*.01
    print(fit_thumb(points,faces,centers))
