'use strict';
const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const data = require('../data/quests.json');
const {newTrip,SAVE_KEY,cargoName} = require('../src/state.js');
const bags = data.quests.filter(q=>q.region === 'upriver' && q.id.endsWith('-docks'));

(async()=>{
 const browser = await chromium.launch({channel:'chrome'});
 try {
  const page = await browser.newPage({viewport:{width:320,height:680},hasTouch:true,reducedMotion:'reduce'});
  const errors = [];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('response',r=>{if(r.status()>=400) errors.push(r.url());});
  const click = name => page.getByRole('button',{name,exact:true}).tap({timeout:5000});
  const read = () => page.evaluate(()=>window.state);
  const previous = newTrip(data,bags[0].id);
  previous.phase = 'complete';
  previous.questId = data.quests.find(q=>q.nextQuest===bags[0].id).id;
  previous.memories.push({type:'bridge'});
  await page.goto(process.env.GAME_URL);
  await page.evaluate(([key,value])=>localStorage.setItem(key,JSON.stringify(value)),[SAVE_KEY,previous]);
  await page.reload();
  await click('Play');
  for(const q of bags){
   await click(q.entryLabel);
   const start = await read();
   assert.equal(start.questId,q.id);
   assert.equal(new Set(Object.values(start.requests)).size,q.residents.length);
   assert.equal(await page.locator('.resident-place:visible').count(),q.residents.length);
   for(const [index,p] of q.residents.entries()){
    const name = data.residents[p].name;
    await click(q.sealed ? 'Letter '+(start.letterOrder.indexOf(p)+1) : name+'’s letter');
    if(!index){
     await page.reload();
     await click('Play');
     assert.deepEqual((await read()).letterOrder,start.letterOrder);
     await page.waitForFunction(p=>state.heard[p],p,{timeout:10000});
    }
    const c = q.candidates.find(c=>c.id===start.requests[p]);
    await click('Load '+cargoName(data,c.color,c.item)+' at the dock');
    await click('Set sail');
    if(!index && q.sealed){
     const other = data.residents[q.residents[1]].name;
     await click(other);
     await click('Quick sail');
     await click('Give it to '+other);
     assert.equal((await read()).phase,'mismatch');
     await click('Visit '+name);
    }else if((await read()).phase==='route') await click(name);
    await click('Quick sail');
    await click('Give it to '+name);
    await click('Sail home');
   }
   const end = await read();
   assert.equal(end.phase,'complete');
   assert(end.completedQuests.includes(q.id));
   if(q.sealed) assert(end.observations.some(o=>o.questId===q.id && o.word===q.residents[0] && o.level==='incorrect'));
  }
  await page.locator('#journal').click();
  for(const q of bags.filter(q=>q.stamp)) assert((await page.locator('#dialogBody').innerText()).includes(q.stamp));
  assert.deepEqual(errors,[]);
  console.log('PASS: ' + bags.reduce((n,q)=>n+q.residents.length,0) + ' deliveries, sealed letters, wrong dock, reload, chapter stamps');
 } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
