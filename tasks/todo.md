# 适度难度与真习得升级进度清单

## 归档与方案落盘
- [x] 归档已完成里程碑（第 7–8 章终章收官）至 `tasks/archive/ch7-8-finale/`
- [x] 落盘「适度难度与真习得升级」方案至 `tasks/plan.md` 与 `tasks/todo.md`

## 五大核心升级实施
- [x] 后半段语音兜底：`build-local-data.cjs` 打包 `pendingTexts`，`src/audio.js` 与 `src/phrase-audio.js` 支持 Web Speech 即时发声与 `speakPhrase()`
- [x] 三阶渐进支架与去中文剧透：`src/scene-search.js`、`src/basket-builder.js` 与 `game.js` 移除默认中文答案翻译，落地「慢听高亮 → 关键词拆解 → 定位光圈」三阶提示
- [x] 防字母对对碰视觉徽标：`src/scene-search.js` 为方位/动作/时段/外貌增加直观 SVG 符号并支持隐藏重复英文热点标签
- [x] 非阻塞 10 秒新词热身卡：新增 `src/word-warmup.js`，接入 `index.html`、`game.js` 与 `src/scene-search.js`
- [x] 三档适度难度切换：`src/state.js`、`src/parent-panel.js` 与 `game.js` 落地 `starter`（默认）/ `standard` / `challenge` 与智能升档建议

## 同步、测试与验收
- [x] 重建 `data/local-data.js`，更新 `sw.js`（v28）与 `DESIGN.md`
- [x] 新增单元测试 `tests/mastery-difficulty.test.cjs` 并跑通全量 `check` / `test:unit`（16 组全绿）
- [x] 实机截屏复核（新词热身卡、三阶提示、防抄词视觉徽标、家长三档面板与 320px 零溢出），本地提交
