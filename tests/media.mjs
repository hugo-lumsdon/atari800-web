import assert from "node:assert/strict";
import { identifyMedia, cartridgeBytes } from "../web/media.mjs";

const raw = new Uint8Array(32768).fill(0xea);
const descriptor = identifyMedia(raw.subarray(0, 16), "test.a52", raw.length);
const cart = cartridgeBytes(raw, descriptor);
assert.equal(cart.length, raw.length + 16);
assert.equal(new DataView(cart.buffer).getUint32(4), 4);
assert.equal(new DataView(cart.buffer).getUint32(8), 32768 * 0xea);
assert.equal(identifyMedia(cart).machine, "5200");
assert.throws(() => identifyMedia(cart.subarray(0, 20)), /size/);
const damaged = cart.slice();
damaged[16] ^= 1;
assert.throws(
  () => cartridgeBytes(damaged, identifyMedia(damaged)),
  /checksum/,
);
assert.equal(cartridgeBytes(cart, identifyMedia(cart)), cart);
assert.throws(
  () => identifyMedia(new Uint8Array(16384), "ambiguous.a52"),
  /mapping/,
);
assert.equal(identifyMedia(Uint8Array.from([255, 255, 0, 32, 1, 32])).type, 2);
assert.equal(
  identifyMedia(Uint8Array.from([0x96, 2, ...Array(14).fill(0)])).type,
  1,
);
assert.throws(() => identifyMedia(new Uint8Array(20)), /Choose/);
console.log(
  "Verified computer media and 5200 cartridge headers/mapping checks.",
);
