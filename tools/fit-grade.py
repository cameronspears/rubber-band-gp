# Fits the game's colour grade (PHOTO in index.html) to reference photos.
#
#   python3 tools/fit-grade.py --ref photo.jpg[:x0,y0,x1,y1] ... --game frame.jpg ...
#
# Measures each image in CIELAB: mean lightness, its spread (contrast), the 2nd percentile (how deep the shadows go),
# the 90th percentile of chroma (how strong the strongest colours are), colourfulness (Hasler & Suesstrunk 2003) and
# the b* of road-like pixels (near-grey mid tones: sunlit tarmac and concrete, which a warm grade turns beige). Then
# searches exposure, contrast, saturation and white balance so the graded game frames match the references' averages.
# The grade below is the same maths as photoGrade() in the finishing pass (the sky's half-strength saturation aside).
# Game frames should be ungraded (PHOTO.look = [1, 1, 1], PHOTO.wb = 0). Needs numpy and Pillow.
import sys, itertools
import numpy as np
from PIL import Image

def lab(rgb):
    c = rgb / 255.0; c = np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
    M = np.array([[0.4124, 0.3576, 0.1805], [0.2126, 0.7152, 0.0722], [0.0193, 0.1192, 0.9505]])
    xyz = c @ M.T / np.array([0.9505, 1.0, 1.089])
    f = np.where(xyz > 0.008856, np.cbrt(xyz), 7.787 * xyz + 16 / 116)
    return np.stack([116 * f[..., 1] - 16, 500 * (f[..., 0] - f[..., 1]), 200 * (f[..., 1] - f[..., 2])], -1)
def lin(a): a = a / 255; return np.where(a <= 0.04045, a / 12.92, ((a + 0.055) / 1.055) ** 2.4)
def enc(c): c = np.clip(c, 0, 1); return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055) * 255

def grade(c, e, g, s, w):   # display-linear colour in, as photoGrade() in index.html
    c = c * np.array([1 - w, 1, 1 + 1.6 * w]) / (1 - 0.2126 * w + 0.1155 * w)
    y = np.maximum(c @ np.array([0.2126, 0.7152, 0.0722]), 1e-5)[..., None]
    yc = 0.18 * e * (y / 0.18) ** g
    yc = np.where(yc < 0.7, yc, 0.7 + 0.3 * np.tanh((yc - 0.7) / 0.3))
    c = c * yc / y
    mx, mn = c.max(-1, keepdims=True), c.min(-1, keepdims=True); ch = np.clip((mx - mn) / np.maximum(mx, 1e-5), 0, 1)
    t = np.clip((ch - 0.08) / 0.22, 0, 1); t = t * t * (3 - 2 * t)
    return np.maximum(yc + (c - yc) * (1 + (s - 1) * t), 0)

def measure(a, grey):
    L = lab(a).reshape(-1, 3); C = np.hypot(L[:, 1], L[:, 2]); r, g, b = (a[..., i].ravel() for i in range(3)); rg, yb = r - g, (r + g) / 2 - b
    return np.array([L[grey, 2].mean() if grey.sum() > 50 else 0, L[:, 0].mean(), L[:, 0].std(), np.percentile(L[:, 0], 2), np.percentile(C, 90),
                     np.hypot(rg.std(), yb.std()) + 0.3 * np.hypot(rg.mean(), yb.mean())])
NAMES = ['road b*', 'lightness', 'contrast', 'shadows p2', 'chroma p90', 'colourfulness']
def load(p):
    path, _, box = p.partition(':'); im = Image.open(path).convert('RGB')
    if box: im = im.crop(tuple(int(v) for v in box.split(',')))
    return np.asarray(im.resize((256, max(1, int(256 * im.height / im.width)))), dtype=np.float64)
def roadOf(a): L = lab(a).reshape(-1, 3); return (np.hypot(L[:, 1], L[:, 2]) < 25) & (L[:, 0] > 25) & (L[:, 0] < 75) & (L[:, 2] > -4)

args = sys.argv[1:]; ref = args[args.index('--ref') + 1:args.index('--game')]; game = args[args.index('--game') + 1:]
R = [load(p) for p in ref]; target = np.mean([measure(a, roadOf(a)) for a in R], 0)
target[1] += 1.5   # a touch brighter than the references, which lean on golden hour
G = [load(p) for p in game]; masks = [roadOf(a) for a in G]; frames = [lin(a) for a in G]
SCALE = np.array([1.5, 3, 2, 2, 4, 6])
def score(prm): S = np.mean([measure(enc(grade(f, *prm)), m) for f, m in zip(frames, masks)], 0); return np.sum(((S - target) / SCALE) ** 2), S
print('references ', np.round(target, 1)); print('game before', np.round(score((1, 1, 1, 0))[1], 1))
best = min((score(p)[0], p) for p in itertools.product([0.5, 0.6, 0.7, 0.8], [1.0, 1.1, 1.2, 1.3], [1.2, 1.4, 1.6, 1.8], [0, 0.06, 0.12, 0.18, 0.24]))
c, prm = best
for _ in range(3):
    for i, d in enumerate([0.03, 0.03, 0.05, 0.02]):
        for sg in (-1, 1):
            q = list(prm); q[i] += sg * d; cq = score(q)[0]
            if cq < c: c, prm = cq, tuple(q)
print('game after ', np.round(score(prm)[1], 1), '  (' + ', '.join(NAMES) + ')')
print('PHOTO = { look: [%.2f, %.2f, %.2f], wb: %.2f }' % prm)
