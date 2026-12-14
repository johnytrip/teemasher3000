#!/usr/bin/env python3
"""
The gonzo logo for the suitcase: assets-src/brand/gonzo-logo.png is black
ink on white. This keeps the emblem only (its petals are separate blobs of
ink, split by the white lines; a stray partial letter at the right edge,
which stands apart from the emblem, goes), turns ink into alpha, and writes
src/props/gonzo-logo.webp (lossless): white with the ink as opacity, so the page can
print it in any colour.

Setup:  pip3 install pillow numpy scipy
Run:    python3 scripts/props/build_logo.py
"""
import os

import numpy as np
from PIL import Image
from scipy import ndimage

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, "..", "..", "assets-src", "brand", "gonzo-logo.png")
OUT = os.path.join(HERE, "..", "..", "src", "props", "gonzo-logo.webp")
SIZE = 256

im = np.asarray(Image.open(SRC).convert("L"), dtype=np.float32) / 255
ink = 1 - im                                       # 0 = paper, 1 = ink
# Blobs of ink; the emblem is the blobs near the biggest one's centre of mass.
labels, n = ndimage.label(ink > 0.5)
sizes = ndimage.sum(np.ones_like(ink), labels, range(1, n + 1))
centres = ndimage.center_of_mass(np.ones_like(ink), labels, range(1, n + 1))
big = int(np.argmax(sizes))
H, W = ink.shape
emblem = (ink > 0.5) & False
for i in range(n):
    near = np.hypot(centres[i][0] - H / 2, centres[i][1] - W / 2) < 0.42 * W
    if near and sizes[i] > 30:
        emblem |= labels == i + 1
keep = ndimage.binary_dilation(emblem, iterations=2)   # with its soft edge
alpha = np.where(keep, ink, 0)

ys, xs = np.nonzero(alpha > 0.02)
y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
side = max(y1 - y0, x1 - x0) + 8
cy, cx = (y0 + y1) // 2, (x0 + x1) // 2
canvas = np.zeros((side, side), np.float32)
sy, sx = cy - side // 2, cx - side // 2
for y in range(side):
    yy = sy + y
    if 0 <= yy < alpha.shape[0]:
        row = alpha[yy, max(sx, 0):sx + side]
        canvas[y, max(-sx, 0):max(-sx, 0) + len(row)] = row

a = Image.fromarray((canvas * 255).astype(np.uint8)).resize((SIZE, SIZE), Image.LANCZOS)
out = Image.new("RGBA", (SIZE, SIZE), (255, 255, 255, 0))
out.putalpha(a)
os.makedirs(os.path.dirname(OUT), exist_ok=True)
out.save(OUT, lossless=True, quality=100, method=6)
print(f"Wrote {os.path.normpath(OUT)} ({os.path.getsize(OUT)} bytes)")
