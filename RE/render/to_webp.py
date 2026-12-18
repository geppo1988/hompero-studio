"""Renders -> app/img/<kind>/<key>.webp: cropped to the content (alpha), fitted in 560 x 460, webp q 82 with alpha.
    python to_webp.py fx out_fx      python to_webp.py amp <dir with <key>/<key>_hero.png>"""
import sys, os, glob
from PIL import Image
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
kind, src = sys.argv[1], sys.argv[2]
dst = os.path.join(ROOT, 'app', 'img', kind); os.makedirs(dst, exist_ok=True)
files = glob.glob(os.path.join(src, '*.png')) or glob.glob(os.path.join(src, '*', '*_hero.png'))
n = 0
for f in files:
    key = os.path.basename(f)[:-4].removesuffix('_hero')
    out = os.path.join(dst, key + '.webp')
    if os.path.exists(out) and os.path.getmtime(out) > os.path.getmtime(f): continue
    im = Image.open(f).convert('RGBA'); bb = im.getchannel('A').point(lambda a: 255 if a > 8 else 0).getbbox()
    if bb:
        pad = 12; im = im.crop((max(0, bb[0] - pad), max(0, bb[1] - pad), min(im.width, bb[2] + pad), min(im.height, bb[3] + pad)))
    im.thumbnail((560, 460), Image.LANCZOS)
    im.save(out, 'WEBP', quality=82, method=6); n += 1
print(n, 'written to', dst, sum(os.path.getsize(p) for p in glob.glob(os.path.join(dst, '*.webp'))) // 1024, 'KB in all')
