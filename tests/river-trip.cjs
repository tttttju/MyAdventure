// Run with Node and Playwright, with the game served on localhost:8793.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');

(async () => {
 const browser = await chromium.launch({channel:'chrome', headless:true});
 try {
  const page = await browser.newPage({viewport:{width:1000,height:770}});
  const errors = [];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('response',res=>{if(res.status()>=400)errors.push(res.url())});
  const url = process.env.GAME_URL || 'http://127.0.0.1:8793/';
  const click = name => page.getByRole('button',{name,exact:true}).click();
  const read = () => page.evaluate(()=>JSON.parse(localStorage.getItem('moonlight-post-v1')));
  const at = phase => page.waitForFunction(p=>state.phase===p,phase);
  const bridgeAt = stage => page.waitForFunction(s=>state.crossing?.stage===s,stage);
  async function approach(name,object){
   await click(name);
   await page.waitForFunction(id=>document.querySelector('[data-object="'+id+'"]').classList.contains('near'),object);
   await click(name);
  }
  async function letter(person){
   await click((person==='duck'?'Duck':'Bear')+'’s letter');
   await page.waitForFunction(p=>state.heard[p],person);
  }
  async function cargo(color,item='lamp'){
   await click('Load '+color+' '+item+' at the dock');
   await click('Boat and Tangtang');
  }
  async function shore(){
   await approach('Shore winch','wheel');
   await bridgeAt('walk');
   await approach('Far dock','dock');
   await at('deliver');
  }
  async function loadGame(){await page.goto(url);await click('Play')}
  await loadGame();
  // Deterministically exercise all four combinations using the actual sampler.
  const combinations=await page.evaluate(()=>{
   const rng=Math.random,out=[];
   try{for(const a of [.1,.9])for(const b of [.1,.9]){
    const seq=[a,b,.3];Math.random=()=>seq.shift();out.push(Object.values(fresh().requests).join('-'));
   }}finally{Math.random=rng}return out;
  });
  assert.equal(new Set(combinations).size,4);
  const initial=await read();
  const wrong=initial.requests.duck==='red'?'blue':'red';
  // Keep drawings and interactive hit areas, hide written labels for the first trip.
  await page.addStyleTag({content:'body * {color:transparent!important;text-shadow:none!important} .emoji,svg {color:#334f40!important}'});
  await letter('duck');
  await click('Ask Tangtang for spoken help');
  assert(await page.evaluate(()=>audio.src.endsWith('/zh-load.mp3')&&!state.exposed.duck));
  await cargo(wrong);await click('Duck');
  assert.equal((await read()).observations.length,1);
  await approach('Boat rope','rope');await bridgeAt('under');
  await click('Moon stamp');await click('Far dock');await at('deliver');
  await click('Give it to Duck');await at('mismatch');await click('Back to port');
  await letter('duck');await cargo(initial.requests.duck);await click('Duck');
  await shore();await click('Give it to Duck');await click('Sail home');
  await letter('bear');await click('Hear an answer clue');await cargo(initial.requests.bear);
  await at('bridge'); // last delivery bypasses destination selection
  await page.reload();await click('Play');await shore();
  await click('Give it to Bear');await click('Sail home');
  const trip=await read();
  assert.deepEqual(trip.observations.map(r=>[r.skill,r.level]),[['listen','incorrect'],['listen','after_hint']]);
  assert.equal(trip.memories.filter(r=>r.method==='gesture').length,2);
  assert(trip.memories.some(r=>r.method==='only_route'));
  assert.equal(trip.commitments['lamp-duck'].color,wrong);
  assert(trip.stamp);
  const parent=async()=>{await click('家长');await page.getByLabel('验证答案').fill('42');await click('进入')};
  await parent();await click('试玩次日委托');
  const hatTrip=await read();await letter(hatTrip.reviewPerson);
  await click('Ask Tangtang for spoken help');await cargo(hatTrip.requests[hatTrip.reviewPerson],'hat');
  assert.equal((await read()).observations.at(-1).level,'independent');
  await at('bridge');
  // Real speech still has a parent-confirmed path at an open choice.
  await parent();await click('重新开局');await click('Start again');await letter('duck');
  await cargo((await read()).requests.duck);await parent();
  await page.getByLabel('表达情况').selectOption('independent');await click('船长确认小鸭');
  assert.equal((await read()).observations.at(-1).skill,'speak');
  for(const width of [320,768,1024,1440]){
   await page.setViewportSize({width,height:760});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  }
  // Preserve legacy v1 trip (including rabbit->duck migration) without awarding new evidence from linked colors.
  await page.evaluate(()=>{
   const saved=fresh();Object.assign(saved,{version:1,lit:['rabbit'],requests:{rabbit:'red',bear:'blue'},
    observations:[{word:'red',skill:'listen',person:'rabbit',item:'lamp',level:'independent'}]});
   localStorage.setItem('moonlight-post-v1',JSON.stringify(saved));
  });
  await page.reload();await click('Play');await letter('bear');await cargo('blue');
  const migrated=await read();assert.equal(migrated.legacyObservations.length,1);
  assert.equal(migrated.lit[0],'duck');assert.equal(migrated.observations.length,0);
  assert.deepEqual(errors,[]);
  console.log('PASS: independent draws, first commitment, hint attribution, gestures, forced route, parent confirmation, both bridge paths, saved trip, hat review, legacy migration and viewport widths');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
