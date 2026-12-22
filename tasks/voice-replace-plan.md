# 配音统一替换执行方案（方案 A · 豆包内置音频工具）

> 立项：2026-12-22，用户已试听 4 条样音并确认品质（「我觉得这些品质挺好的」），决定**全量替换**现有配音，统一为内置工具生成的音色。执行设备：用户的其他设备（本文档为自包含执行手册，不依赖立项会话的上下文）。
>
> 关联：[实时清单](todo.md) · [第四章第一集计划](plan.md) · [语音清单说明](../scripts/README-voice.md)

## 1. 目标与范围

- 用豆包内置 `audio_to_audio_plus`（参考音频 → 语音）替换全部现有配音，消除 Kokoro（英）/ Qwen3-TTS Vivian（中）与新台词之间的音色拼接感。
- 规模（按 `scripts/voice-manifest.json` 实测，共 299 条台词）：

| 项目 | 数量 |
| --- | --- |
| 英文台词 | 219 条 × 英式/美式两份 = 438 个文件 |
| 中文台词（tangtang_zh） | 80 条 = 80 个文件 |
| **合计生成** | **518 个音频文件**（含 52 条现 pending 台词） |
| 文本量 | 约 1.35 万字符；成品音频约 18–20 分钟 |

- 英文角色 7 个：narrator_en(151)、frog_en(20)、bird_en(18)、tangtang_en(13)、duck_en(8)、bear_en(8)、captain_en(1)；中文仅 tangtang_zh。
- 费用：内置工具不按字符收费，走豆包账号生成算力，**无外部付费**。主要成本是时间（518 次逐条生成，分批推进，数小时级）。

## 2. 文件与命名约定（不得更改）

- 台词文本唯一来源：`scripts/voice-manifest.json` 的 `lines[].text`，**逐字朗读，不得改写**。
- 成品路径：
  - 英式：`assets/voice/en-GB/<key>.mp3`
  - 美式：`assets/voice/en-US/<key>.mp3`
  - 中文：`assets/voice/<key>.mp3`（中文 key 自带 `zh-` 前缀）
- 成品规格（与 `scripts/generate-voice.py` 的 `normalize_audio` 完全一致）：24kHz、单声道、96k MP3，loudnorm I=-16 / TP=-1.5 / LRA=11，去首尾静音。
- 工作目录 `tmp/voice-regen/`（`tmp/` 已在 .gitignore，严禁提交）：
  - `wav/<en-GB|en-US|zh>/<key>.wav` 原始下载
  - `progress.json` 断点台账（见 §7）

## 3. 前置条件（执行设备）

1. 仓库克隆/拉取到含本文档的提交（基线 ≥ `00289b8`），远端 `https://github.com/tttttju/MyAdventure.git`，分支 master。
2. `brew install ffmpeg`（归一化必需；本机若无 brew 先装 brew）。
3. 豆包桌面端会话，具备工具：`audio_to_audio_plus`（经 `tool_search` 发现）、`FileBatchUpload`（本地 mp3 → 参考 URL）、Bash/Read/Write。
4. `npm ci`（e2e 需要；无 Playwright 浏览器时 `PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 npm ci`，用本机 Chrome）。
5. 开工前跑一遍基线：`npm run check && npm run test:unit`，确认起点干净。

## 4. 工具调用规范

- `audio_to_audio_plus` 参数：`prompt`（完整音频生成指令，用 `@音频1` 引用参考）+ `audio_reference_url_list`（1–3 条 URL）。
- **参考音频硬约束**（违反会直接报错）：WAV 或 MP3、**时长 2–30 秒**、≤15MB、URL 可公开访问。本地文件必须先 `FileBatchUpload` 换 URL。
- 已踩坑：`zh-dock-blue-bag.mp3` 只有 1.68s，作为参考被拒；换 ≥2s 的文件即成功。
- 返回 WAV 的 CDN URL，**立即下载**到 `tmp/voice-regen/wav/…`，链接可能过期。⚠️ 已踩坑（2026-12-22 样音实测）：短链用默认设置 `curl -L` 会 404 或中途断流，**必须加 `--http1.1`**（`curl -sL --http1.1 -m 120 -o <wav> <url>`）；偶发失败重试 1–3 次即可成功。
- 失败处理：按错误信息修正后**只重试一次**；仍失败则记录台账跳过，批次末尾汇总人工处理。
- 并行度：每轮 4–6 个调用为宜，勿超 6。

## 5. 参考音频表（每角色固定，保证跨条音色一致）

所有参考取自仓库现有已验收音频（时长已用 afinfo 实测）。**同一角色+口音全程只用同一条参考**，这是音色一致性的关键。

| 角色 | en-GB 参考 | en-US 参考 |
| --- | --- | --- |
| narrator_en | `en-GB/guide-load.mp3`（2.7s，已验证） | `en-US/guide-under.mp3`（2.54s）⚠️ 勿用 guide-load（美版仅 1.75s） |
| frog_en | `en-GB/bird-letter.mp3`（4.0s） | `en-US/bird-letter.mp3`（2.8s） |
| bird_en | `en-GB/bird-invited.mp3`（5.1s） | `en-US/bird-invited.mp3`（4.8s） |
| duck_en | `en-GB/duck-intro-frog.mp3`（6.7s） | `en-US/duck-intro-frog.mp3`（5.5s） |
| bear_en | `en-GB/bear-intro-frog.mp3`（5.8s） | `en-US/bear-intro-frog.mp3`（5.4s） |
| tangtang_en | `en-GB/river-night.mp3`（5.7s） | `en-US/river-night.mp3`（4.6s） |
| captain_en | `en-GB/where.mp3` ⚠️ 仅 0.86s，需补静音（见下） | `en-US/where.mp3` ⚠️ 0.89s，同上 |
| tangtang_zh | 引导句用 `zh-load.mp3`（8.0s）；订单提示句用 `zh-dock-3-mail.mp3`（2.8s）或 `zh-mail.mp3`（4.5s） | — |

船长参考补静音（装好 ffmpeg 后执行，产物放 tmp，不入库）：

```bash
ffmpeg -y -i assets/voice/en-GB/where.mp3 -af "apad=pad_dur=1.8" tmp/voice-regen/ref-captain-gb.wav
ffmpeg -y -i assets/voice/en-US/where.mp3 -af "apad=pad_dur=1.8" tmp/voice-regen/ref-captain-us.wav
```

### Prompt 模板（与已验收样音一致）

英文（英式把「英式」换成对应口音；美式写「美式英语」）：

> 严格参考 @音频1 中{角色描述}的音色、语速与温柔亲切的儿童故事讲述风格，用同一个声音清晰、稍慢地朗读这句话：{text} 只输出这一句纯人声，安静干净，无背景音乐和音效。

中文（糖糖）：

> 严格参考 @音频1 中糖糖的中文女童声音色、语速与活泼亲切的语气，用同一个声音清晰地朗读这句话：{text} 只输出这一句纯人声，安静干净，无背景音乐和音效。

角色描述：narrator_en=英文女声旁白；tangtang_en/tangtang_zh=主角糖糖（女童）；frog_en/bird_en/duck_en/bear_en/captain_en=对应动物居民（以参考音频听感为准，勿自行改性别年龄）。

### 已验收金样（2026-12-22，链接失效可按上表重生成）

| 台词 | 参考 | 样音 URL |
| --- | --- | --- |
| monkey-two-apple "Two apples for Monkey, please." | en-GB/guide-load | https://aka.doubaocdn.com/s/WHfCgBNV6J |
| fruit-load "Listen for the number and the food. Which basket goes on the boat?" | en-GB/guide-load | https://aka.doubaocdn.com/s/LWxI83umqU |
| zh-two-banana 「信里要两根香蕉。」 | zh-dock-3-mail | https://aka.doubaocdn.com/s/qBN0BzzG2B |
| zh-fruit-load 「听听数量和食物。点一个果篮装船，还可以换。」 | zh-load | https://aka.doubaocdn.com/s/vVG6M5uQ5X |

这 4 条 WAV 下载归一后可直接作为成品入库，不必重生成。

## 6. 执行阶段

### 阶段 1 · 角色样音确认（约 13 条）——✅ 已完成（2026-12-22）

- 6 个英文角色 × 英美各 1 条共 12 条全部生成、下载、归一化成功；本机 ASR（Qwen3-ASR-0.6B）逐条转写核对，12/12 逐字全对（含 sail、复数尾音）。
- 船长补静音参考验证通过：apad 至 2.58s 的参考未把尾部静音学进生成结果，成品 "Where to?" 归一后 0.75–0.84s 干净无拖尾。
- 样音成品留存 `tmp/voice-regen/samples/{en-GB,en-US}/`，用户已试听确认（「确认通过」），进入阶段 2。
- 经验：短链下载需 `curl --http1.1`（见 §4）。

### 阶段 2 · 批量生成（518 条）

- 按「角色 → 口音」分组推进，每轮 4–6 条并行；每条生成后立即下载 WAV、写台账。
- 顺序建议：narrator_en（量最大，先跑）→ 中文 → 其余角色；英文先英式后美式。
- 可选自动质检：用 `analyze_audio` 转写抽查，重点核对数字（one/two/three）、复数尾音（apples/bananas）与中文量词（根/个）是否读对；每批抽 10%。

### 阶段 3 · 归一化入库

对每个 WAV 执行（与 generate-voice.py 完全一致的滤镜链）：

```bash
ffmpeg -y -hide_banner -loglevel error -i "$SRC" \
  -af "silenceremove=start_periods=1:start_silence=0.04:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_silence=0.06:start_threshold=-45dB,areverse,loudnorm=I=-16:TP=-1.5:LRA=11" \
  -ar 24000 -ac 1 -b:a 96k "$DST"
```

`$DST` 按 §2 路径直接覆盖旧文件（旧音色在 git 历史中可回滚）。完成后核对数量：en-GB 219、en-US 219、根目录 zh 80。

### 阶段 4 · 清单与索引

1. `scripts/voice-manifest.json`：删除全部 52 处 `"pending": true`（其余字段不动；roles.providers 保留供未来 API 使用）。
2. `assets/voice/index.json`：确认 `availableAccents` 含 `["en-GB","en-US"]`（逻辑见 generate-voice.py 的 update_index：非 pending 英文 key 在两个口音目录齐全即列入）。
3. `scripts/README-voice.md`：更新录制来源说明——2026-12 起全部台词由豆包内置 audio_to_audio_plus 参考生成（参考表见本文档 §5），替换原 Kokoro v1.0 / Qwen3-TTS Vivian 基线；待录数归零。
4. ⚠️ `assets/voice/.voice-lock.json` **已入库（git 追踪，428 条记录）**，本文档初版称其「未入库、无需处理」系误判，特此更正。全量替换后由收尾脚本按新来源重写：每条 provider 记 `audio_to_audio_plus`，model 记 `seed-audio-reference@<参考音频相对路径>`，input_sha256 沿用原算法（对 manifest 文本计算），旧 file_sha256 因音频已变须全部按新文件重算。重写后跑 `npm run check` 确认校验不报错。

### 阶段 5 · 同步与回归

```bash
node scripts/build-local-data.cjs   # 同步 data/local-data.js（pending 集合驱动文字上线，必须重建）
npm run check                       # 含 local-data 同步、语音/美术清单校验
npm run test:unit
npm run test:e2e                    # 13 用例；ep2-1-jackets 真实语音约 256s，Runner 上限已放宽 300s，勿误判挂起
```

`sw.js` 的 `CACHE_NAME` 递增一版（当前 v18 → v19），否则老玩家 PWA 缓存不更新音频。

### 阶段 6 · 试听验收与提交

- 抽查清单：① 数量词与复数尾音清晰（two apples vs one apple）；② 中文量词（一根/两根香蕉）；③ 各角色音色与参考一致、跨条不漂移；④ 中英切换自然；⑤ 响度一致（-16 LUFS）。
- 每阶段完成即本地提交（`feat:`/`chore:`/`docs:` 前缀）；**未经用户明确指示不 push**。
- 全部完成后勾选 [todo.md](todo.md) 对应项。

## 7. 断点续跑台账

`tmp/voice-regen/progress.json`（gitignored），每条记录：

```json
{"key":"monkey-two-apple","accent":"en-GB","status":"done","wav":"tmp/voice-regen/wav/en-GB/monkey-two-apple.wav","normalized":true}
```

status：`pending / generated / normalized / failed`。重启会话后先读台账，跳过 `normalized` 条目；`generated` 未归一的补跑 ffmpeg；`failed` 汇总重试。台账与 WAV 都在 tmp，换设备需重新生成未完成部分（已完成入库的 mp3 随 git 同步）。

## 8. 风险与回滚

| 风险 | 对策 |
| --- | --- |
| 跨次生成音色漂移 | 每角色+口音固定同一参考；每批抽听；发现漂移立即停批排查 |
| 参考 <2s 被拒 | 用 §5 表内已验证文件；captain 按补静音命令处理 |
| CDN 链接过期 | 生成后立即下载 WAV；金样失效则重生成 |
| 读错数字/复数 | analyze_audio 转写抽查 + 人工试听重点句 |
| 整体不满意 | 旧音频全部在 git 历史（基线 `00289b8`），`git checkout 00289b8 -- assets/voice scripts/voice-manifest.json` 即可整体回滚 |

## 9. 验收标准

- [ ] 518 个 mp3 全部替换，规格 24kHz/单声道/96k/-16LUFS，数量核对通过
- [ ] manifest 无 pending；index.json 双口音齐全；README-voice 来源已更新
- [ ] local-data 重建；npm run check / test:unit / test:e2e（13 用例）全过
- [ ] sw.js 缓存版本递增；用户抽听各角色与数量句通过
- [ ] 分阶段本地提交，工作区干净；推送待用户指示