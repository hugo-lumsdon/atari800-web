import assert from "node:assert/strict";
import { chromium } from "playwright";
const browser = await chromium.launch({
  channel: process.env.PLAYWRIGHT_CHANNEL,
  executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH,
});
const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, reducedMotion: "reduce" });
page.setDefaultTimeout(15000);
const errors = [];
page.on("pageerror", error => errors.push(error.message));
try {
  await page.addInitScript(() => {
    localStorage.setItem("atari800.guide.v1:" + new URL(".", location.href).pathname, "dismissed");
  });
  await page.goto(process.env.PLAYER_URL || "http://127.0.0.1:8080/");
  await page.click("#cancelSwitch");
  const seen = new Set();
  async function switchTo(...choices) {
    await page.click("#quickSwitch");
    for (const choice of choices) await page.check('#switchPanel input[value="' + choice + '"]');
    await page.click("#applySwitch");
    await page.waitForSelector("#quickSwitch:enabled");
  }
  async function checkFace() {
    const face = page.locator("#comicGuide #guideBadge img");
    await face.waitFor({ state: "visible" });
    await face.evaluate(img => img.decode());
    assert.ok(await face.evaluate(img => img.naturalWidth > 0 && new URL(img.src).origin === location.origin));
    return face.getAttribute("src");
  }
  for (const machine of ["xl","xe","800"]) {
    for (const video of ["pal","ntsc"]) {
      for (const scan of [true,false]) {
        const display = scan ? "tv" : "monitor";
        await switchTo(machine, video, display);
        const scene = await page.getAttribute("#stage", "data-scene");
        assert.equal(scene, (machine === "xl" ? "800xl" : machine === "xe" ? "130xe" : "800") + "-" + video + "-" + display);
        await page.locator("#scene").evaluate(img => img.decode());
        const src = await checkFace();
        if (scan) assert.ok(!seen.has(src));
        else assert.ok(seen.has(src));
        seen.add(src);
        console.log(scene, src);
        await page.click("#portrait",{trial:true});
        await page.click("#helpTab",{trial:true});
        assert.equal(await page.locator("#guideBadge span").count(), 0);
        assert.doesNotMatch(await page.innerText("#helpTab"), /cunning little tour/i);
        assert.equal(await page.locator("#helpTab span > *").count(), 0);
        assert.match(await page.innerText("#helpTab"), /\bhelp\b/i);
        await page.mouse.move(1, 1);
        if (process.env.GUIDE_DIR) await page.screenshot({path:process.env.GUIDE_DIR+"/"+scene+".jpg"});
      }
      if (machine === "800" && video === "ntsc") break;
      await page.click("#hideHint");
      await switchTo("tv");
      assert.ok(await page.isHidden("#comicGuide"));
    }
  }
  assert.equal(seen.size, 6);
  await page.click("#helpTab");
  for(let i=0;i<7;i++){
    await checkFace();
    const target = page.locator(".tourTarget");
    console.log(await target.evaluate(n=>n.id||n.ariaLabel),await page.textContent("#tour h2"));
    if(process.env.GUIDE_DIR) await page.screenshot({path:process.env.GUIDE_DIR+"/step"+i+".jpg"});
    await page.click("#nextTip");
  }
  await page.reload();
  await page.waitForFunction(() => document.querySelector("#status").textContent === "Running");
  assert.ok(await page.isHidden("#comicGuide"));
  for (const machine of ["xl", "xe", "800"]) {
    for (const video of ["pal", "ntsc"]) {
      await switchTo(machine, video, "tv");
      assert.ok(await page.isHidden("#comicGuide"));
    }
  }
  await switchTo("xe", "ntsc", "receiver");
  await page.click("#quickSwitch");
  await page.click("#quickHelp");
  await page.waitForSelector("#tour");
  assert.equal(await checkFace(), "guides/doc-brown.jpg");
  await page.keyboard.press("Escape");
  assert.ok(await page.isHidden("#tour"));
  assert.equal(await page.inputValue("#view"), "receiver");
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
