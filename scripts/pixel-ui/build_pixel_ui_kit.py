#!/usr/bin/env python3
"""
Pixel-art game UI kit (blue sci-fi).

Every piece is drawn on a small pixel grid, then scaled up with hard edges,
so it stays crisp at any size. Three output folders:

  1x/       native pixel size. In your game engine, use nearest-neighbour
            filtering and scale these up.
  8x/       every art pixel becomes an 8x8 block. Use these to slice into
            a prototype.
  9slice/   panels cut into nine pieces at 8x. Stretch the middle and keep
            the corners.

Pieces that overlay each other (track + fill, slot + icon) share the same
canvas size, so place them at the same x/y.

Setup (Mac Terminal):   pip3 install pillow numpy
Run:                    python3 build_pixel_ui_kit.py
"""
import math
import os
import shutil

import numpy as np
from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "pixel_ui_kit")
EXPORT = 8  # 8x folder: each art pixel -> 8x8 screen pixels

PAL = {
    "ink": "#070d18",
    "frame": "#6cb6e2",
    "frame_dk": "#2e6891",
    "panel": "#1c2738",
    "panel_lo": "#141c2a",
    "panel_hi": "#2b3b53",
    "slot": "#233149",
    "accent": "#1fb4f1",
    "accent_hi": "#9ae3ff",
    "accent_dk": "#0b72aa",
    "orange": "#f4692c",
    "orange_hi": "#ffb27c",
    "orange_dk": "#a63f12",
    "grey": "#56697f",
    "grey_lt": "#b3c5d7",
    "ivory": "#eef9ff",
}
SWATCHES = {
    "orange": "#f4692c", "amber": "#f0a532", "green": "#4cb85c",
    "teal": "#2aa59b", "blue": "#1f8fd8", "indigo": "#5a5fd6",
    "purple": "#9450d0", "slate": "#7f96ae",
}


# ---------- colour + drawing helpers ----------

def rgba(key, alpha=255):
    """Accepts a PAL key or a raw #hex string."""
    h = PAL.get(key, key).lstrip("#")
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), alpha)


def lighten(hex_str, t):
    r, g, b = (int(hex_str.lstrip("#")[i:i + 2], 16) for i in (0, 2, 4))
    return "#%02x%02x%02x" % tuple(int(v + (255 - v) * t) for v in (r, g, b))


def canvas(w, h):
    im = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    return im, ImageDraw.Draw(im)


def cham(x0, y0, x1, y1, c):
    """Rectangle with corners cut diagonally by c pixels (inclusive coords)."""
    return [(x0 + c, y0), (x1 - c, y0), (x1, y0 + c), (x1, y1 - c),
            (x1 - c, y1), (x0 + c, y1), (x0, y1 - c), (x0, y0 + c)]


def stack(d, x1, y1, layers, c):
    """Nested chamfered rectangles, outermost first. layers = [(inset, colour)]."""
    for inset, col in layers:
        d.polygon(cham(inset, inset, x1 - inset, y1 - inset, max(c - inset, 0)),
                  fill=rgba(col))


def dia(d, cx, cy, r, col):
    d.polygon([(cx, cy - r), (cx + r, cy), (cx, cy + r), (cx - r, cy)], fill=rgba(col))


def bevel(mask, base="accent", hi="accent_hi", dk="accent_dk"):
    """Turn a boolean mask into a pixel shape: light top/left edge, dark bottom/right."""
    m = mask.astype(bool)
    p = np.pad(m, 1)
    up, left = p[:-2, 1:-1], p[1:-1, :-2]
    down, right = p[2:, 1:-1], p[1:-1, 2:]
    out = np.zeros(m.shape + (4,), dtype=np.uint8)
    out[m] = rgba(base)
    out[m & (~up | ~left)] = rgba(hi)
    out[m & (~down | ~right)] = rgba(dk)
    return Image.fromarray(out, "RGBA")


def mask_image(size, draw_fn):
    m = Image.new("L", size, 0)
    draw_fn(ImageDraw.Draw(m))
    return np.array(m) > 0


def mask_img(mask, col):
    arr = np.zeros(mask.shape + (4,), dtype=np.uint8)
    arr[mask] = rgba(col)
    return Image.fromarray(arr, "RGBA")


def disc_mask(n, radius):
    ys, xs = np.mgrid[0:n, 0:n]
    return np.hypot(xs + 0.5 - n / 2, ys + 0.5 - n / 2) <= radius


def darken(hex_str, f):
    r, g, b = (int(hex_str.lstrip("#")[i:i + 2], 16) for i in (0, 2, 4))
    return "#%02x%02x%02x" % tuple(int(v * (1 - f)) for v in (r, g, b))


# ---------- components (each returns (image, nine_slice_or_None)) ----------

def panel_main():
    W, H = 64, 96
    im, d = canvas(W, H)
    stack(d, W - 1, H - 1, [(0, "ink"), (1, "frame"), (2, "ink"), (3, "panel")], c=3)
    d.line([(4, 4), (W - 5, 4)], fill=rgba("panel_hi"))
    d.line([(4, H - 5), (W - 5, H - 5)], fill=rgba("panel_lo"))
    for cx, cy in [(W // 2, 3), (W // 2, H - 4), (3, H // 2), (W - 4, H // 2)]:
        dia(d, cx, cy, 2, "frame")
    return im, (4, 4)


def panel_text():
    W, H = 80, 20
    im, d = canvas(W, H)
    stack(d, W - 1, H - 1, [(0, "ink"), (1, "frame"), (2, "ink"), (3, "panel")], c=2)
    d.line([(4, 4), (W - 5, 4)], fill=rgba("panel_hi"))
    return im, (3, 3)


def header_banner():
    W, H = 96, 18
    im, d = canvas(W, H)
    d.polygon(cham(14, 3, W - 15, 14, 2), fill=rgba("panel"), outline=rgba("frame"))
    wing = [(15, 4), (4, 8), (0, 9), (4, 10), (15, 13)]
    d.polygon(wing, fill=rgba("panel"), outline=rgba("frame"))
    d.polygon([(W - 1 - x, y) for x, y in wing], fill=rgba("panel"), outline=rgba("frame"))
    d.line([(17, 5), (W - 18, 5)], fill=rgba("panel_hi"))
    dia(d, W // 2, 3, 2, "frame")
    dia(d, W // 2, 14, 2, "frame")
    return im, None


def divider():
    W, H = 64, 5
    im, d = canvas(W, H)
    d.line([(0, 2), (W - 1, 2)], fill=rgba("frame_dk"))
    dia(d, W // 2, 2, 2, "frame")
    dia(d, 2, 2, 1, "frame")
    dia(d, W - 3, 2, 1, "frame")
    return im, None


def ribbon(active):
    W, H = 36, 11
    im, d = canvas(W, H)
    pts = [(0, 0), (35, 0), (29, 5), (35, 10), (0, 10), (6, 5)]
    if active:
        d.polygon(pts, fill=rgba("accent"))
        d.line([(2, 1), (33, 1)], fill=rgba("accent_hi"))
        d.line([(2, 9), (33, 9)], fill=rgba("accent_dk"))
    else:
        d.polygon(pts, fill=rgba("slot"), outline=rgba("frame"))
    return im, None


def slot(selected=False):
    W, H = 20, 20
    im, d = canvas(W, H)
    ring = "accent" if selected else "frame"
    stack(d, W - 1, H - 1, [(0, "ink"), (1, ring), (2, "ink"), (3, "slot")], c=2)
    d.line([(4, 4), (15, 4)], fill=rgba("accent_dk" if selected else "panel_hi"))
    d.line([(4, 15), (15, 15)], fill=rgba("panel_lo"))
    return im, None


def frame_square():
    W, H = 20, 20
    im, d = canvas(W, H)
    stack(d, W - 1, H - 1, [(0, "ink"), (1, "frame"), (2, "ink"), (3, "slot")], c=2)
    x0, y0, x1, y1 = 5, 5, W - 6, H - 6
    a = "accent"
    d.line([(x0, y0 + 3), (x0, y0), (x0 + 3, y0)], fill=rgba(a))
    d.line([(x1 - 3, y0), (x1, y0), (x1, y0 + 3)], fill=rgba(a))
    d.line([(x0, y1 - 3), (x0, y1), (x0 + 3, y1)], fill=rgba(a))
    d.line([(x1 - 3, y1), (x1, y1), (x1, y1 - 3)], fill=rgba(a))
    return im, None


def swatch(hex_str):
    im, _ = canvas(12, 12)
    im.alpha_composite(mask_img(disc_mask(12, 5.7), "ink"))
    im.alpha_composite(bevel(disc_mask(12, 4.7), base=hex_str,
                             hi=lighten(hex_str, 0.45), dk=darken(hex_str, 0.3)))
    return im, None


def slider_track():
    W, H = 60, 7
    im, d = canvas(W, H)
    stack(d, W - 1, H - 1, [(0, "ink"), (1, "frame"), (2, "slot")], c=1)
    return im, None


def slider_fill():
    W, H = 60, 7
    im, d = canvas(W, H)
    d.rectangle([2, 2, W - 3, 4], fill=rgba("accent"))
    d.line([(2, 2), (W - 3, 2)], fill=rgba("accent_hi"))
    d.line([(2, 4), (W - 3, 4)], fill=rgba("accent_dk"))
    return im, None


def knob():
    im, _ = canvas(8, 8)
    im.alpha_composite(mask_img(disc_mask(8, 3.9), "ink"))
    im.alpha_composite(bevel(disc_mask(8, 2.9)))
    return im, None


def cap():
    ys, xs = np.mgrid[0:7, 0:7]
    diamond = (np.abs(xs - 3) + np.abs(ys - 3)) <= 3
    return bevel(diamond), None


def vtrack():
    im, d = canvas(3, 40)
    d.rectangle([0, 0, 2, 39], fill=rgba("ink"))
    d.rectangle([1, 0, 1, 39], fill=rgba("frame"))
    return im, None


def arrow(left=True):
    im, d = canvas(7, 9)
    pts = [(6, 0), (0, 4), (6, 8)] if left else [(0, 0), (6, 4), (0, 8)]
    d.polygon(pts, fill=rgba("orange"))
    hl = [(4, 2), (2, 4)] if left else [(2, 2), (4, 4)]
    d.line(hl, fill=rgba("orange_hi"))
    return im, None


def field():
    W, H = 26, 9
    im, d = canvas(W, H)
    stack(d, W - 1, H - 1, [(0, "ink"), (1, "frame"), (2, "ink"), (3, "panel_lo")], c=2)
    d.line([(4, 3), (W - 5, 3)], fill=rgba("ink"))
    d.line([(4, 5), (W - 5, 5)], fill=rgba("panel_hi"))
    return im, None


def check(on=True):
    im, d = canvas(14, 14)
    ring = "accent" if on else "grey"
    stack(d, 13, 13, [(0, "ink"), (1, ring), (2, "ink"), (3, "slot")], c=2)
    if on:
        d.line([(3, 7), (5, 9), (10, 4)], fill=rgba("accent"), width=2)
    else:
        d.line([(4, 4), (9, 9)], fill=rgba("grey_lt"), width=2)
        d.line([(9, 4), (4, 9)], fill=rgba("grey_lt"), width=2)
    return im, None


def seg_tab(on=True):
    im, d = canvas(22, 9)
    pts = [(2, 0), (19, 0), (21, 2), (21, 8), (0, 8), (0, 2)]
    if on:
        d.polygon(pts, fill=rgba("accent"))
        d.line([(3, 1), (18, 1)], fill=rgba("accent_hi"))
    else:
        d.polygon(pts, fill=rgba("slot"))
        d.line([(3, 1), (18, 1)], fill=rgba("panel_hi"))
    return im, None


def icon_slot():
    im, d = canvas(14, 14)
    stack(d, 13, 13, [(0, "ink"), (1, "accent"), (2, "ink"), (3, "slot")], c=2)
    return im, None


def heart_mask(n=14, s=3.8):
    ys, xs = np.mgrid[0:n, 0:n]
    X = (xs + 0.5 - n / 2) / s
    Y = (n / 2 - (ys + 0.5)) / s + 0.05
    return ((X ** 2 + Y ** 2 - 1) ** 3 - X ** 2 * Y ** 3) <= 0


HEART_ROWS = [
    ".XX.XX.",
    "XXXXXXX",
    "XXXXXXX",
    ".XXXXX.",
    "..XXX..",
    "...X...",
]


def icon_heart():
    m = np.zeros((14, 14), dtype=bool)
    for j, row in enumerate(HEART_ROWS):
        for i, ch in enumerate(row):
            if ch == "X":
                m[4 + j, 3 + i] = True
    return bevel(m), None


def icon_shield():
    m = mask_image((14, 14), lambda d: d.polygon(
        [(3, 3), (10, 3), (10, 7), (8, 10), (7, 11), (5, 10), (3, 7)], fill=255))
    return bevel(m), None


def icon_sword():
    def draw(d):
        d.line([(10, 3), (4, 9)], fill=255, width=2)
        d.line([(2, 7), (6, 11)], fill=255, width=2)
        d.line([(4, 9), (2, 11)], fill=255, width=2)
    return bevel(mask_image((14, 14), draw)), None


def icon_burst():
    pts = []
    for i in range(16):
        r = 5.2 if i % 2 == 0 else 2.2
        a = -math.pi / 2 + i * math.pi / 8
        pts.append((7 + r * math.cos(a), 7 + r * math.sin(a)))
    m = mask_image((14, 14), lambda d: d.polygon(pts, fill=255))
    return bevel(m), None


def icon_target():
    ys, xs = np.mgrid[0:14, 0:14]
    dist = np.hypot(xs + 0.5 - 7, ys + 0.5 - 7)
    m = ((dist <= 5.2) & (dist >= 3.6)) | (dist <= 1.5)
    return bevel(m), None


def bar_track():
    W, H = 42, 9
    im, d = canvas(W, H)
    stack(d, W - 1, H - 1, [(0, "ink"), (1, "frame"), (2, "slot")], c=1)
    return im, None


def bar_fill():
    W, H = 42, 9
    im, d = canvas(W, H)
    d.rectangle([2, 2, W - 3, 6], fill=rgba("accent"))
    d.line([(2, 2), (W - 3, 2)], fill=rgba("accent_hi"))
    d.line([(2, 6), (W - 3, 6)], fill=rgba("accent_dk"))
    return im, None


def progress_frame():
    W, H = 46, 9
    im, d = canvas(W, H)
    d.polygon([(5, 0), (W - 6, 0), (W - 1, 4), (W - 6, 8), (5, 8), (0, 4)], fill=rgba("frame"))
    d.polygon([(5, 1), (W - 6, 1), (W - 2, 4), (W - 6, 7), (5, 7), (1, 4)], fill=rgba("panel"))
    return im, None


def progress_fill():
    W, H = 46, 9
    im, d = canvas(W, H)
    d.polygon([(5, 2), (W - 6, 2), (W - 3, 4), (W - 6, 6), (5, 6), (2, 4)], fill=rgba("accent"))
    d.line([(5, 2), (W - 6, 2)], fill=rgba("accent_hi"))
    return im, None


def toggle(on=True):
    W, H = 18, 9
    im, d = canvas(W, H)
    d.rounded_rectangle((0, 0, W - 1, H - 1), radius=4, fill=rgba("ink"))
    if on:
        d.rounded_rectangle((1, 1, W - 2, H - 2), radius=3, fill=rgba("accent"))
        d.ellipse((10, 2, 15, 6), fill=rgba("ivory"))
    else:
        d.rounded_rectangle((1, 1, W - 2, H - 2), radius=3, fill=rgba("slot"))
        d.ellipse((2, 2, 6, 6), fill=rgba("grey_lt"))
    return im, None


def button_orange():
    W, H = 40, 12
    im, d = canvas(W, H)
    outer = [(4, 0), (W - 5, 0), (W - 1, H // 2), (W - 5, H - 1), (4, H - 1), (0, H // 2)]
    inner = [(5, 1), (W - 6, 1), (W - 2, H // 2), (W - 6, H - 2), (5, H - 2), (1, H // 2)]
    d.polygon(outer, fill=rgba("ink"))
    d.polygon(inner, fill=rgba("orange"))
    d.line([(5, 2), (W - 6, 2)], fill=rgba("orange_hi"))
    d.line([(5, H - 3), (W - 6, H - 3)], fill=rgba("orange_dk"))
    return im, None


def hazard():
    W, H = 40, 8
    im, d = canvas(W, H)
    for y in range(H):
        for x in range(W):
            if ((x + y // 2) // 3) % 2 == 0:
                im.putpixel((x, y), rgba("accent"))
    return im, None


# ---------- build + export ----------

def components():
    items = []
    add = lambda name, img_nine: items.append((name, *img_nine))

    add("panel_main_frame", panel_main())
    add("panel_text_frame", panel_text())
    add("header_banner", header_banner())
    add("divider_ornate", divider())
    add("tab_ribbon_active", ribbon(True))
    add("tab_ribbon_idle", ribbon(False))
    add("slot_default", slot(False))
    add("slot_selected", slot(True))
    add("frame_square", frame_square())
    for n, c in SWATCHES.items():
        add(f"swatch_{n}", swatch(c))
    add("slider_track_bg", slider_track())
    add("slider_track_fill", slider_fill())
    add("slider_knob", knob())
    add("slider_cap", cap())
    add("slider_vertical_track", vtrack())
    add("arrow_left_orange", arrow(True))
    add("arrow_right_orange", arrow(False))
    add("field_pill", field())
    add("check_on", check(True))
    add("check_off", check(False))
    add("tab_seg_on", seg_tab(True))
    add("tab_seg_off", seg_tab(False))
    add("icon_slot", icon_slot())
    add("icon_heart", icon_heart())
    add("icon_shield", icon_shield())
    add("icon_sword", icon_sword())
    add("icon_burst", icon_burst())
    add("icon_target", icon_target())
    add("bar_track", bar_track())
    add("bar_fill", bar_fill())
    add("progress_frame", progress_frame())
    add("progress_fill", progress_fill())
    add("toggle_on", toggle(True))
    add("toggle_off", toggle(False))
    add("button_orange", button_orange())
    add("hazard_stripes", hazard())
    return items


def fit(im, box):
    """Integer nearest-neighbour fit for the preview (keeps pixels crisp)."""
    k = min(box[0] / im.width, box[1] / im.height)
    k = int(k) if k >= 1 else k
    return im.resize((max(1, round(im.width * k)), max(1, round(im.height * k))), Image.NEAREST)


def make_preview(items, path_out):
    cols, cw, ch = 6, 300, 250
    box = (270, 170)
    rows = math.ceil(len(items) / cols)
    bg = rgba("#141d2b")[:3]
    sheet = Image.new("RGB", (cols * cw, rows * ch), bg)
    d = ImageDraw.Draw(sheet)
    try:
        font = ImageFont_default(18)
    except Exception:
        font = None
    for i, (name, png8) in enumerate(items):
        im = fit(png8, box)
        col, row = i % cols, i // cols
        x = col * cw + (cw - im.width) // 2
        y = row * ch + 40 + (box[1] - im.height) // 2
        sheet.paste(im, (x, y), im)
        d.text((col * cw + 10, row * ch + 8), name, fill=(170, 190, 210), font=font)
    sheet.save(path_out)


def ImageFont_default(size):
    from PIL import ImageFont
    return ImageFont.load_default(size=size)


def main():
    if os.path.exists(OUT):
        shutil.rmtree(OUT)
    for sub in ("1x", "8x", "9slice"):
        os.makedirs(os.path.join(OUT, sub))

    previews = []
    for name, img, nine in components():
        img.save(os.path.join(OUT, "1x", name + ".png"))
        big = img.resize((img.width * EXPORT, img.height * EXPORT), Image.NEAREST)
        big.save(os.path.join(OUT, "8x", name + ".png"))
        previews.append((name, big))

        if nine:
            cx, cy = nine[0] * EXPORT, nine[1] * EXPORT
            W8, H8 = big.size
            d = os.path.join(OUT, "9slice", name)
            os.makedirs(d)
            boxes = {
                "tl": (0, 0, cx, cy), "t": (cx, 0, W8 - cx, cy), "tr": (W8 - cx, 0, W8, cy),
                "l": (0, cy, cx, H8 - cy), "c": (cx, cy, W8 - cx, H8 - cy),
                "r": (W8 - cx, cy, W8, H8 - cy),
                "bl": (0, H8 - cy, cx, H8), "b": (cx, H8 - cy, W8 - cx, H8),
                "br": (W8 - cx, H8 - cy, W8, H8),
            }
            for key, box in boxes.items():
                big.crop(box).save(os.path.join(d, key + ".png"))

    make_preview(previews, os.path.join(OUT, "preview.png"))
    print(f"Wrote {len(previews)} pixel assets to {OUT}")


if __name__ == "__main__":
    main()
