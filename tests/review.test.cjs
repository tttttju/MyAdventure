'use strict';
const assert = require('node:assert/strict');
const engine = require('../src/state.js');
const assessment = require('../src/assessment.js');
const data = engine.DEFAULT_QUESTS;
const seed = engine.fresh();
assert.equal(engine.startDailyReview(seed),null);
const early = data.quests.find(q=>q.id==='voyage-6-costumes');
const late = data.quests.find(q=>q.id==='voyage-12-docks');
const state = {...seed,questId:late.id,completedQuests:[early.id,late.id]};
const trial = (questId,date,level='independent')=>({skill:'listen',level,questId,time:date+'T12:00:00'});
state.observations = [trial(early.id,'2026-12-01'),trial(early.id,'2026-12-02'),trial(late.id,'2026-12-03','incorrect')];
const plan = engine.reviewPlan(state,data,['small','black'],'2026-12-04');
assert.equal(plan.q.id,late.id);
assert.deepEqual(plan.focusWords,['small']);
assert.equal(plan.overdue,0);
const daily = engine.startDailyReview(state,data,['small']);
assert.equal(daily.dailyReview.returnQuest,late.id);
assert.equal(new Set(Object.values(daily.requests)).size,3);
assert(Object.values(daily.requests).some(id=>id.startsWith('small-')));
assert(!Object.values(daily.comboChoices).some(cs=>cs.length!==4));
state.completedQuests=[early.id];
const advanced = engine.startDailyReview(state,data);
assert(advanced.dailyReview.challenge);
assert.equal(advanced.listenOnly, true, 'Challenge mode advances via reduced text support (listenOnly) on complete 4-item grid');
for(const choices of Object.values(advanced.comboChoices)) assert.equal(new Set(choices.map(c=>c.id)).size,4);
state.observations.push(trial(early.id,'2026-12-02','after_hint'),trial(early.id,'2026-12-02','paired_practice'));
assert(!engine.startDailyReview(state,data).dailyReview.challenge);
assert.deepEqual(assessment.recentListening(state.observations)[1],{date:'2026-12-02',total:2,independent:1});
// C02: Per-target spaced interval smoke check (1 -> 3 days across distinct calendar days)
const v2State = {...seed, observations: [
 {recordVersion: 2, skill: 'listen', level: 'independent', word: 'red', item: 'lamp', questId: 'voyage-1-lamps', trialId: 'rev-c02-1', time: '2026-12-01T10:00:00Z'},
 {recordVersion: 2, skill: 'listen', level: 'independent', word: 'red', item: 'hat', questId: 'voyage-2-hats', trialId: 'rev-c02-2', time: '2026-12-02T10:00:00Z'}
]};
const c02Sched = engine.computeTargetSchedules(v2State, data, '2026-12-05');
assert.equal(c02Sched['listen:red:color'].intervalDays, 3);
assert.equal(c02Sched['listen:red:color'].due, true);
console.log('PASS: completed routes, intervals, weak words, challenge mode and listening history');
