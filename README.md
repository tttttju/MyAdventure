# 月光邮局 · 糖糖的月光森林

面向 6～7 岁儿童的英语听说小游戏：孩子在月光森林里当小邮差，听懂居民的英文留言才能送对货物。双击 `index.html` 即可游玩，无需安装或联网，进度保存在浏览器本机。

## 运行

- **直接游玩**：双击 `index.html`，或任意静态服务器（如 `npm run serve` 后访问 <http://127.0.0.1:8793/>）。
- **第三章试玩**可从家长面板进入「上游的新邻居」或「草地河岸的来信」。**第四章试玩**为「数一数水果篮」或「午餐前的果子」。预览只使用当前标签页的进度。直接入口为 `index.html?preview=voyage-9-docks`、`index.html?preview=voyage-11-docks`、`index.html?preview=voyage-14-fruit`、`index.html?preview=voyage-15-fruit`。芦苇湾入口为 `index.html?preview=reed-cove`。
- **每日邮路**在完成组合投递后开放。选择 Daily Post 复习已完成的邮袋，或继续下一趟主线。家长面板显示推荐重点与最近七个学习日的独立听辨记录。
- 存档在浏览器 localStorage；家长面板（右下角「家长」）可回顾观察、导出 / 导入 JSON、重新开局。

## 开发与校验

```bash
npm run check      # 剧情/词汇/素材一致性 + local-data 同步 + 语音、美术清单校验
npm run test:unit  # 存档迁移、评估规则等单元测试
npm run test:e2e   # Playwright 全量浏览器回归（需本机 Chrome）
npm run serve      # 本地静态服务，供手动试玩与回归
```

改动 `data/quests.json` 等数据源后须运行 `node scripts/build-local-data.cjs` 重新生成 `data/local-data.js`（一致性校验会检查同步）。协作规范、提交要求见 [AGENTS.md](AGENTS.md)。

## 文档与结构

- [DESIGN.md](DESIGN.md)：玩法设计唯一真源（邮路规则、帮助与记录逻辑）。
- [STORY.md](STORY.md) + [data/story.json](data/story.json)：八章主线剧情圣经与结构化剧情树。
- [data/quests.json](data/quests.json)：玩法引擎读取的航程、居民、货物与台词配置。
- [scripts/](scripts/)：`generate-voice.py` / `generate-art.py` 按清单增量生产语音与美术；`check-consistency.cjs` 提交前校验。
- [tasks/plan.md](tasks/plan.md) · [tasks/todo.md](tasks/todo.md)：当前计划与验收清单；双击 [tasks/progress-3d.html](tasks/progress-3d.html)（或访问 `/tasks/progress-3d.html`）可打开 **3D 月光森林研发进度沙盘**（改动清单后运行 `npm run build:progress` 同步离线数据包）。
- 词汇基线：[data/starters-vocab.json](data/starters-vocab.json)（Cambridge Pre A1 Starters 2025）。
