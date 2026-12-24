"""Bake the patch rubbed by each glove into the two moulds, in vertex order."""
import base64
import json
from pathlib import Path
import subprocess

import numpy as np
from scipy.spatial import cKDTree


def finish(left, right):
    # Sample the actual cloth mesh in mm. Include triangle centres to cover
    # the gaps between coarse vertices. This estimates rubbing, not pressure.
    js = """
import {selfThree} from './tools/engine.mjs'
import {readFileSync} from 'node:fs'
const src=['poses','driver'].map(f=>readFileSync('lib/'+f+'.js','utf8')).join('\\n')
const hand=new Function('T',src+';return fitDriver(T,"clay")')(selfThree())
const geo=hand.palms.geometry
const samples=new Float32Array(geo.attributes.position.array.length+geo.index.count)
for(const [pull,reach,dial] of [[0,0,0],[.5,0,0],[1,0,0],[0,.33,0],[0,.67,0],[0,1,-.5],[0,1,.5]]){
  hand.pose(null,[pull,pull],reach,0,dial)
  const p=geo.attributes.position.array
  samples.set(p)
  for(let i=0;i<geo.index.count;i+=3){
    const [a,b,c]=[0,1,2].map(j=>3*geo.index.getX(i+j))
    for(let k=0;k<3;k++)samples[p.length+i+k]=(p[a+k]+p[b+k]+p[c+k])/3
  }
  process.stdout.write(Buffer.from(samples.buffer))
}
"""
    data = subprocess.check_output(['node','--input-type=module','-e',js],
                                   cwd=Path(__file__).resolve().parents[2])
    poses = np.frombuffer(data,'<f4').reshape(7,-1,3)*1000
    vertices = np.vstack((right,left*[1,1,-1]))*.01
    gaps = np.array([cKDTree(p).query(vertices)[0] for p in poses])
    # A sustained grip dominates the short shifts and rotary adjustments.
    # The wider shoulder approximates hand placement variation between laps.
    rub = np.exp(-.5*(gaps/4.5)**2)
    score = .65*rub[0]+.35*rub.max(axis=0)
    # Pack one nibble per side into each byte.
    r,l = np.rint(15*score).astype('uint8').reshape(2,-1)
    return base64.b64encode(r+(l<<4)).decode()


if __name__ == '__main__':
    path=Path(__file__).resolve().parents[2]/'lib/hardware.js'
    head,tail=path.read_text().split('const wheelShellData=',1)
    raw,methods=tail.split(';\n',1)
    shell=json.loads(raw)
    def decode(value):
        return np.frombuffer(base64.b64decode(value),'<i2')
    right=decode(shell['meshes'][0][1]).reshape(-1,3)
    left=right.copy()
    insert=decode(shell['leftGrip']).reshape(-1,4)
    left[insert[:,0]]=insert[:,1:]
    shell['finish']=finish(left,right)
    path.write_text(head+'const wheelShellData='+json.dumps(shell,separators=(',',':'))+';\n'+methods)
