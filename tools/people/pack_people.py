# python3 pack_people.py <bake_prefix> <textures/ppl_name>   bake_person.py's PNGs -> the game's webp (lossy colour,
# near-lossless data: the normal and the clothes coverages).
import sys
from PIL import Image
src, out = sys.argv[1], sys.argv[2]
Image.open(src + '_albedo.png').save(out + '.webp', 'WEBP', quality=88, method=6)
Image.open(src + '_normal.png').save(out + '_n.webp', 'WEBP', quality=92, method=6, exact=True)
