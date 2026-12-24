# 月光邮局 · 阶段三详细技术实施方案（482 词规模化引擎与今日定制急件 2.0）

在完成前四章前半段（15 趟航程、49 个 Starters 词汇）、阶段一「活起来的月光河世界」、全面美学重构与阶段二「学习闭环与玩法跃迁」后，正式实施**阶段三：482 词规模化引擎与千人千面今日急件 2.0**，彻底打通第 4.2～8 章高效扩充的底层引擎能力。

[实时清单](todo.md) · [阶段二归档](archive/phase2-learning-loop/plan.md) · [剧情圣经](../STORY.md) · [游戏设计](../DESIGN.md)

---

## 阶段三核心目标

1. **解耦主循环**：消除 `game.js` 散落的模式标志位判断，以插件化 `ChallengeModes` 架构承载既有全部模式与未来新模式（`adaptive_mix`、`multi_basket`、`preposition_search`）。
2. **十倍内容生产效率**：升级 `scripts/compile-episode.cjs` 至 v2，支持数量复数、大小尺寸、上游区域、多件装篮与方位找物蓝图一键编译与严格 Starters 482 词门禁。
3. **破除组合录音指数爆炸**：建立 WebAudio 组合式短语音频引擎 `src/phrase-audio.js`，自动裁切静音边界、微淡入淡出无缝拼接原子语音积木，并在 `file://` 双击场景下优雅降级。
4. **千人千面每日复习 2.0**：建立跨章节动态混编引擎 `src/adaptive-post.js`，结合薄弱词归因与遗忘曲线间隔，跨已完成章节动态混编 3 分钟个性化「今日定制急件」，刷新无缝断点续玩。

---

## 模块 3A：插件化关卡引擎 `ChallengeModes`（`src/challenge-modes.js`）

- 统一注册与分发中心：`register(mode, handler)`、`get(mode)`、`list()`、`resolve(quest)`。
- 标准化模式契约：`tally`、`isResidentAvailable`、`cargoChoices`、`cargoLabel`、`cargoArt`、`requestVoice`、`thanksVoice`、`isComboLike`、`supportsEcho`。
- 内置注册：`all_residents`、`review_single`、`reed_cove`、`fixed_parcel`、`combo_delivery`、`adaptive_mix`、`multi_basket`、`preposition_search`。
- `game.js` 核心分发全面委托 `ChallengeModes`，保持全部旧模式行为 100% 等价。

## 模块 3B：声明式关卡编译器 v2（`scripts/compile-episode.cjs`）

- **100% 兼容旧蓝图**（`data/episodes/ch3-ep1-blueprint.json` 全部既有校验不变）。
- **新增能力**：
  - 原生支持 `region`、`quantity`（自动复数英文与中文量词 `measure`）、`dimension`（`"大的"` 而非 `"大色的"`）、`uniqueOrders`、`sealed`、`tallyUnit`、`stamp`、`previewLabel`、`nextQuest`。
  - 支持 `mode: 'multi_basket'`（Ch4.2 组合午餐订单蓝图，输出原子单品音频避免组合爆炸）与 `mode: 'preposition_search'`（Ch5 方位介词 `in / on / under / next to` + 家具地标蓝图，全部词条强制校验 Starters 词表）。
- 沉淀两份标准蓝图模板供后续内容量产：`data/episodes/ch4-ep2-lunch-blueprint.json`、`data/episodes/ch5-ep2-cottage-blueprint.json`。

## 模块 3C：WebAudio 组合式短语音频引擎（`src/phrase-audio.js`）

- **纯逻辑计划器（可单测）**：
  - `planPhrase(segments, options)`：解析音频键与停顿，按 `voiceKeys` 严格过滤无效键（零 404）。
  - `trimSilenceBounds(channelData, sampleRate, threshold)`：精准裁剪原子音频首尾静音并保留自然呼吸边（`20ms`），杜绝机器人断句感。
- **WebAudio 无缝拼接播放器**：
  - 本地音频解码 + 内存缓存（LRU），合并拼接成单个带 `18ms` 交叉淡化与自然停顿的 `AudioBuffer`，播放期间联动 `GameSFX.setDucking(true)` 与 `is-speaking` 状态。
  - `file://` 或 `AudioContext` 不可用时自动优雅降级为 `<audio>` 串行播放。
- 率先接入 `BasketBuilder` 多件野餐篮订单播放。

## 模块 3D：跨章节动态混编「今日定制急件 2.0」（`src/adaptive-post.js`）

- **纯逻辑排序与混编引擎（可单测）**：
  - `rankWordPriorities(state, questData, diag, today)`：综合薄弱词权重（错误 > 提示 > 重听）、遗忘曲线逾期天数与听辨情境掌握度，输出全局词优先级榜单。
  - `buildMixedExpress(state, questData, options)`：跨所有已完成组合邮路挑选 2～3 位不同居民与最需巩固的目标包裹（保留各自原邮路严谨的同属性/同物品对比干扰项与真实已录制音频键，零新录音、零 404），动态构建 `mode: 'adaptive_mix'` 虚拟邮路并标注来源章节与重点词。
  - `startAdaptiveExpress(state, questData, diag, today)`：写入 `state.adaptiveQuest`（支持刷新恢复）与 `returnQuest`（完成后一键返回主线），**保持原 `startDailyReview` 100% 向后兼容**。
- **主舞台与家长面板集成**：
  - `GameState.activeQuest()` 自动识别 `state.adaptiveQuest`。
  - `WorldView` 支持 `adaptive_mix` 动态展示本趟跨章混编居民码头（无论来自森林河岸还是上游河岸均可无缝停靠）。
  - 家长面板与完成页在完成 ≥ 2 个组合邮路时展示「开启今日定制急件 2.0（跨章混编）」入口及本次重点巩固词预览。

---

## 阶段三验收标准

1. **插件化引擎**：`ChallengeModes` 注册覆盖全部既有与新增模式，`game.js` 零行为回归。
2. **编译器 v2**：旧蓝图 100% 通过，新增 Ch4.2 多件装篮与 Ch5 方位找物蓝图均可 `dry-run` 编译通过且严格拦截非 Starters 词。
3. **WebAudio 短语引擎**：静音裁切算法、音频键校验计划器与降级路径单测全绿；`BasketBuilder` 优先通过 `PhraseAudio` 播放订单且零 404。
4. **今日定制急件 2.0**：跨 ≥ 2 章节已完成邮路动态混编出含薄弱词的个性化邮路，支持刷新断点恢复、正常装货/选路/过桥/送达/回主线全闭环；原有单邮路 `Daily Post` 测试 100% 兼容。
5. **全量质量门禁**：`node --check`、`npm run check`、`npm run test:unit`（11 组全绿）、`npm run test:e2e`（16 组全绿，覆盖 1280×800 与 320×680 无横向溢出）并本地提交。
