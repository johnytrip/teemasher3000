#!/usr/bin/env python3
"""
The second half of the UI export (README, "Exporting the UI"): the pixel kit's
pieces from src/ui/, sorted by kind and scaled to iPhone size (x3, nearest
neighbour, so one kit pixel = 9 image pixels), the loading stills as PNG, the
folder guide (README.txt next to this file) and an empty folder for mockups.
capture.cjs makes the rest.

Run:  python3 scripts/ui-export/kit.py [ui-export]
"""
import glob
import os
import shutil
import sys

from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, "..", "..")
SRC = os.path.join(ROOT, "src", "ui")
OUT = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else "ui-export")

def names(pattern):
    return [os.path.basename(f)[:-4] for f in glob.glob(os.path.join(SRC, pattern))]

GROUPS = {
    "buttons": ["button", "button-dark", "button-small", "choice", "choice-dark", "choice-on",
                "seg-on", "seg-off", "toggle-on", "toggle-off", "help",
                "scene-room", "scene-casino", "scene-tents"],
    "panels-and-frames": ["panel", "plate", "ribbon", "ribbon-orange", "field", "ticket", "tag"],
    "chips-and-marks": ["chip", "chip-on", "dot", "dot-on", "dot-done", "stud", "knob", "track"],
    "icons": ["arrow-left", "arrow-right", "rotate", "news-badge"],
    "speech-bubbles": names("bubble-*.png") + names("tail-*.png"),
    "loading-bar": ["bar-track", "bar-fill"],
    "fireworks": ["burst-hot", "burst-mint", "burst-cream"],
    "decoration": ["hazard", "divider"],
}

used = set()
for group, pieces in GROUPS.items():
    folder = os.path.join(OUT, "01-kit-pieces", group)
    os.makedirs(folder, exist_ok=True)
    for n in pieces:
        im = Image.open(os.path.join(SRC, n + ".png")).convert("RGBA")
        im.resize((im.width * 3, im.height * 3), Image.NEAREST).save(os.path.join(folder, n + ".png"))
        used.add(n)
left = sorted(set(names("*.png")) - used)
if left:
    # A new piece in the kit: add it to a group above.
    print("not sorted, add to GROUPS:", ", ".join(left))

stills = os.path.join(OUT, "06-backgrounds", "loading-stills")
os.makedirs(stills, exist_ok=True)
for f in glob.glob(os.path.join(ROOT, "public", "stills", "*.webp")):
    Image.open(f).save(os.path.join(stills, os.path.basename(f)[:-5] + ".png"))

os.makedirs(os.path.join(OUT, "07-my-mockups"), exist_ok=True)
shutil.copy(os.path.join(HERE, "README.txt"), os.path.join(OUT, "README.txt"))
print(f"{len(used)} kit pieces in {OUT}")
