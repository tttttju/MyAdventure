# 月光邮局 · OPPO Pad Mini 与 Starters 482 词 100% 覆盖执行清单

[3D 进度沙盘](progress-3d.html) · [详细方案与架构设计](plan.md) · [上一轮清单](archive/listening-mastery-v1/todo.md) · [家庭试玩指南](playtest-guide.md)

唯一进度清单。每行注明前置任务、预计范围、主要文件与验收动作；S 约 1～2 个文件，M 约 3～5 个文件，L 为跨模块或跨端批次。区分本机 Mac 自动化验证、异机 APK 编译与 OPPO Pad Mini 真机/家庭实测，不以模拟测试替代真人观察。

## 启航准备 · 归档与方案落盘

- [x] P00（无，S）归档上一轮已完成工程批次至 `tasks/archive/listening-mastery-v1/`，落盘新版 `tasks/plan.md` 与 `tasks/todo.md` 并本地提交（方案确认后暂缓 Phase 0 实施，等待启动指令）。

## 护眼与游戏时间守护（单次 15 分钟 / 每日 1 小时 · 分支 `feat/playtime-limit`）

- [x] T01（无，M）新建纯逻辑与持久化引擎 `src/time-guard.js`（单次 15 分钟、强制休息 10 分钟、单日 60 分钟、静置 2 分钟停表、提前 2 分钟预告、单调时钟与防回拨、跨日归档与多标签页同步，经 `NativeBridge.storage` 双写 `moonlight-post-time-guard-v1`），补齐确定性单元测试 `tests/time-guard.test.cjs`。
- [x] T02（T01，S）`src/native-bridge.js`、`android/app/src/main/java/com/moonlightpost/app/MainActivity.kt`、`android/app/src/main/java/com/moonlightpost/app/MoonlightBridge.kt` 透传 Android `onPause`/`onResume` 为 `app_lifecycle` 事件并补齐 `tests/native-bridge.test.cjs` 覆盖。
- [x] T03（T01、T02，M）`index.html`、`game.js`、`src/parent-panel.js`、`style.css`、`sw.js` 接入独立绘本锁屏 `<dialog id="restGuard">`（语音播完 ≤6s 软着陆、拦截 `Esc` 与 Android 返回键、零秒表按分钟展示、现实亲子护眼提示、暂停弹窗时长摘要与家长面板「护眼与时间管理」全套配置及解锁/加时）。
- [x] T04（T03，M）新增 Playwright 端到端回归 `tests/time-guard.cjs`（并接入 `tests/run-e2e.cjs` 与 `package.json`），验证 13m 预告、15m 休息锁屏不可被 `Esc`/刷新绕过、家长算术验证解锁与 +15m 加时、60m 每日打烊及多视口（`1280×800`、`390×844`、`320×680`、`840×560`）零溢出排版。
- [x] 检查点 T · `node --check game.js`、`npm run check`、`npm run test:unit`、`npm run test:e2e` 全绿，更新 `DESIGN.md` 与 `tasks/progress-data.js` 并在分支 `feat/playtime-limit` 提交干净。

## 第一季家庭试玩（承接自上一轮，装入 Phase 0 APK 后于 OPPO Pad Mini 执行）

- [ ] E02（P05、E01，家庭）在 OPPO Pad Mini 上做 5–10 分钟短试玩，观察孩子能否听清、独立操作、无窄边误触、愿意继续；先处理体验卡点。
- [ ] E03（E02，家庭）固定试用版本和 A/B/C 防记忆材料池，完成第 0 天前测、第 7 天迁移观察与第 14 天保留组登记，保留所有分母与缺测原因。
- [ ] E04（E03，家庭）各目标距最后练习满 7 天再测，核对换图听辨、熟词新组合、主动口语与退出情况，匿名汇总结论。
- [ ] 检查点 E · 对照 `tasks/archive/listening-mastery-v1/plan.md` 的指标调整顺序记录真人试玩结论，用于校准第二季扩词节奏与难度阈值。

## Phase 0 · OPPO Pad Mini 原生壳与 482 词覆盖率底座

- [x] P01（无，M）`src/native-bridge.js`、`src/audio.js`、`src/state.js`、`game.js` 定义统一 `window.NativeBridge` 协议（环境探测、系统静音/媒体音量查询、原生存档读写、返回键拦截回调），浏览器与无头测试环境零破坏自动降级并补齐单元测试（已冻结 `NativeBridge` v1 契约与浏览器 Mock 桩，打通静音降级 `status: 'muted'` 防误记、原生存档双写、返回键温和暂停拦截与 `tests/native-bridge.test.cjs`）。
- [x] P02（P01，M）`scripts/check-consistency.cjs`、`data/starters-vocab.json`（只读对齐不改真源）新增 `vocab-coverage` 482 词三级门禁（L1 独立听辨 / L2 交际与人名指令 / L3 语流浸润与英美同义映射），修复 `mouse/mice`、`foot/feet`、`tv/television` 等别名映射，将现有 Ch1–Ch8 场景已出现但未登记的 ~30 词（如 `table`、`box`、`boat`、`cat`、`four`、`five` 等）归位（已落盘 482/482 分配账本 `data/vocab-plan.json` 与 `scripts/check-vocab-coverage.cjs` 门禁，升级 `src/assessment.js` 斜杠/物主词表解析；当前严格实证线上覆盖 **102/482（21.2%）**：`L1 87/344`、`L2 0/99`、`L3 15/39`，未测叙事词诚实留在第二季规划不虚标）。
- [x] P03（P01，M）`style.css`、`index.html`、`src/river-map.js` 针对 OPPO Pad Mini 8.8 英寸 3:2（2520×1680，约 `840×560` CSS dp）与 2.99mm 极窄边框做横屏主视口排版、左右握持防误触留白与 Android 16 Edge-to-Edge 安全区适配，新增 8.8" 3:2 Playwright 视口回归用例（已打通 `--native-safe-*` / `--native-bezel-guard-x` 与 `env(safe-area-inset-*)` 统一安全区变量、`MainActivity.kt` 页面加载后重推 `safe_insets`、840×560 横屏零滚动与 560×840 竖屏防折行碰撞、`#protoStage` 首屏可见与航线总图紧致排版，并新增 `tests/pad-mini-viewport.cjs` 接入 `npm run test:e2e`）。
- [x] P04（P01，L）新建 `android/` 轻量 Kotlin + Android WebView 工程骨架（`WebViewAssetLoader` 纯本地加载、Android 16 沉浸全屏与 `OnBackPressedCallback` 防误退、`AudioManager` 真实静音/音量桥接、应用私有目录持久化与报告导出）及 `scripts/sync-android-assets.cjs`（`npm run android:sync`）（已完成 `MainActivity.kt`、`MoonlightBridge.kt`、零 `INTERNET` 权限清单、`npm run android:sync` 与 `tests/android-sync.test.cjs` 静态及同步回归）。
- [ ] P05（P04，真机验包）产出首个离线 APK 并安装至 OPPO Pad Mini 验证离线秒开、静音温和提醒与防误退（已在本机 Mac 配齐 JDK 17 / Android 36 SDK / Gradle 8.11.1 Wrapper 并实编产出首个离线 Debug APK：`android/app/build/outputs/apk/debug/app-debug.apk`，`aapt2` 实证零 `INTERNET` 权限、内置 921 个运行时文件与 Phase 1 离线语音模型；亦配套 `android/android-apk.workflow.yml.example` 云端编包模板；待安装至 OPPO Pad Mini 完成真机验收）。
- [ ] 检查点 P0 · 本机 `npm run check`、`test:unit`、`test:e2e`（含 3:2 视口）全绿，482 词门禁报表准确输出当前 ~115/482 覆盖率；OPPO Pad Mini 真机可脱离网络完整游玩第一季全 8 章。

## Phase 1 · 端侧离线语音引擎（Sherpa-ONNX ASR + TTS）

- [x] P11（P04，L）`android/` 原生壳集成 Sherpa-ONNX AAR、Silero VAD 与端侧英文 ASR 模型（Whisper Base.en / Moonshine Base int8），暴露 `NativeBridge.startASR(hints) / stopASR()` 接口；支持当前关卡 2–6 个目标词热词偏置，音频帧仅内存推理不落盘不上传（已集成 `sherpa-onnx-1.13.8.aar` arm64 + `OfflineAsrEngine.kt` Silero VAD + Moonshine Base EN v2 量化模型与热词偏置，运行时按需申请 `RECORD_AUDIO`、零 `INTERNET` 权限、PCM 缓冲推理后即时清零，并配套 `scripts/sync-android-models.cjs`）。
- [x] P12（P11，M）`src/echo-speak.js`、`src/speech.js` 优先对接原生离线 ASR，完善关键词/短语语义容错与两轮追问交互；严守“绝不强制开口、绝不做发音打分、无麦克风可通关”红线并补充 Mock 单元测试（已打通 `CaptainSpeech.isOfflineAvailable()`、热词 `hints` 透传、离线隐私提示、`EchoSpeak.buildReverseHints()` 与两轮温柔重试/指图兜底，补充 `tests/offline-voice-phase1.test.cjs`）。
- [x] P13（P04，L）`android/` 集成 Sherpa-ONNX Kokoro-82M（int8，en-GB / en-US 双口音）离线 TTS，暴露 `NativeBridge.speakOfflineTTS(text, accent, rate)`，并与 `src/phrase-audio.js`、`src/audio.js` 打通，作为跨日迁移新组合与未预录变式的零延迟语音兜底（已完成 `OfflineTtsEngine.kt` `bf_emma`/`af_bella` 双口音映射与 `AudioTrack` 流式播放回执、`PhraseAudio.playKeys(..., {fallbackText})` / `speakDynamic()` 及 `muted` 回执透传，实编产出 `344 MB` 含完整端侧语音模型 Debug APK）。
- [ ] P14（P11、P13，真机实测）在 OPPO Pad Mini 上实测端侧 ASR 延迟（目标 < 150ms）、童声识别容错率、Kokoro 双口音听感、慢听清晰度与连续游玩 15 分钟发热/功耗。
- [ ] 检查点 P1 · 第一季 115 词实现“离线纯听辨 + 离线主动开口 + 无限新组合发声”全链路闭环；离线隐私审计确认零外网请求、零录音残留。

## Phase 2 · 第二季 Ch9–Ch11：生活、美食、家居与动物服饰（~115 → ~230 词）

- [x] P21（P02，M）`STORY.md`、`data/story.json`、`src/river-map.js` 落盘第二季「星光群岛邮路」总弧与 Ch9–Ch16 章节树，升级航线总图支持第一/二季切换；`src/wordbook.js` 升级为 9 大主题 482 词渐进图鉴（儿童仅见已解锁章节，家长可见全量 L1/L2/L3 进度）（已完成 `STORY.md` V2.0、`data/story.json` v2 双季 16 章与 394 词精确对齐、`scripts/build-local-data.cjs` 打包 `vocabPlan`、`src/river-map.js` 第一/二季切换与星光海图、`src/wordbook.js` 渐进图鉴与家长 482 词 L1/L2/L3 全量明细抽屉、`src/parent-panel.js` 第二季家长解锁开关，并补充 `tests/season2-foundation.test.cjs` 与 `tests/season2-foundation.cjs`）。
- [x] P22（P21，L）**Ch9 森林农贸厨房（My favourite food 完整版）**：补齐全部剩余蔬果、主食、零食与三餐（`egg/fish/rice/water/burger/chips/carrot/tomato/potato/mango/watermelon/ice cream/breakfast/lunch/dinner` 等 ~30 词）及 `some / a lot of / lots of`，复用 `multi_basket` 引擎并配套贴片原画与原子词块配音（已完成 4 趟航程 `voyage-25..28`、扩展 `BasketBuilder` 动态 5–7 槽位/`some`·`a lot of` 量词区间/三餐标签、Ch9 全部 43/43 词上线推动总覆盖率达 **145/482（30.1%）**，27 张无文字透明底绘本占位 `.webp` + 正式 `art-manifest.json` prompt 与 48 条 `pending: true` 语音占位支持离线/浏览器 TTS 朗读与后续一键增量替换，并补充 `tests/ch9-farm-kitchen.test.cjs` 与 `tests/ch9-farm-kitchen.cjs`）。
- [x] P23（P21，L）**Ch10 河岸小屋大扫除（At home 完整版）**：新增 8 个居家房间底图 + 20+ 家具贴片（`kitchen/bedroom/bathroom/living room/dining room/garden/hall/sofa/bed/chair/armchair/cupboard/bookcase/mirror/rug/bath/tv/phone` 等 ~35 词），扩展 `scene-search.js` 支持 `behind / between / in front of` 及 `clean/dirty`、`open/closed`、`new/old` 程序化无泄题布景（已完成 4 趟航程 `voyage-29..32` 含 12 主线轮与 4 变式 0% 泄题、8 房间绘本 SVG 底图、`item_state` 对立引擎与定向状态反馈、Ch10 全部 45/45 词上线推动总覆盖率达 **190/482（39.4%）**，20 张无文字透明底居家占位 `.webp` + 正式 `art-manifest.json` prompt 与 24 条 `pending: true` 语音占位，并补充 `tests/ch10-cottage-tidy.test.cjs` 与 `tests/ch10-cottage-tidy.cjs`）。
- [x] P24（P21，M）**Ch11 动物园与衣帽间新客（Zoo & Clothes 完整版）**：补齐剩余动物（`zebra/polar bear/donkey/lizard/spider/bee/jellyfish`）与服饰配饰（`t-shirt/trousers/jeans/shorts/boots/baseball cap/handbag/watch/gray/grey`），落实英美同义映射与双口音配音（已完成 4 趟 2×2 无泄题 `combo_delivery` 航程 `voyage-33..36`、7 位新动物居民、7 项新服饰、`GameState.cargoName` 英美双口音 `grey/gray` 实时切换引擎、22 张无文字占位 `.webp` + 正式 `art-manifest.json` prompt 与 `pending: true` 语音占位；Ch11 27/28 词立刻上线，推动总覆盖率达 **217/482（45.0%）**，仅 `gray` 诚实等待正式美音补录；并补充 `tests/ch11-zoo-wardrobe.test.cjs` 与 `tests/ch11-zoo-wardrobe.cjs`）。
- [ ] 检查点 P2 · `vocab-coverage` 门禁突破 **230 / 482**；Ch9–Ch11 全量单测、防泄题检查与 Playwright 回归通过；OPPO Pad Mini 增量打包试玩通过（本机工程与自动化验证已完成：Ch9 43/43 + Ch10 45/45 + Ch11 27/28 推动实证门禁由 102/482 增至 **217/482（45.0%）**，已覆盖 Phase 2 规划全部 115/116 词；待补齐音画正式素材与 OPPO Pad Mini 增量打包真机试玩后勾闭）。

## Phase 3 · 第二季 Ch12–Ch14：学校画室、运动音乐与环岛交通（~230 → ~350 词）

- [x] P31（P21，L）新建 `src/near-far-desk.js` 并注册至 `src/challenge-modes.js`：实现近/远与单/复数邮局整理台 + 邮戳画板（Pointer Events 同时支持 OPPO Pencil 压感与手指操作），以真实指令玩法承载 `this/that/these/those/here/there`、`open/close/pick up/put/tick/cross/line/colour/draw/write/count/add/alphabet/spell` 与 `can/can't`、`how many`（已完成 `NearFarDesk` 四大子任务引擎与压感画板、`ChallengeModes` `near_far_desk` 模式注册、`GameState` / `Assessment` / `game.js` / `ParentPanel` 接入与 `?preview=desk-proto` 原型、`style.css` 双端/3:2 适配，并补充 `tests/near-far-desk.test.cjs` 与 `tests/near-far-desk.cjs`）。
- [x] P32（P31，L）**Ch12 森林学校画室（At school 完整版）**：接入文具与课堂词（`pen/pencil/crayon/rubber/eraser/desk/board/classroom/teacher/classmate/computer/keyboard/tablet/paper/poster/story/word/sentence/question/answer`），切换英/美口音真实对照 `rubber` vs `eraser`（已完成 4 趟 `near_far_desk` 航程 `voyage-37..40` 共 16 轮 0% 泄题、20 张无文字透明底 `school-*.webp` 占位贴片与正式 `art-manifest.json` prompt、24 条 `pending: true` 语音占位、16 项多语境 `learningTargets` 与实时 `en-GB: rubber` ↔ `en-US: eraser` 切换；Ch12 64/65 词立刻上线推动实证门禁由 217/482 增至 **281/482（58.3%）**，仅 `eraser` 诚实等待正式美音补录；并补充 `tests/ch12-art-studio.test.cjs` 与 `tests/ch12-art-studio.cjs`）。
- [x] P33（P23，L）**Ch13 阳光运动会与音乐会（Sports, Hobbies & Verbs 完整版）**：扩展运动场/音乐舞台场景贴片，覆盖球类、乐器与 25+ 动作动词（`badminton/baseball/basketball/tennis/table tennis/hockey/skateboard/fishing/piano/song/music/kick/throw/catch/hit/bounce/clap/wave/sit/stand/walk/sing/paint/play` 等 ~45 词）（已完成 4 趟动作寻人航程 `voyage-41..44` 共 12 主线轮 + 4 变式轮 0% 泄题、运动场/音乐舞台 2 套绘本 SVG 底图、`SceneSearch` 新增 14 项动作动词与动态热身卡、22 张无文字透明底 `sport-*.webp` 占位贴片与正式 `art-manifest.json` prompt、24 条 `pending: true` 语音占位；Ch13 全部 44/44 词上线推动实证门禁由 281/482 增至 **325/482（67.4%）**；并补充 `tests/ch13-sports-music.test.cjs` 与 `tests/ch13-sports-music.cjs`）。
- [x] P34（P21，M）**Ch14 环岛交通枢纽（My street 完整版）**：补齐全部交通工具、街道与出行动词（`car/bike/motorbike/plane/helicopter/ship/lorry/truck/bookshop/store/street/drive/ride/fly/stop/go`），切换英/美口音真实对照 `lorry` vs `truck`、`shop` vs `store`（已完成 4 趟 2×2 无泄题 `combo_delivery` 航程 `voyage-45..48`、12 项交通/街景实体、20 张无文字透明底占位 `.webp` + 正式 `art-manifest.json` prompt 与 96 条 `pending: true` 语音占位、实时 `en-GB: lorry/shop` ↔ `en-US: truck/store` 切换；Ch14 23/25 词立刻上线推动实证门禁由 325/482 增至 **348/482（72.2%）**，仅 `truck`/`store` 诚实等待正式美音补录；并补充 `tests/ch14-transit-hub.test.cjs` 与 `tests/ch14-transit-hub.cjs`）。
- [ ] 检查点 P3 · `vocab-coverage` 门禁突破 **350 / 482**；OPPO Pad Mini 实测手写笔/手指邮戳画板零冲突、动作寻人无泄题且单测/E2E 全绿（本机工程与自动化验证已完成：P31–P34 全部落地，实证门禁由 217/482 增至 **348/482（72.2%）**，覆盖 Phase 3 规划 131/134 词，含 40 个单测与 30 个 E2E 全绿；待补齐正式美音 `gray/eraser/truck/store` 即可突破 352/482，并于 OPPO Pad Mini 实测手写笔/手指无冲突后勾闭）。

## Phase 4 · 第二季 Ch15–Ch16：家庭、19 位邮友与交际收官（~350 → 482 词 100%）

- [x] P41（P21，L）新建 `src/who-whose-mail.js` 并注册至 `src/challenge-modes.js`：实现小镇家庭邮筒与失物招领引擎，以双人/群体同场信息差严格对比人称代词（`he/she/they/him/her/them/we/us`）、物主代词（`my/mine/your/yours/his/her/hers/our/ours/their/theirs`）与 `who / whose`（已完成 `WhoWhoseMail` 三大信息差子任务与无文字绘本角色 SVG 肖像、防重复特征泄题校验器、`ChallengeModes` `who_whose_mail` 注册、`GameState` / `Assessment` / `Wordbook` / `game.js` / `ParentPanel` 与 `?preview=who-whose-proto` 原型接入、`style.css` 双端 3:2 适配，并补充 `tests/who-whose-mail.test.cjs` 与 `tests/who-whose-mail.cjs`）。
- [x] P42（P41，L）**Ch15 小镇家庭与 19 位邮友（Family, Body & Names 完整版）**：引入 19 位 Starters 官方人名（`Alex`–`Tom`）、家庭树称谓（`mum/mother/dad/father/grandma/grandmother/grandpa/grandfather/sister/brother/baby/cousin/boy/girl/man/woman/child/person`）、完整身体五官与表情性格（`head/face/nose/mouth/arm/hand/leg/foot/happy/sad/angry/young/old/beautiful/ugly/funny/scary/silly`）（已完成 4 趟 `who_whose_mail` 航程 `voyage-49..52` 共 16 轮 0% 泄题、18 张无文字透明底 `fam-*.webp` 占位贴片与正式 `art-manifest.json` prompt、24 条 `pending: true` 语音占位与全套 43 项 L1 代词/称谓/表情多语境 `learningTargets`；Ch15 全部 89/89 词上线推动实证门禁由 348/482 跃升至 **437/482（90.7%）**，全表 **344/344 个 L1 独立听辨词达成 100% 实证上线**；并补充 `tests/ch15-town-families.test.cjs` 与 `tests/ch15-town-families.cjs`）。
- [x] P43（P12，L）新建 `src/dialogue-reply.js` 并注册至 `src/challenge-modes.js`：实现码头回信对话站（纯听辨 2–3 选 1 语音回应 + 可选离线 ASR 直接开口），承载全部礼貌交际词、疑问词与情态句型（`hello/hi/goodbye/see you/sorry/pardon/don't worry/please/thank you/me too/well done/how old/what/where/which/would like/like/love/know/understand`）（已完成 `DialogueReply` 交际回信引擎、6 轮 `?preview=dialogue-proto` 原型与纯内存语义匹配/离线 ASR `CaptainSpeech.listenUtterance` 接入、零强制开口与零发音打分红线、零转写/零录音持久化清理、`ChallengeModes` `dialogue_reply` 注册、`GameState` / `Assessment` / `Wordbook` / `game.js` / `ParentPanel` / `sw.js` 全链路接入、`style.css` 双端 3:2 适配，并补充 `tests/dialogue-reply.test.cjs` 与 `tests/dialogue-reply.cjs`）。
- [x] P44（P42、P43，M）**Ch16 星光邮局嘉年华（482 词终章收官）**：完成全部 L3 虚词/连词/感叹词语流登记与双口音覆盖核查，确保跨日复习调度覆盖全 16 章全部 L1 目标且保留家庭保留组过滤机制（已完成 4 趟 `dialogue_reply` 航程 `voyage-53..56` 共 16 轮、29 项 Ch16 L2 `learningTargets` 与 24 条 Ch16 语音占位，实现 **482/482（100%）词表全量脚本化可玩**，其中 **L1 344/344（100%）与 L2 99/99（100%）全量实证上线**、总实证覆盖达 **469/482（97.3%）**；为 Ch11/Ch12/Ch14 全部 59 条双口音台词补齐 `textByAccent["en-US"]` 并在 `scripts/generate-voice.py`、`src/audio.js` 与 `scripts/check-vocab-coverage.cjs` 落地 `gray/eraser/truck/store` 双口音诚实核查；升级 `src/adaptive-post.js` 与 `src/state.js` 覆盖全 16 章 344/344 个 L1 词跨日复习调度与严格 `familyHoldout` 过滤；并补充 `tests/ch16-starlight-carnival.test.cjs` 与 `tests/ch16-starlight-carnival.cjs`）。
- [ ] 检查点 P4 · `scripts/check-consistency.cjs` 的 `vocab-coverage` 门禁达到 **482 / 482（100%：L1 + L2 + L3 零遗漏）**；全量单测、Playwright E2E、离线隐私审计与 OPPO Pad Mini 完整版 APK 实测全部通过（本机工程与自动化验证已收官：全 16 章 56 趟航程可玩、**482/482（100%）脚本化覆盖**、**L1 344/344（100%）+ L2 99/99（100%）+ L3 26/39 = 469/482（97.3%）实证上线**、344/344 全 16 章 L1 跨日复习与家庭保留组过滤通过，44 项单测与 34 项 Playwright E2E 全绿；仅余 13 个待正式录音 L3 词（9 条 Ch16 语流词 + 4 条美音 `gray/eraser/truck/store`）在补齐第二季正式批量配音后即达 482/482 实证 100%，并待 OPPO Pad Mini 完整版 APK 真机实测后勾闭）。

## 每次实施的共同验收

- 开始前核对 `DESIGN.md`、`STORY.md`、`AGENTS.md` 五维红线与数据配置；所有新增玩法严格守护 `listenOnly` 证据链与零惩罚/零发音打分原则。
- 代码或数据改动后按范围执行 `node --check game.js`、`npm run check`（含 `data/local-data.js` 与 `vocab-coverage`）、`npm run test:unit` 及 `npm run test:e2e`（含 320px、桌面与 OPPO Pad Mini 8.8" 3:2 视口）。
- 每完成一个明确里程碑即同步勾选本清单并做本地 `git commit`（不执行 `git push`）；严禁将密钥、临时音频/画稿目录或真实家庭试玩日志提交入库。
