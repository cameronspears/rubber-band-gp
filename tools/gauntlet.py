"""Bake the glove in millimeters so the fabric follows the hand across UV cuts."""

import numpy as np
from scipy.ndimage import distance_transform_edt


def _raster(v, f, uv, params, size):
    # Work in pixel centers. Limit temporary arrays to a batch of face bounds.
    uv = np.asarray(uv, dtype=np.float64) * size - .5
    v, params = np.asarray(v, np.float32), np.asarray(params, np.float32)
    f = np.asarray(f).reshape(-1, 3)
    atlas = np.zeros((size, size, 9), np.float32)
    atlas[:, :, 3] = -1
    for start in range(0, len(f), 256):
        faces = f[start:start + 256]
        tri = uv[faces]
        lo = np.maximum(0, np.ceil(tri.min(axis=1)).astype(int))
        hi = np.minimum(size - 1, np.floor(tri.max(axis=1)).astype(int))
        width, height = np.maximum(0, hi - lo + 1).T
        count = width * height
        i = np.repeat(np.arange(len(faces)), count)
        offset = np.arange(len(i)) - (np.cumsum(count) - count)[i]
        x = lo[i, 0] + offset % width[i]
        y = lo[i, 1] + offset // width[i]
        a, b, c = tri.transpose(1, 0, 2)
        bx, by = (b - a).T
        cx, cy = (c - a).T
        det = bx * cy - by * cx
        dx, dy = x - a[i, 0], y - a[i, 1]
        inv = np.divide(1., det, out=np.zeros_like(det), where=det != 0)[i]
        s = (dx * cy[i] - dy * cx[i]) * inv
        t = (dy * bx[i] - dx * by[i]) * inv
        valid = (s >= -1e-7) & (t >= -1e-7) & (s + t <= 1.0000001) & (inv != 0)
        s, t = s[valid], t[valid]
        weights = np.stack((1 - s - t, s, t), axis=1).astype(np.float32)
        corners = faces[i[valid]]
        p = params[corners]
        # A thumb and a palm have different origins. Never interpolate their
        # arc lengths across a web. Position and occlusion stay continuous.
        a, b, c = p[:, :, 0].T
        region = np.where((a == b) | (a == c), a, np.where(b == c, b, a))
        local = weights * (p[:, :, 0] == region[:, None])
        local /= np.maximum(1e-6, local.sum(axis=1, keepdims=True))
        xyz = np.einsum('ij,ijk->ik', weights, v[corners])
        arc = np.einsum('ij,ijk->ik', local, p[:, :, 1:5])
        ao = np.einsum('ij,ij->i', weights, p[:, :, 5])
        atlas[y[valid], x[valid]] = np.column_stack((xyz, region, arc, ao))
    return atlas


def _shade(samples):
    x, y, z, region, arc, back, side, length, ao = samples.T
    palm, thumb = region == 0, region == 1
    # Distance along and across the fabric, in mm. Unroll each dorsal panel.
    radius = np.where(thumb, 12., np.where(region == 5, 9., 10.5)).astype(np.float32)
    along = np.where(palm, x + 78, arc)
    across = np.where(palm, y, radius * np.arctan2(side, np.abs(back)))
    tip = length - along
    wave = np.sin
    tau = np.float32(2 * np.pi)

    def edge(d):
        return np.clip(.5 + d * 2.4, 0, 1)

    def line(d, half):
        return edge(half - np.abs(d))

    def repeat(d, step):
        return (d + step * .5) % step - step * .5

    rgb = np.empty((len(x), 3), np.float32)
    navy, ivory, red = (30, 36, 50), (231, 228, 214), (218, 52, 34)
    rgb[:] = navy

    def print_ink(color, mask):
        rgb[:] += (np.asarray(color, np.float32) - rgb) * mask[:, None]

    # Cut the radial panel in physical space across the palm/thumb
    # boundary. No material discontinuity at the web or between bones.
    root = x < -3
    cuff = x + 69 - .21 * np.abs(y - 2)
    edge_y = 16 - .2 * (x + 39) - .018 * np.maximum(0,106-z)**2
    radial = np.minimum(y-edge_y, 7.8-.47*(91-z)-.048*(y-31)**2+.1*(z-99))
    radial = np.minimum(radial,12.4-.27*(y-29)-.31*(100-z))
    radial = np.where(z>105,y-edge_y,radial)
    radial = np.minimum(radial, np.minimum(cuff,-x-22+.36*(z-103)))
    radial = np.maximum(radial, np.minimum(z-147, cuff))
    cut = (back - .44) * radius
    cut = np.minimum(cut, tip - 5.1 - .027 * across**2)
    alpha = np.clip((-x-3)/15,0,1)
    cut = cut*(1-alpha) + alpha*radial
    palm = x < -16
    thumb = (z<113)&palm
    along = np.where(palm,126-z+.18*y,along)
    across = np.where(palm,y-edge_y,across)
    print_ink((75, 83, 96), edge(cut + 2.1))
    print_ink(ivory, edge(cut))
    pad = np.where(root,edge(-cut-3.2),edge((-back - .27) * radius))
    print_ink((45, 48, 56), pad)

    # Two nested transfers on the back of the hand and a red cuff facing.
    mark = x+78 + .54 * np.abs(y - 1)
    shield = edge(-x-19) * edge(z-141) * edge(y+20) * edge(-y+8)
    print_ink(navy, line(mark - 54, 3.1) * shield)
    print_ink(red, line(mark - 44, 2.5) * shield)
    # A second welt follows the thumb from web to tip.
    thumb_seam = np.minimum(38 - y + .34*(z-99), 94-z+.45*(y-25))
    thumb_panel = edge(-x-22)*edge(105-z)*edge(cut-2)
    print_ink(navy,line(thumb_seam+1,.48)*thumb_panel)
    print_ink((123,120,119),line(thumb_seam,.30)*thumb_panel)
    print_ink(red, line(cuff + 3.1, 1.9) * palm)
    elastic = palm * edge(-cuff - 6)
    rgb *= (1 + elastic * (.083 * wave(3 * cuff) - .16 * line(repeat(cuff, 7), .52)))[:, None]

    joint = along - length * np.where(thumb, .67, .415) + .034 * across**2
    joint = np.where(palm,100-z+.38*(y-25),joint)
    panel = edge(cut - 1.6)
    rgb *= (1-.17*np.exp(-((joint-6)/3)**2)*(.5+.5*wave(2*joint)) * panel)[:,None]
    print_ink(navy, line(joint + 5, 4.6) * panel)
    accent = thumb | ((x>0)&((region == 2) | (region == 5)))
    print_ink(red, line(joint + 7, 1.4) * panel * accent)
    print_ink((123, 129, 133), line(joint + 2, .55) * panel)

    # Honeycomb knit. Alternate the course by half a cell and darken the
    # yarn under each loop. Irregular fibers use the same phase across cuts.
    row = np.floor(along / 1.46)
    u = np.abs(repeat(across + .84 * row, 1.68))
    w = np.abs(repeat(along - .73, 1.46))
    cell = np.maximum(u, .5 * u + .866 * w)
    grain = wave(42.7 * x + 65.3 * y - 17.3 * z) * wave(57.1 * z - 19.3 * y)
    knit = .038 * wave(7.8 * across + 2.6 * along) + .045 - .106 * edge(cell - .69)
    rgb *= (1 + knit * (1 - pad) + .051 * grain)[:, None]

    # Raised silicone bars have a glint on one edge and a dark bevel on the
    # other. Leave clear flex channels at both knuckles and near the wrist.
    ridge = repeat(along + .61 * np.abs(repeat(across, 13)), 4.3)
    flex = np.where(palm, edge(cuff - 1), edge(np.abs(joint) - 2) * edge(tip - 3))
    grip = pad * flex * edge(5.8 - np.abs(repeat(across, 13)))
    print_ink((17, 21, 29), grip * line(ridge, 1.22))
    print_ink((66, 71, 79), grip * line(ridge - .35, .76))
    print_ink((117, 119, 123), grip * line(ridge - .94, .18))
    wear = .5 + .24 * wave(.55 * y + 1.54 * x) + .24 * grain
    contact = np.hypot(x, z - 116) < 19
    print_ink((141, 134, 118), wear * pad * np.where(contact, .30, .055))

    # Lapped seam with a recessed needle track, paired thread highlights
    # and a slight bias to each stitch along the outside of the finger.
    path = np.where(palm, np.where(z>112, x-.3*y, along), along)
    path = np.where((~palm) & (tip < 6 + .029 * across**2), across, path)
    print_ink((25, 29, 38), line(cut, .72) * .89)
    print_ink((117, 121, 125), line(cut - 1.25, .4) * .76)
    dash = repeat(path + .16 * cut, 2.65)
    thread = line(dash, .89) * line(cut - 1.25 + .18 * dash, .26)
    print_ink((249, 243, 220), thread)
    print_ink((186, 186, 175), line(cut + 1.18, .24) * line(dash + .54, .88))
    # Occlusion arrives in linear light. Return encoded bytes for an sRGB map.
    linear = ((rgb + 14.025) / 269.025) ** 2.4 * ao.clip(0, 1)[:, None]
    srgb = np.where(linear < .0031308, linear * 3294.6, 269.025 * linear ** (1 / 2.4) - 14.025)
    return np.rint(srgb).clip(0, 255).astype(np.uint8)


def texture(v, f, uv, params):
    """Return a 1024² RGB atlas. Row zero corresponds to texture v = 0."""
    atlas = _raster(v, f, uv, params, 1024)
    outside = atlas[:, :, 3] < 0
    if outside.all():
        raise ValueError("No glove triangles cover a texel")
    image = np.empty((1024, 1024, 3), np.uint8)
    image[~outside] = _shade(atlas[~outside])
    # Extend every island's own edge color into the gutter for filtering.
    nearest = distance_transform_edt(outside, return_distances=False, return_indices=True)
    return image[tuple(nearest)]
