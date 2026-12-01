# 项目开发与协作要求（AGENTS.md）

本项目为《月光邮局 · 糖糖的月光森林》儿童英语游戏。所有开发者与 AI 助手在修改本项目时须遵守以下要求：

## 1. 本地 Git 管理（强制）
- **后续每次修改都必须进行本地 Git 管理**：每完成一项明确的功能、文档、数据或素材修改，验证通过后及时执行本地 `git add` 与 `git commit`，保持工作区干净可回溯。
- 提交信息使用清晰的约定前缀：`feat:`、`fix:`、`docs:`、`refactor:`、`test:`、`chore:`，并说明修改目的。
- 严禁将密钥（`.env*`）、临时试听/试画目录（`tmp/`）或本地导出的试玩日志提交进仓库（已在 `.gitignore` 中排除）。
- 仅在本地提交；**未经用户明确指示，不执行 `git push` 或改写历史**。

## 2. 计划与进度统一管理
- **唯一计划真源**：项目实施计划与实时进度清单统一维护在仓库内的 [tasks/plan.md](tasks/plan.md) 与 [tasks/todo.md](tasks/todo.md)。对话中产生的临时计划草稿获批后须先落盘至 `tasks/` 再推进执行，每完成一个里程碑须同步勾选 `tasks/todo.md` 并随代码提交。
- **历史里程碑归档**：每轮迭代完成后，将旧计划、清单与交接文档归档至 `tasks/archive/<里程碑名>/`，保持 `tasks/` 根目录清爽且历史可追溯。

## 3. 课程、剧情与素材一致性
- **主设计文档**：[DESIGN.md](DESIGN.md)；**主线剧情圣经**：[STORY.md](STORY.md) 与 [data/story.json](data/story.json)。
- **词汇对齐**：游戏教学目标词须对照 [data/starters-vocab.json](data/starters-vocab.json)（源自 Cambridge Pre A1 Starters 2025 词表绘本）。
- **数据驱动**：新增航程/居民/物品优先通过 [data/quests.json](data/quests.json)、[scripts/voice-manifest.json](scripts/voice-manifest.json) 与 [scripts/art-manifest.json](scripts/art-manifest.json) 配置，不硬编码。

## 4. 提交前校验
修改代码、配置或素材后，提交前按改动范围运行对应检查：
- `node --check game.js`
- `python3 scripts/generate-voice.py --check`
- `python3 scripts/generate-art.py --check`
- 若已落地 `scripts/check-consistency.cjs`，运行 `node scripts/check-consistency.cjs`
- 若环境具备 Playwright，运行 `tests/river-trip.cjs`。
