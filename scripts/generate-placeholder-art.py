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


def draw_home_sofa(d: ImageDraw.ImageDraw):
    d.rounded_rectangle((46, 114, 274, 224), radius=24, fill=(184, 118, 86, 255), outline=(122, 72, 48, 255), width=6)
    d.rounded_rectangle((68, 128, 158, 194), radius=16, fill=(214, 146, 108, 255), outline=(136, 82, 54, 255), width=4)
    d.rounded_rectangle((162, 128, 252, 194), radius=16, fill=(214, 146, 108, 255), outline=(136, 82, 54, 255), width=4)
    d.rounded_rectangle((40, 156, 78, 232), radius=16, fill=(166, 102, 72, 255), outline=(112, 64, 42, 255), width=5)
    d.rounded_rectangle((242, 156, 280, 232), radius=16, fill=(166, 102, 72, 255), outline=(112, 64, 42, 255), width=5)
    d.rounded_rectangle((66, 192, 254, 234), radius=12, fill=(198, 132, 96, 255), outline=(122, 72, 48, 255), width=5)
    d.rectangle((72, 234, 92, 260), fill=(116, 76, 46, 255))
    d.rectangle((228, 234, 248, 260), fill=(116, 76, 46, 255))


def draw_home_armchair(d: ImageDraw.ImageDraw):
    d.rounded_rectangle((84, 92, 236, 224), radius=28, fill=(96, 148, 128, 255), outline=(56, 98, 82, 255), width=6)
    d.rounded_rectangle((64, 152, 104, 232), radius=18, fill=(82, 132, 112, 255), outline=(50, 88, 74, 255), width=5)
    d.rounded_rectangle((216, 152, 256, 232), radius=18, fill=(82, 132, 112, 255), outline=(50, 88, 74, 255), width=5)
    d.rounded_rectangle((96, 184, 224, 230), radius=14, fill=(124, 174, 154, 255), outline=(56, 98, 82, 255), width=4)
    d.rectangle((92, 230, 110, 262), fill=(118, 78, 46, 255))
    d.rectangle((210, 230, 228, 262), fill=(118, 78, 46, 255))


def draw_home_bed(d: ImageDraw.ImageDraw):
    d.rounded_rectangle((46, 118, 74, 254), radius=8, fill=(154, 104, 62, 255), outline=(98, 62, 34, 255), width=5)
    d.rounded_rectangle((246, 162, 274, 254), radius=8, fill=(154, 104, 62, 255), outline=(98, 62, 34, 255), width=5)
    d.rounded_rectangle((70, 156, 136, 194), radius=16, fill=(252, 246, 232, 255), outline=(188, 174, 146, 255), width=4)
    d.rounded_rectangle((70, 182, 250, 236), radius=12, fill=(114, 158, 196, 255), outline=(66, 102, 138, 255), width=5)
    d.rounded_rectangle((132, 180, 250, 234), radius=12, fill=(236, 182, 104, 255), outline=(168, 116, 48, 255), width=5)


def draw_home_chair(d: ImageDraw.ImageDraw):
    d.rounded_rectangle((106, 70, 214, 176), radius=12, fill=(176, 124, 74, 255), outline=(112, 74, 38, 255), width=6)
    d.rounded_rectangle((124, 92, 196, 156), radius=6, fill=(246, 232, 204, 180))
    d.rounded_rectangle((94, 174, 226, 200), radius=10, fill=(192, 138, 84, 255), outline=(112, 74, 38, 255), width=5)
    d.rectangle((108, 200, 124, 268), fill=(144, 96, 52, 255))
    d.rectangle((196, 200, 212, 268), fill=(144, 96, 52, 255))


def draw_home_bookcase(d: ImageDraw.ImageDraw):
    d.rounded_rectangle((74, 58, 246, 266), radius=10, fill=(158, 108, 62, 255), outline=(98, 62, 34, 255), width=6)
    colors = [(214, 88, 72, 255), (84, 152, 116, 255), (86, 134, 184, 255), (234, 184, 74, 255)]
    for row_y in (74, 140, 204):
        d.rectangle((88, row_y, 232, row_y + 46), fill=(240, 224, 194, 255))
        for i in range(5):
            bx = 96 + i * 26
            d.rounded_rectangle((bx, row_y + 6, bx + 20, row_y + 44), radius=3, fill=colors[(i + row_y) % 4], outline=(64, 48, 36, 200), width=2)


def draw_home_cupboard(d: ImageDraw.ImageDraw):
    d.rounded_rectangle((74, 66, 246, 262), radius=12, fill=(182, 136, 86, 255), outline=(114, 78, 44, 255), width=6)
    d.line((160, 72, 160, 256), fill=(114, 78, 44, 255), width=5)
    d.rounded_rectangle((88, 84, 148, 240), radius=8, fill=(208, 162, 108, 255), outline=(132, 92, 54, 255), width=3)
    d.rounded_rectangle((172, 84, 232, 240), radius=8, fill=(208, 162, 108, 255), outline=(132, 92, 54, 255), width=3)
    d.ellipse((134, 156, 148, 170), fill=(238, 196, 98, 255), outline=(124, 86, 36, 255), width=2)
    d.ellipse((172, 156, 186, 170), fill=(238, 196, 98, 255), outline=(124, 86, 36, 255), width=2)


def draw_home_bath(d: ImageDraw.ImageDraw):
    d.line((236, 104, 236, 154), fill=(144, 162, 174, 255), width=10)
    d.arc((212, 96, 244, 128), 180, 360, fill=(144, 162, 174, 255), width=8)
    d.chord((54, 118, 266, 252), 0, 180, fill=(246, 250, 252, 255), outline=(124, 156, 172, 255), width=6)
    d.rounded_rectangle((46, 152, 274, 176), radius=10, fill=(236, 246, 250, 255), outline=(124, 156, 172, 255), width=5)
    for bx, by, r in [(104, 142, 14), (134, 134, 18), (168, 140, 15), (196, 136, 13)]:
        d.ellipse((bx - r, by - r, bx + r, by + r), fill=(214, 242, 252, 225), outline=(154, 206, 226, 210), width=3)


def draw_home_rug(d: ImageDraw.ImageDraw):
    d.ellipse((44, 104, 276, 236), fill=(198, 92, 74, 255), outline=(136, 54, 42, 255), width=6)
    d.ellipse((68, 122, 252, 218), fill=(238, 186, 98, 255), outline=(172, 118, 44, 255), width=5)
    d.ellipse((98, 142, 222, 198), fill=(86, 146, 132, 255), outline=(52, 98, 86, 255), width=4)


def draw_home_mat(d: ImageDraw.ImageDraw):
    d.rounded_rectangle((56, 118, 264, 224), radius=14, fill=(198, 154, 96, 255), outline=(132, 96, 52, 255), width=6)
    d.rounded_rectangle((74, 134, 246, 208), radius=8, fill=(224, 184, 126, 255), outline=(152, 112, 62, 255), width=4)
    for y in (152, 171, 190):
        d.line((90, y, 230, y), fill=(166, 122, 68, 190), width=4)


def draw_home_door(d: ImageDraw.ImageDraw):
    d.rounded_rectangle((94, 52, 226, 268), radius=12, fill=(154, 102, 58, 255), outline=(92, 56, 28, 255), width=6)
    d.rounded_rectangle((112, 72, 208, 148), radius=8, fill=(182, 128, 78, 255), outline=(108, 68, 36, 255), width=4)
    d.rounded_rectangle((112, 166, 208, 246), radius=8, fill=(182, 128, 78, 255), outline=(108, 68, 36, 255), width=4)
    d.ellipse((190, 152, 208, 170), fill=(242, 202, 94, 255), outline=(134, 94, 34, 255), width=3)


def draw_home_window(d: ImageDraw.ImageDraw):
    d.rounded_rectangle((68, 68, 252, 252), radius=14, fill=(152, 212, 238, 255), outline=(128, 86, 48, 255), width=10)
    d.ellipse((178, 92, 222, 136), fill=(255, 232, 128, 230))
    d.line((160, 72, 160, 248), fill=(128, 86, 48, 255), width=8)
    d.line((72, 160, 248, 160), fill=(128, 86, 48, 255), width=8)


def draw_home_wall(d: ImageDraw.ImageDraw):
    d.rounded_rectangle((56, 86, 264, 240), radius=10, fill=(214, 134, 102, 255), outline=(138, 76, 52, 255), width=6)
    for row, y in enumerate((86, 124, 162, 200)):
        d.line((58, y, 262, y), fill=(242, 226, 204, 220), width=5)
        offset = 34 if row % 2 else 0
        for x in range(96 + offset, 250, 68):
            d.line((x, y, x, min(238, y + 38)), fill=(242, 226, 204, 220), width=5)


def draw_home_floor(d: ImageDraw.ImageDraw):
    d.polygon([(52, 198), (268, 198), (292, 248), (28, 248)], fill=(196, 146, 88, 255), outline=(124, 84, 44, 255))
    d.polygon([(74, 144), (246, 144), (268, 198), (52, 198)], fill=(214, 166, 108, 255), outline=(124, 84, 44, 255))
    for x in (118, 160, 202):
        d.line((x, 144, x + (x - 160) * 0.35, 248), fill=(134, 92, 48, 210), width=4)


def draw_home_mirror(d: ImageDraw.ImageDraw):
    d.ellipse((84, 52, 236, 264), fill=(216, 174, 92, 255), outline=(146, 106, 42, 255), width=7)
    d.ellipse((100, 68, 220, 248), fill=(208, 238, 248, 255), outline=(146, 186, 204, 255), width=4)
    d.line((122, 114, 172, 86), fill=(255, 255, 255, 215), width=9)
    d.line((126, 152, 194, 114), fill=(255, 255, 255, 190), width=6)


def draw_home_painting(d: ImageDraw.ImageDraw):
    d.rounded_rectangle((58, 74, 262, 244), radius=10, fill=(176, 128, 66, 255), outline=(112, 74, 34, 255), width=6)
    d.rectangle((76, 92, 244, 226), fill=(176, 218, 234, 255))
    d.ellipse((190, 106, 224, 140), fill=(252, 216, 94, 255))
    d.polygon([(76, 226), (144, 148), (210, 226)], fill=(96, 152, 108, 255))
    d.polygon([(148, 226), (202, 162), (244, 226)], fill=(74, 128, 92, 255))


def draw_home_phone(d: ImageDraw.ImageDraw):
    d.rounded_rectangle((102, 54, 218, 266), radius=24, fill=(64, 86, 108, 255), outline=(36, 52, 68, 255), width=6)
    d.rounded_rectangle((116, 78, 204, 226), radius=10, fill=(184, 224, 238, 255))
    d.ellipse((150, 238, 170, 258), fill=(228, 236, 242, 235))


def draw_home_watch(d: ImageDraw.ImageDraw):
    d.rounded_rectangle((132, 46, 188, 274), radius=14, fill=(148, 96, 58, 255), outline=(92, 56, 32, 255), width=5)
    d.ellipse((98, 100, 222, 220), fill=(232, 192, 98, 255), outline=(146, 106, 38, 255), width=6)
    d.ellipse((112, 114, 208, 206), fill=(255, 252, 242, 255))
    d.line((160, 160, 160, 126), fill=(48, 54, 62, 255), width=6)
    d.line((160, 160, 188, 168), fill=(188, 72, 56, 255), width=5)


def draw_home_tv(d: ImageDraw.ImageDraw):
    d.line((132, 68, 152, 98), fill=(82, 92, 102, 255), width=6)
    d.line((188, 68, 168, 98), fill=(82, 92, 102, 255), width=6)
    d.rounded_rectangle((56, 94, 264, 236), radius=16, fill=(76, 96, 112, 255), outline=(44, 58, 70, 255), width=6)
    d.rounded_rectangle((74, 112, 224, 218), radius=10, fill=(176, 224, 236, 255))
    d.ellipse((234, 128, 250, 144), fill=(238, 194, 92, 255))
    d.ellipse((234, 156, 250, 172), fill=(224, 114, 88, 255))
    d.rectangle((112, 236, 208, 252), fill=(62, 78, 92, 255))


def draw_home_cat(d: ImageDraw.ImageDraw):
    d.polygon([(94, 116), (112, 66), (144, 102)], fill=(236, 168, 86, 255), outline=(156, 98, 42, 255))
    d.polygon([(226, 116), (208, 66), (176, 102)], fill=(236, 168, 86, 255), outline=(156, 98, 42, 255))
    d.ellipse((86, 96, 234, 242), fill=(242, 182, 102, 255), outline=(156, 98, 42, 255), width=6)
    d.ellipse((124, 146, 142, 164), fill=(48, 38, 32, 255))
    d.ellipse((178, 146, 196, 164), fill=(48, 38, 32, 255))
    d.polygon([(152, 172), (168, 172), (160, 184)], fill=(214, 112, 108, 255))
    d.line((74, 176, 118, 180), fill=(134, 84, 42, 255), width=4)
    d.line((202, 180, 246, 176), fill=(134, 84, 42, 255), width=4)


def draw_home_pet(d: ImageDraw.ImageDraw):
    d.ellipse((98, 64, 142, 152), fill=(238, 224, 206, 255), outline=(156, 134, 112, 255), width=5)
    d.ellipse((178, 64, 222, 152), fill=(238, 224, 206, 255), outline=(156, 134, 112, 255), width=5)
    d.ellipse((92, 116, 228, 246), fill=(248, 238, 224, 255), outline=(156, 134, 112, 255), width=6)
    d.ellipse((128, 162, 144, 178), fill=(48, 38, 34, 255))
    d.ellipse((176, 162, 192, 178), fill=(48, 38, 34, 255))
    d.ellipse((152, 184, 168, 196), fill=(224, 132, 136, 255))


def draw_zoo_zebra(d: ImageDraw.ImageDraw):
    d.ellipse((94, 58, 128, 118), fill=(246, 244, 238, 255), outline=(54, 54, 58, 255), width=5)
    d.ellipse((192, 58, 226, 118), fill=(246, 244, 238, 255), outline=(54, 54, 58, 255), width=5)
    d.ellipse((86, 86, 234, 248), fill=(248, 246, 240, 255), outline=(54, 54, 58, 255), width=6)
    for y in (110, 134, 158):
        d.line((96, y, 132, y + 6), fill=(48, 48, 52, 255), width=9)
        d.line((224, y, 188, y + 6), fill=(48, 48, 52, 255), width=9)
    d.ellipse((114, 178, 206, 244), fill=(92, 96, 104, 255), outline=(52, 54, 58, 255), width=4)
    d.ellipse((128, 140, 144, 156), fill=(40, 38, 38, 255))
    d.ellipse((176, 140, 192, 156), fill=(40, 38, 38, 255))


def draw_zoo_polar_bear(d: ImageDraw.ImageDraw):
    d.ellipse((76, 72, 130, 126), fill=(248, 249, 252, 255), outline=(144, 162, 178, 255), width=6)
    d.ellipse((190, 72, 244, 126), fill=(248, 249, 252, 255), outline=(144, 162, 178, 255), width=6)
    d.ellipse((74, 88, 246, 252), fill=(250, 252, 255, 255), outline=(144, 162, 178, 255), width=6)
    d.ellipse((122, 164, 198, 224), fill=(232, 240, 246, 255))
    d.ellipse((146, 172, 174, 194), fill=(58, 66, 74, 255))
    d.ellipse((120, 142, 136, 158), fill=(46, 52, 58, 255))
    d.ellipse((184, 142, 200, 158), fill=(46, 52, 58, 255))


def draw_zoo_donkey(d: ImageDraw.ImageDraw):
    d.ellipse((92, 34, 130, 124), fill=(154, 158, 166, 255), outline=(92, 96, 104, 255), width=5)
    d.ellipse((190, 34, 228, 124), fill=(154, 158, 166, 255), outline=(92, 96, 104, 255), width=5)
    d.ellipse((86, 94, 234, 248), fill=(166, 170, 178, 255), outline=(92, 96, 104, 255), width=6)
    d.ellipse((114, 180, 206, 244), fill=(232, 224, 214, 255), outline=(136, 128, 118, 255), width=4)
    d.ellipse((126, 144, 142, 160), fill=(46, 44, 44, 255))
    d.ellipse((178, 144, 194, 160), fill=(46, 44, 44, 255))


def draw_zoo_lizard(d: ImageDraw.ImageDraw):
    d.arc((54, 146, 266, 266), 0, 180, fill=(96, 172, 86, 255), width=24)
    d.ellipse((84, 96, 226, 218), fill=(116, 192, 96, 255), outline=(62, 122, 52, 255), width=6)
    d.ellipse((114, 84, 150, 120), fill=(246, 238, 164, 255), outline=(62, 122, 52, 255), width=4)
    d.ellipse((170, 84, 206, 120), fill=(246, 238, 164, 255), outline=(62, 122, 52, 255), width=4)
    d.ellipse((126, 96, 140, 110), fill=(42, 42, 38, 255))
    d.ellipse((180, 96, 194, 110), fill=(42, 42, 38, 255))


def draw_zoo_spider(d: ImageDraw.ImageDraw):
    for y in (128, 154, 180, 206):
        d.line((54, y - 16, 122, y), fill=(68, 60, 74, 255), width=8)
        d.line((266, y - 16, 198, y), fill=(68, 60, 74, 255), width=8)
    d.ellipse((104, 100, 216, 220), fill=(92, 78, 102, 255), outline=(52, 42, 60, 255), width=6)
    for x in (136, 160, 184):
        d.ellipse((x - 8, 142, x + 8, 158), fill=(252, 246, 224, 255))
        d.ellipse((x - 4, 146, x + 4, 154), fill=(38, 34, 42, 255))


def draw_zoo_bee(d: ImageDraw.ImageDraw):
    d.ellipse((98, 64, 166, 142), fill=(214, 240, 250, 225), outline=(126, 174, 196, 255), width=5)
    d.ellipse((154, 64, 222, 142), fill=(214, 240, 250, 225), outline=(126, 174, 196, 255), width=5)
    d.ellipse((74, 116, 246, 236), fill=(248, 208, 64, 255), outline=(126, 86, 24, 255), width=6)
    for x in (128, 164, 200):
        d.rectangle((x - 9, 122, x + 9, 230), fill=(58, 46, 36, 255))
    d.ellipse((94, 154, 110, 170), fill=(42, 34, 28, 255))


def draw_zoo_jellyfish(d: ImageDraw.ImageDraw):
    for x in (104, 132, 160, 188, 216):
        d.line((x, 178, x + (10 if x % 2 == 0 else -10), 264), fill=(176, 128, 206, 235), width=9)
    d.chord((74, 66, 246, 228), 180, 360, fill=(212, 154, 228, 240), outline=(136, 82, 164, 255), width=6)
    d.rounded_rectangle((74, 150, 246, 182), radius=14, fill=(228, 180, 240, 240), outline=(136, 82, 164, 255), width=5)
    d.ellipse((128, 116, 142, 130), fill=(56, 40, 68, 255))
    d.ellipse((178, 116, 192, 130), fill=(56, 40, 68, 255))


CLOTHES_PALETTE = {
    "grey": ((150, 158, 168, 255), (92, 98, 108, 255)),
    "blue": ((86, 148, 206, 255), (46, 92, 142, 255)),
    "green": ((92, 166, 112, 255), (52, 108, 68, 255)),
    "red": ((214, 82, 74, 255), (144, 44, 38, 255)),
    "yellow": ((242, 202, 78, 255), (176, 134, 32, 255)),
}


def make_tshirt_painter(color_name: str):
    fill, stroke = CLOTHES_PALETTE[color_name]
    def _draw(d: ImageDraw.ImageDraw):
        pts = [(104, 72), (216, 72), (268, 126), (236, 162), (212, 142), (212, 254), (108, 254), (108, 142), (84, 162), (52, 126)]
        d.polygon(pts, fill=fill, outline=stroke)
        d.line(pts + [pts[0]], fill=stroke, width=6)
        d.chord((128, 56, 192, 104), 0, 180, fill=(255, 250, 238, 220), outline=stroke, width=4)
    return _draw


def make_trousers_painter(color_name: str):
    fill, stroke = CLOTHES_PALETTE[color_name]
    def _draw(d: ImageDraw.ImageDraw):
        pts = [(94, 62), (226, 62), (234, 260), (178, 260), (160, 142), (142, 260), (86, 260)]
        d.polygon(pts, fill=fill, outline=stroke)
        d.line(pts + [pts[0]], fill=stroke, width=6)
        d.line((94, 84, 226, 84), fill=stroke, width=5)
    return _draw


def make_jeans_painter(color_name: str):
    fill, stroke = CLOTHES_PALETTE[color_name]
    def _draw(d: ImageDraw.ImageDraw):
        pts = [(92, 62), (228, 62), (236, 262), (176, 262), (160, 148), (144, 262), (84, 262)]
        d.polygon(pts, fill=fill, outline=stroke)
        d.line(pts + [pts[0]], fill=stroke, width=6)
        d.arc((96, 76, 138, 124), 0, 110, fill=(242, 206, 112, 230), width=4)
        d.arc((182, 76, 224, 124), 70, 180, fill=(242, 206, 112, 230), width=4)
        d.line((160, 66, 160, 134), fill=(242, 206, 112, 230), width=4)
    return _draw


def make_shorts_painter(color_name: str):
    fill, stroke = CLOTHES_PALETTE[color_name]
    def _draw(d: ImageDraw.ImageDraw):
        pts = [(86, 86), (234, 86), (246, 214), (176, 214), (160, 162), (144, 214), (74, 214)]
        d.polygon(pts, fill=fill, outline=stroke)
        d.line(pts + [pts[0]], fill=stroke, width=6)
        d.line((86, 108, 234, 108), fill=stroke, width=5)
    return _draw


def make_boots_painter(color_name: str):
    fill, stroke = CLOTHES_PALETTE[color_name]
    def _draw(d: ImageDraw.ImageDraw):
        for dx in (-44, 34):
            d.rounded_rectangle((124 + dx, 84, 174 + dx, 226), radius=12, fill=fill, outline=stroke, width=5)
            d.rounded_rectangle((120 + dx, 198, 204 + dx, 242), radius=16, fill=fill, outline=stroke, width=5)
            d.rectangle((120 + dx, 230, 204 + dx, 246), fill=(72, 56, 44, 255))
    return _draw


def make_cap_painter(color_name: str):
    fill, stroke = CLOTHES_PALETTE[color_name]
    def _draw(d: ImageDraw.ImageDraw):
        d.chord((68, 86, 232, 248), 180, 360, fill=fill, outline=stroke, width=6)
        d.rounded_rectangle((68, 164, 274, 196), radius=16, fill=fill, outline=stroke, width=6)
        d.ellipse((142, 76, 158, 92), fill=stroke)
    return _draw


def make_handbag_painter(color_name: str):
    fill, stroke = CLOTHES_PALETTE[color_name]
    def _draw(d: ImageDraw.ImageDraw):
        d.arc((112, 64, 208, 164), 180, 360, fill=stroke, width=12)
        d.rounded_rectangle((68, 118, 252, 250), radius=24, fill=fill, outline=stroke, width=6)
        d.line((72, 166, 248, 166), fill=stroke, width=5)
        d.rounded_rectangle((146, 154, 174, 182), radius=6, fill=(242, 204, 96, 255), outline=stroke, width=4)
    return _draw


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
    "home-sofa": draw_home_sofa,
    "home-armchair": draw_home_armchair,
    "home-bed": draw_home_bed,
    "home-chair": draw_home_chair,
    "home-bookcase": draw_home_bookcase,
    "home-cupboard": draw_home_cupboard,
    "home-bath": draw_home_bath,
    "home-rug": draw_home_rug,
    "home-mat": draw_home_mat,
    "home-door": draw_home_door,
    "home-window": draw_home_window,
    "home-wall": draw_home_wall,
    "home-floor": draw_home_floor,
    "home-mirror": draw_home_mirror,
    "home-painting": draw_home_painting,
    "home-phone": draw_home_phone,
    "home-watch": draw_home_watch,
    "home-tv": draw_home_tv,
    "home-cat": draw_home_cat,
    "home-pet": draw_home_pet,
    "zoo-zebra": draw_zoo_zebra,
    "zoo-polar-bear": draw_zoo_polar_bear,
    "zoo-donkey": draw_zoo_donkey,
    "zoo-lizard": draw_zoo_lizard,
    "zoo-spider": draw_zoo_spider,
    "zoo-bee": draw_zoo_bee,
    "zoo-jellyfish": draw_zoo_jellyfish,
    "grey-t-shirt": make_tshirt_painter("grey"),
    "blue-t-shirt": make_tshirt_painter("blue"),
    "yellow-t-shirt": make_tshirt_painter("yellow"),
    "grey-trousers": make_trousers_painter("grey"),
    "blue-trousers": make_trousers_painter("blue"),
    "grey-jeans": make_jeans_painter("grey"),
    "green-jeans": make_jeans_painter("green"),
    "grey-shorts": make_shorts_painter("grey"),
    "green-shorts": make_shorts_painter("green"),
    "grey-boots": make_boots_painter("grey"),
    "red-boots": make_boots_painter("red"),
    "grey-baseball-cap": make_cap_painter("grey"),
    "red-baseball-cap": make_cap_painter("red"),
    "grey-handbag": make_handbag_painter("grey"),
    "yellow-handbag": make_handbag_painter("yellow"),
}


def draw_school_pen(d: ImageDraw.ImageDraw):
    # Classic teal-and-gold fountain pen on a diagonal
    d.polygon([(78, 224), (212, 90), (242, 120), (108, 254)], fill=(48, 124, 152, 255), outline=(28, 76, 98, 255))
    d.polygon([(204, 98), (222, 80), (252, 110), (234, 128)], fill=(232, 184, 72, 255), outline=(146, 108, 34, 255))
    d.polygon([(78, 224), (58, 268), (108, 254)], fill=(226, 198, 134, 255), outline=(126, 94, 42, 255))
    d.ellipse((54, 262, 68, 276), fill=(36, 56, 78, 255))
    d.line((182, 122, 210, 150), fill=(246, 210, 108, 255), width=8)


def draw_school_pencil(d: ImageDraw.ImageDraw):
    d.polygon([(82, 218), (214, 86), (242, 114), (110, 246)], fill=(244, 196, 62, 255), outline=(170, 118, 24, 255))
    d.polygon([(210, 90), (230, 70), (258, 98), (238, 118)], fill=(236, 132, 140, 255), outline=(168, 76, 86, 255))
    d.line((204, 96, 232, 124), fill=(198, 206, 212, 255), width=12)
    d.polygon([(82, 218), (58, 266), (110, 246)], fill=(236, 206, 154, 255), outline=(154, 114, 64, 255))
    d.polygon([(68, 246), (58, 266), (80, 258)], fill=(54, 52, 56, 255))


def draw_school_crayon(d: ImageDraw.ImageDraw):
    d.polygon([(86, 216), (206, 96), (240, 130), (120, 250)], fill=(216, 76, 62, 255), outline=(142, 42, 34, 255))
    d.polygon([(122, 180), (186, 116), (220, 150), (156, 214)], fill=(244, 126, 108, 255), outline=(142, 42, 34, 255))
    d.line((138, 164, 172, 198), fill=(52, 40, 38, 255), width=7)
    d.line((170, 132, 204, 166), fill=(52, 40, 38, 255), width=7)
    d.polygon([(86, 216), (62, 258), (120, 250)], fill=(216, 76, 62, 255), outline=(142, 42, 34, 255))


def draw_school_rubber(d: ImageDraw.ImageDraw):
    # Classic two-tone pink & blue eraser block
    d.rounded_rectangle((66, 114, 254, 218), radius=24, fill=(242, 154, 166, 255), outline=(158, 78, 92, 255), width=6)
    d.rounded_rectangle((176, 114, 254, 218), radius=20, fill=(92, 152, 208, 255), outline=(52, 98, 146, 255), width=6)
    d.rounded_rectangle((132, 108, 206, 224), radius=10, fill=(252, 245, 224, 255), outline=(176, 144, 92, 255), width=5)


def draw_school_desk(d: ImageDraw.ImageDraw):
    d.rounded_rectangle((46, 108, 274, 146), radius=12, fill=(192, 136, 78, 255), outline=(118, 78, 38, 255), width=6)
    d.rounded_rectangle((66, 146, 254, 196), radius=8, fill=(166, 114, 62, 255), outline=(112, 72, 34, 255), width=5)
    d.rounded_rectangle((66, 196, 86, 266), radius=6, fill=(142, 94, 48, 255), outline=(96, 60, 28, 255), width=4)
    d.rounded_rectangle((234, 196, 254, 266), radius=6, fill=(142, 94, 48, 255), outline=(96, 60, 28, 255), width=4)
    d.ellipse((150, 164, 170, 184), fill=(242, 204, 102, 255), outline=(146, 110, 42, 255), width=3)


def draw_school_board(d: ImageDraw.ImageDraw):
    d.rounded_rectangle((44, 68, 276, 232), radius=14, fill=(176, 122, 68, 255), outline=(112, 72, 34, 255), width=6)
    d.rounded_rectangle((62, 86, 258, 214), radius=8, fill=(44, 94, 74, 255), outline=(28, 64, 50, 255), width=4)
    # Chalk star & hill doodle (text-free)
    d.ellipse((98, 112, 134, 148), outline=(252, 244, 204, 235), width=4)
    d.polygon([(140, 196), (186, 132), (236, 196)], outline=(244, 238, 216, 230), fill=None)
    d.rounded_rectangle((96, 224, 224, 246), radius=6, fill=(154, 104, 54, 255), outline=(98, 62, 28, 255), width=4)
    d.rounded_rectangle((114, 216, 152, 228), radius=4, fill=(248, 246, 238, 255))


def draw_school_classroom(d: ImageDraw.ImageDraw):
    d.rounded_rectangle((40, 56, 280, 258), radius=20, fill=(244, 230, 198, 255), outline=(156, 118, 68, 255), width=6)
    d.rectangle((46, 192, 274, 252), fill=(198, 154, 102, 255))
    d.rounded_rectangle((74, 78, 196, 156), radius=8, fill=(46, 98, 76, 255), outline=(144, 98, 52, 255), width=5)
    d.rounded_rectangle((214, 78, 260, 148), radius=8, fill=(166, 212, 232, 255), outline=(138, 96, 52, 255), width=4)
    d.rounded_rectangle((88, 178, 176, 214), radius=6, fill=(186, 130, 74, 255), outline=(112, 72, 34, 255), width=4)
    d.rounded_rectangle((188, 186, 244, 218), radius=6, fill=(186, 130, 74, 255), outline=(112, 72, 34, 255), width=4)


def draw_school_teacher(d: ImageDraw.ImageDraw):
    # Warm owl-like studio teacher with glasses & pointer stick
    d.ellipse((106, 56, 214, 160), fill=(244, 206, 168, 255), outline=(158, 110, 74, 255), width=5)
    d.pieslice((102, 48, 218, 128), 180, 360, fill=(122, 78, 54, 255), outline=(82, 48, 32, 255), width=4)
    d.ellipse((124, 94, 156, 124), fill=(255, 252, 244, 235), outline=(66, 54, 46, 255), width=4)
    d.ellipse((164, 94, 196, 124), fill=(255, 252, 244, 235), outline=(66, 54, 46, 255), width=4)
    d.line((156, 108, 164, 108), fill=(66, 54, 46, 255), width=4)
    d.ellipse((136, 104, 146, 114), fill=(48, 40, 36, 255))
    d.ellipse((174, 104, 184, 114), fill=(48, 40, 36, 255))
    d.arc((142, 124, 178, 146), 15, 165, fill=(142, 72, 62, 255), width=4)
    d.rounded_rectangle((96, 156, 224, 268), radius=34, fill=(64, 128, 104, 255), outline=(38, 84, 68, 255), width=5)
    d.line((212, 214, 272, 128), fill=(154, 106, 54, 255), width=7)


def draw_school_classmate(d: ImageDraw.ImageDraw):
    # Friendly young classmate holding a paintbrush & sketchbook
    d.ellipse((110, 62, 210, 160), fill=(246, 210, 174, 255), outline=(160, 112, 76, 255), width=5)
    d.pieslice((106, 54, 214, 120), 185, 355, fill=(76, 54, 42, 255))
    d.ellipse((134, 104, 146, 116), fill=(44, 36, 32, 255))
    d.ellipse((174, 104, 186, 116), fill=(44, 36, 32, 255))
    d.arc((142, 124, 178, 146), 15, 165, fill=(166, 78, 68, 255), width=4)
    d.rounded_rectangle((100, 158, 220, 264), radius=30, fill=(224, 154, 72, 255), outline=(148, 92, 34, 255), width=5)
    d.rounded_rectangle((70, 184, 126, 246), radius=8, fill=(252, 246, 224, 255), outline=(146, 114, 68, 255), width=4)


def draw_school_computer(d: ImageDraw.ImageDraw):
    d.rounded_rectangle((54, 68, 266, 206), radius=16, fill=(74, 92, 106, 255), outline=(42, 56, 68, 255), width=6)
    d.rounded_rectangle((70, 84, 250, 190), radius=8, fill=(154, 214, 228, 255), outline=(56, 108, 126, 255), width=4)
    d.ellipse((128, 108, 192, 166), fill=(252, 226, 124, 255), outline=(194, 152, 54, 255), width=4)
    d.rectangle((144, 206, 176, 242), fill=(96, 114, 126, 255), outline=(52, 66, 78, 255), width=4)
    d.rounded_rectangle((106, 238, 214, 258), radius=8, fill=(84, 102, 114, 255), outline=(46, 58, 68, 255), width=4)


def draw_school_keyboard(d: ImageDraw.ImageDraw):
    d.rounded_rectangle((36, 112, 284, 220), radius=16, fill=(216, 222, 226, 255), outline=(92, 104, 114, 255), width=6)
    for r in range(3):
        y = 128 + r * 26
        for c in range(8):
            x = 52 + c * 27
            d.rounded_rectangle((x, y, x + 21, y + 19), radius=4, fill=(252, 252, 250, 255), outline=(136, 146, 154, 255), width=2)
    d.rounded_rectangle((96, 200, 224, 212), radius=4, fill=(246, 248, 250, 255), outline=(136, 146, 154, 255), width=2)


def draw_school_tablet(d: ImageDraw.ImageDraw):
    d.rounded_rectangle((74, 54, 246, 266), radius=22, fill=(64, 80, 92, 255), outline=(36, 48, 56, 255), width=6)
    d.rounded_rectangle((90, 74, 230, 240), radius=10, fill=(248, 242, 222, 255), outline=(126, 140, 148, 255), width=3)
    d.ellipse((152, 246, 168, 260), fill=(198, 206, 212, 255))
    # Colorful paint strokes inside tablet screen (text-free)
    d.line((112, 126, 198, 126), fill=(218, 92, 74, 255), width=10)
    d.line((112, 158, 182, 158), fill=(58, 134, 186, 255), width=10)
    d.line((112, 190, 206, 190), fill=(76, 156, 98, 255), width=10)


def draw_school_paper(d: ImageDraw.ImageDraw):
    d.rounded_rectangle((74, 52, 238, 264), radius=10, fill=(252, 248, 234, 255), outline=(168, 144, 102, 255), width=6)
    d.polygon([(192, 52), (238, 98), (192, 98)], fill=(232, 218, 186, 255), outline=(168, 144, 102, 255))
    for y in [120, 152, 184, 216]:
        d.line((98, y, 214, y), fill=(196, 182, 154, 255), width=5)


def draw_school_page(d: ImageDraw.ImageDraw):
    d.rounded_rectangle((50, 74, 160, 246), radius=10, fill=(252, 248, 234, 255), outline=(152, 120, 76, 255), width=5)
    d.rounded_rectangle((160, 74, 270, 246), radius=10, fill=(255, 252, 240, 255), outline=(152, 120, 76, 255), width=5)
    d.line((160, 74, 160, 246), fill=(124, 92, 52, 255), width=6)
    d.ellipse((194, 112, 238, 156), fill=(246, 206, 96, 255), outline=(176, 134, 42, 255), width=4)
    for y in [116, 146, 176, 206]:
        d.line((72, y, 138, y), fill=(186, 170, 140, 255), width=5)
    for y in [178, 206]:
        d.line((182, y, 248, y), fill=(186, 170, 140, 255), width=5)


def draw_school_picture(d: ImageDraw.ImageDraw):
    d.rounded_rectangle((54, 68, 266, 248), radius=14, fill=(188, 136, 76, 255), outline=(116, 76, 36, 255), width=6)
    d.rounded_rectangle((74, 88, 246, 228), radius=8, fill=(176, 220, 238, 255))
    d.ellipse((192, 104, 228, 140), fill=(252, 214, 88, 255))
    d.polygon([(74, 228), (132, 146), (190, 228)], fill=(94, 164, 104, 255))
    d.polygon([(138, 228), (198, 162), (246, 228)], fill=(68, 136, 86, 255))


def draw_school_poster(d: ImageDraw.ImageDraw):
    d.rounded_rectangle((74, 52, 246, 266), radius=12, fill=(252, 238, 198, 255), outline=(168, 126, 68, 255), width=6)
    d.ellipse((150, 44, 170, 64), fill=(214, 78, 62, 255), outline=(134, 42, 32, 255), width=3)
    d.rounded_rectangle((96, 80, 224, 186), radius=10, fill=(64, 136, 124, 255), outline=(38, 88, 80, 255), width=4)
    d.ellipse((136, 104, 184, 152), fill=(252, 226, 118, 255))
    d.line((104, 212, 216, 212), fill=(198, 114, 74, 255), width=10)
    d.line((122, 238, 198, 238), fill=(92, 146, 128, 255), width=8)


def draw_school_drawing(d: ImageDraw.ImageDraw):
    d.rounded_rectangle((62, 66, 258, 250), radius=14, fill=(255, 251, 238, 255), outline=(172, 138, 86, 255), width=6)
    # Crayon flower & house sketch
    d.rectangle((102, 156, 172, 218), fill=(246, 206, 122, 255), outline=(164, 114, 48, 255), width=4)
    d.polygon([(92, 158), (137, 116), (182, 158)], fill=(214, 96, 76, 255), outline=(144, 52, 38, 255))
    d.ellipse((194, 106, 230, 142), fill=(252, 218, 88, 255))
    d.line((212, 176, 212, 218), fill=(76, 152, 84, 255), width=6)
    d.ellipse((198, 156, 226, 184), fill=(234, 118, 142, 255))


def draw_school_story(d: ImageDraw.ImageDraw):
    # Open storybook glowing with crescent moon & stars
    d.rounded_rectangle((46, 108, 160, 244), radius=12, fill=(198, 84, 72, 255), outline=(124, 46, 38, 255), width=5)
    d.rounded_rectangle((160, 108, 274, 244), radius=12, fill=(198, 84, 72, 255), outline=(124, 46, 38, 255), width=5)
    d.rounded_rectangle((58, 118, 156, 232), radius=8, fill=(254, 249, 232, 255))
    d.rounded_rectangle((164, 118, 262, 232), radius=8, fill=(254, 249, 232, 255))
    d.ellipse((134, 54, 186, 104), fill=(252, 224, 112, 255), outline=(186, 146, 46, 255), width=4)
    d.ellipse((98, 72, 114, 88), fill=(252, 234, 152, 255))
    d.ellipse((208, 72, 224, 88), fill=(252, 234, 152, 255))


def draw_school_alphabet(d: ImageDraw.ImageDraw):
    # Three colorful wooden stamp blocks (shapes only, zero text!)
    blocks = [
        ((64, 154, 152, 242), (226, 98, 82, 255), (146, 52, 42, 255), "circle"),
        ((168, 154, 256, 242), (76, 148, 198, 255), (42, 92, 134, 255), "tri"),
        ((116, 68, 204, 156), (92, 168, 108, 255), (52, 108, 66, 255), "diamond"),
    ]
    for box, fill, out, shape in blocks:
        d.rounded_rectangle(box, radius=14, fill=fill, outline=out, width=5)
        cx, cy = (box[0] + box[2]) // 2, (box[1] + box[3]) // 2
        if shape == "circle":
            d.ellipse((cx - 18, cy - 18, cx + 18, cy + 18), fill=(255, 246, 224, 255))
        elif shape == "tri":
            d.polygon([(cx, cy - 18), (cx - 18, cy + 16), (cx + 18, cy + 16)], fill=(255, 246, 224, 255))
        else:
            d.polygon([(cx, cy - 20), (cx + 18, cy), (cx, cy + 20), (cx - 18, cy)], fill=(255, 246, 224, 255))


def draw_school_school(d: ImageDraw.ImageDraw):
    # Cozy forest schoolhouse with bell tower
    d.rounded_rectangle((58, 128, 262, 254), radius=12, fill=(244, 218, 174, 255), outline=(146, 98, 52, 255), width=6)
    d.polygon([(44, 134), (160, 68), (276, 134)], fill=(198, 86, 68, 255), outline=(128, 48, 36, 255))
    d.rounded_rectangle((136, 184, 184, 254), radius=10, fill=(138, 92, 52, 255), outline=(88, 54, 28, 255), width=4)
    d.rounded_rectangle((78, 158, 120, 198), radius=6, fill=(166, 214, 232, 255), outline=(124, 86, 48, 255), width=4)
    d.rounded_rectangle((200, 158, 242, 198), radius=6, fill=(166, 214, 232, 255), outline=(124, 86, 48, 255), width=4)
    d.ellipse((146, 86, 174, 114), fill=(248, 212, 92, 255), outline=(168, 128, 36, 255), width=4)


PAINTERS.update({
    "school-pen": draw_school_pen,
    "school-pencil": draw_school_pencil,
    "school-crayon": draw_school_crayon,
    "school-rubber": draw_school_rubber,
    "school-desk": draw_school_desk,
    "school-board": draw_school_board,
    "school-classroom": draw_school_classroom,
    "school-teacher": draw_school_teacher,
    "school-classmate": draw_school_classmate,
    "school-computer": draw_school_computer,
    "school-keyboard": draw_school_keyboard,
    "school-tablet": draw_school_tablet,
    "school-paper": draw_school_paper,
    "school-page": draw_school_page,
    "school-picture": draw_school_picture,
    "school-poster": draw_school_poster,
    "school-drawing": draw_school_drawing,
    "school-story": draw_school_story,
    "school-alphabet": draw_school_alphabet,
    "school-school": draw_school_school,
})


def draw_sport_badminton(d: ImageDraw.ImageDraw):
    # Racket + shuttlecock
    d.ellipse((118, 48, 224, 174), fill=(238, 246, 244, 190), outline=(48, 128, 118, 255), width=7)
    for x in range(138, 212, 18):
        d.line((x, 58, x, 164), fill=(116, 162, 154, 180), width=2)
    for y in range(72, 158, 18):
        d.line((126, y, 216, y), fill=(116, 162, 154, 180), width=2)
    d.line((142, 168, 92, 264), fill=(48, 128, 118, 255), width=10)
    d.line((108, 234, 88, 270), fill=(224, 108, 72, 255), width=14)
    # Shuttlecock
    d.polygon([(208, 186), (260, 174), (248, 236), (204, 218)], fill=(252, 249, 238, 255), outline=(156, 146, 128, 255))
    d.ellipse((188, 194, 222, 228), fill=(224, 88, 66, 255), outline=(146, 48, 36, 255), width=4)


def draw_sport_baseball(d: ImageDraw.ImageDraw):
    # Wooden bat + stitched white baseball
    d.polygon([(64, 238), (222, 68), (248, 94), (94, 258)], fill=(208, 152, 84, 255), outline=(128, 84, 38, 255))
    d.ellipse((166, 168, 258, 260), fill=(252, 250, 244, 255), outline=(154, 144, 132, 255), width=5)
    d.arc((154, 180, 206, 248), -55, 55, fill=(214, 72, 62, 255), width=5)
    d.arc((218, 180, 270, 248), 125, 235, fill=(214, 72, 62, 255), width=5)


def draw_sport_basketball(d: ImageDraw.ImageDraw):
    d.ellipse((58, 58, 262, 262), fill=(232, 118, 48, 255), outline=(142, 62, 22, 255), width=7)
    d.line((160, 62, 160, 258), fill=(86, 42, 20, 255), width=5)
    d.line((62, 160, 258, 160), fill=(86, 42, 20, 255), width=5)
    d.arc((78, 80, 150, 240), -70, 70, fill=(86, 42, 20, 255), width=5)
    d.arc((170, 80, 242, 240), 110, 250, fill=(86, 42, 20, 255), width=5)


def draw_sport_tennis(d: ImageDraw.ImageDraw):
    d.ellipse((68, 68, 252, 252), fill=(198, 224, 68, 255), outline=(112, 138, 32, 255), width=7)
    d.arc((52, 92, 146, 228), -65, 65, fill=(252, 252, 244, 255), width=8)
    d.arc((174, 92, 268, 228), 115, 245, fill=(252, 252, 244, 255), width=8)


def draw_sport_tennis_racket(d: ImageDraw.ImageDraw):
    d.ellipse((98, 46, 236, 186), fill=(246, 248, 238, 190), outline=(208, 82, 64, 255), width=10)
    for x in range(122, 222, 20):
        d.line((x, 58, x, 174), fill=(154, 142, 128, 190), width=3)
    for y in range(70, 170, 20):
        d.line((110, y, 224, y), fill=(154, 142, 128, 190), width=3)
    d.polygon([(136, 176), (176, 192), (126, 266), (102, 252)], fill=(66, 94, 118, 255), outline=(38, 56, 72, 255))


def draw_sport_table_tennis(d: ImageDraw.ImageDraw):
    d.ellipse((74, 60, 222, 206), fill=(216, 68, 58, 255), outline=(138, 38, 32, 255), width=7)
    d.rounded_rectangle((132, 192, 168, 268), radius=10, fill=(208, 154, 88, 255), outline=(132, 88, 42, 255), width=5)
    d.ellipse((212, 182, 264, 234), fill=(252, 248, 232, 255), outline=(176, 162, 134, 255), width=5)


def draw_sport_hockey(d: ImageDraw.ImageDraw):
    d.line((102, 58, 148, 246), fill=(178, 124, 66, 255), width=16)
    d.arc((134, 194, 246, 266), 0, 165, fill=(178, 124, 66, 255), width=16)
    d.ellipse((196, 208, 258, 250), fill=(52, 58, 66, 255), outline=(28, 32, 38, 255), width=4)


def draw_sport_skateboard(d: ImageDraw.ImageDraw):
    d.rounded_rectangle((40, 128, 280, 184), radius=28, fill=(56, 142, 178, 255), outline=(32, 86, 114, 255), width=6)
    d.rounded_rectangle((68, 142, 252, 170), radius=12, fill=(246, 198, 72, 255))
    d.ellipse((84, 182, 122, 220), fill=(224, 84, 68, 255), outline=(134, 42, 34, 255), width=5)
    d.ellipse((198, 182, 236, 220), fill=(224, 84, 68, 255), outline=(134, 42, 34, 255), width=5)


def draw_sport_board_game(d: ImageDraw.ImageDraw):
    d.rounded_rectangle((50, 74, 270, 246), radius=14, fill=(244, 228, 192, 255), outline=(138, 96, 48, 255), width=6)
    for r in range(4):
        for c in range(4):
            x, y = 72 + c * 44, 92 + r * 34
            col = (84, 146, 116, 255) if (r + c) % 2 == 0 else (246, 212, 134, 255)
            d.rectangle((x, y, x + 42, y + 32), fill=col, outline=(146, 112, 68, 255), width=2)
    d.ellipse((104, 120, 132, 148), fill=(218, 76, 62, 255), outline=(132, 38, 30, 255), width=3)
    d.ellipse((190, 156, 218, 184), fill=(58, 126, 196, 255), outline=(34, 76, 124, 255), width=3)


def draw_sport_doll(d: ImageDraw.ImageDraw):
    d.ellipse((116, 56, 204, 140), fill=(248, 212, 178, 255), outline=(164, 114, 78, 255), width=5)
    d.ellipse((96, 72, 126, 116), fill=(156, 94, 52, 255))
    d.ellipse((194, 72, 224, 116), fill=(156, 94, 52, 255))
    d.pieslice((112, 50, 208, 108), 180, 360, fill=(156, 94, 52, 255))
    d.ellipse((138, 92, 148, 102), fill=(48, 38, 34, 255))
    d.ellipse((172, 92, 182, 102), fill=(48, 38, 34, 255))
    d.polygon([(126, 138), (194, 138), (222, 236), (98, 236)], fill=(232, 114, 142, 255), outline=(154, 62, 86, 255))
    d.line((138, 236, 138, 268), fill=(164, 114, 78, 255), width=10)
    d.line((182, 236, 182, 268), fill=(164, 114, 78, 255), width=10)


def draw_sport_teddy(d: ImageDraw.ImageDraw):
    d.ellipse((92, 58, 134, 100), fill=(176, 120, 72, 255), outline=(112, 72, 38, 255), width=5)
    d.ellipse((186, 58, 228, 100), fill=(176, 120, 72, 255), outline=(112, 72, 38, 255), width=5)
    d.ellipse((106, 68, 214, 166), fill=(192, 134, 82, 255), outline=(112, 72, 38, 255), width=5)
    d.ellipse((136, 118, 184, 152), fill=(238, 206, 162, 255))
    d.ellipse((152, 122, 168, 136), fill=(68, 44, 28, 255))
    d.ellipse((134, 102, 144, 112), fill=(44, 32, 24, 255))
    d.ellipse((176, 102, 186, 112), fill=(44, 32, 24, 255))
    d.ellipse((96, 152, 224, 264), fill=(192, 134, 82, 255), outline=(112, 72, 38, 255), width=5)
    d.ellipse((128, 178, 192, 240), fill=(236, 204, 158, 255))


def draw_sport_toy(d: ImageDraw.ImageDraw):
    # Colorful wooden toy train/blocks stack
    d.rounded_rectangle((62, 176, 152, 250), radius=12, fill=(224, 92, 74, 255), outline=(138, 48, 38, 255), width=5)
    d.rounded_rectangle((164, 176, 254, 250), radius=12, fill=(68, 146, 198, 255), outline=(38, 88, 126, 255), width=5)
    d.rounded_rectangle((112, 104, 204, 178), radius=12, fill=(246, 198, 72, 255), outline=(164, 122, 32, 255), width=5)
    d.polygon([(158, 56), (124, 104), (192, 104)], fill=(86, 166, 102, 255), outline=(48, 106, 62, 255))


def draw_sport_piano(d: ImageDraw.ImageDraw):
    d.rounded_rectangle((46, 78, 274, 248), radius=16, fill=(56, 48, 44, 255), outline=(28, 24, 22, 255), width=6)
    for i in range(7):
        x = 64 + i * 28
        d.rectangle((x, 142, x + 26, 232), fill=(252, 250, 242, 255), outline=(124, 118, 108, 255), width=2)
    for i in [0, 1, 3, 4, 5]:
        x = 80 + i * 28
        d.rectangle((x, 142, x + 16, 196), fill=(42, 38, 36, 255))
    d.rounded_rectangle((106, 94, 214, 130), radius=8, fill=(246, 232, 194, 255), outline=(164, 132, 82, 255), width=3)


def draw_sport_music(d: ImageDraw.ImageDraw):
    d.ellipse((62, 62, 258, 258), fill=(252, 240, 200, 235), outline=(196, 148, 68, 255), width=6)
    d.line((130, 196, 130, 104), fill=(46, 102, 92, 255), width=12)
    d.line((212, 178, 212, 88), fill=(46, 102, 92, 255), width=12)
    d.line((126, 106, 216, 88), fill=(46, 102, 92, 255), width=14)
    d.ellipse((94, 182, 138, 218), fill=(218, 92, 68, 255), outline=(136, 48, 34, 255), width=4)
    d.ellipse((176, 166, 220, 202), fill=(218, 92, 68, 255), outline=(136, 48, 34, 255), width=4)


def draw_sport_song(d: ImageDraw.ImageDraw):
    d.rounded_rectangle((68, 56, 252, 262), radius=14, fill=(254, 249, 232, 255), outline=(168, 132, 76, 255), width=6)
    for y in [104, 136, 168, 200, 232]:
        d.line((88, y, 232, y), fill=(186, 166, 132, 255), width=4)
    d.ellipse((112, 152, 142, 178), fill=(62, 126, 176, 255))
    d.line((138, 162, 138, 100), fill=(62, 126, 176, 255), width=7)
    d.ellipse((174, 184, 204, 210), fill=(216, 92, 72, 255))
    d.line((200, 194, 200, 128), fill=(216, 92, 72, 255), width=7)


def draw_sport_photo(d: ImageDraw.ImageDraw):
    d.rounded_rectangle((64, 54, 256, 266), radius=12, fill=(254, 252, 246, 255), outline=(156, 138, 108, 255), width=6)
    d.rectangle((84, 74, 236, 206), fill=(154, 214, 234, 255), outline=(112, 144, 158, 255), width=3)
    d.ellipse((188, 90, 220, 122), fill=(252, 218, 92, 255))
    d.rectangle((84, 152, 236, 206), fill=(66, 162, 176, 255))
    d.polygon([(84, 206), (160, 140), (236, 206)], fill=(238, 204, 138, 255))


def draw_sport_playground(d: ImageDraw.ImageDraw):
    d.ellipse((46, 196, 274, 268), fill=(116, 182, 92, 255), outline=(66, 124, 54, 255), width=5)
    # Slide + swing frame
    d.line((88, 108, 88, 224), fill=(156, 104, 52, 255), width=10)
    d.line((88, 114, 176, 224), fill=(224, 96, 72, 255), width=14)
    d.line((192, 108, 256, 108), fill=(64, 126, 168, 255), width=9)
    d.line((198, 108, 188, 226), fill=(64, 126, 168, 255), width=8)
    d.line((250, 108, 260, 226), fill=(64, 126, 168, 255), width=8)
    d.line((224, 108, 224, 186), fill=(116, 86, 52, 255), width=4)
    d.rounded_rectangle((208, 184, 240, 196), radius=4, fill=(244, 196, 68, 255))


def draw_sport_beach(d: ImageDraw.ImageDraw):
    d.ellipse((44, 54, 276, 266), fill=(166, 220, 238, 255), outline=(92, 144, 168, 255), width=6)
    d.chord((44, 126, 276, 266), 0, 180, fill=(66, 162, 182, 255))
    d.chord((52, 168, 268, 266), 0, 180, fill=(242, 212, 148, 255))
    d.line((158, 128, 164, 228), fill=(138, 92, 48, 255), width=7)
    d.pieslice((96, 88, 224, 174), 180, 360, fill=(224, 88, 68, 255), outline=(146, 48, 36, 255), width=4)


def draw_sport_sand(d: ImageDraw.ImageDraw):
    # Sandcastle + bucket
    d.ellipse((46, 204, 274, 262), fill=(240, 204, 134, 255), outline=(176, 136, 74, 255), width=5)
    d.rounded_rectangle((96, 136, 224, 224), radius=8, fill=(232, 188, 112, 255), outline=(162, 122, 62, 255), width=5)
    d.rectangle((106, 98, 142, 142), fill=(232, 188, 112, 255), outline=(162, 122, 62, 255), width=4)
    d.rectangle((178, 98, 214, 142), fill=(232, 188, 112, 255), outline=(162, 122, 62, 255), width=4)
    d.chord((138, 174, 182, 224), 180, 360, fill=(138, 96, 48, 255))


def draw_sport_sea(d: ImageDraw.ImageDraw):
    d.ellipse((52, 60, 268, 260), fill=(62, 164, 188, 255), outline=(34, 102, 124, 255), width=6)
    for y in [124, 168, 212]:
        d.arc((74, y - 18, 148, y + 18), 0, 180, fill=(246, 252, 254, 255), width=7)
        d.arc((142, y - 18, 216, y + 18), 0, 180, fill=(246, 252, 254, 255), width=7)


def draw_sport_sun(d: ImageDraw.ImageDraw):
    for i in range(12):
        a = 2 * math.pi * i / 12
        x1, y1 = 160 + 78 * math.cos(a), 160 + 78 * math.sin(a)
        x2, y2 = 160 + 110 * math.cos(a), 160 + 110 * math.sin(a)
        d.line((x1, y1, x2, y2), fill=(244, 182, 46, 255), width=10)
    d.ellipse((94, 94, 226, 226), fill=(252, 214, 72, 255), outline=(206, 146, 32, 255), width=6)


def draw_sport_fishing(d: ImageDraw.ImageDraw):
    # Fishing rod + wooden bucket + little blue fish
    d.line((68, 244, 224, 72), fill=(154, 104, 52, 255), width=10)
    d.line((224, 72, 232, 206), fill=(122, 146, 162, 255), width=4)
    d.ellipse((194, 202, 266, 244), fill=(76, 158, 198, 255), outline=(38, 96, 128, 255), width=5)
    d.polygon([(196, 223), (170, 206), (170, 240)], fill=(76, 158, 198, 255), outline=(38, 96, 128, 255))
    d.ellipse((238, 214, 248, 224), fill=(252, 252, 250, 255))


PAINTERS.update({
    "sport-badminton": draw_sport_badminton,
    "sport-baseball": draw_sport_baseball,
    "sport-basketball": draw_sport_basketball,
    "sport-tennis": draw_sport_tennis,
    "sport-tennis-racket": draw_sport_tennis_racket,
    "sport-table-tennis": draw_sport_table_tennis,
    "sport-hockey": draw_sport_hockey,
    "sport-skateboard": draw_sport_skateboard,
    "sport-board-game": draw_sport_board_game,
    "sport-doll": draw_sport_doll,
    "sport-teddy": draw_sport_teddy,
    "sport-toy": draw_sport_toy,
    "sport-piano": draw_sport_piano,
    "sport-music": draw_sport_music,
    "sport-song": draw_sport_song,
    "sport-photo": draw_sport_photo,
    "sport-playground": draw_sport_playground,
    "sport-beach": draw_sport_beach,
    "sport-sand": draw_sport_sand,
    "sport-sea": draw_sport_sea,
    "sport-sun": draw_sport_sun,
    "sport-fishing": draw_sport_fishing,
})

TRANSIT_COLORS = {
    "red": ((214, 78, 66, 255), (138, 42, 34, 255)),
    "blue": ((66, 134, 192, 255), (36, 78, 122, 255)),
    "yellow": ((244, 194, 64, 255), (168, 120, 26, 255)),
    "green": ((78, 158, 96, 255), (42, 98, 56, 255)),
}


def make_car_painter(color_key: str):
    fill, out = TRANSIT_COLORS[color_key]
    def paint(d: ImageDraw.ImageDraw):
        d.rounded_rectangle((46, 146, 274, 220), radius=24, fill=fill, outline=out, width=6)
        d.polygon([(88, 148), (118, 96), (206, 96), (236, 148)], fill=fill, outline=out)
        d.polygon([(104, 144), (126, 108), (198, 108), (220, 144)], fill=(214, 236, 246, 255), outline=out)
        d.ellipse((74, 194, 128, 248), fill=(52, 54, 58, 255), outline=(28, 30, 32, 255), width=5)
        d.ellipse((192, 194, 246, 248), fill=(52, 54, 58, 255), outline=(28, 30, 32, 255), width=5)
        d.ellipse((92, 212, 110, 230), fill=(232, 226, 210, 255))
        d.ellipse((210, 212, 228, 230), fill=(232, 226, 210, 255))
    return paint


def make_bike_painter(color_key: str):
    fill, out = TRANSIT_COLORS[color_key]
    def paint(d: ImageDraw.ImageDraw):
        d.ellipse((52, 166, 134, 248), outline=(56, 58, 62, 255), width=9)
        d.ellipse((186, 166, 268, 248), outline=(56, 58, 62, 255), width=9)
        d.line((93, 207, 152, 144), fill=fill, width=10)
        d.line((152, 144, 208, 144), fill=fill, width=10)
        d.line((152, 144, 164, 207), fill=fill, width=9)
        d.line((93, 207, 164, 207), fill=fill, width=9)
        d.line((164, 207, 208, 144), fill=fill, width=9)
        d.line((204, 114, 227, 207), fill=out, width=9)
        d.line((186, 114, 224, 114), fill=out, width=9)
        d.rounded_rectangle((128, 126, 168, 140), radius=6, fill=(138, 92, 48, 255))
    return paint


def make_plane_painter(color_key: str):
    fill, out = TRANSIT_COLORS[color_key]
    def paint(d: ImageDraw.ImageDraw):
        d.polygon([(46, 158), (242, 122), (274, 148), (236, 178), (58, 184)], fill=fill, outline=out)
        d.polygon([(128, 142), (174, 72), (206, 78), (178, 146)], fill=fill, outline=out)
        d.polygon([(122, 176), (168, 242), (198, 236), (174, 174)], fill=fill, outline=out)
        d.polygon([(52, 158), (38, 110), (74, 116), (92, 154)], fill=out)
        for cx in [148, 182, 214]:
            d.ellipse((cx - 9, 142, cx + 9, 160), fill=(224, 242, 250, 255), outline=out, width=3)
    return paint


def make_ship_painter(color_key: str):
    fill, out = TRANSIT_COLORS[color_key]
    def paint(d: ImageDraw.ImageDraw):
        d.rounded_rectangle((106, 108, 216, 168), radius=10, fill=(252, 248, 236, 255), outline=out, width=5)
        d.rounded_rectangle((138, 66, 182, 112), radius=8, fill=fill, outline=out, width=5)
        d.polygon([(44, 166), (276, 166), (244, 236), (76, 236)], fill=fill, outline=out)
        for cx in [128, 160, 192]:
            d.ellipse((cx - 10, 126, cx + 10, 146), fill=(176, 220, 236, 255), outline=out, width=3)
        d.arc((40, 224, 124, 256), 0, 180, fill=(68, 162, 186, 255), width=8)
        d.arc((118, 224, 202, 256), 0, 180, fill=(68, 162, 186, 255), width=8)
        d.arc((196, 224, 280, 256), 0, 180, fill=(68, 162, 186, 255), width=8)
    return paint


def make_lorry_painter(color_key: str):
    fill, out = TRANSIT_COLORS[color_key]
    def paint(d: ImageDraw.ImageDraw):
        d.rounded_rectangle((46, 102, 196, 210), radius=12, fill=fill, outline=out, width=6)
        d.rounded_rectangle((196, 134, 268, 210), radius=12, fill=(246, 238, 214, 255), outline=out, width=6)
        d.rounded_rectangle((210, 146, 256, 178), radius=6, fill=(178, 222, 238, 255), outline=out, width=3)
        d.ellipse((74, 192, 124, 242), fill=(52, 54, 58, 255), outline=(28, 30, 32, 255), width=5)
        d.ellipse((202, 192, 252, 242), fill=(52, 54, 58, 255), outline=(28, 30, 32, 255), width=5)
        d.ellipse((90, 208, 108, 226), fill=(232, 226, 210, 255))
        d.ellipse((218, 208, 236, 226), fill=(232, 226, 210, 255))
    return paint


def make_helicopter_painter(color_key: str):
    fill, out = TRANSIT_COLORS[color_key]
    def paint(d: ImageDraw.ImageDraw):
        d.line((76, 86, 256, 86), fill=(72, 76, 82, 255), width=9)
        d.line((166, 86, 166, 124), fill=(72, 76, 82, 255), width=8)
        d.line((60, 164, 130, 164), fill=fill, width=16)
        d.line((58, 136, 58, 192), fill=out, width=8)
        d.ellipse((116, 118, 258, 208), fill=fill, outline=out, width=6)
        d.pieslice((164, 126, 250, 196), 270, 360, fill=(214, 238, 248, 255), outline=out, width=4)
        d.line((138, 206, 138, 232), fill=(72, 76, 82, 255), width=7)
        d.line((218, 206, 218, 232), fill=(72, 76, 82, 255), width=7)
        d.line((114, 232, 248, 232), fill=(72, 76, 82, 255), width=9)
    return paint


def make_bookshop_painter(color_key: str):
    fill, out = TRANSIT_COLORS[color_key]
    def paint(d: ImageDraw.ImageDraw):
        d.rounded_rectangle((62, 122, 258, 252), radius=12, fill=(248, 236, 206, 255), outline=out, width=6)
        d.polygon([(46, 128), (160, 68), (274, 128)], fill=fill, outline=out)
        # Awning & open-book emblem (text-free)
        d.rounded_rectangle((74, 126, 246, 152), radius=6, fill=fill, outline=out, width=4)
        d.rounded_rectangle((84, 168, 152, 224), radius=8, fill=(182, 222, 236, 255), outline=out, width=4)
        d.rounded_rectangle((176, 172, 234, 252), radius=8, fill=(148, 102, 58, 255), outline=(92, 58, 28, 255), width=4)
        # Tiny book icon inside shop window
        d.rectangle((98, 184, 118, 212), fill=(216, 82, 66, 255))
        d.rectangle((120, 184, 140, 212), fill=(72, 144, 186, 255))
    return paint


def make_shop_painter(color_key: str):
    fill, out = TRANSIT_COLORS[color_key]
    def paint(d: ImageDraw.ImageDraw):
        d.rounded_rectangle((66, 134, 254, 252), radius=12, fill=(252, 244, 222, 255), outline=out, width=6)
        for i in range(4):
            x = 58 + i * 51
            col = fill if i % 2 == 0 else (252, 246, 228, 255)
            d.rounded_rectangle((x, 96, x + 51, 142), radius=8, fill=col, outline=out, width=4)
        d.rounded_rectangle((88, 166, 160, 226), radius=8, fill=(198, 232, 242, 255), outline=out, width=4)
        d.rounded_rectangle((178, 168, 234, 252), radius=8, fill=fill, outline=out, width=4)
        d.ellipse((190, 206, 202, 218), fill=(248, 214, 96, 255))
    return paint


def draw_transit_motorbike(d: ImageDraw.ImageDraw):
    d.ellipse((48, 170, 132, 250), fill=(52, 56, 62, 255), outline=(28, 30, 34, 255), width=6)
    d.ellipse((188, 170, 272, 250), fill=(52, 56, 62, 255), outline=(28, 30, 34, 255), width=6)
    d.ellipse((74, 194, 106, 226), fill=(224, 220, 206, 255))
    d.ellipse((214, 194, 246, 226), fill=(224, 220, 206, 255))
    d.polygon([(84, 196), (132, 136), (210, 138), (232, 196)], fill=(216, 86, 62, 255), outline=(138, 46, 32, 255))
    d.rounded_rectangle((112, 124, 176, 148), radius=8, fill=(58, 52, 48, 255))
    d.line((196, 106, 226, 198), fill=(94, 102, 112, 255), width=10)
    d.ellipse((220, 116, 246, 142), fill=(252, 224, 106, 255), outline=(168, 132, 42, 255), width=4)


def draw_transit_boat(d: ImageDraw.ImageDraw):
    d.polygon([(156, 56), (156, 178), (244, 178)], fill=(252, 248, 232, 255), outline=(168, 144, 104, 255))
    d.polygon([(148, 76), (148, 178), (82, 178)], fill=(244, 196, 78, 255), outline=(164, 118, 34, 255))
    d.polygon([(54, 182), (266, 182), (234, 238), (86, 238)], fill=(176, 116, 62, 255), outline=(108, 66, 32, 255))
    d.arc((52, 226, 134, 258), 0, 180, fill=(68, 162, 186, 255), width=7)
    d.arc((126, 226, 208, 258), 0, 180, fill=(68, 162, 186, 255), width=7)
    d.arc((198, 226, 274, 258), 0, 180, fill=(68, 162, 186, 255), width=7)


def draw_transit_street(d: ImageDraw.ImageDraw):
    d.rounded_rectangle((46, 64, 274, 254), radius=20, fill=(176, 218, 236, 255), outline=(112, 144, 162, 255), width=6)
    d.polygon([(128, 138), (192, 138), (258, 250), (62, 250)], fill=(118, 122, 128, 255))
    for y in [156, 188, 220]:
        d.line((160, y, 160, y + 18), fill=(252, 246, 224, 255), width=7)
    d.rounded_rectangle((62, 102, 114, 174), radius=8, fill=(238, 198, 138, 255), outline=(146, 104, 58, 255), width=4)
    d.rounded_rectangle((206, 102, 258, 174), radius=8, fill=(224, 124, 98, 255), outline=(142, 68, 48, 255), width=4)


def draw_transit_tree(d: ImageDraw.ImageDraw):
    d.rounded_rectangle((138, 174, 182, 264), radius=8, fill=(148, 98, 54, 255), outline=(92, 58, 28, 255), width=5)
    d.ellipse((74, 86, 192, 196), fill=(76, 156, 86, 255), outline=(44, 102, 52, 255), width=5)
    d.ellipse((128, 86, 246, 196), fill=(88, 168, 96, 255), outline=(44, 102, 52, 255), width=5)
    d.ellipse((100, 52, 220, 166), fill=(102, 178, 104, 255), outline=(48, 110, 56, 255), width=5)


PAINTERS.update({
    "red-car": make_car_painter("red"),
    "blue-car": make_car_painter("blue"),
    "red-bike": make_bike_painter("red"),
    "blue-bike": make_bike_painter("blue"),
    "yellow-plane": make_plane_painter("yellow"),
    "green-plane": make_plane_painter("green"),
    "yellow-ship": make_ship_painter("yellow"),
    "green-ship": make_ship_painter("green"),
    "blue-lorry": make_lorry_painter("blue"),
    "yellow-lorry": make_lorry_painter("yellow"),
    "blue-helicopter": make_helicopter_painter("blue"),
    "yellow-helicopter": make_helicopter_painter("yellow"),
    "red-bookshop": make_bookshop_painter("red"),
    "green-bookshop": make_bookshop_painter("green"),
    "red-shop": make_shop_painter("red"),
    "green-shop": make_shop_painter("green"),
    "transit-motorbike": draw_transit_motorbike,
    "transit-boat": draw_transit_boat,
    "transit-street": draw_transit_street,
    "transit-tree": draw_transit_tree,
})


def _draw_person_bust(d: ImageDraw.ImageDraw, cx, cy, hair, shirt, *, long_hair=False, bun=False, glasses=False, mustache=False, bow=False, baby=False):
    r = 40 if baby else 52
    d.pieslice((cx - 72, cy + r - 12, cx + 72, cy + r + 116), 180, 360, fill=shirt, outline=(62, 48, 36, 255), width=5)
    if long_hair:
        d.ellipse((cx - r - 14, cy - 16, cx - r + 24, cy + 56), fill=hair)
        d.ellipse((cx + r - 24, cy - 16, cx + r + 14, cy + 56), fill=hair)
    if bun:
        d.ellipse((cx - 22, cy - r - 24, cx + 22, cy - r + 14), fill=hair, outline=(136, 132, 126, 255), width=4)
    d.ellipse((cx - r, cy - r, cx + r, cy + r), fill=(248, 214, 178, 255), outline=(162, 114, 78, 255), width=5)
    if baby:
        d.arc((cx - 14, cy - r - 16, cx + 16, cy - r + 14), 190, 355, fill=hair, width=7)
    else:
        d.pieslice((cx - r - 2, cy - r - 4, cx + r + 2, cy + 6), 185, 355, fill=hair)
    if bow:
        d.ellipse((cx + r - 20, cy - r + 4, cx + r + 8, cy - r + 32), fill=(238, 178, 66, 255), outline=(156, 108, 28, 255), width=4)
    if glasses:
        d.ellipse((cx - 34, cy - 14, cx - 4, cy + 14), fill=(255, 252, 244, 215), outline=(72, 58, 46, 255), width=4)
        d.ellipse((cx + 4, cy - 14, cx + 34, cy + 14), fill=(255, 252, 244, 215), outline=(72, 58, 46, 255), width=4)
        d.line((cx - 4, cy, cx + 4, cy), fill=(72, 58, 46, 255), width=4)
    d.ellipse((cx - 24, cy - 4, cx - 12, cy + 8), fill=(46, 36, 32, 255))
    d.ellipse((cx + 12, cy - 4, cx + 24, cy + 8), fill=(46, 36, 32, 255))
    if mustache:
        d.arc((cx - 22, cy + 10, cx + 22, cy + 30), 195, 345, fill=hair, width=8)
    d.arc((cx - 18, cy + 12, cx + 18, cy + 36), 15, 165, fill=(164, 72, 62, 255), width=5)


def draw_fam_family(d: ImageDraw.ImageDraw):
    d.rounded_rectangle((36, 56, 284, 260), radius=24, fill=(252, 240, 206, 255), outline=(182, 138, 72, 255), width=6)
    for cx, cy, r, col in [(104, 132, 28, (64, 128, 108, 255)), (216, 132, 28, (214, 106, 124, 255)), (144, 184, 22, (74, 142, 192, 255)), (184, 188, 20, (242, 192, 68, 255))]:
        d.pieslice((cx - r - 10, cy + r - 6, cx + r + 10, cy + r + 52), 180, 360, fill=col)
        d.ellipse((cx - r, cy - r, cx + r, cy + r), fill=(248, 214, 178, 255), outline=(156, 110, 74, 255), width=4)
        d.ellipse((cx - 9, cy - 4, cx - 3, cy + 2), fill=(46, 36, 32, 255))
        d.ellipse((cx + 3, cy - 4, cx + 9, cy + 2), fill=(46, 36, 32, 255))


def draw_fam_mum(d: ImageDraw.ImageDraw):
    _draw_person_bust(d, 160, 126, (116, 68, 42, 255), (156, 102, 164, 255), long_hair=True)


def draw_fam_dad(d: ImageDraw.ImageDraw):
    _draw_person_bust(d, 160, 126, (78, 54, 38, 255), (56, 116, 98, 255))


def draw_fam_grandma(d: ImageDraw.ImageDraw):
    _draw_person_bust(d, 160, 132, (224, 220, 212, 255), (206, 132, 86, 255), bun=True, glasses=True)


def draw_fam_grandpa(d: ImageDraw.ImageDraw):
    _draw_person_bust(d, 160, 130, (216, 214, 206, 255), (124, 106, 84, 255), glasses=True, mustache=True)


def draw_fam_sister(d: ImageDraw.ImageDraw):
    _draw_person_bust(d, 160, 130, (138, 78, 42, 255), (222, 116, 138, 255), long_hair=True, bow=True)


def draw_fam_brother(d: ImageDraw.ImageDraw):
    _draw_person_bust(d, 160, 130, (98, 66, 40, 255), (72, 142, 194, 255))


def draw_fam_baby(d: ImageDraw.ImageDraw):
    _draw_person_bust(d, 160, 138, (186, 132, 74, 255), (242, 202, 92, 255), baby=True)


def draw_fam_friend(d: ImageDraw.ImageDraw):
    d.ellipse((52, 58, 268, 262), fill=(252, 242, 210, 235), outline=(186, 144, 78, 255), width=6)
    for cx, shirt in [(122, (72, 142, 192, 255)), (198, (226, 116, 134, 255))]:
        d.pieslice((cx - 38, 162, cx + 38, 244), 180, 360, fill=shirt)
        d.ellipse((cx - 28, 108, cx + 28, 164), fill=(248, 214, 178, 255), outline=(156, 110, 74, 255), width=4)
        d.ellipse((cx - 10, 130, cx - 4, 136), fill=(46, 36, 32, 255))
        d.ellipse((cx + 4, 130, cx + 10, 136), fill=(46, 36, 32, 255))
        d.arc((cx - 10, 138, cx + 10, 152), 15, 165, fill=(164, 72, 62, 255), width=3)


def draw_fam_birthday(d: ImageDraw.ImageDraw):
    d.rounded_rectangle((68, 152, 252, 246), radius=18, fill=(244, 186, 128, 255), outline=(168, 108, 56, 255), width=6)
    d.rounded_rectangle((68, 144, 252, 178), radius=14, fill=(252, 246, 232, 255), outline=(186, 146, 102, 255), width=4)
    for cx in [116, 160, 204]:
        d.rounded_rectangle((cx - 8, 96, cx + 8, 148), radius=4, fill=(224, 96, 112, 255), outline=(146, 48, 62, 255), width=3)
        d.ellipse((cx - 10, 68, cx + 10, 96), fill=(252, 214, 72, 255), outline=(214, 134, 34, 255), width=3)


def draw_fam_head(d: ImageDraw.ImageDraw):
    d.ellipse((78, 66, 242, 244), fill=(248, 214, 178, 255), outline=(162, 114, 78, 255), width=6)
    d.pieslice((74, 58, 246, 164), 185, 355, fill=(112, 72, 42, 255))
    d.ellipse((62, 142, 88, 182), fill=(248, 214, 178, 255), outline=(162, 114, 78, 255), width=5)
    d.ellipse((232, 142, 258, 182), fill=(248, 214, 178, 255), outline=(162, 114, 78, 255), width=5)


def draw_fam_face(d: ImageDraw.ImageDraw):
    d.ellipse((68, 68, 252, 252), fill=(248, 216, 180, 255), outline=(164, 114, 78, 255), width=6)
    d.ellipse((116, 132, 136, 152), fill=(46, 36, 32, 255))
    d.ellipse((184, 132, 204, 152), fill=(46, 36, 32, 255))
    d.ellipse((94, 164, 124, 184), fill=(242, 164, 158, 180))
    d.ellipse((196, 164, 226, 184), fill=(242, 164, 158, 180))
    d.arc((126, 166, 194, 214), 15, 165, fill=(168, 72, 62, 255), width=7)


def draw_fam_nose(d: ImageDraw.ImageDraw):
    d.ellipse((58, 58, 262, 262), fill=(252, 238, 212, 235), outline=(186, 142, 92, 255), width=6)
    d.arc((114, 96, 204, 218), -75, 165, fill=(168, 104, 68, 255), width=10)
    d.ellipse((116, 172, 152, 204), fill=(242, 186, 154, 255), outline=(168, 104, 68, 255), width=5)
    d.ellipse((162, 172, 198, 204), fill=(242, 186, 154, 255), outline=(168, 104, 68, 255), width=5)


def draw_fam_mouth(d: ImageDraw.ImageDraw):
    d.ellipse((58, 68, 262, 252), fill=(252, 238, 212, 235), outline=(186, 142, 92, 255), width=6)
    d.chord((86, 114, 234, 214), 0, 180, fill=(214, 88, 92, 255), outline=(146, 48, 52, 255), width=6)
    d.chord((112, 162, 208, 210), 180, 360, fill=(242, 142, 148, 255))


def draw_fam_arm(d: ImageDraw.ImageDraw):
    d.line((74, 216, 156, 196), fill=(246, 206, 168, 255), width=36)
    d.line((156, 196, 226, 114), fill=(246, 206, 168, 255), width=34)
    d.ellipse((54, 194, 98, 238), fill=(72, 142, 188, 255), outline=(38, 86, 122, 255), width=5)
    d.ellipse((206, 92, 252, 138), fill=(246, 206, 168, 255), outline=(164, 114, 78, 255), width=5)


def draw_fam_hand(d: ImageDraw.ImageDraw):
    d.rounded_rectangle((106, 146, 214, 244), radius=34, fill=(248, 210, 174, 255), outline=(164, 114, 78, 255), width=5)
    for fx, fy in [(112, 86), (140, 68), (168, 68), (196, 86)]:
        d.rounded_rectangle((fx - 12, fy, fx + 12, 164), radius=12, fill=(248, 210, 174, 255), outline=(164, 114, 78, 255), width=5)
    d.rounded_rectangle((72, 156, 116, 198), radius=16, fill=(248, 210, 174, 255), outline=(164, 114, 78, 255), width=5)


def draw_fam_leg(d: ImageDraw.ImageDraw):
    d.rounded_rectangle((114, 62, 164, 216), radius=20, fill=(76, 134, 186, 255), outline=(42, 82, 122, 255), width=6)
    d.rounded_rectangle((112, 206, 224, 252), radius=20, fill=(214, 82, 66, 255), outline=(136, 44, 34, 255), width=6)


def draw_fam_foot(d: ImageDraw.ImageDraw):
    d.rounded_rectangle((72, 146, 236, 232), radius=38, fill=(248, 210, 174, 255), outline=(164, 114, 78, 255), width=6)
    for idx, (tx, ty) in enumerate([(224, 138), (242, 158), (248, 182), (240, 204), (222, 220)]):
        r = 16 if idx == 0 else 11
        d.ellipse((tx - r, ty - r, tx + r, ty + r), fill=(248, 210, 174, 255), outline=(164, 114, 78, 255), width=4)


PAINTERS.update({
    "fam-family": draw_fam_family,
    "fam-mum": draw_fam_mum,
    "fam-dad": draw_fam_dad,
    "fam-grandma": draw_fam_grandma,
    "fam-grandpa": draw_fam_grandpa,
    "fam-sister": draw_fam_sister,
    "fam-brother": draw_fam_brother,
    "fam-baby": draw_fam_baby,
    "fam-friend": draw_fam_friend,
    "fam-birthday": draw_fam_birthday,
    "fam-head": draw_fam_head,
    "fam-face": draw_fam_face,
    "fam-nose": draw_fam_nose,
    "fam-mouth": draw_fam_mouth,
    "fam-arm": draw_fam_arm,
    "fam-hand": draw_fam_hand,
    "fam-leg": draw_fam_leg,
    "fam-foot": draw_fam_foot,
})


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
