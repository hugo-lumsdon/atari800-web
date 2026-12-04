/** Structural calibration checks. These do not certify photographic accuracy. */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { homography, project, projectedKeys, resolveFace } from './projection.mjs';

const directory = new URL('./', import.meta.url);
const readJSON = async (name) => JSON.parse(await readFile(new URL(name, directory), 'utf8'));
const [inventory, atlas] = await Promise.all([readJSON('review.json'), readJSON('key-atlas.json')]);
const release = process.argv.includes('--release');
const expectedParts = ['computer', 'display', 'drive', 'joystick'];
const pending = [];
let keyCount = 0;

assert.equal(Object.keys(inventory.scenes).length, 12, 'Every original scene must be retained');
for (const [id, source] of Object.entries(inventory.sources)) {
  assert.ok(source.model && source.url && source.licence, `${id}: missing photograph attribution`);
  const bytes = await readFile(new URL(source.file, directory));
  assert.ok(bytes.length > 0, `${id}: empty photograph`);
  assert.ok(source.size.every((value) => Number.isFinite(value) && value > 0), `${id}: invalid source dimensions`);
}

for (const [id, scene] of Object.entries(inventory.scenes)) {
  const baseline = await readFile(new URL(`../../web/backgrounds/${id}.webp`, directory));
  assert.equal(createHash('sha256').update(baseline).digest('hex'), scene.referenceSha256, `${id}: original composition changed`);
  assert.ok(scene.fill?.outlines.length > 0, `${id}: missing equipment removal masks`);
  await readFile(new URL(scene.fill.file, directory));
  assert.equal(scene.devices.filter((device) => device.id === 'computer').length, 1, `${id}: missing or duplicated computer`);

  for (const device of scene.devices) {
    const source = inventory.sources[device.source];
    assert.ok(source, `${id}: unknown source ${device.source}`);
    for (const placement of device.faces) {
      const face = resolveFace(source, placement);
      if (face.photo) assert.ok(inventory.sources[face.photo], `${id}: missing face photograph`);
      const matrix = homography(face.source, face.destination);
      face.source.forEach((point, index) => {
        const projected = project(matrix, point);
        const target = face.destination[index];
        assert.ok(Math.hypot(projected[0] - target[0], projected[1] - target[1]) < .001, `${id}: face misses its original camera landmarks`);
      });
    }
  }

  const computer = scene.devices.find((device) => device.id === 'computer');
  const source = inventory.sources[computer.source];
  const model = atlas.models[source.keyboard];
  const keys = projectedKeys(source, computer, atlas);
  const expectedConsole = source.keyboard === '800' ? 4 : 5;
  assert.equal(keys.filter((key) => key.kind === 'keyboard').length, 57, `${id}: incomplete physical keyboard`);
  assert.equal(keys.filter((key) => key.kind === 'console').length, expectedConsole, `${id}: incomplete console keys`);
  assert.equal(new Set(keys.map((key) => key.id)).size, keys.length, `${id}: duplicate physical key IDs`);
  assert.equal(keys.filter((key) => key.label === 'Shift').length, 2, `${id}: both Shift keys are required`);
  for (const label of ['Esc', 'Break', 'Return', 'Space', 'Ctrl', 'Inverse', 'Caps', 'Backspace']) {
    assert.equal(keys.filter((key) => key.label === label).length, 1, `${id}: duplicate or missing ${label}`);
  }
  for (const key of keys) {
    assert.ok(key.outline.every(([x,y]) => Number.isFinite(x) && Number.isFinite(y) && x >= 0 && y >= 0 && x < scene.referenceSize[0] && y < scene.referenceSize[1]), `${id}: ${key.label} projects outside the scene`);
  }
  keyCount += keys.length;
  const missing = expectedParts.filter((part) => !scene.replacedParts.includes(part));
  if (!scene.approved || missing.length || model.keys.some((key) => !key.visuallyReviewed)) {
    pending.push(`${id}: ${missing.length ? `real ${missing.join('/')} still required; ` : ''}visual and input acceptance pending`);
  }
}

// Catch accidental singular transforms instead of silently drawing an empty face.
assert.throws(() => homography([[0,0],[0,0],[0,0],[0,0]], [[0,0],[1,0],[1,1],[0,1]]), /Degenerate/);
console.log(`Structural checks passed: 12 unchanged compositions, ${keyCount} projected physical keys, shared source-face calibration.`);
console.log(`Visual acceptance: ${12 - pending.length}/12. Structural checks do not establish visual fidelity or emulator input correctness.`);
if (release && pending.length) {
  console.error('RELEASE BLOCKED\n' + pending.join('\n'));
  process.exitCode = 1;
}
