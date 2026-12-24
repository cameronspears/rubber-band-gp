"""Export an inert, full-scale left grip from the running wheel's neutral pose."""
import json
import subprocess
import sys
from pathlib import Path
import numpy as np
import trimesh as tm
import manifold3d as md

root=Path(__file__).resolve().parents[1]
out=root/'evidence/scan-grip'
out.mkdir(exist_ok=True)
d=Path(sys.argv[1]).resolve()
subprocess.run(['node','parts/hands/sample.mjs',str(d)],cwd=root,check=True)
data=json.loads((d/'frames.json').read_text())
frames=data['meta']
neutral=next(i for i,f in enumerate(frames) if f['deg']==0 and not f['shift'] and not f['reach'])
motion=np.memmap(d/'motion','<f4','r').reshape(len(frames),-1,3)

def solids(name):
    i=data['source'].index(name)
    m=np.array(frames[neutral]['matrix'][i]).reshape(4,4)
    v=np.fromfile(d/f'position{i}','<f4').reshape(-1,3) if i else motion[neutral,2*data['handCount']:]
    p=(np.einsum('ij,jk->ik',v,m[:3,:3])+m[3,:3])*1000
    mesh=tm.Trimesh(p,np.fromfile(d/f'index{i}','<i4').reshape(-1,3))
    for s in mesh.split(only_watertight=False):
        if s.bounds[0,2]<-45 and s.is_volume:
            yield s

def solid(s):
    m=md.Manifold(md.Mesh(s.vertices.astype('f'),s.faces.astype('uint32')))
    assert m.status()==md.Error.NoError
    return m

def block(a,b):
    return md.Manifold.cube(tuple(np.subtract(b,a))).translate(a)

# Omit surface decals and small floating switches. Keep the mould and shell.
shell=[s for s in solids('Steering wheel') if len(s.faces)>800]
assert len(shell)==5
blade,=solids('Shift paddles')
roller=max(solids('BB'),key=lambda s:s.volume)
parts=list(map(solid,shell+[roller,blade]))
# Fixed bridges from the control axes to the inboard side of the plate.
parts.extend([block((-32,-12,-75),(-12,-4,-60)),
              block((13,2,-73),(44,14,-56))])
part=md.Manifold.batch_boolean(parts,md.OpType.Add).trim_by_plane((0,0,-1),45)
assert part.status()==md.Error.NoError
# Asymmetric registration dimples. The first two centres are 100 mm apart.
marks=[(-18,-50,-55),(-18,50,-55),(-18,32,-76)]
for c in marks:
    part-=md.Manifold.sphere(2.5,32).translate(c)
part=part.rotate((180,0,0)).translate((0,0,-45)).simplify(.001)
m=part.to_mesh()
mesh=tm.Trimesh(m.vert_properties[:,:3],m.tri_verts)
path=out/'Left grip.stl'
mesh.export(path)
check=tm.load_mesh(path)
print(check.is_volume,check.body_count,check.extents,check.bounds,len(check.faces))
assert check.is_volume and check.body_count==1 and np.isclose(check.bounds[0,2],0)
(out/'registration.json').write_text(json.dumps(dict(units='mm',wheelToPrint=[[1,0,0,0],[0,-1,0,0],[0,0,-1,-45],[0,0,0,1]],wheelLandmarks=marks),indent=2))
