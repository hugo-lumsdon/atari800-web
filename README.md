# Atari800 Web

**[Launch the Atari800 emulator](https://hugo-lumsdon.github.io/atari800-web/)**

Build a static Atari 800, 800XL and 130XE player with two selectable WebAssembly engines. Run the following from the checkout with Bash, Docker and network access. Linux, macOS and Windows with WSL2 can use the same build command.

    bash build.sh

Docker downloads the versioned Emscripten SDK image. The script downloads and verifies the pinned Atari800 and AltirraSDL sources, compiles both cores and the browser wrappers, and writes the player into dist/. Serve that folder over HTTP. For example, with BusyBox installed:

    busybox httpd -f -p 8080 -h dist

Open http://localhost:8080 to start the emulator. With an empty drive, Auto starts BASIC. Select an ATR before powering on to boot from disk. Click the display to type on the Atari keyboard. Click the photographed joystick for [two-player controls](#joysticks-and-gamepads). To boot a bundled game, copy its ATR into dist/ and set player.json to:

    {"machine":"xe","video":"pal","disk":"game-levels.atr"}

Machine options are 800 (48 KB), xl (64 KB) and xe (128 KB by default). The XE memory menu also offers 320 KB Compy Shop, 576 KB and 1088 KB profiles. Select PAL or NTSC before power-on. The display reports measured emulation frames per second and target frequency. Scanlines are enabled by default. Pause, volume and fullscreen are available during emulation. The player uses the bundled Altirra replacement OS. Each page load starts a fresh session.

## Guided tour

Click the floating face or its speech bubble for a seven-step tour of the machine selector, settings, volume, joystick, drive, keyboard and framed picture. The guide changes with the Atari model and region. Its jokes are fictional dialogue. No external image requests are needed.

Press Escape or use × to dismiss the guide. The browser remembers dismissal or completion for each character. Switching computer or region introduces a new guide. TV and monitor share the same dismissal. Screen only and loaded games hide automatic invitations. To bring it back, open **Quick switch → Show me around**. Starting the tour from a zoomed view temporarily shows the whole setup and restores your view when you finish. The tour respects reduced motion.

The six guide portraits are bundled TV and film stills. The player displays them with CSS masks and makes no requests to third-party image hosts. Redistribution rights for all six stills remain unverified. See [guide sources and rights notes](web/guides/CREDITS.txt) and the separate [framed portrait credits](web/portraits/README.txt).

## Upgrades and releases

Edit versions.env to update the Atari800 release number, the SHA-256 of its official source archive, or the emscripten/emsdk image version. A cached archive is verified on each build. To build from the corresponding-source bundle offline with the SDK image already cached, put both upstream tarballs inside .cache/ first.

GitHub Actions runs the same script, boots a generated test disk in Chromium and checks that the emulated screen responds to joystick fire. Browser tests also exercise Quick switch across both engines and cycle the portraits in all 12 rooms. Push a v-prefixed tag to publish the player, corresponding source and checksums after the test passes. A game site can extract the player archive into its static assets and ship its own player.json and ATR beside it.

Atari800 and this wrapper use GPL-2.0-or-later. See LICENSE and the separate Altirra notice shipped alongside the player.

## Choosing an engine

Right-click the display and open Settings → Machine → Emulation engine.
Select Atari800 (default) or Altirra (experimental), then Restart with settings.
Changing **Model** automatically restarts with the selected settings when you close the menu. Back lets you continue editing before restarting.
Only the selected engine loads. The model, RAM, television standard, BASIC
setting and selected file carry over on restart. This performs a cold boot.
Save your work first. RAM, CPU state and unsaved disk changes do not transfer.
The browser remembers the preference, but a local file must be selected again
after a page reload. Set `"engine":"altirra"` in player.json to change the
default for new visitors.

Altirra is by Avery Lee. We build the [AltirraSDL Libretro core](https://github.com/ilmenit/AltirraSDL)
without SDL or RetroArch, using its internal replacement firmware.
The browser supplies video, audio, input and the in-memory filesystem.
The source archive and GPL licence are linked from the credits dialog.
The core requires WebAssembly SIMD. If a browser cannot run it, choose
Atari800 and restart.

To upgrade, pin the AltirraSDL commit and archive SHA-256 in versions.env,
check src/altirra.patch against that revision and rerun the build and tests.
The patch builds a module instead of a shared library, uses the SDK's CMake,
includes the host adapter and skips the per-frame debugger RAM snapshot.

### Altirra settings

With Altirra selected, right-click the picture and open **Settings → Altirra**.
Changes are saved in this browser for this player. They take effect on the next
cold boot. **Restart with settings** boots the selected media again and loses
unsaved progress. Switching to Atari800 hides this page and leaves these
preferences intact.

| Setting | Default | When to change it |
| --- | --- | --- |
| Fast disk loading | On | Turn off SIO acceleration to try a disk that depends on normal I/O timing. |
| Stereo POKEY | Off | Enable a second sound chip for music and demos written for dual POKEY. |
| Drive sounds | Off | Enable mechanical drive audio during disk activity. |
| Processing | Performance | Quality enables automatic composite colours and audio filtering when their controls are set to Auto. |
| Artifact colours | Auto | Use Off, NTSC or PAL, including high-quality modes. This changes composite colour simulation independently of scanlines and machine timing. |
| Audio filters | Auto | Force filtering on or off independently of Processing. |
| Overscan | Normal | Extended and Full show more border within the same screen opening. |

Performance leaves both Auto effects off. Explicit colour and filter selections
override the preset. The high-quality modes can be slower on mobile devices.

## Quick switch

On the first successful start, **Quick switch** opens automatically. Choose your setup or press Escape to keep the defaults. Returning visitors with saved settings go straight to the emulator. If browser storage is blocked, open the selector manually.

Use **Quick switch** in the top right to choose an engine, computer, region, display and zoom together. TV enables scanlines and Monitor disables them. Under **Zoom**, choose **Whole setup**, **TV / monitor** or **Screen only**. Display and zoom changes apply without restarting. The browser remembers the view for your next visit. Engine, model and region changes cold-boot the current file once when you confirm. Escape cancels the draft. Full settings remain available by right-clicking the screen.

## Joysticks and gamepads

Click the **joystick in the photograph** in Whole setup. In any zoom view, open **Quick switch → Input · Configure joysticks** or right-click the display and choose **Settings → Input → Configure joysticks**. Both Atari800 and Altirra support two independent ports.

1. Choose a source for each player. Choose **Keyboard joystick** on both ports for two players sharing one keyboard, or mix a keyboard and a gamepad.
2. For USB or Bluetooth, connect the controller to your computer and press a button with the page active. Select the detected gamepad on the desired port. Try the D-pad, left stick and first face button. Each port shows its own live direction and fire status.
3. Click **Save joysticks**. The change takes effect immediately, independently of Quick switch. Click the display to resume keyboard play.

| Keyboard joystick | Up / down / left / right | Fire |
| --- | --- | --- |
| Port 1 | Arrow keys | Space |
| Port 2 | W / S / A / D | F |

Click an action and press a new key to reassign it. Choosing an occupied key swaps the two bindings. **Default keys** restores both layouts when saved. To type normally in BASIC, select **Atari keyboard** on port 1 and **Off** on port 2. Only keys assigned to active keyboard joysticks are intercepted.

The photographed stick follows the active player, giving port 1 priority when both move. Its red button lights up on fire. Browser storage remembers bindings and source slots across reloads. If controllers reconnect in a different order, check the assignments. Disconnecting a controller releases its inputs.

Gamepads require browser Gamepad API access, normally over HTTPS or localhost. The selector lists the first four browser slots. Non-standard devices may report different button numbers. The browser regression test injects simulated controllers and boots a small Atari executable that reads PORTA, TRIG0 and TRIG1 on both cores.

## A familiar face in the room

In the full setup, click the framed picture to change the portrait. Two clicks from the default reveal the comedian. Keep clicking to cycle through the remaining photographs and back to the original. The frame disappears when you zoom in.

| Computer | US (NTSC) | UK (PAL) |
| --- | --- | --- |
| 800 | Jimmy Carter → Ronald Reagan → Steve Martin → Robin Williams → Dolly Parton → Carl Sagan → KISS | Margaret Thatcher → James Callaghan → Eric Morecambe → Queen Elizabeth II → Freddie Mercury → Kate Bush → Queen |
| 800XL | Ronald Reagan → Jesse Jackson → Chevy Chase → Sally Ride → Carl Sagan → Van Halen | Margaret Thatcher → Neil Kinnock → Rowan Atkinson → David Bowie → Kate Bush → Queen Elizabeth II → Duran Duran |
| 130XE | Ronald Reagan → Jesse Jackson → Bill Murray → Prince → Sally Ride → Bon Jovi | Margaret Thatcher → Neil Kinnock → Rik Mayall → Diana, Princess of Wales → Freddie Mercury → David Bowie → Tears for Fears |

Your browser remembers a separate portrait for each computer and region. TV and monitor share the choice, as do both emulator engines. With storage blocked, the choice lasts until you reload.

The [portrait credits](web/portraits/README.txt) distinguish archival photographs from AI-generated prints. To place the frame in your own room, see the [custom scene guide](web/CUSTOM-SCENES.md#position-the-framed-portrait).

### Beagle 3D

[Play PAL](https://hugo-lumsdon.github.io/atari800-web/?game=beagle-3d&video=pal) · [Play NTSC](https://hugo-lumsdon.github.io/atari800-web/?game=beagle-3d&video=ntsc)

The links load the latest successful [Beagle 3D](https://github.com/hugo-lumsdon/beagle-3d) executable, verifies SHA-256 and boots Atari800 as a 128 KB 130XE with BASIC disabled. Port 1 uses the keyboard joystick. The default bindings are the arrow keys and Space. Release links add `version=<40-character commit SHA>` to replay a particular build. Only the exact game ID is supported. Omitting the region selects PAL. Normal startup and local file selection remain available.
