#!/usr/bin/env python3
"""Generate clean, transparent, text-free storybook placeholder WebP sprites for Season 2.

These placeholders satisfy offline asset checks and keep listenOnly anti-leak rules intact
(ZERO English or Chinese text drawn on any sprite). They intentionally do NOT update
assets/art/.art-lock.json so running `python3 scripts/generate-art.py` with an API key later
automatically replaces every placeholder with final wool-felt artwork without touching Season 1.
"""
from __future__ import annotations

import argparse
import math
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "assets" / "art"
SIZE = 320


def new_canvas() -> tuple[Image.Image, ImageDraw.ImageDraw]:
    img = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    return img, ImageDraw.Draw(img)


def soft_plate(d: ImageDraw.ImageDraw, cx=160, cy=178, rx=116, ry=92, fill=(250, 241, 220, 235), outline=(196, 166, 114, 210)):
    d.ellipse((cx - rx, cy - ry + 12, cx + rx, cy + ry + 12), fill=(52, 42, 26, 34))
    d.ellipse((cx - rx, cy - ry, cx + rx, cy + ry), fill=fill, outline=outline, width=5)


def draw_leaf(d: ImageDraw.ImageDraw, cx, cy, rx, ry, angle_deg, fill=(92, 162, 86, 255), outline=(54, 108, 52, 255)):
    pts = []
    rad = math.radians(angle_deg)
    ca, sa = math.cos(rad), math.sin(rad)
    for i in range(16):
        t = 2 * math.pi * i / 16
        x = rx * math.cos(t)
        y = ry * math.sin(t)
        pts.append((cx + x * ca - y * sa, cy + x * sa + y * ca))
    d.polygon(pts, fill=fill, outline=outline)


def draw_food_grape(d: ImageDraw.ImageDraw):
    d.line((160, 56, 160, 92), fill=(112, 82, 52, 255), width=8)
    draw_leaf(d, 195, 76, 34, 16, -24)
    draw_leaf(d, 128, 82, 28, 14, 25)
    rows = [
        (114, [120, 160, 200]),
        (152, [104, 140, 180, 216]),
        (190, [124, 160, 196]),
        (228, [142, 178]),
        (262, [160]),
    ]
    for y, xs in rows:
        for x in xs:
            d.ellipse((x - 24, y - 24, x + 24, y + 24), fill=(134, 72, 166, 255), outline=(88, 42, 114, 255), width=4)
            d.ellipse((x - 12, y - 14, x - 2, y - 4), fill=(198, 152, 224, 210))


def draw_food_mango(d: ImageDraw.ImageDraw):
    draw_leaf(d, 196, 68, 36, 15, -28)
    d.line((164, 58, 164, 86), fill=(110, 76, 44, 255), width=7)
    d.ellipse((86, 78, 234, 258), fill=(246, 174, 52, 255), outline=(182, 98, 28, 255), width=6)
    d.pieslice((88, 80, 232, 254), 210, 355, fill=(238, 114, 58, 200))
    d.ellipse((116, 112, 144, 158), fill=(255, 232, 152, 180))


def draw_food_coconut(d: ImageDraw.ImageDraw):
    d.ellipse((64, 84, 256, 258), fill=(128, 84, 52, 255), outline=(82, 50, 30, 255), width=7)
    d.ellipse((82, 102, 238, 240), fill=(252, 248, 236, 255), outline=(196, 178, 146, 255), width=5)
    d.ellipse((104, 122, 216, 220), fill=(235, 226, 206, 255))
    for cx, cy in [(142, 158), (178, 158), (160, 184)]:
        d.ellipse((cx - 8, cy - 8, cx + 8, cy + 8), fill=(176, 158, 134, 180))


def draw_food_pineapple(d: ImageDraw.ImageDraw):
    for ang, dx in [(-32, -26), (-14, -12), (0, 0), (14, 12), (32, 26)]:
        draw_leaf(d, 160 + dx, 78, 16, 44, ang, fill=(72, 148, 68, 255))
    d.ellipse((92, 104, 228, 276), fill=(242, 184, 54, 255), outline=(176, 118, 26, 255), width=6)
    for k in range(-3, 5):
        d.line((102, 148 + k * 24, 218, 108 + k * 24), fill=(186, 126, 32, 165), width=4)
        d.line((102, 108 + k * 24, 218, 148 + k * 24), fill=(186, 126, 32, 165), width=4)


def draw_food_watermelon(d: ImageDraw.ImageDraw):
    d.chord((42, 84, 278, 268), 0, 180, fill=(64, 142, 74, 255), outline=(42, 98, 50, 255), width=6)
    d.chord((56, 98, 264, 254), 0, 180, fill=(242, 246, 222, 255))
    d.chord((68, 108, 252, 244), 0, 180, fill=(234, 78, 84, 255))
    for sx, sy in [(112, 188), (138, 206), (160, 192), (184, 208), (208, 188), (160, 222)]:
        d.ellipse((sx - 5, sy - 9, sx + 5, sy + 9), fill=(46, 36, 34, 255))


def draw_food_kiwi(d: ImageDraw.ImageDraw):
    d.ellipse((68, 78, 252, 252), fill=(144, 102, 62, 255), outline=(96, 66, 38, 255), width=6)
    d.ellipse((84, 94, 236, 236), fill=(138, 194, 74, 255), outline=(94, 146, 46, 255), width=4)
    d.ellipse((134, 142, 186, 188), fill=(236, 244, 194, 255))
    for i in range(12):
        a = 2 * math.pi * i / 12
        sx, sy = 160 + 42 * math.cos(a), 165 + 40 * math.sin(a)
        d.ellipse((sx - 4, sy - 4, sx + 4, sy + 4), fill=(48, 42, 32, 255))


def draw_food_lemon(d: ImageDraw.ImageDraw):
    draw_leaf(d, 198, 92, 34, 15, -26)
    d.ellipse((64, 108, 256, 232), fill=(248, 218, 62, 255), outline=(192, 154, 26, 255), width=6)
    d.ellipse((52, 152, 82, 188), fill=(248, 218, 62, 255), outline=(192, 154, 26, 255), width=5)
    d.ellipse((238, 152, 268, 188), fill=(248, 218, 62, 255), outline=(192, 154, 26, 255), width=5)
    d.ellipse((106, 130, 156, 156), fill=(255, 246, 178, 200))


def draw_food_lime(d: ImageDraw.ImageDraw):
    d.ellipse((66, 76, 254, 254), fill=(86, 174, 64, 255), outline=(48, 114, 38, 255), width=7)
    d.ellipse((82, 92, 238, 238), fill=(238, 248, 214, 255))
    d.ellipse((90, 100, 230, 230), fill=(154, 214, 86, 255))
    for i in range(8):
        a = 2 * math.pi * i / 8
        d.line((160, 165, 160 + 70 * math.cos(a), 165 + 65 * math.sin(a)), fill=(242, 250, 224, 255), width=5)
    d.ellipse((148, 153, 172, 177), fill=(242, 250, 224, 255))


def draw_food_carrot(d: ImageDraw.ImageDraw):
    for ang, dx in [(-24, -18), (0, 0), (24, 18)]:
        draw_leaf(d, 198 + dx, 76, 14, 34, ang + 32, fill=(76, 158, 72, 255))
    pts = [(164, 90), (222, 146), (104, 266), (78, 240)]
    d.polygon(pts, fill=(238, 126, 44, 255), outline=(176, 82, 22, 255))
    d.line((142, 134, 174, 166), fill=(196, 94, 28, 200), width=5)
    d.line((116, 176, 142, 202), fill=(196, 94, 28, 200), width=5)


def draw_food_tomato(d: ImageDraw.ImageDraw):
    d.ellipse((74, 92, 246, 258), fill=(228, 66, 56, 255), outline=(156, 36, 30, 255), width=6)
    for ang in [-50, -15, 20, 55]:
        draw_leaf(d, 160, 96, 30, 10, ang, fill=(74, 146, 62, 255))
    d.ellipse((104, 122, 134, 160), fill=(255, 172, 156, 190))


def draw_food_pea(d: ImageDraw.ImageDraw):
    d.arc((48, 86, 272, 258), 18, 172, fill=(74, 148, 64, 255), width=42)
    for cx, cy in [(100, 184), (138, 204), (180, 206), (220, 184)]:
        d.ellipse((cx - 22, cy - 22, cx + 22, cy + 22), fill=(134, 206, 86, 255), outline=(66, 124, 46, 255), width=4)
        d.ellipse((cx - 10, cy - 12, cx - 2, cy - 4), fill=(214, 246, 182, 210))


def draw_food_potato(d: ImageDraw.ImageDraw):
    d.ellipse((62, 98, 258, 242), fill=(198, 156, 102, 255), outline=(136, 98, 56, 255), width=6)
    for cx, cy in [(112, 146), (168, 134), (210, 172), (146, 198), (190, 206)]:
        d.ellipse((cx - 6, cy - 4, cx + 6, cy + 4), fill=(142, 102, 62, 190))
    d.ellipse((98, 122, 142, 142), fill=(232, 198, 148, 160))


def draw_food_bean(d: ImageDraw.ImageDraw):
    for dy, ang_off in [(-38, -6), (0, 0), (38, 6)]:
        d.rounded_rectangle((68, 142 + dy, 252, 176 + dy), radius=18, fill=(98, 168, 72, 255), outline=(54, 108, 42, 255), width=5)
        for sx in (110, 160, 210):
            d.ellipse((sx - 12, 148 + dy, sx + 12, 170 + dy), fill=(128, 194, 96, 220))


def draw_food_onion(d: ImageDraw.ImageDraw):
    draw_leaf(d, 150, 74, 10, 34, -14, fill=(104, 168, 86, 255))
    draw_leaf(d, 172, 74, 10, 34, 14, fill=(104, 168, 86, 255))
    d.ellipse((78, 96, 242, 258), fill=(192, 124, 176, 255), outline=(128, 68, 114, 255), width=6)
    d.arc((104, 106, 216, 248), 260, 100, fill=(232, 184, 220, 190), width=5)
    d.arc((114, 106, 206, 248), 80, 280, fill=(232, 184, 220, 190), width=5)


def draw_food_egg(d: ImageDraw.ImageDraw):
    soft_plate(d, 160, 168, 110, 96)
    d.ellipse((86, 102, 234, 230), fill=(255, 253, 246, 255), outline=(218, 208, 188, 255), width=4)
    d.ellipse((124, 132, 196, 204), fill=(248, 182, 46, 255), outline=(206, 134, 24, 255), width=4)
    d.ellipse((140, 146, 158, 164), fill=(255, 236, 168, 210))


def draw_food_water(d: ImageDraw.ImageDraw):
    pts = [(98, 72), (222, 72), (204, 256), (116, 256)]
    d.polygon(pts, fill=(224, 244, 252, 225), outline=(108, 162, 196, 255))
    water_pts = [(106, 128), (214, 128), (202, 248), (118, 248)]
    d.polygon(water_pts, fill=(118, 196, 234, 235))
    d.ellipse((106, 116, 214, 140), fill=(168, 224, 248, 240), outline=(108, 174, 212, 255), width=3)
    d.line((124, 92, 132, 232), fill=(255, 255, 255, 190), width=7)


def draw_food_burger(d: ImageDraw.ImageDraw):
    d.rounded_rectangle((74, 204, 246, 244), radius=18, fill=(226, 168, 86, 255), outline=(158, 106, 44, 255), width=5)
    d.rounded_rectangle((68, 166, 252, 208), radius=14, fill=(124, 68, 42, 255), outline=(82, 42, 24, 255), width=5)
    d.rounded_rectangle((70, 146, 250, 172), radius=10, fill=(244, 196, 56, 255))
    d.rounded_rectangle((64, 132, 256, 154), radius=12, fill=(104, 176, 76, 255))
    d.chord((72, 74, 248, 206), 180, 360, fill=(234, 174, 88, 255), outline=(158, 106, 44, 255), width=5)
    for sx, sy in [(120, 104), (156, 94), (194, 104), (140, 118), (178, 118)]:
        d.ellipse((sx - 5, sy - 3, sx + 5, sy + 3), fill=(255, 246, 214, 240))


def draw_food_chips(d: ImageDraw.ImageDraw):
    for x, h in [(106, 74), (124, 64), (142, 58), (160, 66), (178, 60), (196, 72), (212, 82)]:
        d.rounded_rectangle((x - 9, h, x + 9, 176), radius=5, fill=(246, 198, 68, 255), outline=(188, 134, 34, 255), width=3)
    d.polygon([(88, 142), (232, 142), (214, 260), (106, 260)], fill=(214, 68, 56, 255), outline=(146, 38, 32, 255))
    d.ellipse((134, 182, 186, 224), fill=(250, 214, 116, 235))


def draw_food_lemonade(d: ImageDraw.ImageDraw):
    d.line((192, 52, 166, 176), fill=(224, 96, 86, 255), width=9)
    d.polygon([(98, 84), (222, 84), (204, 258), (116, 258)], fill=(250, 246, 224, 225), outline=(176, 158, 112, 255))
    d.polygon([(106, 128), (214, 128), (202, 250), (118, 250)], fill=(248, 222, 84, 240))
    d.ellipse((188, 72, 244, 128), fill=(248, 214, 58, 255), outline=(188, 148, 26, 255), width=4)
    d.ellipse((196, 80, 236, 120), fill=(255, 242, 156, 255))


def draw_food_sausage(d: ImageDraw.ImageDraw):
    soft_plate(d, 160, 170, 114, 88)
    for dy in (-26, 22):
        d.rounded_rectangle((84, 146 + dy, 236, 186 + dy), radius=20, fill=(184, 84, 54, 255), outline=(122, 48, 28, 255), width=5)
        for sx in (118, 154, 190):
            d.line((sx, 152 + dy, sx + 10, 180 + dy), fill=(116, 44, 24, 190), width=4)


def draw_food_pie(d: ImageDraw.ImageDraw):
    d.ellipse((62, 92, 258, 248), fill=(218, 152, 74, 255), outline=(146, 92, 36, 255), width=7)
    d.ellipse((80, 108, 240, 232), fill=(238, 186, 104, 255), outline=(168, 110, 46, 255), width=4)
    for pos in (114, 146, 178, 210):
        d.line((pos, 114, pos, 226), fill=(176, 114, 46, 185), width=7)
    for pos in (132, 166, 200):
        d.line((88, pos, 232, pos), fill=(176, 114, 46, 185), width=7)


def draw_food_fish(d: ImageDraw.ImageDraw):
    soft_plate(d, 160, 174, 118, 86)
    d.polygon([(216, 172), (262, 134), (254, 210)], fill=(196, 134, 78, 255), outline=(132, 82, 42, 255))
    d.ellipse((74, 124, 228, 220), fill=(214, 154, 92, 255), outline=(132, 82, 42, 255), width=6)
    d.ellipse((102, 156, 116, 170), fill=(46, 36, 30, 255))
    for sx in (144, 168, 192):
        d.arc((sx - 12, 148, sx + 12, 194), 250, 110, fill=(148, 92, 48, 190), width=4)


def draw_food_rice(d: ImageDraw.ImageDraw):
    d.chord((82, 92, 238, 204), 180, 360, fill=(252, 250, 244, 255), outline=(204, 194, 174, 255), width=5)
    d.chord((68, 122, 252, 254), 0, 180, fill=(76, 136, 146, 255), outline=(42, 86, 94, 255), width=6)
    d.rectangle((124, 244, 196, 260), fill=(62, 116, 126, 255), outline=(42, 86, 94, 255), width=4)
    d.line((80, 188, 240, 188), fill=(238, 224, 184, 210), width=5)


def draw_food_meat(d: ImageDraw.ImageDraw):
    soft_plate(d, 160, 170, 116, 88)
    d.rounded_rectangle((84, 118, 236, 216), radius=42, fill=(156, 78, 52, 255), outline=(102, 46, 28, 255), width=6)
    d.line((110, 142, 164, 194), fill=(94, 42, 24, 190), width=6)
    d.line((146, 134, 202, 190), fill=(94, 42, 24, 190), width=6)
    draw_leaf(d, 198, 138, 22, 9, -35, fill=(84, 152, 72, 255))


def draw_food_meatballs(d: ImageDraw.ImageDraw):
    soft_plate(d, 160, 172, 114, 90, fill=(246, 236, 212, 240))
    d.ellipse((86, 122, 234, 222), fill=(214, 78, 58, 195))
    for cx, cy in [(126, 158), (182, 152), (154, 192), (200, 186), (118, 192)]:
        d.ellipse((cx - 24, cy - 24, cx + 24, cy + 24), fill=(138, 72, 44, 255), outline=(88, 42, 24, 255), width=4)
        d.ellipse((cx - 10, cy - 12, cx - 2, cy - 4), fill=(186, 118, 82, 190))


def draw_food_chocolate(d: ImageDraw.ImageDraw):
    d.rounded_rectangle((78, 76, 242, 256), radius=14, fill=(104, 62, 42, 255), outline=(66, 36, 22, 255), width=6)
    for r in range(3):
        for c in range(2):
            x0, y0 = 96 + c * 68, 94 + r * 48
            d.rounded_rectangle((x0, y0, x0 + 54, y0 + 36), radius=6, fill=(128, 78, 54, 255), outline=(76, 44, 28, 255), width=3)
    d.polygon([(78, 212), (242, 194), (242, 256), (78, 256)], fill=(212, 176, 98, 245), outline=(148, 112, 48, 255))


def draw_food_ice_cream(d: ImageDraw.ImageDraw):
    d.polygon([(112, 162), (208, 162), (160, 276)], fill=(224, 168, 92, 255), outline=(156, 106, 44, 255))
    d.line((132, 184, 184, 220), fill=(176, 120, 52, 180), width=4)
    d.line((188, 184, 144, 232), fill=(176, 120, 52, 180), width=4)
    d.ellipse((102, 104, 218, 182), fill=(252, 244, 224, 255), outline=(206, 184, 148, 255), width=5)
    d.ellipse((114, 62, 206, 138), fill=(242, 152, 172, 255), outline=(188, 96, 118, 255), width=5)
    d.ellipse((152, 52, 172, 72), fill=(220, 58, 62, 255))


PAINTERS = {
    "food-grape": draw_food_grape,
    "food-mango": draw_food_mango,
    "food-coconut": draw_food_coconut,
    "food-pineapple": draw_food_pineapple,
    "food-watermelon": draw_food_watermelon,
    "food-kiwi": draw_food_kiwi,
    "food-lemon": draw_food_lemon,
    "food-lime": draw_food_lime,
    "food-carrot": draw_food_carrot,
    "food-tomato": draw_food_tomato,
    "food-pea": draw_food_pea,
    "food-potato": draw_food_potato,
    "food-bean": draw_food_bean,
    "food-onion": draw_food_onion,
    "food-egg": draw_food_egg,
    "food-water": draw_food_water,
    "food-burger": draw_food_burger,
    "food-chips": draw_food_chips,
    "food-lemonade": draw_food_lemonade,
    "food-sausage": draw_food_sausage,
    "food-pie": draw_food_pie,
    "food-fish": draw_food_fish,
    "food-rice": draw_food_rice,
    "food-meat": draw_food_meat,
    "food-meatballs": draw_food_meatballs,
    "food-chocolate": draw_food_chocolate,
    "food-ice-cream": draw_food_ice_cream,
}


def main() -> int:
    parser = argparse.ArgumentParser(description="Generate text-free placeholder WebP sprites.")
    parser.add_argument("--only", nargs="*", help="Optional subset of keys to generate")
    parser.add_argument("--force", action="store_true", help="Overwrite existing files")
    args = parser.parse_args()

    keys = args.only if args.only else list(PAINTERS.keys())
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    written = 0
    for key in keys:
        fn = PAINTERS.get(key)
        if not fn:
            raise SystemExit(f"Unknown placeholder key: {key}")
        dst = OUT_DIR / f"{key}.webp"
        if dst.exists() and not args.force:
            continue
        img, draw = new_canvas()
        fn(draw)
        img.save(dst, format="WEBP", quality=90, method=6)
        written += 1
    print(f"Placeholder art ready: {written} written ({len(keys)} requested) in {OUT_DIR}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
