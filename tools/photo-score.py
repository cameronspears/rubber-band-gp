# Photo score: how often CLIP ViT-L/14 (trained on 400 million real photos) takes a shot for a photograph rather than
# a video game, the way the README's "Judged against photos" scores were made.
#
#   python3 tools/photo-score.py <dir> [<dir> ...]       each dir holds PNGs (any depth); needs torch + open_clip_torch
#
# Each image is judged on five pairs of descriptions; its score is the mean probability CLIP gives the photo side.
# With two dirs that hold the same file names, it also prints the paired difference per shot and overall.
import sys, pathlib, torch, open_clip
from PIL import Image
PAIRS = [("a photograph of a motor racing circuit", "a video game screenshot of a motor racing circuit"),
         ("a photo of a formula one car on a race track", "a 3D render of a formula one car in a racing game"),
         ("a real photo taken with a camera", "a computer generated image"),
         ("a press photograph from a grand prix", "a screenshot from a racing video game"),
         ("a photo of a racing car in sunlight", "a CGI racing car")]
model, _, pre = open_clip.create_model_and_transforms('ViT-L-14', pretrained='openai'); model.eval()
tok = open_clip.get_tokenizer('ViT-L-14')
with torch.no_grad():
    T = model.encode_text(tok([t for p in PAIRS for t in p])); T = T / T.norm(dim=-1, keepdim=True)
def score(path):
    with torch.no_grad():
        I = model.encode_image(pre(Image.open(path).convert('RGB')).unsqueeze(0)); I = I / I.norm(dim=-1, keepdim=True)
        l = (100 * I @ T.T).view(len(PAIRS), 2)
        return l.softmax(-1)[:, 0].mean().item()
runs = []
for d in sys.argv[1:]:
    files = sorted(pathlib.Path(d).rglob('*.png'))
    r = {str(f.relative_to(d)): score(f) for f in files}; runs.append(r)
    print(f"\n{d}")
    for k, v in r.items(): print(f"  {k:28s} {100 * v:5.1f}%")
    print(f"  {'mean':28s} {100 * sum(r.values()) / len(r):5.1f}%")
if len(runs) == 2:
    keys = [k for k in runs[0] if k in runs[1]]; dl = [runs[1][k] - runs[0][k] for k in keys]
    print(f"\nPaired change over {len(keys)} shots: {100 * sum(dl) / len(dl):+.1f} points, better on {sum(x > 0 for x in dl)} of {len(dl)}")
