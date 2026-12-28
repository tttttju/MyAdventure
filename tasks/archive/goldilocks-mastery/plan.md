# 适度难度与真习得升级计划（Goldilocks Mastery）

在全 8 章（24 趟航程、114 项手工美术）与宫崎骏绘本剧场美学重构完成后，本轮聚焦**「难度适中、让孩子在游戏中真正掌握对应水平英语」**的教学设计闭环，将游戏稳定在二语习得的 `i + 1` 舒适挑战区，避免“中文剧透 / 字母对对碰”导致的无效通关，同时避免“后半段缺语音 / 新词零预热”造成的陡峭挫败。

[实时清单](todo.md) · [第 7–8 章归档](../ch7-8-finale/plan.md) · [剧情圣经](../../../STORY.md) · [游戏设计](../../../DESIGN.md)

---

## 五大核心升级

1. **三阶渐进支架，彻底消除“中文直接剧透答案”（`src/scene-search.js` / `src/basket-builder.js` / `game.js`）**
   - 统一全 8 章教学纪律：第 4.2 章多件野餐篮与第 5–8 章场景寻物默认不再直接显示订单/线索的完整中文翻译，仅保留中文操作引导。
   - 新增「慢速 0.8x（Slow）」与三阶梯提示：第 1 阶慢听+核心意群高亮 → 第 2 阶点按「Clue 提示」展开关键词小贴士（不直接标出位置，保留最后一步自主推理）→ 第 3 阶再次求助或连续试错后亮起目标位置光圈兜底。
2. **非阻塞「10 秒新词热身卡」（`src/word-warmup.js`）**
   - 为含新词类/新句型的航程提供可折叠、不阻塞操作的「本趟新词热身卡」条（展示毛毡实物或直观图解 + 英文词 + 点按听发音 + 已听勾选），实现“刚听过 → 立刻在故事里用出来 → 记住它”。
3. **防“字母对对碰”：图像化热点线索与答后音形义巩固（`src/scene-search.js` / `style.css`）**
   - 为方位（`on / under / in / next to`）、动作（`running / swimming / jumping / singing / painting`）、地点时段（`morning / afternoon / evening`）与奇幻外貌（`three eyes / big ears / long hair / big nose`）配备清晰手绘风 SVG 视觉徽标。
   - 在「标准掌握」「进阶冲刺」或开启「纯听辨 / 防抄词」时隐藏热点上与题干重复的英文文字标签，防机械找相同单词；选中或答对后即刻揭示完整英文短语巩固认读。
4. **后半段 128 条 `pending` 台词即时有声兜底（`scripts/build-local-data.cjs` / `src/audio.js` / `src/phrase-audio.js`）**
   - 将 `pending` 台词文本同步打包进 `MoonlightData.voiceIndex.pendingTexts`（纯离线），`GameAudio` 在检测到 `pending` 条目时自动调用本地 Web Speech（按 `en-GB` / `en-US` / `zh-CN` 与 `0.8x` 慢速播报，无语音引擎时安全静默不阻塞），并暴露 `speakPhrase()` 支持新词卡与寻物线索即时发声；后续补录真实 MP3 后无缝自动切换。
5. **三档适度难度切换与升档建议（`src/state.js` / `src/parent-panel.js` / `game.js`）**
   - 新增 `learningTier`：`starter`（启蒙友好，新存档默认）、`standard`（标准掌握 · Pre A1 Starters 推荐）、`challenge`（进阶冲刺），完整兼容旧存档及既有 `englishLevel` / `listenOnly` 配置。
   - 根据孩子近期独立听辨记录（≥6 次且独立率 ≥80%）在家长面板给出温和的升档建议。

---

## 验收标准
- 第 4.2 章野餐篮与第 5–8 章场景寻物默认不剧透中文答案；三阶提示可按步展开且永不卡关；防抄词模式可隐藏重复英文热点文字并保留清晰视觉符号。
- 新词热身卡可一键听发音、勾选、收起，且绝不阻断点击信件/货物/热点。
- `GameAudio` 对 `pending` 语音具备安全 Web Speech 兜底且在无头测试环境零挂起；`data/local-data.js` 与 `sw.js` 同步更新。
- 全部检查与测试通过：`node --check`、`npm run check`、`npm run test:unit`（含新增 `tests/mastery-difficulty.test.cjs`）、实机 Chrome 截屏验收（1280×800 与 320×680 零溢出）。
