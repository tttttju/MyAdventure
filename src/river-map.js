'use strict';
(function(global){
 const CHAPTER_ART = [
  // Season 1 · Moonlight River (Ch1–Ch8)
  {type: 'img', src: 'assets/art/lamp.webp'},
  {type: 'img', src: 'assets/art/yellow-jacket.webp'},
  {type: 'img', src: 'assets/art/giraffe.webp'},
  {type: 'img', src: 'assets/art/two-apple.webp'},
  {type: 'img', src: 'assets/art/green-book.webp'},
  {type: 'img', src: 'assets/art/ball.webp'},
  {type: 'img', src: 'assets/art/red-bus.webp'},
  {type: 'img', src: 'assets/art/red-balloon.webp'},
  // Season 2 · Starlight Archipelago (Ch9–Ch16)
  {type: 'img', src: 'assets/art/one-cake.webp'},
  {type: 'img', src: 'assets/art/clock.webp'},
  {type: 'img', src: 'assets/art/orange-shoe.webp'},
  {type: 'img', src: 'assets/art/blue-ruler.webp'},
  {type: 'img', src: 'assets/art/blue-guitar.webp'},
  {type: 'img', src: 'assets/art/blue-train.webp'},
  {type: 'img', src: 'assets/art/monster.webp'},
  {type: 'img', src: 'assets/art/blue-balloon.webp'}
 ];

 const DEFAULT_SEASONS = [
  {
   id: 'season-1',
   season: 1,
   title: 'Season 1 · Moonlight River',
   zhTitle: '第一季 · 月光河',
   heroTitle: '点亮月光河 · 前往满月生日庆典',
   subtitle: '从河岸灯塔到满月岛生日庆典（Ch 1–8）',
   chapterRange: [1, 8]
  },
  {
   id: 'season-2',
   season: 2,
   title: 'Season 2 · Starlight Archipelago',
   zhTitle: '第二季 · 星光群岛',
   heroTitle: '驶向星光群岛 · 集齐 482 枚 Starters 邮票',
   subtitle: '跨海八座星光群岛：农贸厨房、木屋、画室与 19 位邮友（Ch 9–16）',
   chapterRange: [9, 16]
  }
 ];

 function resolveVocabPlan(explicitPlan){
  if(explicitPlan && explicitPlan.words) return explicitPlan;
  if(global.MoonlightData?.vocabPlan?.words) return global.MoonlightData.vocabPlan;
  if(global.GameState?.DEFAULT_VOCAB_PLAN?.words) return global.GameState.DEFAULT_VOCAB_PLAN;
  if(typeof require === 'function'){
   try { return require('../data/vocab-plan.json'); } catch {}
  }
  return null;
 }

 function emblemHtml(index){
  const spec = CHAPTER_ART[index];
  if(!spec) return '<span class="rm-emblem-glyph">☾</span>';
  if(spec.type === 'img') return '<img class="rm-emblem-img" src="' + spec.src + '" alt="">';
  return '<span class="rm-emblem-svg" aria-hidden="true">' + spec.svg + '</span>';
 }

 function chapterQuestIds(chapter, questData){
  const ids = [];
  const valid = new Set((questData?.quests || []).map(q => q.id));
  for(const ep of chapter.episodes || []){
   if(Array.isArray(ep.segments) && ep.segments.length){
    for(const seg of ep.segments){
     if(seg.questId && valid.has(seg.questId) && !ids.includes(seg.questId)) ids.push(seg.questId);
    }
   } else if(ep.questId && valid.has(ep.questId) && !ids.includes(ep.questId)){
    ids.push(ep.questId);
   }
  }
  const epIds = new Set((chapter.episodes || []).map(ep => ep.id));
  for(const q of questData?.quests || []){
   if(epIds.has(q.episodeId) && !ids.includes(q.id)) ids.push(q.id);
  }
  return ids;
 }

 function chapterPlanStats(order, vocabPlan){
  const stats = {total: 0, L1: 0, L2: 0, L3: 0};
  if(!vocabPlan?.words) return stats;
  for(const entry of Object.values(vocabPlan.words)){
   if(entry.chapter === order){
    stats.total += 1;
    if(entry.tier === 'L1' || entry.tier === 'L2' || entry.tier === 'L3') stats[entry.tier] += 1;
   }
  }
  return stats;
 }

 function summarizeChapters(state, storyData, questData, engine, options = {}){
  const completed = new Set(state?.completedQuests || []);
  const frontierId = engine.frontierQuestId(state, questData);
  const currentId = state?.questId;
  const vocabPlan = resolveVocabPlan(options.vocabPlan);
  const allChapters = (storyData?.chapters || []).map((chapter, index) => {
   const order = chapter.order || (index + 1);
   const season = Number(chapter.season) || (order >= 9 ? 2 : 1);
   const questIds = chapterQuestIds(chapter, questData);
   const quests = questIds.map(id => {
    const q = (questData?.quests || []).find(item => item.id === id);
    return {
     id,
     name: q?.name || id,
     stamp: q?.stamp || null,
     done: completed.has(id),
     current: id === currentId,
     frontier: id === frontierId,
     unlocked: engine.isQuestUnlocked(state, questData, id)
    };
   });
   const doneCount = quests.filter(q => q.done).length;
   const unlockedCount = quests.filter(q => q.unlocked).length;
   const hasPlayable = quests.length > 0;
   const isCurrent = quests.some(q => q.current);
   const isFrontier = quests.some(q => q.frontier);
   const status = !hasPlayable
    ? 'planned'
    : doneCount === quests.length
     ? 'completed'
     : (isCurrent || isFrontier || unlockedCount > 0)
      ? 'active'
      : 'locked';
   return {
    id: chapter.id,
    season,
    order,
    index,
    title: chapter.title,
    zhTitle: chapter.zhTitle,
    themes: chapter.startersThemes || [],
    worldChange: chapter.worldChange || '',
    previousHook: chapter.previousHook || '',
    episodes: (chapter.episodes || []).map(ep => ({
     id: ep.id,
     title: ep.title,
     zhTitle: ep.zhTitle,
     status: ep.status || 'planned',
     mechanic: ep.mechanic || ''
    })),
    plannedWords: chapterPlanStats(order, vocabPlan),
    quests,
    doneCount,
    totalCount: quests.length,
    status,
    isCurrent,
    isFrontier
   };
  });

  const seasonDefs = Array.isArray(storyData?.seasons) && storyData.seasons.length
   ? storyData.seasons
   : DEFAULT_SEASONS;
  const season2Unlocked = typeof engine.isSeason2Unlocked === 'function'
   ? engine.isSeason2Unlocked(state, questData)
   : Boolean(state?.season2Unlocked || completed.has('voyage-24-festival-finale'));

  const seasons = seasonDefs.map(def => {
   const sNum = Number(def.season) || 1;
   const list = allChapters.filter(c => c.season === sNum);
   const totalPlayable = list.reduce((sum, c) => sum + c.totalCount, 0);
   const totalDone = list.reduce((sum, c) => sum + c.doneCount, 0);
   const completedChapters = list.filter(c => c.status === 'completed').length;
   const openChapters = list.filter(c => c.totalCount > 0).length;
   const plannedWordTotal = list.reduce((sum, c) => sum + (c.plannedWords?.total || 0), 0);
   return {
    id: def.id || ('season-' + sNum),
    season: sNum,
    title: def.title || ('Season ' + sNum),
    zhTitle: def.zhTitle || (sNum === 1 ? '第一季 · 月光河' : '第二季 · 星光群岛'),
    heroTitle: def.heroTitle || (sNum === 1 ? '点亮月光河 · 前往满月生日庆典' : '驶向星光群岛 · 集齐 482 枚 Starters 邮票'),
    subtitle: def.subtitle || '',
    chapters: list,
    totalPlayable,
    totalDone,
    completedChapters,
    openChapters,
    plannedWordTotal,
    isCurrent: list.some(c => c.isCurrent),
    unlocked: sNum === 1 ? true : season2Unlocked
   };
  }).filter(s => s.chapters.length > 0);

  const currentChapter = allChapters.find(c => c.isCurrent) || allChapters.find(c => c.isFrontier) || allChapters[0];
  const requestedSeason = options.season;
  const activeSeason = requestedSeason === 1 || requestedSeason === 2
   ? requestedSeason
   : (currentChapter?.season || 1);
  const seasonObj = seasons.find(s => s.season === activeSeason) || seasons[0];
  const chapters = requestedSeason === 'all' ? allChapters : (seasonObj ? seasonObj.chapters : allChapters);

  const totalPlayable = chapters.reduce((sum, c) => sum + c.totalCount, 0);
  const totalDone = chapters.reduce((sum, c) => sum + c.doneCount, 0);
  const completedChapters = chapters.filter(c => c.status === 'completed').length;
  const overallPlayable = allChapters.reduce((sum, c) => sum + c.totalCount, 0);
  const overallDone = allChapters.reduce((sum, c) => sum + c.doneCount, 0);
  const overallCompletedChapters = allChapters.filter(c => c.status === 'completed').length;

  return {
   chapters,
   allChapters,
   seasons,
   activeSeason,
   season2Unlocked,
   totalPlayable,
   totalDone,
   completedChapters,
   overallPlayable,
   overallDone,
   overallCompletedChapters,
   frontierId
  };
 }

 function riverBackdropSvg(season = 1){
  if(season === 2){
   return (
    '<svg class="rm-river-svg rm-sea-svg" viewBox="0 0 800 280" preserveAspectRatio="none" aria-hidden="true">' +
     '<defs>' +
      '<linearGradient id="rmSea" x1="0%" y1="0%" x2="100%" y2="100%">' +
       '<stop offset="0%" stop-color="#3a6b8c" stop-opacity="0.28"/>' +
       '<stop offset="50%" stop-color="#2b5577" stop-opacity="0.34"/>' +
       '<stop offset="100%" stop-color="#1e3c5c" stop-opacity="0.3"/>' +
      '</linearGradient>' +
     '</defs>' +
     '<!-- Soft archipelago atolls -->' +
     '<ellipse cx="120" cy="76" rx="68" ry="26" fill="#d9c69b" opacity="0.22"/>' +
     '<ellipse cx="420" cy="68" rx="82" ry="24" fill="#d2be90" opacity="0.2"/>' +
     '<ellipse cx="690" cy="84" rx="62" ry="24" fill="#cbb687" opacity="0.2"/>' +
     '<ellipse cx="215" cy="212" rx="76" ry="25" fill="#d2be90" opacity="0.2"/>' +
     '<ellipse cx="565" cy="204" rx="84" ry="26" fill="#c7b284" opacity="0.2"/>' +
     '<!-- Starlight Archipelago island-hopping sea lane (Ch 9-12 -> Ch 13-16) -->' +
     '<path d="M 65 78 C 195 44, 385 110, 580 70 C 685 48, 750 86, 742 142 C 734 198, 600 184, 455 208 C 305 232, 178 184, 72 214" fill="none" stroke="url(#rmSea)" stroke-width="34" stroke-linecap="round"/>' +
     '<path d="M 65 78 C 195 44, 385 110, 580 70 C 685 48, 750 86, 742 142 C 734 198, 600 184, 455 208 C 305 232, 178 184, 72 214" fill="none" stroke="#e3bc6e" stroke-width="2" stroke-dasharray="5 9" stroke-linecap="round" opacity="0.82"/>' +
     '<!-- Subtle starlight constellation accents -->' +
     '<g fill="#c99e4b" opacity="0.55">' +
      '<circle cx="290" cy="36" r="2.2"/><circle cx="510" cy="30" r="1.8"/><circle cx="635" cy="144" r="2.1"/>' +
      '<circle cx="152" cy="146" r="1.9"/><circle cx="385" cy="248" r="2.2"/>' +
     '</g>' +
     '<g transform="translate(744 38)" stroke="#7a6845" stroke-width="1.1" fill="none" opacity="0.45">' +
      '<circle cx="0" cy="0" r="16"/>' +
      '<path d="M0 -21 L3 -3 L21 0 L3 3 L0 21 L-3 3 L-21 0 L-3 -3 Z"/>' +
     '</g>' +
    '</svg>'
   );
  }
  return (
   '<svg class="rm-river-svg" viewBox="0 0 800 280" preserveAspectRatio="none" aria-hidden="true">' +
    '<defs>' +
     '<linearGradient id="rmWater" x1="0%" y1="0%" x2="100%" y2="100%">' +
      '<stop offset="0%" stop-color="#6fa79a" stop-opacity="0.34"/>' +
      '<stop offset="50%" stop-color="#4e8a84" stop-opacity="0.42"/>' +
      '<stop offset="100%" stop-color="#2d5f62" stop-opacity="0.36"/>' +
     '</linearGradient>' +
    '</defs>' +
    '<!-- Soft storybook valley contours -->' +
    '<path d="M0 54 Q130 16 265 44 T540 34 T800 48 L800 0 L0 0 Z" fill="#d9c69b" opacity="0.22"/>' +
    '<path d="M0 245 Q170 212 340 240 T660 226 T800 242 L800 280 L0 280 Z" fill="#c7b284" opacity="0.2"/>' +
    '<!-- Winding Moonlight River ribbon (S-bend connecting Ch 1-4 then Ch 5-8) -->' +
    '<path d="M 65 76 C 210 38, 390 112, 575 72 C 675 50, 748 82, 742 138 C 736 196, 610 182, 465 206 C 310 232, 180 182, 75 212" fill="none" stroke="url(#rmWater)" stroke-width="34" stroke-linecap="round"/>' +
    '<path d="M 65 76 C 210 38, 390 112, 575 72 C 675 50, 748 82, 742 138 C 736 196, 610 182, 465 206 C 310 232, 180 182, 75 212" fill="none" stroke="#c89e57" stroke-width="2" stroke-dasharray="6 8" stroke-linecap="round" opacity="0.72"/>' +
    '<!-- Subtle compass rose watermark -->' +
    '<g transform="translate(744 38)" stroke="#9a7d4a" stroke-width="1.1" fill="none" opacity="0.4">' +
     '<circle cx="0" cy="0" r="16"/>' +
     '<path d="M0 -21 L3 -3 L21 0 L3 3 L0 21 L-3 3 L-21 0 L-3 -3 Z"/>' +
    '</g>' +
   '</svg>'
  );
 }

 function render(ctx){
  const {state, storyData, questData, engine, vocabPlan, show, sfx, onSelectQuest, closeDialog} = ctx;
  const full = summarizeChapters(state, storyData, questData, engine, {vocabPlan});
  let selectedSeason = full.activeSeason || 1;
  const pickDefaultChapter = seasonNum => {
   const s = full.seasons.find(item => item.season === seasonNum) || full.seasons[0];
   if(!s) return null;
   return (s.chapters.find(c => c.isCurrent) || s.chapters.find(c => c.isFrontier) || s.chapters.find(c => c.status === 'active') || s.chapters[0])?.id || null;
  };
  let selectedId = pickDefaultChapter(selectedSeason);

  show('Moonlight River · 月光河航线图', '');
  const body = ctx.dialogBody;
  body.classList.add('river-map-body');

  function paint(){
   body.replaceChildren();
   const seasonData = full.seasons.find(s => s.season === selectedSeason) || full.seasons[0];
   const chapters = seasonData ? seasonData.chapters : full.chapters;
   const pct = seasonData?.totalPlayable ? Math.round((seasonData.totalDone / seasonData.totalPlayable) * 100) : 0;

   const openChapters = seasonData?.openChapters || 0;
   const openText = openChapters === 0
    ? '8 座星光群岛航图已绘就，航程陆续开放中'
    : openChapters >= chapters.length
     ? '全 ' + openChapters + ' 章已开放，点击任意已解锁站点自由重游'
     : '已开放前 ' + openChapters + ' 章，点击任意已解锁站点自由重游';

   const hero = document.createElement('div');
   hero.className = 'rm-hero rm-hero-s' + selectedSeason;
   const heroSub = seasonData.totalPlayable > 0
    ? '已点亮 ' + seasonData.totalDone + ' / ' + seasonData.totalPlayable + ' 趟航程 · ' + openText
    : '规划 ' + seasonData.plannedWordTotal + ' 词 · ' + openText;
   const badgeText = seasonData.totalPlayable > 0 ? ('☾ ' + pct + '%') : '✦ Ch 9–16';
   hero.innerHTML =
    '<div class="rm-hero-top">' +
     '<div><strong lang="zh-CN">' + seasonData.heroTitle + '</strong>' +
     '<small lang="zh-CN">' + heroSub + '</small></div>' +
     '<span class="rm-moon-badge" aria-hidden="true">' + badgeText + '</span>' +
    '</div>';

   if(full.seasons.length > 1){
    const tabs = document.createElement('div');
    tabs.className = 'rm-season-tabs';
    tabs.setAttribute('role', 'tablist');
    tabs.setAttribute('aria-label', '选择航线季');
    for(const s of full.seasons){
     const tab = document.createElement('button');
     tab.type = 'button';
     tab.role = 'tab';
     tab.className = 'rm-season-tab' + (s.season === selectedSeason ? ' active' : '');
     tab.dataset.season = String(s.season);
     tab.setAttribute('aria-selected', String(s.season === selectedSeason));
     const countLabel = s.totalPlayable > 0
      ? (s.completedChapters + '/' + s.chapters.length + ' 章')
      : (s.unlocked ? '已启航预告' : '筹备中');
     const shortTitle = s.season === 1 ? '第一季 · 月光河' : '第二季 · 星光群岛';
     tab.innerHTML =
      '<span lang="zh-CN">' + shortTitle + '</span>' +
      '<em lang="zh-CN">' + countLabel + '</em>';
     tab.onclick = () => {
      if(selectedSeason === s.season) return;
      sfx?.('tap');
      selectedSeason = s.season;
      selectedId = pickDefaultChapter(selectedSeason);
      paint();
     };
     tabs.append(tab);
    }
    hero.append(tabs);
   }

   if(seasonData.totalPlayable > 0){
    const track = document.createElement('div');
    track.className = 'rm-progress-track';
    track.setAttribute('role', 'progressbar');
    track.setAttribute('aria-valuenow', String(pct));
    track.setAttribute('aria-valuemin', '0');
    track.setAttribute('aria-valuemax', '100');
    track.innerHTML = '<div class="rm-progress-fill" style="width:' + Math.max(4, pct) + '%"></div>';
    hero.append(track);
   }

   if(state.revisitReturnQuest && state.revisitReturnQuest !== state.questId){
    const frontier = (questData.quests || []).find(q => q.id === state.revisitReturnQuest);
    const backBtn = document.createElement('button');
    backBtn.type = 'button';
    backBtn.className = 'action primary rm-return-btn';
    backBtn.innerHTML = '<span class="action-label">Back to current trip <small class="action-zh" lang="zh-CN">回到主线（' + (frontier?.name || '继续冒险') + '）</small></span>';
    backBtn.onclick = () => {
     sfx?.('sail');
     closeDialog?.();
     onSelectQuest?.(state.revisitReturnQuest);
    };
    hero.append(backBtn);
   }
   body.append(hero);

   const scrollStage = document.createElement('div');
   scrollStage.className = 'rm-scroll-stage rm-season-' + selectedSeason;
   scrollStage.innerHTML = riverBackdropSvg(selectedSeason);

   const grid = document.createElement('div');
   grid.className = 'rm-river-grid';
   grid.setAttribute('role', 'list');
   for(const ch of chapters){
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'rm-chapter rm-' + ch.status + (ch.id === selectedId ? ' selected' : '');
    card.dataset.chapter = ch.id;
    card.dataset.season = String(ch.season);
    card.setAttribute('aria-pressed', String(ch.id === selectedId));
    const badge = ch.status === 'completed'
     ? '<span class="rm-state done">✦ ' + ch.doneCount + '/' + ch.totalCount + '</span>'
     : ch.status === 'active'
      ? '<span class="rm-state active">☾ ' + ch.doneCount + '/' + ch.totalCount + '</span>'
      : ch.status === 'locked'
       ? '<span class="rm-state locked" lang="zh-CN">待解锁</span>'
       : '<span class="rm-state planned" lang="zh-CN">' + (ch.plannedWords?.total ? (ch.plannedWords.total + ' 词 · 待启航') : '即将启航') + '</span>';
    const boatMark = ch.isCurrent ? '<img class="rm-boat-pin" src="assets/art/tangtang.webp" alt="">' : '';
    card.innerHTML =
     '<span class="rm-num">Ch ' + ch.order + '</span>' +
     '<span class="rm-medallion">' + emblemHtml(ch.index) + '</span>' +
     '<span class="rm-meta"><strong>' + ch.zhTitle + '</strong><em>' + ch.title + '</em></span>' +
     boatMark + badge;
    card.onclick = () => {
     sfx?.('tap');
     selectedId = ch.id;
     paint();
     const nextDetail = body.querySelector('.rm-detail');
     if(nextDetail && typeof nextDetail.scrollIntoView === 'function'){
      const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
      nextDetail.scrollIntoView({block: 'nearest', behavior: reduced ? 'auto' : 'smooth'});
     }
    };
    grid.append(card);
   }
   scrollStage.append(grid);
   body.append(scrollStage);

   const detail = document.createElement('div');
   detail.className = 'rm-detail';
   const chosen = chapters.find(c => c.id === selectedId) || chapters[0];
   if(chosen){
    const themes = chosen.themes.length ? '<div class="rm-themes">' + chosen.themes.map(t => '<span>' + t + '</span>').join('') + '</div>' : '';
    detail.innerHTML =
     '<div class="rm-detail-head">' +
      '<span class="rm-detail-emblem">' + emblemHtml(chosen.index) + '</span>' +
      '<div><h3>第 ' + chosen.order + ' 章 · ' + chosen.zhTitle + '</h3><small>' + chosen.title + '</small></div>' +
     '</div>' +
     themes;
    if(chosen.status === 'planned'){
     const p = document.createElement('p');
     p.className = 'rm-teaser';
     p.lang = 'zh-CN';
     p.textContent = '第二季「星光群岛」航线已规划完毕，航程正在施工中。剧情预告：' + (chosen.previousHook || chosen.worldChange);
     detail.append(p);
     if(chosen.plannedWords?.total){
      const meta = document.createElement('p');
      meta.className = 'rm-plan-meta';
      meta.lang = 'zh-CN';
      const epNames = (chosen.episodes || []).map(ep => ep.zhTitle).filter(Boolean).join(' / ');
      meta.textContent = '本岛目标：' + chosen.plannedWords.total + ' 词（L1 听辨 ' + chosen.plannedWords.L1 + ' · L2 交际 ' + chosen.plannedWords.L2 + ' · L3 映射 ' + chosen.plannedWords.L3 + '）' + (epNames ? ' · 航节：' + epNames : '');
      detail.append(meta);
     }
    } else if(chosen.status === 'locked'){
     const p = document.createElement('p');
     p.className = 'rm-teaser';
     p.lang = 'zh-CN';
     p.textContent = chosen.season === 2 && !full.season2Unlocked
      ? '点亮第一季满月庆典灯塔（或由家长在家长面板提前开启第二季），即可扬帆驶向「' + chosen.zhTitle + '」。'
      : '先点亮前面的航程灯塔，就能顺着月光河驶向「' + chosen.zhTitle + '」。';
     detail.append(p);
    } else {
     const list = document.createElement('div');
     list.className = 'rm-voyages';
     for(const q of chosen.quests){
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'rm-voyage' + (q.current ? ' is-current' : '') + (q.done ? ' is-done' : '');
      btn.disabled = !q.unlocked;
      btn.dataset.quest = q.id;
      const tag = q.current ? '当前所在' : q.done ? '✦ 已点亮 · 点击重游' : q.unlocked ? '开船前往 →' : '未解锁';
      const stamp = q.stamp ? '<span class="rm-stamp-chip">★ ' + q.stamp + '</span>' : '';
      btn.innerHTML =
       '<span class="rm-voyage-name"><strong>' + q.name + '</strong>' + stamp + '</span>' +
       '<span class="rm-voyage-tag" lang="zh-CN">' + tag + '</span>';
      btn.onclick = () => {
       if(!q.unlocked) return;
       sfx?.('sail');
       closeDialog?.();
       onSelectQuest?.(q.id);
      };
      list.append(btn);
     }
     detail.append(list);
    }
   }
   body.append(detail);
  }
  paint();
 }

 const api = {CHAPTER_ART, chapterQuestIds, summarizeChapters, render};
 if(typeof module !== 'undefined' && module.exports) module.exports = api;
 global.RiverMapView = api;
})(typeof window !== 'undefined' ? window : globalThis);
