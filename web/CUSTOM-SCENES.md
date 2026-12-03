# Customize the photographic workstation

This guide is also the instruction file for an AI assistant editing the scenes. Use the same package data as the webpage; do not maintain separate AI-only maps or draw equipment with an image generator.

## Files and coordinate systems

- `web/scenes.json` selects a room and hardware package IDs for each scene. Its canvas is 1672 × 941. Optional `placements` entries override a role's default `[x, y, width, height]` in canvas pixels for a different room.
- `web/hardware/manifest.json` defines each hardware package once: its transparent photograph, source name, default placement and interaction geometry. Keys, control outlines, apertures and badges use coordinates normalized to that individual cutout, from 0 to 1.
- `web/hardware/*.webp` contains real equipment photographs with alpha. Each filename includes a content hash. The identical file and geometry are reused in every scene that selects that model.
- `web/backgrounds/` contains rooms without equipment. Replacing a room does not change any key or control map.
- `web/photo-scene.mjs` resolves package geometry into screen coordinates, decodes the next setup, and commits all its layers together. The floating keyboard/controller uses the same source photo and mapping as the main view. Press feedback is sampled directly from the hardware package.

The 12 computer scenes use 800/800XL/130XE, PAL/NTSC and TV/monitor variations. The two additional 5200 scenes are NTSC, use a console and controller, and have no computer keyboard or drive. The 5200's photographed four-port console uses its receiver's TV input, including when scanlines are off.

## Customize directly in the browser

Right-click the display, open **Settings → Room**, and choose a background photo. **Arrange equipment** opens drag/resize controls in the whole setup. Each item moves independently. Its screen, key targets, lights and controls travel with the same package geometry; the corner handle preserves the photograph's proportions. Arrow keys nudge the selected item; Shift makes a larger step.

Positions and sizes are saved per hardware package, so that model remains consistent across its scene variations. Small configuration values live in localStorage; the background photo is stored separately as a Blob in IndexedDB. These stores are scoped to this player path and browser profile. Nothing is uploaded. Export/import supplies a portable JSON backup with the photo included; restore-default controls clear local overrides. Browser storage can be cleared by the user/browser, so export a copy for safekeeping.

No emulator rebuild or developer tools are needed for any of this. Built-in and custom placements both pass through `resolveScene` in `photo-scene.mjs`; the editor adds placement overrides rather than maintaining a second geometry system.

## Change a room or add a variation

1. Supply an empty-room photograph or generated room plate. Keep equipment out of it. Record its size and path under `backgrounds` in `scenes.json`.
2. Point the intended scene at that background. Keep canonical package placements when the new room has the same desk geometry. For another camera/desk layout, record explicit scene placement overrides and verify perspective before publishing.
3. Reuse package IDs. Do not copy a computer, its image or its key map into a new per-scene definition. Adjusting a shared model must affect every occurrence of it.
4. Verify both the full setup and floating input view at normal size, receiver zoom, screen-only view and after resizing. Ensure changing the background leaves key positions and input unchanged.

## Replace or add equipment

Use a real source photograph with permission to redistribute it. Choose equipment of the appropriate production era, region and connections; the date the photograph was taken is irrelevant. Apple and Commodore displays are excluded from this collection. Preserve labels, case proportions and key legends. A mild angle is fine if the screen and control polygons compensate accurately.

The offline source registry is `artwork/equipment/scene-components.json`. Silhouettes live in `cutouts.json`, keyboard traces in `key-traces.json`, display geometry in `display-profiles.json`, other controls in `hardware-profiles.json`, and canonical positions in `hardware-placements.json`. Run:

```sh
python3 artwork/equipment/make-cutouts.py
python3 artwork/equipment/export-hardware.py
node tests/scene-packages.mjs
```

These are optional artwork preparation tools using Pillow; the normal emulator build consumes the checked-in packages directly. Do not independently edit generated registry geometry and its source trace. For manual package authoring, update the source registry too before the next export.

Give new packages a role (`display`, `computer`, `drive`, `joystick`, `console` or `controller`). A display owns its four `glassQuad` corners and dials. A computer owns its keys and badge; a controller owns its keys and action `bindings`. A drive owns its slot, power switch and lights. A console owns its badge, power switch and cartridge slot. Optional photographed cable layers have two attachment anchors and follow independently moved devices; they do not force equipment into a group. Adding another emulator family would also require core/input support; a photograph alone does not add emulation.

## Verification and attribution

Run `node tests/scene-packages.mjs`, `node tests/media.mjs`, `bash build.sh` and the browser checks in the GitHub Actions workflow. Test every visible key in both views, including host-key feedback, console keys, modifiers, joystick/fire controls and file loading. Check each photographed dial and switch against the image itself; a successful hit-target test is not proof of physical accuracy.

Keep photo credits, source URLs, licences and modifications in `artwork/equipment/README.md`. The build ships that document as `EQUIPMENT-CREDITS.md`. Sony and Barco images have noncommercial/share-alike terms separate from the GPL emulator code.

Dropping a photograph onto the running emulator does not install a room or package. File drops are for emulated media.
