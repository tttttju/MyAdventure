// Standalone fixture also opens directly from disk for touch and visual playtests.
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const {pathToFileURL} = require('node:url');
const path = require('node:path');
const url = pathToFileURL(path.resolve(__dirname, 'fixtures/reed-cove.html')).href;

(async () => {
  const browser = await chromium.launch({channel: 'chrome'});
  try {
    const errors = [];
    for (const input of ['click', 'keyboard', 'touch']) {
      const mobile = input === 'touch';
      const page = await browser.newPage({
        hasTouch: mobile, isMobile: mobile,
        viewport: mobile ? {width: 320, height: 568} : {width: 940, height: 680},
        reducedMotion: 'reduce'
      });
      page.on('pageerror', error => errors.push(error.message));
      page.on('requestfailed', req => errors.push(req.url()));
      const button = action => page.locator('[data-action="' + action + '"]');
      async function use(action) {
        const target = button(action);
        if (input === 'keyboard') {
          for (let n = 0; n < 16; n++) {
            if (await target.evaluate(el => el === document.activeElement)) break;
            await page.keyboard.press('Tab');
          }
          assert(await target.evaluate(el => el === document.activeElement), action + ' tab stop');
          await page.keyboard.press('Enter');
        } else if (mobile) {
          const box = await target.boundingBox();
          assert(box.width >= 44 && box.height >= 44, action + ' touch size');
          await target.tap();
        } else await target.click();
      }
      const at = x => page.waitForFunction(n => saved.x === n, x);
      for (const route of ['shore', 'boat']) {
        await page.goto(url);
        await use(route);
        await at(23);
        assert.equal(await page.evaluate(() => saved.route), route);
        await use('find-red-bag');
        await page.waitForFunction(() => saved.x > 38 && saved.x < 74);
        if (input === 'keyboard') {
          await page.keyboard.down('ArrowLeft');
          await page.keyboard.up('ArrowLeft');
        } else {
          const rect = await page.locator('.rc-field').boundingBox();
          const x = await page.evaluate(() => saved.x);
          const point = [rect.x + rect.width * x / 100, rect.y + rect.height * .94];
          if (mobile) await page.touchscreen.tap(...point);
          else await page.mouse.click(...point);
        }
        const stopped = await page.evaluate(() => saved.x);
        await page.waitForTimeout(180);
        assert.equal(await page.evaluate(() => saved.x), stopped);
        await use('frog'); await at(11);
        for (const [id, x] of [['blue-bag', 36], ['red-hat', 60.5], ['red-bag', 85]]) {
          await use('find-' + id); await at(x);
          assert(await page.evaluate(key => saved.discovered.includes(key), id));
        }
        console.log('PASS', input, route, 'stop, reverse, discover all three');
      }
      await page.close();
    }
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
