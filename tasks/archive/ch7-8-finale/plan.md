# 第 7–8 章终章收官计划（接通森林小镇 + 星光生日庆典大结局）

在完成前 6 章（20 趟正式航程、104 项手工美术资产）后，一鼓作气完成最后两章全部 4 趟正式航程（`voyage-21` 至 `voyage-24`），实现《月光邮局 · 糖糖的月光森林》**8 / 8 全章完整可玩与大结局通关**！

[实时清单](todo.md) · [第 6 章归档](archive/ch6-sunny-beach/plan.md) · [剧情圣经](../STORY.md) · [游戏设计](../DESIGN.md)

---

## 第 7 章：接通森林小镇（Connecting the Street）

1. **ep7-1「镇口码头的接驳（`voyage-21-town-vehicles`）」**
   - `mode: 'combo_delivery'`，`region: 'upriver'`，`uniqueOrders: true`，居民 `monkey / elephant / giraffe / dog`，目标 `bus / train` × `red / blue`。
   - 新增 4 款手工羊毛毡交通工具透明底 WebP：`red-bus.webp`、`blue-bus.webp`、`red-train.webp`、`blue-train.webp`。
2. **ep7-2「从清晨到傍晚的街巷（`voyage-22-street-errands`）」**
   - 扩展 `src/scene-search.js` 支持 `sceneTheme: 'street'`（手绘定格微缩森林小镇街巷）与 `clueKind: 'place_time'`（地点 `shop / park / house / tree` × 时段 `morning / afternoon / evening` 双重对比）。
   - 3 轮任务：
     - `Bring the cake from the shop in the morning!`
     - `Bring the book from the park in the afternoon!`
     - `Bring the flower from the house in the evening!`
   - 通关颁发 `Town Pier` 火漆邮票，点亮第 7 章，总图第 7 章徽标升级为真实毛毡红巴士。

## 第 8 章终章：星光生日庆典（Moonlight Birthday Festival）

1. **ep8-1「给家人的生日礼物（`voyage-23-birthday-gifts`）」**
   - `mode: 'combo_delivery'`，`region: 'upriver'`，`uniqueOrders: true`，居民 `cow / horse / sheep / goat`，目标 `balloon / robot` × `red / blue`。
   - 新增 4 款手工羊毛毡生日玩具透明底 WebP：`red-balloon.webp`、`blue-balloon.webp`、`red-robot.webp`、`blue-robot.webp`。
2. **ep8-2「按外貌找奇幻来宾（`voyage-24-festival-finale` · 全 8 章大结局）」**
   - 扩展 `src/scene-search.js` 支持 `sceneTheme: 'festival'`（满月星光生日庆典岛舞台）与 `clueKind: 'guest'`（奇幻来宾 `monster / alien` × 外貌特征 `three eyes / big ears / long hair / big nose` 双重对比）。
   - 新增 2 款可爱定格手工羊毛毡奇幻来宾原画：`monster.webp`、`alien.webp`。
   - 3 轮大结局寻客：
     - `Give the robot to the monster with three eyes!`
     - `Give the balloon to the alien with big ears!`
     - `Give the cake to the monster with long hair!`
   - 通关颁发终章纪念火漆邮票 **`Moonlight Birthday`**，航线总图第 8 章徽标升级为真实毛毡红气球，全 8 章（8 / 8 章、24 趟航程）圆满点亮！

---

## 全量验收标准
- `node --check game.js`、`npm run check`（全量 114 项美术、全量配音清单、`local-data.js` 同步）。
- 单元测试全绿（新增 `tests/ch7-8-finale.test.cjs` 共 15 组）。
- 端到端浏览器回归全绿（新增 `tests/ch7-8-finale.cjs` 共 20 组，含 320×680 手机零溢出），实机截屏复核街巷、星光庆典岛与全 8 章点亮总图。
