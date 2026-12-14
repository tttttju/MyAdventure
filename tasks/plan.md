# 当前计划 · 10× 体验与教学引擎升级

第 2 章《风里的衣箱》两节与 A1（本地 Nunito + 毛毡插画）均已完成。本轮聚焦将《月光邮局》从“两章静态原型”升级为**高沉浸、听说闭环、自适应复习、可离线安装且面向第 3–8 章可扩展**的旗舰儿童英语绘本游戏。

## 分阶段目标

- **Phase 0（数据与底座止血）**
  - 修复 `src/assessment.js` 组合词（如 `yellow jacket`）在 Starters 进度统计中静默漏计的 Bug，补齐错误类型归因（颜色混淆 vs 物品混淆）与 9 大主题汇总。
  - 修复顶部进度计数永远停留在 `2 / 2 lit` 的问题；清理 `crossing.js` 残余 `Georgia` 衬线字体。
  - 家长面板补齐 JSON 存档导入恢复，支持跨设备迁移。
  - *注：第 2 章 69 条 eSpeak 占位音与 `en-US` 口音已就绪于 `voice-manifest.json`，待配置 TTS API Key 后一键运行 `scripts/generate-voice.py` 即可无缝替换。*

- **Phase 1（听觉沉浸、视觉焦点、世界持久化与有声集邮册）**
  - 新增 `src/sfx.js`：纯 Web Audio API 程序化温暖拟音（拆信、装货、出航、亮灯、送达庆典、错送温柔木鱼、集邮盖章）与静音开关。
  - 升级 `src/audio.js`：支持 0.8× 慢速重听（🐢）与朗读中视觉说话态反馈。
  - 落地并超越 A2/A3：放大主角与船头货物、强化当前焦点与微呼吸动效、消除过小字号、居民码头持久化展示已送达服饰与庆典彩旗、过桥支持“探索月牙桥 / 快速直航”双选。
  - 新增 `src/journal.js`：插画式有声集邮册与点读词卡，点击明信片或邮票即可重听语音。

- **Phase 2（口语闭环、SRS 每日邮袋、家长看板与离线 PWA）**
  - 新增 `src/speech.js`：基于 Web Speech API 的渐进增强“船长魔法对讲机”（零惩罚、离线无缝降级），并新增家长“陪伴快捷记录（1-Tap）”开关，打破 `7×6=42` 打断。
  - 在 `src/assessment.js` / `src/state.js` 新增 Starters 自适应间隔复习（SRS）每日邮袋生成器，根据薄弱词与混淆对动态生成每日回归信件。
  - 升级 `src/parent-panel.js` 为可视化成长看板：9 大主题进度条、错误归因建议、Canvas 导出 PNG 成长分享卡。
  - 新增 `manifest.json` 与 `sw.js` 离线 PWA 支持（完整保留双击 `file://` 直开兼容）。

- **Phase 3（第 3–8 章 10× 产能管线）**
  - 新增 `scripts/compile-episode.cjs` 剧集编译器及第 3 章模板，支持声明式配置一键生成/校验关卡、语音清单与美术清单片段。

[实时清单](todo.md) · [家庭记录表](playtest-guide.md) · [美学评估](aesthetic-review.md) · [后续章节](../STORY.md)
