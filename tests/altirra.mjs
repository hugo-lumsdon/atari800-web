import { createHash } from "node:crypto";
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

async function boot(model, pal, media = 0, options) {
  const core = await create();
  if (options) assert.equal(core._configure(...options), 1);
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

// Cold boot through the normal SIO path with drive audio and dual POKEY.
// Exercise the other video/filter modes on both television standards.
const slow = await boot(0, true, 1, [0, 1, 1, 1, 5, 2, 2]);
const idle = slow.advance(300);
assert.notDeepEqual(slow.advance(20, 8), idle, "Unaccelerated disk did not boot");
for (const mode of [0, 1, 2, 3, 4]) {
  const demo = await boot(1, mode >= 4, 2, [1, 0, 0, 1, mode, mode % 3, mode % 3]);
  assert.ok(demo.initial.every(channel => channel > 170), "XEX colour for mode " + mode);
}

// Play a tone at the second POKEY address ($D210). With stereo disabled
// these writes mirror to the first chip. Compare output within a build so
// an SDK or palette upgrade doesn't need new reference files.
const tone = Uint8Array.from([
  255, 255, 0, 32, 17, 32,
  169, 3, 141, 31, 210, 169, 41, 141, 16, 210, 169, 175, 141, 17, 210,
  76, 15, 32, 224, 2, 225, 2, 0, 32,
]);

async function capture({ media = 0, fast = 1, stereo = 0, drive = 0, quality = 0,
                         artifact = 0, filters = 0, crop = 0 }) {
  const core = await create();
  if (media === 1) core.FS.writeFile("/boot.atr", atr);
  if (media === 2) core.FS.writeFile("/boot.xex", tone);
  assert.equal(core._configure(fast, stereo, drive, quality, artifact, filters, crop), 1);
  assert.equal(core._boot(0, 1, media, !media), 1);
  const audio = createHash("sha256");
  const video = createHash("sha256");
  let split = false;
  for (let frame = 0; frame < 240; frame++) {
    core._step(0, 0, 0, 0, 0, 0);
    const samples = new Int16Array(core.HEAPU8.buffer, core._sound(), core._sound_bytes() / 2);
    audio.update(samples);
    if (frame > 180 && !split) {
      for (let i = 0; i < samples.length; i += 2) {
        if (samples[i] !== samples[i + 1]) split = true;
      }
    }
    if (frame % 10 === 0) {
      const start = core._screen();
      video.update(core.HEAPU8.subarray(start, start + 336 * 240 * 4));
    }
  }
  return { video: video.digest("hex"), audio: audio.digest("hex"), split };
}

const normal = await capture({});
const quality = await capture({ quality: 1 });
assert.notEqual(normal.video, quality.video);
assert.notEqual(normal.audio, quality.audio);
assert.equal((await capture({ artifact: 4 })).video, quality.video);
const extended = await capture({ crop: 1 });
const full = await capture({ crop: 2 });
assert.equal(new Set([normal.video, extended.video, full.video]).size, 3);
const standard = await capture({ media: 1, fast: 0 });
assert.notEqual(standard.video, (await capture({ media: 1 })).video);
assert.notEqual(standard.audio, (await capture({ media: 1, fast: 0, drive: 1 })).audio);
const mono = await capture({ media: 2 });
assert.equal(mono.split, false);
assert.equal((await capture({ media: 2, stereo: 1 })).split, true);
assert.notEqual(mono.audio, (await capture({ media: 2, filters: 2 })).audio);
