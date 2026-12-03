import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const equipment = dirname(fileURLToPath(import.meta.url));
const web = resolve(equipment, "../../web");
const read = (path) => JSON.parse(readFileSync(path, "utf8"));
const plan = read(join(equipment, "scene-components.json"));
const scenes = read(join(web, "scenes.json")).scenes;
const packages = read(join(web, "hardware/manifest.json")).packages;
const cutouts = read(join(equipment, "cutouts.json"));
const regionalDisplays = {
  PAL: new Set(["pye-ct205-pal-tv.jpg", "barco-ctvm2-51.jpg"]),
  NTSC: new Set(["sony-cvm-1225.jpg", "rca-xl100-emr350e.jpg"]),
};

assert.deepEqual(Object.keys(plan.scenes).sort(), Object.keys(scenes).sort());
for (const [id, scene] of Object.entries(plan.scenes)) {
  assert.ok(
    regionalDisplays[scene.region]?.has(scene.display),
    id + " regional display",
  );
  const sources = {
    display: scene.display,
    ...plan.models[scene.model],
  };
  for (const [role, source] of Object.entries(sources)) {
    const original = cutouts[source]?.source || source;
    assert.ok(existsSync(join(equipment, original)), id + " source photograph");
    assert.equal(
      packages[scenes[id].components[role]].source,
      original,
      id + " " + role,
    );
  }
  if (scene.model === "800")
    assert.equal(sources.drive, "atari-810-frontal.jpg");
  if (["800xl", "130xe"].includes(scene.model))
    assert.equal(sources.drive, "atari-1050-frontal.jpg");
  if (scene.model === "5200") {
    assert.equal(scene.region, "NTSC");
    assert.ok(!sources.computer && !sources.drive);
  }
}
console.log(
  `Verified photographed equipment sources for ${Object.keys(scenes).length} component scenes.`,
);
