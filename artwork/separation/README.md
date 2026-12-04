# Preserve the original scene composition

This is an unpublished replacement for the rejected photographic collage. The
deployed player remains unchanged until **all twelve** scenes pass review.

The references are the twelve `web/backgrounds/*.webp` files at commit
`9514ef0a2a703f931b281220be8f318eb9425f0b`. A scene's room, framing, device
positions, device footprints and camera angles are acceptance constraints, not
an invitation to design another room.

## Representation

* Room fills repair only space hidden by equipment. The original image remains
  the source for all other background pixels.
* A hardware package owns the real source photograph, source outline, physical
  faces, keyboard/keycap outlines, console keys and identified controls.
* Each scene supplies a projection of those faces onto the original device
  landmarks. Top and front faces have separate projections; scaling a complete
  oblique photograph into a rectangle is not an acceptable camera correction.
* The photograph and its input regions use the **same projection**. The floating
  keyboard must sample that same photograph and include the console keys.
* Every source needs photographer, original URL, licence and modification notes.
  Generated equipment, substituted labels and invented controls are prohibited.

## Review gate

For each scene compare original/candidate side by side, blink between them and
inspect a difference overlay. Review native size and the enlarged keyboard.
Check the equipment's silhouette, perspective, relative size, occlusion,
lighting, edges and shadows. Then inspect **all 57 keyboard keys** and the model's
four (800) or five (800XL/XE) console keys. Check every display/drive control.

Hit-target tests and emulator input tests supplement this review. They do not
establish visual fidelity. A failed visual check blocks deployment; a passing
keyboard test must never override it.

The current source inventory is incomplete. `review.json` records failures
explicitly. No scene is approved merely because it has a source photo.

## Current checkpoint — 4 December 2026

All twelve original arrangements now have **unpublished computer/drive camera
studies**. This is not a completed migration. Eleven displays and all joysticks
still use the original scene pixels; the 800/XL drive side faces are incomplete.
The first 130XE NTSC TV study also replaces the receiver with the real RCA photo.
No candidate is approved, and the production `web/` files remain untouched.

The 130XE's 57 normal keys now have individually measured cap polygons, separate
from their hit footprints. Its five sloping console keys also use source-photo
polygons. The 800 uses a frontal Museum Victoria top view for the badge and
keyboard, with separate real rear-lid and front-face photographs. The 800XL uses
a separate photographed front edge instead of stretching a thin crop containing
white background pixels. The 800 and XL cap traces still need individual work.

`review.html` offers Original/Candidate/Blink views, a key-boundary inspection
mode and an enlarged keyboard. Both sizes use the same source pixels and
projected polygons. Its presses are **calibration feedback only**, not emulator
input; runtime integration and keyboard/receiver/drive operation tests remain.
The inspection controls are tooling, not proposed player menus.

```sh
node artwork/separation/verify.mjs
node artwork/separation/verify.mjs --release
```

The first command verifies original image hashes, all shared photographic face
transforms, source files and the 740 physical key instances across twelve scenes.
The second deliberately fails until every scene has complete real equipment and
visual acceptance. These checks do not prove keycap appearance or working input.

Serve the checkout root and open `artwork/separation/review.html` to inspect it.
`review/*.jpg` are local QA renders, not production replacements. They are not
included by the normal emulator build. No Python dependency has been added to
that build.

## Photograph credits

The source photographs retain their individual licences, separately from code.
Only the hidden room-repair plates are generated. Source photographs are clipped
and projected by native code; hardware, key legends and controls are not drawn or
generated. A face may reference a second real view of the same hardware model.

| File | Photographer / source | Licence |
| --- | --- | --- |
| `atari-130xe-frontal.jpg` | Twh1st, [Atari 130XE](https://commons.wikimedia.org/wiki/File:Atari_130XE.jpg) | Public domain |
| `atari-800.jpg` | Evan-Amos, [Atari 800](https://commons.wikimedia.org/wiki/File:Atari-800-Computer-FL.jpg) | Public domain |
| `atari-800-top.jpg`, `atari-800-front.jpg` | David Thompson / Museums Victoria, [Atari System 800, ST 44480](https://collections.museumsvictoria.com.au/items/406577) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| `atari-800xl-front.jpg` | Ajne01, [Atari 800XL top view](https://commons.wikimedia.org/wiki/File:Atari_800XL_top_view.jpg) | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |
| `atari-800xl-front-edge.jpg` | Evan-Amos, [Atari 800XL](https://commons.wikimedia.org/wiki/File:Atari-800XL.jpg) | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/) |
| `atari-810-front.jpg` | Raimond Spekking, [Atari 810-7957](https://commons.wikimedia.org/wiki/File:Atari_810-7957.jpg) | CC BY-SA 4.0 |
| `atari-1050-front.jpg` | MOS6502, derivative by Multicherry, [Atari 1050](https://commons.wikimedia.org/wiki/File:Atari_1050_Diskettenlaufwerk_neue.jpg) | CC BY-SA 3.0 |
| `atari-xf551-front.jpg` | Raimond Spekking, [Atari XF551-7936](https://commons.wikimedia.org/wiki/File:Atari_XF551-7936_Fertig_1500.jpg) | CC BY-SA 4.0 |
| `Atari_XF551-7935.jpg` | Raimond Spekking, [Atari XF551-7935](https://commons.wikimedia.org/wiki/File:Atari_XF551-7935.jpg) | CC BY-SA 4.0 |
| `rca-xl100-emr350e.jpg` | Bmuscotty88, [RCA XL-100](https://commons.wikimedia.org/wiki/File:RCA_XL-100_20110627.jpg) | CC BY-SA 3.0 |

Do not add the rejected Apple/Commodore displays, late monitors or unsuitable
camera views merely to complete the inventory. Cabinet age, inputs and regional
appropriateness remain acceptance requirements. Source alternatives are kept
outside this checkout rather than mixed into the active inventory.
