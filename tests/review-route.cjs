'use strict';
const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const engine = require('../src/state.js');
const data = engine.DEFAULT_QUESTS;
(async()=>{
 const browser = await chromium.launch({channel:'chrome'});
 try {
  const page = await browser.newPage({viewport:{width:320,height:680},hasTouch:true,reducedMotion:'reduce'});
  const click = name => page.getByRole('button',{name,exact:true}).tap({timeout:5000});
  const s = engine.newTrip(data,'voyage-9-docks');
  s.phase='complete';
  s.completedQuests=['voyage-6-costumes',s.questId];
  s.memories.push({type:'bridge'});
  s.observations=['01','02'].map(day=>({skill:'listen',word:'pink',level:'independent',questId:'voyage-6-costumes',time:'2020-01-'+day+'T12:00:00'}));
  await page.goto(process.env.GAME_URL);
  await page.evaluate(([key,s])=>localStorage.setItem(key,JSON.stringify(s)),[engine.SAVE_KEY,s]);
  await page.reload();
  await click('Play');
  await click('家长');
  await page.getByLabel('验证答案').fill('42');
  await click('进入');
  assert.equal(await page.locator('meter').count(),2);
  await click('开启今日智能复习邮袋');
  for(const name of ['Bird','Frog']){
   await click(name+'’s letter');
   const run = await page.evaluate(()=>window.state);
   assert(run.dailyReview.challenge);
   assert.equal(await page.locator('#choices .cargo-art').count(),4);
   await click('Load '+run.requests[name.toLowerCase()].replace('-',' ')+' at the dock');
   await click('Set sail');
   if(name==='Bird') await click(name);
   await click('Quick sail');
   await click('Give it to '+name);
   await click('Sail home');
  }
  await page.reload();
  await click('Play');
  await click(data.quests.find(q=>q.id==='voyage-10-docks').entryLabel);
  assert.equal(await page.evaluate(()=>state.questId),'voyage-10-docks');
  console.log('PASS: parent trend, four choices, cross-chapter review and restored story');
 } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
