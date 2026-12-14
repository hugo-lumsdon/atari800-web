import assert from "node:assert/strict";
import { chromium } from "playwright";

const browser = await chromium.launch({
  channel: process.env.PLAYWRIGHT_CHANNEL,
  executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH,
});
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on("pageerror", error => errors.push(error.message));

async function running(engine) {
  await page.waitForFunction(name => document.title.startsWith(name + " ·") &&
    document.querySelector("#status").textContent === "Running", engine);
  await page.waitForFunction(() => document.querySelector("canvas")
    .getContext("2d").getImageData(150, 120, 1, 1).data[2] > 30);
}

async function switchTo(value, name) {
  await page.click("#quickSwitch");
  await page.check('#switchPanel input[value="' + value + '"]');
  await page.click("#applySwitch");
  await running(name);
}

async function menu(alt) {
  await page.click("#tube", { button: "right" });
  await page.hover("#viewSettings");
  await page.waitForSelector("#settingsFlyout:not([hidden])");
  const choice = page.locator("#settingsFlyout button", { hasText: "Altirra" });
  assert.equal(await choice.isVisible(), alt);
  if (alt) await choice.click();
  else await page.keyboard.press("Escape");
}

const values = () => page.locator("#altOptions input, #altOptions select").evaluateAll(
  fields => fields.map(field => field.type === "checkbox" ? field.checked : field.value)
);
const selected = [false, true, true, "1", "5", "2", "2"];

try {
  await page.goto(process.env.PLAYER_URL || "http://127.0.0.1:8080/");
  await page.click("#cancelSwitch");
  await running("Atari800");
  await menu(false);
  await switchTo("altirra", "Altirra");
  await menu(true);
  assert.deepEqual(await values(), [true, false, false, "0", "0", "0", "0"]);
  for (const id of ["altFast", "altStereo", "altDrive"]) await page.click("#" + id);
  await page.selectOption("#altQuality", "1");
  await page.selectOption("#altArtifact", "5");
  await page.selectOption("#altFilters", "2");
  await page.selectOption("#altCrop", "2");
  assert.deepEqual(await values(), selected);
  if (process.env.OPTIONS_PREVIEW) await page.screenshot({ path: process.env.OPTIONS_PREVIEW });
  assert.ok(await page.locator("#panel").evaluate(p =>
    p.scrollWidth <= p.clientWidth && p.scrollHeight <= p.clientHeight + 1), "Settings clipped");
  await page.click("#altRestart");
  await page.waitForSelector("#panel", { state: "hidden" });
  await running("Altirra");
  await page.reload();
  await running("Altirra");
  await menu(true);
  assert.deepEqual(await values(), selected);
  await page.keyboard.press("Escape");
  await switchTo("atari800", "Atari800");
  await menu(false);
  await switchTo("altirra", "Altirra");
  await menu(true);
  assert.deepEqual(await values(), selected);
  assert.deepEqual(errors, []);
  console.log("Altirra settings survived restart, reload and switching through Atari800");
} finally {
  await browser.close();
}
