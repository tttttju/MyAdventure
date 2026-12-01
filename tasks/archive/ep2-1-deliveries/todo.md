# 当前开发与验收清单

总设计与分阶段技术方案见 [项目开发计划](plan.md)；上一轮《河灯下的秘密》全部已完成开发项（A0–A4、B1–B2、C1–C2、D1–D2）已归档至 [上轮归档清单](../river-secret/todo.md)，其中未完成的 **P1 家庭隔日试玩**顺延至本清单持续跟踪。

## 一、计划治理与阶段 0（底座整备）

| 完成 | 编号 | 任务 | 验收方式 |
| --- | --- | --- | --- |
| ☑ | M0-0 | 统一计划管理（归档上轮计划至 `tasks/archive/river-secret/`，新计划与清单落盘至 `tasks/`，规范写入 `AGENTS.md`）并清理历史旧分支/工作树 | `tasks/plan.md` 与 `tasks/todo.md` 成为唯一权威计划源；历史分支与无效工作树已清理干净。 |
| ☑ | M0-1 | 清洗 `data/starters-vocab.json` 14 个畸形键并补齐 8 个缺失规划词条，重建 `data/local-data.js` | `tests/assessment.test.cjs` 通过；`totalWords` 与实际键数一致；`story.json` 规划词汇 100% 命中。 |
| ☑ | M0-2 | 新增 `scripts/check-consistency.cjs` 五文件交叉一致性校验脚本 | `node scripts/check-consistency.cjs` 零错误通过，覆盖 `story.json`、`quests.json`、`starters-vocab.json`、`art-manifest.json`、`voice-manifest.json`。 |
| ☑ | M0-3 | 整理 P1 家长隔日试玩观察速记表 `tasks/playtest-guide.md` | 涵盖独立起步、英语改变选择、主动探索与导出 JSON 指引，方便直接打印或手机对照记录。 |
| ☐ | P1 | **家庭隔日试玩并记录卡点**（承接上轮） | 收集真实儿童试玩观察与导出的 JSON，优先修复实测暴露的操作或理解卡点。 |

## 二、阶段 1（地图、装货与任务引擎数据驱动重构）

| 完成 | 编号 | 任务 | 验收方式 |
| --- | --- | --- | --- |
| ☑ | M1-1 | 抽离 `src/audio.js` 音频调度与口音管理模块 | 保留 `window.audio` 只读兼容；中断/报错/切换不误触发 `ended`。 |
| ☑ | M1-2 | 新增 `src/world-view.js` 并将 `index.html`、`style.css` 改造为动态地图点位与可变数量装货槽 | 既有送灯/送帽界面视觉与热区一致，同时支持 3+ 码头及无滤镜独立实物贴图。 |
| ☑ | M1-3 | 改造 `src/state.js` 与 `game.js` 按 `quest.mode` 数据驱动分派，消除 `quests[0]` 与 `voyage-3-frog-bag` 硬编码 | `tests/river-state.test.cjs` 与既有 `v1/v2/v3` 存档迁移全部通过；新增 `buildComboChoices` 单测通过。 |
| ☑ | M1-4 | 泛化 `src/assessment.js` 组合评估函数并扩展 `src/parent-panel.js` 组合试次明细视图 | `evaluateCoveTrial` 向后兼容；支持码头组合装货与芦苇湾双场景证据展示。 |

## 三、阶段 2A（完结第 2 章 `ep2-1-bags-and-jackets`）

| 完成 | 编号 | 任务 | 验收方式 |
| --- | --- | --- | --- |
| ☑ | M2-1 | 接入 `voyage-4-bird-invitation`（小鸟巢解锁 + `Sail to Bird` 送请柬 + 引出外套） | 从 `invitation` 可直达送达小鸟巢，不伪造听力观察，支持家长记录自发说出 `bird`；原有 `river-adventure.cjs` 断言不受破坏。 |
| ☑ | M2-2 | 接入 `voyage-5-jackets`（`bird`/`frog` 双收信人 + `yellow`/`green` × `jacket`/`bag` 三选一双信息装货） | 装货台展示 1 目标 + 1 同色异物 + 1 同物异色；首次离港记组合观察；错色/错物可返港换货或改送另一家；支持双目的地口语确认。 |
| ☑ | M2-3 | 登记第 2 章 `ep2-1` 美术（5 项）与语音（21 条）清单，新增 `scripts/generate-placeholders.py` 生成可无感替换的占位声画并更新 `data/local-data.js` | `generate-art.py --check`、`generate-voice.py --check`、`check-consistency.cjs`、`build-local-data.cjs --check` 全部通过；`--dry-run` 仅命中新增占位项。 |
| ☑ | M2-4 | 扩展单元与浏览器回归用例（`tests/ep2-1-jackets.cjs`），同步 `data/story.json`、`DESIGN.md`、`STORY.md` | `ep2-1-bags-and-jackets` 全段状态更新为 `playable`；桌面横屏与 320px 窄屏双击离线及 HTTP 均可通玩至结尾。 |

---

## 集成校验命令

```sh
node --check game.js
node tests/assessment.test.cjs
node tests/river-state.test.cjs
node scripts/build-local-data.cjs --check
node scripts/check-consistency.cjs   # 阶段 0 M0-2 落地后启用
python3 scripts/generate-voice.py --check
python3 scripts/generate-art.py --check
```

## 验收记录 · 2026-12-01

状态与评估单测、五文件一致性、离线数据同步、美术和语音检查均已通过。Chrome 五项回归覆盖旧版存档、隔日航程、芦苇湾、送请柬与组合装货。新航程在桌面与 320px 触屏分别从 HTTP 和本地文件入口试玩至两份包裹交付完成。错送后返港或改送另一家、英文与中文操作提示、语音失败、独立试玩存档及重新开始均已验证。

正式替换预检只列出新增的 5 张图与 21 条语音。已有语音 57 条命中缓存，已有图片 27 张命中缓存，另 1 张保留手工保护。P1 继续由[当前验收清单](../../todo.md)跟踪。
