# 项目开发计划 · 底座整备、数据驱动重构与第 2 章 `ep2-1` 收官

> 状态：开发已完成，P1 家庭试玩转入当前清单 · 更新日期：2026-12-01
> 实时执行清单：[todo.md](todo.md) · 上轮归档：[《河灯下的秘密》计划](../river-secret/plan.md) / [清单](../river-secret/todo.md)
> 关联设计：[DESIGN.md](../../../DESIGN.md) · [STORY.md](../../../STORY.md) · [data/story.json](../../../data/story.json)

---

## 一、项目当前基线

截至本地提交 `a509133`（`master`），上一轮《河灯下的秘密》全部开发与集成任务（A0–A4、B1–B2、C1–C2、D1–D2）均已合入并验收通过：

- **可玩剧情**：第 1 章《点亮月光河》2 节完整可玩（送灯 `voyage-1-lamps`、次日送帽 `voyage-2-hats`）；第 2 章 `ep2-1-bags-and-jackets` 已完成首段 `frog-bag`（芦苇湾找包 `voyage-3-frog-bag`，止于拆出小鸟生日邀请函）。
- **词汇与资产**：对齐 Cambridge Pre A1 Starters 2025（当前可玩覆盖 9 词：`duck`, `bear`, `lamp`, `hat`, `blue`, `red`, `frog`, `bird`, `bag`）；正式素材 28 项 WebP + 57 条语音（`en-GB` + 普通话）。
- **待承接项**：上轮 **P1 家庭隔日试玩**尚未执行，顺延至本轮 [todo.md](todo.md) 持续跟踪。
- **已知技术债与扩展瓶颈**：
  1. `data/starters-vocab.json` 含 14 个 PDF 提取畸形键，导致 `data/story.json` 中 17 处规划词条无法命中校验；尚缺五文件交叉校验脚本；
  2. `index.html` 与 `game.js` 硬编码了 `duck`/`bear` 地点、2 槽货柜、`quests[0]` 与 `voyage-3-frog-bag`，制约第 2 章后半段与第 3 章多码头扩展。

---

## 二、本轮交付目标与协作方式

- **交付范围**：**阶段 0（底座整备）→ 阶段 1（引擎数据驱动重构）→ 阶段 2A（完结第 2 章 `ep2-1`：小鸟送邀请函 + 黄/绿外套双信息装货）**。
- **协作方式**：**单线顺序交付**，每个里程碑验证通过后即做一次清晰的本地 Git 提交（仅本地提交，不自动推送）。
- **声画策略**：**占位先行、正式无感替换**——在 `scripts/art-manifest.json` 与 `scripts/voice-manifest.json` 登记完整正式 Prompt 与台词，通过本地脚本生成高辨识度占位 WebP 与可触发 `ended` 的短 MP3，不写正式 lock hash；后续配置 API Key 后直接运行 `generate-art.py` / `generate-voice.py` 即可精准替换占位文件、不重生成已有 28 张正式图与 57 条正式语音。

```mermaid
flowchart LR
  M0["阶段 0：词表清洗 + 五文件校验 + 试玩包"] --> M1["阶段 1：地图/装货/音频/评估 数据驱动重构"]
  M1 --> M2A["阶段 2A-1：voyage-4 小鸟送邀请函"]
  M2A --> M2B["阶段 2A-2：voyage-5 黄/绿外套与书包（颜色×物品）"]
  M2B --> M2C["阶段 2A-3：占位声画校验 + 完整回归与文档同步"]
```

---

## 三、分阶段技术设计

### 阶段 0：底座整备、词表清洗与一致性校验

1. **词表清洗（`data/starters-vocab.json`）**
   - 清理 14 个畸形键：移除/归并残缺尾括号项（`alphabet)`, `apartment)`, `chips)`, `equipment)`, `favorite)`, `name)`, `soccer)`, `sweet(s))`），规范化带括注词条为标准基词键（`catch`, `fish`, `sheep`, `teddy`, `keyboard`, `mouse`）；
   - 补齐 `data/story.json` 使用但缺失的正版 Starters 词条：`two`, `three`, `four`, `five`, `in`, `on`, `run`, `foot`；
   - 更新 `totalWords` 并运行 `node scripts/build-local-data.cjs` 重建 `data/local-data.js`。
2. **五文件一致性自动校验（新增 `scripts/check-consistency.cjs`）**
   - 一键核对 `data/story.json` → `data/quests.json` → `data/starters-vocab.json` → `scripts/voice-manifest.json` → `scripts/art-manifest.json`：
     - 词表无畸形键且 `totalWords` 与实际键数一致；
     - 剧情表所有 `newVocab` / `reviewVocab` 全部命中 Starters 词表；
     - 所有 `playable` 节/段及非空 `questId` 在 `quests.json` 中存在对应配置；
     - `quests.json` 引用的所有美术路径与语音键在两份 manifest 及磁盘中完整非空。
3. **家庭隔日试玩速记包（新增 `tasks/playtest-guide.md`）**
   - 围绕 [DESIGN.md](../../../DESIGN.md) 三项观察目标（独立起步、英语改变选择、主动探索与隔日回访）提供一页纸家长记录表与导出 JSON 指引。

---

### 阶段 1：地图、装货、音频与任务引擎数据驱动重构

> **兼容性红线**：保持 `window.state`、`window.audio`（只读 getter）、`window.fresh`、`window.activeQuest`、`window.confirmReturn` 及现有 DOM `aria-label` / `data-place` / class 契约不变，确保 `tests/river-trip.cjs`、`tests/river-adventure.cjs`、`tests/river-startup.cjs`、`tests/reed-cove.cjs` 与所有 `v1`/`v2`/`v3` 旧档 100% 兼容。

1. **音频模块抽离（新增 `src/audio.js`）**
   - 抽离播放控制、自然 `ended` 判定保护、口音切换读写，供主流程与所有子场景共用。
2. **动态地图与装货槽渲染（新增 `src/world-view.js`，更新 `index.html`、`style.css`）**
   - `residents` 增加横/竖屏坐标与灯效配置，动态挂载 `.place` 与 `.shine`，按已解锁与当前任务控制显示；
   - `#dockGoods` 改为动态渲染任意数量货物（2 件单维颜色或 3 件颜色×物品混合实物）；独立透明贴图货物使用 `.cargo-art.direct` 禁用旧版 CSS 色相滤镜。
3. **状态与任务流解耦（更新 `src/state.js`、`game.js`）**
   - 扩展 `state` 默认字段（维持 `version: 3` 向后兼容）：`unlockedResidents`、`completedQuests`、`comboChoices`、`birdInvited`；
   - 新增通用 `buildComboChoices(quest, target)` 生成 `[target, 同色异物, 同物异色]` 并独立洗牌落盘；
   - `game.js` 消除 `quests[0]` 和 `voyage-3-frog-bag` 硬编码，统一按 `quest.mode`（`all_residents` / `review_single` / `reed_cove` / `fixed_parcel` / `combo_delivery`）分派。
4. **组合评估泛化（更新 `src/assessment.js`、`src/parent-panel.js`）**
   - 抽出通用 `evaluateComboTrial(trial, priorCommitment)`（保留 `evaluateCoveTrial` 别名兼容），同时支撑芦苇湾交还与码头双信息装货；
   - 家长面板扩展展示全部组合试次明细（目标、三件候选、首次选择、错因、帮助类型）与后续关卡快速试玩入口。

---

### 阶段 2A：完结第 2 章 `ep2-1-bags-and-jackets`

1. **Segment B · `voyage-4-bird-invitation`（小鸟送邀请函，`mode: "fixed_parcel"`）**
   - 紧接 `voyage-3-frog-bag` 的 `invitation` 阶段：保留 `Journal` 与 `Play again`，新增主按钮 **`Sail to Bird`**；
   - 解锁新居民 `bird`（`Bird’s Nest`），船头挂上邀请函自动出航过月牙吊桥送达小鸟巢；
   - 不对无选择包裹捏造听力观察（家长面板保留“我听到孩子自发说了 bird”记录入口）；交付后小鸟致谢并引出被风吹散的外套，解锁 `voyage-5-jackets`。
2. **Segment C · `voyage-5-jackets`（黄/绿外套与书包，`mode: "combo_delivery"`）**
   - **目标新词**：`jacket`、`yellow`、`green`；**复现词**：`bag`、`bird`、`frog`；
   - 两位收信人 `bird` 与 `frog` 各自随机请求 `yellow`/`green` 的 `jacket`/`bag`（如 `"A yellow jacket, please."`）；
   - 打开信件进入装货时提供 **3 件打乱实物**（目标 + 同色异物 + 同物异色），支持离港前换货、重听、中文提示与灯泡答案提示；出航时双目的地由船长问 `"Where to?"`，可指图或由家长确认口语；
   - 首次离港时调用 `evaluateComboTrial()` 记录一次组合观察；交付错物/错色时居民重述完整英文请求，支持返港换货或改送另一位居民。
3. **占位声画与清单更新**
   - 在 `scripts/art-manifest.json` 登记 5 项新美术（`bird`, `yellow-jacket`, `green-jacket`, `yellow-bag`, `green-bag`）；
   - 在 `scripts/voice-manifest.json` 登记 `bird_en` 角色与 21 条中英文语音；
   - 新增 `scripts/generate-placeholders.py` 生成缺失占位文件并刷新 `assets/voice/index.json` 与 `data/local-data.js`；
   - 更新 `data/story.json`（`ep2-1-bags-and-jackets` 全部置为 `playable`）、`DESIGN.md`、`STORY.md` 与 `tasks/todo.md`。

---

## 四、验收与提交规划

### 必跑校验命令
```sh
node --check game.js src/audio.js src/world-view.js src/state.js src/assessment.js src/parent-panel.js
node tests/assessment.test.cjs
node tests/river-state.test.cjs
node scripts/build-local-data.cjs --check
node scripts/check-consistency.cjs
python3 scripts/generate-voice.py --check
python3 scripts/generate-art.py --check
```
- 浏览器回归（具备 Playwright + Chrome 时）：复跑既有 4 项回归脚本 + 新增 `tests/ep2-1-jackets.cjs`；
- 正式替换预检：`python3 scripts/generate-art.py --dry-run` 与 `python3 scripts/generate-voice.py --dry-run` 仅命中新增占位项，原有 28 张正式图与 57 条正式语音全部保持 `cached`。

### 里程碑提交粒度
1. `docs: 归档上轮计划并将本轮实施计划统一纳入 tasks 管理`（本次，不改代码）
2. `chore: 清洗 Starters 词表并新增五文件一致性校验与试玩模板`（阶段 0）
3. `refactor: 抽离音频与动态地图渲染，重构数据驱动任务与组合评估引擎`（阶段 1）
4. `feat: 新增小鸟送邀请函与黄绿外套双信息航程及占位声画`（阶段 2A 功能）
5. `test: 补齐第 2 章 ep2-1 组合装货与状态恢复用例并同步设计文档`（阶段 2A 测试与文档）

---

## 五、中长期路线图（待本轮与 P1 试玩完成后排期）

- **阶段 2B（`ep2-2-festival-outfits`）**：补齐其余 6 件服饰与 6 种颜色，视试玩反馈决定是否补齐 `en-US` 双口音。
- **阶段 3（第 3 章《热闹的新码头》）**：开放上游 3–4 个动物码头与大小/长短形容词，按真实试玩情况评估是否需要轻量口语识别辅助。
- **阶段 4（第 4–8 章）**：按 [STORY.md](../../../STORY.md) 依次推进数量计数野餐篮（Ch4）、屋内方位介词寻物（Ch5）、海滩动作识人（Ch6）、小镇交通时段接驳（Ch7）与外貌线索生日庆典大结局（Ch8）。
