'use strict';
// 482-word Cambridge Pre A1 Starters 3-tier coverage gate (L1 / L2 / L3).
// Verifies 100% planned assignment in data/vocab-plan.json and computes honest
// live verified coverage directly from quests.json + voice-manifest.json.
const fs = require('node:fs');
const path = require('node:path');

const VALID_TIERS = new Set(['L1', 'L2', 'L3']);
const VALID_ENGINES = new Set([
 'all_residents',
 'combo_delivery',
 'multi_basket',
 'scene_search',
 'who_whose_mail',
 'near_far_desk',
 'dialogue_reply',
 'immersion_alias'
]);

function escapeRegex(s){
 return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function normalizeApostrophe(s){
 return String(s || '').toLowerCase().replace(/[’‘]/g, "'");
}

function extractLiveQuestLexicon(quests){
 const l1Active = new Set();
 const l2Active = new Set();
 const searchLandmarks = new Set();

 for(const group of [quests.residents || {}, quests.items || {}, quests.colors || {}]){
  for(const [id, entry] of Object.entries(group)){
   if(!entry?.inStarters) continue;
   l1Active.add(String(entry.vocabWord || id).toLowerCase());
  }
 }
 for(const lt of quests.learningTargets || []){
  const bw = String(lt.baseWord || lt.word || '').toLowerCase();
  if(!bw) continue;
  if(lt.tier === 'L2') l2Active.add(bw);
  else l1Active.add(bw);
 }
 // Active contrasted landmarks in preposition_search (e.g., under-table / on-table / in-box / next-to-box)
 for(const q of quests.quests || []){
  if(q.mode === 'preposition_search'){
   const spotLandmarks = new Set();
   for(const r of [...(q.rounds || []), ...(q.variants || [])]){
    for(const p of r.placements || []){
     const sid = String(p.spotId || '').toLowerCase();
     const m = sid.match(/(?:^|-)(table|box|sofa|bed|chair|armchair|bookcase|cupboard|desk|board|bath|mirror|rug|mat|door|window|wall|floor|tree)$/);
     if(m) spotLandmarks.add(m[1]);
    }
   }
   // Only count landmarks when >=2 distinct landmarks are contrasted in the quest.
   if(spotLandmarks.size >= 2){
    for(const lm of spotLandmarks){
     searchLandmarks.add(lm);
     l1Active.add(lm);
    }
   }
  }
  // Future Season 2 L2 engines (who_whose_mail, near_far_desk, dialogue_reply)
  if(['who_whose_mail', 'near_far_desk', 'dialogue_reply'].includes(q.mode)){
   for(const w of q.targetWords || []) l2Active.add(String(w).toLowerCase());
  }
 }
 return {l1Active, l2Active, searchLandmarks};
}

function buildVoiceWordMatcher(voices, {includePending = false} = {}){
 const lines = (voices.lines || []).filter(l => (includePending || !l.pending) && !String(l.key || '').startsWith('zh-') && l.text);
 const corpus = [];
 for(const l of lines){
  corpus.push(normalizeApostrophe(l.text));
  if(l.textByAccent && typeof l.textByAccent === 'object'){
   for(const altText of Object.values(l.textByAccent)){
    if(altText) corpus.push(normalizeApostrophe(altText));
   }
  }
 }
 return function countHits(term){
  const clean = normalizeApostrophe(term).replace(/\s+poss$/, '').trim();
  if(!clean) return 0;
  const re = new RegExp('\\b' + escapeRegex(clean) + '\\b');
  let hits = 0;
  for(const text of corpus) if(re.test(text)) hits += 1;
  return hits;
 };
}

function evaluateCoverage({vocab, quests, voices, plan}){
 const errors = [];
 const vocabKeys = Object.keys(vocab.words || {});
 const vocabSet = new Set(vocabKeys);
 const planWords = plan?.words || {};
 const planKeys = Object.keys(planWords);

 // 1. Structural completeness: exact 482 / 482 bijection with data/starters-vocab.json
 for(const k of vocabKeys){
  if(!Object.prototype.hasOwnProperty.call(planWords, k)){
   errors.push('vocab-plan missing Starters word: ' + k);
  }
 }
 for(const k of planKeys){
  if(!vocabSet.has(k)){
   errors.push('vocab-plan contains non-Starters word: ' + k);
  }
 }

 // 2. Validate every entry
 for(const [word, entry] of Object.entries(planWords)){
  if(!VALID_TIERS.has(entry.tier)) errors.push(`vocab-plan invalid tier for "${word}": ${entry.tier}`);
  if(![1, 2].includes(entry.season)) errors.push(`vocab-plan invalid season for "${word}": ${entry.season}`);
  if(!Number.isInteger(entry.chapter) || entry.chapter < 1 || entry.chapter > 16){
   errors.push(`vocab-plan invalid chapter for "${word}": ${entry.chapter}`);
  }
  if(entry.season === 1 && entry.chapter > 8) errors.push(`vocab-plan season 1 chapter > 8 for "${word}"`);
  if(entry.season === 2 && entry.chapter < 9) errors.push(`vocab-plan season 2 chapter < 9 for "${word}"`);
  if(!VALID_ENGINES.has(entry.engine)) errors.push(`vocab-plan invalid engine for "${word}": ${entry.engine}`);
  if(!entry.category || typeof entry.category !== 'string') errors.push(`vocab-plan missing category for "${word}"`);
  if(entry.aliasOf){
   if(!vocabSet.has(entry.aliasOf)) errors.push(`vocab-plan aliasOf unknown word for "${word}": ${entry.aliasOf}`);
   if(entry.aliasOf === word) errors.push(`vocab-plan self aliasOf for "${word}"`);
   if(planWords[entry.aliasOf]?.aliasOf) errors.push(`vocab-plan chained aliasOf for "${word}" -> "${entry.aliasOf}"`);
  }
 }

 // 3. Compute honest live coverage + scripted (playable with pending TTS) coverage & dual-accent audit
 const {l1Active, l2Active, searchLandmarks} = extractLiveQuestLexicon(quests);
 const countVoiceHits = buildVoiceWordMatcher(voices, {includePending: false});
 const countScriptedVoiceHits = buildVoiceWordMatcher(voices, {includePending: true});

 const liveSet = new Set();
 const scriptedSet = new Set();
 const dualAccentAudit = [];
 const byTier = {
  L1: {planned: 0, live: 0, scripted: 0},
  L2: {planned: 0, live: 0, scripted: 0},
  L3: {planned: 0, live: 0, scripted: 0}
 };
 const byChapter = {};
 const byEngine = {};

 function candidateForms(word, entry){
  const forms = new Set([word.toLowerCase()]);
  if(word.includes('/')) word.toLowerCase().split('/').forEach(p => forms.add(p.trim()));
  if(word.endsWith(' poss')) forms.add(word.toLowerCase().replace(/\s+poss$/, '').trim());
  for(const a of entry.aliases || []) forms.add(String(a).toLowerCase());
  return [...forms];
 }

 // First pass: L1 and L2 non-alias entries
 for(const [word, entry] of Object.entries(planWords)){
  if(!vocabSet.has(word)) continue;
  const forms = candidateForms(word, entry);
  let isLive = false;
  if(entry.tier === 'L1'){
   isLive = forms.some(f => l1Active.has(f));
  } else if(entry.tier === 'L2'){
   isLive = forms.some(f => l2Active.has(f) || l1Active.has(f));
  }
  if(isLive){
   liveSet.add(word);
   scriptedSet.add(word);
  }
 }

 // Second pass: L3 (alias links + verified English spoken immersion & scripted/dual-accent audit)
 for(const [word, entry] of Object.entries(planWords)){
  if(!vocabSet.has(word) || entry.tier !== 'L3') continue;
  const forms = candidateForms(word, entry);
  let isLive = false;
  let isScripted = false;
  if(entry.aliasOf){
   const canonicalLive = liveSet.has(entry.aliasOf);
   if(entry.dualAccent){
    // US/UK dual-accent pair only counts live once the secondary form itself is voiced in non-pending audio.
    const recordedHits = forms.reduce((sum, f) => sum + countVoiceHits(f), 0);
    const scriptedHits = forms.reduce((sum, f) => sum + countScriptedVoiceHits(f), 0);
    isLive = canonicalLive && recordedHits > 0;
    isScripted = canonicalLive && scriptedHits > 0;
    dualAccentAudit.push({
     word,
     aliasOf: entry.aliasOf,
     chapter: entry.chapter,
     canonicalLive,
     scriptedHits,
     recordedHits,
     live: isLive,
     scripted: isScripted
    });
   } else {
    isLive = canonicalLive;
    isScripted = canonicalLive;
   }
  } else {
   isLive = forms.some(f => countVoiceHits(f) > 0);
   isScripted = forms.some(f => countScriptedVoiceHits(f) > 0);
  }
  if(isLive) liveSet.add(word);
  if(isScripted) scriptedSet.add(word);
 }

 // Aggregate stats
 for(const [word, entry] of Object.entries(planWords)){
  if(!vocabSet.has(word)) continue;
  const live = liveSet.has(word);
  const scripted = scriptedSet.has(word);
  if(byTier[entry.tier]){
   byTier[entry.tier].planned += 1;
   if(live) byTier[entry.tier].live += 1;
   if(scripted) byTier[entry.tier].scripted += 1;
  }
  const chKey = 'Ch' + entry.chapter;
  if(!byChapter[chKey]) byChapter[chKey] = {chapter: entry.chapter, season: entry.season, planned: 0, live: 0, scripted: 0};
  byChapter[chKey].planned += 1;
  if(live) byChapter[chKey].live += 1;
  if(scripted) byChapter[chKey].scripted += 1;

  if(!byEngine[entry.engine]) byEngine[entry.engine] = {planned: 0, live: 0, scripted: 0};
  byEngine[entry.engine].planned += 1;
  if(live) byEngine[entry.engine].live += 1;
  if(scripted) byEngine[entry.engine].scripted += 1;
 }

 // Enforce Season 1 minimum baseline integrity: every Season 1 L1 entry must actually be live!
 for(const [word, entry] of Object.entries(planWords)){
  if(entry.season === 1 && entry.tier === 'L1' && !liveSet.has(word)){
   errors.push(`Season 1 L1 word not live in quests.json: "${word}"`);
  }
 }

 const pendingAudioL3 = Object.keys(planWords)
  .filter(w => vocabSet.has(w) && !liveSet.has(w) && scriptedSet.has(w))
  .sort();

 return {
  ok: errors.length === 0,
  errors,
  totalStarters: vocabKeys.length,
  plannedTotal: planKeys.filter(k => vocabSet.has(k)).length,
  liveTotal: liveSet.size,
  livePercent: vocabKeys.length ? Number(((liveSet.size / vocabKeys.length) * 100).toFixed(1)) : 0,
  scriptedTotal: scriptedSet.size,
  scriptedPercent: vocabKeys.length ? Number(((scriptedSet.size / vocabKeys.length) * 100).toFixed(1)) : 0,
  pendingAudioL3,
  dualAccentAudit,
  byTier,
  byChapter,
  byEngine,
  searchLandmarks: [...searchLandmarks].sort(),
  liveWords: [...liveSet].sort(),
  scriptedWords: [...scriptedSet].sort()
 };
}

function loadDefaultInputs(root = path.resolve(__dirname, '..')){
 return {
  vocab: JSON.parse(fs.readFileSync(path.join(root, 'data/starters-vocab.json'), 'utf8')),
  quests: JSON.parse(fs.readFileSync(path.join(root, 'data/quests.json'), 'utf8')),
  voices: JSON.parse(fs.readFileSync(path.join(root, 'scripts/voice-manifest.json'), 'utf8')),
  plan: JSON.parse(fs.readFileSync(path.join(root, 'data/vocab-plan.json'), 'utf8'))
 };
}

if(require.main === module){
 const report = evaluateCoverage(loadDefaultInputs());
 if(process.argv.includes('--json')){
  console.log(JSON.stringify(report, null, 2));
 } else {
  const {totalStarters, plannedTotal, liveTotal, livePercent, byTier} = report;
  if(!report.ok){
   console.error('FAIL: vocab-coverage gate failed:\n' + report.errors.join('\n'));
   process.exitCode = 1;
  } else {
   console.log(
    `Vocab coverage OK: planned ${plannedTotal}/${totalStarters} (100%) | ` +
    `scripted ${report.scriptedTotal}/${totalStarters} (${report.scriptedPercent}%) | ` +
    `live ${liveTotal}/${totalStarters} (${livePercent}%) ` +
    `[L1 ${byTier.L1.live}/${byTier.L1.planned}, L2 ${byTier.L2.live}/${byTier.L2.planned}, L3 ${byTier.L3.live}/${byTier.L3.planned}]`
   );
  }
 }
}

module.exports = {evaluateCoverage, loadDefaultInputs, extractLiveQuestLexicon};
