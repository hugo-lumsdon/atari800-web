# Preserve the original scene composition

This is the source calibration for the twelve original-composition scenes.
Equipment uses real photographs, shared per model; room repairs are separate.

The references are the twelve `web/backgrounds/*.webp` files at commit
`9514ef0a2a703f931b281220be8f318eb9425f0b`. A scene's room, framing, device
positions, device footprints and camera angles are acceptance constraints, not
an invitation to design another room.

## Representation

- Room fills repair only space hidden by equipment. The original image remains
  the source for all other background pixels.
- A hardware package owns the real source photograph, source outline, physical
  faces, keyboard/keycap outlines, console keys and identified controls.
- Each scene supplies a projection of those faces onto the original device
  landmarks. Top and front faces have separate projections; scaling a complete
  oblique photograph into a rectangle is not an acceptable camera correction.
- The photograph and its input regions use the **same projection**. The floating
  keyboard must sample that same photograph and include the console keys.
- Every source needs photographer, original URL, licence and modification notes.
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

## Current checkpoint — 4 December 2026

All twelve scenes now contain real computer, display, drive and CX40 photographs.
All three computer models have individually traced key tops, including every
console key. The runtime and this review tool share the same projection code.
The player composes photographs once per scene change and uses that same image
for its draggable keyboard. The original twelve reference files remain unchanged.

Source overlays and native browser captures have been reviewed. Keyboard tests
exercise 740 physical key instances in both views. Separate control tests check
352 visible instances across the room and zoomed receiver views. BASIC Break,
cursor/joystick input, ATR/XEX loading and browser preferences are also exercised.
See [acceptance record](ACCEPTANCE.md) for scope and limitations.

`review.html` remains a calibration comparison, not a second emulator. Its
Original/Candidate/Blink and key-boundary overlays are authoring tools and are
not included in the public player menus.

```sh
go run tools/export-hardware.go
node artwork/separation/verify.mjs --release
node tests/hardware-manifest.mjs
```

The exported browser JSON and photographs are checked in. The normal emulator
build requires no image-processing SDK. Local `review/*.jpg` captures are QA
artifacts, not replacement source photos or a production dependency.

## Photograph credits

The source photographs retain their individual licences, separately from code.
Only the hidden room-repair plates are generated. Source photographs are clipped
and projected by native code; hardware, key legends and controls are not drawn or
generated. A face may reference a second real view of the same hardware model.

| File                                       | Photographer / source                                                                                                           | Licence                                                         |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| `atari-130xe-frontal.jpg`                  | Twh1st, [Atari 130XE](https://commons.wikimedia.org/wiki/File:Atari_130XE.jpg)                                                  | Public domain                                                   |
| `atari-800.jpg`                            | Evan-Amos, [Atari 800](https://commons.wikimedia.org/wiki/File:Atari-800-Computer-FL.jpg)                                       | Public domain                                                   |
| `atari-800-top.jpg`, `atari-800-front.jpg` | David Thompson / Museums Victoria, [Atari System 800, ST 44480](https://collections.museumsvictoria.com.au/items/406577)        | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)       |
| `atari-800xl-front.jpg`                    | Ajne01, [Atari 800XL top view](https://commons.wikimedia.org/wiki/File:Atari_800XL_top_view.jpg)                                | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |
| `atari-800xl-front-edge.jpg`               | Evan-Amos, [Atari 800XL](https://commons.wikimedia.org/wiki/File:Atari-800XL.jpg)                                               | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/) |
| `atari-810-front.jpg`                      | Raimond Spekking, [Atari 810-7957](https://commons.wikimedia.org/wiki/File:Atari_810-7957.jpg)                                  | CC BY-SA 4.0                                                    |
| `atari-1050-front.jpg`                     | MOS6502, derivative by Multicherry, [Atari 1050](https://commons.wikimedia.org/wiki/File:Atari_1050_Diskettenlaufwerk_neue.jpg) | CC BY-SA 3.0                                                    |
| `atari-xf551-front.jpg`                    | Raimond Spekking, [Atari XF551-7936](https://commons.wikimedia.org/wiki/File:Atari_XF551-7936_Fertig_1500.jpg)                  | CC BY-SA 4.0                                                    |
| `Atari_XF551-7935.jpg`                     | Raimond Spekking, [Atari XF551-7935](https://commons.wikimedia.org/wiki/File:Atari_XF551-7935.jpg)                              | CC BY-SA 4.0                                                    |
| `rca-xl100-emr350e.jpg`                    | Bmuscotty88, [RCA XL-100](https://commons.wikimedia.org/wiki/File:RCA_XL-100_20110627.jpg)                                      | CC BY-SA 3.0                                                    |

Do not add the rejected Apple/Commodore displays, late monitors or unsuitable
camera views merely to complete the inventory. Cabinet age, inputs and regional
appropriateness remain acceptance requirements. Source alternatives are kept
outside this checkout rather than mixed into the active inventory.
