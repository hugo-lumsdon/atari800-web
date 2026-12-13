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
        for (const state of ["default", "alternate", "comedian"]) {
          await photo.evaluate(img => img.decode());
          const name = (await photo.getAttribute("src")).split("/").pop();
          console.log(scene, state, name);
          if (process.env.PREVIEW)
            await page.screenshot({path: process.env.PREVIEW + "/" + scene + "-" + state + ".png"});
          await frame.click({ timeout: 4000 });
          assert.equal(await photo.getAttribute("src") === original, state === "comedian");
          assert.ok(await page.evaluate(() => document.activeElement === document.querySelector("canvas")));
        }
      }
    }
  }
  await frame.click();
  await frame.click();
  await page.reload();
  await page.waitForFunction(() => document.querySelector("#status").textContent === "Running");
  assert.equal(await photo.getAttribute("src"), "portraits/mayall.webp");
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
