"""Bake parts/seated-driver/Driver.glb into the cockpit. Run with python3.
Uses numpy, scipy, trimesh, Pillow and fast-simplification 0.1.12. Distances are in mm.
"""
from base64 import b64encode
from json import dumps
from pathlib import Path

import numpy as np
import trimesh
from fast_simplification import simplify, replay_simplification
from scipy.sparse import csr_matrix
from scipy.sparse.csgraph import connected_components

def unit(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-10)

def rotate(v, matrix):
    return np.einsum('ij,kj->ki',matrix,v)

def frame(x, y):
    x = unit(x)
    z = unit(np.cross(x, y))
    return np.array([x, np.cross(z, x), z]).T

def dot(a, b):
    return np.einsum('...i,...i->...', a, b)

def smooth(a, b, x):
    t = np.clip((x-a)/(b-a), 0, 1)
    return t*t*(3-2*t)

def mix(a, b, t):
    return a+(b-a)*np.asarray(t)[..., None]

root = Path(__file__).resolve().parents[2]
# A lower resting elbow gives the arms room to extend across the rim.
rig = [dict(arm=[[239,587,168*s],[442.5,409,175*s],[645.5,515.5,122*s]],
            ankle=[1308,289,72*s]) for s in (-1,1)]

def segment(v, a, b, start, end, width):
    # Preserve folds across a limb while fitting its length to the car.
    scale = np.linalg.norm(end-start)/np.linalg.norm(b-a)
    basis = frame(end-start,[0,1,0]) @ np.diag([scale,width,width]) @ frame(b-a,[0,1,0]).T
    return start+rotate(v-a,basis)

def sleeve(v, i, lining):
    side = 2*i-1
    a,b,c = np.array([[-142,445,184*side],[146,436,196*side],
                      [376,541,126] if i else [370,541,-111]])
    s,e,w = np.array(rig[i]['arm'])
    upper = segment(v,a,b,s,e,.81)
    lower = segment(v,b,c,e,w,.78)
    along = dot(v-a,unit(b-a))
    d = dot(c-v,unit(c-b))
    bend = smooth(-77,77,dot(v-b,unit(unit(b-a)+unit(c-b))))
    p = mix(upper,lower,bend)
    # Tuck the gauntlet inside the articulated palm. At the wrist the
    # entire rim follows the glove. Twist falls off towards the elbow.
    axis = unit(w-e)
    q = lower-w
    radial = q-dot(q,axis)[:,None]*axis
    if lining:
        # Taper the hidden lining so it stays inside the cuff at full lock.
        taper = (.49*smooth(143,72,d))[:,None]
        p -= radial*taper
        radial *= 1-taper
    radius = np.linalg.norm(radial,axis=1)
    lip = np.interp(d,[-50,-25,-10,8,45],[0,15,30,36,38])
    band = unit(radial)*np.minimum(radius,lip)[:,None]
    p = mix(p,w+band+np.interp(d,[-50,-20,0,52],[13,9,0,-52])[:,None]*axis,smooth(52,0,d))
    joint = np.where(along<86,5,np.where(d>165,7,9))
    weight = np.select([joint==5,joint==7],[smooth(-80,86,along),bend],smooth(165,3,d))
    return p, joint+i, weight

def legs(v, i, shoe):
    side = 2*i-1
    a,b,c = np.array([[0,0,96*side],[424,25,145*side],[773,-184,145*side]])
    hip,knee,ankle = np.array([[444,199,83*side],[902,323,85*side],rig[i]['ankle']])
    if shoe:
        toe = [60,280,30] if i else [155,239,-42]
        basis = frame([.05,1,0],[1,0,0]) @ frame(toe,[1,0,0]).T
        p = ankle+.87*rotate(v-c,basis)
        p[:,0] = np.minimum(p[:,0],1397)
        p[:,1] = np.maximum(p[:,1],207)
    else:
        p = mix(segment(v,a,b,hip,knee,.84),segment(v,b,c,knee,ankle,.84),smooth(339,510,v[:,0]))
        p[:,2] = side*np.clip(side*p[:,2],1,170)
    return p,3+i,smooth(1060,1250,p[:,0])

def jacket(v):
    x,y,z = v.T
    # Keep the chest and collar upright. Blend smoothly into the neck
    # pivot shared by the hood, the player's camera and the gaze animation.
    tilt = frame([.988,.15,0],[0,1,0])
    p = [444,199,0]+rotate(v*[.97,.94,.87],tilt)
    neck = np.c_[267+x+145,100+y,z]
    p = mix(p,neck,smooth(377,551,y))
    return p, np.where(y>465,2,0), np.where(y>465,smooth(465,578,y),smooth(52,454,y))

def garment(name,v):
    # Identify the sewn panels in model space, before fitting the pose.
    # Replace the static fists and their seams with the moving grips.
    if name in ('Boots','Rubber'): return 'shoe'
    x,y,z = v.mean(axis=0)
    if name=='Gloves': return 'arm' if x<360 else None
    if y>325:
        if x>390: return None
        if x>185 or (v[:,1].min()>300 and abs(z)>100 and v[:,0].max()>190): return 'arm'
        if v[:,1].min()<410 and abs(z)>133 and np.ptp(v[:,0])<65: return 'arm'
    if y<50 and x>730: return 'shoe'
    if y<50 and x>50: return 'leg'
    return 'jacket'

def footwell(v, f, uv, budget):
    # Keep the visible suit at source resolution. Only reduce the legs
    # and shoes inside the footwell, carrying UVs through each collapse.
    _,_,changes = simplify(v,f,target_count=budget,agg=5,return_collapses=True)
    points,faces,remap = replay_simplification(v.astype('f'),f,changes)
    colors = np.column_stack([np.bincount(remap,weights=u) for u in uv.T])
    return points,faces,colors/np.bincount(remap)[:,None]

def encode(a,dtype):
    return b64encode(np.rint(a).astype(dtype).tobytes()).decode()

def pack(meshes,head=False):
    points,faces,tex,attributes = zip(*meshes)
    starts = np.cumsum([0]+[len(q) for q in points])
    index = np.vstack([f+offset for f,offset in zip(faces,starts)])
    p = np.vstack(points)
    uv = np.vstack(tex)
    assert np.isfinite(p).all() and index.max()<len(p) and abs(p).max()<1638
    assert uv.min()>=0 and uv.max()<=1
    print('Head' if head else 'Suit',len(p),'vertices,',len(index),'triangles')
    # Panel-local index steps fit in 16 bits even when the full suit does not.
    if not head:
        index = np.diff(index.ravel(),prepend=0)
        assert abs(index).max()<32768
    data = dict(position=encode(p*20,'<i2'),index=encode(index,'<u2' if head else '<i2'),
                uv=encode(uv*65535,'<u2'))
    if head:
        assert len(p)<65536
        data['normal'] = encode(np.vstack(attributes)*127,'i1')
    else:
        _,first,group = np.unique(np.round(p,4),axis=0,return_index=True,return_inverse=True)
        ids = first[group.reshape(-1)]
        seam = np.flatnonzero(ids!=np.arange(len(ids)))
        data['weld'] = encode(np.c_[seam,ids[seam]],'<u4')
        data['skin'] = encode(np.vstack(attributes),'u1')
    return data

def bake():
    scene = trimesh.load_scene(root/'parts/seated-driver/Driver.glb',process=False)
    body,head = [],[]
    for mesh in scene.geometry.values():
        mat = mesh.visual.material
        f = mesh.faces
        graph = csr_matrix((np.ones(f.size),(f.ravel(),f[:,[1,2,0]].ravel())),
                           shape=(len(mesh.vertices),)*2)
        count,group = connected_components(graph,directed=False)
        points = mesh.vertices[:,[2,1,0]]*[1000,1000,-1000]
        tex = mesh.visual.uv*[1,-1]+[0,1]
        if mat.name in ('Face','Balaclava','Eyes'):
            head.append((points+[145,-570,0],f,tex,mesh.vertex_normals[:,[2,1,0]]*[1,1,-1]))
            continue
        for j in range(count):
            ids,tri = np.unique(f[group[f[:,0]]==j],return_inverse=True)
            v,faces,uv = points[ids],tri.reshape(-1,3).astype("i"),tex[ids]
            part = garment(mat.name,v)
            if not part: continue
            i = int(v[:,2].mean()>0)
            if part=='arm':
                p,bone,weight = sleeve(v,i,mat.name=='Suit' and len(v)>8000)
            else:
                if part=='jacket':
                    p,bone,weight = jacket(v)
                else:
                    if len(faces)<3000: continue
                    v,faces,uv = footwell(v,faces,uv,6600 if part=='leg' else 1050)
                    p,bone,weight = legs(v,i,part=='shoe')
                floor = np.interp(p[:,0],[405,460,520,568,634,694,745,806,856,925,1000],
                                   [130,110,114,134,148,166,193,226,234,222,160])
                p[:,1] = np.maximum(p[:,1],floor+2)
                p += np.maximum(407-dot(p,[.8,.6,0]),0)[:,None]*[.8,.6,0]
            skin = np.c_[np.broadcast_to(bone,weight.shape),weight*255]
            body.append((p,faces,uv,skin))
    # All ten materials share this atlas. No color resampling at the vertices.
    mat.baseColorTexture.save(root/'textures/driver.webp',quality=96,method=5)
    data = dict(rig=rig,hood=pack(head,True),**pack(body))
    (root/'lib/seated.js').write_text('// From parts/seated-driver/Driver.glb via parts/driver/seated.py\n'
                                    +'const seatedScan='+dumps(data,separators=(',',':'))+';\n')

if __name__=='__main__':
    bake()
