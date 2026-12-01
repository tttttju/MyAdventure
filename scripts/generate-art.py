#!/usr/bin/env python3
"""
Pluggable multi-provider art asset generator for Moonlight Post.

Zero extra third-party Python dependencies beyond Pillow (PIL) + stdlib urllib.
Supports:
  - Multiple paid image generation APIs (openai, gemini, fal)
  - Global style prompt + per-asset prompts in scripts/art-manifest.json
  - Automatic white-background removal (border flood-fill), tight cropping,
    resizing, and WebP conversion for sprites
  - Incremental builds via SHA-256 lockfile (assets/art/.art-lock.json)
  - Manual asset protection ("source": "manual")
  - Audition mode (--out-dir) for side-by-side provider comparison
  - Offline integrity check (--check) cross-checked with data/quests.json

Examples:
  # Check manifest, quests.json references, and existing WebP files offline
  python3 scripts/generate-art.py --check

  # Audition 2 sprites with OpenAI into a temporary folder
  OPENAI_API_KEY=... python3 scripts/generate-art.py --provider openai \
    --only duck hat --out-dir tmp/audition/art/openai

  # Regenerate only changed sprites/scenes into assets/art/
  OPENAI_API_KEY=... python3 scripts/generate-art.py --provider openai
"""

from __future__ import annotations

import argparse
import base64
import hashlib
import io
import json
import os
import sys
import urllib.error
import urllib.request
from collections import deque
from dataclasses import dataclass
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_MANIFEST = ROOT / "scripts" / "art-manifest.json"
DEFAULT_OUT_DIR = ROOT / "assets" / "art"
QUESTS_PATH = ROOT / "data" / "quests.json"
LOCK_FILENAME = ".art-lock.json"


@dataclass(frozen=True)
class ArtJob:
    key: str
    kind: str  # "sprite" or "scene"
    prompt: str
    aspect: str
    max_size: int
    remove_bg: bool
    output_path: Path
    lock_key: str
    manual: bool
    provider_cfg: dict[str, Any]


def http_request(
    url: str,
    *,
    method: str = "POST",
    headers: dict[str, str],
    body: bytes | None = None,
    timeout: int = 120,
) -> bytes:
    req = urllib.request.Request(url, data=body, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return resp.read()
    except urllib.error.HTTPError as exc:
        detail = exc.read().decode("utf-8", errors="replace")[:500]
        raise RuntimeError(f"HTTP {exc.code} from {url}: {detail}") from exc
    except urllib.error.URLError as exc:
        raise RuntimeError(f"Network error calling {url}: {exc.reason}") from exc


class ImageProvider:
    name: str = ""
    required_env: tuple[str, ...] = ()

    def check_env(self) -> None:
        missing = [k for k in self.required_env if not os.environ.get(k)]
        if missing:
            raise RuntimeError(
                f"Provider '{self.name}' requires environment variable(s): {', '.join(missing)}"
            )

    def generate(self, job: ArtJob) -> bytes:
        """Return raw image bytes (PNG/JPEG/WebP)."""
        raise NotImplementedError


class OpenAIImageProvider(ImageProvider):
    """OpenAI Images API (gpt-image-1; supports OPENAI_BASE_URL gateways and native transparency)."""

    name = "openai"
    required_env = ("OPENAI_API_KEY",)

    def generate(self, job: ArtJob) -> bytes:
        base_url = os.environ.get("OPENAI_BASE_URL", "https://api.openai.com/v1").rstrip("/")
        api_key = os.environ["OPENAI_API_KEY"]
        model = job.provider_cfg.get("model", "gpt-image-1")
        size_map = {
            "1:1": "1024x1024",
            "3:2": "1536x1024",
            "16:9": "1536x1024",
            "2:3": "1024x1536",
        }
        payload: dict[str, Any] = {
            "model": model,
            "prompt": job.prompt,
            "size": job.provider_cfg.get("size", size_map.get(job.aspect, "1024x1024")),
            "quality": job.provider_cfg.get("quality", "high"),
            "output_format": "png",
        }
        if job.remove_bg and model.startswith("gpt-image"):
            payload["background"] = "transparent"

        raw = http_request(
            f"{base_url}/images/generations",
            headers={
                "Authorization": f"Bearer {api_key}",
                "Content-Type": "application/json",
            },
            body=json.dumps(payload).encode("utf-8"),
        )
        data = json.loads(raw.decode("utf-8"))
        item = (data.get("data") or [{}])[0]
        if item.get("b64_json"):
            return base64.b64decode(item["b64_json"])
        if item.get("url"):
            return http_request(item["url"], method="GET", headers={})
        raise RuntimeError(f"Unexpected OpenAI image response: {data}")


class GeminiImagenProvider(ImageProvider):
    """Google Gemini / Imagen 3 REST API."""

    name = "gemini"
    required_env = ("GEMINI_API_KEY",)

    def generate(self, job: ArtJob) -> bytes:
        api_key = os.environ["GEMINI_API_KEY"]
        model = job.provider_cfg.get("model", "imagen-3.0-generate-002")
        aspect_map = {"1:1": "1:1", "3:2": "4:3", "16:9": "16:9", "2:3": "3:4"}
        payload = {
            "instances": [{"prompt": job.prompt}],
            "parameters": {
                "sampleCount": 1,
                "aspectRatio": job.provider_cfg.get("aspectRatio", aspect_map.get(job.aspect, "1:1")),
            },
        }
        raw = http_request(
            f"https://generativelanguage.googleapis.com/v1beta/models/{model}:predict?key={api_key}",
            headers={"Content-Type": "application/json"},
            body=json.dumps(payload).encode("utf-8"),
        )
        data = json.loads(raw.decode("utf-8"))
        preds = data.get("predictions") or []
        if not preds or "bytesBase64Encoded" not in preds[0]:
            raise RuntimeError(f"Unexpected Gemini Imagen response: {data}")
        return base64.b64decode(preds[0]["bytesBase64Encoded"])


class FalFluxProvider(ImageProvider):
    """fal.ai synchronous Flux endpoint."""

    name = "fal"
    required_env = ("FAL_KEY",)

    def generate(self, job: ArtJob) -> bytes:
        api_key = os.environ["FAL_KEY"]
        model = job.provider_cfg.get("model", "fal-ai/flux/schnell")
        size_map = {
            "1:1": "square_hd",
            "3:2": "landscape_4_3",
            "16:9": "landscape_16_9",
            "2:3": "portrait_4_3",
        }
        payload = {
            "prompt": job.prompt,
            "image_size": job.provider_cfg.get("image_size", size_map.get(job.aspect, "square_hd")),
            "num_images": 1,
        }
        raw = http_request(
            f"https://fal.run/{model}",
            headers={
                "Authorization": f"Key {api_key}",
                "Content-Type": "application/json",
            },
            body=json.dumps(payload).encode("utf-8"),
        )
        data = json.loads(raw.decode("utf-8"))
        images = data.get("images") or []
        if not images or not images[0].get("url"):
            raise RuntimeError(f"Unexpected fal.ai response: {data}")
        return http_request(images[0]["url"], method="GET", headers={})


PROVIDERS: dict[str, ImageProvider] = {
    p.name: p
    for p in (
        OpenAIImageProvider(),
        GeminiImagenProvider(),
        FalFluxProvider(),
    )
}


def load_manifest(path: Path) -> dict[str, Any]:
    return json.loads(path.read_text(encoding="utf-8"))


def build_jobs(
    manifest: dict[str, Any],
    *,
    provider_name: str,
    out_dir: Path,
    only_keys: set[str] | None,
) -> list[ArtJob]:
    styles = manifest.get("style", {})
    ext = manifest.get("output", {}).get("format", "webp")
    jobs: list[ArtJob] = []

    for item in manifest["assets"]:
        key = item["key"]
        if only_keys and key not in only_keys:
            continue
        kind = item.get("kind", "sprite")
        style_prefix = styles.get(kind, "")
        full_prompt = " ".join(p for p in (style_prefix, item["prompt"]) if p).strip()
        lock_key = f"{key}.{ext}"
        jobs.append(
            ArtJob(
                key=key,
                kind=kind,
                prompt=full_prompt,
                aspect=item.get("aspect", "1:1"),
                max_size=int(item.get("max_size", 512 if kind == "sprite" else 1536)),
                remove_bg=bool(item.get("remove_bg", kind == "sprite")),
                output_path=out_dir / lock_key,
                lock_key=lock_key,
                manual=item.get("source") == "manual",
                provider_cfg=item.get("providers", {}).get(provider_name, {}),
            )
        )
    return jobs


def compute_job_hash(provider_name: str, job: ArtJob, out_cfg: dict[str, Any]) -> str:
    payload = {
        "provider": provider_name,
        "kind": job.kind,
        "prompt": job.prompt,
        "aspect": job.aspect,
        "max_size": job.max_size,
        "remove_bg": job.remove_bg,
        "provider_cfg": job.provider_cfg,
        "output": out_cfg,
    }
    return hashlib.sha256(
        json.dumps(payload, sort_keys=True, ensure_ascii=False).encode("utf-8")
    ).hexdigest()


def has_transparency(im: Any) -> bool:
    if im.mode != "RGBA":
        return False
    alpha = im.getchannel("A")
    lo, _ = alpha.getextrema()
    return lo < 250


def postprocess_image(raw_bytes: bytes, job: ArtJob, out_cfg: dict[str, Any]) -> None:
    try:
        from PIL import Image
    except ImportError as exc:
        raise RuntimeError("Pillow (PIL) is required for image post-processing.") from exc

    im = Image.open(io.BytesIO(raw_bytes)).convert("RGBA")

    if job.remove_bg and not has_transparency(im):
        threshold = int(out_cfg.get("white_bg_threshold", 242))
        soft = int(out_cfg.get("white_bg_soft", 225))
        w, h = im.size
        px = im.load()
        visited = [[False] * w for _ in range(h)]
        bg = [[False] * w for _ in range(h)]
        q: deque[tuple[int, int]] = deque()

        for x in range(w):
            for y in (0, h - 1):
                r, g, b, _ = px[x, y]
                if r >= soft and g >= soft and b >= soft:
                    visited[y][x] = True
                    q.append((x, y))
        for y in range(h):
            for x in (0, w - 1):
                if not visited[y][x]:
                    r, g, b, _ = px[x, y]
                    if r >= soft and g >= soft and b >= soft:
                        visited[y][x] = True
                        q.append((x, y))

        while q:
            x, y = q.popleft()
            bg[y][x] = True
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                nx, ny = x + dx, y + dy
                if 0 <= nx < w and 0 <= ny < h and not visited[ny][nx]:
                    r, g, b, _ = px[nx, ny]
                    if r >= soft and g >= soft and b >= soft:
                        visited[ny][nx] = True
                        q.append((nx, ny))

        for y in range(h):
            for x in range(w):
                if bg[y][x]:
                    r, g, b, _ = px[x, y]
                    lum = min(r, g, b)
                    if lum >= threshold:
                        px[x, y] = (r, g, b, 0)
                    else:
                        alpha = int(255 * (threshold - lum) / max(1, threshold - soft))
                        px[x, y] = (r, g, b, max(0, min(255, alpha)))

    if job.remove_bg:
        bbox = im.getbbox()
        if bbox:
            im = im.crop(bbox)

    im.thumbnail((job.max_size, job.max_size), Image.Resampling.LANCZOS)
    job.output_path.parent.mkdir(parents=True, exist_ok=True)
    quality = int(out_cfg.get("quality", 90))
    im.save(job.output_path, "WEBP", quality=quality, method=6)


def run_check(manifest: dict[str, Any], out_dir: Path) -> int:
    assets = manifest.get("assets", [])
    ext = manifest.get("output", {}).get("format", "webp")
    errors: list[str] = []
    seen: set[str] = set()

    for item in assets:
        key = item.get("key")
        if not key or key in seen:
            errors.append(f"Duplicate or empty asset key: {key!r}")
        seen.add(key)
        if not item.get("prompt"):
            errors.append(f"Asset '{key}' has empty prompt")
        path = out_dir / f"{key}.{ext}"
        if not path.is_file() or path.stat().st_size == 0:
            errors.append(f"Missing art file: {path.relative_to(ROOT)}")

    if QUESTS_PATH.is_file():
        quests = json.loads(QUESTS_PATH.read_text(encoding="utf-8"))
        for group in ("residents", "items"):
            for k, obj in quests.get(group, {}).items():
                art_rel = obj.get("art")
                if art_rel:
                    art_path = ROOT / art_rel
                    if not art_path.is_file() or art_path.stat().st_size == 0:
                        errors.append(f"quests.json {group}.{k} references missing file: {art_rel}")
                    stem = art_path.stem
                    if stem not in seen:
                        errors.append(f"quests.json {group}.{k} art '{stem}' missing from art-manifest.json")

    if errors:
        print("Art check FAILED:", file=sys.stderr)
        for err in errors:
            print(f"  - {err}", file=sys.stderr)
        return 1

    print(f"Art check OK: {len(assets)} manifest assets present and synced with quests.json.")
    return 0


def parse_args(argv: list[str]) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Generate art assets for Moonlight Post.")
    parser.add_argument("--manifest", type=Path, default=DEFAULT_MANIFEST)
    parser.add_argument("--out-dir", type=Path, default=DEFAULT_OUT_DIR)
    parser.add_argument("--provider", choices=sorted(PROVIDERS.keys()))
    parser.add_argument("--only", nargs="+", help="Generate only the specified asset keys.")
    parser.add_argument("--force", action="store_true", help="Regenerate even if hash matches.")
    parser.add_argument("--dry-run", action="store_true", help="Show planned work without calling API.")
    parser.add_argument("--check", action="store_true", help="Offline integrity check only.")
    parser.add_argument("--list-providers", action="store_true", help="List supported providers.")
    return parser.parse_args(argv)


def main(argv: list[str]) -> int:
    args = parse_args(argv)
    if args.list_providers:
        for name, provider in PROVIDERS.items():
            env_list = ", ".join(provider.required_env) or "(none)"
            print(f"{name:12s}  env: {env_list}")
        return 0

    manifest = load_manifest(args.manifest)
    if args.check:
        return run_check(manifest, args.out_dir)

    provider_name = args.provider or manifest.get("default_provider", "openai")
    provider = PROVIDERS[provider_name]

    only_keys = set(args.only) if args.only else None
    if only_keys:
        known = {a["key"] for a in manifest["assets"]}
        unknown = sorted(only_keys - known)
        if unknown:
            print(f"Unknown asset key(s): {', '.join(unknown)}", file=sys.stderr)
            return 2

    jobs = build_jobs(
        manifest,
        provider_name=provider_name,
        out_dir=args.out_dir,
        only_keys=only_keys,
    )

    is_default_dir = args.out_dir.resolve() == DEFAULT_OUT_DIR.resolve()
    lock_path = args.out_dir / LOCK_FILENAME
    lock_data: dict[str, Any] = {}
    if lock_path.is_file():
        lock_data = json.loads(lock_path.read_text(encoding="utf-8"))

    out_cfg = manifest.get("output", {})
    pending: list[tuple[ArtJob, str]] = []
    skipped_manual = 0
    skipped_cached = 0

    for job in jobs:
        if job.manual:
            skipped_manual += 1
            continue
        h = compute_job_hash(provider_name, job, out_cfg)
        entry = lock_data.get(job.lock_key, {})
        if (
            not args.force
            and job.output_path.is_file()
            and (entry.get("hash") == h or (
                entry.get("accepted_input") == h
                and hashlib.sha256(job.output_path.read_bytes()).hexdigest() == entry.get("sha256")
            ))
        ):
            skipped_cached += 1
            continue
        pending.append((job, h))

    print(
        f"Provider={provider_name} | to generate: {len(pending)}, "
        f"cached: {skipped_cached}, manual: {skipped_manual}"
    )
    if args.dry_run:
        for job, _ in pending:
            print(f"  [dry-run] {job.lock_key} ({job.kind}, remove_bg={job.remove_bg})")
        return 0

    if not pending:
        return 0

    provider.check_env()
    for idx, (job, h) in enumerate(pending, 1):
        print(f"[{idx}/{len(pending)}] {job.lock_key} ({job.kind}) ...")
        raw = provider.generate(job)
        postprocess_image(raw, job, out_cfg)
        lock_data[job.lock_key] = {
            "hash": h,
            "provider": provider_name,
            "kind": job.kind,
        }
        if is_default_dir:
            lock_path.write_text(
                json.dumps(lock_data, indent=2, ensure_ascii=False, sort_keys=True) + "\n",
                encoding="utf-8",
            )
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
