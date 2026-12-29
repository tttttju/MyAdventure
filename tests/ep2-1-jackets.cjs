'use strict';
const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const {pathToFileURL} = require('node:url');
const path = require('node:path');
const {fresh, SAVE_KEY} = require('../src/state.js');
const data = require('../data/quests.json');

async function cross(page, click){
  await click('Boat rope');
  await page.waitForFunction(()=>document.querySelector('[data-object="rope"]').classList.contains('near'));
  await click('Boat rope'); await page.waitForFunction(()=>state.crossing.stage === 'under'); await click('Far dock');
 }

async function voyage(browser, url, mobile){
 const page = await browser.newPage({viewport:mobile ? {width:320,height:650} : {width:1060,height:760}, hasTouch:mobile, reducedMotion:'reduce'});
 const errors = [];
 page.on('pageerror', error => errors.push(error.message));
 page.on('requestfailed', req => { if(req.failure()?.errorText !== 'net::ERR_ABORTED') errors.push(req.url()); });
 page.on('response', r => { if(r.status() >= 400) errors.push(r.url()); });
 const read = () => page.evaluate(() => window.state);
 const click = name => page.getByRole('button', {name,exact:true})[mobile ? 'tap' : 'click']();
 const heard = who => page.waitForFunction(p => state.heard[p], who);
 const title = s => s[0].toUpperCase() + s.slice(1);
 async function parent(){
  await click('家长'); await page.getByLabel('验证答案').fill('42'); await click('进入');
 }
 try {
  // Resume a family's existing v3 save at the end of the old playable story.
  const seed = {...fresh(data), questId:'voyage-3-frog-bag',item:'bag',phase:'invitation',invitationOpened:true,
   reviewDone:true, lit:['duck','bear']};
  delete seed.unlockedResidents; delete seed.completedQuests;
  await page.addInitScript(()=>{
   window.drawnParcels = [];
   const draw = CanvasRenderingContext2D.prototype.drawImage;
   CanvasRenderingContext2D.prototype.drawImage = function(image,...args){
    if(image.id === 'cargoDot' && !drawnParcels.includes(image.src)) drawnParcels.push(image.src);
    return draw.call(this,image,...args);
   };
  });
  await page.goto(url);
  await page.evaluate(([k,v])=>localStorage.setItem(k,JSON.stringify(v)),[SAVE_KEY,seed]);
  await page.reload(); await click('Play');
  await click('Sail to Bird');
  assert.equal((await read()).cargo,'invitation');
  await page.waitForFunction(()=>drawnParcels.some(src=>src.endsWith('/bird-invitation.webp')));
  await parent(); await click('我听到孩子自发说了 bird'); await click('Close');
  await cross(page,click); await click('Give it to Bird');
  assert.equal((await read()).birdInvited,true);
  assert.deepEqual((await read()).observations,[]);
  await click('Open parcel letters');
  await click('Bird’s letter'); await heard('bird');
  const initial = await read();
  const choices = initial.comboChoices.bird, target = initial.requests.bird;
  assert.equal(choices.length,4);
  assert(choices.some(c => c.id === target));
  const good = choices.find(c => c.id === target);
  const wrong = choices.find(c => mobile ? (c.item !== good.item && c.color === good.color) : (c.color !== good.color && c.item === good.item));
  const load = c => click('Load ' + c.color + ' ' + c.item + ' at the dock');
  const dock = page.locator('#dockGoods button');
  assert.equal(await dock.locator('.direct').count(),4);
  for(const button of await dock.all()) await button.click({trial:true});
  await load(good); await load(wrong);
  await page.reload(); await click('Play');
  assert.deepEqual((await read()).comboChoices,initial.comboChoices);
  assert.equal((await read()).cargo,wrong.id);
  await click('Help · 中文提示'); await click('Set sail'); await click('Bird');
  const key = 'voyage-5-jackets:bird';
  const first = (await read()).commitments[key];
  assert.equal(first.selected.id,wrong.id);
  assert.deepEqual(first.candidates,choices); assert(first.operationHelp);
  assert.equal((await read()).observations.at(-1).level,'incorrect');
  await cross(page,click); await click('Give it to Bird');
  assert.equal((await read()).phase,'mismatch');
  assert(await page.getByRole('button',{name:'Visit Frog'}).isVisible());
  await click('Back to port'); await click('Bird’s letter'); await heard('bird'); await load(good); await click('Set sail');
  await parent(); await page.getByLabel('表达情况').selectOption('independent'); await click('船长确认小鸟');
  await cross(page,click); await click('Give it to Bird'); await click('Sail home');
  await click('Frog’s letter'); await heard('frog'); await click('Hear an answer clue');
  const frog = await read(); await load(frog.comboChoices.frog.find(c => c.id === frog.requests.frog));
  await click('Set sail'); await cross(page,click); await click('Give it to Frog'); await click('Sail home');
  const end = await read();
  assert.equal(end.phase,'complete'); assert(end.completedQuests.includes('voyage-5-jackets'));
  assert.deepEqual(end.commitments[key],first);
  assert.deepEqual(end.observations.map(o => [o.skill,o.level]),[['listen','incorrect'],['speak','independent'],['listen','after_hint']]);
  await parent();
  assert((await page.locator('[data-commitment="'+key+'"]').innerText()).includes(mobile?'物品不匹配':'颜色不匹配'));
  await click('Close'); await page.locator('#choices').getByRole('button',{name:'Journal',exact:true}).click();
  assert((await page.locator('#dialogBody').innerText()).includes(title('frog')));
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth),true);
  assert.deepEqual(errors,[]);
  console.log('PASS:', url.split(':')[0], mobile ? '320px touch' : 'desktop', 'invitation, cargo swaps, reload, first departure, help, parent confirmation, completion');
 } finally { await page.close(); }
}
async function previewChecks(browser){
 const page = await browser.newPage();
 const base = process.env.GAME_URL || 'http://127.0.0.1:8793/';
 try {
  const click = name => page.getByRole('button', {name,exact:true}).click();
  const state = () => page.evaluate(() => window.state);
  await page.goto(base); await click('Play');
  const original = await page.evaluate(k => localStorage.getItem(k),SAVE_KEY);
  for(const mode of ['combo_delivery','fixed_parcel']){
   const quest = data.quests.find(q => q.mode === mode);
   await page.goto(base + '?preview=' + quest.id); await click('Play');
   await click('家长'); await page.getByLabel('验证答案').fill('42'); await click('进入');
   await click('重新开局'); await click('Start again');
   assert.equal((await state()).questId,quest.id,'Restart the current preview');
   await page.reload(); await click('Play');
   assert.equal((await state()).questId,quest.id);
   if(mode === 'combo_delivery'){
    await page.route('**/bird-*.mp3', route => route.abort());
    await click('Bird’s letter');
    await page.waitForFunction(()=>state.playbackFailed.bird);
    await click('Hear the instructions');
    const save = await state();
    const selected = save.comboChoices.bird.find(c=>c.id === save.requests.bird);
    await click('Load ' + selected.color + ' ' + selected.item + ' at the dock');
    await click('Set sail'); await click('Frog');
    const after = await state();
    const attempt = after.commitments[quest.id + ':bird'];
    assert(attempt.operationHelp, 'Explicit English instructions count as operation help');
    assert(attempt.playbackFailed);
    assert.equal(attempt.heard,false);
    assert.deepEqual(after.observations,[]);
    await page.unroute('**/bird-*.mp3');
   }
   assert.equal(await page.evaluate(k=>localStorage.getItem(k),SAVE_KEY),original);
  }
  // Seed adjacent requests to exercise a successful reroute after a wrong delivery.
  const engine = require('../src/state.js');
  const quest = data.quests.find(q=>q.mode === 'combo_delivery');
  const run = engine.newTrip(data,quest.id);
  const bird = quest.candidates.find(c=>c.id === 'yellow-jacket');
  const frog = quest.candidates.find(c=>c.id === 'green-jacket');
  for(const [person,target] of Object.entries({bird,frog})){
   run.requests[person] = target.id;
   run.comboChoices[person] = engine.buildComboChoices(quest,target);
  }
  await page.goto(base); await page.evaluate(([key,save])=>localStorage.setItem(key,JSON.stringify(save)),[SAVE_KEY,run]);
  await page.reload(); await click('Play'); await click('Bird’s letter'); await page.waitForFunction(()=>state.heard.bird);
  await click('Load green jacket at the dock'); await click('Set sail'); await click('Bird');
  await cross(page,click); await click('Give it to Bird'); await click('Visit Frog');
  await cross(page,click); await click('Give it to Frog'); await click('Sail home');
  const rerouted = await state();
  assert.deepEqual(rerouted.observations.map(o=>[o.person,o.skill,o.level]),[['bird','listen','incorrect']]);
  assert.equal(Object.keys(rerouted.commitments).length,1);
  assert(rerouted.memories.some(e=>e.method === 'reroute' && e.destination === 'frog'));
  assert(await page.getByLabel('Bird’s letter',{exact:true}).isVisible());
  assert.equal(await page.getByLabel('Frog’s letter',{exact:true}).count(),0);
  console.log('PASS: alternate dock accepted cargo, remaining letter and original evidence preserved');
  console.log('PASS: chapter preview restart and storage isolation, failed audio and first choice on alternate departure');
 } finally { await page.close(); }
}

(async()=>{
 const browser = await chromium.launch({channel:'chrome'});
 try {
  await previewChecks(browser);
  const urls = [process.env.GAME_URL || 'http://127.0.0.1:8793/', pathToFileURL(path.resolve(__dirname,'../index.html')).href];
  for(const url of urls) for(const mobile of [false,true]) await voyage(browser,url,mobile);
 } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
