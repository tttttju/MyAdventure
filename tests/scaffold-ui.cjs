'use strict';
const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const {fresh, SAVE_KEY} = require('../src/state.js');
const data = require('../data/quests.json');
const voiceManifest = require('../scripts/voice-manifest.json');

const url = process.env.GAME_URL || 'http://127.0.0.1:8793/';

async function checkScaffold(browser, viewport, reducedMotion){
 const page = await browser.newPage({viewport, hasTouch:viewport.width <= 420, reducedMotion: reducedMotion ? 'reduce' : 'no-preference'});
 const errors = [];
 const voicesRequested = [];
 page.on('pageerror', e => errors.push(e.message));
 page.on('response', r => { if(r.status() >= 400) errors.push(r.status() + ' ' + r.url()); });
 page.on('request', r => { if(r.url().includes('/assets/voice/')) voicesRequested.push({url: r.url(), referer: r.headers()['referer'] || ''}); });
 const click = name => page.getByRole('button', {name, exact: true})[viewport.width <= 420 ? 'tap' : 'click']();
 try {
  await page.goto(url);
  await page.getByRole('button', {name:'Play', exact:true}).waitFor();

  // P0-1: Chinese invitation from Tangtang, recorded voice auto-plays, Play stays the accessible name.
  const invite = data.ui.invite;
  assert.equal(await page.locator('#dialog').getAttribute('lang'), 'zh-CN');
  assert.equal(await page.locator('#dialogTitle').innerText(), invite.title);
  const inviteBody = await page.locator('#dialogBody').innerText();
  assert(inviteBody.includes(invite.body));
  const start = page.getByRole('button', {name:'Play', exact:true});
  const startText = (await start.innerText()).replace(/\s+/g, ' ').trim();
  assert.equal(startText, invite.button + ' ▶ ' + invite.buttonEn);
  assert(!(await page.evaluate(() => GameAudio.isPending('zh-invite'))));
  assert(voiceManifest.lines.find(line => line.key === 'zh-invite')?.pending === undefined);
  assert(voicesRequested.some(req => req.url.includes('zh-invite')), 'Recorded invitation voice must be requested');
  await click('Play');
  await page.locator('#dialog').waitFor({state:'hidden'});

  // P0-2: Chinese subtitle is always shown under the English prompt.
  const subtitle = page.locator('#promptZh');
  assert.equal(await subtitle.innerText(), '选一封信，听听居民需要什么。');
  assert(await subtitle.isVisible());
  assert.equal(await subtitle.getAttribute('aria-live'), 'polite', 'Chinese subtitle joins the live region instead of staying silent for screen readers');
  const subtitleStyle = await subtitle.evaluate(el => {
   const css = getComputedStyle(el);
   return {fontSize: parseFloat(css.fontSize), color: css.color, display: css.display};
  });
  assert(subtitleStyle.fontSize >= 12, 'Subtitle stays readable: ' + subtitleStyle.fontSize);
  assert.notEqual(subtitleStyle.display, 'none');

  // P0-3: Main action buttons carry a Chinese sub-label; secondary buttons and learning targets stay English.
  await page.locator('#choices .action.letter').first().click();
  assert.equal(await subtitle.innerText(), '点货物装船，再点另一件可以换货。');
  const labels = await page.locator('#choices button').evaluateAll(btns => btns.map(b => ({
   aria: b.getAttribute('aria-label'),
   text: b.innerText.replace(/\s+/g, ' ').trim(),
   zh: b.querySelector('.action-zh')?.textContent || '',
   zhSize: b.querySelector('.action-zh') ? parseFloat(getComputedStyle(b.querySelector('.action-zh')).fontSize) : null
  })));
  const byAria = Object.fromEntries(labels.map(row => [row.aria, row]));
  assert.equal(byAria['Set sail'].text, 'Set sail 开船');
  assert.equal(byAria['Listen again'].text, 'Listen again 再听一遍');
  assert(byAria['Set sail'].zhSize >= 12);
  assert.equal(byAria['Slow'].zh, '');
  assert.equal(byAria['Open mailbag'].zh, '');
  assert(labels.filter(row => row.aria === 'Red lamp' || row.aria === 'Blue lamp').every(row => row.zh === ''));

  await page.locator('#choices .action:not(.primary):has(.cargo-art)').first().click();
  await click('Set sail');
  assert.equal(await subtitle.innerText(), '说出目的地，由家长确认，也可以直接点头像指路。');
  const routeLabels = await page.locator('#choices button').evaluateAll(btns => Object.fromEntries(btns.map(b => [b.getAttribute('aria-label'), b.innerText.replace(/\s+/g, ' ').trim()])));
  assert.equal(routeLabels['Say it'], 'Say it 说一说');
  assert.equal(routeLabels['Change cargo'], 'Change cargo 换货');
  assert.equal(routeLabels['Duck'], 'Duck');
  assert.equal(routeLabels['Bear'], 'Bear');

  // "Give it to {name}" is built from the resident list and still keeps the English accessible name.
  const seed = fresh(data);
  Object.assign(seed, {phase:'deliver', sender:'duck', dest:'duck', cargo:'red', item:'lamp', heard:{duck:true}});
  await page.evaluate(([key, value]) => localStorage.setItem(key, JSON.stringify(value)), [SAVE_KEY, seed]);
  await page.reload();
  await click('Play');
  const give = await page.getByRole('button', {name:'Give it to Duck', exact:true}).innerText();
  assert.equal(give.replace(/\s+/g, ' ').trim(), 'Give it to Duck 交给小鸭');
  assert.equal(await subtitle.innerText(), '点交付，看看居民的反应。');

  // Other preview entries use the neutral preview invitation, not the first chapter's commission.
  const previewInvite = data.ui.previewInvite;
  voicesRequested.length = 0; // only observe requests made on the preview page itself
  await page.goto(url + '?preview=reed-cove');
  assert.equal(await page.locator('#dialogTitle').innerText(), previewInvite.title);
  const previewBody = await page.locator('#dialogBody').innerText();
  assert(previewBody.includes(previewInvite.body));
  assert(!previewBody.includes(invite.body), 'Preview must not show the chapter-one commission');
  assert(previewBody.includes('芦苇湾试玩 · 进度保存在本标签页。'));
  assert.equal(await page.locator('#dialogBody .invite-preview').count(), 1);
  const previewStart = page.getByRole('button', {name:'Play', exact:true});
  const previewStartText = (await previewStart.innerText()).replace(/\s+/g, ' ').trim();
  assert.equal(previewStartText, previewInvite.button + ' ▶ ' + previewInvite.buttonEn);
  assert(!voicesRequested.some(req => req.url.includes('zh-invite') && req.referer.includes('preview=reed-cove')), 'Preview must not reuse the chapter-one invitation clip');
  await click('Play');
  await page.locator('#dialog').waitFor({state:'hidden'});

  // A chapter preview such as the costume show also uses neutral copy and its own progress notice.
  await page.goto(url + '?preview=voyage-6-costumes');
  const costumeBody = await page.locator('#dialogBody').innerText();
  assert(costumeBody.includes(previewInvite.body));
  assert(!costumeBody.includes(invite.body));
  assert(costumeBody.includes('Costume letters · 进度保存在本标签页。'));

  assert.deepEqual(errors, []);
 } finally { await page.close(); }
}

(async () => {
 const browser = await chromium.launch({channel:'chrome'});
 try {
  await checkScaffold(browser, {width:1060, height:760}, false);
  await checkScaffold(browser, {width:320, height:650}, true);
  console.log('PASS: Chinese invitation, persistent subtitle and bilingual main actions stay readable on desktop, 320px and reduced motion');
 } finally { await browser.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });