# 月光邮局 · 阶段二详细技术实施方案（学习闭环与玩法跃迁）

在完成前四章前半段（15 趟航程、49 个 Starters 词汇）、阶段一「活起来的月光河世界」与「宫崎骏 × 定格手工绘本」全面美学重构后，正式推进**阶段二：学习闭环与玩法跃迁**，随后衔接阶段三（482 词规模化引擎与今日定制急件 2.0）。

[实时清单](todo.md) · [上轮归档（阶段一与全面美学重构）](archive/phase1-living-world-and-aesthetics/plan.md) · [剧情圣经](../STORY.md) · [游戏设计](../DESIGN.md)

---

## 阶段二核心目标

打破“单向听选 3 选 1”的天花板，在保持「零压力、绘本沉浸、100% 离线可用、旧存档兼容」的前提下，建立 **「纯听辨理解 → 主动开口回声 → 多件拼装/方位探索」** 完整学习闭环，为第 4.2～6 章内容规模化铺路。

---

## 模块 2A：纯听辨模式开关（Audio-First Listening Mode）

**解决的问题**：已开始初步识字的 6～7 岁孩子容易跳过听语音，直接读装货按钮上的英文文字猜答案，削弱听力输入质量。

### 技术设计
1. **状态与兼容（`src/state.js`）**
   - `fresh()` 与 `migrateSaved()` 新增可选布尔字段 `listenOnly: false`（默认关闭，确保零基础与既有回归用例 100% 行为不变）。
   - `commitComboCargo()` 与 `commitCargo()` 在 `trial` 中记录 `listenOnly: Boolean(state.listenOnly)`，便于后续诊断区分“纯听辨答对”与“图文辅助答对”。
2. **装货界面交互（`game.js` / `art.js` / `style.css`）**
   - `art.js` 新增 `ear` 图标。
   - 在 `load` 阶段：
     - 开启 `listenOnly` 时，尚未被选中且未被答案线索揭示的货物按钮仅呈现大号毛毡实物图与温和的听觉胶囊徽标（隐藏可见英文文本，保留 `aria-label` 与可访问性）；
     - 孩子选中某货物装船（`state.cargo === c`）或触发答案提示揭示（`revealed`）时，平滑揭示英文词签（带柔和展开动效，尊重 `prefers-reduced-motion`），实现「先听音辨图 → 选中即揭示音形义」。
   - 在 `load` 阶段底栏/操作区与家长面板（`src/parent-panel.js`）均提供实时双向同步的纯听辨开关。

---

## 模块 2B：零压力「跟糖糖回声说一句」主动开口闭环（`src/echo-speak.js`）

**解决的问题**：原版口语只在多人选航线（`route`）阶段出现，且依赖浏览器在线语音识别或家长手动确认；在单人送达、离线环境或无麦场景下缺少“低压力开口跟读”的正向闭环。

### 技术设计
1. **独立模块 `src/echo-speak.js`（同时导出 `window.EchoSpeak` 与 Node `module.exports`）**
   - **纯逻辑引擎（完整单测覆盖）**：
     - `buildPrompt({quest, state, questData, voiceKeys})`：根据当前阶段（`thanks` 送达欢呼或 `load` 已装货）与刚送达/已装船的目标生成短小自然的跟读句（如 `"A blue lamp, please."` / `"Two apples, please."` / `"Thank you, Duck!"`），并严格解析至清单内真实存在的音频键，杜绝 404。
     - `scoreTranscript(transcript, expectedWords, aliasMatcher)`：支持单复数与居民别名的温柔关键词比对，仅用于触发额外金色星光鼓励，**永不判错或扣分**。
     - `normalizeLevels(samples, bars = 12)`：将实时音频采样归一化为 12 根手工暖金波形柱高度。
   - **本地录音回放 + 实时波形 + 语音识别叠加 + 无麦降级**：
     - 录音：使用 `navigator.mediaDevices.getUserMedia({audio:true})` + `AnalyserNode` 实时波形 + `MediaRecorder`（最长 4 秒，纯本机内存 `Blob` URL，切阶段立即 `URL.revokeObjectURL`，绝不上传网络）。
     - 结束自动回放自己的声音（自动通过 `GameSFX.setDucking(true)` 压低背景河谷水声）→ 糖糖开心摇尾动画（`gesture('thanks')`）+ 专属温暖鼓励音效（`sfx('echo')`）+ 写入 `state.memories`（`type: 'echo_speak'`）。
     - 联网且浏览器支持 `SpeechRecognition` 时，可选并行监听并高亮命中的词。
     - **零阻碍降级**：设备无麦克风、权限被拒或自动化环境时，自动展示「我大声念完啦！」按钮，点击播放示范音并收获糖糖欢呼，确保 100% 可闭环。
2. **UI 与家长反馈（`style.css` / `game.js` / `src/parent-panel.js`）**
   - 以棉纸旧铜卡片形式非阻塞挂载在 `thanks` 阶段（以及 `load` 装好货后可按需展开），不强制阻塞主线返航。
   - 家长面板新增「主动开口回声次数」统计展示。

---

## 模块 2C：新交互玩法原型（多件装篮 + 通用方位找物引擎）

为第 4.2 章（多件午餐组合）与第 5～6 章（方位介词 / 海滩找物）建立可直接复用的通用引擎，并通过独立预览模式（`?preview=basket-proto`、`?preview=preposition-proto`）与家长面板快捷入口提供真可玩体验（复用既有高质量毛毡实物图与已录制语音，零占位垃圾图、零 404）。

### 1. 多件装篮引擎（`src/basket-builder.js`）
- **纯逻辑 API**：
  - `createOrder(items, spec)`：生成多件组合目标订单（如 `2 apples + 1 banana`，支持最大容量 `maxSlots`）。
  - `addItem(basket, itemId, maxSlots)` / `removeItem(basket, itemId)` / `clearBasket(basket)`：不可变篮子操作。
  - `evaluateBasket(basket, order)`：精准对比每种物品的数量，返回 `{exact, missing, extra, zhHint, enHint}`，支持精准温和提示（如“还差 1 个苹果”/“多放了 1 根香蕉”）。
  - `formatOrderEn(order, questData)` / `formatOrderZh(order, questData)`：自动处理英文复数与中文量词（如 `一根香蕉`、`两个苹果`）。
- **绘本藤编野餐篮 UI + 预览原型（`?preview=basket-proto`）**：
  - 支持点击物品入篮、点击篮内物品取出、清空重来、纯听辨模式兼容、原声分步听订单、提交校验与过关烟花反馈。

### 2. 通用方位找物场景引擎（`src/scene-search.js`）
- **定位**：泛化 `src/reed-cove.js`（保持 `reed-cove.js` 原有行为 100% 不变），沉淀数据驱动的「场景家具 + 方位介词（`in / on / under / next to`）+ 物品寻物」通用引擎。
- **纯逻辑 API**：
  - `PREPOSITIONS`：`in` / `on` / `under` / `next to` 的英中短语与提示模板。
  - `createSession(sceneConfig, options)`：生成含**同物不同方位**与**同方位不同物**双重对比干扰项的寻物局，延续严谨学习评估标准。
  - `inspectSpot(session, spotId)`：探索点位，揭示藏匿物品，支持拿取与递交。
  - `evaluateSearchTrial(trial)`：输出包含 `item`、`preposition`、`landmark` 三维归因的标准化评估对象，兼容 `Assessment`。
- **绘本微缩小屋舞台 UI + 预览原型（`?preview=preposition-proto`）**：
  - 温暖定格手工微缩房间（SVG+CSS 精细木桌、木椅、木箱、壁架，搭配真实毛毡实物 `lamp` / `hat` / `red-bag` / `yellow-jacket`），支持点选家具点位探索 `in / on / under / next to`、答案线索柔光指引、3 轮完整寻物闭环与三维评估总结。

---

## 阶段二验收标准

1. **纯听辨模式**：开启后装货选项隐藏英文文字，选中或提示揭示后清晰显示；家长面板与装货界面双向同步；旧存档无缝迁移。
2. **跟糖糖回声说一句**：送达/装货阶段可打开回声卡；支持本地录音波形回放与无麦降级「我念完啦！」闭环；记录至 `state.memories` 并在家长面板可见；零网络依赖、零音频 404。
3. **多件装篮原型（`?preview=basket-proto`）**：可听单装入/取出多件水果、获得精准缺/多反馈并顺利通关；支持纯听辨模式。
4. **方位找物小屋原型（`?preview=preposition-proto`）**：覆盖 `in / on / under / next to` 四个方位介词与对比干扰项，探索、递交、线索提示与归因评估完整闭环。
5. **全量质量门禁**：
   - `node --check game.js` 及全部 `src/*.js` 语法检查通过；
   - `node scripts/build-local-data.cjs` 同步且 `npm run check` 全绿；
   - `npm run test:unit`（含新增 `tests/phase2-learning-loop.test.cjs` 共 10 组）全通过；
   - `npm run test:e2e`（含新增 `tests/phase2-features.cjs` 共 15 组）全通过，覆盖 `1280×800` 与 `390×844` / `320×680` 无横向溢出，实机截屏复核绘本美学统一。

---

## 后续路线图：阶段三（482 词规模化引擎与今日定制急件 2.0）

- **插件化关卡引擎 + 编译器 v2**：解耦 `game.js` 标志位为统一 `ChallengeMode` 注册机制，升级 `scripts/compile-episode.cjs` 支持多件装篮、方位找物与上游区域一键编译。
- **WebAudio 组合式短语音频引擎**：无缝拼接高频短语积木，解决组合订单录音指数爆炸问题。
- **动态「今日定制急件」（Adaptive Daily Post 2.0）**：按薄弱词归因与间隔复习曲线，跨章节动态混编每日 3 分钟个性化邮路。
