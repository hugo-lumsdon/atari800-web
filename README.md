# Atari800 Web

**[Launch the Atari800 emulator](https://hugo-lumsdon.github.io/atari800-web/)**

Build a static Atari 800XL / 130XE player from Atari800 source. Run the following from the checkout with Bash, Docker and network access. Linux, macOS and Windows with WSL2 can use the same build command.

    bash build.sh

Docker downloads the versioned Emscripten SDK image. The script downloads and verifies the Atari800 release archive, builds the library and browser wrapper, and writes the player into dist/. Serve that folder over HTTP. For example, with BusyBox installed:

    busybox httpd -f -p 8080 -h dist

Open http://localhost:8080 and click Power on. With an empty drive, Auto starts BASIC. Select an ATR before powering on to boot from disk. Click the display to type on the Atari keyboard. The optional keyboard joystick maps arrows and Space to port 1. To boot a bundled game, copy its ATR into dist/ and set player.json to:

    {"machine":"xe","video":"pal","disk":"game-levels.atr"}

Machine options are 800 (48 KB), xl (64 KB) and xe (128 KB by default). The XE memory menu also offers 320 KB Compy Shop, 576 KB and 1088 KB profiles. Select PAL or NTSC before power-on. The display reports measured emulation frames per second and target frequency. Scanlines are enabled by default. Pause, volume and fullscreen are available during emulation. The player uses the bundled Altirra replacement OS. Each page load starts a fresh session.

## Upgrades and releases

Edit versions.env to update the Atari800 release number, the SHA-256 of its official source archive, or the emscripten/emsdk image version. A cached archive is verified on each build. To build from the corresponding-source bundle offline with the SDK image already cached, put its upstream tarball inside .cache/ first.

GitHub Actions runs the same script, boots a generated test disk in Chromium and checks that the emulated screen responds to joystick fire. Push a v-prefixed tag to publish the player, corresponding source and checksums after the test passes. A game site can extract the player archive into its static assets and ship its own player.json and ATR beside it.

Atari800 and this wrapper use GPL-2.0-or-later. See LICENSE and the separate Altirra notice shipped alongside the player.
