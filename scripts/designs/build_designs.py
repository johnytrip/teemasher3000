"""Builds the design layers the app loads from the artwork as delivered.

    python3 scripts/designs/build_designs.py

assets-src/designs/{upper,center,bottom}_graphic{1,2,3}.png
    -> src/designs/{n}-{part}.webp and src/designs/layers.json

Every piece arrives as its own A4 page (300 dpi, transparent around the art),
drawn in its place on the shared page: the picture in the middle, a line of
text arching over it, a line under it. So pieces from different designs line
up when they are simply stacked. This keeps that: each piece is cropped to
its own box and its place on the page is written to layers.json, in the
print's unit box (-1..1, y down): a square centred on the artwork, sized so
the widest artwork takes ART_WIDTH of it (the print's square wraps round
the chest; only about its middle two thirds face forward, so wider art runs
off onto the sides).

The print canvas is at most 2048 px with a 6 % border, so the unit box is
about 1800 px across in the order review: the pieces are scaled to that.
Resizing works on premultiplied colour, so the art's edges don't pick up
the colour hidden under the transparent page.

To keep the download small (all nine load at the start, for the strip's
thumbnails), black-and-white art is stored as 16 grey levels and 16 levels
of transparency, losslessly: about half a megabyte for all nine, with no
visible difference at print size. Art with colour keeps 32 levels a channel.
"""
import json
import os

import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, "..", "..", "assets-src", "designs")
OUT = os.path.join(HERE, "..", "..", "src", "designs")
PARTS = ("upper", "center", "bottom")
DESIGNS = (1, 2, 3)
UNIT_PX = 1800 / 2   # pixels per unit of the print's box
PAD = 4              # source pixels kept round each piece's box
ART_WIDTH = 1.36     # the widest artwork, in units of the box (2 = all of it)


def levels(a, n):
    step = 255 / (n - 1)
    return np.round(a / step) * step


def compact(im):
    """Fewer levels, so lossless WebP packs the art tightly."""
    a = np.asarray(im, dtype=np.float32)
    rgb, alpha = a[..., :3], levels(a[..., 3], 16)
    # Colour, if more than a speck of the solid art is clearly tinted (faint
    # edge pixels carry noise; scans have a few stray tinted dots).
    solid = a[..., 3] >= 128
    tinted = np.ptp(rgb[solid], axis=1) > 40 if solid.any() else np.zeros(0)
    mono = tinted.size == 0 or tinted.mean() < 0.001
    if mono:
        grey = levels(rgb @ np.array([0.299, 0.587, 0.114], dtype=np.float32), 16)
        rgb = np.repeat(grey[..., None], 3, axis=2)
    else:
        rgb = levels(rgb, 32)
    rgb[alpha == 0] = 0
    return Image.fromarray(np.dstack([rgb, alpha]).astype(np.uint8), "RGBA"), mono


def main():
    pages = {(n, p): Image.open(os.path.join(SRC, f"{p}_graphic{n}.png")).convert("RGBA")
             for n in DESIGNS for p in PARTS}
    W, H = next(iter(pages.values())).size
    boxes = {}
    for k, im in pages.items():
        assert im.size == (W, H), f"{k}: all pages must be the same size"
        x0, y0, x1, y1 = im.getchannel("A").getbbox()
        boxes[k] = (max(0, x0 - PAD), max(0, y0 - PAD), min(W, x1 + PAD), min(H, y1 + PAD))

    # The square: centred on all the artwork (across, on the page's middle,
    # as the artist placed it), the widest artwork ART_WIDTH of it.
    cx = W / 2
    cy = (min(b[1] for b in boxes.values()) + max(b[3] for b in boxes.values())) / 2
    reach = max(max(cx - b[0], b[2] - cx) for b in boxes.values())
    side = 2 * reach * 2 / ART_WIDTH
    half = side / 2
    scale = UNIT_PX * 2 / side

    os.makedirs(OUT, exist_ok=True)
    for f in os.listdir(OUT):
        if f.endswith(".webp"):
            os.remove(os.path.join(OUT, f))
    layers = {}
    for (n, p), im in pages.items():
        x0, y0, x1, y1 = boxes[(n, p)]
        piece = im.crop((x0, y0, x1, y1)).convert("RGBa")
        size = (max(1, round((x1 - x0) * scale)), max(1, round((y1 - y0) * scale)))
        piece, mono = compact(piece.resize(size, Image.LANCZOS).convert("RGBA"))
        name = f"{n}-{p}.webp"
        piece.save(os.path.join(OUT, name), lossless=True, quality=100, method=6)
        layers.setdefault(str(n), {})[p] = {
            "file": name,
            "rect": [round((x0 - cx) / half, 4), round((y0 - cy) / half, 4),
                     round((x1 - x0) / half, 4), round((y1 - y0) / half, 4)],
        }
        kb = os.path.getsize(os.path.join(OUT, name)) / 1024
        print(f"{name}: {size[0]}x{size[1]}, {'grey' if mono else 'colour'}, {kb:.0f} KB")
    with open(os.path.join(OUT, "layers.json"), "w") as fh:
        json.dump({"page": {"width": W, "height": H, "centerX": cx, "centerY": cy, "side": round(side)},
                   "designs": layers}, fh, indent=2)
        fh.write("\n")
    print(f"Wrote {len(pages)} layers to {os.path.normpath(OUT)}")


if __name__ == "__main__":
    main()
