import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { resolveScene } from "../web/photo-scene.mjs";

const web = fileURLToPath(new URL("../web/", import.meta.url));
const read = (name) => JSON.parse(readFileSync(resolve(web, name), "utf8"));
const definitions = read("scenes.json");
const catalog = read("hardware/manifest.json");
const seen = new Map();

for (const id of Object.keys(definitions.scenes)) {
  const scene = resolveScene(id, definitions, catalog);
  assert.ok(
    existsSync(resolve(web, scene.background.image)),
    id + " background",
  );
  assert.ok(
    !scene.background.image.includes(id),
    "Background must not contain hardware variants",
  );
  for (const item of Object.values(scene.hardware)) {
    assert.ok(existsSync(resolve(web, item.image)), item.id + " photograph");
    assert.ok(!/apple|commodore/i.test(item.source), "Excluded hardware brand");
    const original = seen.get(item.id);
    if (original) {
      assert.equal(original.image, item.image, "Reuse the identical photo");
      assert.deepEqual(
        original.bounds,
        item.bounds,
        "Reuse identical size and position",
      );
    }
    seen.set(item.id, item);
  }
  const count = id.startsWith("5200-") ? 18 : id.startsWith("800-") ? 61 : 62;
  assert.equal(scene.keys.length, count, id + " key inventory");
  if (id.startsWith("5200-")) {
    assert.ok(!scene.hardware.drive && !scene.hardware.computer);
    assert.equal(scene.keyRole, "controller");
    assert.ok(id.includes("-ntsc-"));
  }
  for (const [, polygon] of scene.keys) {
    assert.ok(
      polygon.every(([x, y]) => x >= 0 && x <= 330 && y >= 0 && y <= 305),
    );
  }
}

// Missing references must fail explicitly instead of showing mismatched controls.
const invalid = structuredClone(definitions);
const first = Object.keys(invalid.scenes)[0];
invalid.scenes[first].components.display = "missing-display";
assert.throws(
  () => resolveScene(first, invalid, catalog),
  /Invalid hardware package/,
);
console.log(
  `Verified ${Object.keys(definitions.scenes).length} layered scenes and ${seen.size} shared hardware packages.`,
);
