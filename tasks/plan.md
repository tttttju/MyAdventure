# 第 4.2 章「河岸午餐快递（Warm Lunch Express）」主线正式落地计划

在完成三阶段 10 倍提升引擎底座（`ChallengeModes` 插件架构、编译器 v2、`PhraseAudio` WebAudio 无缝拼接与 `AdaptivePost 2.0`）后，正式将 **第 4.2 章 `ep4-2-lunch-boxes`（`voyage-16-lunch`）** 落地为可玩主线航程，首次把 `multi_basket` 多件装篮玩法与 `PhraseAudio` 组合短语引擎投入正式剧情、航线总图、有声词典与手帐闭环。

[实时清单](todo.md) · [阶段三归档](archive/phase3-scale-engine/plan.md) · [剧情圣经](../STORY.md) · [游戏设计](../DESIGN.md)

---

## 核心交付目标

1. **4 款定格手工羊毛毡午餐美食原画（透明底 WebP）**
   - 对齐 `assets/art/one-apple.webp` 与 `assets/art/one-banana.webp` 的“小藤编篮 + 手工羊毛毡实物 + 温暖绘本柔光”统一风格，生成并抠透明底转 WebP：
     - `assets/art/one-bread.webp`（面包 `bread`）
     - `assets/art/one-milk.webp`（牛奶 `milk`）
     - `assets/art/one-cake.webp`（蛋糕 `cake`）
     - `assets/art/one-juice.webp`（果汁 `juice`）
   - 同步登记至 `scripts/art-manifest.json`（标记 `"source": "manual"`），通过 `python3 scripts/generate-art.py --check`。

2. **`multi_basket` 主线完整闭环（`src/state.js` / `src/challenge-modes.js` / `game.js` / `src/basket-builder.js` / `style.css`）**
   - 将 `multi_basket` 无缝接入月光邮局标准主线流程：`mail`（选居民来信）→ `load`（主工作台内嵌精巧藤编野餐篮，点击食物装入/取出，支持纯听辨模式与 `PhraseAudio` 无缝拼接听单）→ `route`（选路）→ `bridge`（过月亮桥）→ `deliver`（送达校验多件数量）→ `mismatch`（精准缺/多提示，可回港改篮）→ `thanks`（居民欢呼 + 回声跟读 + 码头野餐陈列）→ `complete`（颁发 `Warm Lunch` 邮票，点亮完整第 4 章）。
   - `GameState.startDelivery` / `jumpToQuest` / `migrateSaved` 支持 `multi_basket` 的 `basket`（当前篮内物品数组）与 `orders`（各居民组合订单）持久化，刷新零丢失、旧存档 100% 兼容。
   - 首次送达/装篮提交接入 `Assessment` 学习观察记录，将覆盖的新 Starters 食物词（`bread`、`milk`、`cake`、`juice`）计入家长面板与有声集邮词典。

3. **正式主线航程 `voyage-16-lunch` 与数据同步**
   - `data/quests.json`：
     - 新增 `bread`、`milk`、`cake`、`juice` 四个 Starters 物品定义（含 `plural` 与 `measure` 量词）；
     - 串联 `voyage-15-fruit.nextQuest = "voyage-16-lunch"`；
     - 正式上线 `voyage-16-lunch`（3 站上游午餐快递：`Monkey` 点 `Two apples and one banana` 复用真声无缝拼接、`Elephant` 点 `One bread and one milk`、`Cow` 点 `Two cakes and one juice`），配置 `previewLabel`、`stamp: "Warm Lunch"` 与双语文案；
     - 同步 `ui.actions` 双语动作表。
   - `data/story.json`：将 `ep4-2-lunch-boxes` 更新为 `"status": "playable", "questId": "voyage-16-lunch"`，第 4 章航线总图自动展示全部 3 趟航程并支持完成整章点亮。
   - `scripts/voice-manifest.json`：规范追加 Ch4.2 原子短语与中文提示（采用项目标准 `"pending": true` 文字先上线机制，零 404，待后续统一 Seed Audio 克隆补录）。
   - `src/journal.js`、`src/wordbook.js`、`src/world-view.js`、`sw.js`（升级至 `moonlight-post-v24`）同步适配多件野餐篮明信片、有声词典新美食词与缓存。

4. **全量校验与回归**
   - 新增单元测试 `tests/ch4-lunch-express.test.cjs` 与端到端回归测试 `tests/ch4-lunch-express.cjs`。
   - 跑通 `node --check game.js`、`npm run check`、`npm run test:unit`（12 组全绿）、`npm run test:e2e`（含新增共 17 组）及实机截屏复核。
