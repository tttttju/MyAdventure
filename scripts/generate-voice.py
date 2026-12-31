#!/usr/bin/env python3
"""
Pluggable multi-provider voice asset generator for Moonlight Post.

Zero third-party Python dependencies (uses stdlib urllib + local ffmpeg).
Supports:
  - Multiple paid TTS providers (openai, azure, elevenlabs, google)
  - Multiple English accents (en-GB default, en-US optional) + shared Chinese (zh)
  - Incremental builds via SHA-256 lockfile (.voice-lock.json)
  - Manual recording protection ("source": "manual")
  - Audition mode (--out-dir) for side-by-side provider comparison
  - Offline integrity check (--check)

Examples:
  # Check manifest and existing audio files without network access
  python3 scripts/generate-voice.py --check

  # Audition 4 representative lines with OpenAI into a temporary folder
  OPENAI_API_KEY=... python3 scripts/generate-voice.py --provider openai --accent en-GB \
    --only duck-blue-lamp bear-blue-lamp where zh-blue-lamp --out-dir tmp/audition/openai

  # Generate/update default British English + Chinese assets in assets/voice/
  OPENAI_API_KEY=... python3 scripts/generate-voice.py --provider openai --accent en-GB

  # Also generate American English assets (coexists with en-GB)
  OPENAI_API_KEY=... python3 scripts/generate-voice.py --provider openai --accent en-US
"""

from __future__ import annotations

import argparse
import base64
import hashlib
import json
import os
import shutil
import subprocess
import sys
import tempfile
import urllib.error
import urllib.request
from dataclasses import dataclass
from pathlib import Path
from typing import Any
from xml.sax.saxutils import escape as xml_escape

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_MANIFEST = ROOT / "scripts" / "voice-manifest.json"
DEFAULT_OUT_DIR = ROOT / "assets" / "voice"
LOCK_FILENAME = ".voice-lock.json"
INDEX_FILENAME = "index.json"


@dataclass(frozen=True)
class SynthesisJob:
    key: str
    role: str
    lang: str
    accent: str  # "en-GB", "en-US", or "zh"
    text: str
    rate: float
    style: str
    provider_cfg: dict[str, Any]
    output_path: Path
    lock_key: str
    manual: bool


def http_request(
    url: str,
    *,
    method: str = "POST",
    headers: dict[str, str],
    body: bytes,
    timeout: int = 60,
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


class TTSProvider:
    name: str = ""
    required_env: tuple[str, ...] = ()

    def check_env(self) -> None:
        missing = [k for k in self.required_env if not os.environ.get(k)]
        if missing:
            raise RuntimeError(
                f"Provider '{self.name}' requires environment variable(s): {', '.join(missing)}"
            )

    def synthesize(self, job: SynthesisJob) -> tuple[bytes, str]:
        """Return (raw_audio_bytes, file_extension_without_dot)."""
        raise NotImplementedError


class OpenAIProvider(TTSProvider):
    """OpenAI Audio Speech API (also works with OpenAI-compatible gateways via OPENAI_BASE_URL)."""

    name = "openai"
    required_env = ("OPENAI_API_KEY",)

    def synthesize(self, job: SynthesisJob) -> tuple[bytes, str]:
        base_url = os.environ.get("OPENAI_BASE_URL", "https://api.openai.com/v1").rstrip("/")
        api_key = os.environ["OPENAI_API_KEY"]
        cfg = job.provider_cfg
        model = cfg.get("model", "gpt-4o-mini-tts")
        voice = cfg.get("voice", "sage")

        accent_hint = {
            "en-GB": "Speak in natural, clear British English (en-GB).",
            "en-US": "Speak in natural, clear American English (en-US).",
            "zh": "请使用标准、亲切自然的中文普通话。",
        }.get(job.accent, "")
        instructions = " ".join(part for part in (accent_hint, job.style) if part).strip()

        payload: dict[str, Any] = {
            "model": model,
            "voice": voice,
            "input": job.text,
            "response_format": "mp3",
            "speed": max(0.25, min(4.0, float(job.rate))),
        }
        if instructions and "gpt-4o" in model:
            payload["instructions"] = instructions

        data = http_request(
            f"{base_url}/audio/speech",
            headers={
                "Authorization": f"Bearer {api_key}",
                "Content-Type": "application/json",
            },
            body=json.dumps(payload).encode("utf-8"),
        )
        return data, "mp3"


class AzureSpeechProvider(TTSProvider):
    """Azure AI Speech Neural TTS via REST + SSML."""

    name = "azure"
    required_env = ("AZURE_SPEECH_KEY", "AZURE_SPEECH_REGION")

    def synthesize(self, job: SynthesisJob) -> tuple[bytes, str]:
        api_key = os.environ["AZURE_SPEECH_KEY"]
        region = os.environ["AZURE_SPEECH_REGION"]
        accent_cfg = job.provider_cfg.get(job.accent)
        if not isinstance(accent_cfg, dict) or not accent_cfg.get("voice"):
            raise RuntimeError(
                f"Azure voice not configured for role '{job.role}' and accent '{job.accent}'"
            )

        voice = accent_cfg["voice"]
        xml_lang = "zh-CN" if job.accent == "zh" else job.accent
        rate_str = accent_cfg.get("rate") or f"{round((job.rate - 1.0) * 100):+d}%"
        pitch_attr = f' pitch="{xml_escape(accent_cfg["pitch"])}"' if accent_cfg.get("pitch") else ""

        ssml = (
            f"<speak version='1.0' xml:lang='{xml_escape(xml_lang)}'>"
            f"<voice name='{xml_escape(voice)}'>"
            f"<prosody rate='{xml_escape(rate_str)}'{pitch_attr}>"
            f"{xml_escape(job.text)}"
            f"</prosody></voice></speak>"
        )
        data = http_request(
            f"https://{region}.tts.speech.microsoft.com/cognitiveservices/v1",
            headers={
                "Ocp-Apim-Subscription-Key": api_key,
                "Content-Type": "application/ssml+xml",
                "X-Microsoft-OutputFormat": "audio-24khz-96kbitrate-mono-mp3",
                "User-Agent": "moonlight-post-voice-generator",
            },
            body=ssml.encode("utf-8"),
        )
        return data, "mp3"


class ElevenLabsProvider(TTSProvider):
    """ElevenLabs Text-to-Speech API."""

    name = "elevenlabs"
    required_env = ("ELEVENLABS_API_KEY",)

    def synthesize(self, job: SynthesisJob) -> tuple[bytes, str]:
        api_key = os.environ["ELEVENLABS_API_KEY"]
        accent_cfg = job.provider_cfg.get(job.accent)
        if not isinstance(accent_cfg, dict) or not accent_cfg.get("voice_id"):
            raise RuntimeError(
                f"ElevenLabs voice_id not configured for role '{job.role}' and accent '{job.accent}'"
            )

        voice_id = accent_cfg["voice_id"]
        model_id = job.provider_cfg.get("model", "eleven_multilingual_v2")
        payload = {
            "text": job.text,
            "model_id": model_id,
            "voice_settings": {
                "stability": 0.65,
                "similarity_boost": 0.75,
                "speed": max(0.7, min(1.2, float(job.rate))),
            },
        }
        data = http_request(
            f"https://api.elevenlabs.io/v1/text-to-speech/{voice_id}?output_format=mp3_22050_32",
            headers={
                "xi-api-key": api_key,
                "Content-Type": "application/json",
                "Accept": "audio/mpeg",
            },
            body=json.dumps(payload).encode("utf-8"),
        )
        return data, "mp3"


class GoogleCloudTTSProvider(TTSProvider):
    """Google Cloud Text-to-Speech v1 REST API."""

    name = "google"
    required_env = ("GOOGLE_TTS_API_KEY",)

    def synthesize(self, job: SynthesisJob) -> tuple[bytes, str]:
        api_key = os.environ["GOOGLE_TTS_API_KEY"]
        accent_cfg = job.provider_cfg.get(job.accent)
        if not isinstance(accent_cfg, dict) or not accent_cfg.get("voice"):
            raise RuntimeError(
                f"Google Cloud voice not configured for role '{job.role}' and accent '{job.accent}'"
            )

        payload = {
            "input": {"text": job.text},
            "voice": {
                "languageCode": accent_cfg.get("language_code", job.accent),
                "name": accent_cfg["voice"],
            },
            "audioConfig": {
                "audioEncoding": "MP3",
                "speakingRate": max(0.25, min(4.0, float(job.rate))),
            },
        }
        raw = http_request(
            f"https://texttospeech.googleapis.com/v1/text:synthesize?key={api_key}",
            headers={"Content-Type": "application/json"},
            body=json.dumps(payload).encode("utf-8"),
        )
        parsed = json.loads(raw.decode("utf-8"))
        if "audioContent" not in parsed:
            raise RuntimeError(f"Unexpected Google TTS response: {parsed}")
        return base64.b64decode(parsed["audioContent"]), "mp3"


PROVIDERS: dict[str, TTSProvider] = {
    p.name: p
    for p in (
        OpenAIProvider(),
        AzureSpeechProvider(),
        ElevenLabsProvider(),
        GoogleCloudTTSProvider(),
    )
}


def load_manifest(path: Path) -> dict[str, Any]:
    with path.open("r", encoding="utf-8") as f:
        return json.load(f)


def resolve_output_path(out_dir: Path, key: str, lang: str, accent: str) -> tuple[Path, str]:
    if lang == "zh":
        rel = f"{key}.mp3"
    else:
        rel = f"{accent}/{key}.mp3"
    return out_dir / rel, rel


def build_jobs(
    manifest: dict[str, Any],
    *,
    provider_name: str,
    accents: list[str],
    out_dir: Path,
    only_keys: set[str] | None,
    include_zh: bool,
) -> list[SynthesisJob]:
    roles = manifest["roles"]
    jobs: list[SynthesisJob] = []
    seen_lock_keys: set[str] = set()

    for line in manifest["lines"]:
        key = line["key"]
        if only_keys and key not in only_keys:
            continue
        role_name = line["role"]
        role = roles[role_name]
        lang = role["lang"]
        if lang == "zh" and not include_zh:
            continue

        target_accents = ["zh"] if lang == "zh" else accents
        rate = float(line.get("rate", role.get("rate", 1.0)))
        style = line.get("style", role.get("style", ""))
        provider_cfg = role.get("providers", {}).get(provider_name, {})
        manual = line.get("source") == "manual"

        for accent in target_accents:
            out_path, lock_key = resolve_output_path(out_dir, key, lang, accent)
            if lock_key in seen_lock_keys:
                continue
            seen_lock_keys.add(lock_key)
            accent_texts = line.get("textByAccent") if isinstance(line.get("textByAccent"), dict) else {}
            line_text = accent_texts.get(accent) or line["text"]
            jobs.append(
                SynthesisJob(
                    key=key,
                    role=role_name,
                    lang=lang,
                    accent=accent,
                    text=line_text,
                    rate=rate,
                    style=style,
                    provider_cfg=provider_cfg,
                    output_path=out_path,
                    lock_key=lock_key,
                    manual=manual,
                )
            )
    return jobs


def compute_job_hash(provider_name: str, job: SynthesisJob, audio_cfg: dict[str, Any]) -> str:
    fingerprint = {
        "provider": provider_name,
        "accent": job.accent,
        "role": job.role,
        "text": job.text,
        "rate": job.rate,
        "style": job.style,
        "provider_cfg": job.provider_cfg,
        "audio": audio_cfg,
    }
    encoded = json.dumps(fingerprint, sort_keys=True, ensure_ascii=False).encode("utf-8")
    return hashlib.sha256(encoded).hexdigest()


def normalize_audio(raw_bytes: bytes, ext: str, dst: Path, audio_cfg: dict[str, Any]) -> None:
    ffmpeg = shutil.which("ffmpeg")
    if not ffmpeg:
        raise RuntimeError("ffmpeg is required for audio normalization but was not found in PATH.")

    dst.parent.mkdir(parents=True, exist_ok=True)
    filters: list[str] = []
    if audio_cfg.get("trim_silence", True):
        # Trim leading/trailing dead air while keeping a soft natural edge.
        filters.append("silenceremove=start_periods=1:start_silence=0.04:start_threshold=-45dB")
        filters.append("areverse")
        filters.append("silenceremove=start_periods=1:start_silence=0.06:start_threshold=-45dB")
        filters.append("areverse")
    loudnorm = (
        f"loudnorm=I={audio_cfg.get('loudnorm_i', -16)}"
        f":TP={audio_cfg.get('loudnorm_tp', -1.5)}"
        f":LRA={audio_cfg.get('loudnorm_lra', 11)}"
    )
    filters.append(loudnorm)

    with tempfile.TemporaryDirectory() as tmp:
        src = Path(tmp) / f"in.{ext}"
        src.write_bytes(raw_bytes)
        cmd = [
            ffmpeg,
            "-y",
            "-hide_banner",
            "-loglevel",
            "error",
            "-i",
            str(src),
            "-af",
            ",".join(filters),
            "-ar",
            str(audio_cfg.get("sample_rate", 24000)),
            "-ac",
            str(audio_cfg.get("channels", 1)),
            "-b:a",
            str(audio_cfg.get("bitrate", "96k")),
            str(dst),
        ]
        proc = subprocess.run(cmd, capture_output=True, text=True)
        if proc.returncode != 0:
            raise RuntimeError(f"ffmpeg failed for {dst.name}: {proc.stderr.strip()}")


def update_index(manifest: dict[str, Any], out_dir: Path) -> dict[str, Any]:
    """Write assets/voice/index.json listing accents whose full English line set exists."""
    en_keys = [
        line["key"]
        for line in manifest["lines"]
        if manifest["roles"][line["role"]]["lang"] == "en" and not line.get("pending")
    ]
    available: list[str] = []
    for accent in manifest.get("supported_accents", ["en-GB", "en-US"]):
        if all((out_dir / accent / f"{k}.mp3").is_file() for k in en_keys):
            available.append(accent)

    index_data = {
        "defaultAccent": manifest.get("default_accent", "en-GB"),
        "availableAccents": available,
    }
    (out_dir / INDEX_FILENAME).write_text(
        json.dumps(index_data, indent=2, ensure_ascii=False) + "\n",
        encoding="utf-8",
    )
    return index_data


def run_check(manifest: dict[str, Any], out_dir: Path) -> int:
    roles = manifest.get("roles", {})
    lines = manifest.get("lines", [])
    errors: list[str] = []

    seen_keys: set[str] = set()
    for line in lines:
        key = line.get("key")
        role = line.get("role")
        if not key or key in seen_keys:
            errors.append(f"Duplicate or empty line key: {key!r}")
        seen_keys.add(key)
        if role not in roles:
            errors.append(f"Line '{key}' references unknown role '{role}'")
        if not line.get("text"):
            errors.append(f"Line '{key}' has empty text")
        if "textByAccent" in line:
            tba = line.get("textByAccent")
            if not isinstance(tba, dict) or any(not str(v).strip() for v in tba.values()):
                errors.append(f"Line '{key}' has invalid textByAccent map")

    pending_lines = 0
    default_accent = manifest.get("default_accent", "en-GB")
    for line in lines:
        if line.get("pending"):
            pending_lines += 1
            continue
        lang = roles[line["role"]]["lang"]
        accent = "zh" if lang == "zh" else default_accent
        path, rel = resolve_output_path(out_dir, line["key"], lang, accent)
        if not path.is_file() or path.stat().st_size == 0:
            errors.append(f"Missing default audio file: {rel}")

    index_path = out_dir / INDEX_FILENAME
    if not index_path.is_file():
        errors.append(f"Missing voice index file: {INDEX_FILENAME}")
    else:
        idx = json.loads(index_path.read_text(encoding="utf-8"))
        if default_accent not in idx.get("availableAccents", []):
            errors.append(f"Default accent '{default_accent}' not listed in {INDEX_FILENAME}")

    if errors:
        print("Voice check FAILED:", file=sys.stderr)
        for err in errors:
            print(f"  - {err}", file=sys.stderr)
        return 1

    pending_note = f", {pending_lines} pending (text-only)" if pending_lines else ""
    print(
        f"Voice check OK: {len(lines)} manifest lines, default accent '{default_accent}' complete{pending_note}."
    )
    return 0


def parse_args(argv: list[str]) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Generate normalized voice assets for Moonlight Post."
    )
    parser.add_argument("--manifest", type=Path, default=DEFAULT_MANIFEST)
    parser.add_argument("--out-dir", type=Path, default=DEFAULT_OUT_DIR)
    parser.add_argument(
        "--provider",
        choices=sorted(PROVIDERS.keys()),
        help="TTS provider to use (defaults to manifest default_provider).",
    )
    parser.add_argument(
        "--accent",
        default=None,
        help="English accent to generate: en-GB, en-US, or all (defaults to manifest default_accent).",
    )
    parser.add_argument(
        "--only",
        nargs="+",
        help="Generate only the specified line keys (useful for quick retries or auditions).",
    )
    parser.add_argument("--no-zh", action="store_true", help="Skip Mandarin Chinese lines.")
    parser.add_argument("--force", action="store_true", help="Regenerate even if hash matches.")
    parser.add_argument("--dry-run", action="store_true", help="Show planned work without calling API.")
    parser.add_argument("--check", action="store_true", help="Offline integrity check only.")
    parser.add_argument(
        "--list-providers", action="store_true", help="Print supported providers and required env vars."
    )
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
    supported_accents = manifest.get("supported_accents", ["en-GB", "en-US"])
    accent_arg = args.accent or manifest.get("default_accent", "en-GB")
    if accent_arg == "all":
        accents = list(supported_accents)
    elif accent_arg in supported_accents:
        accents = [accent_arg]
    else:
        print(
            f"Unsupported accent '{accent_arg}'. Choose from: {', '.join(supported_accents)}, all",
            file=sys.stderr,
        )
        return 2

    only_keys = set(args.only) if args.only else None
    if only_keys:
        known = {line["key"] for line in manifest["lines"]}
        unknown = sorted(only_keys - known)
        if unknown:
            print(f"Unknown key(s): {', '.join(unknown)}", file=sys.stderr)
            return 2

    jobs = build_jobs(
        manifest,
        provider_name=provider_name,
        accents=accents,
        out_dir=args.out_dir,
        only_keys=only_keys,
        include_zh=not args.no_zh,
    )

    is_default_dir = args.out_dir.resolve() == DEFAULT_OUT_DIR.resolve()
    lock_path = args.out_dir / LOCK_FILENAME
    lock_data: dict[str, Any] = {}
    if lock_path.is_file():
        lock_data = json.loads(lock_path.read_text(encoding="utf-8"))

    audio_cfg = manifest.get("audio", {})
    pending: list[tuple[SynthesisJob, str]] = []
    skipped_manual = 0
    skipped_cached = 0

    for job in jobs:
        if job.manual:
            skipped_manual += 1
            continue
        h = compute_job_hash(provider_name, job, audio_cfg)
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
        f"Provider={provider_name} Accents={','.join(accents)} | "
        f"to generate: {len(pending)}, cached: {skipped_cached}, manual: {skipped_manual}"
    )
    if args.dry_run:
        for job, _ in pending:
            print(f"  [dry-run] {job.lock_key} ({job.role}) <- {job.text}")
        return 0

    if not pending:
        if is_default_dir:
            update_index(manifest, args.out_dir)
        return 0

    provider.check_env()
    for idx, (job, h) in enumerate(pending, 1):
        print(f"[{idx}/{len(pending)}] {job.lock_key} ({job.role}) ...")
        raw, ext = provider.synthesize(job)
        normalize_audio(raw, ext, job.output_path, audio_cfg)
        lock_data[job.lock_key] = {
            "hash": h,
            "provider": provider_name,
            "role": job.role,
            "accent": job.accent,
        }
        if is_default_dir:
            lock_path.write_text(
                json.dumps(lock_data, indent=2, ensure_ascii=False, sort_keys=True) + "\n",
                encoding="utf-8",
            )

    if is_default_dir:
        idx_info = update_index(manifest, args.out_dir)
        print(f"Updated {INDEX_FILENAME}: availableAccents={idx_info['availableAccents']}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
