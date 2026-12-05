# Reads a Radiance .hdr (RGBE, run-length encoded) for tools/sky-encode.py.
import numpy as np
def read_hdr(path):
    b = open(path, 'rb').read(); i = 0
    while True:
        j = b.index(b'\n', i); line = b[i:j]; i = j + 1
        if line.startswith(b'-Y') or line.startswith(b'+Y'): break
    _, H, _, W = line.split(); H, W = int(H), int(W)
    out = np.zeros((H, W, 4), np.uint8); d = np.frombuffer(b, np.uint8)
    for y in range(H):
        if d[i] == 2 and d[i + 1] == 2:
            i += 4
            for c in range(4):
                x = 0; row = out[y, :, c]
                while x < W:
                    n = int(d[i]); i += 1
                    if n > 128: n -= 128; row[x:x + n] = d[i]; i += 1
                    else: row[x:x + n] = d[i:i + n]; i += n
                    x += n
        else:
            out[y] = d[i:i + W * 4].reshape(W, 4); i += W * 4
    e = out[..., 3].astype(np.float32)
    f = np.where(out[..., 3:4] > 0, np.ldexp(1.0, (e - 136).astype(np.int32))[..., None], 0)
    return (out[..., :3].astype(np.float32) + 0.5) * f
