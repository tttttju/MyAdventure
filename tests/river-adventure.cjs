// Run alongside tests/river-trip.cjs with the static game on localhost:8793.
'use strict';
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const {pathToFileURL} = require('node:url');
const path = require('node:path');
const fs = require('node:fs/promises');
const saveKey = 'moonlight-post-v1';
const questId = 'voyage-3-frog-bag';
const challengeKey = questId + ':frog-bag-1';
const fileUrl = pathToFileURL(path.resolve(__dirname,'../index.html')).href;
const httpUrl = process.env.GAME_URL || 'http://127.0.0.1:8793/';

async function play(browser, mobile){
 const page = await browser.newPage({
  viewport: mobile ? {width:320,height:650} : {width:1060,height:760},
  isMobile:mobile, hasTouch:mobile, reducedMotion:'reduce', acceptDownloads:true
 });
 const errors = [];
 page.on('pageerror', e => errors.push(e.message));
 page.on('response', r => { if(r.status() >= 400) errors.push(r.status() + ' ' + r.url()); });
 const use = async target => {
  if(mobile) await target.tap();
  else { await target.focus(); await page.keyboard.press('Enter'); }
 };
 const click = name => use(page.getByRole('button',{name,exact:true}));
 const spot = action => use(page.locator('[data-action="' + action + '"]'));
 const read = () => page.evaluate(key => JSON.parse(localStorage.getItem(key)), saveKey);
 const phase = value => page.waitForFunction(p => state.phase === p, value);
 const route = mobile ? 'boat' : 'shore';
 const reload = async () => { await page.reload(); await click('Play'); };
 async function parent(){
  await click('家长'); await page.getByLabel('验证答案').fill('42'); await click('进入');
 }
 async function finishDelivery(person, item){
  const name = person === 'duck' ? 'Duck' : 'Bear';
  await click(name + '’s letter');
  await page.waitForFunction(p => state.heard[p],person);
  await click('Load ' + (await read()).requests[person] + ' ' + item + ' at the dock');
  await click('Set sail');
  if((await read()).phase === 'route') await click(name);
  await phase('bridge');
  await click('Boat rope');
  await page.waitForFunction(()=>document.querySelector('[data-object="rope"]').classList.contains('near'));
  await click('Boat rope'); await page.waitForFunction(()=>state.crossing?.stage === 'under');
  await click('Far dock'); await phase('deliver'); await click('Give it to ' + name);
  await phase('thanks');
 }
 async function find(id){
  await spot('find-' + id);
  await page.waitForFunction(key=>document.querySelector('[data-action="find-'+key+'"]').dataset.near === 'true',id);
  if((await read()).cove.scene.heldId !== id) await spot('find-' + id);
  await page.waitForFunction(key=>state.cove.scene.heldId === key,id);
 }
 async function goToFrog(){
  await spot('frog');
  await page.waitForFunction(()=>Math.abs(state.cove.scene.x-11)<1);
 }
 try{
  await page.clock.setFixedTime(new Date(2026,9,10,19,0,0));
  await page.goto(mobile ? fileUrl : httpUrl);
  await click('Play');
  const first = mobile ? 'bear' : 'duck', second = mobile ? 'duck' : 'bear';
  await finishDelivery(first,'lamp'); await click('Sail home');
  await finishDelivery(second,'lamp');
  if(!mobile){ await click('Inspect the strap'); await phase('strap'); }
  await click('Sail home'); await phase('complete');
  assert.equal((await read()).strapSeen,!mobile);
  assert.equal(await page.getByRole('button',{name:'Open new mail',exact:true}).count(),0);
  if(mobile){ await parent(); await click('试玩次日委托'); }
  else{
   await page.clock.setFixedTime(new Date(2026,9,11,8,0,0));
   await reload(); await click('Open new mail');
  }
  const recipient = (await read()).reviewPerson;
  assert.equal(recipient, second);
  await finishDelivery(recipient,'hat'); await click('Sail home'); await phase('intro');
  await reload();
  assert.equal((await read()).reviewPerson,recipient);
  assert(await page.locator('#storyPicture').evaluate(el=>el.complete && el.naturalWidth>0));
  // Control only the colour draw. Candidate placement uses the ordinary shuffle.
  await page.evaluate(color=>{
   const original = Math.random;
   Math.random = () => { Math.random = original; return (activeQuest().colors.indexOf(color)+0.5)/activeQuest().colors.length; };
  },mobile?'blue':'red');
  await click('Go to Reed Cove'); await phase('cove');
  const challenge = (await read()).cove;
  const target = challenge.target.id;
  assert.equal(target,mobile?'blue-bag':'red-bag');
  assert.deepEqual(new Set(challenge.candidates.map(i=>i.id)),new Set(['red-bag','blue-bag',challenge.target.color+'-hat']));
  const otherBag = mobile?'red-bag':'blue-bag';
  if(mobile){
   await spot('frog'); await click('Pause game');
   assert.equal((await read()).cove.heard,false);
   await click('Keep sailing');
  }
  await spot('frog'); await page.waitForFunction(()=>state.cove.heard);
  await spot(route); await find(otherBag);
  assert.equal(await page.locator('#heading').innerText(),'Back to Frog');
  assert.equal((await read()).cove.operationHelp,true);
  assert.equal((await read()).cove.answerShown,false);
  assert.equal((await read()).commitments[challengeKey],undefined);
  const before = (await read()).cove;
  await reload();
  assert.deepEqual((await read()).cove,before);
  await click('Back to the bank'); await click('Go to Reed Cove');
  assert.deepEqual((await read()).cove,before);
  if(mobile){
   await goToFrog(); await click('Give the held item to Frog');
   assert.equal((await read()).commitments[challengeKey].selected.id,otherBag);
  }
  await find(target);
  await goToFrog();
  assert.equal((await read()).cove.returned,false);
  await click('Give the held item to Frog');
  await page.waitForFunction(()=>state.cove.returned);
  const rewards = saved => saved.memories.filter(row=>row.type==='bag_returned').length;
  assert.equal(rewards(await read()),1);
  // A queued second submit can still arrive from a stale control after the first click.
  assert(await page.evaluate(id=>confirmReturn(id),target));
  assert.equal(rewards(await read()),1);
  await reload(); await spot('open-bag'); await phase('invitation');
  await reload(); await phase('invitation');
  const end = await read();
  assert.equal(end.memories.filter(r=>r.type==='bird_invitation').length,1);
  assert.equal(end.memories.filter(r=>r.type==='reed_strap').length,mobile?0:1);
  assert.equal(end.memories.filter(r=>r.type==='cove_pickup').length,2);
  assert.equal(end.memories.filter(r=>r.type==='cove_return').length,mobile?2:1);
  assert.equal(end.commitments[challengeKey].selected.id,mobile?otherBag:target);
  assert.equal(Object.keys(end.commitments).filter(k=>k.startsWith(questId+':')).length,1);
  const obs = end.observations.filter(r=>r.questId===questId || r.taskId===questId);
  assert.equal(obs.length,1);
  assert.equal(obs[0].heard,true);
  assert.equal(obs[0].repeat,mobile);
  assert.equal(obs[0].level,mobile?'incorrect':'independent');
  await use(page.locator('#journal'));
  assert((await page.locator('#dialogBody').innerText()).includes('Bird'));
  await click('Close'); await parent();
  const panel = await page.locator('#dialogBody').innerText();
  assert(panel.includes('首次交还') && panel.includes('指图') && panel.includes('拿起'));
  const entry = await page.locator('[data-commitment="' + challengeKey + '"]').innerText();
  for(const obj of end.cove.candidates) assert(entry.includes(obj.color + ' ' + obj.item));
  assert(entry.includes('留言已听完'));
  assert(entry.includes(mobile?'颜色不匹配':'颜色与物品匹配'));
  const download = page.waitForEvent('download');
  await click('导出本轮 JSON');
  const exported = JSON.parse(await fs.readFile(await (await download).path(),'utf8'));
  assert.deepEqual(exported.observations,end.observations);
  assert.deepEqual(exported.commitments,end.commitments);
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  assert.deepEqual(errors,[]);
  console.log('PASS:',mobile?'file, 320px touch, parent preview':'HTTP, desktop keyboard, next calendar day',
   recipient,route,target,'one first choice, one observation, one bag returned, one invitation');
 } finally {await page.close();}
}
(async()=>{
 const browser = await chromium.launch({channel:'chrome'});
 try { for(const mobile of [false,true]) await play(browser,mobile); }
 finally { await browser.close(); }
})().catch(err=>{console.error(err);process.exitCode=1;});
