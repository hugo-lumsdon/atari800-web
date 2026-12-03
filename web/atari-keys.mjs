// The 800/XL/XE share the POKEY keyboard matrix. These are the electrical key
// codes from Atari800's akey.h, not PC key positions or guessed ASCII symbols.
export const atariKeyCodes = Object.freeze({
  ...Object.fromEntries(
    "ABCDEFGHIJKLMNOPQRSTUVWXYZ"
      .split("")
      .map((name, i) => [
        name,
        [
          0x3f, 0x15, 0x12, 0x3a, 0x2a, 0x38, 0x3d, 0x39, 0x0d, 0x01, 0x05,
          0x00, 0x25, 0x23, 0x08, 0x0a, 0x2f, 0x28, 0x3e, 0x2d, 0x0b, 0x10,
          0x2e, 0x16, 0x2b, 0x17,
        ][i],
      ]),
  ),
  ...Object.fromEntries(
    "0123456789"
      .split("")
      .map((name, i) => [
        name,
        [0x32, 0x1f, 0x1e, 0x1a, 0x18, 0x1d, 0x1b, 0x33, 0x35, 0x30][i],
      ]),
  ),
  Esc: 0x1c,
  Return: 0x0c,
  Tab: 0x2c,
  Backspace: 0x34,
  Space: 0x21,
  Caps: 0x3c,
  Inverse: 0x27,
  Help: 0x11,
  "<": 0x36,
  ">": 0x37,
  "=": 0x0f,
  "-": 0x0e,
  "+": 0x06,
  "*": 0x07,
  "/": 0x26,
  ";": 0x02,
  ",": 0x20,
  ".": 0x22,
});

export function keyboardAction(name, shift = false, control = false) {
  const base = atariKeyCodes[name];
  if (base === undefined) throw new Error("Unmapped Atari key: " + name);
  const code = base | (shift ? 0x40 : 0) | (control ? 0x80 : 0);
  // libatari800 reserves zero for "no raw key". Its character path produces
  // the real zero-valued L matrix code without altering the public ABI.
  return [code === 0 ? 108 : 0, code, 0];
}
