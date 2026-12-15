// Boot a tiny original ATR. A skipped BRK must fail just like a stopped CPU.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const directory = process.argv[2] || "dist";
const html = readFileSync(resolve(directory, "index.html"), "utf8");
const stamp = html.match(/player(-[0-9a-f]+)\.mjs/)?.[1] || "";
const { default: create } = await import(
  pathToFileURL(resolve(directory, "atari800" + stamp + ".mjs"))
);
const wasmBinary = readFileSync(resolve(directory, "atari800" + stamp + ".wasm"));

const disk = new Uint8Array(16 + 720 * 128);
disk.set([0x96, 0x02, 0x80, 0x16, 0x80, 0]);
disk.set([
  0, 1, 0, 6, 0, 6,                // One boot sector at $0600
  0xa9, 0x20, 0x8d, 0x06, 0x02,    // VBREAK = $0620
  0xa9, 0x06, 0x8d, 0x07, 0x02,
  0x00, 0x00,                      // BRK and padding
  0xad, 0x30, 0x06,                // $0612: read handler's colour
  0x8d, 0x1a, 0xd0,                // write COLBK continuously
  0xa9, 0, 0x8d, 0x2f, 0x02,       // Disable text DMA so the background fills the screen
  0x4c, 0x12, 0x06,
], 16);
disk.set([
  0xa9, 0x4a, 0x8d, 0x30, 0x06,    // Set a distinctive colour in $0630
  0x68, 0x40,                      // Restore A saved by the OS and return
], 16 + 0x20);

for (const pal of [1, 0]) {
  const core = await create({ wasmBinary });
  core.FS.writeFile("/boot.atr", disk);
  assert.equal(core._boot(0, pal, 1, 0), 1);
  for (let frame = 0; frame < 180; frame++) core._step(0, 0, 0, 0, 0, 0);
  const centre = core._libatari800_get_screen_ptr() + 120 * 384 + 192;
  assert.equal(core.HEAPU8[centre], 0x4a, (pal ? "PAL" : "NTSC") + " guest BRK handler");
}
