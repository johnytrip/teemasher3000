"""The still images (step 18): the PNGs capture.mjs made, as WebP for the
page, in two cuts per scene: the whole 2:1 picture for wide screens and its
middle, 3:4, for phones (index.html picks one by the screen's shape).

Run: python3 scripts/stills/encode.py   (Pillow; see README, "The still images")
"""
import os
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "..", "public", "stills")
os.makedirs(OUT, exist_ok=True)

for scene in ("room", "casino", "tents"):
    im = Image.open(os.path.join(HERE, "png", f"{scene}.png")).convert("RGB")
    w, h = im.size
    tall_w = h * 3 // 4
    left = (w - tall_w) // 2
    cuts = {
        "wide": im,
        "tall": im.crop((left, 0, left + tall_w, h)),
    }
    for name, cut in cuts.items():
        path = os.path.join(OUT, f"{scene}-{name}.webp")
        cut.save(path, "WEBP", quality=62, method=6)
        print(path, cut.size, os.path.getsize(path) // 1024, "KB")
