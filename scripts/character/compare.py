# Puts each render next to the same view of the sketch (system Python with
# Pillow):  python3 scripts/character/compare.py RENDERDIR OUT.png [overlay]
# The sketch is cropped round each figure's middle line, 700 px wide, so
# the renders from preview.py line up with it.
import os
import sys

from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
SKETCH = os.path.join(HERE, '../../assets-src/character/reference/sketch.jpg')
CENTRES = {'front': 372, 'side': 1045, 'back': 1616}
BG = (239, 237, 224, 255)

renders, out = sys.argv[1], sys.argv[2]
overlay = len(sys.argv) > 3 and sys.argv[3] == 'overlay'
sketch = Image.open(SKETCH).convert('RGBA')
tiles = []
for view, cx in CENTRES.items():
    path = os.path.join(renders, view + '.png')
    if not os.path.exists(path):
        continue
    crop = Image.new('RGBA', (700, 1333), BG)
    crop.paste(sketch.crop((cx - 350, 0, cx + 350, 1333)), (0, 0))
    r = Image.open(path).convert('RGBA')
    if overlay:
        ghost = crop.copy()
        r2 = r.copy()
        r2.putalpha(r.getchannel('A').point(lambda a: a * 0.55))
        ghost.alpha_composite(r2)
        tiles += [ghost]
    else:
        back = Image.new('RGBA', r.size, BG)
        back.alpha_composite(r)
        tiles += [crop, back]
    for y in (1192,):
        pass
w = sum(t.width for t in tiles)
sheet = Image.new('RGBA', (w, 1333), BG)
x = 0
d = ImageDraw.Draw(sheet)
for t in tiles:
    sheet.paste(t, (x, 0))
    x += t.width
for y in range(0, 1333, 100):
    d.line([(0, y), (w, y)], fill=(200, 120, 120, 90), width=1)
sheet = sheet.convert('RGB')
sheet.thumbnail((2400, 1333))
sheet.save(out)
print(out, sheet.size)
