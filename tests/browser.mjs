import { chromium } from 'playwright';
import assert from 'node:assert/strict';
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto('http://127.0.0.1:8080/');
  await page.getByRole('button',{name:'Settings'}).click();
  for (const [model, prefix] of [['800','800'], ['xl','800xl'], ['xe','130xe']]) {
    await page.getByLabel('Model',{exact:true}).selectOption(model);
    for (const standard of ['ntsc','pal']) {
      await page.getByLabel('Video standard').selectOption(standard);
      for (const television of [false,true]) {
        await page.getByRole('switch',{name:'Scanlines'}).setChecked(television);
        const path = 'backgrounds/'+prefix+'-'+standard+'-'+(television?'tv':'monitor')+'.webp';
        await page.waitForFunction(path => {
          const image = document.getElementById('scene');
          return image.getAttribute('src') === path && image.complete && image.naturalWidth > 0;
        },path);
      }
    }
  }
  await page.locator('input[type=file]').setInputFiles(process.argv[2]);
  await page.getByRole('combobox',{name:'Input',exact:true}).selectOption('joystick');
  await page.getByRole('button',{name:'Power on'}).click();
  await page.waitForFunction(() => document.getElementById('status').textContent === 'Running');
  // Sample blank border pixels written by the boot sector on every scanline.
  const pixel = () => [...document.querySelector('canvas').getContext('2d')
    .getImageData(5,110,1,1).data].join(',');
  await page.keyboard.down('ArrowRight');
  await page.waitForFunction(() => {
    const data = document.querySelector('canvas').getContext('2d').getImageData(5,110,1,1).data;
    return Math.max(...data.slice(0,3)) > 30;
  });
  // Wait for the boot loop by requiring input changes to repeat reversibly.
  await page.waitForTimeout(2500);
  const right = await page.evaluate(pixel);
  await page.keyboard.down('Space');
  await page.waitForFunction(({old}) => {
    const value = [...document.querySelector('canvas').getContext('2d').getImageData(5,110,1,1).data].join(',');
    return value !== old;
  }, {old:right});
  await page.keyboard.up('Space');
  await page.waitForFunction(old => [...document.querySelector('canvas').getContext('2d')
    .getImageData(5,110,1,1).data].join(',') === old, right);
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
