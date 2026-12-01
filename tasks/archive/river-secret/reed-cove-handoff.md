# 芦苇湾场景交接

分支 `dev/reed-cove` 从 `1cbd9b3` 建立。B1 双路线提交为 `45fe38c`，B2 拿取、交还与拆包提交为 `edefb15`。脚印、水纹、错交手势与加严回归在 `b812742`。双击 [独立试玩页](../../../tests/fixtures/reed-cove.html) 可玩固定的红包情境，右上角退出后按三角形可带着原快照回来。独立页用占位图与短音效，主游戏从任务配置取实际资源。

## A 的挂载与恢复

在页面加载 `src/reed-cove.css` 和普通脚本 `src/reed-cove.js`。下面沿用 A 入口中的 `GameState.newCove`、`store`、`playFrog`、`confirmReturn` 和 `openInvitation`。

```js
const quest = activeQuest();
state.cove ??= GameState.newCove(quest, ReedCove.initial());
const c = state.cove;
ReedCove.open(document.getElementById('reedCove'), c.scene, {
  quest, target: c.target, candidates: c.candidates, invitation: c.returned
}, {
  onChange(scene) { c.scene = scene; store(); },
  onListen: playFrog,
  onConfirm: confirmReturn,
  onOpenInvitation: openInvitation
});
// 退出时调用 ReedCove.close()。之后用 c.scene 和相同挑战配置重新 open。
```

A 在 `newCove` 首次抽色、打乱三个候选并保存。场景按传入顺序从左向右摆放，移动或换物后原槽位仍保留。下面是沿水路拿起最左边蓝包后，A 的 `c.scene` 的完整样例。同一局还须保存原顺序 `[blue-bag, red-hat, red-bag]`、目标和 `returned`。坐标 x 是场景宽度的百分比，角色面向右为 1、面向左为 -1。初始路线为 null，起步后是 shore 或 boat。

```json
{"x":36,"facing":1,"route":"boat","heldId":"blue-bag","discovered":["blue-bag"]}
```

点击空地会前往对应位置，途中点人物所在位置可停，也可直接点反方向。键盘左右键按住走、松开停，Tab 在物件间移动，Enter 或空格操作。两条路线都能发现、拿取三件物件。回到码头可以换另一条路线。

| 玩家动作 | 场景和宿主边界 |
| --- | --- |
| 点青蛙喇叭 | `onListen()`。A 播放所抽颜色的留言，在有效音轨自然结束时判断听完。 |
| 靠近后再点蓝包，随后去拿红包 | 两次拿取分别通过 `onChange` 报 `heldId: "blue-bag"`、`heldId: "red-bag"`。移动和发现也传完整快照。 |
| 带着红包点远处青蛙 | 向码头移动。抵达后出现托着**手中那件物品**的手掌。 |
| 点手掌 | `onConfirm("red-bag") → true` 一次。A 同步保存交还，B 清空手中物、显示可拆的包。保存后重进传 `invitation: true`。 |
| 点包扣 | `onOpenInvitation()` 一次。A 保存领信、展示小鸟邀请函。 |
| 如果先交蓝包 | `onConfirm("blue-bag") → false`。青蛙摇头，蓝包回原位，孩子当即可以再找。再交红包时另有一次 `onConfirm("red-bag")`。首次观察的去重由 A、C 负责。 |

独立回归使用 `data-action` 定位。脚印、船、青蛙对应 `shore`、`boat`、`frog`。三件候选对应 `find-<候选 id>`，走近后按钮的 `data-near` 变为 `true`。码头手掌为 `give`，包扣为 `open-bag`。连续开关会释放旧场景的计时器、DOM 和输入监听。

## D 的资源键

| 使用处 | 配置字段和资源键 |
| --- | --- |
| B 绘制背景、青蛙、拆包后的小鸟生日卡 | `quest.art.cove → reed-cove`、`quest.art.frog → frog`、`quest.art.invitation → bird-invitation` |
| B 绘制岸边物件、手中物、交还手掌、包扣 | `candidate.art` 和 `target.art`，四种来源是 `red-bag`、`blue-bag`、`red-hat`、`blue-hat`。图片随候选走，不绑定槽位。 |
| B 复用基线美术 | `postie`、`boat`，占位河景用 `moon-river`。以上图片均为 `assets/art/<键>.webp`。 |
| 青蛙喇叭请求，A 播放 | `quest.voices.messages.red/blue → frog-red-bag / frog-blue-bag` |
| A 的英文或中文操作音 | `quest.voices.guide/zh` 下的 `approach`、`pickup`、`return`，对应 `cove-approach`、`cove-pickup`、`cove-return`，中文加 `zh-` 前缀。 |
| A 单独处理答案提示、结尾 | `quest.voices.answers.red/blue → zh-red-bag / zh-blue-bag`，`quest.voices.reveal → bird-letter`。 |

## 验收记录

- Google Chrome / Playwright 实跑鼠标、键盘（真实 Tab、Enter、左右键）和 320 × 568 CSS 像素的触控模拟。每种输入各走岸路、水路，六趟均可途中停下、回头、发现三件、换物、交还和拆包。触控用例检查所操作的场景物件热区均至少 44 × 44 CSS 像素。
- 每趟拿蓝包后，把快照经过 JSON 往返并连续关闭重开三次，核对位置、路线、朝向、发现记录、手中图像、原槽位与可见性。再按一次喇叭、一次交还，在日志中分别只产生一次对应回调。额外以蓝包为目标、蓝帽作干扰并改变布局，正确拆包。
- 取 A 的集成入口和中期占位声画，在临时静态站点替换 B2 场景，实跑 A 的 `tests/river-adventure.cjs`。HTTP 桌面键盘与直接打开 HTML 的 320 像素触控均从首晚走到邀请函，每局各一条首次观察、一次成功交还、一张邀请函。
- 另在 320 × 650 窄屏遮住操作文字，直接按截图中的画面坐标点船、伸手拿蓝包、换红包、找青蛙、托手交还、打开包扣。英语留言及三段操作录音均触发真实音轨 ended；结尾画面显示小鸟与蛋糕。此项收集的是开发者操作和浏览器播放证据。幼儿能否独立发现入口、是否愿意再来，留给家庭试玩。
- 新场景、测试和 game.js 的语法检查、已有状态与评估用例、原河程 `tests/river-trip.cjs`、B 分支基线的声画清单检查（42 条语音、15 项美术）均通过。

重跑场景用 `node tests/reed-cove.cjs`，需要 Playwright 能加载本机 Chrome。独立测试直接打开本地试玩页。

### D2 正式声画的竖屏复验

用 A 的入口 `523f6ae`、本分支场景和 D2 工作树当时落盘的图片与录音组成临时静态站点。受测背景 `reed-cove.webp` 的 SHA-256 前 12 位为 `62413ba3024f`。

- 在 320 × 650 触控模拟中，实际点船、拿蓝包、换红包、回青蛙处交还并拆包。逐张核对入口、靠船、交还、拆包与结尾截图。船身位于水面，芦苇让开后可看清蓝包和手掌，交还气泡与包扣均可直接点到，邀请函上可辨认小鸟和带蜡烛的蛋糕。场景操作热区均至少 44 × 44 CSS 像素。
- 从主游戏的播音入口实播 `frog-red-bag`、`bird-letter` 和靠近、拿取、交还的三组中英操作音，共 8 条均触发音轨自然结束。页面无脚本异常或 HTTP 4xx/5xx。此次复验覆盖红包情境与上述录音的浏览器播放；两种目标的操作路径见前述场景回归。

D2 发布提交为 `204c4759b49ecd0d6547f402d1dcacbe7cf5e797`。逐文件核对后，上一轮截图使用的 13 张 WebP、两份任务与剧情 JSON 以及 12 段录音与该提交字节一致。两条青蛙留言和拆信录音有更新。取正式提交的资源及 JSON 重新生成本地数据脚本，在 320 × 650 触控模拟中直接打开 HTML，分别走完红包和蓝包两局。正式 `frog-red-bag`（1.17 秒）、`frog-blue-bag`（1.13 秒）、`bird-letter`（3.93 秒）均从游戏入口自然播完，两局均记录听完并由孩子的拆包操作进入邀请函画面。
