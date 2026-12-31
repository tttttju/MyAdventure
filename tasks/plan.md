# 月光邮局 · OPPO Pad Mini 原生壳与 Starters 482 词 100% 覆盖方案

[3D 进度沙盘](progress-3d.html) · [执行清单](todo.md) · [上一轮归档](archive/listening-mastery-v1/plan.md) · [游戏设计](../DESIGN.md) · [剧情圣经](../STORY.md) · [Starters 词表](../data/starters-vocab.json) · [家庭试玩指南](playtest-guide.md)

> 状态：全部本机 Web 与原生壳工程批次（Phase 0/1、护眼时间守护、Phase 2 P21–P24、Phase 3 P31–P34、Phase 4 P41–P44）已全部完成！全 16 章 56 趟航程完整可玩，Starters 482 词达成 **482/482（100%）规划且脚本化可玩**，实证上线 **469/482（97.3%）**（**L1 344/344 100%、L2 99/99 100%、L3 26/39 实录 + 13/13 双口音/语流脚本就绪**），全 16 章 344/344 个 L1 跨日复习与家庭保留组过滤闭环完成；后续待第二季正式音画批量生成与 OPPO Pad Mini 真机/家庭实测（P05/P14/E02–E04 及各真机检查点）。

---

## 一、核心目标与战略转向

在第一季全 8 章（24 趟航程、114 项毛毡原画、770 条双口音配音）及真习得证据链（A1–A3、B1–B3、C1–C2、D）全部完成的基础上，本轮确立两项协同升级：

1. **核心运行环境转向 Android Pad（OPPO Pad Mini 旗舰平板，原生离线 APK）**
   - 彻底解除 iPadOS Safari / 静态 PWA 的缓存容量上限、HTTPS 侧载限制、系统静音盲区与浏览器语音识别不稳定等底层瓶颈；
   - 保留 100% 现有纯前端核心引擎（Mac 浏览器开发、单元测试与 Playwright 回归照常运行），以极简 Kotlin + Android WebView 原生壳承接端侧离线 AI、真全屏与本地持久化。
2. **实现 Cambridge Pre A1 Starters 2025 全词表 482 / 482（100%）真覆盖**
   - 严守 [AGENTS.md](../AGENTS.md) 五维儿童设计红线：**以“英语用来办事”推进，不做孤立单词卡刷题；绝不强制开口或做发音打分；不以堆砌新词替代旧词巩固；纯本地离线零上传。**
   - 通过「第一季（现有 8 章 · 85 词完整闭环）+ 第二季：星光群岛邮路（新增 8 章 · +397 词渐进解锁）」的结构，兼顾 6–7 岁儿童的通关节奏与长期跨日习得。

---

## 二、目标硬件基线与双机协作工作流

### 1. 目标设备：OPPO Pad Mini（最新款）

| 硬件维度 | 规格基线 | 针对性架构设计 |
|---|---|---|
| **芯片与内存** | 骁龙 8 Gen 5（3nm，3.8GHz Oryon）+ 8/12GB LPDDR5X | 端侧离线 AI 算力充裕，可直接运行中高质量离线 ASR 与神经 TTS，推理延迟压在 **< 150ms** |
| **本地存储** | 256GB / 512GB | 整包 APK（全 482 词音频 + 贴片原画 + 离线 ASR/TTS 模型约 **250–350MB**）占比不足 0.15%，零网络依赖秒开 |
| **屏幕与边框** | 8.8 英寸 3:2 比例 2520×1680 OLED 144Hz，279g，2.99mm 极窄边框 | 3:2 最贴合实体绘本摊开比例（横屏主视口约 `840×560` CSS dp，兼顾竖屏）；左右握持边缘额外留白防大拇指误触 |
| **系统与手写笔** | Android 16 / ColorOS 16 + OPPO Pencil（万级压感） | 遵循 Android 16 Edge-to-Edge（`WindowInsetsCompat` 注入安全区）与侧滑返回拦截；学校画室通过 Pointer Events 支持手写笔与手指双输入 |

### 2. 双机协作编译工作流（适配主力 Mac 无 Android SDK 现状）

- **主力开发机（当前 Mac）**：负责 100% Web 核心游戏引擎、`window.NativeBridge` 协议与浏览器降级/Mock 调试层、482 词覆盖率门禁、全套单元测试与 Playwright E2E（含 8.8" 3:2 视口回归），以及零魔法的 `android/` Kotlin + Gradle Wrapper 源码和 `npm run android:sync` 资源同步脚本。
- **Android 编译机（其他具备 JDK / Android SDK 的开发设备）**：拉取仓库后执行标准两步命令即可出包并装入平板：
  ```bash
  npm run android:sync && cd android && ./gradlew assembleDebug
  ```
- **可选云端编译兜底**：Phase 0 可视需要附带手动触发的 `.github/workflows/android-apk.yml`（`workflow_dispatch`），无须本地环境即可在云端产出 Debug APK。

---

## 三、词汇基线审计与「100% 真覆盖」三级标准

### 1. 当前冻结基线（基于 `f76903a`）

- 词表真源：[data/starters-vocab.json](../data/starters-vocab.json) 共 **482 词**（9 大官方主题 + 通用词）。
- 当前已覆盖：**85 词（17.6%）**
  - 有声集邮词典实体词（[src/wordbook.js](../src/wordbook.js)）：**69 词**（18 动物居民 + 35 Starters 物品 + 16 颜色/尺寸/数量属性）
  - 场景听辨专项目标（[data/quests.json](../data/quests.json) `learningTargets` 57 项 / 56 去重词，补集）：**16 词**（4 方位介词、3 动作、3 地点、3 时间、3 外貌部位）
- 待补齐：**397 词**，按语言性质自然分为 5 类：
  1. 具象实体名词（~185 词）：蔬果三餐、8 房间与家具、学校文具、运动乐器、交通街道、身体部位、家庭成员、剩余动物与服饰。
  2. 视觉动作与形容词（~85 词）：高频动作动词、表情/状态形容词、剩余数字（`four`/`five`）与空间介词（`behind`/`between`/`in front of`）。
  3. 语法与功能词（~86 词）：人称/物主代词、指示代词、疑问词、连词、虚词与高频功能动词。
  4. 交际寒暄与话语标记（~22 词）：`hello/goodbye/sorry/pardon/don't worry/please/thank you/me too/well done/hooray` 等。
  5. 官方考纲人名（19 词）与词表同义/双拼项：`Alex`–`Tom` 19 人；以及 `mouse`↔`mouse/mice`、`foot`↔`foot/feet`、`television/tv`↔`tv/television`、`rubber`↔`eraser`、`lorry`↔`truck`、`gray`↔`grey`、`shop`↔`store` 等。

### 2. 三级达标标准（482 / 482 零水分、零虚假掌握）

| 层级 | 适用词类 | 预计词数 | 游戏内达标要求 | 证据与报告归因 |
|---|---|---|---|---|
| **L1 · 独立听辨考核词** | 全部具象名词、视觉形容词、动作动词、方位介词、数字、时间、可做信息差对比的代词/指示词/疑问词 | **~360 词** | 必须拥有防泄题最小对立题（2×2 或单变量双选，守护 `listenOnly`），纳入跨日 1/3/7/14 天间隔复习与迁移变式 | 计入“独立听辨掌握率” |
| **L2 · 真实交际与指令词** | 19 位官方人名、可操作指令动词（`open/close/pick up/tick/cross/spell/count`）、礼貌对话应答（`sorry/don't worry/how old/whose`） | **~90 词** | 通过专属邮差玩法完成真实信息差任务（按人名与外貌分拣邮件、按口令整理柜台/勾画明信片、听语境回应或离线口语触发） | 计入“语境运用 / 听懂指令 / 主动表达” |
| **L3 · 语流浸润与双口音映射词** | 纯虚词/连词/感叹词（`a/an/the/of/to/oh/well/so/then`）、英美拼写/复数/同义双词条（`rubber↔eraser`、`lorry↔truck`、`gray↔grey`、`foot↔foot/feet`） | **~32 词** | ① 结构化登记在正式台词中并追踪真实完整播音接触频次；② 切换 en-GB / en-US 口音时真实切换对应词（如英式 `rubber/lorry` ↔ 美式 `eraser/truck`） | 计入“双口音 / 语境覆盖”，不虚标“独立考对” |

三层合计 **482 / 482 = 100%**，由 `scripts/check-consistency.cjs` 新增 `vocab-coverage` 门禁强制校验，杜绝“纸面登记但游戏里玩不到”的幽灵词。

---

## 四、技术架构：Web 核心引擎零重写 + 极简 Kotlin 原生壳

```text
┌──────────────────────────────────────────────────────────┐
│  现有 Web 核心引擎（index.html / game.js / src/*.js）     │
│  · 100% 保留原有开发、单测与 Playwright E2E 回归体系      │
│  · 通过统一 window.NativeBridge 接口探测并调用安卓能力    │
│  · 普通浏览器/无头测试环境自动降级为 Web 实现与 Mock 桩   │
└───────────────────────────┬──────────────────────────────┘
                            │ JavascriptInterface（5 个轻量桥接）
┌───────────────────────────▼──────────────────────────────┐
│  Android Pad 原生薄壳（android/ · Kotlin + WebView）      │
│  1. LocalAssets ：WebViewAssetLoader 直读 APK 本地资源    │
│  2. AudioBridge ：AudioManager 实时静音/音量检测 + 变速慢放│
│  3. OfflineASR  ：Sherpa-ONNX (Silero VAD + Whisper Base  │
│     / Moonshine int8 + 关卡热词偏置)，纯内存离线不落盘    │
│  4. OfflineTTS  ：Sherpa-ONNX (Kokoro-82M int8 en-GB/US)  │
│     配合 PhraseAudio v2，为跨日迁移新组合提供离线兜底发声 │
│  5. Storage & UI：应用私有目录持久化 + 家长周报导出 +     │
│     Android 16 沉浸全屏、窄边安全区与防误滑返回拦截       │
└──────────────────────────────────────────────────────────┘
```

### 隐私与儿童安全硬约束（端侧 AI 红线）
- **100% 离线本地运行**：APK 不申请无关联网/定位/相册/摄像头权限（默认仅在用户主动开启口语时请求 `RECORD_AUDIO`），ASR 音频帧仅在内存即时推理并释放，不写文件、不上传云端。
- **零发音打分、绝不强制开口**：端侧 ASR 仅判断“是否表达了关键语义信息（如物品、颜色、数量、收件人）”，识别不清时由糖糖温柔追问或随时改点图通关；关闭麦克风仍可 100% 通关全部 16 章。

---

## 五、内容与玩法架构：第二季「星光群岛邮路」+ 3 套新插件引擎

### 1. 章节组织与渐进词典
- **第一季（现有 Ch1–Ch8 · 85 词）**：保持完整剧情闭环、旧存档与 E2E 零破坏，新手孩子可在 2–4 周内体验满月庆典结局。
- **第二季：星光群岛邮路（新增 Ch9–Ch16 · +397 词）**：在月光河航线总图（[src/river-map.js](../src/river-map.js)）中作为第二张可切换航图（支持家长在面板中按孩子水平自由解锁/预演）。
- **有声全图鉴渐进展开**：[src/wordbook.js](../src/wordbook.js) 升级覆盖 9 大主题全 482 词，但儿童界面**仅展示已解锁章节对应的图鉴格**，避免一上来看到 482 个灰格子造成压迫感；家长面板展示完整 `X / 482` 及 L1/L2/L3 细分进度。

### 2. 玩法引擎矩阵（依托 [src/challenge-modes.js](../src/challenge-modes.js) 插件化注册）

| 引擎（复用 / 新增） | 负责覆盖的 Starters 词类 | 真实邮差信息差玩法（零单词卡、无泄题） |
|---|---|---|
| **复用 `combo_delivery`** | 新动物、剩余服饰、交通工具、玩具、`clean/dirty`、`open/closed`、`new/old`、`gray/grey` | 2×2 完整四格听信装货与单变量初学双选 |
| **复用 `multi_basket`** | 全部剩余蔬果/主食/饮品/零食、`four/five`、`some / a lot of / lots of` | 森林农贸厨房早/午/晚餐篮多件配餐 |
| **复用 `scene_search`** | 8 个居家房间与 20+ 家具、`behind / between / in front of`、运动场/海滩 25+ 动作动词 | 贴片动态布景寻物与动作寻人，同物异位/同位异物严格对比 |
| **新增 `who_whose_mail`** | 19 位官方人名、家庭树称谓、身体五官、表情（`happy/sad/angry`）、人称与物主代词（`he/she/they/his/her/their/mine/yours/hers/ours/theirs/who/whose`） | **小镇家庭邮筒与失物招领**：双人/群体同场，听线索区分归属或收礼人（如 `"Whose teddy is this? It's hers!"` / `"Give it to Ben. He has a big nose and he is happy."`） |
| **新增 `near_far_desk`** | 指示代词（`this/that/these/those/here/there`）、操作与学校动词（`open/close/pick up/put/tick/cross/line/colour/draw/write/count/add/alphabet/spell`）、`can/can't`、`how many` | **糖糖的邮局整理台 & 邮戳画板**：近/远与单/复数双区操作，支持手指与 OPPO Pencil 压感勾画、涂色、连线与字母拼贴 |
| **新增 `dialogue_reply`** | 交际寒暄与礼貌应答（`hello/hi/goodbye/see you/sorry/pardon/don't worry/please/thank you/me too/well done/how old/would like/like/love`） | **码头回信对话站**：居民发出真实场景话语，孩子可纯听辨选合理回应，或通过离线 ASR 直接开口回答触发剧情 |
| **升级 `echo_speak`** | 全 482 词高价值实词与短语的主动口语迁移 | 接入 OPPO Pad Mini 端侧离线 ASR（带关卡热词偏置），反向派单 300ms 内实时响应，并保留指图兜底 |

### 3. 防膨胀音画生产管线
- **语音（组合式 + 端侧兜底）**：保留全 482 词原子词块精录（含单复数与英美双词差异）+ 每章高光剧情精录；跨日迁移与自由组合由 `PhraseAudio v2` 无缝拼接 + Android 端侧 `Kokoro-82M` 离线 TTS 兜底，彻底消灭“缺题音/缺变式”。
- **美术（复用底图 + 透明毛毡贴片）**：居家 8 房间、教室、运动场、街道等共绘制 **10–12 张**高精绘本底图 + **~200 张**透明底毛毡物件/人物/动作贴片，动态层叠实现程序化无泄题随机布景，保持宫崎骏定格手工质感统一。

---

## 六、五阶段实施路线与家庭验证衔接

| 阶段 | 范围与核心交付 | 覆盖词汇里程碑 |
|---|---|---|
| **承接 · 第一季家庭试玩（E02–E04）** | 承接上一轮未执行的真人家庭观察；Phase 0 产出首个 APK 后直接装入 OPPO Pad Mini 开展线下 21 天真人试玩与校准 | 验证第一季 85 词真实留存 |
| **Phase 0 · 原生壳与 482 词底座** | `window.NativeBridge` 协议与降级层；`android/` 轻量 Kotlin WebView 壳（离线加载 + 静音检测 + 本地存档 + Android 16 全屏/窄边防误触）；`npm run android:sync`；8.8" 3:2 视口调优与 Playwright 回归；`vocab-coverage` 482 词三级门禁 + 现有场景 ~30 漏标词归位 | **85 → ~115 词**（并产出首个可装平板 APK） |
| **Phase 1 · 端侧离线语音引擎** | 集成 Sherpa-ONNX 离线 ASR（热词偏置 + 语义容错）与 Kokoro-82M 离线 TTS 兜底；接通 `echo-speak.js` / `audio.js` / `phrase-audio.js`；OPPO Pad Mini 真机童声实测 | 夯实 115 词“听辨 + 主动说 + 无限变式”闭环 |
| **Phase 2 · 第二季 Ch9–Ch11（生活与美食）** | **Ch9 森林农贸厨房**（全蔬果三餐与 `some/a lot of`）；**Ch10 河岸小屋大扫除**（8 房间/家具/`behind·between·in front of`/`clean·dirty`）；**Ch11 动物园与衣帽间新客**（剩余动物/服饰/状态词） | **~115 → ~230 词** |
| **Phase 3 · 第二季 Ch12–Ch14（学校、运动与交通）** | **Ch12 森林学校画室**（上线 `near_far_desk` 与手写笔/手指邮戳画板）；**Ch13 阳光运动会与音乐会**（球类/乐器/25+ 动作）；**Ch14 环岛交通枢纽**（全交通工具与驾驶动词） | **~230 → ~350 词** |
| **Phase 4 · 第二季 Ch15–Ch16（家人、人名与交际收官）** | **Ch15 小镇家庭与 19 位邮友**（上线 `who_whose_mail`）；**Ch16 星光邮局嘉年华**（上线 `dialogue_reply` + L3 语流与双口音收口）；`vocab-coverage` 482/482 全绿 | **~350 → 482 词（100%）** |

详细任务拆分、依赖关系与验收标准见 [执行清单](todo.md)。每个阶段均保持独立可玩、独立提交，不在未完成单阶段验收前堆砌下一阶段内容。

---

## 七、护眼与游戏时间守护方案（单次 15 分钟 / 每日 1 小时）

为落实 [AGENTS.md](../AGENTS.md) 健康使用与儿童视力保护红线，在不引入倒计时焦虑、不破坏英语习得证据链的前提下，新增纯本地双端一致的时间守护系统（2026-12-31 获批实施，分支 `feat/playtime-limit`）：

| 维度 | 确定规格 |
|---|---|
| **硬上限默认值** | 单次连续游玩 **≤ 15 分钟**；单日累计游玩 **≤ 60 分钟**（本地自然日 `YYYY-MM-DD`，跨午夜自动归零并归档近 7 日统计）。 |
| **强制休息间隔（Cooldown）** | 单次满 15 分钟后默认休息 **10 分钟**（家长面板可调 5 / 10 / 15 分钟）。离开或暂停不足该间隔再返回继续累加本次时长；满 10 分钟后本次连续时长归零重算。 |
| **有效计时与静置停表** | 仅在点击「开始送信 Play」进入游戏且前台活跃时累加；开场封面、后台/锁屏、暂停弹窗、家长面板、休息锁屏及 **连续无操作 ≥ 2 分钟**（且无语音播放）均自动暂停计时；`?preview=` 试玩/原型默认豁免。 |
| **软着陆与心理预告** | 游戏主界面**绝不展示跳动秒表**；在单次第 13 分钟 / 单日第 58 分钟的自然节点于底栏胶囊给出一句非侵入式温和预告；到点时等待当前正在播放的语音自然结束（兜底上限 6 秒），立刻自动存档并拉起独立绘本锁屏 `<dialog id="restGuard">`（拦截 `Esc` 与 Android 侧滑返回，按“分钟”显示休息提示，附带结合今日所学词的现实亲子护眼小游戏）。 |
| **解耦存储与防绕过** | 独立持久化键 `moonlight-post-time-guard-v1`（经 `NativeBridge.storage` 双写本地私有文件与 `localStorage`），与 `moonlight-post-v1` 彻底解耦，避免重开/导入存档绕过；采用 `performance.now()` 单调增量 + 单次 tick 钳制 + 回调时钟防护 + 浏览器跨标签页 `storage` 同步。 |
| **家长掌控与安卓协同** | 暂停弹窗附带静态时长一行；家长面板（经算术门）新增「护眼与时间管理」区（实时与近 7 日用量、总开关、单次/休息/每日参数调节、提前结束休息、今日临时加时 +15 分钟、重置今日计时）；Android 原生壳透传 `onPause/onResume` 为 `app_lifecycle` 并在锁屏卡提供「收好平板去休息」安全退出按钮。 |
