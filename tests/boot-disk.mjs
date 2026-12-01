// One Atari boot sector at $0600. Show one background colour per input state.
// Read GTIA TRIG0 and PIA PORTA directly so held direction + fire is observable.
import { writeFileSync } from "node:fs";
const disk = Buffer.alloc(16 + 720 * 128);
disk.set([0x96, 0x02, 0x80, 0x16, 0x80, 0], 0);
disk.set(
  [
    0, 1, 0, 6, 0, 6, 0xad, 0, 0xd3, 0x29, 0x0f, 0x0a, 0x0a, 0x0a, 0x0d, 0x10,
    0xd0, 0x0a, 0x8d, 0x1a, 0xd0, 0x4c, 6, 6,
  ],
  16,
);
writeFileSync(process.argv[2], disk);
