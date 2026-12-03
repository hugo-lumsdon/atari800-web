import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { atariKeyCodes, keyboardAction } from "../web/atari-keys.mjs";

// Check the physical keyboard table against the verified upstream release used
// for this build, including all four modifier combinations. Do not duplicate
// expected numeric codes in the test.
const version = readFileSync("versions.env", "utf8").match(
  /^ATARI800_VERSION=(.+)$/m,
)[1];
const header = execFileSync(
  "tar",
  [
    "xOf",
    `.cache/atari800-${version}-src.tgz`,
    `atari800-${version}/src/akey.h`,
  ],
  { encoding: "utf8" },
);
const definitions = Object.fromEntries(
  [...header.matchAll(/^#define\s+(AKEY_\w+)\s+(0x[0-9a-f]+)/gm)].map(
    ([, name, value]) => [name, Number(value)],
  ),
);
const names = {
  Esc: "ESCAPE",
  Return: "RETURN",
  Tab: "TAB",
  Backspace: "BACKSPACE",
  Space: "SPACE",
  Caps: "CAPSTOGGLE",
  Inverse: "ATARI",
  Help: "HELP",
  "<": "LESS",
  ">": "GREATER",
  "=": "EQUAL",
  "-": "MINUS",
  "+": "PLUS",
  "*": "ASTERISK",
  "/": "SLASH",
  ";": "SEMICOLON",
  ",": "COMMA",
  ".": "FULLSTOP",
};
for (const [name, code] of Object.entries(atariKeyCodes)) {
  const symbol = "AKEY_" + (names[name] || name.toLowerCase());
  assert.equal(
    code,
    definitions[symbol],
    name + " matches upstream keyboard matrix",
  );
  for (const shift of [false, true])
    for (const control of [false, true]) {
      const expected =
        code |
        (shift ? definitions.AKEY_SHFT : 0) |
        (control ? definitions.AKEY_CTRL : 0);
      const action = keyboardAction(name, shift, control);
      assert.deepEqual(action, [expected === 0 ? 108 : 0, expected, 0]);
    }
}
const catalog = JSON.parse(readFileSync("web/hardware/manifest.json", "utf8"));
const consoleKeys = new Set([
  "Shift",
  "Ctrl",
  "Break",
  "Start",
  "Select",
  "Option",
  "Reset",
]);
for (const item of Object.values(catalog.packages).filter(
  (item) => item.role === "computer",
)) {
  for (const [name] of item.keys)
    assert.ok(
      name in atariKeyCodes || consoleKeys.has(name),
      item.source + ": unmapped " + name,
    );
}
assert.equal(
  keyboardAction("Backspace", true)[1],
  definitions.AKEY_DELETE_LINE,
);
assert.equal(keyboardAction("Tab", true)[1], definitions.AKEY_SETTAB);
assert.equal(keyboardAction("Caps", true)[1], definitions.AKEY_CAPSLOCK);
console.log(
  `Verified ${Object.keys(atariKeyCodes).length} matrix keys and modifier combinations against upstream, plus every supported computer key.`,
);
