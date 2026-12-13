"""Builds the room's environment light map from the reference photo.

    python3 scripts/room/build_env.py

assets-src/room/reference.png (the mood photo) -> src/room/env.jpg

The photo goes round the character as an equirectangular panorama: the photo
itself on the half in front of the character's back (towards the back wall),
its mirror image on the half behind the camera, so the edges meet without a
seam. It is small and blurred: it only lights the scene (reflections and the
ambient colour); the room itself is built in 3D in src/room.js.
"""
import os

from PIL import Image, ImageFilter, ImageOps

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, "..", "..", "assets-src", "room", "reference.png")
OUT = os.path.join(HERE, "..", "..", "src", "room", "env.jpg")
HALF = 256  # each half is HALF x HALF; the panorama is 2*HALF x HALF


def main():
    photo = Image.open(SRC).convert("RGB").resize((HALF, HALF), Image.LANCZOS)
    pano = Image.new("RGB", (2 * HALF, HALF))
    pano.paste(photo, (0, 0))
    pano.paste(ImageOps.mirror(photo), (HALF, 0))
    pano = pano.filter(ImageFilter.GaussianBlur(2))
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    pano.save(OUT, quality=84, optimize=True, progressive=True)
    print(f"Wrote {os.path.normpath(OUT)} ({os.path.getsize(OUT)} bytes)")


if __name__ == "__main__":
    main()
