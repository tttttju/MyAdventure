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


def festival_sprite(draw, item, fabric, ink):
    if item == "dress":
        draw.polygon([(91, 27), (110, 24), (116, 43), (140, 43), (146, 24), (165, 27),
                      (161, 70), (148, 103), (203, 208), (177, 215), (156, 209),
                      (133, 217), (108, 210), (83, 214), (54, 207), (108, 103),
                      (95, 70)], fill=fabric, outline=ink, width=6)
        draw.line((106, 102, 150, 102), fill=ink, width=5)
        draw.line((120, 115, 99, 192), fill=ink, width=3)
    elif item == "shirt":
        draw.polygon([(94, 43), (111, 38), (143, 38), (162, 43), (208, 75),
                      (184, 110), (162, 97), (166, 199), (88, 199), (91, 97),
                      (69, 110), (46, 75)], fill=fabric, outline=ink, width=6)
        draw.line([(108, 41), (119, 66), (128, 52), (139, 66), (148, 41)], fill=ink, width=4)
        draw.line((128, 53, 128, 195), fill=ink, width=3)
        for y in (83, 111, 139, 167):
            draw.ellipse((133, y, 138, y+5), fill=ink)
    elif item == "skirt":
        draw.polygon([(86, 65), (167, 65), (204, 181), (188, 190), (168, 185),
                      (149, 192), (126, 185), (105, 193), (84, 185), (65, 190),
                      (49, 182)], fill=fabric, outline=ink, width=6)
        draw.line((83, 82, 170, 82), fill=ink, width=5)
        for x, dx in [(101, -15), (128, 0), (153, 15)]:
            draw.line((x, 89, x+dx, 175), fill=ink, width=4)
    elif item == "glasses":
        draw.line([(30, 121), (17, 81), (34, 80)], fill=ink, width=9)
        draw.line([(222, 121), (237, 81), (220, 80)], fill=ink, width=9)
        draw.arc((101, 108, 153, 152), 198, 342, fill=ink, width=12)
        for x in (23, 134):
            box = (x, 91, x+97, 170)
            draw.rounded_rectangle(box, radius=32, outline=ink, width=18)
            draw.rounded_rectangle((x+3,94,x+94,167), radius=30, outline=fabric, width=12)
    elif item == "sock":
        for x, y in ((90, 37), (43, 68)):
            points = [(x+38,y), (x+91,y), (x+89,y+92), (x+77,y+105),
                      (x+26,y+137), (x+6,y+133), (x,y+119), (x+5,y+104), (x+39,y+78)]
            draw.polygon(points, fill=fabric, outline=ink, width=5)
            draw.line((x+38,y+15,x+90,y+15), fill=ink, width=4)
    elif item == "shoe":
        for x, y in ((64, 54), (28, 114)):
            points = [(x,y+56),(x+4,y+15),(x+29,y+24),(x+43,y+22),(x+57,y+4),
                      (x+74,y+3),(x+99,y+34),(x+138,y+40),(x+150,y+52),
                      (x+149,y+65),(x+136,y+73),(x+10,y+73)]
            draw.polygon(points, fill=fabric, outline=ink, width=5)
            draw.line((x+4,y+58,x+146,y+58), fill=ink, width=4)
            for offset in (0, 12, 24):
                draw.line((x+57+offset,y+19+offset//2,x+71+offset,y+13+offset//2), fill=ink, width=4)
    else:
        raise ValueError("Unknown festival item " + item)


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
        fabric = {"yellow": "#f4bf35", "green": "#42a66a", "pink": "#ef86ab", "purple": "#9865c4",
                  "orange": "#f49436", "brown": "#935c3e", "black": "#383846", "white": "#fcfaf1"}[color]
        trim = {"yellow": "#ffe398", "green": "#97d4a0"}.get(color)
        if item == "jacket":
            draw.polygon([(83, 45), (104, 38), (151, 38), (176, 45), (231, 136),
                          (196, 159), (170, 121), (175, 213), (81, 213),
                          (86, 121), (60, 159), (25, 136)], fill=fabric, outline=ink, width=7)
            draw.polygon([(96, 40), (128, 65), (160, 40), (149, 84), (128, 70), (106, 84)], fill=trim, outline=ink, width=4)
            draw.line((128, 70, 128, 208), fill=ink, width=5)
            for x in (88, 139):
                draw.rounded_rectangle((x, 154, x + 28, 183), radius=5, fill=trim, outline=ink, width=3)
        elif item == "bag":
            draw.rounded_rectangle((99, 33, 157, 85), radius=19, outline=ink, width=11)
            draw.rounded_rectangle((52, 62, 204, 215), radius=31, fill=fabric, outline=ink, width=7)
            draw.rounded_rectangle((58, 68, 198, 129), radius=21, fill=trim, outline=ink, width=4)
            draw.rounded_rectangle((80, 145, 176, 198), radius=12, fill=fabric, outline=ink, width=5)
            draw.line((88, 159, 168, 159), fill=ink, width=4)
        else:
            festival_sprite(draw, item, fabric, "#272434")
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
