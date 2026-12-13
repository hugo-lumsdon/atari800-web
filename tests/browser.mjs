import { checkBasicBreak } from "./basic-break.mjs";
import { chromium } from "playwright";
import assert from "node:assert/strict";
// Compare a padded screenshot against the swept polygon. A slanted key can
// legitimately touch a corner of its bounding box.
async function verifyTravel(page, raised, pressed, polygon, label) {
  const difference = await page.evaluate(
    async ({ images, polygon }) => {
      const samples = await Promise.all(
        images.map(async (encoded) => {
          const img = new Image();
          img.src = "data:image/png;base64," + encoded;
          await img.decode();
          const canvas = document.createElement("canvas");
          canvas.width = img.width;
          canvas.height = img.height;
          const ctx = canvas.getContext("2d");
          ctx.drawImage(img, 0, 0);
          return ctx.getImageData(0, 0, img.width, img.height);
        }),
      );
      const [a, b] = samples;
      const geometry = document.createElement("canvas").getContext("2d");
      const boundary = new Path2D();
      polygon.forEach(([x, y], i) => {
        if (i) boundary.lineTo(x, y);
        else boundary.moveTo(x, y);
      });
      boundary.closePath();
      geometry.lineWidth = 3; // Allow rasterisation at fractional CSS coordinates.
      let visible = 0,
        corner = 0;
      for (let y = 0; y < a.height; y++)
        for (let x = 0; x < a.width; x++) {
          const o = 4 * (y * a.width + x);
          const delta = Math.max(
            ...[0, 1, 2].map((c) => Math.abs(a.data[o + c] - b.data[o + c])),
          );
          if (delta < 5) continue;
          visible++;
          if (
            !geometry.isPointInPath(boundary, x + 0.5, y + 0.5) &&
            !geometry.isPointInStroke(boundary, x + 0.5, y + 0.5)
          )
            corner++;
        }
      return { visible, corner };
    },
    {
      images: [raised.toString("base64"), pressed.toString("base64")],
      polygon,
    },
  );
  assert.ok(difference.visible >= 2, label + " needs visible movement");
  assert.equal(
    difference.corner,
    0,
    label + " changed pixels outside the moving key",
  );
}

async function verifyDiskInput(page) {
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
  await page.keyboard.up("ArrowRight");
}

const browser = await chromium.launch({
  channel: process.env.PLAYWRIGHT_CHANNEL,
  executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH,
});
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
  await page.click("#cancelSwitch");
  async function changeSettings(name) {
    await page.locator("#settingsBack").click();
    await page.locator("#settingsFlyout").getByRole("button", { name, exact: true }).click();
    assert.equal(await page.locator("#panel [data-settings]:visible").count(), 1);
  }
  assert.equal(await page.locator("#machine").inputValue(), "xl");
  // This XE photograph includes a physical Break key for the pointer test.
  await page.locator("#tube").click({ button: "right" });
  await page.locator("#viewSettings").click();
  await page.locator("#settingsFlyout").getByRole("button", { name: "Machine", exact: true }).click();
  await page.getByLabel("Model", { exact: true }).selectOption("xe");
  await page.getByRole("button", { name: "Restart with settings" }).click();
  await page.waitForFunction(() => document.getElementById("status").textContent === "Running");
  await checkBasicBreak(page);
  const alternate = await browser.newPage();
  alternate.on("pageerror", error => errors.push(error.message));
  await alternate.goto(page.url());
  await alternate.waitForSelector("#switchPanel[open]");
  await alternate.check('#switchPanel input[value="altirra"]');
  await alternate.check('#switchPanel input[value="xe"]');
  await alternate.click("#applySwitch");
  await alternate.waitForFunction(() => document.getElementById("status").textContent === "Running");
  await checkBasicBreak(alternate);
  await verifyExecutable(alternate);
  await alternate.close();
  await page.locator("#tube").click({ button: "right" });
  await page.locator("#viewSettings").click();
  await page.locator("#settingsFlyout").getByRole("button", { name: "Machine", exact: true }).click();
  for (const [model, prefix] of [
    ["800", "800"],
    ["xl", "800xl"],
    ["xe", "130xe"],
  ]) {
    await page.getByLabel("Model", { exact: true }).selectOption(model);
    for (const standard of ["ntsc", "pal"]) {
      await page.getByLabel("Video standard").selectOption(standard);
      for (const television of [false, true]) {
        await changeSettings("Display");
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
        const rcaScene = path.endsWith("/130xe-ntsc-tv.webp");
        const photoPath = rcaScene ? path + "?v=2" : path;
        await page.waitForFunction((path) => {
          const image = document.getElementById("scene");
          return (
            image.getAttribute("src") === path &&
            image.complete &&
            image.naturalWidth > 0
          );
        }, photoPath);
        const mapped = await page
          .locator("#keyboard button")
          .evaluateAll(
            (keys) =>
              keys.filter((key) => key.style.clipPath.startsWith("polygon("))
                .length,
          );
        assert.ok(mapped > 45);
        assert.equal(await page.locator("#keyPhoto").getAttribute("src"), photoPath);
        await page.locator("#panel form button").click();
        const controls = page.locator("#dials button");
        assert.ok(await controls.count() > 0, path);
        for (const control of await controls.all()) {
          assert.ok(await control.getAttribute("aria-label"), path);
          await control.click({ trial: true, timeout: 4000 });
        }
        const expected = await page.evaluate(async (path) => {
          const maps = await (
            await fetch(
              "controls.json?revision=" +
                document.querySelector('meta[name="player-revision"]').content,
            )
          ).json();
          return maps[path.split("/").pop().replace(".webp", "")].keys.length;
        }, path);
        for (const floating of [false, true]) {
          if (floating) {
            await page.locator("#tube").click({ button: "right" });
            await page.locator("#displayMenu [data-view=receiver]").click();
            await page.locator("#tube").click({ button: "right" });
            await page.locator("#drawer").click();
          }
          const root = floating ? "#keyScene" : "#stage";
          const caps = page.locator(
            root +
              " #keyboard button:visible, " +
              root +
              " #consoleKeys button:visible",
          );
          assert.equal(
            await caps.count(),
            expected,
            path + " mapped key count",
          );
          if (rcaScene) {
            const labels = await caps.allTextContents();
            const physical = (
              "Esc 1 2 3 4 5 6 7 8 9 0 < > Backspace Break " +
              "Tab Q W E R T Y U I O P - = Return Ctrl A S D F G H J K L ; + * Caps " +
              "Shift Z X C V B N M , . / Shift Inverse Space Help Start Select Option Reset"
            ).split(" ");
            assert.deepEqual(labels.sort(), physical.sort(), root + " 130XE key inventory");
          }
          if (path.includes("130xe-")) {
            // Native photo landmarks just inside each Shift's rear bevel.
            // Centre clicks still work when the moving crop misses this strip.
            const targets = await caps.filter({ hasText: /^Shift$/ }).evaluateAll(keys =>
              keys.map(key => {
                const photo = key.closest("#keyScene, #stage").querySelector("img");
                const rect = photo.getBoundingClientRect();
                const left = key.getBoundingClientRect().left < rect.left + rect.width / 2;
                return document.elementFromPoint(
                  rect.left + (left ? 480 : 1123) * rect.width / photo.naturalWidth,
                  rect.top + (left ? 784.5 : 783.5) * rect.height / photo.naturalHeight,
                ) === key;
              }),
            );
            assert.deepEqual(targets, [true, true], root + " XE Shift rear rims");
          }
          if (path.endsWith("130xe-ntsc-monitor.webp")) {
            const enter = caps.filter({ hasText: /^Return$/ });
            assert.equal(await enter.count(), 1, "Single-row XE Return");
            const landmarks = await enter.evaluate(button => {
              const photo = button.closest("#keyScene, #stage").querySelector("img");
              const image = photo.getBoundingClientRect();
              const keyAt = (x, y) => document.elementFromPoint(
                image.left + x * image.width / photo.naturalWidth,
                image.top + y * image.height / photo.naturalHeight,
              )?.textContent;
              return [keyAt(1148, 732), keyAt(1112, 699)];
            });
            assert.deepEqual(landmarks, ["Return", "Backspace"],
              "The two photographed legends have independent key targets");
          }
          for (let i = 0; i < expected; i++) {
            // Alternate keyboard halves so the last released key is outside this crop.
            const index = Math.floor(i / 2) + (i % 2) * Math.ceil(expected / 2);
            const cap = caps.nth(index);
            const name = await cap.textContent();
            const box = await cap.boundingBox();
            // Press the centre of the photographed top. A tall skirt can
            // extend behind the next row and is not the key's typing surface.
            const [u, v] = await cap.evaluate((node) => {
              const points = JSON.parse(node.dataset.surface);
              return [0, 1].map(axis => points.reduce((sum, pt) => sum + pt[axis], 0) / points.length);
            });
            const x = box.x + box.width * u, y = box.y + box.height * v;
            assert.ok(
              await cap.evaluate(
                (button, point) =>
                  document.elementFromPoint(...point) === button,
                [x, y],
              ),
              path + " hit target " + name,
            );
            await page.mouse.move(x, y);
            const clip = {
              x: Math.floor(box.x) - 2,
              y: Math.floor(box.y) - 2,
              width: Math.ceil(box.width) + 5,
              height: Math.ceil(box.height) + 5,
            };
            const polygon = await cap.evaluate((button, clip) => {
              const r = button.getBoundingClientRect();
              const v = button.style.clipPath.match(/[-.\d]+/g).map(Number);
              return v.flatMap((n, i) =>
                i % 2
                  ? []
                  : [
                      [
                        r.x - clip.x + (n * r.width) / 100,
                        r.y - clip.y + (v[i + 1] * r.height) / 100,
                      ],
                    ],
              );
            }, clip);
            // Wait for neighbouring keys to return before sampling the photo.
            await page.waitForFunction(
              (rect) =>
                !Array.from(document.querySelectorAll(".pressedPhoto")).some(
                  (key) => {
                    const r = key.getBoundingClientRect();
                    return (
                      r.right > rect.x &&
                      r.left < rect.x + rect.width &&
                      r.bottom > rect.y &&
                      r.top < rect.y + rect.height
                    );
                  },
                ),
              clip,
            );
            await cap.evaluate(async (button) => {
              const layers = button.parentElement.parentElement;
              await Promise.allSettled(
                layers
                  .getAnimations({ subtree: true })
                  .map((animation) => animation.finished),
              );
            });
            const label = [path, root, name, index].join(" ");
            assert.equal(
              await cap.evaluate((b) => getComputedStyle(b, "::after").opacity),
              "0",
              label + " should leave the photo untouched on hover",
            );
            const raised = await page.screenshot({ clip });
            await page.mouse.down();
            try {
              await cap.evaluate(async (button) => {
                await Promise.all(
                  button
                    .getAnimations({ subtree: true })
                    .map((a) => a.finished),
                );
              });
              assert.ok(
                await cap.evaluate((button) => {
                  const style = getComputedStyle(button, "::after");
                  return (
                    style.transform !== "none" &&
                    new DOMMatrix(style.transform).m42 >= 0.5
                  );
                }),
                label + " top face should move at least half a display pixel",
              );
              await verifyTravel(
                page,
                raised,
                await page.screenshot({ clip }),
                polygon,
                label,
              );
            } finally {
              await page.mouse.up();
            }
          }
          // Check every released cap, including the last key in the view.
          await page.waitForFunction(
            (root) => [...document.querySelectorAll(
              root + " #keyboard button, " + root + " #consoleKeys button:not([hidden])",
            )].every((b) => getComputedStyle(b, "::after").opacity === "0" &&
              getComputedStyle(b, "::before").opacity === "0"),
            root,
            { timeout: 2000 },
          );
          if (prefix === "130xe") {
            const consoleInputs = { F2: 4, F3: 2, F4: 1, F5: 8, F6: 16 };
            for (const [hostKey, bit] of Object.entries(consoleInputs)) {
              const cap = page
                .locator(root + ' #consoleKeys [data-bit="' + bit + '"]')
                .first();
              await page.locator("canvas").first().focus();
              await page.keyboard.down(hostKey);
              assert.ok(
                await cap.evaluate((button) =>
                  button.classList.contains("down"),
                ),
                path + " " + hostKey,
              );
              await page.keyboard.up(hostKey);
              assert.ok(
                !(await cap.evaluate((button) =>
                  button.classList.contains("down"),
                )),
              );
            }
          }
          if (floating) {
            await page.locator("#tube").click({ button: "right" });
            await page.locator("#displayMenu [data-view=room]").click();
            assert.equal(await page.locator("#keyWindow").isVisible(), false);
            assert.equal(await page.locator("#stage #keyboard").count(), 1);
          }
          console.log(path, root, expected, "keys passed");
        }
        if (rcaScene) {
          const volume = page.locator("#dials [data-pull-power]");
          await volume.click();
          assert.ok(await page.locator("#tube.standby").count());
          await volume.click();
          const previous = Number(await page.locator("#volume").inputValue());
          await volume.hover();
          await page.mouse.wheel(0, previous > 0 ? 100 : -100);
          await page.waitForFunction(old => Number(document.getElementById("volume").value) !== old, previous);
          for (const tuner of await page.locator('#dials [data-control="tune"]').all()) {
            await tuner.click();
            assert.equal(await tuner.getAttribute("data-angle"), "30");
          }
          const chooser = page.waitForEvent("filechooser");
          await page.locator("#drive").click();
          await chooser;
        }
        const dial = page
          .locator("#dials [data-motion=turn],#dials [data-motion=slide]")
          .first();
        if (!rcaScene && await dial.count()) {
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
  await page.locator("#settingsFlyout").getByRole("button", { name: "Machine", exact: true }).click();
      }
    }
  }
  await changeSettings("Media");
  await page.locator("#file").setInputFiles(process.argv[2]);
  await changeSettings("Input");
  await page
    .getByRole("combobox", { name: "Input", exact: true })
    .selectOption("joystick");
  await changeSettings("Machine");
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

  await verifyDiskInput(page);

  await verifyExecutable(page);
  // The test visitor chose the XE and joystick earlier in the real UI.
  await page.reload();
  await page.waitForFunction(() => document.getElementById("status").textContent === "Running");
  assert.equal(await page.locator("#machine").inputValue(), "xe");
  assert.equal(await page.locator("#inputMode").inputValue(), "joystick");
  assert.equal(await page.locator("#view").inputValue(), "receiver");
  const newcomer = await browser.newPage();
  await newcomer.goto(page.url());
  await newcomer.waitForFunction(() => document.getElementById("status").textContent === "Running");
  assert.equal(await newcomer.locator("#machine").inputValue(), "xl");
  assert.equal(await newcomer.locator("#ram").textContent(), "64 KB");
  assert.equal(await newcomer.locator("#inputMode").inputValue(), "keyboard");
  await newcomer.click("#cancelSwitch");
  const [picker] = await Promise.all([
    newcomer.waitForEvent("filechooser"),
    newcomer.getByRole("button", { name: "Load Atari file" }).click(),
  ]);
  await picker.setFiles(process.argv[2]);
  await newcomer.waitForFunction(() =>
    document.getElementById("file").files.length === 1 &&
    document.getElementById("status").textContent === "Running");
  // Reboot the mounted ATR through the other core, with no ROM picker.
  const selectEngine = async (engine) => {
    await newcomer.locator("#tube").click({ button: "right" });
    await newcomer.locator("#viewSettings").click();
    await newcomer.locator("#settingsFlyout").getByRole("button", {name:"Machine", exact:true}).click();
    await newcomer.locator("#engine").selectOption(engine);
    if (engine === "altirra") {
      await newcomer.locator("#settingsBack").click();
      await newcomer.locator("#settingsFlyout").getByRole("button", { name: "Input", exact: true }).click();
      await newcomer.locator("#inputMode").selectOption("joystick");
      await newcomer.locator("#settingsBack").click();
      await newcomer.locator("#settingsFlyout").getByRole("button", { name: "Machine", exact: true }).click();
    }
    await newcomer.getByRole("button", { name: "Restart with settings" }).click();
    await newcomer.waitForFunction(() => document.getElementById("status").textContent === "Running");
    assert.equal(await newcomer.locator("#file").evaluate(node => node.files.length), engine === "altirra" ? 1 : 0);
    assert.equal(await newcomer.locator("#machine").inputValue(), "xl");
  };
  assert.equal(await newcomer.locator("#engine").inputValue(), "atari800");
  await selectEngine("altirra");
  await newcomer.waitForFunction(() => performance.getEntriesByType("resource")
    .some(entry => /\/altirra-[a-f0-9]+\.wasm/.test(entry.name)));
  await newcomer.locator("canvas").first().focus();
  await verifyDiskInput(newcomer);
  await newcomer.reload();
  await newcomer.waitForFunction(() => document.getElementById("status").textContent === "Running");
  assert.equal(await newcomer.locator("#engine").inputValue(), "altirra");
  await newcomer.waitForFunction(() => !document.getElementById("fps").textContent.includes("—"));
  await selectEngine("atari800");
  await newcomer.close();
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}

async function verifyExecutable(page) {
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
}
