# 第 5 章「森林学校急件（Post for Forest School）」主线正式落地计划

在完成第 4.2 章「河岸午餐快递」并点亮完整第 4 章后，正式推进 **第 5 章「森林学校急件」** 全部两节主线内容，让 8 章航线总图推进至 5 / 8 章可玩与完整点亮，同时将阶段二构建的 `SceneSearch` 方位介词引擎正式接入主线剧情与学习评估闭环。

[实时清单](todo.md) · [Ch4.2 归档](archive/ch4-lunch-express/plan.md) · [剧情圣经](../STORY.md) · [游戏设计](../DESIGN.md)

---

## 核心交付目标

### 1. ep5-1「海报与文具包（Posters and Pencils · `voyage-17-school`）」
- 衔接：`voyage-16-lunch.nextQuest = "voyage-17-school"`，`voyage-17-school.nextQuest = "voyage-18-cottage-search"`。
- 玩法与结构：`mode: 'combo_delivery'`，`region: 'upriver'`，`uniqueOrders: true`，居民为上游 4 座栈桥老朋友（`monkey`、`elephant`、`giraffe`、`dog`），目标词汇聚焦 `book`、`ruler` × `green`、`blue`（4 候选严格满足同色异物 + 同物异色对比）。
- 4 款定格手工羊毛毡透明底 WebP 原画：`green-book.webp`、`blue-book.webp`、`green-ruler.webp`、`blue-ruler.webp`。

### 2. ep5-2「找找屋里的小物件（Where Is the Clock? · `voyage-18-cottage-search`）」
- 玩法与结构：正式将 `mode: 'preposition_search'`（[src/scene-search.js](../src/scene-search.js)）接入主线状态流（`phase: 'search'`）与评估闭环！
- 3 轮循序渐进的方位介词寻物（覆盖 `under`、`in`、`next to`、`on` 全部 4 个 Starters 方位词，每轮内置同物不同方位 + 同方位不同物双重对比干扰项）：
  1. `Find the clock under the table!`
  2. `Find the radio in the box!`
  3. `Find the flower next to the box!`
- 3 款定格手工羊毛毡透明底 WebP 原画：`clock.webp`、`radio.webp`、`flower.webp`。
- 完成 3 轮寻物后自动进入 `complete`、记录 `search_found` 观察与明信片、颁发 `Forest School` 邮票，并在航线总图正式点亮完整第 5 章！

### 3. 全链路同步与回归验收
- **数据与清单**：同步 [data/quests.json](../data/quests.json)、[data/story.json](../data/story.json)（第 5 章两节均升级为 `playable`）、[scripts/art-manifest.json](../scripts/art-manifest.json)（97 项美术）、[scripts/voice-manifest.json](../scripts/voice-manifest.json)（新增台词规范标 `pending: true` 零 404）、[data/local-data.js](../data/local-data.js) 与 [sw.js](../sw.js)（升级至 `moonlight-post-v25`）。
- **一致性门禁**：扩展 `scripts/check-consistency.cjs` 支持 `preposition_search` 航程校验。
- **测试与复核**：新增单元测试 `tests/ch5-forest-school.test.cjs` 与端到端回归测试 `tests/ch5-forest-school.cjs`，实机截屏复核桌面 `1280×800` 与手机 `390×844` / `320×680`，跑通全量 `check / test:unit / test:e2e`。
