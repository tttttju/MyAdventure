'use strict';
const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const {pathToFileURL} = require('node:url');
const path = require('node:path');
const fixtures = require('./fixtures/river-saves.json');
const {SAVE_KEY, newCove} = require('../src/state.js');
const quest = require('../data/quests.json').quests.find(q=>q.mode === 'reed_cove');
const file = pathToFileURL(path.resolve(__dirname, '../index.html')).href;
const cove = newCove(quest, {x:54, facing:-1, route:'boat', heldId:'blue-bag', discovered:['blue-bag']}, 'red');
const coveSave = {...fixtures.hatMidway, phase:'cove', questId:quest.id, item:'bag', cove, reviewDone:true, hatColor:'blue'};

async function checkStartup(browser, url, seed){
 const page = await browser.newPage();
 try {
  const errors = [];
  page.on('pageerror', err => errors.push(err.message));
  await page.addInitScript(({key, seed}) => {
   localStorage.setItem(key, JSON.stringify(seed));
   const write = Storage.prototype.setItem;
   window.writes = [];
   Storage.prototype.setItem = function(k, v){
    if(this === localStorage && k === key) writes.push(JSON.parse(v));
    return write.call(this, k, v);
   };
  }, {key:SAVE_KEY,seed});
  await page.goto(url);
  const play = page.getByRole('button', {name:'Play',exact:true});
  await play.waitFor();
  const typography = await page.evaluate(async () => {
   await document.fonts.ready;
   return {
    loaded: [...document.fonts].some(face => face.family === 'Nunito' && face.status === 'loaded'),
    body: getComputedStyle(document.body).fontFamily.split(',')[0].replace(/^"|"$/g, '')
   };
  });
  assert.deepEqual(typography, {loaded:true, body:'Nunito'}, url);
  const writes = await page.evaluate(() => window.writes);
  assert.equal(writes.length,1);
  assert.equal(writes[0].questId,seed.questId);
  assert.equal(writes[0].phase,seed.phase);
  assert.equal(writes[0].cargo,seed.cargo);
  if(seed.cove){
   assert.deepEqual(writes[0].cove,seed.cove);
   if(url.startsWith('http')){
    await play.click();
    const route = '**/frog-red-bag.mp3';
    await page.route(route, r=>r.abort());
    await page.locator('[data-action="frog"]').click(); // return from the reeds
    await page.waitForFunction(()=>state.cove.scene.x === 11);
    const listen = page.getByRole('button',{name:'Hear Frog’s message again',exact:true});
    await listen.click();
    await page.waitForFunction(()=>state.cove.playbackFailed);
    assert.equal(await page.evaluate(()=>state.cove.heard),false);
    await page.unroute(route); await listen.click();
    await page.waitForFunction(()=>state.cove.heard);
    assert.equal(await page.evaluate(()=>state.cove.plays),2);
    // Replay recovered the message. Confirm the held blue bag before trying red.
    const give = page.getByRole('button',{name:'Give the held item to Frog',exact:true});
    await give.click();
    const find = page.locator('[data-action="find-red-bag"]');
    await find.click();
    await page.waitForFunction(()=>document.querySelector('[data-action="find-red-bag"]').dataset.near === 'true');
    await find.click(); await page.locator('[data-action="frog"]').click();
    await give.click(); await page.locator('[data-action="open-bag"]').click();
    const end = await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),SAVE_KEY);
    const first = end.commitments[quest.id + ':' + quest.challengeId];
    assert.equal(first.target.id,'red-bag');
    assert.equal(first.selected.id,'blue-bag');
    assert.equal(first.repeat,true);
    assert.deepEqual(end.observations.map(r=>r.level),['incorrect']);
    assert.deepEqual(end.memories.filter(e=>e.type==='cove_return').map(e=>e.correct),[false,true]);
    assert.equal(end.invitationOpened,true);
   }
  }
  await page.goto(url+'?preview=reed-cove'); await play.click();
  await page.getByRole('button',{name:'Go to Reed Cove'}).click();
  const preview = await page.evaluate(key=>({family:JSON.parse(localStorage.getItem(key)), trial:JSON.parse(sessionStorage.getItem(key))}), SAVE_KEY);
  assert.deepEqual(preview.family,seed);
  assert.equal(preview.trial.phase,'cove');
  assert.equal(preview.trial.cove.target.id,'red-bag');
  assert.deepEqual(errors, []);
 } finally { await page.close(); }
}

async function checkIntroductions(browser){
 const page = await browser.newPage();
 try {
  await page.goto(file);
  for(const person of ['duck','bear']){
   for(const strapSeen of [true,false]){
    const color = strapSeen ? 'red' : 'blue';
    const delivery = {type:'delivery', person, color, item:'hat'};
    const seed = {...fixtures.hatMidway, phase:'complete', reviewDone:true, reviewPerson:person,
     strapSeen, memories:[delivery], sender:null, cargo:null};
    await page.evaluate(({key,seed})=>localStorage.setItem(key,JSON.stringify(seed)),{key:SAVE_KEY,seed});
    await page.reload(); await page.getByRole('button',{name:'Play',exact:true}).click();
    await page.getByRole('button',{name:'Meet Frog'}).click();
    assert.equal(await page.locator('#storyPicture').getAttribute('src'),quest.art.intro[person][color]);
    const stored = await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),SAVE_KEY);
    assert.equal(stored.hatColor,color); assert.equal(stored.strapSeen,strapSeen);
    await page.getByRole('button',{name:'Go to Reed Cove'}).click();
    await page.locator('[data-action="frog"]').waitFor();
   }
  }
 } finally { await page.close(); }
}

(async () => {
 const browser = await chromium.launch({channel:'chrome'});
 try {
  for(const url of [file, process.env.GAME_URL || 'http://127.0.0.1:8793/']){
   for(const seed of [fixtures.hatMidway,coveSave]) await checkStartup(browser,url,seed);
  }
  await checkIntroductions(browser);
  console.log('PASS: duck/bear introductions with/without the strap; first saves under file/HTTP, hat and cove restore, separate preview, failed message and completed replay');
 } finally { await browser.close(); }
})().catch(err => {console.error(err); process.exitCode=1;});
