# 美术素材生成与自定义指南

与配音管线（`scripts/generate-voice.py`）保持对称，本目录提供**多接口可插拔、全局画风可一键替换、自动抠透明底与转 WebP** 的本地美术构建管线。只在开发期运行，游戏运行时仍只加载 `assets/art/*.webp`。

## 目录布局

- `scripts/art-manifest.json`：唯一数据源，定义全局画风（`style.sprite` / `style.scene`）与全部角色、货物、场景清单。
- `scripts/generate-art.py`：生成脚本（纯 Python 标准库 + Pillow，无需额外 `pip install`）。
- `assets/art/*.webp`：游戏成品图。
- `assets/art/.art-lock.json`：SHA-256 增量构建锁，避免重复调用付费 API。

## 1. 横向对比不同绘图 API

先挑 2 张代表性图（如 `duck` 和 `hat`）输出到临时目录对比画风，不改动正式资源：

```bash
# OpenAI gpt-image-1（支持原生透明底与 OPENAI_BASE_URL 兼容网关）
OPENAI_API_KEY=sk-... python3 scripts/generate-art.py \
  --provider openai --only duck hat --out-dir tmp/audition/art/openai

# Google Gemini / Imagen 3
GEMINI_API_KEY=... python3 scripts/generate-art.py \
  --provider gemini --only duck hat --out-dir tmp/audition/art/gemini

# fal.ai Flux
FAL_KEY=... python3 scripts/generate-art.py \
  --provider fal --only duck hat --out-dir tmp/audition/art/fal
```

## 2. 正式生成与自定义画风

- **增量补齐新增角色/道具**：在 `scripts/art-manifest.json` 的 `assets` 中追加条目后运行：
  ```bash
  OPENAI_API_KEY=sk-... python3 scripts/generate-art.py --provider openai
  ```
- **一键切换全局画风**：修改 `art-manifest.json` 顶层的 `style.sprite` / `style.scene`，然后加 `--force` 全量重绘。
- **单张重刷**：`python3 scripts/generate-art.py --provider openai --only duck --force`
- **锁定满意图片或手绘图**：在对应条目加 `"source": "manual"`，脚本会自动跳过，绝不误覆盖。
- **离线校验**（含交叉检查 `data/quests.json`）：
  ```bash
  python3 scripts/generate-art.py --check
  ```

## 3. 接入新绘图接口

在 `scripts/generate-art.py` 中继承 `ImageProvider` 实现 `generate(job) -> bytes` 并注册到 `PROVIDERS` 即可（如即梦、豆包、Replicate、Stability 等）；后处理的白底抠图、裁切、缩放和 WebP 压缩会自动复用。
