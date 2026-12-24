'use strict';
(function(global){
 const CHAPTER_ART = [
  {type: 'img', src: 'assets/art/lamp.webp'},
  {type: 'img', src: 'assets/art/yellow-jacket.webp'},
  {type: 'img', src: 'assets/art/giraffe.webp'},
  {type: 'img', src: 'assets/art/two-apple.webp'},
  {
   type: 'svg',
   svg: '<svg viewBox="0 0 36 36" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M8 27 11 18 24 5l5 5-13 13-8 4Z"/><path d="M21 8l5 5"/><path d="M7 30h22"/></svg>'
  },
  {
   type: 'svg',
   svg: '<svg viewBox="0 0 36 36" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 25c3-2 6-2 9 0s6 2 9 0 4-2 6 0"/><path d="M10 21a8 8 0 1 1 16 0"/><path d="M18 7v3m-8 3 2 2m14-2-2 2"/></svg>'
  },
  {
   type: 'svg',
   svg: '<svg viewBox="0 0 36 36" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="11" width="24" height="14" rx="4"/><path d="M6 18h24M12 11v7m12-7v7"/><circle cx="12" cy="26" r="2.5"/><circle cx="24" cy="26" r="2.5"/></svg>'
  },
  {
   type: 'svg',
   svg: '<svg viewBox="0 0 36 36" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6c2 3 2 5 0 7-2-2-2-4 0-7Z"/><path d="M11 16h14l2 12H9l2-12Z"/><path d="M9 21c3 2 6 2 9 0s6-2 9 0"/><path d="M7 28h22"/></svg>'
  }
 ];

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

 function summarizeChapters(state, storyData, questData, engine){
  const completed = new Set(state?.completedQuests || []);
  const frontierId = engine.frontierQuestId(state, questData);
  const currentId = state?.questId;
  const chapters = (storyData?.chapters || []).map((chapter, index) => {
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
    order: chapter.order || (index + 1),
    index,
    title: chapter.title,
    zhTitle: chapter.zhTitle,
    themes: chapter.startersThemes || [],
    worldChange: chapter.worldChange || '',
    previousHook: chapter.previousHook || '',
    quests,
    doneCount,
    totalCount: quests.length,
    status,
    isCurrent,
    isFrontier
   };
  });
  const totalPlayable = chapters.reduce((sum, c) => sum + c.totalCount, 0);
  const totalDone = chapters.reduce((sum, c) => sum + c.doneCount, 0);
  const completedChapters = chapters.filter(c => c.status === 'completed').length;
  return {chapters, totalPlayable, totalDone, completedChapters, frontierId};
 }

 function riverBackdropSvg(){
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
  const {state, storyData, questData, engine, show, sfx, onSelectQuest, closeDialog} = ctx;
  const info = summarizeChapters(state, storyData, questData, engine);
  const activeChapter = info.chapters.find(c => c.isCurrent) || info.chapters.find(c => c.isFrontier) || info.chapters[0];
  let selectedId = activeChapter?.id || null;

  show('Moonlight River · 月光河航线图', '');
  const body = ctx.dialogBody;
  body.classList.add('river-map-body');

  function paint(){
   body.replaceChildren();
   const pct = info.totalPlayable ? Math.round((info.totalDone / info.totalPlayable) * 100) : 0;

   const hero = document.createElement('div');
   hero.className = 'rm-hero';
   hero.innerHTML =
    '<div class="rm-hero-top">' +
     '<div><strong lang="zh-CN">点亮月光河 · 前往满月生日庆典</strong>' +
     '<small lang="zh-CN">已点亮 ' + info.totalDone + ' / ' + info.totalPlayable + ' 趟航程 · 已开放前 4 章，点击任意已解锁站点自由重游</small></div>' +
     '<span class="rm-moon-badge" aria-hidden="true">☾ ' + pct + '%</span>' +
    '</div>' +
    '<div class="rm-progress-track" role="progressbar" aria-valuenow="' + pct + '" aria-valuemin="0" aria-valuemax="100">' +
     '<div class="rm-progress-fill" style="width:' + Math.max(4, pct) + '%"></div>' +
    '</div>';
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
   scrollStage.className = 'rm-scroll-stage';
   scrollStage.innerHTML = riverBackdropSvg();

   const grid = document.createElement('div');
   grid.className = 'rm-river-grid';
   grid.setAttribute('role', 'list');
   for(const ch of info.chapters){
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'rm-chapter rm-' + ch.status + (ch.id === selectedId ? ' selected' : '');
    card.dataset.chapter = ch.id;
    card.setAttribute('aria-pressed', String(ch.id === selectedId));
    const badge = ch.status === 'completed'
     ? '<span class="rm-state done">✦ ' + ch.doneCount + '/' + ch.totalCount + '</span>'
     : ch.status === 'active'
      ? '<span class="rm-state active">☾ ' + ch.doneCount + '/' + ch.totalCount + '</span>'
      : ch.status === 'locked'
       ? '<span class="rm-state locked" lang="zh-CN">待解锁</span>'
       : '<span class="rm-state planned" lang="zh-CN">即将启航</span>';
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
    };
    grid.append(card);
   }
   scrollStage.append(grid);
   body.append(scrollStage);

   const detail = document.createElement('div');
   detail.className = 'rm-detail';
   const chosen = info.chapters.find(c => c.id === selectedId) || info.chapters[0];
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
     p.textContent = '这一段月光河正在筹备中，敬请期待。预告：' + (chosen.previousHook || chosen.worldChange);
     detail.append(p);
    } else if(chosen.status === 'locked'){
     const p = document.createElement('p');
     p.className = 'rm-teaser';
     p.lang = 'zh-CN';
     p.textContent = '先点亮前面的航程灯塔，就能顺着月光河驶向「' + chosen.zhTitle + '」。';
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

 const api = {chapterQuestIds, summarizeChapters, render};
 if(typeof module !== 'undefined' && module.exports) module.exports = api;
 global.RiverMapView = api;
})(typeof window !== 'undefined' ? window : globalThis);
