"""Bake the glove in millimeters so the fabric follows the hand across UV cuts."""

import numpy as np
from scipy.ndimage import distance_transform_edt


def _ease(a, b, d):
    t = np.clip((d - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def knuckle_fields(rest, fitted, faces, joints):
    """Estimate stretch from the change in surface area around each scan vertex."""
    def area(points):
        a, b, c = points[faces].transpose(1, 0, 2)
        weights = np.linalg.norm(np.cross(b-a, c-a), axis=1)
        return np.bincount(faces.ravel(), weights.repeat(3), minlength=len(points)).clip(1e-8)

    strain = .5 * np.log(area(fitted) / area(rest))
    tension = np.zeros(len(rest))
    gathers = np.zeros(len(rest))
    for i in (5, 9, 13, 17):
        center = joints[i, 0]
        axis = center[:2] - joints[i-1, 0, :2]
        axis /= np.linalg.norm(axis)
        delta = fitted - center
        u = delta[:, 0]*axis[0] + delta[:, 1]*axis[1]
        v = delta[:, 1]*axis[0] - delta[:, 0]*axis[1]
        back = _ease(3, 10, delta[:, 2])
        crown = back * np.exp(-(u/13)**2 - (v/8)**2)
        tension = np.maximum(tension, crown * _ease(-.05, .18, strain))
        # Short folds between the heads fade out toward the wrist.
        valley = back * np.exp(-((u+10)/15)**2 - ((abs(v)-10)/4)**2)
        crease = np.exp(-((u + 9 + .21*v)/2.2)**2)
        gathers = np.maximum(gathers, valley * _ease(.14, -.06, strain) * crease)
    return tension, gathers


def _pattern(v, f, params):
    """Cut the back and gussets on the surface before splitting into UV islands."""
    x, y, z = v.T
    region, arc, back, side, length, ao = params[:, :6].T
    purchase = params[:, 6] if params.shape[1] > 6 else np.ones_like(ao)
    digit = np.asarray(region, dtype=int)
    radius = np.take([16., 11., 10., 10.4, 9.7, 8.7], digit)
    around = radius * np.arctan2(side, np.maximum(np.abs(back), .05))
    tip = length - arc
    # A curved seam encloses the nail. The narrowest binding sits
    # on the little finger. The outer side of the index carries more tape.
    finger = np.minimum((back - .5) * radius, tip - 4.8 - .029 * around**2)
    finger += .34 * np.sin(.16 * arc + .2 * around)
    # The fourchettes run between adjacent fingers. Leave space for
    # the two outer seams even where the cloth is squashed flat.
    lower = np.take([-60., -60., 21.25, -.15, -21., -42.], digit)
    upper = np.take([60., 60., 43., 20.25, -1.15, -22.], digit)
    gap = np.minimum(y - lower, upper - y)
    finger = np.minimum(finger, gap - 1.7)
    if params.shape[1] == 9:
        tension, folds = params[:, 7:9].T
    else:
        tension = folds = np.zeros_like(ao)
        ao = ao * (1 - .48 * _ease(4.2, .4, gap) * _ease(5., 20., arc))
    # Continue the panel around the radial edge of the hand. Fit on
    # the wheel so the seam avoids the thumb rest and balance roller.
    shoulder = y - 6.5 + .11 * (x + 40)
    thumb = np.minimum(-x - 17 + .24 * (y - 23), y - 18.8 + .011 * (z - 98)**2)
    # The tip turns away from the driver as the thumb closes. Carry
    # the dorsal cloth over the IP joint and round the nail, using
    # scan coordinates so that the fingertip keeps its fitted cap.
    distal = (digit == 1) * _ease(35, 56, arc)
    cover = np.minimum((back - .54) * radius, tip - 4.3 - .027 * around**2)
    thumb += distal * (cover - thumb)
    blend = _ease(102, 119, z)
    wrist = np.minimum(shoulder, -x - 23 + .12 * (y - 22))
    radial = thumb + blend * (wrist - thumb)
    cut = np.maximum(z - 144 + .06 * y, radial)
    # The thumb gusset runs around the inside edge, below the fleshy pad.
    # A single curved cut crosses the first metacarpal into the wrist.
    gusset = y - 2.6 + .008*(z-94)**2 - .29*(x+26) + .72*(z-98)
    gusset = np.minimum(gusset, -x-13 + .20*(y-20))
    gusset += _ease(110, 138, z) * (z-118) * .48
    # Wrap the back panel around the thumb before joining the palm.
    # Leave the gripping surface and the fingertip free of the outer seam.
    wrap = _ease(-42, -75, x)*_ease(132, 109, z)*_ease(66, 85, z)
    gusset += 17*wrap
    cut += _ease(2,-17,x)*_ease(161,143,z)*(gusset-cut)
    # Give all four back panels the same joining line on the palm.
    # Blend the gap between the cut pieces without interpolating region IDs.
    root = _ease(11, -8, x) * _ease(116, 132, z)
    root = np.maximum(root, _ease(-8, -22, x))
    base = np.where(digit < 2, 1., root)
    cut = finger + base * (cut - finger)
    thumb_panel = (digit == 1) * _ease(22, 46, arc)
    along = (1 - base) * arc + base * (x + 90)
    across = (1 - base) * around + base * y
    along += thumb_panel * (arc - along)
    across += thumb_panel * (around - across)
    # Develop the thumb panel along the length of the two phalanges.
    # Use arc length around the nail rather than projecting onto the palm.
    axial = 117-z + .32*(y-12) + .53*(x+34)*_ease(107,82,z)
    mid_y = 16.5 - .30*np.maximum(z-97,0)
    mid_x = -30 + .74*np.maximum(99-z,0)
    span = 11*np.arctan2(y-mid_y, np.maximum(mid_x-x, .5))
    field = _ease(134,109,z)*_ease(-7,6,y)*_ease(2,-15,x)
    along += field*(axial+59-along)
    across += field*(span+8-across)
    # Project the flex channels onto each phalanx, in millimetres.
    pip = arc - np.take([0., 46.6, 39.9, 42., 38.6, 34.], digit)
    dip = tip - np.take([0., 29.1, 22., 23., 20.7, 18.1], digit)
    data = np.column_stack((cut, along, across, pip, dip, base, thumb_panel, purchase, tension, folds, ao))
    # Average on the welded scan. Smoothing UVs independently would
    # leave a kink wherever an atlas split crosses a stitched edge.
    _, weld = np.unique(v, axis=0, return_inverse=True)
    weld = weld.reshape(-1)
    tri = weld[f]
    a, b = tri.ravel(), np.roll(tri, 1, axis=1).ravel()
    count = np.maximum(1, np.bincount(a, minlength=weld.max() + 1))
    for _ in range(3):
        for channel in (0, 5, 6, 7, 8, 9, 10):
            values = np.bincount(a, data[f.ravel(), channel], minlength=len(count))
            neighbors = np.bincount(b, data[f.ravel(), channel], minlength=len(count))
            weight = .58 if channel == 0 else .74
            data[:, channel] = ((weight * values + (1 - weight) * neighbors) / count)[weld]
    return data


def _raster(v, f, uv, params, size):
    # Work in pixel centers. Limit temporary arrays to a batch of face bounds.
    uv = np.asarray(uv, dtype=np.float64) * size - .5
    f = np.asarray(f).reshape(-1, 3)
    pieces = _pattern(v, f, params)
    # Weld UV splits before evaluating the direction of the fabric.
    points, index = np.unique(v, axis=0, return_inverse=True)
    index = index.reshape(-1)
    a, b, c = v[f].transpose(1, 0, 2)
    normals = np.zeros_like(points)
    np.add.at(normals, index[f], np.cross(b-a, c-a)[:, None])
    normals /= np.maximum(1e-10, np.linalg.norm(normals, axis=1, keepdims=True))
    data = np.column_stack((normals[index], v, pieces)).astype(np.float32)
    atlas = np.empty((size, size, data.shape[1]), np.float32)
    atlas[:, :, -1] = -1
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
        atlas[y[valid], x[valid]] = np.einsum('ij,ijk->ik', weights, data[corners])
    return atlas


def _shade(samples):
    x, y, z, cut, along, across, pip, dip, base, thumb, purchase, tension, folds, ao = samples[:, 3:].T

    def edge(d):
        return np.clip(.5 + d * 2.8, 0, 1)

    def line(d, half):
        return edge(half - np.abs(d))

    def repeat(d, step):
        return (d + step * .5) % step - step * .5

    rgb = np.empty((len(x), 3), np.float32)
    suede, scarlet, binding = (134, 13, 22), (151, 22, 30), (176, 16, 27)
    rgb[:] = suede

    def ink(color, mask):
        rgb[:] += (np.asarray(color, np.float32) - rgb) * mask[:, None]

    # Curved cuff binding and black suede fourchettes. The insert on
    # the pad wraps onto the exposed end of the thumb.
    cuff = .72*(x+83) + .53*(y+41) - .34*(z-149) + 1.3*np.sin(.084*z+.042*y)
    cut = np.minimum(cut, cuff)
    # Reserve silicone for the gripping side of the glove. Use the swept
    # proximity of the actual grip, control and blade surfaces when available.
    pad = _ease(-3.7, -6, cut) * _ease(-4, 1, cuff) * purchase
    ink((174, 18, 31), (1 - purchase) * edge(-cut))
    ink((68, 21, 27), pad)
    ink((134, 21, 29), line(cut + 1.2, 1))
    ink(scarlet, edge(cut))
    ink(binding, line(cuff + 3.5, 2.1))
    elastic = edge(-cuff - 6)
    # A slanted elastic opening with an overlocked edge and a doubled lip.
    binding_edge = cuff + 5.4
    rgb *= (1 + elastic*.052*np.sin(3.6*cuff+.7*np.sin(z*.35))
            - .32*line(binding_edge,.65) + .12*line(binding_edge+1.3,.65))[:,None]
    ink((227,74,67),line(repeat(z-.65*y,2.15),.75)*line(binding_edge-.9,.26))
    # A fold rolls across the wrist and dies out under tension.
    slack = _ease(112,147,z)*_ease(18,1,cuff)
    wave = cuff + .15*(z-137) - 2.4*np.sin(.086*z+.044*x)
    def ridge(u):
        return .45*np.exp(-((u+2.1)/1.65)**2)-np.exp(-(u/1.22)**2)
    gathers = slack*(ridge(wave+10)+.71*ridge(wave+18-.24*(z-145)))
    rgb *= (1+.31*gathers)[:,None]

    # Reinforcement over the back of the metacarpals, with a separate
    # stretch panel between it and the thumb gusset.
    mark = x + 78 + .54 * np.abs(y - 1)
    shield = edge(-x - 19) * edge(z - 141) * edge(y + 20) * edge(-y + 8)
    ink(suede, line(mark - 54, 3.1) * shield)
    ink(binding, line(mark - 44, 2.5) * shield)
    panel = _ease(.1, 1.8, cut) * np.maximum(1 - _ease(.1, .7, base), thumb)
    # The insert is sewn around the thenar pad and into the cuff.
    # Keep one row of thread in the turned edge, away from the grip.
    web = z - 123 + .55 * (y - 22) + .24 * (x + 39) + .003 * (y - 21)**2
    saddle = _ease(-22, -35, x) * _ease(0, 2, cut) * _ease(-1, 12, y)
    sink = saddle * np.exp(-(web / 1.15)**2)
    edge_roll = saddle * np.exp(-((web - 1.3) / .96)**2)
    track = repeat(y - .76 * x - .24 * z, 2.45)
    lock = line(track, .82) * line(web - 1.3 + .19 * track, .26) * saddle
    # The thumb insert uses the more reflective stretch knit through
    # the heel. Stop the lighter yarn at the turned and stitched edges.
    insert_panel = _ease(-26,-52,x)*_ease(1,4,cut)*_ease(136,111,z)
    ink((165, 34, 42), insert_panel)
    ink((150, 26, 33), saddle*edge(-web))
    rgb *= (1 - .4 * sink + .095 * edge_roll)[:, None]
    ink((119, 18, 24), line(web - 1.3, .48) * saddle * .75)
    ink((246, 77, 77), lock)

    # The dorsum stretches over each joint. Slack gathers at the
    # two sides of the bend in short, diverging folds.
    joint = pip + .023 * across**2 - .17 * across
    hinge = dip + .022 * across**2 + .21 * across
    side = _ease(1, 9, np.abs(across))
    def fold(d):
        return np.exp(-(d / .83)**2) - .45 * np.exp(-((d - 1.1) / .97)**2)
    finger_folds = (fold(hinge - 4.7) + .71 * fold(hinge - 8.2 + .23 * across)
             + .55 * fold(hinge + 4.6) + .88 * fold(joint + 5.9)
             + .54 * fold(joint + 9.7 - .28 * across))
    pleat = panel * (.34 + .66 * side) * finger_folds
    knuckle = panel * (np.exp(-(hinge / 3.7)**2) + np.exp(-(joint / 4.7)**2))
    gather = saddle * _ease(16, 35, y) * _ease(47, 37, y)
    webfold = gather * (fold(web - 6 - .18 * (y - 28)) + .65 * fold(web - 9.4))
    # The inner IP fold fans out at the side of the pad. Stretch leaves
    # the top of the joint almost flat.
    inside = _ease(15,6,y)*_ease(-7,1,y)*_ease(-33,-56,x)*_ease(-82,-68,x)
    ip = z-89+.53*(y-9)+.016*(y-9)**2
    pleat += .63*inside*(.75*fold(ip)+.53*fold(ip+3.4-.19*(y-10))+.42*fold(ip-4))
    rgb *= (1 + .084 * knuckle - .24 * pleat - .19 * webfold)[:, None]

    # Offset knitted courses on the back, short matte nap on the palm.
    # Knit rows curve around each knuckle. Small shifts in loop length
    # break up regular bands when the cloth is viewed at grazing angles.
    along = along + .22*np.sin(1.37*across+.51*along)+.08*np.sin(8*x-4*z+3*y)
    along += .85*tension - .55*folds
    # Blend projected rows by surface normal. The old panel coordinates
    # compress near the thumb web and stretch across the back of the hand.
    ribbed = np.maximum(_ease(133,110,z),_ease(-10,14,x))
    def loops(s, t):
        # The two legs of a knit stitch meet at the head of the loop.
        # Adjacent columns share a dark channel where one yarn passes
        # beneath another. Bake the visibility once in fabric space.
        s, t = 1.16*s, 1.33*t
        row = s + .19*np.sin(1.43*t+.43*s)+.11*np.sin(2*x+y-z)
        col = t + .16*np.sin(.83*s+.24*t)+.095*np.sin(x+2*z-y)+.15*row
        phase = 2*np.pi*row/1.43
        u = np.abs(repeat(col, 1.47))
        leg = .36 + .19*np.sin(phase+.32*np.sin(t*2))
        yarn = np.exp(-((u-leg)/.245)**2)
        head = np.exp(-(u/.29)**2)*(.5-.5*np.cos(phase-1.56))**3
        back = yarn*(.8+.24*np.cos(phase))+.43*head-.525
        # The stretch insert carries continuous ribs. Let the yarn
        # meander across the panel without jumping between courses.
        s, t = 1.08*s, 1.08*t
        s = s + .18*np.sin(1.7*t + .6*s) + .12*np.sin(2*x + y - z)
        # Adjacent rows interlock. Course spacing changes gradually
        # with the pull across the joint and the twist of the yarn.
        t += .18*np.sin(1.3*s + .49*t) + .1*np.sin(x + 2*z - y)
        s += .13*np.sin(1.1*t - .79*s)
        u = repeat(t + .22*np.sin(2.18*s) + .09*np.sin(4.3*t), 1.68)
        w = repeat(s - .72, 1.44)
        rib = np.exp(-3.6*(u*u + .46*w*w)) - .38
        return back + ribbed*(rib-back)

    weights = samples[:, :3].T**6
    nx, ny, nz = weights
    crown = (nx*loops(.8*y-.6*z, .6*y+.8*z) + ny*loops(.8*x-.6*z, .6*x+.8*z)
             + nz*loops(.8*x+.6*y, .8*y-.6*x)) / np.maximum(.0001, weights.sum(axis=0))
    grain = np.sin(21.7 * x + 36.3 * y - 17.3 * z) * np.sin(39.1 * z - 25.3 * y)
    knit = (.61+.054*ribbed) * crown
    # Irregular ply thickness at the scale of a single loop.
    knit += .062*(np.sin(2.7*x + 1.3*y - 1.8*z)*np.sin(1.7*z - 2.3*y)
                  + np.sin(2.5*z + 1.4*y + .4*x)*np.sin(2.2*x - 1.9*y))
    # Taut cloth over the heel sits flatter than the loose outer fingers
    # and the thumb insert. Preserve the yarn height on the two inserts.
    insert = np.maximum(_ease(5, 21, y), _ease(99, 86, z))
    knit *= (.71 + 1.46*insert**2 + 1.23*_ease(105,132,z)*(1-.77*ribbed)) * (1 - .18*tension)
    # Adjacent fibres scatter light even into the bottoms of the loops.
    visibility = 1 + knit * (1 - pad) + (.30 - .04*ribbed + .04*pad) * grain
    rgb *= (1 + .52*np.tanh((visibility-1)/.42))[:, None]

    # The gusset turns underneath the thumb and is overlocked on the
    # outside of the index. The stretched web pulls the thread off axis.
    run = y+.28*z-.62*x
    # A curved fourchette joins the index panel to the back.
    seam = z-133 + .17*(y+12) - .004*(x+61)**2
    visible = _ease(-12,-28,x)*_ease(-52,-31,y)*_ease(1,6,cuff)
    # Transverse puckers gather on the slack side of the stitch.
    # The bias of the panel turns them toward the wrist opening.
    stitch_wave = run+.12*np.sin(run*.72)
    chain = repeat(stitch_wave,2.55)
    track_band = visible*np.exp(-((seam-.5)/4.1)**2)
    pucker = track_band*(.65*np.cos(2.46*stitch_wave+.34*seam)-.52)
    rolled = visible*(ridge(seam+.6)+.68*ridge(-seam+1.45))
    slack_side = _ease(117,138,z)*_ease(-30,-63,x)*_ease(-45,-26,y)*_ease(1,-14,y)
    bend = y+19+.26*(z-133)+.08*(x+60)
    pinch = slack_side*(ridge(bend)+.67*ridge(bend+5-.13*(z-133)))
    rgb *= (1+.21*pucker+.23*rolled+.5*pinch)[:,None]
    ink((93,10,17),visible*line(seam,.94))
    ink((156,23,35),visible*line(seam+.6*chain,.72)*line(chain,.84))
    ink((200,48,46),visible*line(seam+.6*chain-.54,.24)*line(chain,.71))
    # Split silicone chevrons keep the joint creases free to fold.
    bar = repeat(along + .58 * np.abs(repeat(across, 12)), 4)
    flex = np.maximum(base - thumb, edge(np.abs(joint) - 2.4) * edge(np.abs(hinge) - 1.7))
    print_area = pad * flex * edge(5.25 - np.abs(repeat(across, 12)))
    ink((16, 19, 25), print_area * line(bar, 1.14))
    ink((67, 73, 79), print_area * line(bar - .23, .77))
    ink((119, 123, 125), print_area * line(bar - .89, .19))
    # The high points of the print collect rubber and lose contrast
    # fastest where the grip or paddle rubs the fabric.
    contact = _ease(24, 16.5, np.hypot(x, z - 116))
    blade = _ease(36, 28, x) * _ease(110, 92, z) * _ease(3, 14, x) * _ease(0, 8, y)
    wear = .48 + .21 * np.sin(.55 * y + 1.54 * x) + .26 * grain
    ink((141, 134, 118), wear * pad * (.04 + .35 * np.maximum(contact, blade)))
    # A tight row on each side of the lapped seam. The needle track
    # darkens the cloth on both sides of each raised thread.
    path = np.where(cuff <= cut, y, along)
    path = np.where((dip < -11) & ((base < .3) | (thumb > .75)), across, path)
    # Turn the thumb seam inward. Only the narrow compressed valley shows.
    external = 1-_ease(132,97,z)*_ease(-24,0,y)*_ease(0,-12,x)
    ink((91, 11, 18), line(cut, .53)*(.34+.66*external))
    ink((135, 21, 29), line(cut - 1.14, .35) * .9 * external)
    dash = repeat(path + .18 * cut, 2.6)
    stitch = cut - 1.15 + .19 * dash
    ink((36, 39, 46), external * line(dash, .97) * line(stitch + .08, .35))
    ink((234, 55, 62), external * line(dash, .9) * line(stitch - .04, .23))
    ink((214, 55, 63), line(cut + 1.26, .21) * line(dash + .49, .85))
    # Keep the print on the back panel clear of both stitched edges.
    along_mark = 110-z - .31*(y+20)
    cross_mark = y+20 - .39*(z-110)
    badge = _ease(-54,-71,x)*edge(10.2-np.abs(along_mark))*_ease(0,3,cut)
    arrow = cross_mark + .4*np.abs(along_mark)
    ink((245,239,230),badge*(line(arrow-4,1.15)+line(arrow+.25,.76)))
    # Narrow piping sewn into the outer gusset. The white core and
    # red welting follow the same cut around the knuckles.
    outer = _ease(133,144,z)*_ease(3,-6,x)*_ease(28,22,y)*_ease(-63,-55,y)
    cord = x+25-.83*y+.002*y*y+.18*np.sin(.46*y)
    flange = outer*np.exp(-((cord+1.4)/1.3)**2)
    rgb *= (1-.32*flange)[:,None]
    # Cream lockstitch follows the turned edge from the cuff up to
    # the index seam. The stitch dives into the cloth at each puncture.
    phase = repeat(y+.24*x,2.31)
    strand = outer*line(cord+.17*phase,.81)
    rim = strand*(.66+.34*line(phase,.95))
    exposed = _ease(10,0,y)*_ease(-52,-32,y)
    ink((105,15,23),outer*line(cord,1.64)*.74)
    ink((196,34,39),rim)
    ink((209,201,190),rim*exposed)
    rgb *= (1+rim*(.14*grain+.09*np.cos(4.9*cord)))[:,None]
    tacks = outer*line(cord-1.48,.32)*line(phase,.72)
    ink((222,67,72),tacks)
    # Dark abrasion facing wraps the fingertips and index grip pad.
    facing=_ease(3,25,x)*_ease(132,108,z)
    # The suede is dyed before stitching. Keep the edge thread and the
    # printed silicone visible across the dark pad.
    facing *= 1 - .84*line(cut,1.65)
    facing *= 1 - .88*print_area*line(bar,1.25)
    ink((33,28,29),facing*(.88+.06*grain))
    # The finger side gathers on either side of a bending joint.
    # The tensioned centre of the knuckle stays smooth.
    flank = _ease(2,8,np.abs(across))*(1-base)
    dart = joint+.23*across+1.6*np.sin(.28*across)
    tuck = flank*(fold(dart+3.6)+.67*fold(dart+7.8)+.8*fold(hinge-3.7))
    strain = .5-.33*tuck-.23*pleat-.24*webfold-.19*pinch+.095*knuckle
    rgb *= (1-.17*tuck)[:,None]
    rgb *= (1 - .21*folds)[:, None]
    linear = ((rgb + 14.025) / 269.025) ** 2.4 * ao.clip(0, 1)[:, None]
    srgb = np.where(linear < .0031308, linear * 3294.6, 269.025 * linear ** (1 / 2.4) - 14.025)
    # Shared relief map for the two renderers. Red spans 0.8 mm,
    # green carries roughness and blue stores load-dependent folds. Keep the backing recessed
    # between the silicone bars and sink the seam under each stitch.
    silicone = print_area * line(bar, 1.14)
    thread = external * line(dash, .9) * line(stitch - .04, .28)
    binding = np.exp(-((cut + .55) / 1.03)**2)
    relief = (.40 + .074 * grain + .155 * knit * (1 - pad) + .47 * silicone
              + .37 * binding*(.38+.62*external) + .22*gathers + .26 * thread - .16 * line(cut - 1, .54)
              + .22 * lock + .16 * edge_roll - .24 * sink + .07 * knuckle
              - .33 * pleat - .25 * webfold)
    relief += .2*pucker+.19*rolled+.27*pinch
    relief += visible*(.26*line(seam+.6*chain,.72)-.17*line(seam+1.2,.54))
    relief += .18*rim-.24*flange
    relief += .21*tension - .32*folds
    rough = .87 - .095*tension - .16 * pad - .31 * silicone - .14 * binding + .04 * grain
    return np.rint(np.column_stack((srgb, relief * 255, rough * 255, strain * 255))).clip(0, 255).astype(np.uint8)


def texture(v, f, uv, params, size=1536):
    """Return an sRGB atlas. Row zero corresponds to texture v = 0."""
    atlas = _raster(v, f, uv, params, size)
    outside = atlas[:, :, -1] < 0
    if outside.all():
        raise ValueError("No glove triangles cover a texel")
    image = np.empty((size, size, 6), np.uint8)
    # Bound the number of simultaneous material samples on larger atlases.
    for i in range(0, size, 128):
        mask = ~outside[i:i + 128]
        image[i:i + 128][mask] = _shade(atlas[i:i + 128][mask])
    nearest = distance_transform_edt(outside, return_distances=False, return_indices=True)
    return np.split(image[tuple(nearest)], 2, axis=-1)
