# 阶段三：482 词规模化引擎与今日定制急件 2.0 进度清单

## 计划归档与落盘
- [x] 归档已完成里程碑（阶段二：学习闭环与玩法跃迁）至 `tasks/archive/phase2-learning-loop/`
- [x] 落盘阶段三详细技术实施方案至 `tasks/plan.md` 与 `tasks/todo.md`

## 模块 3A：插件化关卡引擎 `ChallengeModes`
- [x] 新建 `src/challenge-modes.js`：统一注册/分发机制与全部既有/新增模式实现
- [x] 重构 `game.js` 核心分发（`tally`、`available`、`requestVoice`、`cargoLabel`、`cargoArt`、`cargoChoices`）委托至 `ChallengeModes`

## 模块 3B：声明式关卡编译器 v2
- [x] 升级 `scripts/compile-episode.cjs` 支持 `region`、`quantity`（复数+量词）、`dimension`、`uniqueOrders`、`sealed`、`multi_basket` 与 `preposition_search`
- [x] 新增标准蓝图模板 `data/episodes/ch4-ep2-lunch-blueprint.json` 与 `data/episodes/ch5-ep2-cottage-blueprint.json`

## 模块 3C：WebAudio 组合式短语音频引擎
- [x] 新建 `src/phrase-audio.js`：短语计划器、静音边界自动裁切算法、WebAudio 无缝拼接缓存播放与 `<audio>` 降级路径
- [x] 接入 `game.js` / `BasketBuilder` 优先使用 `PhraseAudio` 播放多件组合订单

## 模块 3D：跨章节动态混编「今日定制急件 2.0」
- [x] 新建 `src/adaptive-post.js`：词优先级排序（薄弱词 + 遗忘曲线 + 掌握度）与跨章虚拟混编邮路生成器
- [x] 接入 `src/state.js`（`activeQuest` 识别 `adaptiveQuest`）、`src/world-view.js`（跨区码头兼容）、`game.js` 与 `src/parent-panel.js`

## 一致性、缓存与全量验证
- [x] 同步 `index.html`、`data/quests.json`、`data/local-data.js`、`sw.js`（升级至 `v23`）、`style.css` 与 `DESIGN.md`
- [x] 新增单元测试 `tests/phase3-scale-engine.test.cjs` 并注册进 `package.json`
- [x] 新增端到端测试 `tests/phase3-adaptive-post.cjs` 并注册进 `tests/run-e2e.cjs`
- [x] 实机截屏复核并跑通全量 `check / test:unit / test:e2e`，本地 git commit

## 沿用家庭试玩项（独立，不阻塞开发）
- [ ] 零基础家庭试玩，记录第一次需要成人解释的位置
- [ ] 上游邮路与统一音色家庭试听
