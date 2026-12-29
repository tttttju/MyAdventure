'use strict';
const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const data = require('../data/quests.json');
const {newTrip,SAVE_KEY,cargoName} = require('../src/state.js');
const bags = data.quests.filter(q=>q.quantity && q.mode==='combo_delivery');
const label = c => { const name = cargoName(data,c.color,c.item); return name[0].toUpperCase() + name.slice(1); };

(async()=>{
 const browser = await chromium.launch({channel:'chrome'});
 try {
  const page = await browser.newPage({viewport:{width:320,height:680},hasTouch:true,reducedMotion:'reduce'});
  const errors = [];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('response',r=>{if(r.status()>=400) errors.push(r.url());});
  const click = name => page.getByRole('button',{name,exact:true}).tap({timeout:5000});
  const read = () => page.evaluate(()=>window.state);
  // Leaving the forest post office for the first upriver delivery lowers the drawbridge.
  const sailTo = async name => {
   await click('Set sail');
   if((await read()).phase==='route') await click(name);
   if((await read()).phase==='bridge'){
    await click('Boat rope');
    await page.waitForFunction(()=>document.querySelector('[data-object="rope"]').classList.contains('near'));
    await click('Boat rope');
    await page.waitForFunction(()=>state.crossing.stage==='under');
    await click('Far dock');
   }
   await click('Quick sail');
  };
  const voiceLog = () => page.evaluate(()=>window.__voiceLog.splice(0));
  await page.goto(process.env.GAME_URL);
  // A zero-level player who finished chapter 3 sails straight into the fruit baskets.
  const previous = newTrip(data,'voyage-12-docks');
  Object.assign(previous,{phase:'complete', englishLevel:'zero', questId:'voyage-13-docks', item:'bag'});
  previous.completedQuests.push('voyage-12-docks','voyage-13-docks');
  await page.evaluate(([key,value])=>localStorage.setItem(key,JSON.stringify(value)),[SAVE_KEY,previous]);
  await page.reload();
  await page.evaluate(() => {
   window.__voiceLog = [];
   let stubId = 0;
   GameAudio.play = function(key, failed, finished, opts = {}){
    const playId = 'stub-' + (++stubId);
    window.__voiceLog.push(key);
    finished?.();
    opts?.onResult?.({playId, role: opts?.role || 'prompt', source: 'mp3', status: 'completed'});
    return playId;
   };
  });
  await click('Play');
  assert.equal((await read()).englishLevel,'zero');
  let delivered = null;
  for(const q of bags){
   await click(q.entryLabel);
   const start = await read();
   assert.equal(start.questId,q.id);
   assert.deepEqual(new Set(Object.values(start.requests)),new Set(q.candidates.map(c=>c.id)),'Every basket is requested once');
   assert.equal(await page.locator('.resident-place:visible').count(),q.residents.length);
   assert.equal(await page.locator('#count').innerText(),'0 / 4 baskets');
   for(const [index,p] of q.residents.entries()){
    const name = data.residents[p].name;
    await click(name+'’s letter');
    await page.waitForFunction(p=>state.heard[p],p,{timeout:10000});
    const target = q.candidates.find(c=>c.id===start.requests[p]);
    if(index===0 && !delivered){
     // Counting is a new question type: the Chinese operation voice returns before the English letter.
     const log = await voiceLog();
     const letter = log.findIndex(key=>key.startsWith(p+'-'));
     assert(letter>0,'The first-time English letter is played: '+log);
     assert.equal(log[letter-1],'zh-load');
     assert(await page.evaluate(()=>state.memories.some(e=>e.type==='auto_guide'&&e.phase==='load')));
     assert(await page.evaluate(()=>state.operationHelp[state.sender] && !state.exposed[state.sender]));
     assert((await page.locator('body').innerText()).includes('听听数量和食物'));
     const choices = start.comboChoices[p];
     for(const c of choices) assert.equal(await page.getByRole('button',{name:'Load '+cargoName(data,c.color,c.item)+' at the dock',exact:true}).count(),1);
     // Hearing the food but not the count: take the same food with the other number.
     const wrong = choices.find(c=>c.item===target.item && c.color!==target.color);
     await click(label(wrong));
     await sailTo(name);
     await click('Give it to '+name);
     assert.equal((await read()).phase,'mismatch');
     const obs = (await read()).observations.find(o=>o.questId===q.id && o.person===p);
     assert.equal(obs.level,'incorrect');
     assert.equal(obs.selected.color,wrong.color,'The first choice keeps the wrong number');
     await click('Back to port');
     if((await read()).phase==='mail') await click(name+'’s letter');
     delivered = target;
    }
    await click(label(target));
    await sailTo(name);
    await click('Give it to '+name);
    await click('Sail home');
   }
   const end = await read();
   assert.equal(end.phase,'complete');
   assert(end.completedQuests.includes(q.id));
  }
  // Parents see the number, not a colour, as the feature that was missed.
  await click('家长');
  await page.getByLabel('验证答案').fill('42');
  await click('进入');
  const panel = await page.locator('#dialogBody').innerText();
  assert(panel.includes('数量不匹配') && !panel.includes('颜色不匹配') && !panel.includes('物品不匹配'));
  assert(panel.includes('留言目标 '+cargoName(data,delivered.color,delivered.item)));
  await click('Close');
  await page.locator('#choices').getByRole('button',{name:'Journal',exact:true}).tap();
  const journal = await page.locator('#dialogBody').innerText();
  assert(journal.includes('Picnic Fruit'),'The episode stamp is collected');
  assert(journal.includes('Thank you for my '+cargoName(data,delivered.color,delivered.item)+'!'));
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth),true);
  assert.deepEqual(errors,[]);

  // Both trips can be previewed on their own from the parent panel.
  const preview = await browser.newPage();
  const open = name => preview.getByRole('button',{name,exact:true}).click();
  await preview.goto(process.env.GAME_URL + '?preview=voyage-15-fruit');
  await open('Play');
  assert.equal(await preview.evaluate(()=>state.questId),'voyage-15-fruit');
  await open('家长'); await preview.getByLabel('验证答案').fill('42'); await open('进入');
  for(const q of bags) assert.equal(await preview.getByRole('button',{name:q.previewLabel,exact:true}).count(),1);
  await preview.close();
  console.log('PASS: 8 baskets delivered, plural labels, new-type Chinese scaffold, wrong count recorded on the number, stamp and previews');
 } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
