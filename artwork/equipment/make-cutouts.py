"""Extract photographed equipment using reviewed silhouettes.

Only alpha is edited. Hardware pixels, legends and case proportions are preserved.
Coordinates in cutouts.json are fractions of the original photograph dimensions.
"""

import json
from collections import deque
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent
OUT = ROOT / "cutouts"
OUT.mkdir(exist_ok=True)

for filename, specification in json.loads((ROOT / "cutouts.json").read_text()).items():
    options = specification if isinstance(specification, dict) else {}
    points = options.get("outline", specification)
    photo = Image.open(ROOT / options.get("source", filename)).convert("RGBA")
    width, height = photo.size
    alpha = Image.new("L", photo.size)
    ImageDraw.Draw(alpha).polygon(
        [(round(x * width), round(y * height)) for x, y in points], fill=255
    )
    # Subpixel edge softness, rather than the wide blur that retained backgrounds.
    alpha = alpha.filter(ImageFilter.MinFilter(7)).filter(
        ImageFilter.GaussianBlur(0.65)
    )
    if filename == "atari-xe-joystick.jpg":
        pixels = photo.load()
        opacity = alpha.load()
        for y in range(round(height * 0.15)):
            for x in range(width):
                if min(pixels[x, y][:3]) > 200:
                    opacity[x, y] = 0
    if options.get("removeWhite") or filename in {
        "atari-800.jpg",
        "atari-800xl.jpg",
        "atari-xe-joystick.jpg",
    }:
        # Remove the connected white studio background without touching enclosed
        # white key legends or highlights. Work at 1500px, above scene resolution.
        sample = photo.copy()
        sample.thumbnail((1500, 1500))
        w, h = sample.size
        pixels = sample.load()
        outside = bytearray(w * h)
        queue = deque()

        def add(x, y):
            i = y * w + x
            if not outside[i] and min(pixels[x, y][:3]) > 233:
                outside[i] = 1
                queue.append((x, y))

        for x in range(w):
            add(x, 0)
            add(x, h - 1)
        for y in range(h):
            add(0, y)
            add(w - 1, y)
        while queue:
            x, y = queue.popleft()
            if x:
                add(x - 1, y)
            if y:
                add(x, y - 1)
            if x + 1 < w:
                add(x + 1, y)
            if y + 1 < h:
                add(x, y + 1)
        clean = Image.new("L", (w, h))
        clean.putdata([0 if v else 255 for v in outside])
        clean = clean.resize(photo.size, Image.Resampling.BILINEAR)
        from PIL import ImageChops

        alpha = ImageChops.darker(alpha, clean)
    from PIL import ImageChops

    alpha = ImageChops.darker(alpha, photo.getchannel("A"))
    if "part" in options:
        # Complementary masks preserve the real cable/port connection between
        # parts from one photograph without inventing or repainting equipment.
        part = Image.new("L", photo.size)
        ImageDraw.Draw(part).polygon(
            [(round(x * width), round(y * height)) for x, y in options["part"]],
            fill=255,
        )
        if options.get("invert"):
            part = ImageChops.invert(part)
        alpha = ImageChops.darker(alpha, part)
    if "includeParts" in options:
        keep = Image.new("L", photo.size)
        for polygon in options["includeParts"]:
            ImageDraw.Draw(keep).polygon(
                [(round(x * width), round(y * height)) for x, y in polygon], fill=255
            )
        alpha = ImageChops.darker(alpha, keep)
    if "excludeParts" in options:
        for polygon in options["excludeParts"]:
            ImageDraw.Draw(alpha).polygon(
                [(round(x * width), round(y * height)) for x, y in polygon], fill=0
            )
    photo.putalpha(alpha)
    if options.get("trim", True):
        photo = photo.crop(alpha.getbbox())
    photo.save(OUT / (Path(filename).stem + ".png"))

for name in ["atari-130xe.png"]:
    photo = Image.open(ROOT / name).convert("RGBA")
    photo.crop(photo.getbbox()).save(OUT / name)
print("Wrote photographic cutouts from the source registry")
