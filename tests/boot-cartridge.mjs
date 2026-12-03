// Original 5200 I/O diagnostic. No commercial game or firmware data is bundled.
// Show keypad, primary fire and upper fire as distinct background colours.
import { writeFileSync } from "node:fs";
import { cartridgeBytes } from "../web/media.mjs";

const code = [];
const labels = new Map();
const fixups = [];
const emit = (...bytes) => code.push(...bytes);
const label = (name) => labels.set(name, code.length);
const branch = (opcode, name) => {
  emit(opcode, 0);
  fixups.push([code.length - 1, name, true]);
};
const jump = (name) => {
  emit(0x4c, 0, 0);
  fixups.push([code.length - 2, name, false]);
};

emit(0x78); // SEI
emit(0xa9, 0, 0x8d, 0x0e, 0xd4); // Disable ANTIC NMIs and display DMA.
emit(0x8d, 0, 0xd4);
emit(0xa9, 3, 0x8d, 0x0f, 0xe8); // Enable POKEY keyboard scanning.
label("loop");
emit(0xad, 0x10, 0xc0); // GTIA TRIG0: lower fire button.
branch(0xf0, "primary");
emit(0xad, 0x0f, 0xe8, 0x29, 8); // POKEY SKSTAT: upper fire button.
branch(0xf0, "secondary");
emit(0xad, 9, 0xe8, 0x29, 0x1f); // Mask the alternating 5200 keyboard scan line.
emit(0x09, 0x40);
jump("paint");
label("primary");
emit(0xa9, 0x8a);
jump("paint");
label("secondary");
emit(0xa9, 0xda);
label("paint");
emit(0x8d, 0x1a, 0xc0); // Write once, after choosing the input state.
jump("loop");

for (const [at, name, relative] of fixups) {
  const offset = labels.get(name);
  if (offset === undefined)
    throw new Error("Missing diagnostic label: " + name);
  if (relative) code[at] = (offset - at - 1) & 255;
  else {
    code[at] = offset & 255;
    code[at + 1] = (0x4000 + offset) >> 8;
  }
}
const rom = new Uint8Array(32768).fill(0xff);
rom.set(code);
rom.fill(0x40, 0x7fe8, 0x7ffc);
rom.set([0x59, 0x59, 0, 0x40], 0x7ffc); // Year and entry point, as in cc65's cartridge layout.
writeFileSync(
  process.argv[2],
  cartridgeBytes(rom, { cartType: 4, header: false }),
);
