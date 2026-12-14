import { chromium } from "playwright";
import assert from "node:assert/strict";

const browser = await chromium.launch({
  channel: process.env.PLAYWRIGHT_CHANNEL,
  executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH,
});
const page = await browser.newPage({ viewport: { width: 1672, height: 941 } });
const errors = [];
page.on("pageerror", error => errors.push(error.message));

try {
  await page.goto(process.env.PLAYER_URL || "http://127.0.0.1:8080/");
  await page.waitForFunction(() => document.querySelector("#status").textContent === "Running");
  await page.waitForFunction(() => document.querySelector("canvas").getContext("2d").getImageData(140, 100, 1, 1).data[2] > 30);
  await page.click("#cancelSwitch");
  const frame = page.locator("#portrait");
  const photo = frame.locator("img");
  for (const [model, prefix] of [["800","800"], ["xl","800xl"], ["xe","130xe"]]) {
    for (const region of ["ntsc","pal"]) {
      for (const display of ["tv","monitor"]) {
        const scene = [prefix, region, display].join("-");
        // Exercise the same change handlers as the right-click settings panel.
        await page.evaluate(({model, region, display}) => {
          for (const [id, value] of [["machine", model], ["video", region], ["scan", display === "tv"]]) {
            const field = document.getElementById(id);
            if (id === "scan") field.checked = value;
            else field.value = value;
            field.dispatchEvent(new Event("change", { bubbles: true }));
          }
        }, {model, region, display});
        await page.locator("#scene").evaluate(img => img.decode());
        assert.equal(await page.locator("#stage").getAttribute("data-scene"), scene);
        const original = await photo.getAttribute("src");
        const count = region === "ntsc" && model !== "800" ? 6 : 7;
        const seen = new Set();
        for (let state = 0; state < count; state++) {
          await photo.evaluate(img => img.decode());
          const name = (await photo.getAttribute("src")).split("/").pop();
          assert.ok(!seen.has(name));
          seen.add(name);
          if (count === 6 && state === 1) assert.equal(name, "jackson.webp");
          console.log(scene, state, name);
          if (process.env.PREVIEW)
            await page.screenshot({path: process.env.PREVIEW + "/" + scene + "-" + state + ".png"});
          await frame.click({ timeout: 4000 });
          assert.equal(await photo.getAttribute("src") === original, state === count - 1);
          assert.ok(await page.evaluate(() => document.activeElement === document.querySelector("canvas")));
        }
      }
    }
  }
  for (let i = 0; i < 3; i++) await frame.click();
  await page.evaluate(() => {
    const scan = document.querySelector("#scan");
    scan.checked = false;
    scan.dispatchEvent(new Event("change", { bubbles: true }));
  });
  assert.equal(await photo.getAttribute("src"), "portraits/diana.webp");
  await page.reload();
  await page.waitForFunction(() => document.querySelector("#status").textContent === "Running");
  assert.equal(await photo.getAttribute("src"), "portraits/diana.webp");
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
