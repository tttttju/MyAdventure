'use strict';
const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const {pathToFileURL} = require('node:url');
const path = require('node:path');
const fixtures = require('./fixtures/river-saves.json');
const file = pathToFileURL(path.resolve(__dirname, '../index.html')).href;
(async () => {
 const browser = await chromium.launch({channel:'chrome'});
 try {
  for(const url of [file, process.env.GAME_URL || 'http://127.0.0.1:8793/']){
   const page = await browser.newPage();
   const errors = [];
   page.on('pageerror', err => errors.push(err.message));
   await page.addInitScript(seed => {
    localStorage.setItem('moonlight-post-v1', JSON.stringify(seed));
    const write = Storage.prototype.setItem;
    window.writes = [];
    Storage.prototype.setItem = function(key, value){
     if(key === 'moonlight-post-v1') writes.push(JSON.parse(value));
     return write.call(this, key, value);
    };
   }, fixtures.hatMidway);
   await page.goto(url);
   await page.getByRole('button', {name:'Play',exact:true}).waitFor();
   const persisted = await page.evaluate(() => writes.map(s => [s.questId,s.phase,s.cargo]));
   assert.deepEqual(persisted, [['voyage-2-hats','load','blue']]);
   assert.deepEqual(errors, []);
   await page.close();
  }
  console.log('PASS: file and HTTP initial render retain the active task, phase and cargo');
 } finally { await browser.close(); }
})().catch(err => {console.error(err); process.exitCode=1;});
