'use strict';
// P03 Playwright E2E regression for OPPO Pad Mini 8.8" 3:2 (2520x1680 @ 3x => 840x560 CSS dp)
// Verifies landscape (840x560) & portrait (560x840) layout integrity, Android 16 Edge-to-Edge
// safe-area insets, 2.99mm narrow-bezel grip clearance, River Map visibility, and Cottage Search fold.
const assert = require('node:assert/strict');
const {chromium} = require('playwright');

const URL = process.env.GAME_URL || 'http://127.0.0.1:8793/';

function installAndroidPadMock(page, insets = {top: 16, right: 0, bottom: 10, left: 0, bezelGuardX: 12}){
 return page.addInitScript(initInsets => {
  window.MoonlightAndroid = {
   getRuntimeInfoJson: () => JSON.stringify({
    protocolVersion: 1,
    platform: 'android',
    device: 'OPPO Pad Mini',
    androidApi: 36,
    appVersion: '1.0.0',
    capabilities: {
     localAssets: true,
     audioVolume: true,
     offlineASR: false,
     offlineTTS: false,
     nativeStorage: true,
     immersiveUI: true,
     stylus: true
    }
   }),
   getAudioStateJson: () => JSON.stringify({
    muted: false,
    volume: 10,
    maxVolume: 15,
    volumeRatio: 10 / 15,
    source: 'android'
   }),
   getSafeInsetsJson: () => JSON.stringify(initInsets),
   loadState: () => null,
   saveState: () => true
  };
 }, insets);
}

async function testLandscape840x560(browser){
 const page = await browser.newPage({viewport: {width: 840, height: 560}});
 const errors = [];
 page.on('pageerror', err => errors.push(err.message));
 try {
  await installAndroidPadMock(page);
  await page.goto(URL);
  await page.getByRole('button', {name: 'Play', exact: true}).click();
  await page.locator('#choices .action.letter').first().waitFor();

  const mail = await page.evaluate(() => {
   const header = document.querySelector('header');
   const cs = getComputedStyle(header);
   const deskCs = getComputedStyle(document.querySelector('.desk'));
   const world = document.querySelector('#world').getBoundingClientRect();
   const tally = document.querySelector('.tally').getBoundingClientRect();
   const bear = document.querySelector('[data-place="bear"]').getBoundingClientRect();
   const home = document.querySelector('.place.home').getBoundingClientRect();
   const foot = document.querySelector('.mapfoot').getBoundingClientRect();
   const brand = document.querySelector('.brand').getBoundingClientRect();
   const navLast = document.querySelector('nav button:last-child').getBoundingClientRect();
   const letters = [...document.querySelectorAll('#choices .action.letter')].map(el => {
    const r = el.getBoundingClientRect();
    return {top: Math.round(r.top), left: Math.round(r.left), width: Math.round(r.width)};
   });
   const warmup = document.querySelector('#choices .warmup-bar')?.getBoundingClientRect() || null;
   return {
    platform: document.documentElement.dataset.runtimePlatform,
    scrollW: document.documentElement.scrollWidth,
    scrollH: document.documentElement.scrollHeight,
    worldH: Math.round(world.height),
    headerPadTop: parseFloat(cs.paddingTop),
    headerPadLeft: parseFloat(cs.paddingLeft),
    headerPadRight: parseFloat(cs.paddingRight),
    deskPadLeft: parseFloat(deskCs.paddingLeft),
    deskPadRight: parseFloat(deskCs.paddingRight),
    brandLeft: Math.round(brand.left),
    navRightGap: Math.round(window.innerWidth - navLast.right),
    tallyBottom: Math.round(tally.bottom),
    bearTop: Math.round(bear.top),
    homeBottom: Math.round(home.bottom),
    footTop: Math.round(foot.top),
    letters,
    warmupWidth: warmup ? Math.round(warmup.width) : 0
   };
  });

  assert.equal(mail.platform, 'android');
  assert.ok(mail.scrollW <= 840, 'no horizontal overflow at 840x560: ' + mail.scrollW);
  assert.ok(mail.scrollH <= 560, 'no vertical overflow in Mail phase at 840x560: ' + mail.scrollH);
  assert.ok(mail.worldH >= 290, 'world diorama should remain generous in 3:2 landscape: ' + mail.worldH);
  assert.ok(mail.headerPadTop >= 20, 'Android 16 top safe inset applied: ' + mail.headerPadTop);
  assert.ok(mail.headerPadLeft >= 28 && mail.headerPadRight >= 28, 'narrow-bezel horizontal guard applied on header');
  assert.ok(mail.deskPadLeft >= 30 && mail.deskPadRight >= 30, 'narrow-bezel horizontal guard applied on desk');
  assert.ok(mail.brandLeft >= 26 && mail.navRightGap >= 26, 'header controls stay clear of 2.99mm edge grip');
  assert.ok(mail.tallyBottom < mail.bearTop, `tally (${mail.tallyBottom}) must not overlap Bear's Tower (${mail.bearTop})`);
  assert.ok(mail.homeBottom <= mail.footTop, `Post Office (${mail.homeBottom}) must stay clear of mapfoot (${mail.footTop})`);
  assert.equal(mail.letters.length, 2, 'two starter letters visible');
  assert.ok(Math.abs(mail.letters[0].top - mail.letters[1].top) <= 2, 'letters sit side-by-side in 2 columns');
  assert.ok(mail.warmupWidth >= mail.letters[0].width * 1.8, 'warmup bar spans full choices width above letters');

  // Dynamic safe_insets push (e.g., transient system bar / camera cutout change)
  const updatedPadLeft = await page.evaluate(() => {
   window.NativeBridge._onNativeEvent('safe_insets', JSON.stringify({
    top: 28, right: 20, bottom: 16, left: 20, bezelGuardX: 16
   }));
   return {
    left: parseFloat(getComputedStyle(document.querySelector('header')).paddingLeft),
    top: parseFloat(getComputedStyle(document.querySelector('header')).paddingTop)
   };
  });
  assert.ok(updatedPadLeft.left >= 50, 'dynamic safe_insets left + bezel guard reflected: ' + updatedPadLeft.left);
  assert.ok(updatedPadLeft.top >= 34, 'dynamic safe_insets top reflected: ' + updatedPadLeft.top);

  // Restore baseline insets for subsequent layout checks
  await page.evaluate(() => {
   window.NativeBridge._onNativeEvent('safe_insets', JSON.stringify({
    top: 16, right: 0, bottom: 10, left: 0, bezelGuardX: 12
   }));
  });

  // Load phase check
  await page.locator('#choices .action.letter').first().click();
  await page.locator('#choices .action:has(.cargo-art)').first().waitFor();
  const load = await page.evaluate(() => ({
   scrollW: document.documentElement.scrollWidth,
   scrollH: document.documentElement.scrollHeight,
   worldH: Math.round(document.querySelector('#world').getBoundingClientRect().height)
  }));
  assert.ok(load.scrollW <= 840 && load.scrollH <= 560, 'Load phase fits 840x560 cleanly: ' + JSON.stringify(load));
  assert.ok(load.worldH >= 300, 'Load phase world height generous: ' + load.worldH);

  // River Map dialog check: 4-col grid + selected detail panel visible inside dialog viewport
  await page.locator('#riverMap').click();
  await page.locator('.rm-river-grid .rm-chapter').first().waitFor();
  const rm = await page.evaluate(() => {
   const dlg = document.querySelector('dialog');
   const dr = dlg.getBoundingClientRect();
   const det = document.querySelector('.rm-detail').getBoundingClientRect();
   const cols = getComputedStyle(document.querySelector('.rm-river-grid')).gridTemplateColumns.split(' ').length;
   return {
    cols,
    dlgScrollW: dlg.scrollWidth,
    dlgClientW: dlg.clientWidth,
    dlgBottom: Math.round(dr.bottom),
    detailTop: Math.round(det.top)
   };
  });
  assert.equal(rm.cols, 4, 'River Map uses 4-column grid at 840x560');
  assert.ok(rm.dlgScrollW <= rm.dlgClientW + 2, 'River Map has no horizontal overflow');
  assert.ok(rm.detailTop < rm.dlgBottom - 24, 'Chapter detail header is visible without scrolling');
  await page.locator('dialog .close').click();

  // Preposition Search Cottage (#protoStage) check: interactive spots visible above the fold
  await page.goto(URL + '?preview=preposition-proto');
  await page.getByRole('button', {name: 'Play', exact: true}).click();
  await page.locator('.cottage-spot').first().waitFor();
  const cottage = await page.evaluate(() => {
   const stage = document.querySelector('#protoStage').getBoundingClientRect();
   const spots = [...document.querySelectorAll('.cottage-spot')].map(el => el.getBoundingClientRect());
   const visibleAboveFold = spots.filter(r => r.top < stage.bottom - 20).length;
   return {
    scrollW: document.documentElement.scrollWidth,
    stageH: Math.round(stage.height),
    totalSpots: spots.length,
    visibleAboveFold
   };
  });
  assert.ok(cottage.scrollW <= 840, 'no horizontal overflow in Cottage Search at 840x560');
  assert.ok(cottage.stageH >= 380, 'compact desk leaves generous protoStage height: ' + cottage.stageH);
  assert.ok(cottage.visibleAboveFold >= 3, 'interactive cottage spots visible above fold: ' + cottage.visibleAboveFold + '/' + cottage.totalSpots);

  assert.deepEqual(errors, []);
 } finally {
  await page.close();
 }
}

async function testPortrait560x840(browser){
 const page = await browser.newPage({viewport: {width: 560, height: 840}});
 const errors = [];
 page.on('pageerror', err => errors.push(err.message));
 try {
  await installAndroidPadMock(page);
  await page.goto(URL);
  await page.getByRole('button', {name: 'Play', exact: true}).click();
  await page.locator('#choices .action.letter').first().waitFor();

  const port = await page.evaluate(() => {
   const h1 = document.querySelector('header h1').getBoundingClientRect();
   const brand = document.querySelector('.brand').getBoundingClientRect();
   const navLast = document.querySelector('nav button:last-child').getBoundingClientRect();
   const mt = document.querySelector('.map-title').getBoundingClientRect();
   return {
    scrollW: document.documentElement.scrollWidth,
    h1Height: Math.round(h1.height),
    brandLeft: Math.round(brand.left),
    brandBottom: Math.round(brand.bottom),
    navRightGap: Math.round(window.innerWidth - navLast.right),
    mapTitleTop: Math.round(mt.top)
   };
  });

  assert.ok(port.scrollW <= 560, 'no horizontal overflow at 560x840 portrait: ' + port.scrollW);
  assert.ok(port.h1Height <= 34, 'Moonlight Post title stays single-line in 3:2 portrait: ' + port.h1Height);
  assert.ok(port.brandBottom < port.mapTitleTop, `header brand (${port.brandBottom}) must not collide with map-title (${port.mapTitleTop})`);
  assert.ok(port.brandLeft >= 24 && port.navRightGap >= 24, 'portrait header respects narrow-bezel guard');
  assert.deepEqual(errors, []);
 } finally {
  await page.close();
 }
}

(async () => {
 const browser = await chromium.launch({channel: 'chrome'});
 try {
  await testLandscape840x560(browser);
  await testPortrait560x840(browser);
  console.log('PASS: OPPO Pad Mini 8.8" 3:2 landscape (840x560) & portrait (560x840) safe-area, narrow-bezel, River Map & Cottage Search E2E');
 } finally {
  await browser.close();
 }
})().catch(err => {
 console.error(err);
 process.exitCode = 1;
});
