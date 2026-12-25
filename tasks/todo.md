# 第 6 章「阳光下游海滩（Down to Sunny Beach）」进度清单

## 归档与方案落盘
- [x] 归档已完成里程碑（第 5 章：森林学校急件）至 `tasks/archive/ch5-forest-school/`
- [x] 落盘第 6 章（ep6-1 风筝与吉他 + ep6-2 海滩动作找人）实施方案至 `tasks/plan.md` 与 `tasks/todo.md`

## 第 6 章 7 款定格手工羊毛毡海滩原画
- [x] 生成并抠透明底转 WebP：`blue-kite.webp`、`yellow-kite.webp`、`blue-guitar.webp`、`yellow-guitar.webp`
- [x] 生成并抠透明底转 WebP：`ball.webp`、`camera.webp`、`shell.webp`
- [x] 同步登记至 `scripts/art-manifest.json`（`source: "manual"`），通过 `generate-art.py --check`

## 通用 `SceneSearch` 引擎海滩动作扩展
- [x] 升级 `src/scene-search.js` 支持 `sceneTheme: 'beach'` 阳光海滩舞台与 `clueKind: 'action'`（`run / swim / jump / sing` 动作线索与双重对比诊断）
- [x] 同步 `game.js`、`src/wordbook.js`、`src/journal.js`、`src/river-map.js`、`scripts/check-consistency.cjs` 支持动作寻人观察、新词贴纸解锁与 `Sunny Beach` 邮票

## 数据、剧情与缓存同步
- [x] `data/quests.json` 新增 `kite / guitar / ball / camera / shell` 与正式航程 `voyage-19-beach-parcels`、`voyage-20-beach-actions`
- [x] `data/story.json` 将第 6 章两节均升级为 `playable` 并绑定对应航程
- [x] `scripts/voice-manifest.json` 追加第 6 章台词（`pending: true` 零 404），重建 `data/local-data.js`，升级 `sw.js`（v26）与 `DESIGN.md`

## 测试、截屏复核与本地提交
- [x] 新增单元测试 `tests/ch6-sunny-beach.test.cjs` 并注册进 `package.json`
- [x] 新增端到端回归测试 `tests/ch6-sunny-beach.cjs` 并注册进 `tests/run-e2e.cjs`
- [x] 实机截屏复核并跑通 `check / test:unit / test:e2e`，本地提交

## 沿用家庭试玩项（独立，不阻塞开发）
- [ ] 零基础家庭试玩，记录第一次需要成人解释的位置
- [ ] 上游邮路与统一音色家庭试听
