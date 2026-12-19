#!/usr/bin/env python3
"""Render the layered Reed Cove foreground art.

Pure Pillow + numpy, deterministic. All layers are RGBA WebP with transparent
margins; geometry is authored in normalised (0..1) coordinates so CSS can place
each layer against the existing gameplay percentage points.

Usage:
  python3 scripts/render-cove-art.py             # writes assets/art/cove-*.webp
  python3 scripts/render-cove-art.py tmp/out     # writes into an audition folder

The resulting files are registered in scripts/art-manifest.json with
"source": "manual" so scripts/generate-art.py never overwrites them.
"""
from __future__ import annotations
import math, random, sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
OUT = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "assets" / "art"
OUT.mkdir(parents=True, exist_ok=True)
S = 2  # supersample factor


def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a + 1e-9), 0, 1)
    return t * t * (3 - 2 * t)


def value_noise(w, h, cells, seed):
    rng = np.random.default_rng(seed)
    gw, gh = max(2, cells), max(2, int(cells * h / max(1, w)))
    grid = rng.random((gh, gw)).astype(np.float32)
    im = Image.fromarray((grid * 255).astype(np.uint8)).resize((w, h), Image.Resampling.BICUBIC)
    arr = np.asarray(im, dtype=np.float32) / 255.0
    return arr * 2 - 1


def fbm(w, h, seed, base=6):
    layers = [value_noise(w, h, base * (2 ** i), seed + i * 17) / (2 ** i) for i in range(4)]
    n = sum(layers)
    return n / max(1e-6, np.abs(n).max())


def hexrgb(h):
    h = h.lstrip('#')
    return np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)], dtype=np.float32) / 255.0


def lerp(a, b, t):
    return a * (1 - t) + b * t


class Layer:
    """Float RGBA compositing canvas in normalised coordinates (x right, y down)."""

    def __init__(self, w, h, ss=S):
        self.W, self.H, self.ss = w * ss, h * ss, ss
        self.w, self.h = w, h
        self.yy, self.xx = np.meshgrid(
            np.linspace(0, 1, self.H, dtype=np.float32),
            np.linspace(0, 1, self.W, dtype=np.float32),
            indexing='ij',
        )
        self.rgb = np.zeros((self.H, self.W, 3), dtype=np.float32)
        self.a = np.zeros((self.H, self.W), dtype=np.float32)

    def over(self, color, mask, alpha=1.0):
        """Composite a solid/gradient color over current pixels using mask."""
        m = np.clip(mask, 0, 1) * alpha
        color = np.asarray(color, dtype=np.float32)
        if color.ndim == 1:
            color = color[None, None, :]
        # straight-alpha over: new = color*m + old*(1-m)
        self.rgb = color * m[..., None] + self.rgb * (1 - m[..., None])
        # (we track premultiplied-ish color and separate coverage; final un-premultiply on save)
        self.a = m + self.a * (1 - m)

    def over_pil(self, im):
        """Composite a PIL RGBA image over the layer (resized to work size)."""
        if im.size != (self.W, self.H):
            im = im.resize((self.W, self.H), Image.Resampling.LANCZOS)
        arr = np.asarray(im.convert('RGBA'), dtype=np.float32) / 255.0
        rgb, al = arr[..., :3], arr[..., 3]
        self.rgb = rgb * al[..., None] + self.rgb * (1 - al[..., None])
        self.a = al + self.a * (1 - al)

    def save(self, path, quality=92):
        # un-premultiply not needed because our over() already blends color toward
        # coverage; recover straight color by dividing by alpha where alpha > 0.
        # We instead composite on black for RGB and keep alpha; to avoid dark
        # fringes, store straight color.
        a = np.clip(self.a, 0, 1)
        rgb = np.where(a[..., None] > 1e-4, self.rgb / np.maximum(a[..., None], 1e-4), 0)
        rgb = np.clip(rgb, 0, 1)
        out = np.dstack([rgb, a])
        im = Image.fromarray((out * 255 + 0.5).astype(np.uint8), 'RGBA')
        if self.ss != 1:
            im = im.resize((self.w, self.h), Image.Resampling.LANCZOS)
        im.save(path, 'WEBP', quality=quality, method=6)
        return im


def pil_size(layer):
    return (layer.W, layer.H)


def blade_poly(x0, y0, height, lean, curve, width, steps=14):
    """Tapered curved grass blade polygon in pixel coordinates."""
    left, right = [], []
    for i in range(steps + 1):
        t = i / steps
        cx = x0 + lean * t + curve * math.sin(t * math.pi * 0.85)
        cy = y0 - height * t
        w = width * ((1 - t) ** 0.85) * 0.5
        # perpendicular horizontal-ish width (blades mostly vertical)
        left.append((cx - w, cy))
        right.append((cx + w, cy))
    return left + right[::-1]


def draw_grass_layer(layer, segments, seed=1, dense=0.5):
    """Draw tapered grass blades into a PIL RGBA image at supersampled size."""
    rnd = random.Random(seed)
    im = Image.new('RGBA', pil_size(layer), (0, 0, 0, 0))
    d = ImageDraw.Draw(im, 'RGBA')
    W, H = pil_size(layer)
    palette = ['#587543', '#66824a', '#799654', '#8ba55e', '#a3b56c', '#4b6a3f', '#b7c17c']
    for x0, y0, spread in segments:
        n = max(1, int(spread * dense * 40))
        for _ in range(n):
            bx = (x0 + rnd.uniform(-spread, spread)) * W
            by = (y0 + rnd.uniform(-0.004, 0.006)) * H
            h = rnd.uniform(0.035, 0.10) * H
            lean = rnd.uniform(-0.018, 0.018) * W
            curve = rnd.uniform(-0.012, 0.012) * W
            w = rnd.uniform(0.0028, 0.0062) * W
            col = hexrgb(rnd.choice(palette))
            c = tuple(int(v * 255) for v in col) + (rnd.randint(200, 250),)
            poly = blade_poly(bx, by, h, lean, curve, w)
            d.polygon(poly, fill=c)
            # light rim on sunward side
            if rnd.random() < 0.45:
                rim = tuple(int(v * 255) for v in hexrgb(rnd.choice(['#c9cf8f', '#d9d59b', '#aebf77']))) + (150,)
                d.line([(bx + rnd.uniform(-0.006, 0.006) * W, by),
                        (bx + lean * 0.8, by - h * 0.8)], fill=rim, width=max(1, int(W * 0.0012)))
    layer.over_pil(im)


# ---------------------------------------------------------------------------
# 1. Near shore + mossy stone platform


def render_shore(path):
    W = 1600
    H = 320
    L = Layer(W, H)
    x, y = L.xx, L.yy
    n_fine = fbm(L.W, L.H, 11, base=10)
    n_broad = fbm(L.W, L.H, 29, base=3)
    n_grain = fbm(L.W, L.H, 47, base=42)
    n_mid = fbm(L.W, L.H, 61, base=18)

    def waves(x, terms, phase=0.0):
        return sum(a * np.sin(2 * math.pi * (f * x + ph + phase)) for a, f, ph in terms)

    # --- silhouette curves (band maps to field y 45%..70.5%) ---------------
    plat_cx = 0.112
    plat_w = 0.098
    plat_bump = np.exp(-((x - plat_cx) / (plat_w * 0.92)) ** 4)

    top = (0.155
           + waves(x, [(0.040, 0.85, 0.04), (0.018, 2.05, 0.31), (0.008, 4.3, 0.62)])
           + 0.018 * n_broad)
    top = top * (1 - 0.96 * plat_bump) + 0.012 * 0.96 * plat_bump

    path_top = (0.655 + waves(x, [(0.038, 1.25, 0.15), (0.016, 3.2, 0.55)])
                + 0.014 * n_broad + 0.008 * n_mid)
    path_bot = (0.878 + waves(x, [(0.022, 1.65, 0.42), (0.010, 3.8, 0.12)])
                + 0.010 * n_broad)
    shore_bot = (0.935 + waves(x, [(0.014, 2.1, 0.08), (0.008, 5.2, 0.33)])
                 + 0.008 * n_broad)

    right_occ = 1 - smoothstep(0.985, 1.0, x)

    # 0. soft reflection / water shadow below the shore ---------------------
    refl = (smoothstep(shore_bot - 0.012, shore_bot + 0.035, y)
            * (1 - smoothstep(0.955, 1.012, y)) * 0.70 * right_occ)
    streak = 0.50 + 0.50 * np.sin((y * 34 + 0.5 * np.sin(x * 17)) * 2 * math.pi)
    refl_col = lerp(hexrgb('#28544b'), hexrgb('#365d4d'), np.clip((y - 0.90) / 0.10, 0, 1)[..., None])
    L.over(refl_col, refl * (0.50 + 0.50 * streak))
    fleck = (smoothstep(shore_bot + 0.020, shore_bot + 0.032, y)
             * (1 - smoothstep(0.945, 1.0, y))
             * smoothstep(0.50, 0.88, np.sin((x * 31 + y * 63) * 2 * math.pi + n_broad * 6)) * 0.34)
    L.over(hexrgb('#e6d59b'), fleck * right_occ)

    # 1. grass body ---------------------------------------------------------
    body = (smoothstep(top - 0.004, top + 0.010, y)
            * (1 - smoothstep(shore_bot - 0.008, shore_bot + 0.004, y)) * right_occ)
    t = np.clip((y - top) / np.maximum(1e-3, (shore_bot - top)), 0, 1)
    g0, g1, g2 = hexrgb('#98aa60'), hexrgb('#748d4d'), hexrgb('#536c40')
    grad = np.where(t[..., None] < 0.40,
                    lerp(g0, g1, np.clip(t / 0.40, 0, 1)[..., None]),
                    lerp(g1, g2, np.clip((t - 0.40) / 0.60, 0, 1)[..., None]))
    # soft dappled morning light, heavier on the right and along the crown
    dapple = np.clip(n_broad * 0.75 + 0.35 + 0.30 * np.sin(x * 9 + n_fine * 2.2), -1, 1)
    col = grad * (0.84 + 0.24 * (0.5 + 0.5 * dapple)[..., None]) + (n_mid[..., None] * 0.055)
    crown = (1 - smoothstep(0.0, 0.28, t)) * 0.35
    warm = np.clip(smoothstep(0.30, 1.0, x * 0.60 + (1 - t) * 0.52) * 0.30 + crown * 0.35, 0, 0.6)
    col = col + warm[..., None] * (hexrgb('#e4d690') - col)
    # cool shadow pockets under grass clumps
    shade = smoothstep(0.05, 0.50, fbm(L.W, L.H, 83, base=6) + 0.12) * (0.45 + 0.55 * smoothstep(0.20, 0.70, t)) * 0.42
    col = col * (1 - shade[..., None]) + hexrgb('#38543a') * shade[..., None]
    sun = smoothstep(0.10, 0.55, fbm(L.W, L.H, 97, base=4) + 0.18) * (0.30 + 0.45 * smoothstep(0.25, 0.0, t)) * 0.26
    col = col + sun[..., None] * (hexrgb('#d9d58d') - col)
    L.over(np.clip(col, 0, 1), body)

    # 2. light dirt path ----------------------------------------------------
    ptop, pbot = path_top, path_bot
    path_mask = (smoothstep(ptop - 0.030, ptop + 0.030, y)
                 * (1 - smoothstep(pbot - 0.030, pbot + 0.030, y))
                 * smoothstep(0.050, 0.145, x) * right_occ)
    # shadow cast by the upper grass lip onto the path
    shoulder = (smoothstep(ptop - 0.055, ptop + 0.010, y)
                * (1 - smoothstep(ptop + 0.005, ptop + 0.080, y))
                * smoothstep(0.050, 0.145, x) * 0.42 * right_occ)
    L.over(hexrgb('#465f3b'), shoulder)
    pt = np.clip((y - ptop) / np.maximum(0.02, pbot - ptop), 0, 1)
    edge_dark = np.abs(pt - 0.50) * 2
    p0, p1, p2 = hexrgb('#ecd3a0'), hexrgb('#d9bd88'), hexrgb('#ae8f60')
    pcol = np.where(edge_dark[..., None] < 0.50,
                    lerp(p0, p1, np.clip(edge_dark / 0.50, 0, 1)[..., None]),
                    lerp(p1, p2, np.clip((edge_dark - 0.50) / 0.50, 0, 1)[..., None]))
    # soft walking ruts and warm/cool brush variation
    rut = np.exp(-((pt - (0.60 + 0.06 * np.sin(x * 17 + 0.4))) / 0.09) ** 2) * 0.10
    pcol = pcol * (1 - rut[..., None]) + hexrgb('#ad8c5c') * rut[..., None]
    pcol = pcol + n_grain[..., None] * 0.075 + n_mid[..., None] * 0.065
    pcol = pcol * (0.93 + 0.10 * smoothstep(0.15, 1.0, x)[..., None])
    L.over(np.clip(pcol, 0, 1), path_mask)

    # grass fingers creeping onto the path edges
    for side, base_y, sign in [('top', ptop, 1), ('bot', pbot, -1)]:
        for gx in np.linspace(0.18, 0.98, 13):
            gy = float(np.interp(gx * L.W, np.linspace(0, L.W - 1, L.W), base_y[0])) / L.H
            tuft = (smoothstep(0.016, 0.0, np.abs(x - gx))
                    * smoothstep(0.0, 0.022, (y - gy) * sign + 0.012)
                    * (1 - smoothstep(0.025, 0.055, (y - gy) * sign + 0.012)))
            L.over(hexrgb('#6f894c'), tuft * 0.55)

    # pebbles and small details on the path
    rnd = random.Random(7)
    peb_im = Image.new('RGBA', pil_size(L), (0, 0, 0, 0))
    pd = ImageDraw.Draw(peb_im, 'RGBA')
    PW, PH = pil_size(L)
    for cx, cy, rx, ry, shade in [(0.225, 0.892, 0.009, 0.014, '#8d876a'),
                                  (0.335, 0.902, 0.007, 0.011, '#969073'),
                                  (0.470, 0.886, 0.010, 0.016, '#837f63'),
                                  (0.600, 0.906, 0.008, 0.012, '#a39a78'),
                                  (0.725, 0.892, 0.011, 0.017, '#8a8568'),
                                  (0.845, 0.905, 0.007, 0.011, '#989274'),
                                  (0.930, 0.892, 0.008, 0.013, '#807b61')]:
        px, py = cx * PW, cy * PH
        rw, rh = rx * PW, ry * PH
        pd.ellipse((px - rw, py - rh * 0.35, px + rw, py + rh * 0.55), fill=(54, 50, 38, 130))
        pd.ellipse((px - rw * 1.08, py - rh * 0.80, px + rw * 1.08, py + rh * 0.20),
                   fill=tuple(int(v * 255) for v in hexrgb(shade)) + (238,))
        pd.ellipse((px - rw * 0.65, py - rh * 0.66, px + rw * 0.25, py - rh * 0.18),
                   fill=(218, 203, 160, 190))
    for _ in range(46):
        cx = rnd.uniform(0.17, 0.99) * PW
        cy = rnd.uniform(0.66, 0.92) * PH
        r = rnd.uniform(1.2, 3.4) * L.ss
        col = rnd.choice(['#9b9374', '#bdb188', '#7f7a60', '#c7b88c'])
        pd.ellipse((cx - r, cy - r * 0.55, cx + r, cy + r * 0.55),
                   fill=tuple(int(v * 255) for v in hexrgb(col)) + (170,))
    L.over_pil(peb_im)

    # 3. lower wet bank and stones -----------------------------------------
    wet_mask = (smoothstep(pbot - 0.020, pbot + 0.012, y)
                * (1 - smoothstep(shore_bot - 0.010, shore_bot + 0.004, y))
                * smoothstep(0.02, 0.06, x) * right_occ)
    wt = np.clip((y - pbot) / np.maximum(0.01, shore_bot - pbot), 0, 1)
    w0, w1 = hexrgb('#666342'), hexrgb('#454735')
    wcol = lerp(w0, w1, wt[..., None]) + n_grain[..., None] * 0.08
    moss = smoothstep(0.12, 0.42, fbm(L.W, L.H, 71, base=8)) * wet_mask * 0.60
    wcol = wcol * (1 - moss[..., None]) + hexrgb('#5d7845') * moss[..., None]
    L.over(np.clip(wcol, 0, 1), wet_mask)
    # wet dark line just above the waterline
    wetline = np.exp(-((y - (shore_bot - 0.014)) / 0.018) ** 2) * 0.38 * right_occ
    L.over(hexrgb('#2d4a3f'), wetline)

    stone_im = Image.new('RGBA', pil_size(L), (0, 0, 0, 0))
    sd = ImageDraw.Draw(stone_im, 'RGBA')
    stones = [(0.225, 0.922, 0.014, 0.020), (0.335, 0.928, 0.011, 0.017),
              (0.445, 0.918, 0.015, 0.022), (0.560, 0.931, 0.010, 0.015),
              (0.655, 0.920, 0.014, 0.021), (0.760, 0.932, 0.009, 0.014),
              (0.855, 0.922, 0.014, 0.021), (0.945, 0.930, 0.010, 0.016)]
    for i, (cx, cy, rx, ry) in enumerate(stones):
        px, py = cx * PW, cy * PH
        rw, rh = rx * PW, ry * PH
        sd.ellipse((px - rw, py - rh * 0.20, px + rw, py + rh * 0.72), fill=(30, 42, 34, 95))
        poly = []
        for k in range(14):
            a = 2 * math.pi * k / 14
            wob = 0.84 + 0.18 * math.sin(a * 3 + i * 1.7)
            poly.append((px + math.cos(a) * rw * wob, py + math.sin(a) * rh * wob * 0.82))
        sd.polygon(poly, fill=tuple(int(v * 255) for v in hexrgb('#787b68')) + (250,))
        cap = []
        for k in range(12):
            a = math.pi + math.pi * k / 11
            wob = 0.76 + 0.13 * math.sin(a * 3 + i)
            cap.append((px + math.cos(a) * rw * wob, py - rh * 0.06 + math.sin(a) * rh * wob * 0.58))
        sd.polygon(cap, fill=tuple(int(v * 255) for v in hexrgb('#aaa988')) + (225,))
        sd.ellipse((px - rw * 0.48, py - rh * 0.46, px - rw * 0.04, py - rh * 0.18),
                   fill=(216, 208, 172, 165))
    L.over_pil(stone_im)

    # pale broken water line along the bank foot
    line = np.exp(-((y - shore_bot) / 0.011) ** 2) * 0.36 * right_occ
    L.over(hexrgb('#d6d6a2'), line * (0.45 + 0.55 * (0.5 + 0.5 * np.sin(x * 44 + 1.3))))

    # 4. low mossy stone platform under Frog (x centre 11.2%) ---------------
    cx = plat_cx
    # soft contact shadow cast on the grass below the rock
    sh = (np.exp(-((x - (cx + 0.010)) / 0.112) ** 2)
          * np.exp(-((y - 0.455) / 0.055) ** 2) * 0.55)
    L.over(hexrgb('#243d31'), sh * np.clip(body + 0.35, 0, 1))

    plat_im = Image.new('RGBA', pil_size(L), (0, 0, 0, 0))
    pd = ImageDraw.Draw(plat_im, 'RGBA')
    PW, PH = pil_size(L)

    def NX(v):
        return v * PW

    def NY(v):
        return v * PH

    def poly(points, color, alpha=255):
        pd.polygon([(NX(a), NY(b)) for a, b in points],
                   fill=tuple(int(v * 255) for v in hexrgb(color)) + (alpha,))

    # mossy stepping stones connecting the platform down toward the boardwalk
    for i, (sx, sy, rx, ry) in enumerate([(0.064, 0.470, 0.022, 0.026),
                                          (0.058, 0.565, 0.024, 0.028),
                                          (0.072, 0.670, 0.026, 0.030),
                                          (0.090, 0.780, 0.029, 0.032)]):
        px, py = NX(sx), NY(sy)
        rw, rh = rx * PW, ry * PH
        # soft shadow under each stone
        pd.ellipse((px - rw * 1.05, py - rh * 0.10, px + rw * 1.15, py + rh * 0.85),
                   fill=(27, 45, 35, 95))
        # stone body
        body_pts = [(px - rw * 0.95, py + rh * 0.25), (px - rw * 0.80, py - rh * 0.45),
                    (px - rw * 0.15, py - rh * 0.72), (px + rw * 0.62, py - rh * 0.48),
                    (px + rw * 0.98, py + rh * 0.05), (px + rw * 0.78, py + rh * 0.55),
                    (px + rw * 0.02, py + rh * 0.62), (px - rw * 0.55, py + rh * 0.55)]
        pd.polygon(body_pts, fill=tuple(int(v * 255) for v in hexrgb('#737767')) + (250,))
        # lit top face
        top_pts = [(px - rw * 0.78, py - rh * 0.35), (px - rw * 0.15, py - rh * 0.68),
                   (px + rw * 0.58, py - rh * 0.45), (px + rw * 0.82, py - rh * 0.05),
                   (px + rw * 0.20, py - rh * 0.12), (px - rw * 0.40, py - rh * 0.02)]
        pd.polygon(top_pts, fill=tuple(int(v * 255) for v in hexrgb('#b1ae8d')) + (240,))
        # moss patch on the back edge
        moss_pts = [(px - rw * 0.60, py - rh * 0.42), (px - rw * 0.10, py - rh * 0.66),
                    (px + rw * 0.42, py - rh * 0.46), (px + rw * 0.16, py - rh * 0.24),
                    (px - rw * 0.36, py - rh * 0.22)]
        pd.polygon(moss_pts, fill=tuple(int(v * 255) for v in hexrgb('#6f8a4b')) + (215,))
        pd.ellipse((px - rw * 0.24, py - rh * 0.46, px + rw * 0.08, py - rh * 0.28),
                   fill=(158, 176, 108, 190))

    # low boulder silhouette: flatter top, short front face
    poly([(0.026, 0.415), (0.030, 0.300), (0.046, 0.205), (0.068, 0.118),
          (0.094, 0.053), (0.116, 0.034), (0.144, 0.056), (0.170, 0.132),
          (0.188, 0.238), (0.200, 0.342), (0.199, 0.425), (0.166, 0.448),
          (0.120, 0.432), (0.076, 0.458), (0.042, 0.442)], '#565c52')
    # darker damp underside
    poly([(0.028, 0.388), (0.199, 0.388), (0.199, 0.425), (0.166, 0.448),
          (0.120, 0.432), (0.076, 0.458), (0.042, 0.442), (0.026, 0.415)], '#3b433c')
    # mid-tone front face
    poly([(0.046, 0.330), (0.058, 0.215), (0.078, 0.125), (0.112, 0.072),
          (0.144, 0.094), (0.168, 0.160), (0.184, 0.262), (0.186, 0.368),
          (0.156, 0.392), (0.112, 0.378), (0.068, 0.398), (0.048, 0.372)], '#7f8472')
    # cool shadow facet on the left
    poly([(0.046, 0.330), (0.058, 0.215), (0.078, 0.125), (0.096, 0.115),
          (0.090, 0.215), (0.082, 0.335), (0.094, 0.392), (0.068, 0.398),
          (0.048, 0.372)], '#666c60', 235)
    # warm lit facet on the right
    poly([(0.112, 0.082), (0.144, 0.096), (0.168, 0.162), (0.183, 0.262),
          (0.180, 0.342), (0.154, 0.310), (0.136, 0.220), (0.112, 0.180)], '#a7a68b', 240)
    # broad mossy top surface
    poly([(0.050, 0.170), (0.060, 0.088), (0.094, 0.034), (0.120, 0.022),
          (0.150, 0.050), (0.174, 0.120), (0.178, 0.180), (0.150, 0.208),
          (0.112, 0.202), (0.078, 0.198)], '#aead8b', 255)
    # sun-warmed crown of the stone
    poly([(0.074, 0.132), (0.090, 0.060), (0.112, 0.036), (0.142, 0.060),
          (0.156, 0.118), (0.132, 0.156), (0.096, 0.154)], '#cfc7a0', 230)

    # moss carpet and hanging lobes over the rock
    poly([(0.034, 0.210), (0.046, 0.128), (0.072, 0.075), (0.100, 0.038),
          (0.128, 0.022), (0.158, 0.058), (0.180, 0.126), (0.182, 0.190),
          (0.162, 0.214), (0.144, 0.168), (0.120, 0.188), (0.098, 0.152),
          (0.078, 0.212), (0.058, 0.236)], '#7d9751')
    poly([(0.042, 0.345), (0.056, 0.238), (0.078, 0.206), (0.096, 0.264),
          (0.088, 0.352), (0.070, 0.388), (0.052, 0.374)], '#6c8648')
    poly([(0.164, 0.252), (0.184, 0.336), (0.186, 0.388), (0.168, 0.366),
          (0.160, 0.300)], '#5c7744')

    # moss highlights (small irregular dabs, not flat spots)
    for nx, ny, rr, col in [(0.078, 0.120, 0.010, '#9fb468'), (0.102, 0.062, 0.012, '#b4c378'),
                            (0.130, 0.048, 0.009, '#a8bb70'), (0.152, 0.096, 0.010, '#93aa60'),
                            (0.064, 0.278, 0.008, '#879f58'), (0.172, 0.286, 0.007, '#7a9552'),
                            (0.120, 0.148, 0.008, '#8ea65c')]:
        px, py = NX(nx), NY(ny)
        rr_px = rr * PW
        pd.ellipse((px - rr_px, py - rr_px * 0.5, px + rr_px, py + rr_px * 0.5),
                   fill=tuple(int(v * 255) for v in hexrgb(col)) + (155,))

    # stone cracks, strata and lichen speckle
    for pts, col, wd in [
        ([(0.094, 0.175), (0.102, 0.242), (0.093, 0.300), (0.104, 0.360)], '#535a50', 2.3),
        ([(0.146, 0.196), (0.152, 0.262), (0.146, 0.318), (0.151, 0.362)], '#535a50', 1.9),
        ([(0.064, 0.312), (0.084, 0.340), (0.104, 0.344)], '#61675a', 1.6),
        ([(0.126, 0.205), (0.138, 0.232), (0.156, 0.238)], '#61675a', 1.5),
    ]:
        pd.line([(NX(a), NY(b)) for a, b in pts],
                fill=tuple(int(v * 255) for v in hexrgb(col)) + (195,),
                width=max(1, int(wd * L.ss)), joint='curve')
    for nx, ny, rr, col in [(0.118, 0.268, 0.012, '#bdb98a'), (0.128, 0.296, 0.007, '#aeab7e'),
                            (0.070, 0.318, 0.009, '#b4b185'), (0.164, 0.318, 0.008, '#a19e78'),
                            (0.146, 0.248, 0.006, '#c1bc8f')]:
        px, py = NX(nx), NY(ny)
        rw, rh = rr * PW, rr * PW * 0.5
        pd.ellipse((px - rw, py - rh, px + rw, py + rh),
                   fill=tuple(int(v * 255) for v in hexrgb(col)) + (145,))
    for _ in range(26):
        lx = rnd.uniform(0.060, 0.180)
        ly = rnd.uniform(0.190, 0.380)
        px, py = NX(lx), NY(ly)
        rr = rnd.uniform(0.0018, 0.0038) * PW
        col = rnd.choice(['#c5c192', '#b5b286', '#d0c99b', '#9c9a76'])
        pd.ellipse((px - rr, py - rr * 0.6, px + rr, py + rr * 0.6),
                   fill=tuple(int(v * 255) for v in hexrgb(col)) + (120,))

    # ferns / grass tufts tucked around the platform and steps
    for bx, by, bh, lean, col in [(0.024, 0.430, 0.10, -0.02, '#5d7c45'),
                                  (0.044, 0.398, 0.11, 0.012, '#74924f'),
                                  (0.194, 0.420, 0.10, 0.022, '#86a15a'),
                                  (0.206, 0.398, 0.08, 0.016, '#5e7c45'),
                                  (0.164, 0.360, 0.065, -0.01, '#9bb466'),
                                  (0.070, 0.230, 0.06, 0.012, '#829c52'),
                                  (0.150, 0.180, 0.055, -0.012, '#91a95b'),
                                  (0.102, 0.520, 0.07, 0.012, '#7e9952'),
                                  (0.060, 0.645, 0.07, -0.014, '#88a356')]:
        pd.polygon(blade_poly(bx * PW, by * PH, bh * PH, lean * PW, 0.020 * PW, 0.013 * PW),
                   fill=tuple(int(v * 255) for v in hexrgb(col)) + (230,))
    L.over_pil(plat_im)

    # painterly grain over the platform so it sits in the same medium
    pmask = (smoothstep(0.020, 0.050, x) * (1 - smoothstep(0.196, 0.216, x))
             * smoothstep(0.020, 0.070, y) * (1 - smoothstep(0.450, 0.500, y)))
    tex = 0.5 + 0.5 * n_grain
    L.over(hexrgb('#1d2c22'), pmask * (1 - tex) * 0.15)
    L.over(hexrgb('#efe3b0'), pmask * (0.5 + 0.5 * n_mid) * 0.06)

    # 5. grass blades along the silhouette and path edges -------------------
    xs = np.linspace(0, 1, L.W)
    top_row = top[0]
    segs = []
    for gx in np.linspace(0.012, 0.992, 30):
        if 0.075 < gx < 0.175:
            continue
        gy = float(np.interp(gx * (L.W - 1), np.arange(L.W), top_row))
        segs.append((gx, gy / L.H + 0.004, 0.013))
    draw_grass_layer(L, segs, seed=5, dense=0.85)
    # taller reed blades at the back left/right edges for a framed bank
    for gx in (0.015, 0.045, 0.205, 0.36, 0.52, 0.68, 0.82, 0.95):
        gy = float(np.interp(gx * (L.W - 1), np.arange(L.W), top_row)) / L.H
        segs = [(gx, gy + 0.018, 0.012)]
        draw_grass_layer(L, segs, seed=int(gx * 1000), dense=1.15)
    edge_segs = [(gx, float(np.interp(gx * (L.W - 1), np.arange(L.W), path_top[0])) / L.H + 0.018, 0.009)
                 for gx in (0.20, 0.31, 0.45, 0.57, 0.72, 0.86, 0.96)]
    edge_segs += [(gx, float(np.interp(gx * (L.W - 1), np.arange(L.W), path_bot[0])) / L.H - 0.012, 0.008)
                  for gx in (0.24, 0.39, 0.53, 0.66, 0.80, 0.93)]
    draw_grass_layer(L, edge_segs, seed=9, dense=0.55)

    # small mossy stones dotted through the upper grass
    gr_im = Image.new('RGBA', pil_size(L), (0, 0, 0, 0))
    gd = ImageDraw.Draw(gr_im, 'RGBA')
    gw, gh = PW, PH
    for i, (gx, gy, rr) in enumerate([(0.26, 0.34, 0.010), (0.40, 0.28, 0.008), (0.56, 0.35, 0.011),
                                      (0.70, 0.27, 0.008), (0.81, 0.33, 0.010), (0.93, 0.30, 0.009),
                                      (0.33, 0.44, 0.007), (0.63, 0.45, 0.008)]):
        px, py = gx * gw, gy * gh
        rx, ry = rr * gw, rr * gw * 0.55
        gd.ellipse((px - rx * 1.05, py + ry * 0.15, px + rx * 1.25, py + ry * 1.15), fill=(26, 44, 32, 95))
        gd.ellipse((px - rx, py - ry, px + rx, py + ry), fill=tuple(int(v * 255) for v in hexrgb('#8b8f7b')) + (235,))
        gd.ellipse((px - rx * 0.85, py - ry * 0.85, px + rx * 0.65, py + ry * 0.05),
                   fill=(184, 181, 148, 195))
        gd.ellipse((px - rx * 0.55, py - ry * 0.65, px - rx * 0.05, py - ry * 0.15),
                   fill=(147, 170, 100, 175))
    L.over_pil(gr_im)

    # low grass tufts scattered across the upper bank for handmade texture
    tuft_segs = []
    rnd_t = random.Random(31)
    for _ in range(96):
        gx = rnd_t.uniform(0.19, 0.98)
        if 0.07 < gx < 0.20:
            continue
        top_y = float(np.interp(gx * (L.W - 1), np.arange(L.W), top_row)) / L.H
        pt_y = float(np.interp(gx * (L.W - 1), np.arange(L.W), path_top[0])) / L.H
        if pt_y - top_y < 0.08:
            continue
        gy = top_y + rnd_t.uniform(0.08, 0.70) * (pt_y - top_y)
        tuft_segs.append((gx, gy, rnd_t.uniform(0.007, 0.013)))
    draw_grass_layer(L, tuft_segs, seed=37, dense=0.50)
    # a few taller clump colonies breaking up the green
    clumps = [(gx, float(np.interp(gx * (L.W - 1), np.arange(L.W), top_row)) / L.H + 0.10,
               rnd_t.uniform(0.018, 0.028)) for gx in (0.235, 0.35, 0.49, 0.60, 0.74, 0.87, 0.965)]
    draw_grass_layer(L, clumps, seed=43, dense=0.80)

    # tiny warm wildflowers tucked along the crown
    fl_im = Image.new('RGBA', pil_size(L), (0, 0, 0, 0))
    fd = ImageDraw.Draw(fl_im, 'RGBA')
    rndf = random.Random(19)
    for gx in np.linspace(0.18, 0.98, 15):
        if rndf.random() < 0.35:
            continue
        gy = float(np.interp(gx * (L.W - 1), np.arange(L.W), top_row)) / L.H + rndf.uniform(0.02, 0.07)
        px, py = gx * PW, gy * PH
        rr = rndf.uniform(0.0035, 0.0060) * PW
        col = rndf.choice(['#f5edcb', '#f1dfa2', '#f7e8c2'])
        for k in range(5):
            a = 2 * math.pi * k / 5
            fd.ellipse((px + math.cos(a) * rr - rr * 0.55, py + math.sin(a) * rr * 0.7 - rr * 0.55,
                        px + math.cos(a) * rr + rr * 0.55, py + math.sin(a) * rr * 0.7 + rr * 0.55),
                       fill=tuple(int(v * 255) for v in hexrgb(col)) + (235,))
        fd.ellipse((px - rr * 0.35, py - rr * 0.35, px + rr * 0.35, py + rr * 0.35),
                   fill=(210, 168, 86, 235))
    L.over_pil(fl_im)

    im = L.save(path, quality=92)
    return im


# ---------------------------------------------------------------------------
# 2. Short weathered boardwalk


def render_boardwalk(path):
    W = 900
    H = 300
    L = Layer(W, H)
    x, y = L.xx, L.yy
    grain = fbm(L.W, L.H, 13, base=22)
    broad = fbm(L.W, L.H, 31, base=4)
    rnd = random.Random(23)

    im = Image.new('RGBA', pil_size(L), (0, 0, 0, 0))
    d = ImageDraw.Draw(im, 'RGBA')
    PW, PH = pil_size(L)

    def P(nx, ny):
        return (nx * PW, ny * PH)

    # Under-deck shadow / water shadow below the structure
    sh = (smoothstep(0.50, 0.70, y) * (1 - smoothstep(0.90, 1.0, y))
          * smoothstep(0.02, 0.12, x) * (1 - smoothstep(0.90, 0.99, x))
          * (0.5 + 2.2 * np.exp(-((y - 0.86) / 0.10) ** 2) * 0.35))
    L.over(hexrgb('#21483f'), sh * 0.55)
    # soft reflection streaks in water
    for i in range(7):
        yy = 0.78 + i * 0.033
        x0 = 0.08 + 0.09 * (i % 3)
        x1 = 0.90 - 0.08 * ((i + 1) % 3)
        rr = (smoothstep(yy - 0.012, yy, y) * (1 - smoothstep(yy, yy + 0.014, y))
              * smoothstep(x0, x0 + 0.08, x) * (1 - smoothstep(x1 - 0.08, x1, x)))
        L.over(hexrgb('#183f39'), rr * 0.35)

    # posts (two short piles descending into water)
    for px, pw, tilt in [(0.155, 0.052, -0.006), (0.795, 0.050, 0.007)]:
        top = 0.40
        bot = 0.96
        post = [P(px - pw / 2 + tilt, top), P(px + pw / 2 + tilt, top),
                P(px + pw / 2 * 0.92, bot), P(px - pw / 2 * 0.92, bot)]
        d.polygon(post, fill=tuple(int(v * 255) for v in hexrgb('#69503a')) + (255,))
        # lit right edge
        d.polygon([P(px + pw * 0.18 + tilt, top), P(px + pw / 2 + tilt, top),
                   P(px + pw * 0.43, bot), P(px + pw * 0.22, bot)],
                  fill=tuple(int(v * 255) for v in hexrgb('#9c7750')) + (220,))
        # wet darkening toward the water
        d.polygon([P(px - pw * 0.46, 0.80), P(px + pw * 0.46, 0.80),
                   P(px + pw * 0.42, bot), P(px - pw * 0.42, bot)],
                  fill=(30, 54, 46, 150))
        # iron nail / band
        d.rectangle([P(px - pw * 0.48, 0.47 + 0.005), P(px + pw * 0.48, 0.50 + 0.005)],
                    fill=(74, 63, 48, 210))

    # cross brace
    d.polygon([P(0.18, 0.60), P(0.84, 0.56), P(0.84, 0.62), P(0.18, 0.67)],
              fill=tuple(int(v * 255) for v in hexrgb('#6c5139')) + (235,))

    # deck planks: four uneven boards in mild perspective
    planks = [
        (0.015, 0.235, 0.140, 0.56, 0.39, '#be9161'),
        (0.240, 0.500, 0.125, 0.49, 0.355, '#b6895a'),
        (0.505, 0.760, 0.130, 0.47, 0.34, '#c39868'),
        (0.765, 1.000, 0.118, 0.46, 0.335, '#ae8256'),
    ]
    for i, (x0, x1, ytop, ybot, yfront, colhex) in enumerate(planks):
        # ends slightly skewed / chipped
        sk = rnd.uniform(-0.008, 0.008)
        top_poly = [P(x0, ytop + sk), P(x1, ytop - sk * 0.6), P(x1, yfront - sk * 0.6), P(x0, yfront + sk)]
        d.polygon(top_poly, fill=tuple(int(v * 255) for v in hexrgb(colhex)) + (255,))
        # dark gap on the right edge of the plank
        d.line([P(x1, ytop - sk * 0.6), P(x1, yfront - sk * 0.6)],
               fill=(47, 36, 27, 230), width=max(2, int(0.010 * PW)))
        # sunlit worn strip along the middle of the deck
        high = [P(x0 + 0.012, ytop + 0.035 + sk), P(x1 - 0.012, ytop + 0.035 - sk * 0.6),
                P(x1 - 0.012, ytop + 0.075 - sk * 0.6), P(x0 + 0.012, ytop + 0.075 + sk)]
        d.polygon(high, fill=(232, 202, 150, 105))
        # front face of the plank
        front = [P(x0, yfront + sk), P(x1, yfront - sk * 0.6),
                 P(x1 - 0.004, ybot - sk * 0.4), P(x0 + 0.004, ybot + sk)]
        d.polygon(front, fill=tuple(int(v * 255) for v in hexrgb('#77563c')) + (255,))
        # shadow under the front lip
        d.line([P(x0 + 0.004, ybot + sk), P(x1 - 0.004, ybot - sk * 0.4)],
               fill=(38, 29, 22, 225), width=max(2, int(0.012 * PW)))
        # nails
        for nx in (x0 + 0.035, x1 - 0.030):
            d.ellipse([P(nx - 0.007, ytop + 0.062 + sk), P(nx + 0.007, ytop + 0.088 + sk)],
                      fill=(61, 52, 42, 220))
            d.ellipse([P(nx - 0.004, ytop + 0.064 + sk), P(nx + 0.002, ytop + 0.073 + sk)],
                      fill=(146, 126, 98, 180))
        # wood grain lines
        for k in range(5):
            gy = rnd.uniform(ytop + 0.045, yfront - 0.02)
            d.line([P(x0 + 0.02, gy + sk), P(x1 - 0.02, gy + rnd.uniform(-0.01, 0.01) - sk * 0.6)],
                   fill=(86, 58, 38, rnd.randint(45, 90)), width=max(1, int(0.005 * PW)))

    # broken notch / splinter on the far right end of the last plank
    d.polygon([P(0.955, 0.205), P(1.0, 0.22), P(1.0, 0.275), P(0.972, 0.262)],
              fill=(0, 0, 0, 0))
    # moss on the left edge & between boards
    for nx, ny, rx, ry, col in [(0.035, 0.30, 0.030, 0.045, '#75904f'),
                                (0.045, 0.62, 0.022, 0.030, '#5d7946'),
                                (0.262, 0.41, 0.016, 0.022, '#68854b'),
                                (0.518, 0.40, 0.014, 0.020, '#7b9553'),
                                (0.905, 0.57, 0.020, 0.028, '#5f7c46')]:
        d.ellipse([P(nx - rx, ny - ry), P(nx + rx, ny + ry)],
                  fill=tuple(int(v * 255) for v in hexrgb(col)) + (190,))

    # grass tufts at the left edge and behind the far edge
    for bx, by, bh, lean, col in [(0.022, 0.30, 0.15, -0.04, '#5d7c45'),
                                  (0.045, 0.28, 0.10, 0.02, '#87a25a'),
                                  (0.985, 0.40, 0.13, 0.03, '#71904e'),
                                  (0.60, 0.30, 0.06, 0.01, '#9cb667')]:
        d.polygon(blade_poly(bx * PW, by * PH, bh * PH, lean * PW, 0.015 * PW, 0.018 * PW),
                  fill=tuple(int(v * 255) for v in hexrgb(col)) + (240,))

    # waterline ripples at the pile bases
    for yy, x0, x1, col in [(0.91, 0.07, 0.24, '#e7dfb0'), (0.94, 0.10, 0.21, '#2a5148'),
                            (0.92, 0.71, 0.88, '#e7dfb0'), (0.955, 0.74, 0.86, '#2a5148')]:
        d.line([P(x0, yy), P(x1, yy)], fill=tuple(int(v * 255) for v in hexrgb(col)) + (150,),
               width=max(2, int(0.008 * PW)))

    # cap fade to transparent at the bottom for immersion
    arr = np.asarray(im, dtype=np.float32) / 255.0
    fade = 1 - smoothstep(0.955, 1.0, y)
    arr[..., 3] *= fade
    im = Image.fromarray((arr * 255 + 0.5).astype(np.uint8), 'RGBA')
    L.over_pil(im)

    # painterly grain modulation over existing pixels
    L.over(hexrgb('#2b1e16'), L.a * (1 - (0.5 + 0.5 * grain)) * 0.16)
    # warm light wash from above
    light = (smoothstep(0.1, 0.55, y) * (1 - smoothstep(0.5, 0.75, y))
             * smoothstep(0.15, 0.9, x + 0.2) * 0.16 * L.a)
    L.over(hexrgb('#f0d9a8'), light)

    return L.save(path, quality=92)


# ---------------------------------------------------------------------------
# 3. Reed cluster / nest (back layer + front lip crop)


def render_reeds(path):
    """Back reed cluster + nest, and a separate front grass/lip layer."""
    W = 512
    H = 440
    rnd = random.Random(41)

    def coords(L):
        PW, PH = pil_size(L)
        return PW, PH

    # ---- back layer: flanking reeds/cattails and the bowl behind the find --
    back = Layer(W, H)
    grain = fbm(back.W, back.H, 19, base=16)
    im = Image.new('RGBA', pil_size(back), (0, 0, 0, 0))
    d = ImageDraw.Draw(im, 'RGBA')
    PW, PH = coords(back)

    def P(nx, ny):
        return (nx * PW, ny * PH)

    def colhex(h, a=255):
        return tuple(int(v * 255) for v in hexrgb(h)) + (a,)

    # tall reeds & cattails on the two flanks
    stalks = [
        (0.155, 0.86, 0.050, 0.08, -0.022, 0.020, '#5d7a46', True),
        (0.220, 0.89, 0.105, 0.07, -0.012, 0.018, '#6d8a4d', True),
        (0.290, 0.90, 0.215, 0.06, -0.008, 0.016, '#7d9955', False),
        (0.845, 0.86, 0.055, 0.84, 0.022, 0.020, '#5d7a46', True),
        (0.780, 0.89, 0.110, 0.83, 0.012, 0.018, '#6d8a4d', True),
        (0.710, 0.90, 0.230, 0.84, 0.008, 0.016, '#7d9955', False),
        (0.100, 0.90, 0.300, 0.07, -0.020, 0.014, '#4f6d41', False),
        (0.900, 0.90, 0.310, 0.92, 0.020, 0.014, '#4f6d41', False),
        (0.065, 0.92, 0.400, 0.045, -0.030, 0.013, '#466439', False),
        (0.935, 0.92, 0.410, 0.950, 0.030, 0.013, '#466439', False),
    ]
    for bx, by, ty, tx, curve, wd, col, head in stalks:
        steps = 18
        left, right = [], []
        for i in range(steps + 1):
            t = i / steps
            cx = lerp(bx, tx, t ** 1.15) + curve * math.sin(t * math.pi)
            cy = lerp(by, ty, t)
            w = wd * (1 - 0.55 * t) * 0.5
            left.append(P(cx - w, cy))
            right.append(P(cx + w, cy))
        d.polygon(left + right[::-1], fill=colhex(col, 250))
        d.line([P(lerp(bx, tx, i / 12) + curve * math.sin(i / 12 * math.pi),
                   lerp(by, ty, i / 12)) for i in range(13)],
               fill=(40, 62, 40, 120), width=max(1, int(0.0048 * PW)))
        if not head:
            lx = lerp(bx, tx, 0.55) + curve * math.sin(0.55 * math.pi)
            ly = lerp(by, ty, 0.55)
            lp = blade_poly(lx * PW, ly * PH, 0.165 * PH,
                            (tx - bx) * 0.85 * PW, 0.05 * PW, 0.016 * PW)
            d.polygon(lp, fill=colhex('#8aa65c', 235))
        if head:
            hx = lerp(bx, tx, 0.80) + curve * math.sin(0.80 * math.pi)
            hy = lerp(by, ty, 0.80)
            rw, rh = 0.029 * PW, 0.084 * PH
            d.rounded_rectangle([hx * PW - rw, hy * PH - rh, hx * PW + rw, hy * PH + rh * 0.4],
                                radius=rw * 0.75, fill=colhex('#7a5036', 250))
            d.rounded_rectangle([hx * PW - rw * 0.55, hy * PH - rh * 0.84,
                                 hx * PW + rw * 0.10, hy * PH - rh * 0.16],
                                radius=rw * 0.45, fill=(176, 126, 82, 190))

    # rounded woven nest bowl behind the find (bowl silhouette via many-point ellipse)
    bowl_pts = []
    for k in range(36):
        a = 2 * math.pi * k / 36
        wob = 1 + 0.035 * math.sin(a * 3 + 0.6)
        bx = 0.50 + math.cos(a) * 0.42 * wob
        by = 0.805 + math.sin(a) * 0.195 * wob
        bowl_pts.append(P(bx, by))
    d.polygon(bowl_pts, fill=colhex('#4a6840', 250))
    # warm upper rim catching morning light
    d.line([P(0.12, 0.790), P(0.20, 0.725), P(0.31, 0.688), P(0.42, 0.705),
            P(0.50, 0.715), P(0.58, 0.705), P(0.69, 0.688), P(0.80, 0.725),
            P(0.88, 0.790)],
           fill=colhex('#90a85e', 225), width=max(2, int(0.020 * PW)), joint='curve')
    d.line([P(0.16, 0.812), P(0.25, 0.755), P(0.36, 0.728), P(0.50, 0.742),
            P(0.64, 0.728), P(0.75, 0.755), P(0.84, 0.812)],
           fill=colhex('#b2b06e', 150), width=max(2, int(0.008 * PW)), joint='curve')
    # soft inner hollow shading where the item rests (stacked translucent ellipses)
    for i in range(7):
        t = i / 6
        rx = lerp(0.27, 0.16, t)
        ry = lerp(0.105, 0.065, t)
        cx0, cy0 = 0.50, 0.805
        d.ellipse([P(cx0 - rx, cy0 - ry), P(cx0 + rx, cy0 + ry)],
                  fill=(30, 50, 38, int(32 + 18 * t)))
    # woven strands sweeping across the visible bowl
    for i in range(18):
        t = i / 17
        x0 = lerp(0.09, 0.88, t)
        x1 = x0 + rnd.uniform(-0.05, 0.05)
        y0 = 0.86 + 0.04 * math.sin(t * math.pi) + rnd.uniform(-0.012, 0.012)
        y1 = y0 + rnd.uniform(-0.03, 0.02)
        col = rnd.choice(['#7f9655', '#94a864', '#b0a466', '#66824b', '#c0b273', '#587543'])
        d.line([P(x0, y0), P((x0 + x1) / 2, y0 - 0.028), P(x1, y1)],
               fill=colhex(col, rnd.randint(175, 225)),
               width=max(2, int(rnd.uniform(0.011, 0.022) * PW)), joint='curve')
    # tall blades leaning out from the bowl
    for bx, bh, lean, col in [(0.085, 0.42, -0.09, '#557442'), (0.135, 0.34, -0.06, '#6f8c50'),
                              (0.915, 0.44, 0.09, '#557442'), (0.865, 0.33, 0.05, '#7e9a56'),
                              (0.34, 0.22, -0.055, '#8ba65d'), (0.66, 0.22, 0.05, '#8ba65d'),
                              (0.26, 0.16, -0.04, '#a2b56a'), (0.74, 0.16, 0.04, '#a2b56a')]:
        poly = blade_poly(bx * PW, 0.94 * PH, bh * PH, lean * PW, 0.035 * PW, 0.021 * PW)
        d.polygon(poly, fill=colhex(col, 240))

    back.over_pil(im)
    back.over(hexrgb('#1d2f22'), back.a * (1 - (0.5 + 0.5 * grain)) * 0.10)
    back_im = back.save(path, quality=92)

    # ---- front layer: low woven lip + grass tips masking only the bottom edge
    front = Layer(W, H)
    rnd2 = random.Random(73)
    grain2 = fbm(front.W, front.H, 23, base=18)
    fim = Image.new('RGBA', pil_size(front), (0, 0, 0, 0))
    fd = ImageDraw.Draw(fim, 'RGBA')
    PW, PH = pil_size(front)

    def Q(nx, ny):
        return (nx * PW, ny * PH)

    def fcol(h, a=255):
        return tuple(int(v * 255) for v in hexrgb(h)) + (a,)

    # organic lip silhouette: wavy top around y=.865, bottom spilling to 1.0
    lip_top = []
    for i in range(25):
        t = i / 24
        x0 = lerp(0.045, 0.955, t)
        yt = 0.868 + 0.016 * math.cos(t * math.pi * 4.2) - 0.014 * math.sin(t * math.pi)
        lip_top.append(Q(x0, yt))
    lip_bot = [Q(0.955, 1.0), Q(0.045, 1.0)]
    fd.polygon(lip_top + lip_bot, fill=fcol('#547242', 250))
    # shaded lower part of the lip
    fd.polygon([Q(0.045, 0.930), Q(0.50, 0.955), Q(0.955, 0.930), Q(0.955, 1.0), Q(0.045, 1.0)],
               fill=(58, 82, 52, 170))
    # highlight along the lip crest
    fd.line([Q(0.06, 0.875), Q(0.18, 0.862), Q(0.30, 0.874), Q(0.42, 0.884),
             Q(0.50, 0.888), Q(0.58, 0.884), Q(0.70, 0.874), Q(0.82, 0.862),
             Q(0.94, 0.875)],
            fill=fcol('#a7b86d', 230), width=max(2, int(0.016 * PW)), joint='curve')
    # woven strands on the visible front lip
    for i in range(14):
        t = i / 13
        x0 = lerp(0.075, 0.88, t)
        y0 = 0.925 + 0.012 * math.sin(t * math.pi * 3)
        x1 = x0 + rnd2.uniform(0.045, 0.085)
        y1 = y0 + rnd2.uniform(-0.022, 0.016)
        col = rnd2.choice(['#7f9655', '#93a861', '#b6aa6b', '#64804a', '#c3b476'])
        fd.line([Q(x0, y0), Q((x0 + x1) / 2, y0 - 0.018), Q(x1, y1)],
                fill=fcol(col, rnd2.randint(175, 225)),
                width=max(2, int(rnd2.uniform(0.010, 0.020) * PW)), joint='curve')

    # grass blades rising from the lip: shorter in the centre, taller at the flanks
    for i in range(34):
        t = i / 33
        bx = lerp(0.055, 0.945, t) + rnd2.uniform(-0.012, 0.012)
        centre = 1 - abs(t - 0.5) * 2
        base_h = lerp(0.17, 0.085, centre)
        bh = base_h * rnd2.uniform(0.72, 1.18)
        lean = (t - 0.5) * 0.045 + rnd2.uniform(-0.022, 0.022)
        col = rnd2.choice(['#5f7d46', '#7c9854', '#98ad61', '#4e6c40', '#b1a76a', '#86a259'])
        poly = blade_poly(bx * PW, 1.005 * PH, bh * PH, lean * PW,
                          rnd2.uniform(0.012, 0.028) * PW, rnd2.uniform(0.014, 0.024) * PW)
        fd.polygon(poly, fill=fcol(col, rnd2.randint(225, 250)))
        # sunlit edge on some blades
        if rnd2.random() < 0.45:
            fd.line([Q(bx, 0.985), Q(bx + lean * 0.75, 0.985 - bh * 0.72)],
                    fill=fcol(rnd2.choice(['#cbd094', '#dcd59f', '#b6c47e']), 150),
                    width=max(1, int(0.005 * PW)))
    # two low golden seed heads tucked at the flanks
    for bx, by, lean in [(0.115, 0.955, -0.035), (0.885, 0.950, 0.035)]:
        fd.line([Q(bx, by), Q(bx + lean * 0.6, by - 0.16), Q(bx + lean, by - 0.25)],
                fill=fcol('#8e9d5a', 235), width=max(2, int(0.010 * PW)), joint='curve')
        fd.ellipse([Q(bx + lean - 0.018, by - 0.31), Q(bx + lean + 0.018, by - 0.19)],
                   fill=fcol('#b79a5d', 235))
        fd.ellipse([Q(bx + lean - 0.009, by - 0.295), Q(bx + lean + 0.004, by - 0.225)],
                   fill=(224, 199, 137, 195))

    front.over_pil(fim)
    front.over(hexrgb('#1d2f22'), front.a * (1 - (0.5 + 0.5 * grain2)) * 0.09)
    front_path = path.with_name('cove-reeds-front.webp')
    front.save(front_path, quality=92)

    return back_im


if __name__ == '__main__':
    for name, fn in [('cove-shore', render_shore), ('cove-boardwalk', render_boardwalk),
                     ('cove-reeds', render_reeds)]:
        out = OUT / (name + '.webp')
        im = fn(out)
        # report alpha bounds and size
        a = np.asarray(im)[..., 3]
        ys, xs = np.where(a > 4)
        bbox = (int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1)
        print(f'{name}.webp {im.size} alpha_bbox={bbox} bytes={out.stat().st_size}')
        if name == 'cove-reeds':
            fp = OUT / 'cove-reeds-front.webp'
            fi = Image.open(fp)
            fa = np.asarray(fi)[..., 3]
            fys, fxs = np.where(fa > 4)
            fb = (int(fxs.min()), int(fys.min()), int(fxs.max()) + 1, int(fys.max()) + 1)
            print(f'cove-reeds-front.webp {fi.size} alpha_bbox={fb} bytes={fp.stat().st_size}')
