'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const parser = require('../tasks/progress-parser.js');

const root = path.resolve(__dirname, '..');

// 1. Parser handles all 3 historical & active checkbox syntaxes (- [x], - ☑, | ☑ |)
const sampleMd = [
  '# 示例里程碑清单',
  '- [x] 基线归档完成',
  '## 第一批 · 核心改造',
  '### A1 音频绑定',
  '- [x] A01（无，S）在 `src/audio.js` 中区分结束与超时（已完成单测验证与无头浏览器回归场景覆盖）。',
  '  - [x] A1 补强（A1.1–A1.2）：补充超时保护 `src/phrase-audio.js`。',
  '- [ ] 检查点 A1 · 验证离线回退',
  '### A2 历史表格与符号兼容',
  '- ☑ 旧版勾选条目 `game.js`',
  '| 完成 | 编号 | 任务 |',
  '| --- | --- | --- |',
  '| ☑ | M1 | 数据驱动重构 `src/state.js` |',
  '| ☐ | P1 | 家庭隔日试玩 |'
].join('\n');

const parsedSample = parser.parseTodoMarkdown(sampleMd);
assert.equal(parsedSample.title, '示例里程碑清单');
assert.equal(parsedSample.stations.length, 3);
assert.equal(parsedSample.totalTasks, 7);
assert.equal(parsedSample.doneTasks, 5);
assert.equal(parsedSample.pendingTasks, 2);
assert.equal(parsedSample.checkpointTotal, 1);
assert.equal(parsedSample.checkpointDone, 0);
assert.equal(parsedSample.frontierId, 'station-2');

const a01 = parsedSample.stations[1].tasks[0];
assert.equal(a01.code, 'A01');
assert.equal(a01.size, 'S');
assert.equal(a01.deps, '');
assert.deepEqual(a01.files, ['src/audio.js']);
assert.equal(a01.note, '已完成单测验证与无头浏览器回归场景覆盖');
assert.equal(parsedSample.stations[1].tasks[1].isSubtask, true);

// 2. Archive decorator marks carried-forward items without losing delivered count
const decorated = parser.decorateArchiveMilestone('sample-arch', parsedSample, { date: '2026-12-01', cleanTitle: '归档样例' }, 0);
assert.equal(decorated.deliveredTasks, 5);
assert.equal(decorated.carriedForwardTasks, 2);
assert.equal(decorated.percent, 100);

// 3. Plan markdown parser extracts priorities and pillars across plan formats
const planMd = fs.readFileSync(path.join(root, 'tasks/plan.md'), 'utf8');
const parsedPlan = parser.parsePlanMarkdown(planMd);
assert.ok(parsedPlan.title.includes('月光邮局'));
assert.ok(parsedPlan.priorities.length >= 2);
assert.ok(parsedPlan.pillars.length >= 4);

// 4. Offline bundle tasks/progress-data.js stays strictly in sync with tasks/todo.md, tasks/plan.md & tasks/archive/*
const syncCheck = spawnSync(process.execPath, [path.join(root, 'scripts/build-progress-data.cjs'), '--check'], { encoding: 'utf8' });
assert.equal(syncCheck.status, 0, 'tasks/progress-data.js must stay in sync: ' + (syncCheck.stderr || ''));

global.window = {};
require('../tasks/progress-data.js');
const bundle = global.window.MoonlightProgressData;
assert.ok(bundle && bundle.current && Array.isArray(bundle.current.stations));
assert.ok(bundle.current.stations.length >= 5, 'Expected river stations from tasks/todo.md');
assert.ok(bundle.archives.length >= 18, 'Expected all 18+ archived milestones');
assert.equal(bundle.grandTotals.milestonesTotal, bundle.archives.length + 1);

// 5. All relative art icons referenced by progress-data.js & progress-3d.html exist on disk
const htmlText = fs.readFileSync(path.join(root, 'tasks/progress-3d.html'), 'utf8');
const iconRefs = new Set();
for (const m of htmlText.matchAll(/\.\.\/assets\/[^"')\s]+/g)) iconRefs.add(m[0]);
for (const st of bundle.current.stations) if (st.icon) iconRefs.add(st.icon);
for (const ar of bundle.archives) if (ar.icon) iconRefs.add(ar.icon);

for (const rel of iconRefs) {
  const full = path.resolve(path.join(root, 'tasks'), rel);
  assert.ok(fs.existsSync(full), 'Missing referenced diorama asset: ' + rel);
}

console.log('PASS: 3D progress diorama parser, archive continuity, asset references & offline bundle sync');
