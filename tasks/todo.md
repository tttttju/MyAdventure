# 第 7–8 章终章收官进度清单（全 8 章完整点亮）

## 归档与方案落盘
- [x] 归档已完成里程碑（第 6 章：阳光下游海滩）至 `tasks/archive/ch6-sunny-beach/`
- [x] 落盘第 7–8 章终章收官方案至 `tasks/plan.md` 与 `tasks/todo.md`

## 10 款定格手工羊毛毡原画
- [x] 第 7 章交通工具 4 款：`red-bus.webp`、`blue-bus.webp`、`red-train.webp`、`blue-train.webp`
- [x] 第 8 章生日玩具 4 款：`red-balloon.webp`、`blue-balloon.webp`、`red-robot.webp`、`blue-robot.webp`
- [x] 第 8 章奇幻来宾 2 款：`monster.webp`、`alien.webp`
- [x] 同步登记至 `scripts/art-manifest.json`（114 项美术），通过 `generate-art.py --check`

## `SceneSearch` 扩展：森林小镇街巷 & 星光生日庆典岛
- [x] 升级 `src/scene-search.js` 支持 `sceneTheme: 'street'` + `clueKind: 'place_time'`（`shop / park / house / tree` × `morning / afternoon / evening`）
- [x] 升级 `src/scene-search.js` 支持 `sceneTheme: 'festival'` + `clueKind: 'guest'`（`monster / alien` × `three eyes / big ears / long hair / big nose`）
- [x] 同步 `game.js`、`src/wordbook.js`、`src/journal.js`、`src/river-map.js`（第 7/8 章升级真实毛毡徽标并动态展示全 8 章开放文案）

## 数据、剧情与缓存同步
- [x] `data/quests.json` 新增 `bus / train / balloon / robot / monster / alien` 与 4 趟正式航程 `voyage-21`～`voyage-24`
- [x] `data/story.json` 将第 7、8 章全部 4 节升级为 `playable` 并绑定对应航程
- [x] `scripts/voice-manifest.json` 追加第 7–8 章台词（`pending: true` 零 404），重建 `data/local-data.js`，升级 `sw.js`（v27）与 `DESIGN.md`

## 测试、截屏复核与本地提交
- [x] 更新 `tests/world-upgrades.test.cjs` 与 `tests/phase1-living-world.cjs` 反映全 8 章 24 趟航程可玩
- [x] 新增单元测试 `tests/ch7-8-finale.test.cjs` 并注册进 `package.json`
- [x] 新增端到端测试 `tests/ch7-8-finale.cjs` 并注册进 `tests/run-e2e.cjs`
- [x] 实机截屏复核（小镇街巷 + 星光生日岛 + 8/8 全亮总图）并跑通全量验证，本地提交

## 沿用家庭试玩项（独立，不阻塞开发）
- [ ] 零基础家庭试玩，记录第一次需要成人解释的位置
- [ ] 上游邮路与统一音色家庭试听
