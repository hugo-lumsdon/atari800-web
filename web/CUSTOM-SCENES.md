# Give Atari800 your own room

Give your AI coding assistant this guide, a photograph you have permission to share, and the scene you want to replace. A scene includes the whole room, computer, receiver and drive. You can change one scene independently.

> Replace the background in the 130XE PAL TV scene with my photograph. Keep the emulator boot and input behaviour. Trace the visible screen, key faces, console switches, knobs, badge and disk slot. Verify both the whole-room and draggable keyboard views. Show me a screenshot and flag any control my photograph obscures.

## Choose the photograph

A sharp, nearly front-facing receiver and unobstructed keyboard work best. The screen overlay is rectangular. Strong perspective or a tilted screen requires perspective correction before measuring. Preserve the whole keyboard, including the space bar and console keys. For a background-only replacement, mask the hardware and keep its position, dimensions and crop identical. For a different TV, remap its glass, power switch and knobs.

## Replace and calibrate

1. In the **atari800-web** repository choose an existing file in `web/backgrounds/`. The filename is MODEL-STANDARD-DISPLAY.webp. Models are `800`, `800xl` and `130xe`; standards are `pal` and `ntsc`; display types are `tv` (scanlines on) and `monitor` (off). Keep the filename so existing settings select the replacement. Record the actual dimensions in `web/backgrounds/manifest.json`. Preserve its existing aspect ratio or update the ratio used by `receiver()` in `web/receiver.mjs`.
2. Measure in the final uncropped image. For a photograph W pixels wide and H pixels high, convert a photographed point (x,y) to (330×x/W, 305×y/H). Convert widths and heights using the same factors. The reference grid has independent horizontal and vertical scales.
3. Update only this scene's entry in `sceneMaps` in `web/scene-geometry.mjs`. In order, its fields are the glass, keyboard region, console switches, badge, drive slot and receiver control centres. The first five are [left, top, width, height]. Place the glass inside the illuminated aperture. Include knobs in the receiver zoom bounds and all key edges in the keyboard crop.
4. Update the matching scene in `web/controls.json`. Trace each key face and dial separately, clockwise around its visible edge. Use [name, [[x,y], …]] with at least three distinct, non-collinear points. Preserve the exact input names of the existing scene, including case. Example: ["Esc", [[98,218],[106,218],[105,225],[97,225]]]. These example coordinates are illustrative. Both keyboard views use the same outlines. Check that adjacent key polygons do not overlap.
5. Preserve the photo credit, image licence and any required attribution alongside the scene assets. Keep the original source photograph outside the shipped bundle unless distribution requires it.

## Position the framed portrait

Keep the frame out of the background image. The player overlays it in the full room. Pick clear wall, shelf or desk space away from the hardware and its clickable controls.

Update the scene's entry in `mounts` in [portraits.mjs](portraits.mjs). The five values are left, top, width, brightness and rotation in degrees. The portrait uses a separate 500-unit-wide grid. Multiply **all three** pixel measurements by 500 divided by the image width. For example, a 1672-pixel-wide image with the frame at (334, 167) and a width of 134 pixels gives approximately `[100, 50, 40, 1, 0]` under neutral lighting with no tilt.

For wider group photographs, include the subject in the group list in `display()` to keep everyone visible. To change a subject, add a separate WebP print to [portraits](portraits/), register its accessible name in `names`, update the model and region in `rooms`, and record its source in [portrait credits](portraits/README.txt). Both displays share the subject list. Keep the frame and glass separate.

## Verify before sharing

Run `node tests/portraits.mjs` against the local player on port 8080. Click through all prints, switch between TV and monitor, then reload. The chosen print should persist with browser storage enabled. Check that the frame disappears in both zoomed views.

Run the repository build with `bash build.sh` and use the local-server and browser-test steps in the existing GitHub Actions workflow. Select the target model, standard and scanline setting. Check the centre and edges of the screen in all three views. Open the floating keyboard and test ordinary keys, Space, modifiers and each model-specific console key. Check the photographed dials in both directions, standby, the logo credits and drive input. Test with the window resized. Confirm an untouched scene still loads. Publish through the repository's normal Pages workflow.

These are repository modifications. Dropping a photo on the running emulator does not install a scene.
