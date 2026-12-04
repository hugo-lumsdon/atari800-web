/** Exercise every photographed control in both room and receiver views.
 * Source-photo inspection remains separate: hit tests cannot certify artwork. */
import assert from "node:assert/strict";
import { chromium } from "playwright";

const browser = await chromium.launch({
  channel: process.env.PLAYWRIGHT_CHANNEL,
  executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH,
});
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
  });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(process.env.PLAYER_URL || "http://127.0.0.1:8080/");
  await page.waitForFunction(
    () => document.getElementById("status").textContent === "Running",
  );
  let tested = 0;
  for (const [model, prefix] of [
    ["800", "800"],
    ["xl", "800xl"],
    ["xe", "130xe"],
  ]) {
    for (const standard of ["pal", "ntsc"])
      for (const television of [true, false]) {
        const id = `${prefix}-${standard}-${television ? "tv" : "monitor"}`;
        await page.evaluate(
          ({ model, standard, television }) => {
            for (const [id, value] of [
              ["machine", model],
              ["video", standard],
            ]) {
              const input = document.getElementById(id);
              input.value = value;
              input.dispatchEvent(new Event("change"));
            }
            const input = document.getElementById("scan");
            input.checked = television;
            input.dispatchEvent(new Event("change"));
          },
          { model, standard, television },
        );
        await page.waitForFunction(
          (id) =>
            document.getElementById("stage").dataset.scene === id &&
            document.getElementById("stage").dataset.loading === "false",
          id,
        );
        for (const view of ["room", "receiver"]) {
          await page.evaluate((view) => {
            const input = document.getElementById("view");
            input.value = view;
            input.dispatchEvent(new Event("change"));
          }, view);
          const dials = page.locator("#dials button");
          for (let n = 0; n < (await dials.count()); n++) {
            const dial = dials.nth(n);
            const geometry = await dial.evaluate((button) => {
              const rect = button.getBoundingClientRect();
              const coordinates = button.style.clipPath
                .match(/[-.\d]+/g)
                .map(Number);
              const points = Array.from(
                { length: coordinates.length / 2 },
                (_, n) => [
                  rect.x + (coordinates[n * 2] / 100) * rect.width,
                  rect.y + (coordinates[n * 2 + 1] / 100) * rect.height,
                ],
              );
              const centre = [0, 1].map(
                (axis) =>
                  points.reduce((sum, p) => sum + p[axis], 0) / points.length,
              );
              return {
                centre,
                visible:
                  centre[0] >= 0 &&
                  centre[0] < innerWidth &&
                  centre[1] >= 0 &&
                  centre[1] < innerHeight,
                hit: document.elementFromPoint(...centre) === button,
                action: button.dataset.control,
                motion: button.dataset.motion,
                label: button.getAttribute("aria-label"),
                pull: !!button.dataset.pullPower,
              };
            });
            if (!geometry.visible) continue; // Drive and stick are outside TV zoom.
            assert.ok(
              geometry.hit,
              `${id} ${view}: ${geometry.label} is occluded`,
            );
            const { action, centre } = geometry;
            await page.mouse.move(...centre);
            if (action === "fire" || action === "joystick") {
              await page.mouse.down();
              assert.equal(
                await dial.evaluate((b) => b.hasPointerCapture(1)),
                true,
              );
              await page.mouse.up();
            } else if (action === "standby" || geometry.pull) {
              const before = await page
                .locator("#tube")
                .evaluate((t) => t.classList.contains("standby"));
              await page.mouse.click(...centre);
              assert.notEqual(
                await page
                  .locator("#tube")
                  .evaluate((t) => t.classList.contains("standby")),
                before,
              );
              await page.mouse.click(...centre);
            } else if (action === "drivePower") {
              const before = await dial.getAttribute("aria-pressed");
              await dial.click();
              assert.notEqual(await dial.getAttribute("aria-pressed"), before);
              await dial.click();
            } else if (action === "tune") {
              const before = await dial.getAttribute("data-angle");
              await page.mouse.click(...centre);
              if (geometry.motion === "turn")
                assert.notEqual(await dial.getAttribute("data-angle"), before);
            } else if (
              ["input", "secam", "afc", "scan-size", "sync-source"].includes(
                action,
              )
            ) {
              const before = await dial.getAttribute("aria-pressed");
              await page.mouse.click(...centre);
              assert.notEqual(await dial.getAttribute("aria-pressed"), before);
              if (action !== "input") await page.mouse.click(...centre);
            } else {
              const range = page.locator(
                "#" + (action === "mute" ? "volume" : action),
              );
              assert.equal(
                await range.count(),
                1,
                "Unimplemented control: " + geometry.label,
              );
              await range.evaluate((input) => {
                input.value = String(
                  (Number(input.min) + Number(input.max)) / 2,
                );
                input.dispatchEvent(new Event("input", { bubbles: true }));
              });
              const before = await range.inputValue();
              await page.mouse.click(...centre);
              assert.notEqual(
                await range.inputValue(),
                before,
                geometry.label + " has no effect",
              );
            }
            tested++;
          }
        }
        console.log("Photographed controls passed:", id);
      }
  }
  assert.deepEqual(errors, []);
  console.log(
    tested,
    "visible control instances checked across all 12 scenes and both views",
  );
} finally {
  await browser.close();
}
