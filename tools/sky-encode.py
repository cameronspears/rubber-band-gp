# A photographed sky for TODS pano: a Poly Haven "pure sky" .hdr to an 8-bit webp of the zenith down to 6 deg under the
# horizon, log2 encoded over the photo's own range (lo, span: TODS pano r), dithered and lossless so smooth cloud
# never bands or blocks. Needs numpy and Pillow.
#   python3 tools/sky-encode.py sky.hdr textures/sky_sunset.webp 4096
import sys, numpy as np
from PIL import Image
sys.path.insert(0, sys.path[0]); from hdr import read_hdr
src, out, W = sys.argv[1], sys.argv[2], int(sys.argv[3])
a = read_hdr(src); H = a.shape[0]; rows = int(round(H * 96 / 180)); a = a[:rows]
# resize in linear float first, per channel
ch = [np.asarray(Image.fromarray(a[..., i]).resize((W, int(W * rows / (2 * H))), Image.LANCZOS)) for i in range(3)]
b = np.maximum(np.stack(ch, -1), 1e-6); L = np.log2(b)
lo = np.floor(np.percentile(L, 0.02) * 4) / 4; hi = np.ceil(min(L.max(), np.percentile(L, 99.98) + 0.5) * 4) / 4; span = hi - lo
t = (L - lo) / span * 255 + np.random.default_rng(1).random(L.shape) - 0.5   # dither: the gradient survives the rounding
Image.fromarray(np.clip(np.round(t), 0, 255).astype(np.uint8)).save(out, 'WEBP', lossless=True, quality=100, method=6)
print(out, 'lo %.2f span %.2f stops, step %.2f%%' % (lo, span, (2 ** (span / 255) - 1) * 100))
