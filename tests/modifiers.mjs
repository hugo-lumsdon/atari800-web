import assert from "node:assert/strict";
import { chromium } from "playwright";

const browser = await chromium.launch({
  channel: process.env.PLAYWRIGHT_CHANNEL,
  executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH,
});

async function check(engine) {
  const page = await browser.newPage({ viewport: { width: 1672, height: 941 } });
  await page.addInitScript(engine => {
    const key = "atari800.preferences.v1:" + new URL(".", location.href).pathname;
    localStorage.setItem(key, JSON.stringify({ engine }));
  }, engine);
  await page.goto(process.env.PLAYER_URL || "http://127.0.0.1:8080/");
  await page.waitForFunction(() => document.querySelector("#status").textContent === "Running");
  await page.waitForTimeout(5000);
  assert.equal(await page.inputValue("#engine"), engine);

  const screen = page.locator("canvas").first();
  const cap = name => page.locator("#keyboard").getByRole("button", { name, exact: true });
  const keys = page.keyboard;
  const type = text => keys.type(text, { delay: 150 });
  const border = () => document.querySelector("canvas").getContext("2d")
    .getImageData(3, 110, 1, 1).data.slice(0, 3).join(",");

  for (const view of ["room", "floating"]) {
    if (view === "floating") {
      await page.locator("#tube").click({ button: "right" });
      await page.click('#displayMenu [data-view="receiver"]');
      await page.locator("#tube").click({ button: "right" });
      await page.click("#drawer");
    }
    // Let BASIC compare the actual characters. Ctrl-plus moves left so
    // the next character overwrites X. The border changes only on success.
    const before = await page.evaluate(border);
    await screen.focus();
    await type('if "');
    await keys.press("Shift+Equal");
    await page.waitForTimeout(150);
    await cap("=").click({ modifiers: ["Shift"] });
    // Separate repeated presses of the same Atari key on fast browser runners.
    await page.waitForTimeout(150);
    await cap("Shift").last().click();
    await keys.press("Equal");
    await page.waitForTimeout(150);
    await cap("Shift").first().click();
    await cap("=").click();
    await page.waitForTimeout(150);
    await type("x");
    await cap("+").click({ modifiers: ["Control"] });
    await page.waitForTimeout(150);
    await cap("=").click();
    await page.waitForTimeout(150);
    await type('u');
    await cap("Ctrl").click();
    await cap("+").click();
    await page.waitForTimeout(150);
    await type('l"="+|||=l" then poke 712,' + (view === "room" ? 190 : 198));
    await keys.press("Enter");
    await page.waitForFunction(previous => {
      const pixel = document.querySelector("canvas").getContext("2d")
        .getImageData(3, 110, 1, 1).data;
      return pixel.slice(0, 3).join(",") !== previous;
    }, before, { timeout: 8000 }).catch(error => {
      throw new Error(engine + " " + view + " BASIC did not change the border", { cause: error });
    });
    if (process.env.PREVIEW) await screen.screenshot({path: process.env.PREVIEW + "/" + engine + "-" + view + ".png"});
    assert.notEqual(await page.evaluate(border), before, engine + " " + view);
    console.log(engine, view, "Shift and Ctrl passed");
  }
  await page.close();
}

try {
  await checkMatrix();
  for (const engine of ["atari800", "altirra"]) await check(engine);
} finally {
  await browser.close();
}

// Exercise each photographed cap through the real keyboard handlers with a
// recording core. BASIC tests above check the end-to-end character semantics.
async function checkMatrix() {
  const page = await browser.newPage();
  // The build stamps all modules together. Resolve the keyboard from the
  // shipped entry point so this fixture also works with unversioned sources.
  const root = process.env.PLAYER_URL || "http://127.0.0.1:8080/";
  const html = await (await page.request.get(root)).text();
  const entry = html.match(/src="(player(?:-[a-f0-9]+)?\.mjs)"/);
  assert.ok(entry, "Missing player module in index.html");
  const keyboardModule = "./" + entry[1].replace(/^player/, "keyboard");
  await page.route("**/matrix.html", route => route.fulfill({
    contentType: "text/html",
    body: '<div id="stage"></div><canvas tabindex="0"></canvas><div id="keyboard"></div><div id="consoleKeys"></div><select id="inputMode"></select>',
  }));
  await page.goto(new URL("matrix.html", root).href);
  const count = await page.evaluate(async modulePath => {
    const { createKeyboard } = await import(modulePath);
    const keyboard = createKeyboard(() => true);
    const scenes = await (await fetch("controls.json")).json();
    let checks = 0;
    for (const [scene, { keys }] of Object.entries(scenes)) {
      document.getElementById("stage").dataset.scene = scene;
      keyboard.mapPhotoKeys(keys);
      const caps = [...document.querySelectorAll("#keyboard button")];
      const modifiers = name => caps.filter(key => key.textContent === name);
      const shifts = modifiers("Shift");
      const [ctrl] = modifiers("Ctrl");
      if (shifts.length !== 2 || !ctrl) throw Error(scene + " missing modifiers");
      function read() {
        let result;
        keyboard.step({ step: (...args) => { result = args; } });
        return result;
      }
      for (const key of caps) {
        if (["Ctrl", "Shift", "Break"].includes(key.textContent)) continue;
        let base;
        for (const shift of [null, ...shifts]) {
          for (const control of [null, ctrl]) {
            const bits = (shift ? 64 : 0) | (control ? 128 : 0);
            for (const physical of [false, true]) {
              if (physical) {
                key.dispatchEvent(new MouseEvent("click", { shiftKey: !!shift, ctrlKey: !!control }));
              } else {
                shift?.click();
                control?.click();
                key.click();
              }
              const [, , ascii, code] = read();
              base ??= code;
              if (code !== (base | bits) || (!code && ascii !== 108) ||
                  read().some(Boolean) || document.querySelector('#keyboard [aria-pressed="true"]'))
                throw Error([scene, key.textContent, bits, physical, ascii, code].join(" "));
              checks++;
            }
          }
        }
      }
    }
    return checks;
  }, keyboardModule);
  console.log(count, "keyboard matrix checks passed");
  await page.close();
}
