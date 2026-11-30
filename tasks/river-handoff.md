# 首次交还样例（A → B、C、D）

任务 `voyage-3-frog-bag`，挑战 `frog-bag-1`。D 在任务 JSON 提供 `mode: "reed_cove"`、四件可用物件的 `candidates`（各有 id、color、item、art）、留言键 `voices.messages.red/blue`、引荐键 `voices.intro.duck/bear`。A 抽目标颜色，选出同色帽、异色包，单独洗牌；快照与目标同时落盘。

B 提供普通脚本 `ReedCove.initial()`、`open(container,snapshot,config,callbacks)`、`close()`。config 含 quest、target、已排列的 candidates、invitation（交对后可拆信）。B 通过 `onChange(snapshot)` 传完整位置、route、heldId 等场景进度。A 保存到 state.cove.scene。B 通过 `onListen()` 请 A 播放；只有当前挑战的有效音轨自然 ended 才能设置 heard。暂停、切音轨、报错、刷新均不能补发 ended。

| 顺序 | 玩家动作 | A 保存及判定 |
| --- | --- | --- |
| 1 | 青蛙留言 My red bag! 播完 | target=red-bag，另外两件为 blue-bag 和 red-hat；heard=true |
| 2 | 拿蓝包 | scene.heldId=blue-bag，未提交 |
| 3 | 换红包 | scene.heldId=red-bag，未提交；此时刷新，恢复路线、位置、手中物、布局与播完状态 |
| 4 | 显式确认交还 | B 调 onConfirm('red-bag')。A 向 C 的 Assessment.evaluateCoveTrial(trial,priorCommitment) 传 questId、challengeId、target、selected、candidates、heard、repeat、answerShown、time。首次 trial、有效 observation、交对进度一起保存；同步返回 true |
| 5 | 拆开邀请函 | B 调 onOpenInvitation()；A 发放一次奖励，重进可回看 |

首次确认交蓝包时，onConfirm 返回 false，首次 trial 的 selected=blue-bag 并固定下来。换回红包再交时可拆信，两次交还共一条首次提交。拿起物件、换物、指路都不能触发听力判定。挑战键为 `questId + ':' + challengeId`。A 读取同一存档重建 B，先加载正式任务数据再解析状态。C 的家长面板直接读取相同 state，沿用整档 JSON 导出。

### 基线实测

在 1cbd9b3 的独立工作树，用本机 Google Chrome 和缓存的 Playwright 对 8793 端口的 HTTP 页面运行原版 tests/river-trip.cjs，通过两条过桥路线、刷新、错交、次日帽子和旧档。node --check game.js 与 tests/assessment.test.cjs 通过；原素材检查通过（42 条语音、15 项美术）。迁移输入见 tests/fixtures/river-saves.json。
