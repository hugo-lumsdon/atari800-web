# Photographic equipment and scene sources

All equipment pixels come from real hardware photographs. Only `room/desk.png`, the empty room, is generated. Do not generate or redraw equipment, labels or key legends. Apple and Commodore displays are excluded from these Atari setups.

`scene-components.json` assigns the equipment for all twelve scenes. Reuse each source cutout at its shared model placement: 800 with 810 and CX40; 800XL with 1050 and CX40; 130XE with 1050 and XE joystick. Mild source perspective is retained; the live screen uses a four-corner projection and keys use traced polygons.

| Region | TV | Monitor |
| --- | --- | --- |
| PAL | Pye CT205 | Barco CTVM2/51 |
| NTSC, 800 | Sony CVM-1225 monitor/receiver | Sony CVM-1225 |
| NTSC, XL/XE | RCA XL-100 EMR350E | Sony CVM-1225 |

The Sony has both receiver and monitor inputs, so its photograph is intentionally shared across both 800 NTSC display modes. Equipment dates concern the hardware model, not when its photograph was taken. The RCA setup represents 1987 or later. The Barco museum record dates that particular monitor to 1981; it is a professional BBC Heritage Collection monitor, not a typical domestic purchase. Source dimensions and nominal CRT sizes guide scale; the composites are not photogrammetric measurements.

## Attribution

The source licences below apply to the photographs and derived composites separately from the emulator code licence. In particular, the Sony and Barco photographs have noncommercial restrictions.

| Source file | Photographer and original source | Licence |
| --- | --- | --- |
| `atari-800.jpg` | Evan-Amos, [Atari 800](https://commons.wikimedia.org/wiki/File:Atari-800-Computer-FL.jpg) | Public domain |
| `atari-800xl.jpg` | Evan-Amos, [Atari 800XL](https://commons.wikimedia.org/wiki/File:Atari-800XL.jpg) | CC BY-SA 3.0 |
| `atari-130xe.png` | Multicherry, [Atari 130XE](https://commons.wikimedia.org/wiki/File:Atari_130XE_Reshot.png) | CC BY-SA 3.0 |
| `atari-810-frontal.jpg` | Raimond Spekking, [Atari 810](https://commons.wikimedia.org/wiki/File:Atari_810-7957.jpg) | CC BY-SA 4.0 |
| `atari-1050-frontal.jpg` | MOS6502, derivative by Multicherry, [Atari 1050](https://commons.wikimedia.org/wiki/File:Atari_1050_Diskettenlaufwerk_neue.jpg) | CC BY-SA 3.0 |
| `atari-cx40-angled.jpg` | Digital Game Museum, [CX40](https://commons.wikimedia.org/wiki/File:Atari_classic_joystick_(5947842508).jpg) | CC BY 2.0 |
| `atari-xe-joystick.jpg` | Bilby, restored by Ubcule, [XE joystick](https://commons.wikimedia.org/wiki/File:Atari_XE_joystick_(colour_restored).jpg) | CC BY 3.0 |
| `pye-ct205-pal-tv.jpg` | Don Christie, [Pye CT205](https://commons.wikimedia.org/wiki/File:Pye_CT205_television_1980.jpg) | CC BY-SA 4.0 |
| `rca-xl100-emr350e.jpg` | Bmuscotty88, [RCA XL-100](https://commons.wikimedia.org/wiki/File:RCA_XL-100_20110627.jpg) | CC BY-SA 3.0 |
| `sony-cvm-1225.jpg` | Carbon Arc, [Sony CVM-1225](https://www.flickr.com/photos/41002268@N03/5170714201) | CC BY-NC-SA 2.0 |
| `barco-ctvm2-51.jpg` | © Board of Trustees of the Science Museum, [Barco CTVM2/51](https://collection.sciencemuseumgroup.org.uk/objects/co8356392/barco-ctvm2-51-broadcast-colour-monitor) | CC BY-NC-SA 4.0 |

Sources are cropped, masked and scaled, preserving the photographed equipment. Rejected source photos are archived outside the build checkout and are not part of the source registry.

## Rebuilding and checking packages

The live player stores equipment separately from rooms. `scene-components.json` selects sources, `hardware-placements.json` defines canonical placements once per model, and the profile/trace JSON files own model-local controls.

```sh
python3 artwork/equipment/make-cutouts.py
python3 artwork/equipment/export-hardware.py
node tests/scene-packages.mjs
```

This exports the shared transparent WebP assets, `web/hardware/manifest.json` and `web/scenes.json`. The normal Bash/Emscripten build uses those checked-in files directly and does not require Python or Pillow. Flattened scene photos, their proof tooling and per-scene control maps are archived outside the active build. The runtime uses only the shared component packages.

The 5200 adds two NTSC scenes using the existing Sony receiver. Console, controller and cable are separate cutouts from [Atari 5200 four-port console with connected controller](https://commons.wikimedia.org/wiki/File:Atari-5200-4-Port-wController-R.jpg), Evan-Amos, public domain. The real controller is plugged into a front port. Complementary alpha masks preserve that photographed connection. A two-anchor transform makes the cable follow independent console/controller positioning; the equipment is not grouped. The stick obscures Start, so host Enter/F4 and the Input menu provide it rather than inventing a visible cap. Its photographed Reset and Pause keys are mapped.

The keyboard/controller window and pressed states sample the same package as the full setup. See [the scene authoring guide](../../web/CUSTOM-SCENES.md) for the schema and verification process.

## Control reference and remaining limits

Pye control identities were checked against the [Vintage Television Museum reference](https://www.oldtechnology.net/images/pyect205.jpg), which is not incorporated into the composites: OFF/VOL, BRIGHTNESS, CONTRAST, COLOUR and six channel presets. Sony controls include its three photographed TV/VTR/LINE input buttons and AFT switch.

The Barco front has phase, chroma, brightness and contrast controls. Its six broadcast calibration selectors currently open display settings; their original broadcast functions are not emulated. Do not describe those shortcuts as an exact simulation of the original electronics. Local verification on 3 December 2026 passed the twelve-scene keyboard hit/feedback checks, per-key screenshot boundary checks in both views, and the repository emulator regression (BASIC Break, ATR/XEX input and preferences). Photographed drive power and identified receiver controls also passed local checks. Physical scale and source-detail review still have the limits above. The layered-scene, room-editor and 5200 browser checks run before publication, and repeat against the published player. Local cold-boot checks cover 800/800XL/130XE on both PAL and NTSC, including photographed-key BASIC entry and Reset.
