import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL });
try {
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (e) => {
    errors.push(e.message);
    console.error(e.stack);
  });
  if (process.env.PLAYER_URL && process.env.GITHUB_SHA) {
    // Pages may acknowledge deployment while an edge still serves the previous HTML.
    const url = new URL(process.env.PLAYER_URL);
    let revision;
    for (let attempt = 0; attempt < 12; attempt++) {
      url.searchParams.set("revision", process.env.GITHUB_SHA);
      url.searchParams.set("attempt", String(attempt));
      await page.goto(url.href);
      revision = await page
        .locator('meta[name="player-revision"]')
        .evaluateAll((tags) => tags[0]?.content);
      if (revision === process.env.GITHUB_SHA) break;
      await new Promise((resolve) => setTimeout(resolve, 5000));
    }
    assert.equal(
      revision,
      process.env.GITHUB_SHA,
      "Pages served a different release",
    );
  } else {
    await page.goto(process.env.PLAYER_URL || "http://127.0.0.1:8080/");
  }
  await page.waitForFunction(
    () => document.getElementById("status").textContent === "Running",
  );
  await page.locator("#tube").click({ button: "right" });
  await page.locator("#viewSettings").click();
  for (const [model, prefix] of [
    ["800", "800"],
    ["xl", "800xl"],
    ["xe", "130xe"],
  ]) {
    await page.getByLabel("Model", { exact: true }).selectOption(model);
    for (const standard of ["ntsc", "pal"]) {
      await page.getByLabel("Video standard").selectOption(standard);
      for (const television of [false, true]) {
        await page
          .getByRole("switch", { name: "Scanlines" })
          .setChecked(television);
        const path =
          "backgrounds/" +
          prefix +
          "-" +
          standard +
          "-" +
          (television ? "tv" : "monitor") +
          ".webp";
        await page.waitForFunction((path) => {
          const image = document.getElementById("scene");
          return (
            image.getAttribute("src") === path &&
            image.complete &&
            image.naturalWidth > 0
          );
        }, path);
        const mapped = await page
          .locator("#keyboard button")
          .evaluateAll(
            (keys) =>
              keys.filter((key) => key.style.clipPath.startsWith("polygon("))
                .length,
          );
        assert.ok(mapped > 45);
        assert.equal(await page.locator("#keyPhoto").getAttribute("src"), path);
        await page.locator("#panel form button").click();
        const key = page
          .locator("#keyboard button")
          .filter({ hasText: /^A$/ })
          .first();

        // The hit target can include the bevel. Only top-face pixels may change.
        const hasTransparentEdges = await key.evaluate(async (button) => {
          const url = button.style
            .getPropertyValue("--feedback")
            .match(/data:image[^)"]+/)[0];
          const face = new Image();
          face.src = url;
          await face.decode();
          const crop = document.createElement("canvas");
          crop.width = face.width;
          crop.height = face.height;
          const context = crop.getContext("2d");
          context.drawImage(face, 0, 0);
          const pixels = context.getImageData(
            0,
            0,
            crop.width,
            crop.height,
          ).data;
          const alpha = (x, y) => pixels[(y * crop.width + x) * 4 + 3];
          return (
            alpha(crop.width >> 1, crop.height >> 1) > 0 &&
            [0, crop.width - 1].every((x) =>
              [0, crop.height - 1].every((y) => alpha(x, y) === 0),
            )
          );
        });
        assert.ok(hasTransparentEdges, path + " top face mask");
        const box = await key.boundingBox();
        await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
        const raised = await key.screenshot();
        await page.mouse.down();
        try {
          const pressed = await key.screenshot();
          assert.ok(!raised.equals(pressed), path + " key travel");
        } finally {
          await page.mouse.up();
        }
        const dial = page
          .locator("#dials [data-motion=turn],#dials [data-motion=slide]")
          .first();
        if (await dial.count()) {
          const before = await dial.screenshot();
          await dial.click();
          assert.ok(
            !before.equals(await dial.screenshot()),
            path + " dial motion",
          );
        }
        const power = page.locator("#dials [data-control=standby]");
        if (await power.count()) {
          const before = await power.screenshot();
          await power.click();
          assert.ok(
            !before.equals(await power.screenshot()),
            path + " switch travel",
          );
          assert.ok(await page.locator("#tube.standby").count());
          const lamp = page.locator("#standbyLamp");
          if (await lamp.getAttribute("style")) {
            const hasLens = await lamp.isVisible();
            if (hasLens) assert.ok((await lamp.boundingBox()).width > 0);
          }
          await power.click();
          assert.ok(!(await lamp.isVisible()));
        }
        console.log("Verified", path);
        await page.locator("#tube").click({ button: "right" });
        await page.locator("#viewSettings").click();
      }
    }
  }
  await page.locator("input[type=file]").setInputFiles(process.argv[2]);
  await page
    .getByRole("combobox", { name: "Input", exact: true })
    .selectOption("joystick");
  await page.getByRole("button", { name: "Restart with settings" }).click();
  await page.waitForFunction(
    () => document.getElementById("status").textContent === "Running",
  );
  await page.locator("#tube").click({ button: "right" });
  await page.locator("#displayMenu [data-view=receiver]").click();
  await page.locator("#tube").click({ button: "right" });
  await page.locator("#drawer").click();
  await page.locator('#keyScene button[data-bit="8"]').click();
  const grip = await page.locator("#grip").boundingBox();
  await page.mouse.move(grip.x + 25, grip.y + 8);
  await page.mouse.down();
  await page.mouse.move(grip.x + 50, grip.y - 24);
  await page.mouse.up();
  assert.ok((await page.locator("#grip").boundingBox()).y < grip.y);
  await page.locator("#hideKeys").click();
  await page.locator("canvas").first().focus();

  // Sample blank border pixels written by the boot sector on every scanline.
  const pixel = () =>
    [
      ...document
        .querySelector("canvas")
        .getContext("2d")
        .getImageData(5, 110, 1, 1).data,
    ].join(",");
  await page.keyboard.down("ArrowRight");
  await page.waitForFunction(() => {
    const data = document
      .querySelector("canvas")
      .getContext("2d")
      .getImageData(5, 110, 1, 1).data;
    return Math.max(...data.slice(0, 3)) > 30;
  });

  // Wait for the boot loop by requiring input changes to repeat reversibly.
  await page.waitForTimeout(2500);
  const right = await page.evaluate(pixel);
  await page.keyboard.down("Space");
  await page.waitForFunction(
    ({ old }) => {
      const value = [
        ...document
          .querySelector("canvas")
          .getContext("2d")
          .getImageData(5, 110, 1, 1).data,
      ].join(",");
      return value !== old;
    },
    { old: right },
  );
  await page.keyboard.up("Space");
  await page.waitForFunction(
    (old) =>
      [
        ...document
          .querySelector("canvas")
          .getContext("2d")
          .getImageData(5, 110, 1, 1).data,
      ].join(",") === old,
    right,
  );

  // Drop a segmented Atari executable. It continuously paints the border
  // bright grey, independent of BASIC, the disk loader and joystick state.
  const program = [
    255, 255, 0, 32, 7, 32, 0xa9, 0x0e, 0x8d, 0x1a, 0xd0, 0x4c, 0, 32, 0xe0, 2,
    0xe1, 2, 0, 32,
  ];
  await page.locator("#drive").dispatchEvent("drop", {
    dataTransfer: await page.evaluateHandle((bytes) => {
      const transfer = new DataTransfer();
      transfer.items.add(new File([new Uint8Array(bytes)], "border.xex"));
      return transfer;
    }, program),
  });
  await page.waitForFunction(() => {
    const [r, g, b] = document
      .querySelector("canvas")
      .getContext("2d")
      .getImageData(5, 110, 1, 1).data;
    return r > 200 && g > 200 && b > 200;
  });
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
