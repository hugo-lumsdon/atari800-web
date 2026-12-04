# Hardware scenes for Atari800 Web

Equipment and rooms are separate assets. The real source photographs, physical
faces, key tops and controls are calibrated once per model in
`artwork/separation/review.json` and `key-atlas.json`. Each of the twelve scenes
provides the placement of those faces in the original room composition.

Do not generate or paint replacement hardware, key legends or front panels.
Use a real, appropriately licensed photograph. Identify the precise model, era,
region, inputs and controls before adding it. Record author, original URL,
licence and any modifications. See `HARDWARE-PHOTOS.md`.

## Rebuild the browser assets

From the repository root, run:

```sh
go run tools/export-hardware.go
node artwork/separation/verify.mjs
bash build.sh
```

Only the artwork export needs Go. The checked-in browser photographs and JSON
are already exported; the normal emulator build needs no image-processing SDK.

## Geometry

Each source face has a source quadrilateral and a visible outline. A scene maps
that quadrilateral to a destination quadrilateral. Keyboard and control outlines
are measured on that same source face, so moving a device also moves its inputs.
Separate top, front and side photographs can describe different physical faces.

`web/hardware-geometry.mjs` is the common projection implementation for review
and runtime. `hardware-scene.mjs` composes independent device photos once per
layout change. Emulated frames do not redraw the photographic scenery. The
floating keyboard samples exactly the same resulting photo as the main scene.

A room-fill plate removes only the old equipment behind the new cutouts. It
must not alter visible walls, furniture, framing or the overall composition.

## Verify a change

Review the native-size scene and enlarged keyboard. Inspect every actual key,
including both Shift keys and all console keys. Ensure labels remain legible,
that only each top surface moves, and that clipping never moves a neighbour.
Check every visible display/drive control against the source photograph and,
where available, its operating manual. Do not invent an action for a socket.

Run the browser regressions, including real BASIC Break, ATR/XEX boot, joystick
input and all keys in the main and floating views. Visual review is essential:
passing a polygon test does not establish photographic accuracy.
