"""Contact sheet of rendered pictures: python sheet.py <dir> <out.jpg> [cols] [cell px]"""
import sys, os
from PIL import Image, ImageDraw
d, out = sys.argv[1], sys.argv[2]; cols = int(sys.argv[3]) if len(sys.argv) > 3 else 5; cell = int(sys.argv[4]) if len(sys.argv) > 4 else 260
fs = sorted(f for f in os.listdir(d) if f.endswith('.png'))
rows = (len(fs) + cols - 1) // cols
sh = Image.new('RGB', (cols * cell, rows * (cell + 18)), (40, 42, 50)); dr = ImageDraw.Draw(sh)
for i, f in enumerate(fs):
    im = Image.open(os.path.join(d, f)).convert('RGBA'); im.thumbnail((cell, cell))
    x, y = (i % cols) * cell, (i // cols) * (cell + 18)
    bg = Image.new('RGBA', im.size, (60, 62, 72, 255)); bg.alpha_composite(im); sh.paste(bg.convert('RGB'), (x + (cell - im.width) // 2, y))
    dr.text((x + 4, y + cell + 2), f[:-4][:34], fill=(230, 230, 230))
sh.save(out, quality=85); print(out, len(fs))
