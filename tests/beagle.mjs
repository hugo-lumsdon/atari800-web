// Run against the built player served on localhost. Use the real XEX and WASM.
import assert from "node:assert/strict";
import { chromium } from "playwright";

const browser = await chromium.launch(process.env.BROWSER_PATH
  ? { executablePath: process.env.BROWSER_PATH } : { channel: process.env.PLAYWRIGHT_CHANNEL });
try {
  const page = await browser.newPage();
  const host = process.env.PLAYER_URL || "http://localhost:8080/";
  let version;
  for (const video of ["pal", "ntsc"]) {
    const pointer = page.waitForResponse(r => new URL(r.url()).pathname.endsWith("/web-builds/latest"));
    const binary = page.waitForResponse(r => r.url().endsWith(".xex"));
    await page.goto(host + "?game=beagle-3d&video=" + video);
    await page.waitForFunction(() => document.getElementById("status").textContent === "Running");
    version = (await (await pointer).text()).trim();
    assert.match(version, /^[0-9a-f]{40}$/);
    assert.ok((await binary).url().endsWith("/" + version + "/beagle-3d-" + video.toUpperCase() + ".xex"));
    const values = await page.evaluate(() => {
      const get = id => document.getElementById(id);
      return ["engine","machine","memory","video","basic","inputMode"].map(id => get(id).value)
        .concat(get("file").files[0]?.name);
    });
    assert.deepEqual(values, ["atari800","xe","1",video,"off","joystick","beagle-3d-"+video.toUpperCase()+".xex"]);
    // Wait for the green playfield. A running OS or blank boot screen isn't enough.
    await page.waitForFunction(() => {
      const c = document.querySelector("canvas");
      const pixels = c.getContext("2d").getImageData(0,0,c.width,c.height).data;
      let green = 0;
      for (let i=0; i<pixels.length; i+=4)
        if (pixels[i+1] > pixels[i]+20 && pixels[i+1] > pixels[i+2]+25) green++;
      return green > c.width*c.height/5;
    }, null, {timeout:15000});
    console.log("Beagle 3D", video, version, "booted");
  }
  // A permanent release URL must boot without resolving today's latest build.
  await page.route("**/web-builds/latest*", route => route.abort());
  await page.goto(host + "?game=beagle-3d&video=pal&version=" + version);
  await page.waitForFunction(() => document.getElementById("status").textContent === "Running");
  assert.equal(await page.locator("#file").evaluate(e => e.files[0]?.name), "beagle-3d-PAL.xex");
  await page.route("**/beagle-3d-PAL.xex", route => route.fulfill({body:"invalid"}));
  await page.goto(host + "?game=beagle-3d&version=" + version);
  await page.waitForFunction(() => document.getElementById("notice").textContent.includes("checksum mismatch"));
  assert.equal(await page.locator("#file").evaluate(e => e.files.length), 0);
} finally {
  await browser.close();
}
