# blender -b <posed.blend> --python measure.py : prints seat height (feet to the underside of the buttocks) for a seated figure
import bpy, numpy as np
P = bpy.data.objects['PERSON']; v = np.array([P.matrix_world @ x.co for x in P.data.vertices]); lo = v[:, 2].min()
mid = (v[:, 1].min() + v[:, 1].max()) / 2
sel = (np.abs(v[:, 0]) < .18) & (v[:, 1] > mid) & (v[:, 2] > lo + .25)
print('MEASURE seat', round(float(v[sel, 2].min() - lo), 3), 'top', round(float(v[:, 2].max() - lo), 3))
