import assert from "node:assert/strict";
import { chromium } from "playwright";

const browser = await chromium.launch({
  channel: process.env.PLAYWRIGHT_CHANNEL,
  executablePath: process.env.PLAYWRIGHT_EXECUTABLE,
});
try {
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(process.env.PLAYER_URL || "http://127.0.0.1:8080/");
  await page.waitForFunction(
    () => document.getElementById("status").textContent === "Running",
  );
  const colour = () =>
    [
      ...document
        .querySelector("canvas")
        .getContext("2d")
        .getImageData(3, 110, 1, 1).data,
    ].join(",");
  for (const model of ["800", "xl", "xe"])
    for (const video of ["pal", "ntsc"]) {
      await page.locator("#tube").click({ button: "right" });
      await page.locator("#viewSettings").click();
      await page
        .locator("#settingsFlyout")
        .getByRole("button", { name: "Machine", exact: true })
        .click();
      await page.getByLabel("Model", { exact: true }).selectOption(model);
      await page.getByLabel("Video standard").selectOption(video);
      await page.getByRole("button", { name: "Restart with settings" }).click();
      await page.waitForFunction(
        () => document.getElementById("status").textContent === "Running",
      );
      await page.waitForTimeout(3500);
      const rate = parseFloat(await page.locator("#target").textContent());
      assert.ok(
        video === "pal" ? rate > 49 && rate < 51 : rate > 59 && rate < 61,
        "Native video timing: " + model + " " + video,
      );
      const screen = page.locator("canvas").first();
      await screen.focus();
      await page.keyboard.type("poke 712,70", { delay: 55 });
      await page.keyboard.press("Enter");
      await page.waitForTimeout(250);
      const first = await page.evaluate(colour);
      for (const name of "POKE 712,198".split("")) {
        await page
          .locator("#keyboard")
          .getByRole("button", {
            name: name === " " ? "Space" : name,
            exact: true,
          })
          .click();
        await page.waitForTimeout(45);
      }
      await page
        .locator("#keyboard")
        .getByRole("button", { name: "Return", exact: true })
        .click();
      await page.waitForTimeout(250);
      assert.notEqual(
        await page.evaluate(colour),
        first,
        "Photo keys control real BASIC on " + model + " " + video,
      );
      await screen.focus();
      await page.keyboard.type("10 poke 712,70:goto 10", { delay: 45 });
      await page.keyboard.press("Enter");
      await page.keyboard.type("run", { delay: 60 });
      await page.keyboard.press("Enter");
      await page.waitForTimeout(300);
      assert.equal(await page.evaluate(colour), first);
      await page.keyboard.press("F5");
      await page.waitForFunction(
        (old) =>
          [
            ...document
              .querySelector("canvas")
              .getContext("2d")
              .getImageData(3, 110, 1, 1).data,
          ].join(",") !== old,
        first,
      );
      console.log(
        "Verified real cold boot, physical keys and Reset:",
        model,
        video,
      );
    }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
