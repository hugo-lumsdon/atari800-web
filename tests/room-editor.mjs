import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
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
  const running = () =>
    page.waitForFunction(
      () =>
        document.getElementById("status").textContent === "Running" &&
        document.getElementById("stage").dataset.scene,
    );
  await running();
  const state = () =>
    page.evaluate(() =>
      JSON.parse(
        localStorage.getItem(
          "atari800.room.v1:" + new URL(".", location.href).pathname,
        ),
      ),
    );
  const hardware = (role) =>
    page.locator('#hardware img[data-role="' + role + '"]');
  const originalFiles = await page
    .locator("#hardware img")
    .evaluateAll((images) => images.map((image) => image.getAttribute("src")));
  const displayId = await hardware("display").getAttribute("data-package");
  const computerId = await hardware("computer").getAttribute("data-package");
  const fixture = Buffer.from(
    await page.evaluate(() => {
      const canvas = document.createElement("canvas");
      canvas.width = 960;
      canvas.height = 540;
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#42596d";
      ctx.fillRect(0, 0, 960, 540);
      return canvas.toDataURL().split(",")[1];
    }),
    "base64",
  );

  async function roomSettings() {
    if (await page.locator("#panel").isVisible())
      await page.locator("#panel form button").click();
    if (await page.locator("#keyWindow").isVisible())
      await page.locator("#hideKeys").click();
    await page.locator("#tube").click({ button: "right" });
    await page.locator("#viewSettings").click();
    await page
      .locator("#settingsFlyout")
      .getByRole("button", { name: "Room", exact: true })
      .click();
  }
  await roomSettings();
  await page.locator("#roomPhoto").setInputFiles({
    name: "my-room.png",
    mimeType: "image/png",
    buffer: fixture,
  });
  await page.waitForFunction(
    () =>
      document.getElementById("scene").src.startsWith("blob:") &&
      document.getElementById("scene").naturalWidth === 960,
  );
  assert.deepEqual(
    await page
      .locator("#hardware img")
      .evaluateAll((images) =>
        images.map((image) => image.getAttribute("src")),
      ),
    originalFiles,
  );
  await page.locator("#arrangeRoom").click();
  assert.equal(await page.locator("#keyWindow").isVisible(), false);

  async function dragEquipment(id, role, dx, dy) {
    await page.locator("#equipmentChoice").selectOption(id);
    const handle = page.locator('.equipmentHandle[data-package="' + id + '"]');
    const box = await handle.boundingBox();
    const image = await hardware(role).boundingBox();
    const screen = await page.locator("#tube").boundingBox();
    const key = page.locator("#keyboard button").first();
    const keyBox = await key.boundingBox();
    await key.evaluate((button) => (button.dataset.previewProbe = "unchanged"));
    await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.2);
    await page.mouse.down();
    await page.mouse.move(
      box.x + box.width * 0.5 + dx,
      box.y + box.height * 0.2 + dy,
      { steps: 6 },
    );
    await page.waitForTimeout(80);
    const moved = await hardware(role).boundingBox();
    assert.ok(
      Math.abs(moved.x - image.x - dx) < 2 &&
        Math.abs(moved.y - image.y - dy) < 2,
      role + " preview follows drag",
    );
    const follower = await (
      role === "display" ? page.locator("#tube") : key
    ).boundingBox();
    const before = role === "display" ? screen : keyBox;
    assert.ok(
      Math.abs(follower.x - before.x - dx) < 2 &&
        Math.abs(follower.y - before.y - dy) < 2,
      "Input/display geometry travels with its photo",
    );
    assert.equal(
      await key.getAttribute("data-preview-probe"),
      "unchanged",
      "Do not rebuild key bitmaps during a drag",
    );
    await page.mouse.up();
    await page.waitForFunction(
      (id) =>
        !!JSON.parse(
          localStorage.getItem(
            "atari800.room.v1:" + new URL(".", location.href).pathname,
          ),
        )?.placements[id],
      id,
    );
    await page.waitForTimeout(80);
  }
  await dragEquipment(displayId, "display", 45, 24);
  await dragEquipment(computerId, "computer", 35, -12);

  // Resize through the same resolver while preserving photographed proportions.
  await page.locator("#equipmentChoice").selectOption(displayId);
  const original = await hardware("display").boundingBox();
  const corner = await page
    .locator('.equipmentHandle[data-package="' + displayId + '"] .resizeCorner')
    .boundingBox();
  await page.mouse.move(corner.x + 7, corner.y + 7);
  await page.mouse.down();
  await page.mouse.move(corner.x + 37, corner.y + 27, { steps: 4 });
  await page.mouse.up();
  await page.waitForTimeout(120);
  const resized = await hardware("display").boundingBox();
  assert.ok(resized.width > original.width);
  assert.ok(
    Math.abs(
      resized.width / resized.height - original.width / original.height,
    ) < 0.002,
  );
  await page.locator("#finishLayout").click();
  const saved = await state();
  const savedBox = await hardware("computer").boundingBox();
  await page.reload();
  await running();
  await page.waitForFunction(
    () =>
      document.getElementById("scene").src.startsWith("blob:") &&
      document.getElementById("scene").naturalWidth === 960,
  );
  assert.deepEqual(await state(), saved, "Placement config survives reload");
  const restoredBox = await hardware("computer").boundingBox();
  assert.ok(
    Math.abs(restoredBox.x - savedBox.x) < 1 &&
      Math.abs(restoredBox.y - savedBox.y) < 1,
  );

  // Input remains hit-testable in the full setup and the floating photo.
  for (const floating of [false, true]) {
    if (floating) {
      await page.locator("#tube").click({ button: "right" });
      await page.locator('[data-view="receiver"]').click();
      await page.locator("#tube").click({ button: "right" });
      await page.locator("#drawer").click();
    }
    const caps = page.locator(
      "#keyboard button,#consoleKeys button:not([hidden])",
    );
    for (const cap of await caps.all()) {
      assert.ok(
        await cap.evaluate((button) => {
          const r = button.getBoundingClientRect();
          const points = JSON.parse(button.dataset.surface);
          const x =
            r.x +
            (r.width * points.reduce((n, p) => n + p[0], 0)) / points.length;
          const y =
            r.y +
            (r.height * points.reduce((n, p) => n + p[1], 0)) / points.length;
          return (
            document.elementFromPoint(x, y) === button &&
            button.style.getPropertyValue("--feedback")
          );
        }),
        "Remapped key still matches photo in both views",
      );
    }
  }

  await roomSettings();
  const download = page.waitForEvent("download");
  await page.locator("#exportRoom").click();
  const exported = JSON.parse(
    readFileSync(await (await download).path(), "utf8"),
  );
  assert.deepEqual(exported.placements, saved.placements);
  assert.equal(
    exported.photo,
    "data:image/png;base64," + fixture.toString("base64"),
  );
  await page.locator("#resetRoom").click();
  await page.waitForFunction(
    () => !document.getElementById("scene").src.startsWith("blob:"),
  );
  assert.deepEqual((await state()).placements, {});
  await page.locator("#importRoom").setInputFiles({
    name: "room.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(exported)),
  });
  await page.waitForFunction(() =>
    document.getElementById("scene").src.startsWith("blob:"),
  );
  assert.deepEqual((await state()).placements, saved.placements);
  await page.locator("#importRoom").setInputFiles({
    name: "bad.json",
    mimeType: "application/json",
    buffer: Buffer.from('{"version":1,"placements":{"bad":[0,0,-1,30]}}'),
  });
  await page.waitForFunction(() => !document.getElementById("notice").hidden);
  assert.deepEqual(
    (await state()).placements,
    saved.placements,
    "Reject invalid import without changing setup",
  );
  assert.deepEqual(errors, []);
  console.log(
    "Verified photo upload, live movement/resize, shared input geometry, browser persistence, export/import and reset.",
  );
} finally {
  await browser.close();
}
