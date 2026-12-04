# 800XL UK — one photographic candidate

![UK 800XL setup candidate](preview.png)

This is a **visual review in draft PR #2**, not a new emulator skin or a production deployment. Open [index.html](index.html) locally; it needs no server or build. The **Show original photo edges** button reveals all four intact source photographs at the same positions and sizes.

The room is the existing generated UK room. All equipment is photographed real hardware. The SVGs position whole photographs and scale both axes equally. No perspective correction, stretching, mirroring, recolouring, generated labels or face-by-face cabinet construction. The different native viewpoints remain visible; they have not been forced to match.

## Photographs

| Equipment      | Source and credit                                                                               | Licence                                                         | Review notes                                                                                                                                                                                                                     |
| -------------- | ----------------------------------------------------------------------------------------------- | --------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sony KV-1340UB | [synx508, Flickr](https://www.flickr.com/photos/synx508/3503645137)                             | [CC BY-NC 2.0](https://creativecommons.org/licenses/by-nc/2.0/) | The owner identifies the UK model. British BBC/ITV channel labels are visible. This is a retained **1970s family television**, not claimed to be a new 1983 model. Its RF connection is the intended pairing with a UK XL.       |
| Atari 800XL    | [Evan-Amos, Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Atari-800XL.jpg)         | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/) | Complete case and keyboard, including all console keys. The metal keys keep their real reflections. The front photograph does not establish the circuit board's PAL/NTSC variant; the visible cabinet/keyboard design is shared. |
| Atari 1050     | [Bilby, Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Atari_1050_disk_drive.jpg)   | [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/)       | Original photograph, rather than the retouched “A” derivative or the earlier reconstructed front/side. The reflective badge remains fully present.                                                                               |
| Atari CX40     | [Evan-Amos, Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Atari-2600-Joystick.jpg) | Public domain                                                   | Complete isolated joystick photograph, including the photographed cable segment; not the earlier group-photo slice.                                                                                                              |

The TV photograph's **non-commercial restriction applies to this candidate**; this is not a commercially cleared asset pack. Equipment photographs retain their individual licences. No outreach or permission has been implied.

## What changes in the composition

Only the surroundings of each photograph are hidden with separate SVG silhouettes and alpha masks. The source JPEG files remain byte-for-byte intact, with hashes recorded in [sources.json](sources.json). Contact shadows are separate shapes on the desk; equipment photographs have no colour or blur filters.

The alpha masks select near-white background connected to the photograph boundary, leaving enclosed highlights intact. The 1050's metal badge needs an explicit protected region because its bright edge joins the white source background. Toggle the source frames to inspect this. To reproduce the masks, run `go run masks.go` in this directory; it writes masks, never modified photographs.

Scale follows the equipment's relative size, allowing the TV and drive to sit further back than the computer. It is a composition estimate, not a calibrated reconstruction from a common camera. No claim of 100% photographic matching is made: source viewpoints and lighting still need Hugo's visual assessment.

## Review boundary

Review this one setup before changing any other scene. Keyboard hit regions, monitor controls, animation, and emulator integration come **after visual approval**. No changes to `web/`, no merge to `main`, and no Pages deployment are included.

The browser check validates all four source dimensions and checksums, equal scaling, no hardware transforms/filters, no clipping by the scene frame, and the source-frame comparison switch at desktop and narrow widths. It also captures the composition. Those checks establish geometry, not artistic approval.
