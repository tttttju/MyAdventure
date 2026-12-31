'use strict';
// One command for the full Playwright regression suite.
// Starts a static server, runs each case with GAME_URL set, prints a summary.
// Usage: node tests/run-e2e.cjs [name-filter ...]   e.g. `node tests/run-e2e.cjs river`
// The server lives in this process, so cases must spawn asynchronously.
const {spawn} = require('node:child_process');
const path = require('node:path');
const {serve} = require('./helpers.cjs');

const ALL_CASES = ['river-startup.cjs', 'river-trip.cjs', 'river-adventure.cjs', 'reed-cove.cjs', 'ep2-1-jackets.cjs', 'ep2-2-festival.cjs', 'upgrade-features.cjs', 'animal-docks.cjs', 'review-route.cjs', 'scaffold-ui.cjs', 'scaffold-p1.cjs', 'scaffold-p2.cjs', 'picnic-baskets.cjs', 'phase1-living-world.cjs', 'phase2-features.cjs', 'phase3-adaptive-post.cjs', 'ch4-lunch-express.cjs', 'ch5-forest-school.cjs', 'ch6-sunny-beach.cjs', 'ch7-8-finale.cjs', 'pad-mini-viewport.cjs', 'time-guard.cjs', 'season2-foundation.cjs', 'ch9-farm-kitchen.cjs', 'ch10-cottage-tidy.cjs', 'ch11-zoo-wardrobe.cjs', 'near-far-desk.cjs', 'ch12-art-studio.cjs', 'ch13-sports-music.cjs', 'ch14-transit-hub.cjs', 'who-whose-mail.cjs', 'ch15-town-families.cjs', 'dialogue-reply.cjs', 'ch16-starlight-carnival.cjs'];
const filters = process.argv.slice(2);
const cases = filters.length ? ALL_CASES.filter(f => filters.some(w => f.includes(w))) : ALL_CASES;

try {
 require.resolve('playwright', {paths: [path.resolve(__dirname, '..')]});
} catch {
 console.error('未找到 playwright。先执行：PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 npm i --save-dev playwright');
 console.error('（用例通过 channel:"chrome" 使用系统 Chrome，无需下载 Playwright 浏览器。）');
 process.exit(1);
}

function runCase(file, port){
 return new Promise(resolve => {
  const started = Date.now();
  const child = spawn(process.execPath, [path.join(__dirname, file)], {
   stdio: 'inherit',
   env: {...process.env, GAME_URL: 'http://127.0.0.1:' + port + '/'}
  });
  // ep2-1 walks four full voyages that wait on real audio clips (~50s each), so allow five minutes.
  const timer = setTimeout(() => {
   console.error('（超时，终止 ' + file + '）');
   child.kill('SIGKILL');
   resolve(124);
  }, 300000);
  child.on('exit', code => { clearTimeout(timer); resolve({code: code ?? 1, seconds: Math.round((Date.now() - started) / 1000)}); });
 });
}

(async () => {
 const server = await serve(path.resolve(__dirname, '..'), 0);
 const port = server.address().port;
 const failed = [];
 for(const file of cases){
  process.stdout.write('▶ 运行 ' + file + '\n');
  const {code, seconds} = await runCase(file, port);
  if(code !== 0){
   failed.push(file);
   process.stdout.write('✗ 未通过 ' + file + '（' + seconds + 's）\n');
  } else {
   process.stdout.write('✓ 通过 ' + file + '（' + seconds + 's）\n');
  }
 }
 server.close();
 if(failed.length){
  console.error('未通过用例：' + failed.join(', '));
  process.exitCode = 1;
 } else {
  console.log('全部 ' + cases.length + ' 个端到端用例通过。');
 }
})();
