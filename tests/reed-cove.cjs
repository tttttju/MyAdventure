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
      const snapshot = () => page.evaluate(() => saved);
      async function roundTrip() {
        const before = await snapshot();
        const slots = () => page.locator('[data-action^="find-"]').evaluateAll(buttons =>
          buttons.map(b => [b.dataset.action, b.style.left, b.hidden]));
        const layout = await slots();
        for (let i = 0; i < 3; i++) {
          const toggle = page.locator('header button');
          if (mobile) await toggle.tap();
          else if (input === 'keyboard') {
            await page.keyboard.press('Shift+Tab');
            // Use native tab traversal even if focus was on a prop that just disappeared.
            for (let n = 0; n < 16 && !await toggle.evaluate(el => el === document.activeElement); n++)
              await page.keyboard.press('Tab');
            await page.keyboard.press('Enter');
          } else await toggle.click();
          assert.equal(await page.locator('.reed-cove').count(), 0);
          if (mobile) await toggle.tap();
          else if (input === 'keyboard') await page.keyboard.press('Enter');
          else await toggle.click();
        }
        assert.deepEqual(await snapshot(), before);
        assert.deepEqual(await slots(), layout);
        const actor = await page.locator('.rc-player').evaluate(el => parseFloat(el.style.left));
        assert.equal(actor, before.x);
        assert.equal(await page.locator('.rc-carry .rc-item-art').getAttribute('data-color'), 'blue');
      }
      const at = x => page.waitForFunction(n => saved.x === n, x);
      for (const route of ['shore', 'boat']) {
        await page.goto(url);
        if (mobile) await page.addStyleTag({content: 'header h1 { visibility: hidden }'});
        await use('frog');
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
        // At the far reeds: picking or swapping never calls confirm, even at the target.
        await use('find-red-bag');
        assert.equal((await snapshot()).heldId, 'red-bag');
        await use('find-blue-bag'); await at(36);
        await use('find-blue-bag');
        assert.equal((await snapshot()).heldId, 'blue-bag');
        await roundTrip();
        assert.equal(await button('frog').getAttribute('aria-label'), 'Bring the held item to Frog');
        assert.equal(await button('frog').locator('.rc-offer .rc-item-art').getAttribute('data-color'), 'blue');
        assert.deepEqual(await page.evaluate(() => events), [['listen']]);
        const retry = route === 'boat';
        if (retry) {
          await use('frog'); await at(11);
          await use('frog');
          assert.equal((await snapshot()).heldId, null);
          assert.equal(await page.locator('.reed-cove').getAttribute('data-reaction'), 'retry');
          assert.equal(await button('open-bag').isVisible(), false);
        }
        if (retry) {
          await use('find-red-hat'); await at(60.5);
          await use('find-red-hat');
          assert.equal((await snapshot()).heldId, 'red-hat');
        }
        await use('find-red-bag'); await at(85);
        await use('find-red-bag');
        assert.equal((await snapshot()).heldId, 'red-bag');
        await use('frog'); await at(11);
        assert.equal(await button('frog').getAttribute('aria-label'), 'Give the held item to Frog');
        await use('listen'); // Rehearing at the dock must leave the held bag in hand.
        const expected = [['listen']];
        if (retry) expected.push(['confirm','blue-bag']);
        expected.push(['listen']);
        assert.deepEqual(await page.evaluate(() => events), expected);
        await use('frog');
        expected.push(['confirm','red-bag']);
        assert.deepEqual(await page.evaluate(() => events), expected);
        assert(await button('open-bag').isVisible());
        assert.equal(await page.locator('.rc-card').isVisible(), false);
        // Restore after handoff, before unsealing: A's invitation flag is authoritative.
        if (input === 'click') {
          await page.locator('header button').dblclick();
          assert(await button('open-bag').isVisible());
        }
        await use('open-bag');
        assert(await page.getByRole('img', {name: /birthday invitation/}).isVisible());
        expected.push(['invitation']);
        assert.deepEqual(await page.evaluate(() => events), expected);
        assert(await page.evaluate(() => sound.state === 'running'));
        console.log('PASS', input, route, 'stop, reverse, all picks, 3 restores,',
          retry ? 'wrong then correct,' : 'swap then one confirm,', 'open invitation');
      }
      if (input === 'click') {
        // Blue target, blue hat, red bag; the host supplied another slot order.
        await page.goto(url + '?target=blue');
        await use('boat'); await at(23);
        await use('find-blue-bag'); await at(60.5); await use('find-blue-bag');
        await use('frog'); await at(11); await use('frog'); await use('open-bag');
        assert.deepEqual(await page.evaluate(() => events), [['confirm','blue-bag'],['invitation']]);
        console.log('PASS blue target in another layout');
      }
      await page.close();
    }
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
