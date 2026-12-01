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
