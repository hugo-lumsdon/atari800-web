/** The review photographs must remain identical to their original Git blobs. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
const base = new URL("../preview/", import.meta.url);
const sources = JSON.parse(
  await readFile(new URL("sources.json", base), "utf8"),
);
assert.equal(sources.length, 12);
for (const source of sources) {
  const bytes = await readFile(new URL(source.file, base));
  const original = execFileSync(
    "git",
    ["show", `${source.originalCommit}:${source.originalPath}`],
    { maxBuffer: 30 * 1024 * 1024 },
  );
  assert.ok(bytes.equals(original), source.id + ": photograph changed");
  assert.equal(createHash("sha256").update(bytes).digest("hex"), source.sha256);
  assert.equal(source.status, "Unapproved");
}
const html = await readFile(new URL("index.html", base), "utf8");
assert.ok(
  !/<canvas|matrix3d|perspective\(|skew\(|scaleX\(|scaleY\(/i.test(html),
  "The source review must not reconstruct hardware",
);
console.log(
  "12 unapproved source photos are byte-identical to their original Git blobs.",
);
