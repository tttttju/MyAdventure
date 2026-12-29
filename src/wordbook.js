'use strict';
(function(global){
 const THEME_ZH = {
  'At home': '家里',
  'At the clothes shop': '衣服店',
  'At the zoo': '动物园',
  'My favourite food': '美食野餐',
  'At school': '森林学校',
  'At the beach': '阳光海滩',
  'My street': '森林小镇',
  "My friend's birthday": '生日庆典',
  'My body': '身体部位'
 };

 function wordThemes(word, startersVocab){
  const key = String(word || '').toLowerCase();
  const entry = startersVocab?.words?.[key];
  if(!entry) return [];
  if(Array.isArray(entry)) return entry.map(i => startersVocab.themes?.[i]).filter(Boolean);
  if(Array.isArray(entry.themes)) return entry.themes;
  return [];
 }

 function resolveVoiceKey(kind, id, questData, voiceKeys){
  const has = key => Boolean(key && (!voiceKeys || voiceKeys.has(key)));
  if(kind === 'resident'){
   if(has(id)) return id;
   if(has('dock-' + id)) return 'dock-' + id;
  }
  if(kind === 'color'){
   for(const r of ['duck', 'bear']){
    if(has(r + '-' + id)) return r + '-' + id;
   }
  }
  for(const q of questData?.quests || []){
   if(kind === 'resident' && q.voices?.destinations?.[id] && has(q.voices.destinations[id])){
    return q.voices.destinations[id];
   }
   for(const cand of q.candidates || []){
    if((kind === 'item' && cand.item === id) || (kind === 'color' && cand.color === id)){
     for(const person of q.residents || []){
      const key = q.voices?.messages?.[person]?.[cand.id];
      if(has(key)) return key;
     }
    }
   }
   if((kind === 'item' && q.item === id) || (kind === 'color' && (q.colors || []).includes(id))){
    for(const person of q.residents || []){
     for(const color of q.colors || []){
      const key = person + '-' + color + '-' + q.item;
      if(has(key)) return key;
     }
    }
   }
  }
  return null;
 }

 function resolveArt(kind, id, entry, questData){
  if(kind === 'resident') return {src: entry.art || ('assets/art/' + id + '.webp'), direct: true};
  if(kind === 'item'){
   for(const q of questData?.quests || []){
    const cand = (q.candidates || []).find(c => c.item === id && c.art);
    if(cand) return {src: cand.art, direct: true};
   }
   const src = entry.art || ('assets/art/' + id + '.webp');
   return {src, direct: id === 'invitation' || /\/(one|two|three|red|blue|yellow|green|pink|purple|orange|brown|black|white|big|small|long|short)-/.test(src) || /\/(clock|radio|flower|ball|camera|shell|monster|alien)\.webp$/.test(src)};
  }
  for(const q of questData?.quests || []){
   const cand = (q.candidates || []).find(c => c.color === id && c.art);
   if(cand) return {src: cand.art, direct: true};
  }
  return {src: 'assets/art/lamp.webp', direct: false, tint: id};
 }

 function buildCatalog(state, questData, startersVocab, assessment, voiceKeys){
  const keySet = voiceKeys ? new Set(voiceKeys) : null;
  const report = assessment.buildReportSummary
   ? assessment.buildReportSummary(state, questData, startersVocab)
   : {progress: assessment.summarizeStartersProgress(state?.observations || [], questData, startersVocab)};
  const progress = report.progress;
  const gs = typeof require === 'function' ? (() => { try { return require('./state.js'); } catch { return global.GameState; } })() : global.GameState;
  const schedules = gs?.computeTargetSchedules ? gs.computeTargetSchedules(state, questData) : {};
  const schedByWord = new Map();
  for(const s of Object.values(schedules)){
   if(s.skill === 'listen' && !schedByWord.has(s.word)) schedByWord.set(s.word, s);
  }
  const mastered = new Set(progress.masteredListen || []);
  const single = new Set(progress.singleListen || []);
  const spoken = new Set(progress.speakIndependent || []);
  const seen = new Set([...mastered, ...single, ...spoken, ...(progress.practiceWords || [])]);
  for(const mem of state?.memories || []){
   if(mem.type === 'search_found'){
    if(mem.item) seen.add(String(mem.item).toLowerCase());
    if(mem.landmark) seen.add(String(mem.landmark).toLowerCase());
    if(mem.preposition) seen.add(String(mem.preposition).replace('_', ' ').toLowerCase());
    if(mem.action) seen.add(String(mem.action).toLowerCase());
    if(mem.resident) seen.add(String(mem.resident).toLowerCase());
    if(mem.place) seen.add(String(mem.place).toLowerCase());
    if(mem.timeSlot) seen.add(String(mem.timeSlot).toLowerCase());
    if(mem.guest) seen.add(String(mem.guest).toLowerCase());
    continue;
   }
   if(mem.type !== 'delivery') continue;
   if(mem.person) seen.add(String(mem.person).toLowerCase());
   if(mem.item) seen.add(String(mem.item).toLowerCase());
   if(mem.color) seen.add(String(mem.color).toLowerCase());
   for(const bi of mem.basketItems || []) seen.add(String(bi).toLowerCase());
  }

  const byWord = new Map();
  function addEntry(kind, id, raw){
   if(!raw?.inStarters) return;
   const word = String(raw.vocabWord || id).toLowerCase();
   const prev = byWord.get(word);
   if(prev && prev.kind !== 'color') return;
   const themes = wordThemes(word, startersVocab);
   const primaryTheme = themes[0] || 'At home';
   const collected = seen.has(word);
   const tier = !collected
    ? 'locked'
    : (mastered.has(word) || (single.has(word) && spoken.has(word)))
     ? 'mastered'
     : (single.has(word) || spoken.has(word))
      ? 'learned'
      : 'seen';
   const art = resolveArt(kind, id, raw, questData);
   const voice = resolveVoiceKey(kind, id, questData, keySet);
   const sched = schedByWord.get(word) || null;
   const dueReason = !sched ? null : sched.isHoldout ? '保留组' : sched.needsClearerContrast ? '需巩固对比' : sched.due ? '今日到期' : null;
   byWord.set(word, {
    word,
    id,
    kind,
    label: raw.name || word,
    zhName: raw.zhName || '',
    pigment: kind === 'color' && !raw.dimension && !raw.quantity ? raw.pigment : null,
    theme: primaryTheme,
    themes,
    collected,
    tier,
    spoken: spoken.has(word),
    crossDayStatus: sched?.status || null,
    crossDayLabel: sched?.status === 'cross_day_stable' ? '跨日听辨稳定' : sched?.status === 'needs_practice' ? '建议再练' : null,
    distinctDays: sched?.distinctIndependentDays?.length || 0,
    validContexts: sched?.validContexts?.length || 0,
    dueReason,
    isHoldout: Boolean(sched?.isHoldout),
    art,
    voice
   });
  }

  for(const [id, r] of Object.entries(questData?.residents || {})) addEntry('resident', id, r);
  for(const [id, item] of Object.entries(questData?.items || {})) addEntry('item', id, item);
  for(const [id, color] of Object.entries(questData?.colors || {})) addEntry('color', id, color);

  const cards = [...byWord.values()];
  const collectedCount = cards.filter(c => c.collected).length;
  const masteredCount = cards.filter(c => c.tier === 'mastered' || c.tier === 'learned').length;
  const totalStarters = startersVocab?.totalWords || Object.keys(startersVocab?.words || {}).length;
  const themeSummaries = (startersVocab?.themes || []).map(theme => {
   const group = cards.filter(c => c.themes.includes(theme));
   const got = group.filter(c => c.collected).length;
   return {theme, zh: THEME_ZH[theme] || theme, cards: group, collected: got, totalActive: group.length};
  });

  return {cards, collectedCount, masteredCount, activeTotal: cards.length, totalStarters, themeSummaries};
 }

 function renderInto(container, ctx){
  const {state, questData, startersVocab, assessment, voiceKeys, say, sfx, scaffoldOn} = ctx;
  const catalog = buildCatalog(state, questData, startersVocab, assessment, voiceKeys);
  let filter = 'all';

  function paint(){
   container.replaceChildren();
   const banner = document.createElement('div');
   banner.className = 'wb-banner';
   const pct = catalog.activeTotal ? Math.round((catalog.collectedCount / catalog.activeTotal) * 100) : 0;
   banner.innerHTML =
    '<div class="wb-banner-row">' +
     '<div><strong>Starters Sticker Album · 绘本有声集邮册</strong>' +
     '<small lang="zh-CN">已揭封 ' + catalog.collectedCount + ' / ' + catalog.activeTotal + ' 枚邮票贴纸 · 独立听懂/说出 ' + catalog.masteredCount + ' 词（剑桥词表共 ' + catalog.totalStarters + ' 词）</small></div>' +
     '<span class="wb-pct">✦ ' + pct + '%</span>' +
    '</div>';
   container.append(banner);

   const filters = document.createElement('div');
   filters.className = 'wb-filters';
   const pillDefs = [
    {id: 'all', label: 'All · 全部 (' + catalog.activeTotal + ')'},
    {id: 'collected', label: 'Collected · 已揭封 (' + catalog.collectedCount + ')'},
    ...catalog.themeSummaries.filter(t => t.totalActive > 0).map(t => ({
     id: t.theme,
     label: t.zh + ' ' + t.collected + '/' + t.totalActive
    }))
   ];
   for(const p of pillDefs){
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'wb-pill' + (filter === p.id ? ' active' : '');
    btn.textContent = p.label;
    btn.setAttribute('aria-pressed', String(filter === p.id));
    btn.onclick = () => { sfx?.('tap'); filter = p.id; paint(); };
    filters.append(btn);
   }
   container.append(filters);

   const visible = catalog.cards.filter(c => {
    if(filter === 'all') return true;
    if(filter === 'collected') return c.collected;
    return c.themes.includes(filter);
   }).sort((a, b) => Number(b.collected) - Number(a.collected) || a.word.localeCompare(b.word));

   if(!visible.length){
    const empty = document.createElement('p');
    empty.className = 'wb-empty';
    empty.lang = 'zh-CN';
    empty.textContent = '这一分类里的邮票还封在信袋里，开船去送信就能把它们一枚枚揭封！';
    container.append(empty);
   } else {
    const grid = document.createElement('div');
    grid.className = 'wb-grid';
    for(const card of visible){
     const btn = document.createElement('button');
     btn.type = 'button';
     btn.className = 'wb-card wb-' + card.tier;
     btn.dataset.word = card.word;
     btn.disabled = !card.collected;
     btn.setAttribute('aria-label', card.collected ? ('Hear ' + card.word) : ('Locked word ' + card.word));
     const stars = card.tier === 'mastered' ? '★★' : card.tier === 'learned' ? '★' : card.tier === 'seen' ? '●' : '☾';
     const swatch = card.collected && card.pigment ? '<span class="wb-swatch" style="background:' + card.pigment + '" aria-hidden="true"></span>' : '';
     const artCls = 'wb-art ' + (card.art.direct ? 'direct' : (card.art.tint || ''));
     const zh = scaffoldOn && card.collected && card.zhName ? '<small lang="zh-CN">' + card.zhName + '</small>' : '';
     const xday = card.collected && card.crossDayLabel
      ? '<span class="wb-xday wb-xday-' + card.crossDayStatus + '" lang="zh-CN">' + (card.crossDayStatus === 'cross_day_stable' ? '跨日稳' : '再练') + '</span>'
      : '';
     const wordText = card.collected ? card.word : '· · ·';
     btn.innerHTML =
      '<span class="wb-tier" aria-hidden="true">' + stars + '</span>' +
      swatch + xday +
      '<span class="wb-frame"><img class="' + artCls + '" src="' + card.art.src + '" alt=""></span>' +
      '<strong>' + wordText + '</strong>' + zh;
     if(card.collected){
      btn.onclick = () => {
       sfx?.('tap');
       btn.classList.remove('wb-bounce');
       void btn.offsetWidth;
       btn.classList.add('wb-bounce');
       if(card.voice) say?.(card.voice);
      };
     }
     grid.append(btn);
    }
    container.append(grid);
   }

   const upcoming = catalog.themeSummaries.filter(t => t.totalActive === 0);
   if(upcoming.length && filter === 'all'){
    const soon = document.createElement('div');
    soon.className = 'wb-upcoming';
    soon.innerHTML = '<strong lang="zh-CN">即将开放的 Starters 主题邮票：</strong>' +
     upcoming.map(t => '<span>' + t.zh + ' · ' + t.theme + '</span>').join('');
    container.append(soon);
   }
  }
  paint();
 }

 const api = {THEME_ZH, resolveVoiceKey, buildCatalog, renderInto};
 if(typeof module !== 'undefined' && module.exports) module.exports = api;
 global.WordbookView = api;
})(typeof window !== 'undefined' ? window : globalThis);
