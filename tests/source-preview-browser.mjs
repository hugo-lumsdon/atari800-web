import assert from "node:assert/strict";
import { chromium } from "playwright";
import { mkdir } from "node:fs/promises";
const browser = await chromium.launch({
  channel: process.env.PLAYWRIGHT_CHANNEL,
  executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH,
});
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 1000 },
  });
  await page.goto(new URL("../preview/index.html", import.meta.url).href);
  const photos = page.locator("article img");
  assert.equal(await photos.count(), 12);
  for (const photo of await photos.all()) {
    await photo.scrollIntoViewIfNeeded();
    const dimensions = await photo.evaluate(async (image) => {
      await image.decode();
      const rect = image.getBoundingClientRect();
      const css = getComputedStyle(image);
      return {
        src: image.getAttribute("src"),
        w: rect.width,
        h: rect.height,
        nw: image.naturalWidth,
        nh: image.naturalHeight,
        transform: css.transform,
        filter: css.filter,
      };
    });
    assert.ok(dimensions.nw > 0 && dimensions.nh > 0);
    assert.ok(
      Math.abs(dimensions.h - (dimensions.w * dimensions.nh) / dimensions.nw) <
        1,
      dimensions.src + " was stretched",
    );
    assert.equal(dimensions.transform, "none");
    assert.equal(dimensions.filter, "none");
  }
  await page.evaluate(() => scrollTo(0, 0));
  await mkdir("preview-captures", { recursive: true });
  await page.screenshot({
    path: "preview-captures/source-review.png",
    fullPage: true,
  });
  console.log(
    "All 12 original source assets display at their native aspect ratios without transforms or filters.",
  );
} finally {
  await browser.close();
}
