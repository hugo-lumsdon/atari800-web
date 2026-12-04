# Atari800 Web

**[Launch the Atari800 emulator](https://hugo-lumsdon.github.io/atari800-web/)**

A browser Atari 800 / 800XL / 130XE, built from Atari800 source with the Altirra
replacement operating system. The computer and display start automatically.
Right-click the display for view options and settings. Click the drive slot to
open a local ATR or XEX, or drag one onto the setup. Click the Atari logo for
credits. Settings are remembered in this browser; emulated RAM is not persisted.

The twelve room arrangements retain their original composition. Equipment is
made from separate, shared real photographs: one keyboard/control calibration
per hardware model, projected with the photograph in every scene. The floating
keyboard uses the same photo and key tops as the main setup. Scanlines select a
television; disabling them selects a monitor. PAL and NTSC choose regional TV
models. See [photograph credits and period notes](web/HARDWARE-PHOTOS.md).

## Build

Run from the checkout with Bash, Docker and network access. Linux, macOS and
Windows with WSL2 use the same command:

```sh
bash build.sh
```

The script downloads and verifies the versioned Atari800 source archive and
compiles it using the pinned Emscripten image. Output is written to `dist/`.
Serve that directory over HTTP, for example:

```sh
busybox httpd -f -p 8080 -h dist
```

Open `http://localhost:8080/`. An empty drive starts BASIC. Machine options are
800 (48 KB), 800XL (64 KB) and 130XE (128 KB by default), with extended XE memory
profiles available. Arrow keys and Space can drive joystick port 1; keyboard
mode supports Atari cursor combinations. The photographed joystick also accepts
drag and fire input. The display settings expose measured and target frame
rates, PAL/NTSC, scanlines, volume and picture controls.

To ship a configured disk beside the generic player, set `web/player.json`:

```json
{ "machine": "xe", "video": "pal", "disk": "game-levels.atr" }
```

Copy the ATR beside the built player. No game-specific controls are hard-coded.

## Artwork and checks

Authoring calibrations live in `artwork/separation/`. To export changed artwork:

```sh
go run tools/export-hardware.go
node artwork/separation/verify.mjs
node tests/hardware-manifest.mjs
```

The normal emulator build uses the checked-in exported photos and JSON. It does
not need Go or an image-processing SDK. See [scene editing instructions](web/CUSTOM-SCENES.md).
Photographic composition runs only on layout changes, not on emulator frames.

GitHub Actions builds the same source, exercises every physical key in both
views, checks photographed controls and boots real ATR/XEX test media in
Chromium. Main-branch builds deploy to GitHub Pages and exercise the hosted site.
The publication gate requires visual review as well as input tests; geometry
checks alone cannot certify that equipment looks correct.

## Upgrades and releases

Edit `versions.env` to update Atari800, the official source SHA-256, or the pinned
Emscripten SDK. The archive is verified on each build. For an offline build with
the SDK cached, place the corresponding upstream tarball in `.cache/`.

A `v`-prefixed tag publishes the tested player, corresponding source and checksums.
Atari800 and this wrapper use GPL-2.0-or-later. Altirra firmware and the real
hardware photographs retain their own licences. Some photos are noncommercial
and share-alike; see [complete credits](web/HARDWARE-PHOTOS.md) rather than assuming
the code licence covers artwork.
