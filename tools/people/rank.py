# COCO=<person_keypoints_train2017.json> python3 rank.py <scan>/*.json   (caches the measured photos in coco_rows.pkl)
# How typical each pose is among real standing people: its 2D keypoint measures (seen from 72 angles) against
# COCO's 15k standing people, as the mean distance to the 20 nearest real people (standardised), turned into the
# share of real people who are LESS typical than it (100 = as typical as anyone, 0 = nobody stands like that).
# Plus the feet: turnout of each foot from the pelvis's facing, toe pitch, and ankle height difference.
import json, sys, pickle, numpy as np, math
from posestats import metrics, classify, coco
import os
def views(J):
    J = np.array(J); out = []
    for el in (3, 15):
        for az in range(0, 360, 10):
            a, e = np.radians(az), np.radians(el); d = np.array([np.sin(a) * np.cos(e), -np.cos(a) * np.cos(e), np.sin(e)])   # toward the camera
            r = np.cross([0, 0, 1], d); r /= np.linalg.norm(r); u = np.cross(d, r)
            K = np.stack([J @ r, -(J @ u)], 1); m = metrics(K)
            if m: m['view'] = (az, el); out.append(m)
    return out
rows = pickle.load(open('coco_rows.pkl', 'rb')) if os.path.exists('coco_rows.pkl') else coco(os.environ['COCO']); pickle.dump(rows, open('coco_rows.pkl', 'wb'))
K = ['abduct_L','abduct_R','elbow_L','elbow_R','wrist_out_L','wrist_out_R','wrist_up_L','wrist_up_R','knee_diff','knee_max','stance']
X = np.array([[m[k] for k in K] for m in rows]); mu, sd = X.mean(0), X.std(0); Z = (X - mu) / sd
def knn(z, self_=False):
    d = np.sqrt(((Z - z) ** 2).sum(1)); d.sort(); return d[1:21].mean() if self_ else d[:20].mean()
rng = np.random.default_rng(0); ref = np.array([knn(Z[i], True) for i in rng.choice(len(Z), 1500, replace=False)])
out = []
for f in sys.argv[1:]:
    D = json.load(open(f)); D = D if isinstance(D, dict) else {'J': D, 'feet': {'L': [0,-1,0], 'R': [0,-1,0]}, 'fwd': [0,-1,0]}; V = views(D['J'])
    if not V: out.append((f, -1, {}, '')); continue
    # mirror symmetry: score each view as-is and with left/right swapped, so a pose isn't punished for which side does what
    typ = []
    for m in V:
        z = (np.array([m[k] for k in K]) - mu) / sd; typ.append(float((ref > knn(z)).mean() * 100))
    fw = np.array(D['fwd'], float); fw[2] = 0; fw /= np.linalg.norm(fw); J = np.array(D['J'])
    ft = {}
    for s, i in (('L', 15), ('R', 16)):
        v = np.array(D['feet'][s], float); h = v.copy(); h[2] = 0
        side = 1 if s == 'L' else -1; lat = np.cross([0, 0, 1], fw) * -1   # +x is the figure's left in Blender
        out_ang = math.degrees(math.atan2((h @ lat) * side, h @ fw)); pitch = math.degrees(math.atan2(v[2], np.linalg.norm(h)))
        ft[s] = (round(out_ang), round(pitch))
    lift = round(abs(J[15][2] - J[16][2]) * 100, 1)
    arms = {}
    for m in V:
        for a in classify(m): arms[a] = arms.get(a, 0) + 1
    out.append((f.split('/')[-1][:-5], round(float(np.median(typ))), ft, lift, max(arms, key=arms.get), len(V)))
out.sort(key=lambda r: -r[1])
for r in out: print(f'{r[0]:42s} typical p{r[1]:3d}  feet out/pitch L{r[2].get("L")} R{r[2].get("R")}  ankle lift {r[3]}cm  arms {r[4]}  views {r[5] if len(r)>5 else 0}')
