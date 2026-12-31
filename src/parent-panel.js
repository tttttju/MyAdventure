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

 function buildTimeGuardSection(ctx){
  const tg = ctx.timeGuard;
  if(!tg) return null;
  const snap = tg.getSnapshot();
  const box = document.createElement('section');
  box.className = 'parent-time-guard' + (snap.locked ? ' is-locked' : '');
  box.setAttribute('aria-label', '护眼与时间管理');

  const heading = document.createElement('h3');
  heading.textContent = '护眼与游戏时间守护';
  box.append(heading);

  if(snap.exempt){
   const note = document.createElement('p');
   note.className = 'tg-note';
   note.textContent = '当前为试玩/原型预览入口，计时守护已豁免；正式游玩默认单次 ≤ 15 分钟、休息 10 分钟、每日 ≤ 60 分钟。';
   box.append(note);
   return box;
  }

  const statusText = !snap.enabled
   ? '已关闭守护'
   : snap.lockReason === 'daily_limit'
    ? '今日已达上限（邮局打烊中）'
    : snap.lockReason === 'session_rest'
     ? '护眼休息中（约还需 ' + snap.restRemainingMin + ' 分钟）'
     : snap.status === 'soft_landing'
      ? '本句播完后进入休息'
      : snap.status === 'paused'
       ? '计时已暂停'
       : '正常游玩计时中';

  const pill = document.createElement('p');
  pill.className = 'tg-status';
  pill.textContent = '当前状态：' + statusText;
  box.append(pill);

  const dailyLimitMin = Math.round(snap.dailyLimitMs / 60000);
  const meters = document.createElement('div');
  meters.className = 'tg-meters';

  const addMeter = (label, curMin, maxMin, suffix = '') => {
   const row = document.createElement('div');
   row.className = 'tg-meter-row';
   const name = document.createElement('span');
   name.textContent = label;
   const bar = document.createElement('meter');
   bar.min = 0;
   bar.max = Math.max(1, maxMin);
   bar.value = Math.min(maxMin, curMin);
   bar.setAttribute('aria-label', label);
   const val = document.createElement('b');
   val.textContent = curMin + ' / ' + maxMin + ' 分钟' + suffix;
   row.append(name, bar, val);
   meters.append(row);
  };

  addMeter('本次连续', snap.sessionPlayedMin, snap.config.sessionLimitMin);
  addMeter('今日累计', snap.dailyPlayedMin, dailyLimitMin, snap.extraDailyMin > 0 ? '（含加时 +' + snap.extraDailyMin + '）' : '');
  box.append(meters);

  const quickActions = document.createElement('div');
  quickActions.className = 'tg-actions';
  if(snap.lockReason === 'session_rest'){
   quickActions.append(ctx.action('提前结束本次休息', () => {
    tg.endRestEarly();
    renderPanel(ctx);
   }, 'primary'));
  }
  if(snap.lockReason === 'daily_limit'){
   quickActions.append(ctx.action('今日临时加时 +15 分钟', () => {
    tg.grantExtraDaily(15);
    renderPanel(ctx);
   }, 'primary'));
  }
  if(snap.dailyMs > 0 || snap.sessionMs > 0 || snap.locked){
   quickActions.append(ctx.action('重置今日计时', () => {
    tg.resetToday();
    renderPanel(ctx);
   }));
  }
  if(quickActions.childElementCount) box.append(quickActions);

  const enabledRow = document.createElement('p');
  enabledRow.className = 'tg-toggle-row';
  const toggleLbl = document.createElement('label');
  const cb = document.createElement('input');
  cb.type = 'checkbox';
  cb.checked = snap.enabled;
  cb.onchange = () => {
   tg.setConfig({enabled: cb.checked});
   renderPanel(ctx);
  };
  toggleLbl.append(cb, ' 开启护眼时间守护（单次防疲劳 + 每日限额）');
  enabledRow.append(toggleLbl);
  box.append(enabledRow);

  const grid = document.createElement('div');
  grid.className = 'tg-config-grid';

  const makeSelect = (label, ariaLabel, options, currentVal, onChange) => {
   const wrap = document.createElement('label');
   wrap.className = 'tg-field';
   wrap.textContent = label;
   const sel = document.createElement('select');
   sel.setAttribute('aria-label', ariaLabel);
   const list = options.includes(currentVal) ? options : [...options, currentVal].sort((a, b) => a - b);
   for(const mins of list){
    sel.add(new Option(mins + ' 分钟', String(mins)));
   }
   sel.value = String(currentVal);
   sel.disabled = !snap.enabled;
   sel.onchange = () => {
    onChange(Number(sel.value));
    renderPanel(ctx);
   };
   wrap.append(sel);
   return wrap;
  };

  const sessionOpts = global.TimeGuard?.SESSION_OPTIONS || [10, 15, 20, 30];
  const cooldownOpts = global.TimeGuard?.COOLDOWN_OPTIONS || [5, 10, 15];
  const dailyOpts = global.TimeGuard?.DAILY_OPTIONS || [30, 45, 60, 90];

  grid.append(
   makeSelect('单次连续上限', '单次连续上限', sessionOpts, snap.config.sessionLimitMin, v => tg.setConfig({sessionLimitMin: v})),
   makeSelect('强制休息间隔', '强制休息间隔', cooldownOpts, snap.config.cooldownMin, v => tg.setConfig({cooldownMin: v})),
   makeSelect('每日累计上限', '每日累计上限', dailyOpts, snap.config.dailyLimitMin, v => tg.setConfig({dailyLimitMin: v}))
  );
  box.append(grid);

  const idleNote = document.createElement('p');
  idleNote.className = 'tg-note';
  idleNote.textContent = '切后台、暂停、查看家长面板或连续无操作满 ' + Math.round(snap.config.idlePauseSec / 60) + ' 分钟会自动停表；游戏画面不展示倒计时以免分散注意力。';
  box.append(idleNote);

  if(Array.isArray(snap.recentDays) && snap.recentDays.length){
   const hist = document.createElement('p');
   hist.className = 'tg-history';
   hist.textContent = '最近记录：' + snap.recentDays.slice().reverse().map(d => d.date.slice(5) + '（' + d.minutes + ' 分钟）').join('、');
   box.append(hist);
  }
  return box;
 }

 function renderPanel(ctx){
  const {state, questData, startersVocab, assessment} = ctx;
  ctx.show('家长试玩记录', '游戏行为记录操作经过，学习观察只在有完整选择证据时解释。');
  const body = ctx.dialogBody;
  const tgLockedTop = Boolean(ctx.timeGuard && ctx.timeGuard.isLocked());
  if(tgLockedTop){
   const tgSection = buildTimeGuardSection(ctx);
   if(tgSection) body.append(tgSection);
  }

  const report = assessment.buildReportSummary
   ? assessment.buildReportSummary(state, questData, startersVocab)
   : {
    evidence: assessment.summarizeListeningEvidence ? assessment.summarizeListeningEvidence({observations: state.observations, commitments: state.commitments}) : {numerator: 0, denominator: 0, excluded: 0, headline: '暂无可判断的题', counts: {}},
    progress: assessment.summarizeStartersProgress(state.observations, questData, startersVocab),
    diag: assessment.diagnoseErrors ? assessment.diagnoseErrors(state.observations, state.commitments) : null,
    recent: assessment.recentListening(state.observations),
    themeRows: assessment.summarizeByTheme ? assessment.summarizeByTheme(state.observations, startersVocab) : [],
    legacyCount: state.legacyObservations?.length || 0
   };

  if(report.legacyCount > 0){
   const archive = document.createElement('p');
   archive.className = 'parent-legacy-notice';
   archive.textContent = '保留了 ' + report.legacyCount + ' 条旧版记录，仅供回顾，已排除在当前统计与升档之外。';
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
     ctx.depart(p, select.value, 'parent_confirm');
    }));
   }
  }

  const {evidence, speaking, progress, diag, themeRows, recent} = report;

  const evBox = document.createElement('div');
  evBox.className = 'parent-evidence-summary';
  const evParts = [evidence.headline];
  if(evidence.denominator > 0){
   const c = evidence.counts || {};
   const detail = [];
   const replayed = (c.after_repeat || 0) + (c.after_slow || 0);
   const assisted = (c.after_hint || 0) + (c.text_assisted || 0);
   if(c.self_corrected) detail.push('自主纠正 ' + c.self_corrected + ' 次');
   if(replayed) detail.push('重听/慢听后会做 ' + replayed + ' 次');
   if(assisted) detail.push('提示/看文字后答对 ' + assisted + ' 次');
   if(c.incorrect) detail.push('首错 ' + c.incorrect + ' 次');
   if(evidence.practice) detail.push('配套练习 ' + evidence.practice + ' 次（不计入分母）');
   if(detail.length) evParts.push('明细：' + detail.join('，') + '。');
  }
  evBox.textContent = evParts.join(' ');
  body.append(evBox);

  const speakSummary = speaking || (assessment.summarizeSpeakingEvidence ? assessment.summarizeSpeakingEvidence(state.observations, state.memories) : null);
  if(speakSummary){
   const spBox = document.createElement('div');
   spBox.className = 'parent-speaking-summary';
   const lines = [speakSummary.headline];
   if(speakSummary.sourceHeadline) lines.push(speakSummary.sourceHeadline + '。');
   lines.push('隐私说明：仅保存结构化结果字段，不保存原始录音或逐字转写。');
   spBox.textContent = lines.join(' ');
   body.append(spBox);
  }

  const progHeading = document.createElement('p');
  progHeading.textContent = 'Starters 词表进度：本轮涉及 ' + progress.seenCount + ' / ' + progress.plannedCount + ' 词（总词表 ' + progress.totalStarters + ' 词）';
  body.append(progHeading);
  const progressRows = [
   ['独立听懂（≥2 情境）', progress.masteredListen],
   ['单情境独立听懂', progress.singleListen],
   ['独立说出', progress.speakIndependent],
   ['待巩固', progress.practiceWords]
  ];
  const progList = document.createElement('ul');
  for(const [label, words] of progressRows){
   const li = document.createElement('li');
   li.textContent = label + '：' + (words.length ? words.join('、') : '暂无');
   progList.append(li);
  }
  body.append(progList);

  if(diag){
   const insight = document.createElement('div');
   insight.className = 'parent-insight';
   insight.textContent = '💡 学习洞察：' + diag.summaryText;
   body.append(insight);
  }

  const activeThemes = themeRows.filter(r => r.seen > 0);
  if(activeThemes.length){
   const bars = document.createElement('div');
   bars.className = 'theme-bars';
   for(const row of activeThemes){
    const pct = Math.min(100, Math.round((row.seen / Math.max(1, row.total)) * 100));
    const item = document.createElement('div');
    item.className = 'theme-bar-row';
    item.innerHTML = '<span>' + row.theme + '</span><div class="theme-track"><div class="theme-fill" style="width:' + Math.max(6, pct) + '%"></div></div><b>' + row.seen + '/' + row.total + '</b>';
    bars.append(item);
   }
   body.append(bars);
  }

  if(global.WordbookView?.renderParentOverview){
   global.WordbookView.renderParentOverview(body, ctx);
  }

  const words = state.memories.filter(e => e.type === 'spontaneous_word');
  if(words.length){
   const line = document.createElement('p');
   line.textContent = '家长听到的自发表达：' + words.map(e => e.person).join('、');
   body.append(line);
  }
  const echoes = state.memories.filter(e => e.type === 'echo_speak');
  if(echoes.length){
   const line = document.createElement('p');
   line.className = 'parent-echo-summary';
   const recentPhrases = [...new Set(echoes.slice(-4).map(e => e.phrase).filter(Boolean))].join(' / ');
   line.textContent = '主动开口回声：累计 ' + echoes.length + ' 次' + (recentPhrases ? '（最近：' + recentPhrases + '）' : '');
   body.append(line);
  }

  const list = document.createElement('ul');
  const comboObservations = (state.observations || []).filter(r => r.challengeId && r.target?.color && r.selected?.color);
  const comboTrials = Object.entries(state.commitments || {}).filter(([, trial]) => trial?.target?.color && trial?.selected?.color && Array.isArray(trial.candidates));
  for(const [key, trial] of comboTrials){
   const observed = comboObservations.find(r => r.questId === trial.questId && r.challengeId === trial.challengeId);
   const li = document.createElement('li');
   const name = c => GameState.cargoName(questData, c.color, c.item);
   const choices = (trial.candidates || []).map(name).join('、') || '候选信息未保存';
   const selected = name(trial.selected);
   const modifier = questData.colors[trial.target.color];
   const feature = modifier?.quantity ? '数量' : modifier?.dimension ? '长短或大小' : '颜色';
   const mismatch = trial.selected.color !== trial.target.color && trial.selected.item !== trial.target.item
    ? feature + '和物品都不匹配'
    : trial.selected.color !== trial.target.color ? feature + '不匹配' : trial.selected.item !== trial.target.item ? '物品不匹配' : feature + '与物品匹配';
   const help = [trial.operationHelp && '操作帮助', trial.answerShown && '答案帮助', trial.slowPlay && '慢速重听', trial.repeat && '主动重听'].filter(Boolean);
   li.textContent = (trial.person ? ctx.residentZh(trial.person) + '首次装货' : '找包首次交还') + ' · 留言目标 ' + name(trial.target) + ' · 候选 ' + choices +
    ' · ' + (trial.heard ? '留言已听完' : '留言未听完') + (trial.playbackFailed ? '，播放失败' : '') +
    ' · 首次选择 ' + selected + '，' + mismatch +
    ' · ' + (help.length ? help.join('、') : '无已记录帮助') +
    (observed ? ' · 学习观察 ' + assessment.LEVEL_LABELS[observed.level] : ' · 仅游戏行为，未形成学习观察');
   li.dataset.commitment = key;
   list.append(li);
  }
  const otherCommitments = Object.entries(state.commitments || {}).filter(([, trial]) => trial && !(trial.target?.color && trial.selected?.color && Array.isArray(trial.candidates)));
  for(const [key, trial] of otherCommitments.slice(-6)){
   if(!trial.excluded && !trial.mode) continue;
   const li = document.createElement('li');
   li.dataset.commitment = key;
   const label = trial.mode === 'sealed_route' ? '密封信选路' : trial.mode === 'multi_basket' ? '多件午餐篮' : '场景寻物';
   li.textContent = label + '（' + (trial.challengeId || trial.person || key) + '） · ' +
    (trial.heard ? '已听完' : '未播完/未播音') +
    (trial.excluded ? ' · 不计入测验（' + (trial.exclusionReason || 'excluded') + '）' : ' · ' + (trial.exact ? '首次匹配' : '首次未匹配'));
   list.append(li);
  }
  for(const r of state.observations.slice(-8)){
   if(r.challengeId && r.target?.color && r.selected?.color) continue;
   const li = document.createElement('li');
   const srcLabel = r.skill === 'speak' && r.source && assessment.SPEAKING_SOURCE_LABELS?.[r.source]
    ? '（' + assessment.SPEAKING_SOURCE_LABELS[r.source] + '）'
    : '';
   li.textContent = ctx.residentZh(r.person) + ' · ' + r.word + ' · ' + (r.skill === 'listen' ? '听辨' : '口语') + ' · ' + (assessment.LEVEL_LABELS[r.level] || r.level) + srcLabel;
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

  if(typeof ctx.learningTier === 'function' && typeof ctx.setLearningTier === 'function'){
   const tierRow = document.createElement('p');
   tierRow.className = 'parent-tier-row';
   tierRow.textContent = '学习难度档位：';
   const tierSel = document.createElement('select');
   tierSel.setAttribute('aria-label', '学习难度档位');
   const tiers = global.GameState?.LEARNING_TIERS || {};
   for(const id of ['starter', 'standard', 'challenge']){
    const meta = tiers[id];
    tierSel.add(new Option(meta?.label || id, id));
   }
   const curTier = ctx.learningTier();
   tierSel.value = tiers[curTier] ? curTier : 'starter';
   tierSel.onchange = () => {
    ctx.setLearningTier(tierSel.value, {manual: true});
    renderPanel(ctx);
   };
   const tierHint = document.createElement('small');
   tierHint.textContent = ' ' + (tiers[tierSel.value]?.summary || '') + (state.parentTierOverride?.tier === tierSel.value ? '（已由家长手动锁定）' : '');
   tierRow.append(tierSel, tierHint);
   body.append(tierRow);

   const rec = typeof ctx.tierRecommendation === 'function' ? ctx.tierRecommendation() : null;
   if(rec){
    const recBox = document.createElement('div');
    recBox.className = 'parent-insight tier-suggestion';
    const text = document.createElement('span');
    text.textContent = '✦ 升档建议：' + rec.reason;
    recBox.append(text, ctx.action('一键切至' + (tiers[rec.targetTier]?.label || rec.targetTier), () => {
     ctx.setLearningTier(rec.targetTier, {manual: false});
     renderPanel(ctx);
    }, 'primary'));
    body.append(recBox);
   }
   const svRec = global.GameState?.recommendSingleVariableSupport?.(state);
   if(svRec){
    const svBox = document.createElement('div');
    svBox.className = 'parent-insight parent-single-var-tip';
    svBox.textContent = '✦ 减负建议：' + svRec.reason;
    body.append(svBox);
   }
  }

  if(typeof ctx.setSeason2Unlocked === 'function'){
   const s2Row = document.createElement('p');
   s2Row.className = 'parent-season2-row';
   const s2Lbl = document.createElement('label');
   const cb = document.createElement('input');
   cb.type = 'checkbox';
   cb.checked = Boolean(state.season2Unlocked);
   cb.onchange = () => {
    ctx.setSeason2Unlocked(cb.checked);
    renderPanel(ctx);
   };
   const finishedS1 = (state.completedQuests || []).includes('voyage-24-festival-finale');
   s2Lbl.append(cb, finishedS1
    ? ' 第二季「星光群岛」航图已随满月庆典自动解锁（Ch 9–16）'
    : ' 提前开放第二季「星光群岛」航图（Ch 9–16，家长可按孩子水平自由解锁）');
   s2Row.append(s2Lbl);
   body.append(s2Row);
  }

  if(typeof ctx.listenOnly === 'function' && typeof ctx.setListenOnly === 'function'){
   const listenRow = document.createElement('p');
   const toggle = document.createElement('label');
   toggle.className = 'listen-only-toggle';
   const cb = document.createElement('input');
   cb.type = 'checkbox';
   cb.checked = ctx.listenOnly();
   cb.onchange = () => ctx.setListenOnly(cb.checked);
   toggle.append(cb, ' 开启纯听辨模式（装货时先隐藏货物英文文字，选中或提示后再揭示）');
   listenRow.append(toggle);
   body.append(listenRow);
  }

  if(typeof ctx.englishLevel === 'function' && typeof ctx.setEnglishLevel === 'function'){
   const levelRow = document.createElement('p');
   levelRow.textContent = '英语基础：';
   const levelSel = document.createElement('select');
   levelSel.setAttribute('aria-label', '英语基础');
   levelSel.add(new Option('零基础', 'zero'));
   levelSel.add(new Option('会简单问答', 'basic'));
   levelSel.value = ctx.englishLevel() === 'basic' ? 'basic' : 'zero';
   levelSel.onchange = () => ctx.setEnglishLevel(levelSel.value);
   const hint = document.createElement('small');
   hint.textContent = ' 零基础开启中文脚手架；会简单问答以英文为主。';
   levelRow.append(levelSel, hint);
   body.append(levelRow);
   if(typeof ctx.scaffoldInfo === 'function'){
    const info = ctx.scaffoldInfo();
    const rows = Object.keys(info.operations).map(key =>
     (info.labels[key] || key) + ' ' + Math.min(info.streaks[key] || 0, info.threshold) + '/' + info.threshold);
    const line = document.createElement('p');
    line.className = 'scaffold-status';
    const reason = info.status.reason === 'review' ? '复习题' : info.status.reason === 'new_type' ? '首次新题型' : '';
    line.textContent = '中文脚手架渐退：' + rows.join('，') +
     '。连续独立完成后中文副标题改为点按显示、自动中文音停播；复习题与首次新题型自动恢复。' +
     (reason ? '当前阶段已自动恢复（' + reason + '）。' : info.status.faded ? '当前阶段中文字幕已收起，可点按查看。' : '');
    body.append(line);
   }
  }

  if(!tgLockedTop && ctx.timeGuard){
   const tgSection = buildTimeGuardSection(ctx);
   if(tgSection) body.append(tgSection);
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

  body.append(ctx.action('下载 PNG 成长简报', () => {
   const canvas = document.createElement('canvas');
   canvas.width = 760; canvas.height = 460;
   const c = canvas.getContext('2d');
   c.fillStyle = '#fff6df'; c.fillRect(0, 0, 760, 460);
   c.fillStyle = '#173e36'; c.fillRect(0, 0, 760, 84);
   c.fillStyle = '#fff3cf'; c.font = 'bold 28px Nunito, sans-serif';
   c.fillText('Moonlight Post · 月光邮局成长简报', 32, 52);
   c.fillStyle = '#dbc997'; c.font = '16px Nunito, sans-serif';
   c.fillText(ctx.dateKey(), 630, 50);
   c.fillStyle = '#283f34'; c.font = 'bold 20px Nunito, sans-serif';
   const deliveries = (state.memories || []).filter(e => e.type === 'delivery').length;
   c.fillText('累计送达：' + deliveries + ' 份邮包   ｜   Starters 接触词：' + progress.seenCount + ' / ' + progress.totalStarters, 32, 132);
   c.font = '17px sans-serif'; c.fillStyle = '#4a5445';
   const pngSummary = evidence.headline;
   c.fillText(pngSummary.slice(0, 42), 32, 174);
   if(pngSummary.length > 42) c.fillText(pngSummary.slice(42, 86), 32, 202);
   c.fillStyle = '#283f34'; c.font = 'bold 17px sans-serif';
   c.fillText('独立听懂：' + ([...progress.masteredListen, ...progress.singleListen].join('、') || '持续积累中'), 32, 256);
   c.fillText('独立说出：' + (progress.speakIndependent.join('、') || '可开启船长语音或陪伴速记'), 32, 294);
   c.fillText('待巩固词：' + (progress.practiceWords.join('、') || '暂无薄弱词'), 32, 332);
   c.fillStyle = '#756342'; c.font = '15px sans-serif';
   c.fillText('Cambridge Pre A1 Starters 绘本英语启蒙 · 游戏优先，英语即信息', 32, 420);
   const a = document.createElement('a');
   a.href = canvas.toDataURL('image/png');
   a.download = '月光邮局-成长简报-' + ctx.dateKey() + '.png';
   a.click();
  }));

  if(recent.length){
   const trend = document.createElement('p');
   trend.textContent = '最近学习日 · 独立听辨 / 有效首答（不含配套练习）';
   body.append(trend);
   for(const row of recent){
    const line = document.createElement('div');
    const bar = document.createElement('meter');
    bar.max = row.total;
    bar.value = row.independent;
    bar.setAttribute('aria-label', row.date + ' 独立听辨');
    line.append(row.date + ' ', bar, ' ' + row.independent + ' / ' + row.total);
    body.append(line);
   }
  }
  const targetSchedules = global.GameState?.computeTargetSchedules?.(state, questData, ctx.dateKey()) || {};
  const activeSchedules = Object.values(targetSchedules).filter(s => s.status !== 'unseen' || s.isHoldout);
  if(activeSchedules.length){
   const schedBox = document.createElement('div');
   schedBox.className = 'parent-review-targets';
   const sh = document.createElement('p');
   sh.textContent = '跨日复习与目标证据（1 / 3 / 7 / 14 天间隔）';
   schedBox.append(sh);
   const ul = document.createElement('ul');
   for(const s of activeSchedules.slice(0, 12)){
    const li = document.createElement('li');
    const dueReason = s.isHoldout
     ? '家庭保留组（暂停推送）'
     : s.needsClearerContrast
      ? '近期曾求助/出错 · 建议明日清晰对比'
      : s.due
       ? (s.overdueDays > 0 ? '已逾期 ' + s.overdueDays + ' 天' : '今日到期')
       : (s.nextDueDate ? '下次建议 ' + s.nextDueDate : '未排期');
    li.textContent = s.word + ' · ' + s.statusLabel +
     '（' + s.distinctIndependentDays.length + ' 天 / ' + s.validContexts.length + ' 情境） · ' + dueReason;
    ul.append(li);
   }
   schedBox.append(ul);
   body.append(schedBox);
  }
  const targetPlan = global.AdaptivePost?.selectReviewTargets?.(state, questData, {
   today: ctx.dateKey(),
   maxTargets: 3,
   requireRecordedVoice: false,
   allowUnlockedFallback: true
  }) || null;
  const plan = GameState.reviewPlan(state,questData,diag.weakWords);
  const summary = document.createElement('p');
  const holdoutList = Array.isArray(state.familyHoldout) ? state.familyHoldout : [];
  if(targetPlan?.selected?.length){
   const names = targetPlan.selected.map(s => s.target.word).join('、');
   summary.textContent = '今日跨日按词复习（' + targetPlan.selected.length + ' 项）：' + names +
    (holdoutList.length ? '（已排除保留组：' + holdoutList.join('、') + '）' : '') + '。';
  } else if(plan){
   summary.textContent = '推荐复习「' + plan.q.name + '」' +
    (plan.overdue < 0 ? '，距建议复习还有 ' + (-plan.overdue) + ' 天' : '，今天可练习') +
    (plan.focusWords.length ? '。重点词 ' + plan.focusWords.join('、') : plan.challenge ? '。尝试四选一' : '。练习三选一');
  } else {
   summary.textContent = holdoutList.length
    ? '当前已完成目标均在家庭保留组（' + holdoutList.join('、') + '）或暂无可复习题，可继续主线。'
    : '完成任意一趟航程后即可开启跨日复习。';
  }
  const canStartDaily = Boolean(targetPlan?.selected?.length || plan);
  if(canStartDaily && !ctx.startDailyReview) summary.textContent += '。当前邮路完成后可开启。';
  body.append(summary);
  if(canStartDaily && typeof ctx.startDailyReview === 'function'){
   body.append(ctx.action('开启今日智能复习邮袋', () => {
    ctx.closeDialog();
    ctx.startDailyReview();
   }, 'primary'));
  }
  const mixedPreview = global.AdaptivePost?.buildMixedExpress?.(state, questData, {diag});
  if(mixedPreview && typeof ctx.startAdaptiveExpress === 'function'){
   const mixSummary = document.createElement('p');
   mixSummary.className = 'adaptive-summary';
   mixSummary.textContent = '今日定制急件 2.0：可跨 ' + mixedPreview.sourceQuests.length + ' 趟已完成邮路混编 ' +
    mixedPreview.adaptiveQuest.residents.length + ' 站' +
    (mixedPreview.focusWords.length ? '（重点巩固：' + mixedPreview.focusWords.join('、') + '）' : '') + '。';
   body.append(mixSummary, ctx.action('开启今日定制急件 2.0（跨章混编）', () => {
    ctx.closeDialog();
    ctx.startAdaptiveExpress();
   }, 'primary'));
  }

  body.append(ctx.action('导出本轮 JSON', () => {
   const payload = assessment.buildExportReport
    ? assessment.buildExportReport(state, questData, startersVocab, ctx.dateKey())
    : state;
   const url = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], {type:'application/json'}));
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
  for(const [id, label] of [
   ['basket-proto', '阶段二原型 · 多件拼装野餐篮（Ch4.2）'],
   ['preposition-proto', '阶段二原型 · 方位找物小屋（Ch5）'],
   ['desk-proto', '第三阶段原型 · 近远整理台与邮戳画板（P31）'],
   ['who-whose-proto', '第四阶段原型 · 小镇家庭邮筒与失物招领（P41）'],
   ['dialogue-proto', '第四阶段原型 · 码头回信对话站（P43）']
  ]){
   body.append(ctx.action(label, () => {
    const url = new URL(location.href);
    url.searchParams.set('preview', id);
    window.open(url.href, '_blank', 'noopener');
   }));
  }
  body.append(ctx.action('重新开局', ctx.restartDialog));
 }

 global.ParentPanel = {openGate, renderPanel, close};
})(typeof window !== 'undefined' ? window : globalThis);
