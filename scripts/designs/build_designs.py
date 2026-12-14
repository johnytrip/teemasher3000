"""Builds the shop's list of designs from the artwork as delivered.

    python3 scripts/designs/build_designs.py [--force]

Since step 17b the owner adds and changes designs on the upload page
(upload.html), which publishes to the same list, with picture files named
after their content (upper-1a2b3c4d5e.webp). This script builds the whole
list again from assets-src/designs only, so it would drop those: it stops
when the list has any, unless run with --force.

assets-src/designs/{upper,center,bottom}_graphic{n}.png
    -> public/designs/{n}-{part}.webp and public/designs/designs.json

A design is a number n: its pieces are the pages named ..._graphic{n}.png
that exist, one to three of them (a design may have only an upper and a
bottom, say). A slot takes at most three pieces (decision 71).

designs.json is the list the site reads (src/catalog.js describes it). This
writes each piece's file and place into it, and keeps what was written by
hand in the list already there: each design's name and artist, whether a
slot may be left empty ("blank", decision 75) and the start design. A new
design is called "Design n" until it is given a name.

Every piece arrives as its own A4 page (300 dpi, transparent around the art),
drawn in its place on the shared page: the picture in the middle, a line of
text arching over it, a line under it. So pieces from different designs line
up when they are simply stacked. This keeps that: each piece is cropped to
its own box and its place on the page is written to the list, in the
print's unit box (-1..1, y down): a square centred on the artwork, sized so
the widest artwork takes ART_WIDTH of it (the print's square wraps round
the chest; only about its middle two thirds face forward, so wider art runs
off onto the sides).

The print canvas is at most 2048 px with a 6 % border, so the unit box is
about 1800 px across in the order review: the pieces are scaled to that.
Resizing works on premultiplied colour, so the art's edges don't pick up
the colour hidden under the transparent page.

To keep the download small (all of them, up to nine, load at the start, for
the strip's thumbnails), black-and-white art is stored as 16 grey levels and 16 levels
of transparency, losslessly: about half a megabyte for all nine, with no
visible difference at print size. Art with colour keeps 32 levels a channel.
"""
import json
import os
import re
import sys

import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, "..", "..", "assets-src", "designs")
OUT = os.path.join(HERE, "..", "..", "public", "designs")
LIST = os.path.join(OUT, "designs.json")
PARTS = ("upper", "center", "bottom")
MAX_PER_SLOT = 3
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
    return Image.fromarray(np.dstack([rgb, alpha]).astype(np.uint8)), mono


def uploaded(old):
    """What the upload page put in the list: designs without a number, and
    pieces in files of their own. This script would drop them."""
    numbered = {d["id"]: d["n"] for d in old.get("designs", []) if "n" in d}
    found = [d.get("name") or d.get("id") for d in old.get("designs", []) if "n" not in d]
    for p in PARTS:
        for piece in old.get("slots", {}).get(p, {}).get("pieces", []):
            n = numbered.get(piece.get("design"))
            if n is None or piece.get("file") != f"{n}-{p}.webp":
                found.append(piece.get("file"))
    return found


def main():
    # What was written by hand (or on the upload page) in the list already there.
    old = {}
    if os.path.exists(LIST):
        with open(LIST) as fh:
            old = json.load(fh)
    added = uploaded(old)
    if added and "--force" not in sys.argv[1:]:
        sys.exit("The list has designs from the upload page ("
                 + ", ".join(str(a) for a in added[:4]) + (", …" if len(added) > 4 else "")
                 + "). This script rebuilds it from assets-src/designs only and would drop them."
                 " Change designs on the upload page, or run with --force to rebuild anyway.")

    pages = {}
    for f in sorted(os.listdir(SRC)):
        m = re.fullmatch(r"(upper|center|bottom)_graphic(\d+)\.png", f)
        if m:
            pages[(int(m[2]), m[1])] = Image.open(os.path.join(SRC, f)).convert("RGBA")
    assert pages, f"no artwork in {os.path.normpath(SRC)}"
    numbers = sorted({n for n, _ in pages})
    for p in PARTS:
        k = sum((n, p) in pages for n in numbers)
        assert k <= MAX_PER_SLOT, f"{p}: {k} pieces, at most {MAX_PER_SLOT}"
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

    known = {d["n"]: d for d in old.get("designs", []) if "n" in d}
    designs = []
    for n in numbers:
        d = known.get(n, {"id": f"design-{n}", "name": f"Design {n}", "artist": None})
        designs.append({"id": d["id"], "n": n, "name": d["name"], "artist": d.get("artist")})

    os.makedirs(OUT, exist_ok=True)
    for f in os.listdir(OUT):
        if f.endswith(".webp"):
            os.remove(os.path.join(OUT, f))
    slots = {}
    for p in PARTS:
        pieces = []
        for d in designs:
            n = d["n"]
            if (n, p) not in pages:
                continue
            x0, y0, x1, y1 = boxes[(n, p)]
            piece = pages[(n, p)].crop((x0, y0, x1, y1)).convert("RGBa")
            size = (max(1, round((x1 - x0) * scale)), max(1, round((y1 - y0) * scale)))
            piece, mono = compact(piece.resize(size, Image.LANCZOS).convert("RGBA"))
            name = f"{n}-{p}.webp"
            piece.save(os.path.join(OUT, name), lossless=True, quality=100, method=6)
            pieces.append({
                "design": d["id"],
                "file": name,
                "rect": [round((x0 - cx) / half, 4), round((y0 - cy) / half, 4),
                         round((x1 - x0) / half, 4), round((y1 - y0) / half, 4)],
            })
            kb = os.path.getsize(os.path.join(OUT, name)) / 1024
            print(f"{name}: {size[0]}x{size[1]}, {'grey' if mono else 'colour'}, {kb:.0f} KB")
        blank = bool(old.get("slots", {}).get(p, {}).get("blank", False))
        slots[p] = {"blank": blank, "pieces": pieces}
    ids = [d["id"] for d in designs]
    start = old.get("start") if old.get("start") in ids else ids[0]
    with open(LIST, "w") as fh:
        json.dump({"start": start, "designs": designs, "slots": slots,
                   "page": {"width": W, "height": H, "centerX": cx, "centerY": cy, "side": round(side)}},
                  fh, indent=2, ensure_ascii=False)
        fh.write("\n")
    print(f"Wrote {len(pages)} pieces of {len(designs)} designs to {os.path.normpath(LIST)}")


if __name__ == "__main__":
    main()
