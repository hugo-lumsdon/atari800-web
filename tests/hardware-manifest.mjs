/** Exported calibrations must match the authoring data byte for byte in meaning. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { sceneGeometry } from "../web/hardware-scene.mjs";
const json = async (path) =>
  JSON.parse(await readFile(new URL(path, import.meta.url), "utf8"));
const [authoring, runtime, atlas, exportedAtlas] = await Promise.all([
  json("../artwork/separation/review.json"),
  json("../web/hardware/scenes.json"),
  json("../artwork/separation/key-atlas.json"),
  json("../web/hardware/key-atlas.json"),
]);
assert.deepEqual(
  atlas,
  exportedAtlas,
  "The browser key atlas is stale; run the Go artwork exporter",
);
for (const [id, source] of Object.entries(authoring.sources)) {
  assert.deepEqual(
    { ...source, file: `./hardware/photos/${id}.jpg` },
    runtime.sources[id],
    `Stale browser source ${id}`,
  );
  await readFile(
    new URL("../web/" + runtime.sources[id].file, import.meta.url),
  );
}
let keys = 0,
  controls = 0;
for (const [id, scene] of Object.entries(authoring.scenes)) {
  assert.deepEqual(
    {
      ...scene,
      fill: { ...scene.fill, file: `./hardware/photos/room-${id}.jpg` },
    },
    runtime.scenes[id],
    `Stale browser scene ${id}`,
  );
  const map = sceneGeometry(runtime, exportedAtlas, id);
  assert.equal(map.keys.length, id.startsWith("800-") ? 61 : 62);
  assert.ok(map.drive && map.driveLamp && map.badge && map.glass.length === 4);
  assert.equal(
    new Set(map.dials.map((d) => d.label)).size,
    map.dials.length,
    `${id} duplicated controls`,
  );
  keys += map.keys.length;
  controls += map.dials.length;
}
console.log(
  `Authoring/runtime match: 12 scenes, ${keys} physical keys, ${controls} photographed controls`,
);
