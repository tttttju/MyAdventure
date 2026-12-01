#!/usr/bin/env python3
"""Build missing preview art and spoken MP3s locally (Pillow, libespeak-ng, ffmpeg)."""
import ctypes
import ctypes.util
import json
import runpy
import subprocess
import tempfile
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]


def sprite(key, output):
    image = Image.new("RGBA", (256, 256))
    draw = ImageDraw.Draw(image)
    ink = "#543e36"
    if key == "bird":
        draw.polygon([(73, 139), (17, 113), (37, 165), (85, 183)], fill="#c96a5e", outline=ink, width=5)
        for x in (110, 152):
            draw.line([(x, 180), (x, 212), (x - 16, 219)], fill=ink, width=7)
        draw.ellipse((56, 78, 204, 192), fill="#e68f67", outline=ink, width=6)
        draw.ellipse((121, 40, 215, 134), fill="#f0ab75", outline=ink, width=6)
        draw.ellipse((81, 111, 151, 162), fill="#b85e52", outline=ink, width=4)
        draw.polygon([(209, 80), (239, 94), (210, 104)], fill="#edb547", outline=ink, width=4)
        draw.ellipse((178, 66, 193, 82), fill=ink)
        draw.ellipse((181, 68, 186, 73), fill="white")
    else:
        color, item = key.split("-")
        fabric = {"yellow": "#f4bf35", "green": "#42a66a"}[color]
        trim = {"yellow": "#ffe398", "green": "#97d4a0"}[color]
        if item == "jacket":
            draw.polygon([(83, 45), (104, 38), (151, 38), (176, 45), (231, 136),
                          (196, 159), (170, 121), (175, 213), (81, 213),
                          (86, 121), (60, 159), (25, 136)], fill=fabric, outline=ink, width=7)
            draw.polygon([(96, 40), (128, 65), (160, 40), (149, 84), (128, 70), (106, 84)], fill=trim, outline=ink, width=4)
            draw.line((128, 70, 128, 208), fill=ink, width=5)
            for x in (88, 139):
                draw.rounded_rectangle((x, 154, x + 28, 183), radius=5, fill=trim, outline=ink, width=3)
        else:
            draw.rounded_rectangle((99, 33, 157, 85), radius=19, outline=ink, width=11)
            draw.rounded_rectangle((52, 62, 204, 215), radius=31, fill=fabric, outline=ink, width=7)
            draw.rounded_rectangle((58, 68, 198, 129), radius=21, fill=trim, outline=ink, width=4)
            draw.rounded_rectangle((80, 145, 176, 198), radius=12, fill=fabric, outline=ink, width=5)
            draw.line((88, 159, 168, 159), fill=ink, width=4)
    image.crop(image.getbbox()).save(output, "WEBP", lossless=True)


def speech_writer():
    lib = ctypes.CDLL(ctypes.util.find_library("espeak-ng") or "libespeak-ng.so.1")
    # Synchronous retrieval keeps the PCM callback and its buffers on this thread.
    rate = lib.espeak_Initialize(2, 0, None, 0)
    if rate <= 0:
        raise RuntimeError("Cannot initialize eSpeak NG")
    chunks = []

    @ctypes.CFUNCTYPE(ctypes.c_int, ctypes.POINTER(ctypes.c_short), ctypes.c_int, ctypes.c_void_p)
    def collect(samples, count, events):
        if samples and count:
            chunks.append(ctypes.string_at(samples, 2 * count))
        return 0

    lib.espeak_Synth.argtypes = [ctypes.c_char_p, ctypes.c_size_t, ctypes.c_uint, ctypes.c_int,
                                 ctypes.c_uint, ctypes.c_uint, ctypes.c_void_p, ctypes.c_void_p]
    lib.espeak_SetParameter(1, 145, 0)  # words per minute

    def speak(line, lang, output):
        lib.espeak_SetSynthCallback(collect)
        chunks.clear()
        if lib.espeak_SetVoiceByName(lang.encode()):
            raise RuntimeError("Missing eSpeak voice " + lang)
        data = line.encode("utf-8") + b"\0"
        if lib.espeak_Synth(data, len(data), 0, 1, 0, 1, None, None) or not chunks:
            raise RuntimeError("No audio for " + line)
        subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-f", "s16le", "-ar", str(rate),
                        "-ac", "1", "-i", "pipe:0", "-ar", "24000", "-b:a", "96k", str(output)],
                       input=b"".join(chunks), check=True)
    return speak


def main():
    art = json.loads((ROOT / "scripts/art-manifest.json").read_text())
    for entry in art["assets"]:
        output = ROOT / "assets/art" / (entry["key"] + ".webp")
        if entry.get("placeholder") and not output.exists():
            with tempfile.TemporaryDirectory(dir=output.parent) as folder:
                temp = Path(folder) / output.name
                sprite(entry["key"], temp)
                temp.replace(output)
    generator = runpy.run_path(str(ROOT / "scripts/generate-voice.py"))
    manifest = generator["load_manifest"](generator["DEFAULT_MANIFEST"])
    directory = generator["DEFAULT_OUT_DIR"]
    speak = None
    for line in manifest["lines"]:
        lang = manifest["roles"][line["role"]]["lang"]
        accent = manifest["default_accent"]
        output, _ = generator["resolve_output_path"](directory, line["key"], lang, accent)
        if line.get("placeholder") and not output.exists():
            speak = speak or speech_writer()
            output.parent.mkdir(parents=True, exist_ok=True)
            with tempfile.TemporaryDirectory(dir=output.parent) as folder:
                temp = Path(folder) / output.name
                speak(line["text"], "cmn" if lang == "zh" else {"en-GB": "en-gb-x-rp", "en-US": "en-us"}[accent], temp)
                temp.replace(output)
    generator["update_index"](manifest, directory)
    subprocess.run(["node", str(ROOT / "scripts/build-local-data.cjs")], check=True)


if __name__ == "__main__":
    main()
