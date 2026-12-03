import assert from "node:assert/strict";
import { chromium } from "playwright";

const browser = await chromium.launch({
  channel: process.env.PLAYWRIGHT_CHANNEL,
  executablePath: process.env.PLAYWRIGHT_EXECUTABLE,
});
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 1000 },
  });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(process.env.PLAYER_URL || "http://127.0.0.1:8080/");
  await page.waitForFunction(
    () => document.getElementById("status").textContent === "Running",
  );
  await page.locator("#file").setInputFiles(process.argv[2]);
  await page.evaluate(() => document.getElementById("power").click());
  await page.waitForFunction(
    () =>
      document.getElementById("status").textContent === "Running" &&
      document.getElementById("stage").dataset.scene === "5200-ntsc-tv",
  );
  assert.equal(await page.locator("#machine").inputValue(), "5200");
  assert.equal(await page.locator("#video").inputValue(), "ntsc");
  assert.equal(await page.locator("#video").isDisabled(), true);
  assert.equal(await page.locator("#drive").isVisible(), false);
  assert.equal(
    await page.locator('#hardware img[data-role="computer"]').count(),
    0,
  );

  const pixel = () =>
    [
      ...document
        .querySelector("canvas")
        .getContext("2d")
        .getImageData(5, 110, 1, 1).data,
    ].join(",");
  async function hold(key) {
    await page.locator("canvas").first().focus();
    await page.keyboard.down(key);
    await page.waitForTimeout(200);
    const value = await page.evaluate(pixel);
    await page.keyboard.up(key);
    return value;
  }
  // Read the actual 5200's I/O in the diagnostic cartridge, not a JS mock.
  let previous,
    ready = false;
  // Wait for the real cartridge entry point, beyond the firmware's cold start.
  // Require input-dependent colours to repeat reversibly, rather than trusting
  // a frontend "Running" label or a fixed startup delay.
  for (let attempt = 0; attempt < 25; attempt++) {
    const pair = [await hold("1"), await hold("2")];
    if (
      pair[0] !== pair[1] &&
      previous?.[0] === pair[0] &&
      previous?.[1] === pair[1]
    ) {
      ready = true;
      break;
    }
    previous = pair;
  }
  assert.ok(ready, "5200 diagnostic reached its cartridge entry point");
  const states = [];
  for (const key of ["1", "2", "Space", "x"]) states.push(await hold(key));
  assert.equal(
    new Set(states).size,
    4,
    "Keypad and both fire buttons reach emulated hardware",
  );

  for (const scan of [true, false]) {
    await page.evaluate((scan) => {
      const field = document.getElementById("scan");
      field.checked = scan;
      field.dispatchEvent(new Event("change"));
    }, scan);
    await page.waitForFunction(
      (scan) =>
        document.getElementById("stage").dataset.scene ===
        "5200-ntsc-" + (scan ? "tv" : "monitor"),
      scan,
    );
    for (const floating of [false, true]) {
      if (floating) {
        await page.locator("#tube").click({ button: "right" });
        await page.locator('[data-view="receiver"]').click();
        await page.locator("#tube").click({ button: "right" });
        await page.locator("#drawer").click();
      }
      const caps = page.locator("#keyboard button");
      assert.equal(await caps.count(), 18);
      for (const cap of await caps.all()) {
        const point = await cap.evaluate((button) => {
          const r = button.getBoundingClientRect();
          const points = JSON.parse(button.dataset.surface);
          const x =
            r.x +
            (r.width * points.reduce((n, p) => n + p[0], 0)) / points.length;
          const y =
            r.y +
            (r.height * points.reduce((n, p) => n + p[1], 0)) / points.length;
          return {
            x,
            y,
            hit: document.elementFromPoint(x, y) === button,
            feedback: button.style.getPropertyValue("--feedback"),
          };
        });
        assert.ok(
          point.hit && point.feedback,
          "Controller face has a working photo target: " +
            (await cap.textContent()),
        );
        await page.mouse.move(point.x, point.y);
        await page.mouse.down();
        assert.ok(
          await cap.evaluate((button) => button.classList.contains("down")),
        );
        await page.mouse.up();
      }
      const lowerFire = page.getByRole("button", { name: "Fire", exact: true });
      const firePoint = await lowerFire.boundingBox();
      await page.mouse.move(
        firePoint.x + firePoint.width / 2,
        firePoint.y + firePoint.height / 2,
      );
      await page.mouse.down();
      await page.waitForTimeout(150);
      assert.equal(
        await page.evaluate(pixel),
        states[2],
        "Photographed primary fire reaches the running cartridge",
      );
      await page.mouse.up();
      if (floating) {
        await page.locator("#hideKeys").click();
        await page.locator("#tube").click({ button: "right" });
        await page.locator('[data-view="room"]').click();
      }
    }
  }

  // The console and controller remain separate movable packages; the real
  // photographed cable follows their anchors, including after resize/reload.
  await page.locator("#tube").click({ button: "right" });
  await page.locator("#viewSettings").click();
  await page
    .locator("#settingsFlyout")
    .getByRole("button", { name: "Room", exact: true })
    .click();
  await page.locator("#arrangeRoom").click();
  const options = await page
    .locator("#equipmentChoice option")
    .allTextContents();
  assert.ok(options.includes("Console") && options.includes("Controller"));
  const controller = page.locator('#hardware img[data-role="controller"]');
  const consolePhoto = page.locator('#hardware img[data-role="console"]');
  const consoleBefore = await consolePhoto.boundingBox();
  const controllerId = await controller.getAttribute("data-package");
  await page.locator("#equipmentChoice").selectOption(controllerId);
  const handle = page.locator(
    '.equipmentHandle[data-package="' + controllerId + '"]',
  );
  const before = await controller.boundingBox();
  const box = await handle.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height * 0.3);
  await page.mouse.down();
  await page.mouse.move(
    box.x + box.width / 2 + 35,
    box.y + box.height * 0.3 + 15,
    { steps: 4 },
  );
  await page.waitForTimeout(100);
  assert.ok(Math.abs((await controller.boundingBox()).x - before.x - 35) < 2);
  assert.ok(
    Math.abs((await consolePhoto.boundingBox()).x - consoleBefore.x) < 1,
    "Controller movement must not move the console",
  );
  assert.notEqual(
    await page
      .locator('#hardware img[data-role="cable"]')
      .evaluate((image) => getComputedStyle(image).transform),
    "none",
  );
  await page.mouse.up();
  await page.locator("#finishLayout").click();

  await page.locator("#consolePower").click();
  await page.waitForFunction(
    () => document.getElementById("status").textContent === "Console off",
  );
  await page.locator("#consolePower").click();
  await page.waitForFunction(
    () => document.getElementById("status").textContent === "Running",
  );
  const picker = page.waitForEvent("filechooser");
  await page.locator("#cartridgeSlot").click();
  await picker;
  assert.deepEqual(errors, []);
  console.log(
    "Verified both 5200 views, all visible controller controls, real keypad/fire input, independent placement, power cycle and cartridge slot.",
  );
} finally {
  await browser.close();
}
