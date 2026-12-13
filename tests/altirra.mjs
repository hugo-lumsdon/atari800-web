// Exercise the actual WASM core without host timing or network dependencies.
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const directory = process.argv[2] || "dist";
const files = readdirSync(directory);
const stamp = files.includes("index.html")
  ? readFileSync(resolve(directory, "index.html"), "utf8").match(/player(-[0-9a-f]+)\.mjs/)?.[1]
  : "";
const module = "altirra" + (stamp || "") + ".mjs";
const { default: create } = await import(pathToFileURL(resolve(directory, module)));
const atr = readFileSync(process.argv[3]);
const xex = Uint8Array.from([
  255, 255, 0, 32, 7, 32, 0xa9, 0x0e, 0x8d, 0x1a, 0xd0, 0x4c, 0, 32,
  0xe0, 2, 0xe1, 2, 0, 32,
]);

async function boot(model, pal, media = 0) {
  const core = await create();
  if (media === 1) core.FS.writeFile("/boot.atr", atr);
  if (media === 2) core.FS.writeFile("/boot.xex", xex);
  assert.equal(core._boot(model, pal, media, !media), 1);
  assert.ok(Math.abs(core._fps() - (pal ? 50 : 60)) < 1);
  assert.ok(core._rate() > 0);
  const screen = core._screen();
  let bytes = 0;
  function advance(count, stick = 0, fire = 0) {
    for (let i = 0; i < count; i++) {
      core._step(stick, fire, 0, 0, 0, 0);
      bytes += core._sound_bytes();
    }
    return Array.from(core.HEAPU8.subarray(screen, screen + 3));
  }
  function line(text) {
    for (const ch of text + "\n") {
      core._step(0, 0, ch.charCodeAt(0), 0, 0, 0);
      advance(4);
    }
    return advance(20);
  }
  const initial = advance(300);
  console.log({ model, pal, media, initial, bytes, fps: core._fps() });
  assert.ok(bytes > 0, "No PCM samples received");
  assert.equal(core.HEAPU8[screen + 3], 255);
  return { initial, line, advance };
}

for (const model of [0, 1, 2, 3, 4, 5]) {
  const { line, initial } = await boot(model, model % 2 === 0);
  const changed = line("poke 712,70");
  assert.notDeepEqual(changed, initial, "BASIC must execute a border colour change");
  assert.notDeepEqual(line("poke 712,198"), changed);
}
const disk = await boot(0, true, 1);
const right = disk.advance(10, 8);
assert.notDeepEqual(right, disk.initial, "ATR did not see joystick right");
assert.notDeepEqual(disk.advance(10, 8, 1), right, "ATR did not see fire");
const program = await boot(1, false, 2);
assert.ok(program.initial.every(channel => channel > 170), "XEX did not set the border");
