# 第 5 章「森林学校急件（Post for Forest School）」进度清单

## 推送、归档与方案落盘
- [x] 推送第 4.2 章提交至 `origin/master` 并归档至 `tasks/archive/ch4-lunch-express/`
- [x] 落盘第 5 章（ep5-1 文具包 + ep5-2 小屋方位寻物）实施方案至 `tasks/plan.md` 与 `tasks/todo.md`

## 第 5 章 7 款定格手工羊毛毡原画
- [x] 生成并抠透明底转 WebP：`green-book.webp`、`blue-book.webp`、`green-ruler.webp`、`blue-ruler.webp`
- [x] 生成并抠透明底转 WebP：`clock.webp`、`radio.webp`、`flower.webp`
- [x] 同步登记至 `scripts/art-manifest.json`（`source: "manual"`），通过 `generate-art.py --check`

## `preposition_search` 主线闭环接入
- [x] `src/state.js`、`src/challenge-modes.js`、`src/assessment.js` 完整支持 `preposition_search` 持久化、跨章重游与三维评估归因
- [x] `game.js`、`src/wordbook.js`、`src/journal.js`、`src/river-map.js` 打通主线寻物舞台、新词贴纸解锁与 `Forest School` 邮票闭环

## 数据、剧情与一致性同步
- [x] `data/quests.json` 新增 `book / ruler / clock / radio / flower` 与正式航程 `voyage-17-school`、`voyage-18-cottage-search`
- [x] `data/story.json` 将第 5 章两节均升级为 `playable` 并绑定对应航程
- [x] `scripts/voice-manifest.json` 追加第 5 章台词（`pending: true` 零 404），扩展 `check-consistency.cjs`，重建 `data/local-data.js`，升级 `sw.js`（v25）与 `DESIGN.md`

## 测试、截屏复核与提交
- [x] 新增单元测试 `tests/ch5-forest-school.test.cjs` 并注册进 `package.json`
- [x] 新增端到端回归测试 `tests/ch5-forest-school.cjs` 并注册进 `tests/run-e2e.cjs`
- [x] 实机截屏复核并跑通 `check / test:unit / test:e2e`，本地提交

## 沿用家庭试玩项（独立，不阻塞开发）
- [ ] 零基础家庭试玩，记录第一次需要成人解释的位置
- [ ] 上游邮路与统一音色家庭试听
