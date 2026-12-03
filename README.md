# Atari800 Web

**[Launch the Atari800 emulator](https://hugo-lumsdon.github.io/atari800-web/)**

Build a static Atari 800 / 800XL / 130XE / 5200 player from Atari800 source. Run the following from the checkout with Bash, Docker and network access. Linux, macOS and Windows with WSL2 can use the same build command.

    bash build.sh

Docker downloads the versioned Emscripten SDK image. The script downloads and verifies the Atari800 release archive, builds the library and browser wrapper, and writes the player into dist/. Serve that folder over HTTP. For example, with BusyBox installed:

    busybox httpd -f -p 8080 -h dist

Open http://localhost:8080. The selected machine starts automatically. Right-click its display for settings. With an empty drive, Auto starts BASIC. Select an ATR before powering on to boot from disk. Click the display to type on the Atari keyboard. The optional keyboard joystick maps arrows and Space to port 1. To boot a bundled game, copy its ATR into dist/ and set player.json to:

    {"machine":"xe","video":"pal","disk":"game-levels.atr"}

Machine options are 800 (48 KB), xl (64 KB) xe (128 KB by default), and 5200 (16 KB, NTSC). The XE memory menu also offers 320 KB Compy Shop, 576 KB and 1088 KB profiles. Select PAL or NTSC for the computers; the 5200 setup is NTSC. The display reports measured emulation frames per second and target frequency. Scanlines are enabled by default. Pause, volume and fullscreen are available during emulation. The player uses the bundled Altirra replacement OS. Machine/display preferences persist in browser storage; emulated RAM starts fresh on each page load.

## Upgrades and releases

Edit versions.env to update the Atari800 release number, the SHA-256 of its official source archive, or the emscripten/emsdk image version. A cached archive is verified on each build. To build from the corresponding-source bundle offline with the SDK image already cached, put its upstream tarball inside .cache/ first.

GitHub Actions runs the same script, boots a generated test disk in Chromium and checks that the emulated screen responds to joystick fire. Push a v-prefixed tag to publish the player, corresponding source and checksums after the test passes. A game site can extract the player archive into its static assets and ship its own player.json and ATR beside it.

Atari800 and this wrapper use GPL-2.0-or-later. See LICENSE and the separate Altirra notice shipped alongside the player.

## Shared photographic hardware

Rooms, displays, computers/consoles, input devices and drives are independent layers. `web/scenes.json` selects hardware packages from `web/hardware/manifest.json`. One source image, local interaction map and canonical placement are shared per model across all scenes. The floating input window uses that same package. See [CUSTOM-SCENES.md](web/CUSTOM-SCENES.md) for the AI editing guide and [equipment sources](artwork/equipment/README.md) for photo attribution and the optional artwork pipeline. No generated equipment is used.

## Atari 5200

Select **Atari 5200**, or load a 5200 CAR cartridge. The controller keypad, Start/Pause, two fire buttons and draggable stick are interactive; the floating Controller view uses the identical photo. Host controls: arrows for direction, Space for primary fire, X for upper fire, Enter/F4 for Start, P/F3 for Pause, F5 for Reset, digits and `*`/`#` for the keypad. The photographed stick obscures Start; Enter/F4 and the Input menu provide Start without inventing a visible key. The console's power switch power-cycles the running cartridge, and its slot opens the local cartridge picker.

CAR files specify their banking. Raw `.a52` images of 4, 8 or 32 KB are wrapped with their unambiguous CAR type at runtime; raw 16/40 KB images need a CAR header because each has multiple possible mappings. Raw `.bin`/`.rom` images are recognized with 5200 selected. No commercial cartridges are bundled. Generated test cartridges contain original diagnostic code only.

## Your own room, without a build

Right-click the display → **Settings → Room**. Upload a background photo, choose **Arrange equipment**, then drag each item and its resize corner. The emulator display and input mappings follow it. Placements are shared per model across scene variations, saved in localStorage; the photo is saved separately in IndexedDB. Export/import makes a portable backup. Everything stays in the browser.

The 5200 uses separately movable console and controller cutouts from one real photograph, retaining the photographed front-port cable as an anchored layer. It does not lock the devices into a group.

See [NEXT-TASK.md](NEXT-TASK.md) for the requested future investigation of an Atari800/Altirra WASM core switch; that is not part of this graphics release.

The photographed computer keyboard sends the real Atari800 POKEY matrix codes, including Shift/Control combinations, rather than approximating special keys with ASCII. The matrix table is tested against the verified upstream `akey.h`. Console keys use their actual GTIA/NMI or Help actions; host F2/F3/F4/F5/F6 map to Option/Select/Start/Reset/Help where fitted. Atari 800 labels its reset key **System Reset** and has no Help key.
