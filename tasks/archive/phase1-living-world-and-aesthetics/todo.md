# 美学跃迁与 10 倍提升进度清单

## 当前优先：全面美学重构（宫崎骏 × 定格手工绘本）
- [x] 实机截屏诊断 11 个核心界面并落盘全面美学重构计划至 `tasks/plan.md` 与 `tasks/todo.md`
- [x] 重绘芦苇湾短板原画（`cove-shore`、`cove-boardwalk`、`cove-reeds`、`cove-reeds-front`）并同步 `art-manifest.json`
- [x] 重构主舞台剧场化布局、棉纸/旧铜材质系统与绘本排版层次（`style.css` / `src/reed-cove.css`）
- [x] 场景光影融合与穿帮清零：夜景精灵调色、吊桥落岸与倒影、船底阴影、码头货架归位、上游圆牌不挡栈桥、剧情圆窗特写、活水光与萤火雾气（`src/world-view.js` / `style.css`）
- [x] 重做三大视觉门面：黄昏统一开场卡、宽幅手绘羊皮卷蜿蜒月光河总图（去系统 Emoji）、双页实体手帐与齿孔邮票有声词典（去双滚动条）
- [x] 更新缓存 `sw.js`（v21）、实机截屏逐张验收（桌面 1280×800 + 手机 390×844 / 320×680 无横向溢出）并跑通全量检查与回归测试

## 路线图与归档
- [x] 归档第四章前半段与配音全量替换里程碑至 `tasks/archive/river-picnic-baskets/`
- [x] 落盘三阶段 10 倍提升总路线图至 `tasks/plan.md` 与 `tasks/todo.md`

## 阶段一：世界总图 + 有声集邮词典 + 活微缩场景与手感
- [x] 数据底座：`build-local-data.cjs` 打包 `story.json`，`GameState` 新增安全跨章重游 `jumpToQuest` 与前沿航点记录
- [x] 8 章「月光河航线总图」：`src/river-map.js`、顶栏 `Map` 入口、自由重游与一键回主线
- [x] 有声 Starters 绘本集邮词典：`src/wordbook.js` 集成至手帐双页签、9 大主题贴纸与剪影、点按真实配音校验无 404
- [x] 活微缩世界与手感：沿河曲线航行与水纹尾迹、全章节持久化装饰（彩旗/提灯/野餐桌）、送达萤火粒子与气泡、程序化河谷环境底噪（语音时自动避让）
- [x] 缓存与一致性：更新 `sw.js`（v20）、`index.html`、`data/quests.json` 双语动作表、`DESIGN.md`
- [x] 测试与验收：新增单元测试 `tests/world-upgrades.test.cjs` 与端到端用例 `tests/phase1-living-world.cjs`，实机截屏复核并跑通全量 `check / test:unit / test:e2e`（9 组单测 + 14 组端到端全通过）

## 阶段二（待启动）：主动开口回声 + 新交互原型 + 纯听辨模式
- [ ] 本地录音回声与波形反馈（「跟糖糖说一句」）
- [ ] 纯听辨模式开关（隐藏/揭示货物英文标签）
- [ ] 多件装篮（Ch4.2）与通用场景找物引擎（Ch5 方位介词）

## 阶段三（待启动）：插件化引擎 + 组合短语音频 + 动态今日急件 2.0
- [ ] `ChallengeMode` 插件架构重构与 `compile-episode.cjs` v2
- [ ] WebAudio 组合式短语音频引擎
- [ ] 跨章节动态混编「今日定制急件」

## 沿用家庭试玩项（独立，不阻塞开发）
- [ ] 零基础家庭试玩，记录第一次需要成人解释的位置
- [ ] 上游邮路与统一音色家庭试听
