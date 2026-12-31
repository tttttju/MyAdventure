'use strict';
(function(global){
 // Phase 4 · P41: Town Family Mailboxes & Lost-and-Found engine (who_whose_mail).
 // Strictly contrasts personal pronouns (he/she/they/him/her/them/we/us/I/me/you/it),
 // possessive pronouns (my/mine/your/yours/his/her/hers/our/ours/their/theirs/its),
 // and who / whose through multi-person visual information gaps with zero text spoilers.

 const PRONOUNS = {
  i: {id: 'i', en: 'I', zh: '我（主格）', group: 'self', number: 'singular', role: 'subject'},
  me: {id: 'me', en: 'me', zh: '我（宾格）', group: 'self', number: 'singular', role: 'object'},
  my: {id: 'my', en: 'my', zh: '我的', group: 'self', number: 'singular', role: 'poss_det', vocabKey: 'my poss'},
  mine: {id: 'mine', en: 'mine', zh: '我的（东西）', group: 'self', number: 'singular', role: 'poss_pro'},
  you: {id: 'you', en: 'you', zh: '你', group: 'partner', number: 'singular', role: 'subject'},
  your: {id: 'your', en: 'your', zh: '你的', group: 'partner', number: 'singular', role: 'poss_det', vocabKey: 'your poss'},
  yours: {id: 'yours', en: 'yours', zh: '你的（东西）', group: 'partner', number: 'singular', role: 'poss_pro'},
  he: {id: 'he', en: 'he', zh: '他', group: 'boy', number: 'singular', role: 'subject'},
  him: {id: 'him', en: 'him', zh: '他（宾格）', group: 'boy', number: 'singular', role: 'object'},
  his: {id: 'his', en: 'his', zh: '他的', group: 'boy', number: 'singular', role: 'poss', vocabKey: 'his poss'},
  she: {id: 'she', en: 'she', zh: '她', group: 'girl', number: 'singular', role: 'subject'},
  her: {id: 'her', en: 'her', zh: '她 / 她的', group: 'girl', number: 'singular', role: 'object_or_poss', vocabKey: 'her poss'},
  hers: {id: 'hers', en: 'hers', zh: '她的（东西）', group: 'girl', number: 'singular', role: 'poss_pro'},
  it: {id: 'it', en: 'it', zh: '它', group: 'pet', number: 'singular', role: 'subject'},
  its: {id: 'its', en: 'its', zh: '它的', group: 'pet', number: 'singular', role: 'poss_det', vocabKey: 'its poss'},
  we: {id: 'we', en: 'we', zh: '我们', group: 'team', number: 'plural', role: 'subject'},
  us: {id: 'us', en: 'us', zh: '我们（宾格）', group: 'team', number: 'plural', role: 'object'},
  our: {id: 'our', en: 'our', zh: '我们的', group: 'team', number: 'plural', role: 'poss_det', vocabKey: 'our poss'},
  ours: {id: 'ours', en: 'ours', zh: '我们的（东西）', group: 'team', number: 'plural', role: 'poss_pro'},
  they: {id: 'they', en: 'they', zh: '他们', group: 'plural', number: 'plural', role: 'subject'},
  them: {id: 'them', en: 'them', zh: '他们（宾格）', group: 'plural', number: 'plural', role: 'object'},
  their: {id: 'their', en: 'their', zh: '他们的', group: 'plural', number: 'plural', role: 'poss_det', vocabKey: 'their poss'},
  theirs: {id: 'theirs', en: 'theirs', zh: '他们的（东西）', group: 'plural', number: 'plural', role: 'poss_pro'}
 };

 const GROUPS = {
  boy: {id: 'boy', en: 'boy', zh: '男生 (he/him/his)', number: 'singular', gender: 'male', perspective: 'third'},
  girl: {id: 'girl', en: 'girl', zh: '女生 (she/her/hers)', number: 'singular', gender: 'female', perspective: 'third'},
  plural: {id: 'plural', en: 'friends', zh: '小伙伴们 (they/them/theirs)', number: 'plural', gender: 'mixed', perspective: 'third'},
  self: {id: 'self', en: 'me (Postie)', zh: '小小邮差自己 (I/me/mine)', number: 'singular', gender: 'self', perspective: 'first'},
  partner: {id: 'partner', en: 'you (Tangtang)', zh: '搭档糖糖 (you/yours)', number: 'singular', gender: 'partner', perspective: 'second'},
  team: {id: 'team', en: 'us (Postie & Tangtang)', zh: '我们俩一起 (we/us/ours)', number: 'plural', gender: 'team', perspective: 'first_plural'},
  pet: {id: 'pet', en: 'pet', zh: '小动物 (it/its)', number: 'singular', gender: 'neuter', perspective: 'third'}
 };

 const MOODS = {
  happy: {id: 'happy', en: 'happy', zh: '开心的'},
  sad: {id: 'sad', en: 'sad', zh: '难过的'},
  angry: {id: 'angry', en: 'angry', zh: '生气的'},
  funny: {id: 'funny', en: 'funny', zh: '搞笑的'},
  silly: {id: 'silly', en: 'silly', zh: '调皮的'},
  scary: {id: 'scary', en: 'scary', zh: '吓人的'}
 };

 const DEFAULT_PROTOTYPE_MAIL = {
  id: 'who-whose-mail-proto',
  title: 'Town Family Mailboxes & Lost and Found',
  zhTitle: '小镇家庭邮筒与失物招领（P41 原型）',
  rounds: [
   {
    id: 'ww-proto-1-he-him',
    taskKind: 'pronoun_deliver',
    questionWord: 'who',
    pronoun: 'him',
    item: 'hat',
    itemArt: 'assets/art/red-hat.webp',
    targetMailboxId: 'mb-boy-happy',
    promptEn: 'Who wants the red hat? Give it to him! He is happy.',
    promptZh: '谁想要红帽子？送给他（him / he）！他现在很开心！',
    keywordTip: 'who = 谁 · him / he = 他（男生）· happy = 开心的',
    targetWords: ['who', 'him', 'he', 'happy', 'boy'],
    mailboxes: [
     {id: 'mb-boy-happy', group: 'boy', role: 'boy', mood: 'happy', label: 'Ben · him'},
     {id: 'mb-girl-happy', group: 'girl', role: 'girl', mood: 'happy', label: 'Lucy · her'},
     {id: 'mb-boy-sad', group: 'boy', role: 'boy', mood: 'sad', label: 'Tom · him (sad)'},
     {id: 'mb-girl-sad', group: 'girl', role: 'girl', mood: 'sad', label: 'Eva · her (sad)'}
    ]
   },
   {
    id: 'ww-proto-2-whose-hers',
    taskKind: 'whose_lost',
    questionWord: 'whose',
    pronoun: 'hers',
    item: 'bag',
    itemArt: 'assets/art/blue-bag.webp',
    targetMailboxId: 'mb-hers',
    promptEn: 'Whose blue bag is this? It is hers!',
    promptZh: '这个蓝书包是谁的（whose）？是她的（hers）！',
    keywordTip: 'whose = 谁的 · hers = 她的（女生）· his = 他的 · theirs = 他们的',
    targetWords: ['whose', 'hers', 'her poss', 'she', 'girl'],
    mailboxes: [
     {id: 'mb-his', group: 'boy', role: 'boy', mood: 'happy', label: 'his'},
     {id: 'mb-hers', group: 'girl', role: 'girl', mood: 'happy', label: 'hers'},
     {id: 'mb-theirs', group: 'plural', role: 'pair', mood: 'happy', label: 'theirs'},
     {id: 'mb-ours', group: 'team', role: 'team', mood: 'happy', label: 'ours'}
    ]
   },
   {
    id: 'ww-proto-3-they-them',
    taskKind: 'pronoun_deliver',
    questionWord: 'who',
    pronoun: 'them',
    item: 'cake',
    itemArt: 'assets/art/one-cake.webp',
    targetMailboxId: 'mb-pair-happy',
    promptEn: 'They are smiling! Give the cake to them!',
    promptZh: '他们在微笑！把蛋糕送给他们（they / them）！',
    keywordTip: 'they / them = 他们（两位及以上）· smile = 微笑',
    targetWords: ['they', 'them', 'their poss', 'smile'],
    mailboxes: [
     {id: 'mb-one-boy-happy', group: 'boy', role: 'boy', mood: 'happy', label: 'him (happy)'},
     {id: 'mb-one-boy-angry', group: 'boy', role: 'boy', mood: 'angry', label: 'him (angry)'},
     {id: 'mb-pair-happy', group: 'plural', role: 'pair', mood: 'happy', label: 'them (happy)'},
     {id: 'mb-pair-angry', group: 'plural', role: 'pair', mood: 'angry', label: 'them (angry)'}
    ]
   },
   {
    id: 'ww-proto-4-mine-yours-ours',
    taskKind: 'whose_lost',
    questionWord: 'whose',
    pronoun: 'ours',
    item: 'lamp',
    itemArt: 'assets/art/lamp.webp',
    targetMailboxId: 'mb-team-ours',
    promptEn: 'Whose moonlight lamp is this? We share it — it is ours!',
    promptZh: '这盏月光灯是谁的？是我们俩一起用的（we / ours）！',
    keywordTip: 'we = 我们 · ours = 我们的 · mine = 我的 · yours = 你的',
    targetWords: ['whose', 'we', 'us', 'our poss', 'ours'],
    mailboxes: [
     {id: 'mb-self-mine', group: 'self', role: 'self', mood: 'happy', label: 'mine'},
     {id: 'mb-partner-yours', group: 'partner', role: 'partner', mood: 'happy', label: 'yours'},
     {id: 'mb-team-ours', group: 'team', role: 'team', mood: 'happy', label: 'ours'},
     {id: 'mb-other-theirs', group: 'plural', role: 'pair', mood: 'happy', label: 'theirs'}
    ]
   },
   {
    id: 'ww-proto-5-whose-theirs',
    taskKind: 'whose_lost',
    questionWord: 'whose',
    pronoun: 'theirs',
    item: 'ball',
    itemArt: 'assets/art/ball.webp',
    targetMailboxId: 'mb-kids-theirs',
    promptEn: 'Whose ball is this? Look at those two kids — it is theirs!',
    promptZh: '这个球是谁的？看那两个小朋友——是他们的（theirs）！',
    keywordTip: 'whose = 谁的 · theirs = 他们的 · kid = 小朋友',
    targetWords: ['whose', 'theirs', 'their poss', 'they', 'kid'],
    mailboxes: [
     {id: 'mb-his-2', group: 'boy', role: 'boy', mood: 'happy', label: 'his'},
     {id: 'mb-hers-2', group: 'girl', role: 'girl', mood: 'happy', label: 'hers'},
     {id: 'mb-kids-theirs', group: 'plural', role: 'pair', mood: 'happy', label: 'theirs'},
     {id: 'mb-pet-its', group: 'pet', role: 'pet', mood: 'happy', label: 'its'}
    ]
   },
   {
    id: 'ww-proto-6-who-family',
    taskKind: 'who_match',
    questionWord: 'who',
    pronoun: 'she',
    item: 'flower',
    itemArt: 'assets/art/flower.webp',
    targetMailboxId: 'mb-grandma',
    promptEn: 'Who is Grandma? She is happy and wears glasses!',
    promptZh: '哪一位是奶奶（Grandma）？她笑得很开心，还戴着眼镜！',
    keywordTip: 'who = 谁 · grandma = 奶奶 · she = 她 · happy = 开心的',
    targetWords: ['who', 'grandma', 'she', 'happy', 'family'],
    mailboxes: [
     {id: 'mb-grandma', group: 'girl', role: 'grandma', mood: 'happy', glasses: true, label: 'Grandma'},
     {id: 'mb-grandpa', group: 'boy', role: 'grandpa', mood: 'happy', glasses: true, label: 'Grandpa'},
     {id: 'mb-mum', group: 'girl', role: 'woman', mood: 'happy', label: 'Mum'},
     {id: 'mb-dad', group: 'boy', role: 'man', mood: 'happy', label: 'Dad'}
    ]
   }
  ]
 };

 function faceFeaturesSvg(cx, cy, r, mood = 'happy', opts = {}){
  const eyeY = cy - r * 0.12;
  const eyeDx = r * 0.34;
  let brows = '';
  let mouth = '';
  if(mood === 'angry'){
   brows = '<path d="M' + (cx - eyeDx - 5) + ' ' + (eyeY - 8) + ' L' + (cx - eyeDx + 5) + ' ' + (eyeY - 4) +
    ' M' + (cx + eyeDx + 5) + ' ' + (eyeY - 8) + ' L' + (cx + eyeDx - 5) + ' ' + (eyeY - 4) + '" stroke="#5c3624" stroke-width="2.6" stroke-linecap="round"/>';
   mouth = '<path d="M' + (cx - 7) + ' ' + (cy + r * 0.44) + ' Q' + cx + ' ' + (cy + r * 0.24) + ' ' + (cx + 7) + ' ' + (cy + r * 0.44) + '" fill="none" stroke="#8f3a2a" stroke-width="2.6" stroke-linecap="round"/>';
  } else if(mood === 'sad'){
   brows = '<path d="M' + (cx - eyeDx - 5) + ' ' + (eyeY - 4) + ' L' + (cx - eyeDx + 4) + ' ' + (eyeY - 8) +
    ' M' + (cx + eyeDx + 5) + ' ' + (eyeY - 4) + ' L' + (cx + eyeDx - 4) + ' ' + (eyeY - 8) + '" stroke="#6b5140" stroke-width="2.2" stroke-linecap="round"/>';
   mouth = '<path d="M' + (cx - 7) + ' ' + (cy + r * 0.46) + ' Q' + cx + ' ' + (cy + r * 0.28) + ' ' + (cx + 7) + ' ' + (cy + r * 0.46) + '" fill="none" stroke="#5b6d8a" stroke-width="2.4" stroke-linecap="round"/>' +
    '<circle cx="' + (cx + eyeDx + 4) + '" cy="' + (eyeY + 7) + '" r="2.2" fill="#6ab5db"/>';
  } else if(mood === 'funny' || mood === 'silly'){
   mouth = '<path d="M' + (cx - 8) + ' ' + (cy + r * 0.28) + ' Q' + cx + ' ' + (cy + r * 0.54) + ' ' + (cx + 8) + ' ' + (cy + r * 0.28) + '" fill="none" stroke="#9e4332" stroke-width="2.4" stroke-linecap="round"/>' +
    '<ellipse cx="' + (cx + 3) + '" cy="' + (cy + r * 0.46) + '" rx="3.4" ry="4" fill="#e67e88"/>';
  } else if(mood === 'scary'){
   mouth = '<path d="M' + (cx - 8) + ' ' + (cy + r * 0.36) + ' L' + (cx - 4) + ' ' + (cy + r * 0.44) + ' L' + cx + ' ' + (cy + r * 0.34) + ' L' + (cx + 4) + ' ' + (cy + r * 0.44) + ' L' + (cx + 8) + ' ' + (cy + r * 0.36) + '" fill="none" stroke="#4c3d54" stroke-width="2.4" stroke-linecap="round"/>';
  } else {
   mouth = '<path d="M' + (cx - 8) + ' ' + (cy + r * 0.26) + ' Q' + cx + ' ' + (cy + r * 0.54) + ' ' + (cx + 8) + ' ' + (cy + r * 0.26) + '" fill="none" stroke="#9e4332" stroke-width="2.5" stroke-linecap="round"/>';
  }
  const glasses = opts.glasses
   ? '<circle cx="' + (cx - eyeDx) + '" cy="' + eyeY + '" r="6" fill="rgba(255,255,255,0.45)" stroke="#5b4938" stroke-width="1.8"/>' +
     '<circle cx="' + (cx + eyeDx) + '" cy="' + eyeY + '" r="6" fill="rgba(255,255,255,0.45)" stroke="#5b4938" stroke-width="1.8"/>' +
     '<line x1="' + (cx - eyeDx + 6) + '" y1="' + eyeY + '" x2="' + (cx + eyeDx - 6) + '" y2="' + eyeY + '" stroke="#5b4938" stroke-width="1.8"/>'
   : '';
  const nose = opts.bigNose
   ? '<ellipse cx="' + cx + '" cy="' + (cy + r * 0.14) + '" rx="4.5" ry="5.5" fill="#e09a76" stroke="#a66242" stroke-width="1.4"/>'
   : '';
  return brows + glasses +
   '<circle cx="' + (cx - eyeDx) + '" cy="' + eyeY + '" r="2.3" fill="#2e241f"/>' +
   '<circle cx="' + (cx + eyeDx) + '" cy="' + eyeY + '" r="2.3" fill="#2e241f"/>' +
   nose + mouth;
 }

 function singlePersonSvg(cx, cy, role, mood, opts = {}){
  const r = role === 'baby' ? 14 : 18;
  const hairColors = {
   boy: '#6c482c', man: '#4d3624', grandpa: '#d9d8d2',
   girl: '#8a4c28', woman: '#6e3d26', grandma: '#e2dfd8',
   baby: '#b87d42', self: '#4c3424'
  };
  const shirtColors = {
   boy: '#4a88b8', man: '#3c6e5c', grandpa: '#7a6854',
   girl: '#d67486', woman: '#8e629c', grandma: '#c98856',
   baby: '#e8c45e', self: '#2c6c56'
  };
  const hair = opts.hairColor || hairColors[role] || '#6c482c';
  const shirt = opts.shirtColor || shirtColors[role] || '#4a88b8';
  const isFemale = ['girl', 'woman', 'grandma'].includes(role);
  const hairBack = isFemale
   ? '<ellipse cx="' + (cx - r + 2) + '" cy="' + (cy + 3) + '" rx="7" ry="13" fill="' + hair + '"/>' +
     '<ellipse cx="' + (cx + r - 2) + '" cy="' + (cy + 3) + '" rx="7" ry="13" fill="' + hair + '"/>'
   : '';
  const hairTop = role === 'baby'
   ? '<path d="M' + (cx - 5) + ' ' + (cy - r + 2) + ' Q' + cx + ' ' + (cy - r - 8) + ' ' + (cx + 6) + ' ' + (cy - r + 2) + '" fill="none" stroke="' + hair + '" stroke-width="3" stroke-linecap="round"/>'
   : '<path d="M' + (cx - r) + ' ' + (cy - 2) + ' A' + r + ' ' + r + ' 0 0 1 ' + (cx + r) + ' ' + (cy - 2) + ' Q' + cx + ' ' + (cy - r * 0.4) + ' ' + (cx - r) + ' ' + (cy - 2) + ' Z" fill="' + hair + '"/>';
  const cap = role === 'self'
   ? '<path d="M' + (cx - r - 2) + ' ' + (cy - 6) + ' Q' + cx + ' ' + (cy - r - 12) + ' ' + (cx + r + 2) + ' ' + (cy - 6) + ' Z" fill="#1e5645" stroke="#cfa55b" stroke-width="2"/>' +
     '<rect x="' + (cx - r) + '" y="' + (cy - 8) + '" width="' + (r * 2 + 6) + '" height="4" rx="2" fill="#cfa55b"/>'
   : '';
  const bow = role === 'girl'
   ? '<circle cx="' + (cx + r - 4) + '" cy="' + (cy - r + 4) + '" r="4.5" fill="#e6b24c" stroke="#9e6d1c" stroke-width="1.4"/>'
   : '';
  const bun = role === 'grandma'
   ? '<circle cx="' + cx + '" cy="' + (cy - r - 4) + '" r="7" fill="' + hair + '" stroke="#aba59b" stroke-width="1.5"/>'
   : '';
  const mustache = role === 'grandpa'
   ? '<path d="M' + (cx - 8) + ' ' + (cy + 4) + ' Q' + cx + ' ' + (cy + 1) + ' ' + (cx + 8) + ' ' + (cy + 4) + '" fill="none" stroke="#d9d8d2" stroke-width="3.5" stroke-linecap="round"/>'
   : '';
  const body = '<path d="M' + (cx - 20) + ' ' + (cy + r + 24) + ' Q' + cx + ' ' + (cy + r - 2) + ' ' + (cx + 20) + ' ' + (cy + r + 24) + ' Z" fill="' + shirt + '" stroke="rgba(40,30,20,0.28)" stroke-width="2"/>';
  return body + hairBack + bun +
   '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="#f8d8b8" stroke="#b5835a" stroke-width="2"/>' +
   hairTop + cap + bow +
   faceFeaturesSvg(cx, cy, r, mood, opts) +
   mustache;
 }

 function catAvatarSvg(cx, cy, mood = 'happy'){
  return (
   '<polygon points="' + (cx - 14) + ',' + (cy - 10) + ' ' + (cx - 18) + ',' + (cy - 26) + ' ' + (cx - 4) + ',' + (cy - 16) + '" fill="#e8b878" stroke="#9a6c3a" stroke-width="2"/>' +
   '<polygon points="' + (cx + 14) + ',' + (cy - 10) + ' ' + (cx + 18) + ',' + (cy - 26) + ' ' + (cx + 4) + ',' + (cy - 16) + '" fill="#e8b878" stroke="#9a6c3a" stroke-width="2"/>' +
   '<ellipse cx="' + cx + '" cy="' + cy + '" rx="18" ry="16" fill="#f3cfa0" stroke="#9a6c3a" stroke-width="2"/>' +
   '<path d="M' + (cx - 14) + ' ' + (cy + 16) + ' Q' + cx + ' ' + (cy + 34) + ' ' + (cx + 14) + ' ' + (cy + 16) + ' Z" fill="#c95b42"/>' +
   faceFeaturesSvg(cx, cy, 16, mood, {}) +
   '<circle cx="' + cx + '" cy="' + (cy + 2) + '" r="2.2" fill="#c96b6b"/>'
  );
 }

 function portraitSvg(mailbox){
  const role = mailbox?.role || mailbox?.group || 'boy';
  const mood = mailbox?.mood || 'happy';
  let inner = '';
  if(role === 'pair' || mailbox?.group === 'plural'){
   inner = singlePersonSvg(36, 42, 'boy', mood, mailbox) + singlePersonSvg(74, 42, 'girl', mood, mailbox);
  } else if(role === 'team' || mailbox?.group === 'team'){
   inner = singlePersonSvg(36, 42, 'self', mood, mailbox) + catAvatarSvg(76, 44, mood);
  } else if(role === 'partner' || mailbox?.group === 'partner'){
   inner = catAvatarSvg(55, 44, mood);
  } else if(role === 'pet' || mailbox?.group === 'pet'){
   inner = catAvatarSvg(55, 44, mood);
  } else {
   inner = singlePersonSvg(55, 42, role, mood, mailbox);
  }
  return '<svg class="ww-portrait-svg" viewBox="0 0 110 86" aria-hidden="true">' +
   '<rect x="4" y="4" width="102" height="78" rx="16" fill="#fff7e2" stroke="#d4b072" stroke-width="2"/>' +
   inner +
   '</svg>';
 }

 function formatPromptEn(round){
  if(!round) return '';
  if(round.promptEn) return round.promptEn;
  const p = PRONOUNS[round.pronoun];
  const item = round.item || 'letter';
  if(round.taskKind === 'whose_lost'){
   return 'Whose ' + item + ' is this? It is ' + (p?.en || round.pronoun) + '!';
  }
  if(round.taskKind === 'who_match'){
   return 'Who is this letter for? Find the right friend!';
  }
  return 'Give the ' + item + ' to ' + (p?.en || round.pronoun) + '!';
 }

 function formatKeywordTip(round){
  if(!round) return '';
  if(round.keywordTip) return round.keywordTip;
  const parts = [];
  if(round.questionWord === 'whose') parts.push('whose = 谁的');
  else if(round.questionWord === 'who') parts.push('who = 谁');
  const p = PRONOUNS[round.pronoun];
  if(p) parts.push(p.en + ' = ' + p.zh);
  return parts.join(' · ') || '听清人称、归属或表情线索，再点对应的家庭邮筒！';
 }

 function formatPromptHighlightedHtml(round){
  const raw = formatPromptEn(round);
  const kws = Array.isArray(round?.targetWords) ? round.targetWords.slice(0, 4) : [];
  let html = raw;
  for(const kw of kws){
   const clean = String(kw || '').replace(/\s+poss$/, '').trim();
   if(!clean) continue;
   const escaped = clean.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
   html = html.replace(new RegExp('\\b(' + escaped + ')\\b', 'i'), '<mark class="clue-kw">$1</mark>');
  }
  return html;
 }

 function validateRound(round){
  const errors = [];
  if(!round || !round.id) return {valid: false, roundId: round?.id || 'unknown', hasContrasts: false, hasRepeatedFeatureLeak: false, errors: ['missing_round']};
  const boxes = Array.isArray(round.mailboxes) ? round.mailboxes : [];
  if(boxes.length < 2) errors.push('too_few_mailboxes');
  const target = boxes.find(b => b.id === round.targetMailboxId);
  if(!target) errors.push('missing_target_mailbox:' + round.targetMailboxId);
  const seen = new Set();
  for(const b of boxes){
   if(seen.has(b.id)) errors.push('duplicate_mailbox:' + b.id);
   seen.add(b.id);
   if(!GROUPS[b.group]) errors.push('invalid_group:' + b.group);
  }

  let hasContrasts = false;
  let hasRepeatedFeatureLeak = false;
  if(target && boxes.length >= 2){
   const distinctGroups = new Set(boxes.map(b => b.group));
   const distinctMoods = new Set(boxes.map(b => b.mood || 'happy'));
   const distinctRoles = new Set(boxes.map(b => b.role || b.group));
   if(round.taskKind === 'pronoun_deliver' || round.taskKind === 'whose_lost'){
    hasContrasts = distinctGroups.size >= 2;
    if(!hasContrasts) errors.push('missing_pronoun_group_contrast');
    // If both group and mood vary, verify zero repeated-feature leak
    if(distinctGroups.size >= 2 && distinctMoods.size >= 2){
     const countFreq = fn => {
      const m = {};
      for(const b of boxes){ const k = fn(b); m[k] = (m[k] || 0) + 1; }
      return m;
     };
     const fG = countFreq(b => b.group);
     const fM = countFreq(b => b.mood || 'happy');
     const maxG = Math.max(0, ...Object.values(fG));
     const maxM = Math.max(0, ...Object.values(fM));
     if(maxG > 1 && maxM > 1){
      const winners = boxes.filter(b => fG[b.group] === maxG && fM[b.mood || 'happy'] === maxM);
      if(winners.length === 1 && winners[0].id === target.id){
       hasRepeatedFeatureLeak = true;
       errors.push('repeated_feature_leak');
      }
     }
    }
   } else if(round.taskKind === 'who_match'){
    hasContrasts = distinctRoles.size >= 2 || distinctMoods.size >= 2 || distinctGroups.size >= 2;
    if(!hasContrasts) errors.push('missing_who_contrast');
   } else {
    errors.push('unknown_task_kind:' + round.taskKind);
   }
  }

  return {
   valid: errors.length === 0,
   roundId: round.id,
   taskKind: round.taskKind,
   hasContrasts,
   hasRepeatedFeatureLeak,
   promptEn: formatPromptEn(round),
   errors
  };
 }

 function auditMailQuest(quest){
  const rounds = Array.isArray(quest?.rounds) ? quest.rounds : [];
  const reports = rounds.map(r => validateRound(r));
  const errors = reports.flatMap(r => r.errors.map(e => r.roundId + ':' + e));
  return {
   ok: errors.length === 0 && rounds.length > 0,
   validCount: reports.filter(r => r.valid).length,
   totalCount: rounds.length,
   rounds: reports,
   errors
  };
 }

 function createSession(mailConfig = DEFAULT_PROTOTYPE_MAIL, roundIndex = 0, savedRound = null){
  const rounds = mailConfig?.rounds || DEFAULT_PROTOTYPE_MAIL.rounds;
  const idx = Math.max(0, Math.min(Number(roundIndex) || 0, Math.max(0, rounds.length - 1)));
  const round = rounds[idx];
  const saved = savedRound && typeof savedRound === 'object' ? savedRound : null;
  const validation = validateRound(round);
  const restoredStatus = saved?.audioStatus === 'playing'
   ? (saved?.heard ? 'completed' : 'idle')
   : (saved?.audioStatus || 'idle');

  return {
   mailId: mailConfig?.id || 'who-whose-mail',
   roundId: round.id,
   roundIndex: idx,
   round,
   taskKind: round.taskKind,
   voiceKey: round.voiceKey || null,
   hasContrasts: validation.hasContrasts,
   selectedMailboxId: null,
   completed: false,
   plays: Number(saved?.plays) || 0,
   heard: Boolean(saved?.heard),
   audioStatus: restoredStatus,
   audioSource: saved?.audioSource || 'none',
   audioPlayId: saved?.audioPlayId || null,
   activePlayId: null,
   playbackFailed: Boolean(saved?.playbackFailed),
   audioNotice: '',
   slowPlay: Boolean(saved?.slowPlay),
   clueRevealed: Boolean(saved?.clueRevealed),
   textRevealed: Boolean(saved?.textRevealed),
   hintLevel: Number(saved?.hintLevel) || 0,
   misses: Number(saved?.misses) || 0,
   answerShown: Boolean(saved?.answerShown),
   firstAudio: saved?.firstAudio ? {...saved.firstAudio} : null,
   firstAttempt: saved?.firstAttempt ? {...saved.firstAttempt} : null
  };
 }

 function snapshotSession(session){
  if(!session) return null;
  return {
   roundId: session.roundId,
   plays: session.plays || 0,
   heard: Boolean(session.heard),
   audioStatus: session.audioStatus || 'idle',
   audioSource: session.audioSource || 'none',
   audioPlayId: session.audioPlayId || null,
   playbackFailed: Boolean(session.playbackFailed),
   slowPlay: Boolean(session.slowPlay),
   clueRevealed: Boolean(session.clueRevealed),
   textRevealed: Boolean(session.textRevealed),
   hintLevel: session.hintLevel || 0,
   misses: session.misses || 0,
   answerShown: Boolean(session.answerShown),
   firstAudio: session.firstAudio ? {...session.firstAudio} : null,
   firstAttempt: session.firstAttempt ? {...session.firstAttempt} : null
  };
 }

 function freezeMailAudio(session, now = new Date().toISOString()){
  if(!session || session.firstAudio) return session;
  const heard = Boolean(session.heard);
  const status = heard ? 'completed' : (session.audioStatus || 'idle');
  const playbackFailed = !heard && (Boolean(session.playbackFailed) || ['no_engine', 'error', 'timeout'].includes(status));
  return {
   ...session,
   firstAudio: {
    heard,
    playbackFailed,
    status,
    source: session.audioSource || 'none',
    playId: session.audioPlayId || null,
    frozenAt: now
   }
  };
 }

 function selectMailbox(session, mailboxId){
  if(!session || session.completed) return session;
  const box = (session.round.mailboxes || []).find(b => b.id === mailboxId);
  if(!box) return session;
  return {...freezeMailAudio(session), selectedMailboxId: mailboxId};
 }

 function collectWordEvidence(round, exact, selected){
  const target = (round.mailboxes || []).find(b => b.id === round.targetMailboxId);
  const boxes = round.mailboxes || [];
  const contrasted = [];
  const exposure = [];
  const seen = new Set();
  const addC = (w, part, ok) => {
   const key = String(w || '').toLowerCase().trim();
   if(!key || seen.has(key)) return;
   seen.add(key);
   contrasted.push({word: key, part, correct: Boolean(ok), tested: true});
  };
  const addE = (w, part) => {
   const key = String(w || '').toLowerCase().trim();
   if(!key || seen.has(key)) return;
   seen.add(key);
   exposure.push({word: key, part, correct: Boolean(exact), tested: false});
  };

  const groupOk = Boolean(target && selected && selected.group === target.group);
  const moodOk = Boolean(target && selected && (selected.mood || 'happy') === (target.mood || 'happy'));
  const distinctGroups = new Set(boxes.map(b => b.group)).size > 1;
  const distinctMoods = new Set(boxes.map(b => b.mood || 'happy')).size > 1;

  if(round.pronoun && PRONOUNS[round.pronoun]){
   const pm = PRONOUNS[round.pronoun];
   addC(pm.vocabKey || pm.id, 'pronoun', groupOk);
  }
  if(round.questionWord) addC(round.questionWord, 'question', exact);
  if(target?.mood && distinctMoods) addC(target.mood, 'mood', moodOk);
  if(round.taskKind === 'who_match' && target?.role){
   const roleWord = target.role === 'pair' || target.role === 'team' ? null : target.role;
   if(roleWord) addC(roleWord, 'family', selected?.role === target.role);
  }
  if(round.item) addE(round.item, 'item');
  for(const tw of round.targetWords || []){
   if(distinctGroups && PRONOUNS[tw.replace(/\s+poss$/, '')]){
    addC(tw, 'pronoun', groupOk);
   } else {
    addE(tw, 'context');
   }
  }
  return {contrasted, exposure};
 }

 function evaluateMailTrial(trial){
  if(!trial?.round) return null;
  const exact = Boolean(trial.exact);
  const heard = Boolean(trial.heard);
  const playbackFailed = Boolean(trial.playbackFailed);
  const audioStatus = trial.audioStatus || (heard ? 'completed' : 'idle');
  const hasContrasts = trial.hasContrasts !== false;

  let eligible = true;
  let exclusionReason = null;
  if(playbackFailed){
   eligible = false;
   exclusionReason = audioStatus && audioStatus !== 'completed' ? audioStatus : 'playback_failed';
  } else if(audioStatus !== 'completed' || !heard){
   eligible = false;
   exclusionReason = audioStatus === 'idle' ? 'not_heard' : audioStatus;
  } else if(!hasContrasts){
   eligible = false;
   exclusionReason = 'invalid_contrast';
  }

  let level = 'independent';
  if(!exact) level = 'incorrect';
  else if(!eligible) level = 'excluded';
  else if(trial.answerShown || trial.clueRevealed) level = 'after_hint';
  else if(trial.textRevealed) level = 'text_assisted';
  else if(trial.slowPlay) level = 'after_slow';
  else if(trial.repeat) level = 'after_repeat';

  return {
   skill: 'listen',
   mode: 'who_whose_mail',
   taskKind: trial.round.taskKind,
   pronoun: trial.round.pronoun || '',
   questionWord: trial.round.questionWord || '',
   level,
   exact,
   errorType: trial.errorType || 'none',
   eligible,
   exclusionReason,
   heard,
   playbackFailed,
   audioStatus,
   audioSource: trial.audioSource || 'none',
   audioPlayId: trial.audioPlayId || null,
   hasContrasts,
   repeat: Boolean(trial.repeat),
   slowPlay: Boolean(trial.slowPlay),
   clueRevealed: Boolean(trial.clueRevealed),
   textRevealed: Boolean(trial.textRevealed),
   answerShown: Boolean(trial.answerShown),
   word: trial.round.pronoun || (trial.round.targetWords || [])[0] || '',
   targetWords: Array.isArray(trial.round.targetWords) ? [...trial.round.targetWords] : [],
   wordEvidence: trial.wordEvidence || {contrasted: [], exposure: []},
   time: trial.time || new Date().toISOString()
  };
 }

 function checkMailboxOutcome(session){
  const round = session.round;
  const target = (round.mailboxes || []).find(b => b.id === round.targetMailboxId);
  const selected = (round.mailboxes || []).find(b => b.id === session.selectedMailboxId);
  const exact = Boolean(target && selected && selected.id === target.id);
  let errorType = 'none';
  let zhFeedback = '送对邮筒啦！收件人开心极了！';
  let enFeedback = 'Right mailbox! Delivered with a smile!';

  if(!exact && target && selected){
   const tG = GROUPS[target.group];
   const sG = GROUPS[selected.group];
   const pMeta = PRONOUNS[round.pronoun];
   if(selected.group === target.group && (selected.mood || 'happy') !== (target.mood || 'happy')){
    errorType = 'mood';
    const mMeta = MOODS[target.mood] || {en: target.mood, zh: target.mood};
    zhFeedback = '人称选对啦！再看看表情：要找' + mMeta.zh + '（' + mMeta.en + '）那一位哦！';
    enFeedback = 'Right person! Check the expression: ' + mMeta.en + '.';
   } else if(tG.number !== sG.number){
    errorType = 'number';
    zhFeedback = '再听听人数哦：' + (pMeta ? (pMeta.en + ' 指的是' + pMeta.zh) : '单人还是好几位小伙伴一起') + '！';
    enFeedback = 'Check one person or more: listen for ' + (pMeta?.en || 'the pronoun') + '!';
   } else if((tG.gender === 'male' && sG.gender === 'female') || (tG.gender === 'female' && sG.gender === 'male')){
    errorType = 'gender';
    zhFeedback = '人数对啦！再听听是男生（he/him/his）还是女生（she/her/hers）哦！';
    enFeedback = 'One person — check he/him/his or she/her/hers!';
   } else if(tG.perspective !== sG.perspective){
    errorType = 'perspective';
    zhFeedback = '再听听是谁在说话：mine 是我自己、yours 是你、ours 是我们俩一起、theirs 是他们哦！';
    enFeedback = 'Listen to who owns it: mine, yours, ours or theirs!';
   } else {
    errorType = 'mailbox';
    zhFeedback = '差一点点，再听一次线索，换一个邮筒试试看！';
    enFeedback = 'Almost! Listen again and try another mailbox.';
   }
  }

  return {exact, errorType, zhFeedback, enFeedback, selected};
 }

 function submitMailbox(session){
  if(!session) return {session, ok: false, evaluation: null, zhFeedback: '', enFeedback: ''};
  const base = freezeMailAudio(session);
  const {exact, errorType, zhFeedback, enFeedback, selected} = checkMailboxOutcome(base);
  const wordEvidence = collectWordEvidence(base.round, exact, selected);
  const audioSnap = base.firstAudio || {
   heard: Boolean(base.heard),
   playbackFailed: Boolean(base.playbackFailed),
   status: base.heard ? 'completed' : (base.audioStatus || 'idle'),
   source: base.audioSource || 'none',
   playId: base.audioPlayId || null
  };
  const evaluation = evaluateMailTrial({
   round: base.round,
   exact,
   errorType,
   wordEvidence,
   heard: audioSnap.heard,
   playbackFailed: audioSnap.playbackFailed,
   audioStatus: audioSnap.status,
   audioSource: audioSnap.source,
   audioPlayId: audioSnap.playId,
   hasContrasts: base.hasContrasts,
   repeat: (base.plays || 0) > 1,
   slowPlay: Boolean(base.slowPlay),
   clueRevealed: Boolean(base.clueRevealed),
   textRevealed: Boolean(base.textRevealed),
   answerShown: Boolean(base.answerShown)
  });
  const firstAttempt = base.firstAttempt || evaluation;
  const next = {...base, completed: exact, firstAttempt};
  return {session: next, ok: exact, evaluation, zhFeedback, enFeedback};
 }

 // ---- DOM Mount ----
 let activeStage = null;
 function close(){
  if(!activeStage) return;
  global.GameAudio?.stop?.('left_who_whose');
  global.PhraseAudio?.stop?.('left_who_whose');
  activeStage.remove();
  activeStage = null;
 }

 function mount(container, options){
  close();
  if(!container) return null;
  const {
   mailConfig = DEFAULT_PROTOTYPE_MAIL,
   questData,
   scaffoldOn = true,
   hideLabels = false,
   hideWarmup = false,
   warmupCollapsed = false,
   onWarmupHeard,
   startRoundIndex = 0,
   isMainline = false,
   savedRounds = null,
   onSessionChange,
   say,
   sfx,
   onRoundDone,
   onAllDone,
   onExit
  } = options || {};

  const rounds = mailConfig?.rounds || DEFAULT_PROTOTYPE_MAIL.rounds;
  let roundIndex = Math.max(0, Math.min(Number(startRoundIndex) || 0, rounds.length));
  const roundAt = idx => {
   const r = rounds[idx];
   if(!r) return null;
   return createSession(mailConfig, idx, savedRounds?.[r.id] || null);
  };
  let session = roundIndex < rounds.length ? roundAt(roundIndex) : null;
  let feedbackText = '';
  let feedbackState = '';
  let visualOnly = Boolean(hideLabels);
  const results = [];

  const stage = document.createElement('section');
  stage.className = 'proto-stage ww-stage';
  stage.setAttribute('aria-label', mailConfig?.title || 'Town Family Mailboxes');
  container.append(stage);
  activeStage = stage;

  function persistSession(){
   if(session) onSessionChange?.(session.roundId, snapshotSession(session));
  }

  function playPrompt(rate = 1, isSlow = false){
   if(!session) return;
   const targetRoundId = session.roundId;
   session = {
    ...session,
    slowPlay: Boolean(session.slowPlay || isSlow),
    audioNotice: '',
    audioStatus: session.heard ? session.audioStatus : 'playing'
   };
   persistSession();
   render();

   const handleReceipt = receipt => {
    if(!session || session.roundId !== targetRoundId) return;
    if(session.activePlayId && receipt?.playId && receipt.playId !== session.activePlayId) return;
    const status = receipt?.status || 'error';
    const source = receipt?.source || 'none';
    const playId = receipt?.playId || session.activePlayId || null;
    if(session.firstAudio){
     const notice = status === 'no_engine'
      ? (scaffoldOn ? '当前设备暂无合成语音，可点「看英文」或「Clue」继续。' : 'No speech engine available — tap Show text or Clue.')
      : (status === 'error' || status === 'timeout')
       ? (scaffoldOn ? '刚才未能完整播音，可再点 Hear 重试，或点「看英文」继续。' : 'Audio did not finish — tap Hear to retry.')
       : '';
     session = {...session, activePlayId: null, audioNotice: notice};
     persistSession();
     render();
     return;
    }
    if(status === 'completed'){
     session = {
      ...session,
      plays: (session.plays || 0) + 1,
      heard: true,
      playbackFailed: false,
      audioStatus: 'completed',
      audioSource: source,
      audioPlayId: playId,
      activePlayId: null,
      audioNotice: ''
     };
    } else if(status === 'no_engine' || status === 'error' || status === 'timeout'){
     session = {
      ...session,
      playbackFailed: !session.heard,
      audioStatus: session.heard ? 'completed' : status,
      audioSource: session.heard ? session.audioSource : source,
      audioPlayId: playId || session.audioPlayId,
      activePlayId: null,
      audioNotice: scaffoldOn ? '刚才未能完整播音，可再点 Hear 重试，或点「看英文」继续。' : 'Audio did not finish — tap Hear to retry.'
     };
    } else {
     session = {...session, audioStatus: session.heard ? 'completed' : 'cancelled', activePlayId: null};
    }
    persistSession();
    render();
   };

   const ga = global.GameAudio;
   const text = formatPromptEn(session.round);
   let settledSync = false;
   const wrappedResult = r => { settledSync = true; handleReceipt(r); };
   let playId = null;

   if(ga?.play && session.voiceKey && (!ga.isPending?.(session.voiceKey) || ga.pendingText?.(session.voiceKey))){
    playId = ga.play(session.voiceKey, null, null, {rate, role: 'prompt', onResult: wrappedResult});
   } else if(ga?.speakPhrase){
    playId = ga.speakPhrase(text, {key: session.voiceKey || ('ww-' + session.roundId), rate: rate === 1 ? 0.92 : rate, role: 'prompt', onResult: wrappedResult});
   } else if(session.voiceKey && say){
    say(session.voiceKey, () => wrappedResult({status: 'error', source: 'none'}), () => wrappedResult({status: 'completed', source: 'mp3'}), rate, 'prompt');
   } else {
    wrappedResult({status: 'no_engine', source: 'none', reason: 'no_audio_api'});
   }
   if(!settledSync && session && session.roundId === targetRoundId){
    session = {...session, activePlayId: playId || session.activePlayId, audioPlayId: playId || session.audioPlayId};
    persistSession();
   }
  }

  function render(){
   stage.replaceChildren();
   const total = rounds.length;
   const doneAll = roundIndex >= total;

   const head = document.createElement('div');
   head.className = 'proto-head';
   const badge = document.createElement('span');
   badge.className = 'proto-pill';
   badge.textContent = isMainline
    ? (mailConfig?.title || mailConfig?.name || 'Town Family Mailboxes')
    : 'P41 Engine · Who & Whose Lost-and-Found';
   const progress = document.createElement('span');
   progress.className = 'proto-progress';
   progress.textContent = Math.min(roundIndex + 1, total) + ' / ' + total;
   const visToggle = document.createElement('button');
   visToggle.type = 'button';
   visToggle.className = 'proto-chip' + (visualOnly ? ' is-on' : '');
   visToggle.setAttribute('aria-pressed', String(visualOnly));
   visToggle.innerHTML = (typeof global.icon === 'function' ? global.icon('ear') : '') + '<span>' + (visualOnly ? '防抄词 ON' : '防抄词') + '</span>';
   visToggle.onclick = () => { visualOnly = !visualOnly; sfx?.('tap'); render(); };
   head.append(badge, progress, visToggle);
   stage.append(head);

   if(doneAll){
    const independentCount = results.filter(r => r?.level === 'independent').length;
    const finish = document.createElement('div');
    finish.className = 'proto-complete';
    finish.innerHTML =
     '<h3>Family Mailboxes Delivered!</h3>' +
     '<p>' + (scaffoldOn
      ? '小镇家庭邮筒与失物招领全部送达！首次无提示独立答对 ' + independentCount + ' / ' + total + ' 封信。'
      : 'All ' + total + ' letters & keepsakes returned! Independent first tries: ' + independentCount + ' / ' + total + '.') + '</p>';
    const actions = document.createElement('div');
    actions.className = 'proto-actions';
    const again = document.createElement('button');
    again.type = 'button';
    again.className = 'action primary';
    again.textContent = scaffoldOn ? 'Play again · 再送一轮' : 'Play again';
    again.onclick = () => {
     roundIndex = 0; results.length = 0; feedbackText = ''; feedbackState = '';
     session = createSession(mailConfig, 0);
     render();
    };
    actions.append(again);
    if(onExit){
     const back = document.createElement('button');
     back.type = 'button';
     back.className = 'action';
     back.textContent = scaffoldOn ? 'Back to post · 返回邮局' : 'Back to post';
     back.onclick = onExit;
     actions.append(back);
    }
    finish.append(actions);
    stage.append(finish);
    return;
   }

   if(global.WordWarmup && (!hideWarmup || (session.misses || 0) > 0)){
    global.WordWarmup.renderBar(stage, {
     quest: {...mailConfig, mode: 'who_whose_mail'},
     questData,
     scaffoldOn,
     defaultCollapsed: warmupCollapsed,
     onCardHeard: onWarmupHeard,
     sfx
    });
   }

   // Clue bar with Lost-and-Found item preview
   const clueBar = document.createElement('div');
   clueBar.className = 'search-clue-bar ww-clue-bar';
   if(session.round.itemArt || session.round.item){
    const itemImg = document.createElement('img');
    itemImg.className = 'basket-avatar ww-parcel-thumb';
    itemImg.src = session.round.itemArt || questData?.items?.[session.round.item]?.art || ('assets/art/' + session.round.item + '.webp');
    itemImg.alt = session.round.item || 'parcel';
    clueBar.append(itemImg);
   }
   const clueCopy = document.createElement('div');
   clueCopy.className = 'search-clue-copy';
   const clueEn = document.createElement('strong');
   const hLevel = session.hintLevel || 0;
   const showText = Boolean(session.textRevealed || hLevel >= 1);
   if(hLevel >= 1){
    clueEn.innerHTML = formatPromptHighlightedHtml(session.round);
   } else if(showText){
    clueEn.textContent = formatPromptEn(session.round);
   } else {
    clueEn.className = 'clue-masked';
    clueEn.textContent = session.audioStatus === 'playing'
     ? (scaffoldOn ? '正在播放失物招领英文线索，认真听哦…' : 'Listening to the mailbox clue…')
     : session.heard
      ? (scaffoldOn ? '听完线索啦！选出对应的家庭邮筒再送出' : 'Clue heard! Pick the right mailbox.')
      : (scaffoldOn ? '点右侧 Hear 听听这件物品属于谁，再投入对应邮筒' : 'Tap Hear to find who this belongs to!');
   }
   const clueZh = document.createElement('small');
   clueZh.lang = 'zh-CN';
   clueZh.hidden = !scaffoldOn && hLevel < 1 && !session.audioNotice;
   if(session.audioNotice){
    clueZh.className = 'clue-tip search-audio-notice';
    clueZh.setAttribute('role', 'status');
    clueZh.textContent = session.audioNotice;
   } else if(hLevel >= 2){
    clueZh.className = 'clue-tip is-guided';
    clueZh.textContent = '邮筒提示已亮起：' + formatKeywordTip(session.round);
   } else if(hLevel === 1){
    clueZh.className = 'clue-tip';
    clueZh.textContent = '关键词小贴士：' + formatKeywordTip(session.round);
   } else {
    clueZh.textContent = '先点 Hear 听清人称、归属或表情线索，再点对应的家庭邮筒。';
   }
   clueCopy.append(clueEn, clueZh);

   const clueBtns = document.createElement('div');
   clueBtns.className = 'search-clue-btns';
   const hearBtn = document.createElement('button');
   hearBtn.type = 'button';
   hearBtn.className = 'proto-hear' + (session.audioStatus === 'playing' ? ' is-playing' : '');
   hearBtn.dataset.action = 'hear';
   hearBtn.setAttribute('aria-label', 'Hear');
   hearBtn.innerHTML = (typeof global.icon === 'function' ? global.icon('speaker') : '') + '<span>Hear</span>';
   hearBtn.onclick = () => playPrompt(1, false);

   const slowBtn = document.createElement('button');
   slowBtn.type = 'button';
   slowBtn.className = 'proto-chip' + (session.slowPlay ? ' is-on' : '');
   slowBtn.dataset.action = 'slow';
   slowBtn.setAttribute('aria-label', 'Slow');
   slowBtn.innerHTML = (typeof global.icon === 'function' ? global.icon('slow') : '') + '<span>Slow</span>';
   slowBtn.onclick = () => playPrompt(0.78, true);

   const textBtn = document.createElement('button');
   textBtn.type = 'button';
   textBtn.className = 'proto-chip' + (session.textRevealed ? ' is-on' : '');
   textBtn.dataset.action = 'show-text';
   textBtn.setAttribute('aria-label', 'Show text');
   textBtn.setAttribute('aria-expanded', String(showText));
   textBtn.innerHTML = '<span>' + (session.textRevealed ? (scaffoldOn ? '已看英文' : 'Text ON') : (scaffoldOn ? '看英文' : 'Show text')) + '</span>';
   textBtn.onclick = () => {
    if(!session.textRevealed){
     session = {...session, textRevealed: true};
     persistSession();
    }
    sfx?.('tap');
    render();
   };

   const hintBtn = document.createElement('button');
   hintBtn.type = 'button';
   hintBtn.className = 'proto-chip' + (hLevel > 0 ? ' is-on' : '');
   hintBtn.dataset.action = 'clue';
   hintBtn.innerHTML = (typeof global.icon === 'function' ? global.icon('lamp') : '') +
    '<span>' + (hLevel === 0 ? 'Clue' : hLevel === 1 ? 'Locate' : 'Guided') + '</span>';
   hintBtn.onclick = () => {
    const nextLevel = Math.min(2, (session.hintLevel || 0) + 1);
    session = {
     ...session,
     hintLevel: nextLevel,
     clueRevealed: true,
     answerShown: session.answerShown || nextLevel >= 2
    };
    persistSession();
    sfx?.('tap');
    if(nextLevel >= 2) playPrompt(0.8, false);
    else render();
   };
   clueBtns.append(hearBtn, slowBtn, textBtn, hintBtn);
   clueBar.append(clueCopy, clueBtns);
   stage.append(clueBar);

   // Town Square Mailbox Grid
   const grid = document.createElement('div');
   grid.className = 'ww-mailbox-grid';
   const guided = hLevel >= 2 || session.answerShown;

   for(const mb of session.round.mailboxes || []){
    const btn = document.createElement('button');
    btn.type = 'button';
    const isSel = session.selectedMailboxId === mb.id;
    const isGuided = guided && mb.id === session.round.targetMailboxId;
    btn.className = 'ww-mailbox group-' + mb.group +
     (isSel ? ' is-selected' : '') +
     (isGuided ? ' is-guided' : '');
    btn.dataset.mailbox = mb.id;
    btn.dataset.group = mb.group;
    btn.setAttribute('aria-label', mb.label || mb.name || mb.id);

    const visual = mb.art
     ? '<img class="ww-mailbox-art" src="' + mb.art + '" alt="">'
     : portraitSvg(mb);
    const showName = !visualOnly || isSel || isGuided;
    const displayLabel = mb.name || mb.label || '';
    btn.innerHTML =
     '<div class="ww-mailbox-slot" aria-hidden="true"></div>' +
     '<div class="ww-mailbox-portrait">' + visual + '</div>' +
     (showName && displayLabel
      ? '<span class="ww-mailbox-tag">' + displayLabel + '</span>'
      : '<span class="ww-mailbox-tag is-hidden-word" aria-hidden="true">✉</span>');
    btn.onclick = () => {
     session = selectMailbox(session, mb.id);
     feedbackText = ''; feedbackState = '';
     persistSession();
     sfx?.('load');
     render();
    };
    grid.append(btn);
   }
   stage.append(grid);

   if(feedbackText){
    const fb = document.createElement('p');
    fb.className = 'proto-feedback ' + (feedbackState || '');
    fb.setAttribute('role', 'status');
    fb.textContent = feedbackText;
    stage.append(fb);
   }

   const actions = document.createElement('div');
   actions.className = 'proto-actions';
   const confirmBtn = document.createElement('button');
   confirmBtn.type = 'button';
   confirmBtn.className = 'action primary';
   confirmBtn.dataset.action = 'ww-submit';
   confirmBtn.disabled = !session.selectedMailboxId;
   confirmBtn.textContent = scaffoldOn ? 'Deliver to Mailbox · 投递进邮筒' : 'Deliver to Mailbox';
   confirmBtn.onclick = () => {
    const res = submitMailbox(session);
    session = res.session;
    persistSession();
    if(res.ok){
     global.GameAudio?.stop?.('ww_round_done');
     global.PhraseAudio?.stop?.('ww_round_done');
     sfx?.('deliver');
     feedbackState = 'ok';
     feedbackText = scaffoldOn ? res.zhFeedback : res.enFeedback;
     results.push(session.firstAttempt);
     onRoundDone?.({roundId: session.roundId, evaluation: session.firstAttempt, session: snapshotSession(session)});
     roundIndex++;
     if(roundIndex < total){
      session = roundAt(roundIndex);
     } else {
      onAllDone?.({results});
     }
     render();
    } else {
     sfx?.('mismatch');
     const nextMisses = (session.misses || 0) + 1;
     const nextHint = Math.min(2, Math.max(session.hintLevel || 0, nextMisses));
     session = {
      ...session,
      misses: nextMisses,
      hintLevel: nextHint,
      clueRevealed: session.clueRevealed || nextHint >= 1,
      answerShown: session.answerShown || nextHint >= 2
     };
     persistSession();
     feedbackState = 'retry';
     feedbackText = scaffoldOn ? res.zhFeedback : res.enFeedback;
     render();
    }
   };
   actions.append(confirmBtn);
   stage.append(actions);
  }

  render();
  return stage;
 }

 const api = {
  PRONOUNS,
  GROUPS,
  MOODS,
  DEFAULT_PROTOTYPE_MAIL,
  portraitSvg,
  formatPromptEn,
  formatKeywordTip,
  formatPromptHighlightedHtml,
  validateRound,
  auditMailQuest,
  createSession,
  snapshotSession,
  freezeMailAudio,
  selectMailbox,
  evaluateMailTrial,
  submitMailbox,
  mount,
  close
 };

 if(typeof module !== 'undefined' && module.exports) module.exports = api;
 global.WhoWhoseMail = api;
})(typeof window !== 'undefined' ? window : globalThis);
