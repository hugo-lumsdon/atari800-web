import assert from "node:assert/strict";
import { chromium } from "playwright";

const browser = await chromium.launch({
  channel: process.env.PLAYWRIGHT_CHANNEL,
  executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH,
});

// A real 6502 XEX. White requires BOTH directions and the correct independent
// triggers. Swapping, mirroring or dropping either port makes the border black.
// PIA PORTA = $B7 (right / left), GTIA TRIG0 = released, TRIG1 = pressed.
const code = [
  0xa2, 0,                         // LDX #black
  0xad, 0, 0xd3, 0xc9, 0xb7,       // LDA PORTA / CMP #$B7
  0xd0, 12,                        // BNE paint
  0xad, 0x10, 0xd0, 0xf0, 7,       // LDA TRIG0 / BEQ paint
  0xad, 0x11, 0xd0, 0xd0, 2,       // LDA TRIG1 / BNE paint
  0xa2, 14,                        // LDX #white
  0x8e, 0x1a, 0xd0, 0x4c, 0, 32,  // STX COLBK / JMP $2000
];
const xex = Buffer.from([255, 255, 0, 32, code.length - 1, 32, ...code, 224, 2, 225, 2, 0, 32]);

// Use the photographed shaft centre, independently of the hit area's bounds.
async function checkScenes(page) {
  for (const [model, x] of [["800", 115], ["xe", 111], ["xl", 93]]) {
    for (const region of ["ntsc", "pal"]) {
      for (const tv of [false, true]) {
        await page.evaluate(([machine, video, scan]) => {
          for (const [id, value] of Object.entries({ machine, video, scan })) {
            const field = document.getElementById(id);
            if (id === "scan") field.checked = value;
            else field.value = value;
            field.dispatchEvent(new Event("change", { bubbles: true }));
          }
        }, [model, region, tv]);
        await page.locator("#scene").evaluate(img => img.decode());
        const box = await page.locator("#scene").boundingBox();
        await page.mouse.click(box.x + box.width * x / 836, box.y + box.height * 320 / 470.5);
        await page.waitForSelector("#controllers[open]");
        await page.keyboard.press("Escape");
        await page.waitForSelector("#controllers", { state: "hidden" });
      }
    }
  }
  console.log("All 12 photographed joystick positions passed");
}

async function check(engine) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.setDefaultTimeout(12000);
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.addInitScript(() => {
    window.pads = [];
    Object.defineProperty(navigator, "getGamepads", { value: () => window.pads });
  });
  await page.goto(process.env.PLAYER_URL || "http://127.0.0.1:8080/");
  const port = n => page.getByLabel("Port " + n + " source", {exact: true});
  const ready = () => page.waitForFunction(() => document.querySelector("#status").textContent === "Running");
  const border = white => page.waitForFunction(expected => {
    const pixel = document.querySelector("canvas").getContext("2d").getImageData(5, 110, 1, 1).data;
    return expected ? pixel[0] > 200 : pixel[0] < 30;
  }, white);

  await page.click("#quickInput");
  await port(1).selectOption("joystick");
  await port(2).selectOption("joystick");
  await page.getByRole("button", {name: "Port 2 Fire"}).click();
  await page.keyboard.press("KeyG");
  await page.keyboard.down("KeyG");
  await page.getByText("Fire", { exact: true }).waitFor();
  await page.keyboard.up("KeyG");
  await page.click("#saveControllers");
  await page.check('#switchPanel input[value="' + engine + '"]');
  await page.click("#applySwitch");
  await ready();
  await page.reload();
  await ready();
  assert.equal(await page.inputValue("#engine"), engine);
  if (engine === "atari800") await checkScenes(page);
  for (const id of ["inputMode", "inputMode2"]) assert.equal(await page.inputValue("#" + id), "joystick");
  const picker = page.waitForEvent("filechooser");
  await page.click("#drive");
  await (await picker).setFiles({ name: "ports.xex", mimeType: "application/octet-stream", buffer: xex });
  await page.waitForFunction(() => document.querySelector("#file").files[0]?.name === "ports.xex");
  await ready();
  await page.locator("canvas").first().focus();
  for (const code of ["ArrowRight", "KeyA", "KeyG"]) await page.keyboard.down(code);
  await border(true);
  await page.keyboard.down("Space");
  await border(false);
  await page.waitForSelector("#stickPhoto.moving.firing");
  if (process.env.STICK_PREVIEW) await page.screenshot({ path: process.env.STICK_PREVIEW + "/active.png" });
  await page.keyboard.up("Space");
  await border(true);
  for (const code of ["ArrowRight", "KeyA", "KeyG"]) await page.keyboard.up(code);
  await border(false);

  await page.click("#stickPhoto");
  await page.evaluate(() => {
    window.pads = [0, 1].map(index => ({
      connected: true, id: "Test pad " + index, index, axes: [0, 0],
      buttons: Array.from({length: 16}, () => ({pressed: false})),
    }));
    window.dispatchEvent(new Event("gamepadconnected"));
  });
  await port(1).selectOption("pad1");
  await port(2).selectOption("pad1");
  assert.ok(await page.isDisabled("#saveControllers"));
  await port(2).selectOption("pad0");
  await page.evaluate(() => {
    window.pads[1].axes[0] = 1;
    window.pads[0].buttons[14].pressed = true;
    window.pads[0].buttons[0].pressed = true;
  });
  await page.getByText("Left + Fire", {exact: true}).waitFor();
  if (process.env.STICK_PREVIEW) await page.screenshot({ path: process.env.STICK_PREVIEW + "/setup.png" });
  await page.click("#saveControllers");
  await border(true);
  await page.evaluate(() => { window.pads[1].axes[0] = 0.1; });
  await border(false);
  await page.evaluate(() => { window.pads[1].buttons[15].pressed = true; });
  await border(true);
  await page.evaluate(() => {
    window.pads[0] = null;
    window.dispatchEvent(new Event("gamepaddisconnected"));
  });
  await border(false);
  // Keep player one on the physical pad while player two switches to keys.
  await page.click("#stickPhoto");
  await port(2).selectOption("joystick");
  // Save and check focus in the same browser task, before a queued close event.
  const focused = await page.evaluate(() => {
    document.querySelector("#saveControllers").click();
    return document.activeElement === document.querySelector("canvas");
  });
  assert.ok(focused, engine + " must accept keys immediately after Save");
  await page.keyboard.down("KeyA");
  await page.keyboard.down("KeyG");
  await border(true);
  await page.keyboard.up("KeyG");
  await page.keyboard.up("KeyA");
  await border(false);
  await page.reload();
  await ready();
  assert.equal(await page.inputValue("#inputMode"), "pad1");
  assert.equal(await page.inputValue("#inputMode2"), "joystick");
  await page.locator("#tube").click({ button: "right" });
  await page.click("#viewSettings");
  await page.locator("#settingsFlyout").getByRole("button", { name: "Input", exact: true }).click();
  await page.click("#setupInput");
  await port(1).selectOption("keyboard");
  await page.click("#closeControllers");
  assert.equal(await page.inputValue("#inputMode"), "pad1", "Cancel should discard the draft");
  assert.deepEqual(errors, []);
  console.log(engine, "two-port keyboard, gamepad, fire, drift and disconnect passed");
  await page.close();
}

try {
  for (const engine of ["atari800", "altirra"]) await check(engine);
} finally {
  await browser.close();
}
