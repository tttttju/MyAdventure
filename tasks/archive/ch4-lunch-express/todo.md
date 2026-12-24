# 第 4.2 章「河岸午餐快递（Warm Lunch Express）」进度清单

## 归档与方案落盘
- [x] 归档已完成里程碑（阶段三：482 词规模化引擎与今日定制急件 2.0）至 `tasks/archive/phase3-scale-engine/`
- [x] 落盘第 4.2 章主线正式落地计划至 `tasks/plan.md` 与 `tasks/todo.md`

## 美术原画制作（定格手工羊毛毡统一画风）
- [x] 生成并抠透明底转 WebP：`assets/art/one-bread.webp`、`one-milk.webp`、`one-cake.webp`、`one-juice.webp`
- [x] 同步登记至 `scripts/art-manifest.json`（`source: "manual"`），通过 `generate-art.py --check`

## `multi_basket` 主线完整闭环
- [x] `src/state.js` 与 `src/challenge-modes.js` 完整支持 `multi_basket` 订单发牌、篮子状态持久化与跨章重游
- [x] `game.js` 与 `style.css` 将多件藤编野餐篮工作台、精准缺/多反馈、`PhraseAudio` 无缝拼接与回声跟读无缝嵌入主线流程
- [x] `src/journal.js`、`src/wordbook.js`、`src/world-view.js`、`src/assessment.js` 适配多件午餐明信片、新食材词典与学习观察记录

## 剧情、数据与音频清单同步
- [x] `data/quests.json` 新增 `bread / milk / cake / juice` 与正式航程 `voyage-16-lunch`，串联 `voyage-15-fruit.nextQuest`
- [x] `data/story.json` 将 `ep4-2-lunch-boxes` 升级为 `playable` 并绑定 `voyage-16-lunch`
- [x] `scripts/voice-manifest.json` 追加 Ch4.2 原子短语与中文提示（`pending: true` 零 404），重建 `data/local-data.js`
- [x] 同步更新 `scripts/check-consistency.cjs`（支持 `multi_basket` 校验）、`sw.js`（v24）与 `DESIGN.md`

## 测试、截屏复核与提交
- [x] 新增单元测试 `tests/ch4-lunch-express.test.cjs` 并注册进 `package.json`
- [x] 新增端到端回归测试 `tests/ch4-lunch-express.cjs` 并注册进 `tests/run-e2e.cjs`
- [x] 实机截屏复核（桌面 1280×800 + 手机 390×844 / 320×680）并跑通 `check / test:unit / test:e2e`，本地提交

## 沿用家庭试玩项（独立，不阻塞开发）
- [ ] 零基础家庭试玩，记录第一次需要成人解释的位置
- [ ] 上游邮路与统一音色家庭试听
