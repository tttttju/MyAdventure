'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');
const engine = require('../src/state.js');
const data = require('../data/quests.json');
const bags = data.quests.filter(q => q.episodeId === 'ep2-2-festival-outfits');
const http = process.env.GAME_URL || 'http://127.0.0.1:8793/';
const file = pathToFileURL(path.resolve(__dirname,'../index.html')).href;

async function play(browser,url,mobile){
 const page = await browser.newPage({viewport:mobile ? {width:320,height:650} : {width:1060,height:760},hasTouch:mobile,reducedMotion:'reduce'});
 const errors = [];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('response',r=>{if(r.status()>=400) errors.push(r.url());});
 const button = name => page.getByRole('button',{name,exact:true});
 const use = locator => mobile ? locator.tap() : locator.click();
 const click = name => use(button(name));
 const read = () => page.evaluate(()=>window.state);
 const reload = async () => {await page.reload();await click('Play');};
 async function cross(){
  await click('Boat rope');
  await page.waitForFunction(()=>document.querySelector('[data-object="rope"]').classList.contains('near'));
  await click('Boat rope');
  await page.waitForFunction(()=>state.crossing?.stage === 'under');
  await click('Far dock');
 }
 try {
  // Resume an existing v3 family journal at its former ending.
  const previous = engine.newTrip(data,'voyage-5-jackets');
  previous.phase='complete';previous.completedQuests.push(previous.questId);
  previous.stamp=true;
  previous.memories.push({type:'delivery',person:'bird',item:'jacket',color:'yellow',questId:previous.questId});
  await page.goto(url);
  await page.evaluate(([key,s])=>localStorage.setItem(key,JSON.stringify(s)),[engine.SAVE_KEY,previous]);
  await reload();
  for(const [index,bag] of bags.entries()){
   await click(bag.entryLabel);
   assert.equal((await read()).questId,bag.id);
   assert.equal(await page.locator('#heading').innerText(),bag.name);
   const people = mobile ? [...bag.residents].reverse() : bag.residents;
   for(const [order,person] of people.entries()){
    const name = data.residents[person].name;
    await click(name+'’s letter');
    await page.waitForFunction(p=>state.heard[p],person);
    const run = await read();
    const choices = run.comboChoices[person];
    const target=choices.find(c=>c.id===run.requests[person]);
    const label = c => 'Load '+c.color+' '+data.items[c.item].name+' at the dock';
    for(const c of choices){
     const img=button(label(c)).locator('img');
     assert(await img.evaluate(i=>i.complete && i.naturalWidth>0));
     await button(label(c)).click({trial:true});
    }
    const wrongFirst = index===0 && order===0;
    const clue = index===1 && order===0;
    const selected = wrongFirst ? choices.find(c=>c.item!==target.item) : target;
    if(clue) await click('Hear an answer clue');
    await click(label(selected));
    if(order===0){
     await reload();
     assert.deepEqual((await read()).comboChoices,run.comboChoices);
     assert.equal((await read()).cargo,selected.id);
    }
    async function deliver(){
     await click('Set sail');
     if((await read()).phase==='route') await click(name);
     await cross();await click('Give it to '+name);
    }
    await deliver();
    if(wrongFirst){
     assert.equal((await read()).phase,'mismatch');
     await click('Back to port');await click(name+'’s letter');
     await click(label(target));await deliver();
    }
    assert.equal((await read()).phase,'thanks');
    await click('Sail home');
    const saved = await read();
    const trial=saved.commitments[bag.id+':'+person];
    assert.equal(trial.selected.id,selected.id);
    const evidence=saved.observations.filter(o=>o.questId===bag.id && o.person===person);
    assert.equal(evidence.length,1);
    assert.equal(evidence[0].level,wrongFirst ? 'incorrect' : clue ? 'after_hint' : order === 1 ? 'paired_practice' : 'independent');
   }
   await reload();
   assert((await read()).completedQuests.includes(bag.id));
   assert.equal(await page.locator('#heading').innerText(),bag.completeCopy[0]);
  }
  const end=await read();
  assert(end.stamp);
  const deliveries=end.memories.filter(e=>e.type==='delivery' && bags.some(q=>q.id===e.questId));
  assert.equal(new Set(deliveries.map(e=>e.color)).size,6);
  assert.equal(new Set(deliveries.map(e=>e.item)).size,6);
  await use(page.locator('#journal'));
  const journal=await page.locator('#dialogBody').innerText();
  for(const e of deliveries) assert(journal.includes(e.color+' '+data.items[e.item].name));
  assert(journal.includes('yellow jacket'));
  await click('Close');await click('家长');await page.getByLabel('验证答案').fill('42');await click('进入');
  assert.equal(await page.locator('[data-commitment]').count(),6);
  const popupPromise=page.waitForEvent('popup');
  await click('试玩节庆服饰');
  const preview=await popupPromise;
  await preview.getByRole('button',{name:'Play',exact:true}).click();
  assert.equal(await preview.evaluate(()=>state.questId),bags[0].id);
  assert.deepEqual(await preview.evaluate(()=>state.commitments),{});
  await preview.close();
  assert.deepEqual(await read(),end);
  assert.deepEqual(errors,[]);
  console.log('PASS:',mobile?'320px touch':'desktop',new URL(url).protocol,'six deliveries, retry, hints, reload, journal and isolated preview');
 } finally { await page.close(); }
}
(async()=>{
 const browser=await chromium.launch({channel:'chrome'});
 try { await Promise.all([http,file].flatMap(url => [false,true].map(mobile => play(browser,url,mobile)))); }
 finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
