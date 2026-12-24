# 月光邮局 · 河岸野餐篮（第四章第一集）

动物码头修好后大家都饿了，小熊在河岸开了森林厨房。邮差要听清**数量和食物**，把果篮送到上游的朋友手里。孩子第一次遇到复数：「one apple」和「two apples」只差一个音。

[实时清单](todo.md) · [上一轮](archive/language-scaffold/plan.md) · [剧情](../STORY.md#三八章连续主线总览覆盖-cambridge-pre-a1-starters-全部-9-大主题)

## 玩法

沿用组合投递「听一句、三选一、送一件」。数量与大小、长短一样，作为修饰词存放在存档的 `color` 字段里；每题同时提供「同数量不同食物」和「同食物不同数量」两个干扰项。

| 航程 | 收件居民 | 数量 | 食物 | 四个果篮 |
| --- | --- | --- | --- | --- |
| 第 1 趟 · 数一数水果篮 | 猴子、大象、长颈鹿、小狗 | one、two | apple、banana | 一个苹果、两个苹果、一根香蕉、两根香蕉 |
| 第 2 趟 · 午餐前的果子 | 奶牛、小马、绵羊、山羊 | two、three | orange、pear | 两个橙子、三个橙子、两个梨、三个梨 |

- 复用上游码头和已有居民，不新增角色美术。厨房只出现在小熊的来信与手帐邮票里，本轮不画新地图。
- mango、lemon、watermelon 与 four、five 留给第二集或每日邮路。全部 21 个词都在 [starters-vocab.json](../data/starters-vocab.json) 内。
- 多件装篮（「Two apples and one banana, please.」）本轮不做，另立迭代评估。

## 步骤

1. **归档与落盘**：语言脚手架一轮归档到 [archive/language-scaffold](archive/language-scaffold/plan.md)，未完成的家庭试玩作为沿用项。
2. **引擎**：新航程带 `quantity` 标记，[src/state.js](../src/state.js) 的 `questionTypes()` 将其识别为新题型，零基础档首次遇到时脚手架自动恢复。家长面板与手帐中的修饰词不再一律写作「颜色」。
3. **数据与文案**：[data/quests.json](../data/quests.json) 新增两条航程，第三章最后一趟「野餐船」接向第四章；补齐来信、完成文案、按钮中文、糖糖中文答案音。同步 [data/story.json](../data/story.json) 的航程绑定与状态，运行 `node scripts/build-local-data.cjs`。
4. **素材**：8 张果篮图进 [scripts/art-manifest.json](../scripts/art-manifest.json)，数量必须一眼可数。英美英文与普通话台词进 [scripts/voice-manifest.json](../scripts/voice-manifest.json)，录音前以 `pending` 文字上线，`zh-invite` 一并列入待录。
5. **测试**：单元测试覆盖数量抽题、新题型恢复脚手架、数量词进入薄弱词；新增 `tests/picnic-baskets.cjs` 并加入端到端回归列表。
6. **文档**：更新 [DESIGN.md 上游邮路与每日邮路](../DESIGN.md#上游邮路)。

每一步验证通过后单独提交。

## 验收与校验

- **听辨**：孩子听到「Two apples, please.」后，在「一个苹果」「两个苹果」「两根香蕉」中选对；选错时能分清是数量还是食物没听出来。
- **脚手架**：零基础档首次进入先播中文操作音；连续 2 次独立完成后按现有规则退去，新题型出现时自动恢复。
- **兼容**：第三章已通关的旧存档直接进入第四章，学习记录与英语档位不变。
- **回归**：`npm run check`、`npm run test:unit`、`npm run test:e2e`；覆盖 320px 窄屏与减弱动效。

## 下一迭代：配音统一替换（已立项）

2026-12-22 用户确认内置工具样音品质后，决定全量替换现有配音（含本集 52 条待录），统一音色、消除 Kokoro/Qwen 拼接感。详细设计与执行手册见 [voice-replace-plan.md](voice-replace-plan.md)，在用户的其他设备执行。
