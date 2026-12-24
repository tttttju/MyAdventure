'use strict';
(function(global){
 const CHAPTER_ICONS = ['🏮', '🧥', '🦒', '🍎', '✏️', '🏖️', '🚌', '🎂'];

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
  // Also include quests whose episodeId matches any episode in this chapter (e.g., voyage-15-fruit).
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
    icon: CHAPTER_ICONS[index] || '🌙',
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

 function render(ctx){
  const {state, storyData, questData, engine, show, sfx, onSelectQuest, closeDialog} = ctx;
  const info = summarizeChapters(state, storyData, questData, engine);
  const activeChapter = info.chapters.find(c => c.isCurrent) || info.chapters.find(c => c.isFrontier) || info.chapters[0];
  let selectedId = activeChapter?.id || null;

  show('River Map · 月光河航线', '');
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
     '<small lang="zh-CN">已点亮 ' + info.totalDone + ' / ' + info.totalPlayable + ' 趟航程（已开放 4/8 章）</small></div>' +
     '<span class="rm-moon-badge" aria-hidden="true">🌙 ' + pct + '%</span>' +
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
     ? '<span class="rm-state done">✓ ' + ch.doneCount + '/' + ch.totalCount + '</span>'
     : ch.status === 'active'
      ? '<span class="rm-state active">⛵ ' + ch.doneCount + '/' + ch.totalCount + '</span>'
      : ch.status === 'locked'
       ? '<span class="rm-state locked" lang="zh-CN">🔒 待解锁</span>'
       : '<span class="rm-state planned" lang="zh-CN">✨ 即将启航</span>';
    const boatMark = ch.isCurrent ? '<img class="rm-boat-pin" src="assets/art/tangtang.webp" alt="">' : '';
    card.innerHTML =
     '<span class="rm-num">Ch ' + ch.order + '</span>' +
     '<span class="rm-emblem" aria-hidden="true">' + ch.icon + '</span>' +
     '<span class="rm-meta"><strong>' + ch.zhTitle + '</strong><em>' + ch.title + '</em></span>' +
     boatMark + badge;
    card.onclick = () => {
     sfx?.('tap');
     selectedId = ch.id;
     paint();
    };
    grid.append(card);
   }
   body.append(grid);

   const detail = document.createElement('div');
   detail.className = 'rm-detail';
   const chosen = info.chapters.find(c => c.id === selectedId) || info.chapters[0];
   if(chosen){
    const themes = chosen.themes.length ? '<div class="rm-themes">' + chosen.themes.map(t => '<span>' + t + '</span>').join('') + '</div>' : '';
    detail.innerHTML =
     '<div class="rm-detail-head"><h3>' + chosen.icon + ' 第 ' + chosen.order + ' 章 · ' + chosen.zhTitle + '</h3><small>' + chosen.title + '</small></div>' +
     themes;
    if(chosen.status === 'planned'){
     const p = document.createElement('p');
     p.className = 'rm-teaser';
     p.lang = 'zh-CN';
     p.textContent = '这一段月光河正在筹备中，敬请期待！预告：' + (chosen.previousHook || chosen.worldChange);
     detail.append(p);
    } else if(chosen.status === 'locked'){
     const p = document.createElement('p');
     p.className = 'rm-teaser';
     p.lang = 'zh-CN';
     p.textContent = '先完成前面的航程，就能点亮通往「' + chosen.zhTitle + '」的河道啦！';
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
      const tag = q.current ? '当前所在' : q.done ? '✓ 已完成 · 点击重游' : q.unlocked ? '⛵ 开船前往' : '🔒 未解锁';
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
