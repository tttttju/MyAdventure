'use strict';
(function(global){
 let parentOpen = false;

 function close(){ parentOpen = false; }

 function openGate(ctx){
  if(parentOpen){ renderPanel(ctx); return; }
  ctx.show('家长入口', '请输入 7 × 6 的结果。');
  const field = document.createElement('input');
  field.type = 'number';
  field.setAttribute('aria-label', '验证答案');
  const enter = () => {
   if(field.value === '42'){
    parentOpen = true;
    renderPanel(ctx);
   } else {
    field.setCustomValidity('请再试一次');
    field.reportValidity();
   }
  };
  field.oninput = () => field.setCustomValidity('');
  field.onkeydown = e => { if(e.key === 'Enter') enter(); };
  ctx.dialogBody.append(field, ctx.action('进入', enter));
  field.focus();
 }

 function renderPanel(ctx){
  const {state, questData, startersVocab, assessment} = ctx;
  ctx.show('家长试玩记录', '游戏行为记录操作经过，学习观察只在有完整选择证据时解释。');
  const body = ctx.dialogBody;

  if(state.legacyObservations?.length){
   const archive = document.createElement('p');
   archive.textContent = '保留了 ' + state.legacyObservations.length + ' 条旧版记录，仅供回顾，已排除在复习选词之外。';
   body.append(archive);
  }

  const pending = ctx.availablePeople();
  if((state.phase === 'bridge' && pending.length === 1) || (state.phase === 'thanks' && ctx.activeQuest().mode === 'fixed_parcel')){
   const person = state.dest;
   const item = ctx.activeQuest().candidates?.find(c => c.id === state.cargo)?.item || state.item;
   const recorded = state.memories.some(e => e.type === 'spontaneous_word' && e.person === person && e.item === item && (!e.questId || e.questId === state.questId));
   if(!recorded){
    body.append(ctx.action('我听到孩子自发说了 ' + person, () => {
     ctx.recordEvent('spontaneous_word', {person, item, questId:state.questId});
     ctx.store();
     renderPanel(ctx);
    }));
   }
  }

  if(state.phase === 'route' && pending.length > 1){
   const line = document.createElement('p');
   line.textContent = '船长确认：孩子说了哪个目的地？';
   body.append(line);
   const select = document.createElement('select');
   select.setAttribute('aria-label', '表达情况');
   for(const level of assessment.SPEECH_LEVELS){
    select.add(new Option(assessment.LEVEL_LABELS[level], level));
   }
   select.value = 'unconfirmed';
   for(const opt of select.options){
    const idx = assessment.SPEECH_HELP_ORDER.indexOf(opt.value);
    if(idx >= 0 && idx < state.speechHelp) opt.disabled = true;
   }
   body.append(select);
   for(const p of pending){
    body.append(ctx.action('船长确认' + ctx.residentZh(p), () => {
     ctx.closeDialog();
     ctx.depart(p, select.value);
    }));
   }
  }

  const progress = assessment.summarizeStartersProgress(state.observations, questData, startersVocab);
  const progEl = document.createElement('p');
  const parts = [
   'Starters 词表进度：本轮涉及 ' + progress.seenCount + ' / ' + progress.plannedCount + ' 词（总词表 ' + progress.totalStarters + ' 词）'
  ];
  if(progress.masteredListen.length) parts.push('独立听懂（≥2情境）：' + progress.masteredListen.join('、'));
  if(progress.singleListen.length) parts.push('单情境独立听懂：' + progress.singleListen.join('、'));
  if(progress.speakIndependent.length) parts.push('独立说出：' + progress.speakIndependent.join('、'));
  if(progress.practiceWords.length) parts.push('待巩固：' + progress.practiceWords.join('、'));
  progEl.textContent = parts.join(' ｜ ');
  body.append(progEl);

  const words = state.memories.filter(e => e.type === 'spontaneous_word');
  if(words.length){
   const line = document.createElement('p');
   line.textContent = '家长听到的自发表达：' + words.map(e => e.person).join('、');
   body.append(line);
  }

  const list = document.createElement('ul');
  const comboObservations = (state.observations || []).filter(r => r.challengeId && r.target && r.selected);
  const comboTrials = Object.entries(state.commitments || {}).filter(([, trial]) => trial?.target && trial?.selected);
  for(const [key, trial] of comboTrials){
   const observed = comboObservations.find(r => r.questId === trial.questId && r.challengeId === trial.challengeId);
   const li = document.createElement('li');
   const choices = (trial.candidates || []).map(candidate => candidate.color + ' ' + candidate.item).join('、') || '候选信息未保存';
   const selected = trial.selected.color + ' ' + trial.selected.item;
   const mismatch = trial.selected.color !== trial.target.color && trial.selected.item !== trial.target.item
    ? '颜色和物品都不匹配'
    : trial.selected.color !== trial.target.color ? '颜色不匹配' : trial.selected.item !== trial.target.item ? '物品不匹配' : '颜色与物品匹配';
   const help = [trial.operationHelp && '操作帮助', trial.answerShown && '答案帮助', trial.repeat && '主动重听'].filter(Boolean);
   li.textContent = (trial.person ? ctx.residentZh(trial.person) + '首次装货' : '找包首次交还') + ' · 留言目标 ' + trial.target.color + ' ' + trial.target.item + ' · 候选 ' + choices +
    ' · ' + (trial.heard ? '留言已听完' : '留言未听完') + (trial.playbackFailed ? '，播放失败' : '') +
    ' · 首次选择 ' + selected + '，' + mismatch +
    ' · ' + (help.length ? help.join('、') : '无已记录帮助') +
    (observed ? ' · 学习观察 ' + assessment.LEVEL_LABELS[observed.level] : ' · 仅游戏行为，未形成学习观察');
   li.dataset.commitment = key;
   list.append(li);
  }
  for(const r of state.observations.slice(-8)){
   if(r.challengeId && r.target && r.selected) continue;
   const li = document.createElement('li');
   li.textContent = ctx.residentZh(r.person) + ' · ' + r.word + ' · ' + (r.skill === 'listen' ? '听辨' : '口语') + ' · ' + assessment.LEVEL_LABELS[r.level];
   list.append(li);
  }
  body.append(list);

  const events = (state.memories || []).filter(event => ['cove_pickup','cove_return','wrong_delivery','depart'].includes(event.type)).slice(-12);
  if(events.length){
   const heading = document.createElement('p');
   heading.textContent = '游戏行为';
   body.append(heading);
   const eventList = document.createElement('ul');
   for(const event of events){
    const li = document.createElement('li');
    if(event.type === 'cove_pickup') li.textContent = '拿起 ' + (event.id || event.itemId || '物件');
    else if(event.type === 'cove_return') li.textContent = '向青蛙交还 ' + (event.id || event.itemId || '物件') + (event.correct ? '，交还成功' : '，交还未匹配');
    else if(event.type === 'wrong_delivery') li.textContent = '交付未匹配，之后可以重试';
    else if(event.method === 'reroute') li.textContent = '改送到' + ctx.residentZh(event.destination);
    else li.textContent = event.method === 'gesture' ? '指图选择目的地 ' + ctx.residentZh(event.destination) : event.method === 'only_route' ? '仅剩一个目的地，自动前往' : '选择目的地 ' + ctx.residentZh(event.destination);
    eventList.append(li);
   }
   body.append(eventList);
  }

  if(typeof ctx.coplayMode === 'function' && typeof ctx.setCoplayMode === 'function'){
   const coplayRow = document.createElement('p');
   const toggle = document.createElement('label');
   toggle.className = 'coplay-toggle';
   const cb = document.createElement('input');
   cb.type = 'checkbox';
   cb.checked = ctx.coplayMode();
   cb.onchange = () => ctx.setCoplayMode(cb.checked);
   toggle.append(cb, ' 开启陪伴 1-Tap 口语速记（无需反复解算术题，选航线时在底栏轻点确认）');
   coplayRow.append(toggle);
   body.append(coplayRow);
  }

  const accentRow = document.createElement('p');
  accentRow.textContent = '英语口音：';
  const accentSel = document.createElement('select');
  accentSel.setAttribute('aria-label', '英语口音');
  for(const [code, label] of Object.entries(ctx.accentNames)){
   const ready = ctx.availableAccents().includes(code);
   const opt = new Option(ready ? label : label + '（未生成）', code);
   opt.disabled = !ready;
   accentSel.add(opt);
  }
  accentSel.value = ctx.currentAccent();
  accentSel.onchange = () => ctx.setAccent(accentSel.value);
  accentRow.append(accentSel);
  body.append(accentRow);

  body.append(ctx.action('导出本轮 JSON', () => {
   const url = URL.createObjectURL(new Blob([JSON.stringify(state, null, 2)], {type:'application/json'}));
   const a = document.createElement('a');
   a.href = url;
   a.download = '月光邮局-' + ctx.dateKey() + '.json';
   a.click();
   setTimeout(() => URL.revokeObjectURL(url), 1000);
  }));

  if(typeof ctx.importState === 'function'){
   const fileInput = document.createElement('input');
   fileInput.type = 'file';
   fileInput.accept = '.json,application/json';
   fileInput.hidden = true;
   fileInput.onchange = async () => {
    const file = fileInput.files?.[0];
    if(!file) return;
    try {
     const parsed = JSON.parse(await file.text());
     if(ctx.importState(parsed)){
      ctx.closeDialog();
     } else {
      ctx.show('导入失败', '文件不是有效的月光邮局存档 JSON。', [ctx.action('返回', () => renderPanel(ctx))]);
     }
    } catch {
     ctx.show('导入失败', '无法解析该 JSON 文件，请检查文件是否完整。', [ctx.action('返回', () => renderPanel(ctx))]);
    }
   };
   body.append(fileInput, ctx.action('导入 JSON 存档', () => fileInput.click()));
  }

  if(state.phase === 'complete' && ctx.activeQuest().lightsHouses){
   body.append(ctx.action('试玩次日委托', () => {
    ctx.closeDialog();
    ctx.review();
   }));
  }
  for(const quest of questData.quests.filter(q => q.previewLabel)){
   body.append(ctx.action(quest.previewLabel, () => {
    const url = new URL(location.href);
    url.searchParams.set('preview', quest.id);
    window.open(url.href, '_blank', 'noopener');
   }));
  }
  body.append(ctx.action('重新开局', ctx.restartDialog));
 }

 global.ParentPanel = {openGate, renderPanel, close};
})(typeof window !== 'undefined' ? window : globalThis);
