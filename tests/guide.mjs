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
  await page.goto(process.env.PLAYER_URL || "http://127.0.0.1:8080/");
  await page.click("#cancelSwitch");
  for (const machine of ["xl","xe","800"]) {
    for (const video of ["pal","ntsc"]) {
      for (const scan of [true,false]) {
        await page.evaluate(data => {
          for (const [id, value] of Object.entries(data)) {
            const node = document.getElementById(id);
            node[id === "scan" ? "checked" : "value"] = value;
            node.dispatchEvent(new Event("change", { bubbles: true }));
          }
        }, {machine,video,scan});
        await page.locator("#scene").evaluate(img=>img.decode());
        const scene=await page.getAttribute("#stage","data-scene");
        await page.locator("#guideBadge img").evaluate(img => img.decode());
        assert.equal(await page.locator("#guideBadge img").evaluate(img => new URL(img.src).origin === location.origin), true);
        console.log(scene, await page.locator("#comicGuide").boundingBox());
        await page.click("#portrait",{trial:true});
        await page.click("#helpTab",{trial:true});
        assert.equal(await page.locator("#guideBadge span").count(), 0);
        assert.doesNotMatch(await page.innerText("#helpTab"), /cunning little tour/i);
        assert.equal(await page.locator("#helpTab span > *").count(), 0);
        assert.match(await page.innerText("#helpTab"), /\bhelp\b/i);
        await page.mouse.move(1, 1);
        if (process.env.GUIDE_DIR) await page.screenshot({path:process.env.GUIDE_DIR+"/"+scene+".jpg"});
      }
    }
  }
  await page.click("#helpTab");
  for(let i=0;i<7;i++){
    const target = page.locator(".tourTarget");
    console.log(await target.evaluate(n=>n.id||n.ariaLabel),await page.textContent("#tour h2"));
    if(process.env.GUIDE_DIR) await page.screenshot({path:process.env.GUIDE_DIR+"/step"+i+".jpg"});
    await page.click("#nextTip");
  }
  await page.reload();
  await page.waitForFunction(() => document.querySelector("#status").textContent === "Running");
  assert.ok(await page.isHidden("#comicGuide"));
  await page.selectOption("#view", "receiver", {force: true});
  await page.click("#quickSwitch");
  await page.click("#quickHelp");
  await page.waitForSelector("#tour");
  await page.keyboard.press("Escape");
  assert.ok(await page.isHidden("#tour"));
  assert.equal(await page.inputValue("#view"), "receiver");
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
