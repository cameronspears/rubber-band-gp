# Pose statistics of standing people: COCO 2017 keypoints (real photos) or our figures' joints seen from many angles.
import json, sys, numpy as np
def metrics(K):   # K: 17x2 image points (y down), COCO order. Returns dict of scale-free 2D measures, or None if not standing
    ls, rs, le, re, lw, rw, lh, rh, lk, rk, la, ra = (K[i] for i in (5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16))
    sm, hm = (ls + rs) / 2, (lh + rh) / 2; down = hm - sm; L = np.linalg.norm(down)
    if L < 1e-6: return None
    down /= L; across = np.array([-down[1], down[0]])   # unit vectors along and across the torso
    if np.degrees(np.arccos(np.clip(down @ [0, 1], -1, 1))) > 15: return None   # torso upright in the picture
    sw = abs((ls - rs) @ across)
    if sw < .25 * L: return None   # seen too side-on to measure widths
    ang = lambda a, b: np.degrees(np.arccos(np.clip(a @ b / (np.linalg.norm(a) * np.linalg.norm(b) + 1e-9), -1, 1)))
    kL, kR = 180 - ang(lh - lk, la - lk), 180 - ang(rh - rk, ra - rk)
    if max(kL, kR) > 35 or min(lk[1], rk[1]) < hm[1] or min(la[1], ra[1]) < max(lk[1], rk[1]) - 0.05 * L: return None   # standing, not sitting or crouching
    side = lambda p, s: ((p - s) @ across) * np.sign((ls - rs) @ across) * (1 if s is ls else -1)   # + is outward from the body
    out = {}
    for nm, s, e, w in (('L', ls, le, lw), ('R', rs, re, rw)):
        u, f = e - s, w - e
        out['abduct_' + nm] = np.degrees(np.arctan2(side(e, s) if s is ls else side(e, s), (e - s) @ down))
        out['elbow_' + nm] = ang(u, f)
        out['wrist_out_' + nm] = ((w - s) @ across) * (1 if s is ls else -1) * np.sign((ls - rs) @ across) / sw
        out['wrist_up_' + nm] = ((s - w) @ down) / L   # wrist height above the shoulder, in torso lengths (negative: below)
    out['knee_diff'] = abs(kL - kR); out['knee_max'] = max(kL, kR)
    out['stance'] = abs((la - ra) @ across) / sw
    tilt = lambda a, b: np.degrees(np.arctan2((a - b) @ down, abs((a - b) @ across)))
    out['contra'] = tilt(ls, rs) * tilt(lh, rh) < 0 and abs(tilt(lh, rh)) > 2   # hips and shoulders tilt opposite ways
    return out
def coco(path):
    d = json.load(open(path)); rows = []
    for a in d['annotations']:
        if a['iscrowd'] or a['num_keypoints'] < 15: continue
        k = np.array(a['keypoints'], float).reshape(17, 3)
        if (k[5:17, 2] == 0).any(): continue
        m = metrics(k[:, :2])
        if m: rows.append(m)
    return rows
def classify(m):   # what the arms are doing, per arm
    out = []
    for s in 'LR':
        if m['wrist_up_' + s] > 0.15: out.append('raised')
        elif m['elbow_' + s] > 60 and m['wrist_out_' + s] < -0.1: out.append('across')   # folded or holding something in front
        elif m['elbow_' + s] > 60 and m['wrist_out_' + s] > 0: out.append('hip')   # hand on hip
        else: out.append('hanging')
    return out
if __name__ == '__main__':
    rows = coco(sys.argv[1]); print('standing people measured:', len(rows))
    from collections import Counter
    c = Counter(x for m in rows for x in classify(m)); print('arms:', {k: round(v / (2 * len(rows)) * 100, 1) for k, v in c.items()})
    hang = [m for m in rows if classify(m) == ['hanging', 'hanging']]
    print('both arms hanging:', len(hang))
    def q(key, R): v = np.array([m[key] for m in R]); return [round(float(x), 2) for x in np.percentile(v, [10, 25, 50, 75, 90])]
    stats = {}
    for key in ['abduct_L', 'elbow_L', 'wrist_out_L', 'wrist_up_L', 'knee_diff', 'knee_max', 'stance']:
        stats[key] = q(key, hang); print(f'  {key:12s} p10 p25 p50 p75 p90 {stats[key]}')
    print('  hips and shoulders tilted opposite ways (contrapposto):', round(100 * np.mean([m['contra'] for m in hang]), 1), '%')
    json.dump({'n': len(rows), 'arms': dict(c), 'hang': stats}, open(sys.argv[2], 'w'))
