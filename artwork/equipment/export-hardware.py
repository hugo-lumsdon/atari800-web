"""Export reusable photographic layers and model-local interaction geometry.

This is an offline artwork tool. The normal emulator build copies the checked-in
assets and JSON; it requires neither Pillow nor Python to prepare scenes.
"""

import hashlib
import json
from io import BytesIO
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent
WEB = ROOT.parents[1] / "web"


def read(name):
    return json.loads((ROOT / name).read_text())


def write(path, value):
    path.write_text(json.dumps(value, indent=2) + "\n")


def export_photo(source, destination, stem, maximum=1600):
    """Preserve proportions and alpha, with content-addressed browser caching."""
    photo = Image.open(source).convert("RGBA")
    photo.thumbnail((maximum, maximum), Image.Resampling.LANCZOS)
    destination.mkdir(parents=True, exist_ok=True)
    encoded = BytesIO()
    photo.save(encoded, format="WEBP", quality=95, method=6)
    payload = encoded.getvalue()
    digest = hashlib.sha256(payload).hexdigest()[:16]
    final = destination / (stem + "-" + digest + ".webp")
    final.write_bytes(payload)
    return final.relative_to(WEB).as_posix(), list(photo.size)


def keyboard_geometry(trace):
    """Expand photographed rows once per model, never once per scene."""
    width, height = trace["referenceSize"]

    def normalize(point):
        return [point[0] / width, point[1] / height]

    def lerp(a, b, fraction):
        return [a[i] + (b[i] - a[i]) * fraction for i in range(2)]

    keys = []
    for row in trace["rows"]:
        labels = row["keys"].split()
        assert len(labels) == len(row["widths"])
        total = sum(row["widths"])
        cursor = 0
        a, b, c, d = row["quad"]
        for name, span in zip(labels, row["widths"]):
            start, end = (cursor + 0.05) / total, (cursor + span - 0.05) / total
            points = [
                lerp(a, b, start),
                lerp(a, b, end),
                lerp(d, c, end),
                lerp(d, c, start),
            ]
            keys.append([name, [normalize(point) for point in points]])
            cursor += span
    keys.extend(
        [name, [normalize(point) for point in points]]
        for name, points in trace["console"]
    )
    return keys


def main():
    plan = read("scene-components.json")
    placements = read("hardware-placements.json")
    profiles = read("hardware-profiles.json")
    displays = read("display-profiles.json")
    traces = read("key-traces.json")["models"]
    cutouts = read("cutouts.json")
    packages, scenes = {}, {}

    for scene_id, scene in plan["scenes"].items():
        model = plan["models"][scene["model"]]
        sources = {"display": scene["display"], **model}
        components = {}
        for role, filename in sources.items():
            package_id = Path(filename).stem
            components[role] = package_id
            if package_id in packages:
                continue
            profile = profiles.get(filename, {})
            image, size = export_photo(
                ROOT / "cutouts" / (package_id + ".png"),
                WEB / "hardware",
                package_id,
                maximum=profile.get("maxPixels", 1600),
            )
            package = {
                "role": role,
                "image": image,
                "imageSize": size,
                "placement": placements[filename],
                "source": (
                    cutouts[filename].get("source", filename)
                    if isinstance(cutouts.get(filename), dict)
                    else filename
                ),
                **profile,
            }
            if role == "computer":
                package["keys"] = keyboard_geometry(traces[scene["model"]])
            elif role == "display":
                package.update(displays[filename])
            packages[package_id] = package
        scenes[scene_id] = {
            "background": "desk",
            "components": components,
            "signalInput": scene.get(
                "signalInput",
                "input-tv" if scene["displayType"] == "tv" else "input-line",
            ),
        }

    background, size = export_photo(
        ROOT / "room/desk.png",
        WEB / "backgrounds",
        "desk",
        maximum=1672,
    )
    write(WEB / "hardware/manifest.json", {"version": 1, "packages": packages})
    write(
        WEB / "scenes.json",
        {
            "version": 1,
            "canvas": plan["canvas"],
            "backgrounds": {"desk": {"image": background, "imageSize": size}},
            "scenes": scenes,
        },
    )
    used = {package["image"] for package in packages.values()}
    for old in (WEB / "hardware").glob("*.webp"):
        if old.relative_to(WEB).as_posix() not in used:
            old.unlink()
    print(f"Exported {len(packages)} hardware packages shared by {len(scenes)} scenes.")


if __name__ == "__main__":
    main()
