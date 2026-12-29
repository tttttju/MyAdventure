# 配音生成与维护指南

本目录提供一套**多接口可插拔、支持英/美双口音、角色音色分离**的本地配音构建管线。只在开发期运行，游戏运行时仍只加载 `assets/voice/` 下的静态 MP3，不暴露任何 API Key。

## 目录布局

- `scripts/voice-manifest.json`：唯一数据源，定义音频规格、角色音色表（小兔/小熊/船长/糖糖/旁白）与全部台词。
- `scripts/generate-voice.py`：生成脚本（纯 Python 3 标准库 + 本机 `ffmpeg`，无需 `pip install`）。
- `assets/voice/en-GB/*.mp3`：英式英语配音（默认）。
- `assets/voice/en-US/*.mp3`：美式英语配音（可选，生成后在家长面板自动解锁切换）。
- `assets/voice/zh-*.mp3`：糖糖中文提示（中英共用）。
- `assets/voice/index.json`：可用口音索引，由脚本自动维护。
- `assets/voice/.voice-lock.json`：SHA-256 增量构建锁，避免重复调用付费 API。

## 当前配音资源

全量 770 个音频（对应 441 条台词）已录制完成：369 条英文台词（旁白/糖糖/小鸭/小熊/小青蛙/小鸟/船长）× 英式与美式双口音共 738 个，另有 32 条糖糖中文提示（中英共用），清单中已无 `pending` 条目。2026-12 两批全量替换采用豆包内置 `audio_to_audio_plus`（Seed Audio 参考音频克隆）：以各角色既有样音为参考逐条克隆生成，再用 `scripts/voice-regen.cjs normalize`（ffmpeg silenceremove + loudnorm I=-16/TP=-1.5/LRA=11）归一到 24kHz/单声道/96kbps MP3。角色音色记录在构建锁 `.voice-lock.json`（provider: audio_to_audio_plus，含全部文件 SHA-256）。批量补录或重刷可运行 `node scripts/voice-regen.cjs plan --batch 10` 查看待生成清单；修改口音索引后运行 `node scripts/build-local-data.cjs` 同步离线入口。

## 1. 横向试听对比不同付费 API

建议先选 4 条代表性台词（小兔、小熊、船长、糖糖中文）输出到临时目录盲听对比，不改动正式资源：

```bash
# 试听 OpenAI（支持 OPENAI_BASE_URL 指向兼容网关）
OPENAI_API_KEY=sk-... python3 scripts/generate-voice.py \
  --provider openai --accent en-GB \
  --only duck-blue-lamp bear-blue-lamp where zh-blue-lamp \
  --out-dir tmp/audition/openai

# 试听 Azure AI Speech
AZURE_SPEECH_KEY=... AZURE_SPEECH_REGION=eastasia python3 scripts/generate-voice.py \
  --provider azure --accent en-GB \
  --only duck-blue-lamp bear-blue-lamp where zh-blue-lamp \
  --out-dir tmp/audition/azure

# 试听 ElevenLabs
ELEVENLABS_API_KEY=... python3 scripts/generate-voice.py \
  --provider elevenlabs --accent en-GB \
  --only duck-blue-lamp bear-blue-lamp where zh-blue-lamp \
  --out-dir tmp/audition/elevenlabs

# 试听 Google Cloud TTS
GOOGLE_TTS_API_KEY=... python3 scripts/generate-voice.py \
  --provider google --accent en-GB \
  --only duck-blue-lamp bear-blue-lamp where zh-blue-lamp \
  --out-dir tmp/audition/google
```

## 2. 正式生成与增量更新

选定服务商后，生成默认英式英语 + 中文（当前清单共 299 条，含 52 条待录）：

```bash
OPENAI_API_KEY=sk-... python3 scripts/generate-voice.py --provider openai --accent en-GB
```

如需同时提供美式英语供家长面板切换（只生成英文 181 条，不重刷中文）：

```bash
OPENAI_API_KEY=sk-... python3 scripts/generate-voice.py --provider openai --accent en-US --no-zh
```

或一次生成全部口音：

```bash
OPENAI_API_KEY=sk-... python3 scripts/generate-voice.py --provider openai --accent all
```

常用参数：
- `--dry-run`：预览将要生成的条目，不联网。
- `--only <key ...>`：只重刷指定条目。
- `--force`：忽略缓存锁，强制重新生成。
- `--check`：离线校验清单与默认口音音频是否齐全。
- `--list-providers`：查看已支持的接口和环境变量。

## 3. 持续开发与扩展

- **新增台词/新居民**：在 `scripts/voice-manifest.json` 的 `roles` / `lines` 中追加后，直接运行生成脚本即可增量补齐。
- **文字先上线（待录音）**：新台词可先写入 `lines` 并加 `"pending": true`。`--check` 允许该条暂无音频，`--dry-run` 仍会列出待录条目；游戏运行时跳过音频请求并按文字显示。生成音频后移除 `pending` 并运行 `node scripts/build-local-data.cjs` 同步离线索引。
- **保留家长真人录音**：在对应条目上加 `"source": "manual"`，脚本会自动跳过该条，避免被 TTS 覆盖。
- **接入新付费接口（如豆包、MiniMax 等）**：在 `scripts/generate-voice.py` 中继承 `TTSProvider` 实现 `synthesize()` 并注册到 `PROVIDERS`，再在 `voice-manifest.json` 对应角色下补充该 provider 的音色配置即可。
