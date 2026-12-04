import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, mkdir } from "node:fs/promises";
import { chromium } from "playwright";

const base = new URL("../preview/800xl-uk/", import.meta.url);
const manifest = JSON.parse(
  await readFile(new URL("sources.json", base), "utf8"),
);

// Verify that the browser is being given the reviewed source photographs,
// rather than re-encoded, repainted or geometrically corrected substitutes.
for (const item of manifest.items) {
  const bytes = await readFile(new URL(item.file, base));
  assert.equal(createHash("sha256").update(bytes).digest("hex"), item.sha256);
}

const browser = await chromium.launch({
  channel: process.env.PLAYWRIGHT_CHANNEL,
  executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH,
});

try {
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));

  for (const width of [1672, 1440, 760]) {
    await page.setViewportSize({ width, height: 1250 });
    await page.goto(new URL("index.html", base).href);
    await page.locator(".room").evaluate((image) => image.decode());

    const geometry = await page
      .locator(".equipment")
      .evaluateAll(async (items) => {
        const bounds = document.querySelector(".setup").getBoundingClientRect();
        return Promise.all(
          items.map(async (item) => {
            const image = item.querySelector(":scope > image");
            const probe = new Image();
            probe.src = new URL(
              image.getAttribute("href"),
              document.baseURI,
            ).href;
            await probe.decode();
            const box = item.getBoundingClientRect();
            const css = getComputedStyle(item);
            const imageCSS = getComputedStyle(image);
            return {
              name: item.classList[1],
              file: image.getAttribute("href"),
              nw: probe.naturalWidth,
              nh: probe.naturalHeight,
              w: box.width,
              h: box.height,
              contained:
                box.left >= bounds.left - 1 &&
                box.top >= bounds.top - 1 &&
                box.right <= bounds.right + 1 &&
                box.bottom <= bounds.bottom + 1,
              transforms: [css.transform, imageCSS.transform],
              filters: [css.filter, imageCSS.filter],
            };
          }),
        );
      });

    assert.equal(geometry.length, 4);
    for (const item of geometry) {
      const source = manifest.items.find(
        (candidate) => candidate.id === item.name,
      );
      assert.ok(source, item.name);
      assert.equal(item.file, source.file);
      assert.equal(item.nw, source.width);
      assert.equal(item.nh, source.height);
      assert.ok(
        Math.abs(item.h - (item.w * item.nh) / item.nw) < 1,
        `${item.name}: stretched`,
      );
      assert.ok(item.contained, `${item.name}: cropped by scene`);
      assert.deepEqual(item.transforms, ["none", "none"]);
      assert.deepEqual(item.filters, ["none", "none"]);
    }

    await page
      .getByRole("button", { name: "Show original photo edges" })
      .click();
    assert.equal(
      await page
        .locator(".setup")
        .evaluate((node) => node.classList.contains("originals")),
      true,
    );
    for (const image of await page.locator(".equipment > image").all()) {
      assert.equal(
        await image.evaluate((node) => getComputedStyle(node).clipPath),
        "none",
      );
      assert.equal(
        await image.evaluate((node) => getComputedStyle(node).maskImage),
        "none",
      );
    }
    await page
      .getByRole("button", { name: "Show original photo edges" })
      .click();

    await mkdir("preview-captures", { recursive: true });
    await page
      .locator(".setup")
      .screenshot({ path: `preview-captures/800xl-uk-${width}.png` });
  }
  assert.deepEqual(errors, []);
  console.log(
    "UK candidate: four original source hashes and native aspect ratios verified at 1672, 1440 and 760px; comparison switch passed.",
  );
} finally {
  await browser.close();
}
