import assert from "node:assert/strict";

// A tight BASIC loop owns the border until Break returns control to the editor.
// Executing a second immediate command proves that BASIC really accepted input.
export async function checkBasicBreak(page) {
  const screen = page.locator("canvas").first();
  const border = () =>
    Array.from(
      document
        .querySelector("canvas")
        .getContext("2d")
        .getImageData(3, 110, 1, 1)
        .data.slice(0, 3),
    ).join(",");
  const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  async function line(source) {
    await screen.focus();
    await page.keyboard.type(source, { delay: 58 });
    await page.keyboard.press("Enter");
    await delay(180);
  }

  // Allow the replacement OS to finish its cold start before typing.
  await delay(3500);
  await page.locator("#tube").click({ button: "right" });
  await page.locator("#displayMenu [data-view=receiver]").click();
  await page.locator("#tube").click({ button: "right" });
  await page.locator("#drawer").click();
  assert.ok(await screen.evaluate((node) => document.activeElement === node));
  const cap = (name) =>
    page
      .locator("#keyScene #keyboard")
      .getByRole("button", { name, exact: true });
  await page.keyboard.down("u");
  assert.ok(await cap("U").evaluate((node) => node.classList.contains("down")));
  await page.keyboard.up("u");
  await page.keyboard.press("Backspace");
  // Exercise the photographed keyboard's electrical matrix, including the
  // Shift+Delete line action that an ASCII-only implementation loses.
  await page.keyboard.type("this line must be deleted", { delay: 35 });
  await cap("Shift").first().click();
  await cap("Backspace").click();
  for (const name of "POKE 712,70".split("")) {
    await cap(name === " " ? "Space" : name).click();
    await delay(45);
  }
  await cap("Return").click();
  await delay(300);
  const photographed = await page.evaluate(border);
  await line("poke 712,198");
  assert.notEqual(await page.evaluate(border), photographed);
  await line("poke 712,70");
  assert.equal(
    await page.evaluate(border),
    photographed,
    "Photo key actions executed a real BASIC command",
  );
  await page.keyboard.type("poke 712,190", { delay: 60 });
  for (const [arrow, legend] of [
    ["ArrowUp", "-"],
    ["ArrowDown", "="],
    ["ArrowLeft", "+"],
    ["ArrowRight", "*"],
    ["ArrowLeft", "+"],
  ]) {
    await page.keyboard.down(arrow);
    if (await cap(legend).count())
      assert.ok(
        await cap(legend).evaluate((node) => node.classList.contains("down")),
      );
    assert.ok(
      await cap("Ctrl").evaluate((node) => node.classList.contains("down")),
    );
    await page.keyboard.up(arrow);
    await delay(80);
  }
  // The last Left positions the editor on the zero. Replace it with eight.
  await page.keyboard.type("8");
  await page.keyboard.press("Enter");
  await delay(350);
  const edited = await page.evaluate(border);
  await line("poke 712,70");
  assert.notEqual(await page.evaluate(border), edited);
  await line("poke 712,198");
  assert.equal(await page.evaluate(border), edited);
  await page.locator("#tube").click({ button: "right" });
  await page.locator("#displayMenu [data-view=room]").click();
  await line("10 poke 712,70:goto 10");
  await line("run");
  await page.waitForFunction(() => {
    const [r, g, b] = document
      .querySelector("canvas")
      .getContext("2d")
      .getImageData(3, 110, 1, 1).data;
    return r > g + 15 && r > b + 10;
  });
  const running = await page.evaluate(border);
  for (const trigger of ["photo", "floating", "Pause", "F7"]) {
    if (trigger === "floating") {
      await page.locator("#tube").click({ button: "right" });
      await page.locator("#displayMenu [data-view=receiver]").click();
      await page.locator("#tube").click({ button: "right" });
      await page.locator("#drawer").click();
    }
    if (trigger === "photo" || trigger === "floating") {
      const root = trigger === "photo" ? "#stage" : "#keyScene";
      await page
        .locator(root + " #keyboard button")
        .filter({ hasText: /^Break$/ })
        .first()
        .click();
      if (trigger === "floating") {
        await page.locator("#tube").click({ button: "right" });
        await page.locator("#displayMenu [data-view=room]").click();
      }
    } else {
      await screen.focus();
      await page.keyboard.press(trigger);
    }
    await delay(200);
    await line("poke 712,198");
    await page.waitForFunction(() => {
      const [r, g, b] = document
        .querySelector("canvas")
        .getContext("2d")
        .getImageData(3, 110, 1, 1).data;
      return g > r + 15 && g > b + 10;
    });
    assert.notEqual(await page.evaluate(border), running);
    await line("run");
    await page.waitForFunction(
      (color) =>
        Array.from(
          document
            .querySelector("canvas")
            .getContext("2d")
            .getImageData(3, 110, 1, 1)
            .data.slice(0, 3),
        ).join(",") === color,
      running,
    );
    console.log(
      "BASIC loop interrupted and immediate command executed:",
      trigger,
    );
  }
}
