# 阶段二：学习闭环与玩法跃迁进度清单

## 计划落盘与归档
- [x] 归档已完成里程碑（全面美学重构 + 阶段一）至 `tasks/archive/phase1-living-world-and-aesthetics/`
- [x] 落盘阶段二详细技术实施方案至 `tasks/plan.md` 与 `tasks/todo.md`

## 模块 2A：纯听辨模式开关（Audio-First Listening Mode）
- [x] `src/state.js` 新增 `listenOnly` 状态持久化与旧存档兼容迁移
- [x] `art.js`、`game.js`、`style.css` 实现装货阶段纯听辨隐藏/选中揭示动效与快捷切换胶囊
- [x] `src/parent-panel.js` 同步纯听辨开关，装货试次记录 `listenOnly` 证据标记

## 模块 2B：零压力「跟糖糖回声说一句」主动开口闭环
- [x] 新建 `src/echo-speak.js`：目标跟读句生成（校验有效音频键）、本地录音 + 实时波形 + 回放、可选语音识别匹配与无麦优雅降级
- [x] `src/sfx.js` 新增温暖鼓励回声确认音效 `echo`
- [x] `game.js`、`style.css`、`src/parent-panel.js` 集成绘本风「跟糖糖回声卡」与开口次数统计

## 模块 2C：新交互玩法原型（多件装篮 + 通用方位找物引擎）
- [x] 新建 `src/basket-builder.js`：多件拼装订单生成、增删装篮、缺/多精准诊断、单复数/量词格式化与绘本藤编野餐篮交互组件
- [x] 新建 `src/scene-search.js`：泛化场景找物引擎（`in / on / under / next to` 方位介词、双重对比干扰项、微缩绘本小屋舞台与三维归因评估）
- [x] 在 `game.js`、`index.html`、`src/parent-panel.js`、`style.css` 接入 `?preview=basket-proto` 与 `?preview=preposition-proto` 完整可玩原型入口

## 一致性、缓存与全量验证
- [x] 同步 `data/quests.json`（双语动作表）、`data/local-data.js`、`sw.js`（升级至 `v22`）与 `DESIGN.md`
- [x] 新增单元测试 `tests/phase2-learning-loop.test.cjs` 并注册进 `package.json`
- [x] 新增端到端回归测试 `tests/phase2-features.cjs` 并注册进 `tests/run-e2e.cjs`
- [x] 实机截屏复核（桌面 1280×800 + 手机 390×844 / 320×680）并跑通全量 `check / test:unit / test:e2e`，本地 git commit

---

## 阶段三（待启动）：插件化引擎 + 组合短语音频 + 动态今日急件 2.0
- [ ] `ChallengeMode` 插件架构重构与 `compile-episode.cjs` v2
- [ ] WebAudio 组合式短语音频引擎
- [ ] 跨章节动态混编「今日定制急件」

## 沿用家庭试玩项（独立，不阻塞开发）
- [ ] 零基础家庭试玩，记录第一次需要成人解释的位置
- [ ] 上游邮路与统一音色家庭试听
