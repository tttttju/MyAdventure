# 第 6 章「阳光下游海滩（Down to Sunny Beach）」主线正式落地计划

在完成第 5 章「森林学校急件」（5 / 8 章完整可玩、18 趟航程）后，正式推进 **第 6 章「阳光下游海滩」** 全部两节主线内容，扩展通用 `SceneSearch` 引擎支持海滩场景与剑桥 Starters 动作线索寻人（`running / swimming / jumping / singing`），将航线总图推进至 **6 / 8 章（20 趟航程）**。

[实时清单](todo.md) · [第 5 章归档](archive/ch5-forest-school/plan.md) · [剧情圣经](../STORY.md) · [游戏设计](../DESIGN.md)

---

## 核心交付目标

### 1. ep6-1「风筝与吉他（Kites and Guitars · `voyage-19-beach-parcels`）」
- 衔接：`voyage-18-cottage-search.nextQuest = "voyage-19-beach-parcels"`，`voyage-19-beach-parcels.nextQuest = "voyage-20-beach-actions"`。
- 玩法与结构：`mode: 'combo_delivery'`，`region: 'upriver'`，`uniqueOrders: true`，居民为草地河岸 4 位朋友（`cow`、`horse`、`sheep`、`goat`），聚焦新海滩词 `kite`、`guitar` × `blue`、`yellow`（4 候选严格满足同色异物 + 同物异色对比）。
- 4 款定格手工羊毛毡透明底 WebP 原画：`blue-kite.webp`、`yellow-kite.webp`、`blue-guitar.webp`、`yellow-guitar.webp`。

### 2. ep6-2「海滩上的小伙伴们（Who Is Jumping? · `voyage-20-beach-actions`）」
- 引擎扩展：升级 [src/scene-search.js](../src/scene-search.js) 支持 `sceneTheme: 'beach'`（手绘定格微缩阳光海滩：碧蓝海浪、金色细沙、太阳与遮阳伞）与 `clueKind: 'action'`（动作线索：`run / swim / jump / sing`，如 `"Give the ball to the dog who is running!"`），每轮内置**同动物异动作**与**同动作异动物**双重对比干扰项！
- 3 款定格手工羊毛毡海滩道具原画：`ball.webp`、`camera.webp`、`shell.webp`。
- 3 轮循序渐进的动作送达挑战：
  1. `Give the ball to the dog who is running!`
  2. `Give the camera to the duck who is swimming!`
  3. `Give the shell to the frog who is jumping!`
- 完成后记录三维动作观察（物品 + 动物 + 动词）、解锁有声词典 `kite / guitar / ball / camera / shell` 贴纸、颁发 `Sunny Beach` 火漆邮票并点亮完整第 6 章！

### 3. 全链路同步与回归验收
- 同步 `data/quests.json`、`data/story.json`（第 6 章两节升级为 `playable`）、`scripts/art-manifest.json`（104 项美术）、`scripts/voice-manifest.json`（新增台词规范标 `pending: true` 零 404）、`src/river-map.js`（第 6 章升级真实毛毡沙滩球徽标）、`data/local-data.js`、`sw.js`（v26）与 `DESIGN.md`。
- 新增单元测试 `tests/ch6-sunny-beach.test.cjs` 与端到端回归测试 `tests/ch6-sunny-beach.cjs`，实机截屏复核并跑通全量检验后本地提交。
