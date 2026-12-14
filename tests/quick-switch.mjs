import assert from "node:assert/strict";
import { chromium } from "playwright";

const browser = await chromium.launch({
  channel: process.env.PLAYWRIGHT_CHANNEL,
  executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH,
});

try {
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.goto(process.env.PLAYER_URL || "http://127.0.0.1:8080/");
  const open = () => page.click("#quickSwitch", { timeout: 8000 });
  const pick = value => page.check('#switchPanel input[value="' + value + '"]');
  await page.waitForSelector("#switchPanel[open]");
  if (process.env.PREVIEW) await page.screenshot({path: process.env.PREVIEW});
  await pick("xe");
  await pick("screen");
  await page.keyboard.press("Escape");
  assert.equal(await page.inputValue("#machine"), "xl");
  assert.equal(await page.inputValue("#view"), "room");

  await page.reload();
  await page.waitForFunction(() => document.querySelector("#status").textContent === "Running");
  assert.equal(await page.isVisible("#switchPanel"), false);
  for (const view of ["receiver", "room", "screen"]) {
    await open();
    await pick(view);
    assert.equal(await page.textContent("#applySwitch"), "Apply");
    await page.click("#applySwitch");
    assert.equal(await page.getAttribute("main", "data-view"), view);
  }

  await page.evaluate(() => {
    window.restarts = 0;
    document.querySelector("#power").addEventListener("click", () => window.restarts++);
  });
  for (const engine of ["atari800", "altirra"]) {
    for (const model of ["xl", "800", "xe"]) {
      for (const region of ["pal", "ntsc"]) {
        for (const display of ["monitor", "tv"]) {
          await open();
          for (const choice of [engine, model, region, display]) await pick(choice);
          const live = display === "tv";
          if (live) {
            assert.equal(await page.textContent("#applySwitch"), "Apply");
            await page.evaluate(() => document.querySelector("#power").addEventListener(
              "click", () => { window.unexpectedBoot = true; }, { once: true, signal: (window.guard = new AbortController()).signal }
            ));
          }
          await page.click("#applySwitch");
          await page.waitForFunction(() => document.querySelector("#status").textContent === "Running");
          if (live) {
            assert.ok(await page.evaluate(() => {
              window.guard.abort();
              return !window.unexpectedBoot;
            }));
          }
          assert.equal(await page.inputValue("#engine"), engine);
          assert.equal(await page.inputValue("#machine"), model);
          assert.equal(await page.inputValue("#video"), region);
          const scene = (model === "800" ? model : model === "xl" ? "800xl" : "130xe") + "-" + region + "-" + display;
          await page.waitForFunction(id => {
            const image = document.querySelector("#scene");
            return image.src.includes(id + ".webp") && image.complete && image.naturalWidth;
          }, scene);
          const core = engine === "altirra" ? "Altirra" : "Atari800";
          const era = { xl: "Early 1980s", 800: "Late 1970s", xe: "Mid 1980s" }[model];
          const country = region === "pal" ? "British" : "American";
          assert.equal(await page.title(), core + " · " + era + " " + country);
          console.log(engine, scene);
        }
      }
    }

    await page.evaluate(() => { window.restarts = 0; });
    for (const [index, model] of ["xl", "800", "xe"].entries()) {
      await page.click("#tube", { button: "right" });
      await page.click("#viewSettings");
      await page.locator("#settingsFlyout").getByRole("button", { name: "Machine", exact: true }).click();
      await page.selectOption("#machine", model);
      if (index === 2) await page.click("#settingsBack");
      assert.equal(await page.evaluate(() => window.restarts), index);
      if (index === 0) await page.click('[aria-label="Close settings"]');
      else await page.keyboard.press("Escape");
      await page.waitForFunction(count => window.restarts === count &&
        document.querySelector("#status").textContent === "Running", index + 1, {timeout: 5000});
      assert.ok((await page.title()).includes(["Early 1980s", "Late 1970s", "Mid 1980s"][index]));
      console.log(engine, "restart on close", model);
    }
  }
  await page.reload();
  await page.waitForFunction(() => document.querySelector("#status").textContent === "Running");
  assert.equal(await page.title(), "Altirra · Mid 1980s American");
  await open();
  for (const value of ["altirra", "xe", "ntsc", "tv", "screen"])
    assert.ok(await page.isChecked('#switchPanel input[value="' + value + '"]'));
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
