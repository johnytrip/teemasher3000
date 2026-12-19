#!/usr/bin/env python3
"""
The arcade style's pixel art, for the web page.

build_pixel_ui_kit.py (next to this file) is the UI kit: its palette, its
drawing helpers and its pieces. This script takes the pieces the page uses,
adds a few more drawn the same way (a taller orange button, a price tag, a
plain panel that stretches cleanly, and so on), and writes them to src/ui/
at 3x: one kit pixel = 3 image pixels = 3 CSS pixels on the page, so they
stay sharp without any scaling.

Panels are used as CSS border-image (9-slice). SLICES below lists, for each,
the slice in kit pixels (top, right, bottom, left); the CSS uses 3x those.

Every scene uses the room's colours (ROOM below). It also writes
src/ui/kit.css, which names every piece and colour as a CSS variable
(--ui-chip, --k-ink, ...), so the page only ever says var(--ui-chip).

Setup:  pip3 install pillow numpy
Run:    python3 scripts/pixel-ui/build_ui.py
"""
import os
import sys

from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import build_pixel_ui_kit as kit  # noqa: E402

OUT = os.path.join(HERE, "..", "..", "src", "ui")
SCALE = 3

# The room's colours (src/room.js, after the mood photo), in place of the
# kit's blue: dark green for the frames, the window's mint for what is
# chosen, the floor's magenta for actions (the kit calls that one
# "orange"), and cream for text. src/style.css repeats them as --k-*.
ROOM = {
    "ink": "#03100a",
    "frame": "#7fe2ad",
    "frame_dk": "#2a6b4e",
    "panel": "#0d2219",
    "panel_lo": "#081812",
    "panel_hi": "#1a3b2d",
    "slot": "#0f3a35",          # the bench's teal leather
    "accent": "#3ddc8f",
    "accent_hi": "#bdffdc",
    "accent_dk": "#16895a",
    "orange": "#ff2f86",
    "orange_hi": "#ff9fca",
    "orange_dk": "#a3104f",
    "grey": "#4c6c5d",
    "grey_lt": "#a9c8b8",
    "ivory": "#f4eedb",
}

# The page's colour behind the stage (the room's darkest green).
BG = "#07100b"

# The page's colour names (style.css) and the palette keys they take.
CSS_COLOURS = {
    "ink": "ink", "frame-dk": "frame_dk", "panel-lo": "panel_lo", "on-hi": "accent_hi",
    "hot": "orange", "hot-hi": "orange_hi", "hot-dk": "orange_dk", "grey": "grey_lt", "cream": "ivory",
}


# ---------- extra pieces, in the kit's style ----------

def panel_plain():
    """panel_main without the edge studs, so its edges stretch cleanly."""
    W = H = 16
    im, d = kit.canvas(W, H)
    kit.stack(d, W - 1, H - 1, [(0, "ink"), (1, "frame"), (2, "ink"), (3, "panel")], c=3)
    d.line([(4, 4), (W - 5, 4)], fill=kit.rgba("panel_hi"))
    d.line([(4, H - 5), (W - 5, H - 5)], fill=kit.rgba("panel_lo"))
    return im


def chip(on):
    """A round slot for the strip's chips: the kit's slot, as a disc, 25 kit
    pixels across (75 CSS px). The picture sits in the middle 17. Lit (mint)
    when chosen."""
    import numpy as np
    n = 25
    R = n / 2
    im, d = kit.canvas(n, n)
    ring = "accent" if on else "frame_dk"
    for r, col in ((R, "ink"), (R - 1, ring), (R - 2, "ink"), (R - 3, "slot")):
        im.alpha_composite(kit.mask_img(kit.disc_mask(n, r), col))
    # a bevel inside the ring: light along the top, dark along the bottom
    ys, xs = np.mgrid[0:n, 0:n]
    dist = np.hypot(xs + 0.5 - n / 2, ys + 0.5 - n / 2)
    band = (dist <= R - 1) & (dist > R - 2)
    top, bottom = band & (ys < n / 2 - 3), band & (ys > n / 2 + 2)
    im.alpha_composite(kit.mask_img(top, "accent_hi" if on else "frame"))
    im.alpha_composite(kit.mask_img(bottom, "accent_dk" if on else "ink"))
    return im


def stud():
    im, d = kit.canvas(5, 5)
    kit.dia(d, 2, 2, 2, "frame")
    return im


def plate():
    """panel_text, small: a label plate."""
    W = H = 12
    im, d = kit.canvas(W, H)
    kit.stack(d, W - 1, H - 1, [(0, "ink"), (1, "frame"), (2, "ink"), (3, "panel")], c=2)
    d.line([(4, 4), (W - 5, 4)], fill=kit.rgba("panel_hi"))
    return im


def button(H, base="orange", hi="orange_hi", dk="orange_dk", ring=None):
    """button_orange at another height. ring: an outline colour (dark buttons)."""
    W = 40
    k = round(H * 2 / 3) // 2 + 1          # how far the pointed ends reach in
    mid = H // 2

    def hexagon(i):
        return [(k + i, i), (W - 1 - k - i, i), (W - 1 - i, mid), (W - 1 - k - i, H - 1 - i),
                (k + i, H - 1 - i), (i, mid)]
    im, d = kit.canvas(W, H)
    d.polygon(hexagon(0), fill=kit.rgba("ink"))
    if ring:
        d.polygon(hexagon(1), fill=kit.rgba(ring))
        d.polygon(hexagon(2), fill=kit.rgba(base))
    else:
        d.polygon(hexagon(1), fill=kit.rgba(base))
    d.line([(k + 2, 2 + (1 if ring else 0)), (W - 3 - k, 2 + (1 if ring else 0))], fill=kit.rgba(hi))
    d.line([(k + 2, H - 3 - (1 if ring else 0)), (W - 3 - k, H - 3 - (1 if ring else 0))], fill=kit.rgba(dk))
    return im, k + 2


def tag():
    """The price tag under a chip."""
    W, H = 12, 7
    im, d = kit.canvas(W, H)
    kit.stack(d, W - 1, H - 1, [(0, "ink"), (1, "orange")], c=1)
    d.line([(2, 1), (W - 3, 1)], fill=kit.rgba("orange_hi"))
    d.line([(2, H - 2), (W - 3, H - 2)], fill=kit.rgba("orange_dk"))
    return im


def choice(on):
    """A choice button (region, keep/gift, test switch): slot style, lit when on."""
    W = H = 12
    im, d = kit.canvas(W, H)
    if on:
        kit.stack(d, W - 1, H - 1, [(0, "ink"), (1, "accent_hi"), (2, "accent")], c=2)
        d.line([(3, H - 3), (W - 4, H - 3)], fill=kit.rgba("accent_dk"))
    else:
        kit.stack(d, W - 1, H - 1, [(0, "ink"), (1, "frame"), (2, "ink"), (3, "slot")], c=2)
        d.line([(4, 4), (W - 5, 4)], fill=kit.rgba("panel_hi"))
    return im


def choice_dark():
    """A quieter choice button beside the lit ones (the size chart's switch):
    the slot with a dim frame, so it doesn't pass for a size."""
    W = H = 12
    im, d = kit.canvas(W, H)
    kit.stack(d, W - 1, H - 1, [(0, "ink"), (1, "frame_dk"), (2, "ink"), (3, "panel_lo")], c=2)
    d.line([(4, 4), (W - 5, 4)], fill=kit.rgba("panel"))
    return im


def ticket():
    W = H = 16
    im, d = kit.canvas(W, H)
    kit.stack(d, W - 1, H - 1, [(0, "ink"), (1, "orange_hi"), (2, "orange")], c=3)
    d.line([(4, H - 4), (W - 5, H - 4)], fill=kit.rgba("orange_dk"))
    return im


def field():
    """A text field that stretches: field_pill's look."""
    W, H = 16, 13
    im, d = kit.canvas(W, H)
    kit.stack(d, W - 1, H - 1, [(0, "ink"), (1, "frame"), (2, "ink"), (3, "panel_lo")], c=2)
    d.line([(4, 3), (W - 5, 3)], fill=kit.rgba("ink"))
    return im


def ribbon(base, hi, dk):
    """tab_ribbon_active, in any colour."""
    W, H = 36, 11
    im, d = kit.canvas(W, H)
    d.polygon([(0, 0), (35, 0), (29, 5), (35, 10), (0, 10), (6, 5)], fill=kit.rgba(base))
    d.line([(2, 1), (33, 1)], fill=kit.rgba(hi))
    d.line([(2, 9), (33, 9)], fill=kit.rgba(dk))
    return im


def dot(kind):
    """The part marks at the strip's edge: idle, on (the kit's slider cap), done."""
    import numpy as np
    if kind == "idle":
        im, d = kit.canvas(7, 7)
        kit.dia(d, 3, 3, 2, "frame_dk")
        return im
    ys, xs = np.mgrid[0:7, 0:7]
    diamond = (np.abs(xs - 3) + np.abs(ys - 3)) <= 3
    if kind == "done":
        return kit.bevel(diamond, base="orange", hi="orange_hi", dk="orange_dk")
    return kit.bevel(diamond)


def track(W):
    im, d = kit.canvas(W, 7)
    kit.stack(d, W - 1, 6, [(0, "ink"), (1, "frame"), (2, "slot")], c=1)
    return im


def hazard_orange():
    """hazard_stripes in the button's colours: the hold fill."""
    W, H = 12, 16
    im, _ = kit.canvas(W, H)
    for y in range(H):
        for x in range(W):
            on = ((x + y // 2) // 3) % 2 == 0
            im.putpixel((x, y), kit.rgba("orange_hi" if on else "orange_dk"))
    return im


# The character's speech bubble: cream, framed in the colour of his mood,
# and its tail, pointing down (tail-*) or to the right (tail-*-side; the
# page mirrors it for the left). The tail's first two rows lie over the
# bubble's edge (its ring and outline), which opens it there.
MOODS = {"cool": "accent", "hyped": "orange", "amused": "orange_hi", "unsure": "grey_lt"}


def bubble(ring):
    W = H = 12
    im, d = kit.canvas(W, H)
    kit.stack(d, W - 1, H - 1, [(0, "ink"), (1, ring), (2, "ivory")], c=2)
    d.line([(3, H - 3), (W - 4, H - 3)], fill=kit.rgba("#ddd4bd"))   # a soft shade along the bottom
    return im


def bubble_news():
    """His bubble for news (a gift, credits, a full set): the same shape,
    with a thick magenta frame, two pixels, dark and light."""
    W = H = 12
    im, d = kit.canvas(W, H)
    kit.stack(d, W - 1, H - 1, [(0, "ink"), (1, "orange"), (2, "orange_hi"), (3, "ivory")], c=3)
    d.line([(4, H - 4), (W - 5, H - 4)], fill=kit.rgba("#ddd4bd"))
    return im


def sprite(rows, cols=None):
    cols = cols or ICON_COLOURS
    im, d = kit.canvas(len(rows[0]), len(rows))
    for y, row in enumerate(rows):
        for x, ch in enumerate(row):
            if ch in cols:
                d.point((x, y), fill=kit.rgba(cols[ch]))
    return im


# The "!" on a news bubble's corner.
NEWS_BADGE = [
    "..IIIII..",
    ".IMMMMMI.",
    "IMMMCMMMI",
    "IMMMCMMMI",
    "IMMMCMMMI",
    "IMMMMMMMI",
    "IMMMCMMMI",
    ".IMMMMMI.",
    "..IIIII..",
]

# Turning round (the review's Front / Back plate): a thick open circle,
# going clockwise, with an arrowhead at its end, at the top.
ROTATE_ICON = [
    "..PPP.M..",
    ".PM...MM.",
    "PM....MMM",
    "PM....MM.",
    "PM....M..",
    "PM.....MD",
    ".MM...MD.",
    "..MMMMD..",
    "...DDD...",
]


def burst(colour, hi):
    """A firework burst for a full set: four frames side by side, 17 kit
    pixels each: a flash, rays going out, sparks, the last sparks."""
    import math
    F = 17
    im, d = kit.canvas(F * 4, F)
    c = F // 2
    def put(f, x, y, col):
        x, y = round(x), round(y)
        if 0 <= x < F and 0 <= y < F:
            d.point((f * F + x, y), fill=kit.rgba(col))
    # 1: a flash
    for dx, dy in ((0, 0), (1, 0), (-1, 0), (0, 1), (0, -1)):
        put(0, c + dx, c + dy, "ivory")
    for dx, dy in ((2, 0), (-2, 0), (0, 2), (0, -2)):
        put(0, c + dx, c + dy, hi)
    # 2: eight rays
    for k in range(8):
        a = k * math.pi / 4
        for r in (2, 3, 4):
            put(1, c + r * math.cos(a), c + r * math.sin(a), hi if r < 4 else colour)
    put(1, c, c, "ivory")
    # 3: sparks further out, and eight more between
    for k in range(8):
        a = k * math.pi / 4
        for r in (5, 6):
            put(2, c + r * math.cos(a), c + r * math.sin(a), colour if r == 6 else hi)
        b = a + math.pi / 8
        put(2, c + 4 * math.cos(b), c + 4 * math.sin(b), colour)
    # 4: the last sparks, falling a little
    for k in range(8):
        a = k * math.pi / 4 + math.pi / 8
        put(3, c + 7 * math.cos(a), c + 7 * math.sin(a) + 1, colour)
    return im


def bubble_tail(ring):
    rows = ["RFFFFFFR", "IRFFFFRI", ".IRFFRI.", "..IRRI..", "...II..."]
    im, d = kit.canvas(8, len(rows))
    cols = {"R": ring, "F": "ivory", "I": "ink"}
    for y, row in enumerate(rows):
        for x, ch in enumerate(row):
            if ch in cols:
                d.point((x, y), fill=kit.rgba(cols[ch]))
    return im


# The Scene button (top right of the lobby): a round plate with a pictogram
# of the scene that is up, one image per scene. A disc of 19 kit pixels
# with a thick ring, like the chips; the pictogram sits in its middle 11.
SCENE_ICONS = {
    # the room: its window, lit green, over the magenta floor light
    "room": [
        "...........",
        ".CCCCCCCCC.",
        ".CHAACHAAC.",
        ".CAAKCAAKC.",
        ".CAKKCAKKC.",
        ".CCCCCCCCC.",
        ".CHAACHAAC.",
        ".CAAKCAAKC.",
        ".CAKKCAKKC.",
        ".CCCCCCCCC.",
        "..MMMMMMM..",
    ],
    # the casino: its neon 7
    "casino": [
        "...........",
        ".PPPPPPPPP.",
        ".MMMMMMMMMD",
        "..DDDDMMMD.",
        "......MMD..",
        ".....MMMD..",
        ".....MMD...",
        "....MMMD...",
        "....MMD....",
        "....MMD....",
        "...........",
    ],
    # tent city: a tent under a red sun
    "tents": [
        "...........",
        "........PP.",
        ".......PMMP",
        ".......PMMP",
        "........PP.",
        ".....H.....",
        "....HAK....",
        "...HAIKK...",
        "..HAAIKKK..",
        ".HAAIIIKKK.",
        ".MMMMMMMMM.",
    ],
}
# The Tutorial button beside it: the same plate with a question mark, on
# a one-pixel shadow (down and to the right) in a lighter grey.
def with_shadow(rows):
    def at(x, y):
        return 0 <= y < len(rows) and 0 <= x < len(rows[y]) and rows[y][x] == "C"
    return ["".join("C" if at(x, y) else "L" if at(x - 1, y - 1) else "."
                    for x in range(len(row))) for y, row in enumerate(rows)]


HELP_ICON = with_shadow([
    "...CCCCC...",
    "..CCCCCCC..",
    "..CC...CC..",
    "......CCC..",
    ".....CCC...",
    ".....CC....",
    ".....CC....",
    "...........",
    ".....CC....",
    ".....CC....",
    "...........",
])
ICON_COLOURS = {"C": "ivory", "L": "grey_lt", "H": "accent_hi", "A": "accent", "K": "accent_dk",
                "M": "orange", "P": "orange_hi", "D": "orange_dk", "I": "ink"}


def round_button(rows):
    import numpy as np
    n, o = 19, 4             # the disc, and where the pictogram starts
    im, d = kit.canvas(n, n)
    for r, col in ((9.5, "ink"), (8.5, "frame"), (6.5, "panel")):
        im.alpha_composite(kit.mask_img(kit.disc_mask(n, r), col))
    # the plate's bevel, round: light along the top of the ring, dark below
    ys, xs = np.mgrid[0:n, 0:n]
    dist = np.hypot(xs + 0.5 - n / 2, ys + 0.5 - n / 2)
    band = (dist <= 8.5) & (dist > 7.5)
    im.alpha_composite(kit.mask_img(band & (ys < n / 2 - 3), "accent_hi"))
    im.alpha_composite(kit.mask_img(band & (ys > n / 2 + 2), "frame_dk"))
    for y, row in enumerate(rows):
        for x, ch in enumerate(row):
            if ch in ICON_COLOURS:
                d.point((o + x, o + y), fill=kit.rgba(ICON_COLOURS[ch]))
    return im


# ---------- what the page uses ----------

def pieces():
    items = {
        "chip": chip(False),
        "chip-on": chip(True),
        "divider": kit.divider()[0],
        "knob": kit.knob()[0],
        "arrow-left": kit.arrow(True)[0],
        "arrow-right": kit.arrow(False)[0],
        "seg-on": kit.seg_tab(True)[0],
        "seg-off": kit.seg_tab(False)[0],
        "bar-track": kit.bar_track()[0],
        "bar-fill": kit.bar_fill()[0],
        "toggle-on": kit.toggle(True)[0],
        "toggle-off": kit.toggle(False)[0],
        "panel": panel_plain(),
        "stud": stud(),
        "plate": plate(),
        "tag": tag(),
        "choice": choice(False),
        "choice-on": choice(True),
        "choice-dark": choice_dark(),
        "ticket": ticket(),
        "field": field(),
        "ribbon": ribbon("accent", "accent_hi", "accent_dk"),
        "ribbon-orange": ribbon("orange", "orange_hi", "orange_dk"),
        "dot": dot("idle"),
        "dot-on": dot("on"),
        "dot-done": dot("done"),
        "track": track(32),
        "hazard": hazard_orange(),
    }
    for name, rows in SCENE_ICONS.items():
        items[f"scene-{name}"] = round_button(rows)
    items["help"] = round_button(HELP_ICON)
    items["bubble-news"] = bubble_news()
    items["tail-news"] = bubble_tail("orange")
    items["tail-news-side"] = bubble_tail("orange").rotate(90, expand=True)
    items["news-badge"] = sprite(NEWS_BADGE)
    items["rotate"] = sprite(ROTATE_ICON)
    items["burst-hot"] = burst("orange", "orange_hi")
    items["burst-mint"] = burst("accent", "accent_hi")
    items["burst-cream"] = burst("grey_lt", "ivory")
    for mood, ring in MOODS.items():
        items[f"bubble-{mood}"] = bubble(ring)
        items[f"tail-{mood}"] = bubble_tail(ring)
        items[f"tail-{mood}-side"] = bubble_tail(ring).rotate(90, expand=True)
    items["button"], _ = button(18)
    items["button-small"], _ = button(16)
    items["button-dark"], _ = button(16, base="slot", hi="panel_hi", dk="panel_lo", ring="frame")
    return items


def shade(hex_str):
    """The palette's ink as "r g b", for the page's see-through shadows."""
    h = hex_str.lstrip("#")
    return " ".join(str(int(h[i:i + 2], 16)) for i in (0, 2, 4))


def main():
    kit.PAL.update(ROOM)
    os.makedirs(OUT, exist_ok=True)
    for f in os.listdir(OUT):
        if f.endswith(".png"):
            os.remove(os.path.join(OUT, f))
    items = pieces()
    for name, im in items.items():
        im.resize((im.width * SCALE, im.height * SCALE), Image.NEAREST).save(
            os.path.join(OUT, name + ".png"), optimize=True)
    print(f"Wrote {len(items)} pieces to {os.path.normpath(OUT)}")
    lines = [f"  --k-{k}: {ROOM[v]};" for k, v in CSS_COLOURS.items()]
    lines.append(f"  --k-bg: {BG};")
    lines.append(f"  --k-shade: {shade(ROOM['ink'])};")
    lines += [f"  --ui-{n}: url(./{n}.png);" for n in sorted(items)]
    with open(os.path.join(OUT, "kit.css"), "w") as f:
        f.write("/* Written by scripts/pixel-ui/build_ui.py: don't edit. The UI kit's\n"
                "   pieces (--ui-*) and colours (--k-*): the room's, for every scene. */\n")
        f.write(":root {\n" + "\n".join(lines) + "\n}\n")
    for name in ("button", "button-small", "button-dark"):
        print(f"{name}: ends {button(pieces()[name].height)[1]} px")


if __name__ == "__main__":
    main()
