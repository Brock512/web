"""Server-side TikTok follow pop-up renderer (Skia, the same engine as Chrome's canvas).

The pop-up is rendered only on the server, after a license is checked, so the browser never
receives the renderer and nothing can be previewed or recorded for free. Every number was
measured frame-by-frame from the reference video (1400x1200 @ 30fps, 151 frames)."""

import math
import subprocess
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path
from typing import Optional

import imageio_ffmpeg
import skia

CANVAS_W, CANVAS_H, FPS, FRAME_COUNT = 1400, 1200, 30, 151
FONT_DIR = Path(__file__).resolve().parent.parent / "assets" / "fonts"
PAD = 28
SAMPLES = 8

REF = dict(pillLeft=396, centerY=1023.5, centerX=700, radius=29, pfpCx=86, textLeft=153, textGap=37, sepW=4, sepH=36,
           sepGap=18, btnW=204, btnH=63, btnRadius=5, rightPad=29, logoH=133, logoFinalX=-27, logoDy=1.5,
           usernamePx=31, usernameRefWidth=163, followingRefWidth=132, plusW=29, plusGap=16)
FOLLOW_TEXT, FOLLOWING_TEXT = "Follow", "Following"

GREEN, BLACK, RED, CYAN, BUTTON, WHITE = "#00FF00", "#000000", "#FC004D", "#00F6ED", "#FD2956", "#FFFFFF"


def kf(table, f: float) -> float:
    if f <= table[0][0]:
        return table[0][1]
    for i in range(1, len(table)):
        f1, v1 = table[i]
        if f <= f1:
            f0, v0 = table[i - 1]
            return v0 + (v1 - v0) * (f - f0) / (f1 - f0)
    return table[-1][1]


PILL_W_IN = [[3, 0], [4, 2], [5, 5], [6, 10], [7, 19], [8, 31], [9, 47], [10, 74], [11, 118], [12, 236], [13, 463], [14, 520], [15, 551], [16, 571], [17, 585], [18, 595], [19, 599], [20, 603], [21, 608]]
PILL_W_OUT = [[128, 608], [129, 603], [130, 599], [131, 585], [132, 571], [133, 551], [134, 521], [135, 466], [136, 245], [137, 118], [138, 60], [139, 0]]
PILL_H_IN = [[3, 0], [4, 104], [5, 118]]
LOGO_S_IN = [[11, 0], [12, 0.045], [13, 0.07], [14, 0.1], [15, 0.19], [16, 0.27], [17, 0.47], [18, 0.69], [19, 0.78], [20, 0.84], [21, 0.88], [22, 0.91], [23, 0.93], [24, 0.95], [26, 0.97], [28, 0.985], [32, 1]]
LOGO_S_OUT = [[136, 1], [137, 0.96], [138, 0.95], [139, 0.92], [140, 0.89], [141, 0.85], [142, 0.87], [143, 0.87], [144, 0.8], [145, 0.11], [146, 0.07], [147, 0.045], [148, 0.03], [149, 0.02], [150, 0]]
LOGO_SX_OUT = [[140, 1], [141, 0.93], [142, 0.72], [143, 0.34], [144, 0.22], [144.5, 0.22], [145, 1]]
LOGO_P_IN = [[28, 1], [30, 0.997], [31, 0.991], [32, 0.982], [33, 0.97], [34, 0.954], [35, 0.933], [36, 0.903], [37, 0.86], [38, 0.799], [39, 0.729], [40, 0.432], [41, 0.243], [42, 0.155], [43, 0.109], [44, 0.076], [45, 0.055], [46, 0.036], [47, 0.024], [48, 0.015], [49, 0.006], [50, 0.003], [51, 0]]
LOGO_P_OUT = [[119, 0], [120, 0.006], [121, 0.012], [122, 0.018], [123, 0.03], [124, 0.049], [125, 0.073], [126, 0.103], [127, 0.152], [128, 0.237], [129, 0.426], [130, 0.726], [131, 0.796], [132, 0.857], [133, 0.9], [134, 0.93], [135, 0.954], [136, 0.97], [137, 0.982], [138, 0.997], [139, 1]]
CONTENT_IN = [[34, -253], [35, -246], [36, -236], [37, -223], [38, -202], [39, -149], [40, -101], [41, -69], [42, -47], [43, -32], [44, -22], [45, -15], [46, -10], [47, -7], [48, -5], [49, -3], [50, -2], [52, -1], [54, 0]]
CONTENT_OUT = [[118, 0], [119, -1], [120, -3], [121, -5], [122, -8], [123, -12], [124, -18], [125, -25], [126, -36], [127, -51], [128, -74], [129, -114], [130, -167], [131, -202], [132, -223], [133, -236], [134, -246], [135, -253], [136, -260]]
PFP_S = [[39, 0], [40, 0.15], [41, 0.24], [42, 0.4], [43, 0.65], [44, 0.78], [45, 0.89], [46, 0.93], [47, 0.96], [48, 0.99], [49, 1]]
PFP_DX = [[39, 95], [40, 89], [41, 77], [42, 56], [43, 31], [44, 20], [45, 11], [46, 7], [47, 3], [48, 1], [49, 0]]
PFP_MIRROR = 169
TEXT_IN = [[44, 200], [45, 188], [46, 177], [47, 167], [48, 150], [49, 113], [50, 80], [51, 57], [52, 41], [53, 30], [54, 21], [55, 13], [56, 9], [57, 6], [58, 3], [59, 2], [60, 1], [61, 0]]
TEXT_OUT = [[108, 0], [109, 1], [110, 2], [111, 3], [112, 5], [113, 8], [114, 13], [115, 22], [116, 32], [117, 46], [118, 65], [119, 162], [120, 240]]
BTN_S = [[56, 1], [57, 0.9], [58, 0.775], [63, 0.775], [64, 0.8], [65, 0.88], [66, 0.94], [67, 0.98], [68, 1]]
BTN_MIX = [[63, 0], [64, 0.15], [65, 0.45], [66, 0.7], [67, 0.88], [68, 0.95], [70, 1]]
ORBIT = [[48, 0], [56, 10], [58, 20], [60, 25], [62, 35], [64, 50], [66, 70], [68, 90], [70, 115], [72, 160], [74, 190], [76, 315], [78, 370], [80, 420], [81, 450], [82, 465], [84, 520], [86, 545], [88, 570], [90, 630], [92, 655], [94, 675], [98, 685], [102, 700], [108, 720]]
ORBIT_MAG = [[46, 1], [50, 1.15], [56, 1.2], [92, 1.2], [100, 1.1], [108, 1]]
RED_BASE, CYAN_BASE = (0, -10), (8, 8)

TIKTOK_PATH = ("M9 0h1.98c.144.715.54 1.617 1.235 2.512C12.895 3.389 13.797 4 15 4v2c-1.753 0-3.07-.814-4-1.829V11"
               "a5 5 0 1 1-5-5v2a3 3 0 1 0 3 3z")
LOGO_BOX = (1, 15, 0, 16)
LOGO_FIT_H, LOGO_FIT_ASPECT = 135, 0.99
LOGO_COPIES = [("#00F6ED", -8, -7), ("#FC004D", 6, 8), ("#000000", 0, 0)]


# ---------------------------------------------------------------- primitives
def color(hex_or_rgb: str, alpha: float = 1.0) -> int:
    h = hex_or_rgb.lstrip("#")
    r, g, b = int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16)
    return skia.Color(r, g, b, max(0, min(255, round(alpha * 255))))


def mix_hex(a: str, b: str, t: float) -> int:
    pa = [int(a[i:i + 2], 16) for i in (1, 3, 5)]
    pb = [int(b[i:i + 2], 16) for i in (1, 3, 5)]
    c = [round(v + (pb[i] - v) * t) for i, v in enumerate(pa)]
    return skia.Color(c[0], c[1], c[2], 255)


def fill(c: int, alpha: float = 1.0) -> skia.Paint:
    p = skia.Paint(AntiAlias=True, Color=c)
    if alpha < 1:
        p.setAlphaf(alpha * p.getAlphaf())
    return p


def rrect(x: float, y: float, w: float, h: float, r: float) -> skia.RRect:
    rr = max(0.0, min(r, w / 2, h / 2))
    return skia.RRect.MakeRectXY(skia.Rect.MakeXYWH(x, y, w, h), rr, rr)


def _parse_svg(d: str) -> skia.Path:
    import re
    toks = re.findall(r"[MmHhVvCcAaZz]|-?(?:\d+\.?\d*|\.\d+)(?:e-?\d+)?", d)
    path, i, cmd = skia.Path(), 0, ""
    cx = cy = sx = sy = 0.0

    def num():
        nonlocal i
        v = float(toks[i])
        i += 1
        return v

    while i < len(toks):
        if toks[i].isalpha():
            cmd = toks[i]
            i += 1
            if cmd in "Zz":
                path.close()
                cx, cy = sx, sy
                continue
        rel = cmd.islower()
        c = cmd.upper()
        if c == "M":
            x, y = num(), num()
            cx, cy = (cx + x, cy + y) if rel else (x, y)
            sx, sy = cx, cy
            path.moveTo(cx, cy)
            cmd = "l" if rel else "L"
        elif c == "L":
            x, y = num(), num()
            cx, cy = (cx + x, cy + y) if rel else (x, y)
            path.lineTo(cx, cy)
        elif c == "H":
            x = num()
            cx = cx + x if rel else x
            path.lineTo(cx, cy)
        elif c == "V":
            y = num()
            cy = cy + y if rel else y
            path.lineTo(cx, cy)
        elif c == "C":
            v = [num() for _ in range(6)]
            if rel:
                v = [v[k] + (cx if k % 2 == 0 else cy) for k in range(6)]
            path.cubicTo(*v)
            cx, cy = v[4], v[5]
        elif c == "A":
            rx, ry, rot, large, sweep, x, y = (num() for _ in range(7))
            if rel:
                x, y = cx + x, cy + y
            path.arcTo(rx, ry, rot, skia.Path.ArcSize.kLarge_ArcSize if large else skia.Path.ArcSize.kSmall_ArcSize,
                       skia.PathDirection.kCW if sweep else skia.PathDirection.kCCW, x, y)
            cx, cy = x, y
    return path


@lru_cache(maxsize=1)
def logo_path() -> skia.Path:
    return _parse_svg(TIKTOK_PATH)


@lru_cache(maxsize=4)
def typeface(weight: int) -> skia.Typeface:
    return skia.Typeface.MakeFromFile(str(FONT_DIR / f"arimo-{weight}.ttf"))


@lru_cache(maxsize=4)
def fallback_typeface(weight: int) -> skia.Typeface:
    return skia.FontMgr().matchFamilyStyle("DejaVu Sans", skia.FontStyle(weight, 5, skia.FontStyle.kUpright_Slant)) \
        or skia.Typeface.MakeDefault()


def make_font(px: float, fallback: bool = False) -> skia.Font:
    f = skia.Font(fallback_typeface(700) if fallback else typeface(700), px)
    f.setSubpixel(True)
    f.setEdging(skia.Font.Edging.kAntiAlias)
    f.setHinting(skia.FontHinting.kNone)
    f.setLinearMetrics(True)
    return f


def _font_for(ch: str, px: float) -> skia.Font:
    if typeface(700).unicharToGlyph(ord(ch)) != 0 or ch.isspace():
        return make_font(px)
    return make_font(px, fallback=True)


def char_widths(text: str, px: float) -> list[float]:
    return [_font_for(ch, px).measureText(ch) for ch in text]


def text_width(text: str, px: float, tracking: float = 0.0) -> float:
    return sum(char_widths(text, px)) + tracking * max(0, len(text) - 1)


def draw_tracked(canvas: skia.Canvas, text: str, x: float, y: float, px: float, tracking: float, paint: skia.Paint):
    pos = x
    for ch, w in zip(text, char_widths(text, px)):
        canvas.drawString(ch, pos, y, _font_for(ch, px), paint)
        pos += w + tracking


@lru_cache(maxsize=1)
def calibration() -> tuple[float, float]:
    tracking = (REF["usernameRefWidth"] - text_width("@arreezona", REF["usernamePx"])) / 9
    button_px = 100 * REF["followingRefWidth"] / text_width(FOLLOWING_TEXT, 100)
    return tracking, button_px


# ---------------------------------------------------------------- layout
@dataclass
class Settings:
    username: str = "arreezona"
    pfpSize: float = 73
    pfpOffsetX: float = 0
    pfpOffsetY: float = 0
    pfpZoom: float = 1
    pfpPanX: float = 0
    pfpPanY: float = 0
    widthAdjust: float = 0
    height: float = 118
    scale: float = 1
    posX: float = 0
    posY: float = 0
    anchor: str = "left"


@dataclass
class Layout:
    width: float
    label: str
    btnW: float
    sepX: float
    btnX: float
    originX: float
    originY: float
    scale: float
    autoFit: bool
    textShift: float
    contentK: float


def display_name(username: str) -> str:
    return "@" + username.strip().lstrip("@")


def compute_layout(s: Settings) -> Layout:
    tracking, button_px = calibration()
    label = display_name(s.username)
    tw = math.ceil(text_width(label, REF["usernamePx"], tracking))
    follow_w = text_width(FOLLOW_TEXT, button_px) + REF["plusW"] + REF["plusGap"]
    following_w = text_width(FOLLOWING_TEXT, button_px)
    btn_w = max(REF["btnW"], math.ceil(max(follow_w, following_w) + 56))
    gap = max(12, REF["textGap"] + s.widthAdjust)
    sep_x = REF["textLeft"] + tw + gap
    btn_x = sep_x + REF["sepW"] + REF["sepGap"]
    width = btn_x + btn_w + REF["rightPad"]

    min_x, max_x, margin = REF["logoFinalX"] - 72, width + 22, 8
    scale, auto_fit = s.scale, False
    if (max_x - min_x) * scale > CANVAS_W - 2 * margin:
        scale, auto_fit = (CANVAS_W - 2 * margin) / (max_x - min_x), True
    origin_x = (REF["centerX"] + s.posX - width * scale / 2) if s.anchor == "center" else REF["pillLeft"] + s.posX
    if origin_x + min_x * scale < margin:
        origin_x = margin - min_x * scale
    if origin_x + max_x * scale > CANVAS_W - margin:
        origin_x = CANVAS_W - margin - max_x * scale
    origin_y = REF["centerY"] + s.posY
    ref_btn_x = REF["textLeft"] + 163 + REF["textGap"] + REF["sepW"] + REF["sepGap"]
    content_k = max(1, (btn_x - width / 2 + 253) / (ref_btn_x - 304 + 253))
    return Layout(width, label, btn_w, sep_x, btn_x, origin_x, origin_y, scale, auto_fit,
                  (tw + gap) / (163 + REF["textGap"]), content_k)


def export_bounds(L: Layout, s: Settings) -> tuple[int, int, int, int]:
    sc = L.scale
    half_h = max(REF["logoH"] / 2 + 20, s.height / 2 + 24, s.pfpSize / 2 + abs(s.pfpOffsetY) + 10)
    x0 = math.floor(L.originX + (REF["logoFinalX"] - 80) * sc)
    x1 = math.ceil(L.originX + (L.width + 30) * sc)
    y0 = math.floor(L.originY - half_h * sc)
    y1 = math.ceil(L.originY + half_h * sc)
    cx0, cy0 = max(0, min(x0, CANVAS_W)), max(0, min(y0, CANVAS_H))
    cx1, cy1 = max(cx0 + 2, min(x1, CANVAS_W)), max(cy0 + 2, min(y1, CANVAS_H))
    return cx0, cy0, cx1 - cx0, cy1 - cy0


# ---------------------------------------------------------------- drawing
def draw_logo(c: skia.Canvas, cx: float, cy: float, scale: float, scale_x: float):
    if scale <= 0.001:
        return
    x0, x1, y0, y1 = LOGO_BOX
    k = LOGO_FIT_H / (y1 - y0) * scale
    for col, dx, dy in LOGO_COPIES:
        c.save()
        c.translate(cx + dx * scale * scale_x, cy + (REF["logoDy"] + dy) * scale)
        c.scale(k * LOGO_FIT_ASPECT * scale_x, k)
        c.translate(-(x0 + x1) / 2, -(y0 + y1) / 2)
        c.drawPath(logo_path(), fill(color(col)))
        c.restore()


def draw_pfp(c: skia.Canvas, img: Optional[skia.Image], cx: float, cy: float, d: float, s: Settings):
    if d <= 0.5:
        return
    r = d / 2
    c.save()
    clip = skia.Path()
    clip.addCircle(cx, cy, r)
    c.clipPath(clip, skia.ClipOp.kIntersect, True)
    if img is not None:
        iw, ih = img.width(), img.height()
        cover = max(d / iw, d / ih) * max(1, s.pfpZoom)
        dw, dh = iw * cover, ih * cover
        dx = cx - dw / 2 - (s.pfpPanX / 100) * (dw - d) / 2
        dy = cy - dh / 2 - (s.pfpPanY / 100) * (dh - d) / 2
        c.drawImageRect(img, skia.Rect.MakeXYWH(dx, dy, dw, dh),
                        skia.SamplingOptions(skia.FilterMode.kLinear, skia.MipmapMode.kLinear), skia.Paint(AntiAlias=True))
    else:
        c.drawRect(skia.Rect.MakeXYWH(cx - r, cy - r, d, d), fill(color("#3a3a44")))
        c.drawCircle(cx, cy - r * 0.18, r * 0.36, fill(color("#8b8b98")))
        c.drawOval(skia.Rect.MakeXYWH(cx - r * 0.68, cy + r * 0.78 - r * 0.52, r * 1.36, r * 1.04), fill(color("#8b8b98")))
    c.restore()


def _middle_baseline(font: skia.Font) -> float:
    m = font.getMetrics()
    return (round(-m.fAscent) - round(m.fDescent)) / 2


def draw_button(c: skia.Canvas, x: float, cy: float, w: float, F: float):
    _, button_px = calibration()
    sc, mix = kf(BTN_S, F), kf(BTN_MIX, F)
    bw, bh = w * sc, REF["btnH"] * sc
    c.drawRRect(rrect(x + (w - bw) / 2, cy - bh / 2, bw, bh, REF["btnRadius"] * sc), fill(mix_hex(BUTTON, WHITE, mix)))
    c.save()
    c.translate(x + w / 2, cy)
    c.scale(sc, sc)
    font = make_font(button_px)
    base = _middle_baseline(font)
    if mix < 1:
        p = fill(color(WHITE), 1 - mix)
        total = text_width(FOLLOW_TEXT, button_px) + REF["plusW"] + REF["plusGap"]
        tx = -total / 2
        pw, pl = 4.4, REF["plusW"]
        c.drawRect(skia.Rect.MakeXYWH(tx, -pw / 2 + 1, pl, pw), p)
        c.drawRect(skia.Rect.MakeXYWH(tx + pl / 2 - pw / 2, -pl / 2 + 1, pw, pl), p)
        tx += REF["plusW"] + REF["plusGap"]
        draw_tracked(c, FOLLOW_TEXT, tx, base, button_px, 0, p)
    if mix > 0:
        p = fill(color(BLACK), mix)
        draw_tracked(c, FOLLOWING_TEXT, -text_width(FOLLOWING_TEXT, button_px) / 2, base - 0.5, button_px, 0, p)
    c.restore()


def draw_sample(c: skia.Canvas, F: float, s: Settings, L: Layout, pfp: Optional[skia.Image]):
    if F < 3.5 or F >= 150:
        return
    tracking, _ = calibration()
    c.save()
    c.translate(L.originX, L.originY)
    c.scale(L.scale, L.scale)
    W = L.width

    def map_w(w):
        return w if w <= 118 else 118 + (w - 118) * (W - 118) / (608 - 118)

    pill_w = map_w(kf(PILL_W_IN, F) if F < 100 else kf(PILL_W_OUT, F))
    pill_h = kf(PILL_H_IN, F) / 118 * s.height
    pill_x = W / 2 - pill_w / 2
    radius = REF["radius"] * (s.height / 118)

    if pill_w > 0.5 and pill_h > 0.5:
        ang, mag = math.radians(kf(ORBIT, F)), kf(ORBIT_MAG, F)

        def rot(v):
            return ((v[0] * math.cos(ang) - v[1] * math.sin(ang)) * mag, (v[0] * math.sin(ang) + v[1] * math.cos(ang)) * mag)

        shrink = min(1, pill_w / 40)
        for col, off in ((CYAN, rot(CYAN_BASE)), (RED, rot(RED_BASE))):
            c.drawRRect(rrect(pill_x + off[0] * shrink, -pill_h / 2 + off[1], pill_w, pill_h, radius), fill(color(col)))
        c.drawRRect(rrect(pill_x, -pill_h / 2, pill_w, pill_h, radius), fill(color(BLACK)))

    logo_p = kf(LOGO_P_IN, F) if F < 100 else kf(LOGO_P_OUT, F)
    logo_x = REF["logoFinalX"] + (W / 2 - REF["logoFinalX"]) * logo_p
    logo_s = kf(LOGO_S_IN, F) if F < 100 else kf(LOGO_S_OUT, F)
    logo_sx = 1 if F < 100 else kf(LOGO_SX_OUT, F)

    if 34 <= F < 136.5 and pill_w > 0.5:
        co = (kf(CONTENT_IN, F) if F < 100 else kf(CONTENT_OUT, F)) * L.contentK
        c.save()
        c.clipRRect(rrect(pill_x, -pill_h / 2, pill_w, pill_h, radius), skia.ClipOp.kIntersect, True)
        c.clipRect(skia.Rect.MakeXYWH(logo_x, -400, W + 2000, 800), skia.ClipOp.kIntersect, True)
        pf = F if F < 100 else PFP_MIRROR - F
        draw_pfp(c, pfp, REF["pfpCx"] + s.pfpOffsetX + kf(PFP_DX, pf), s.pfpOffsetY, s.pfpSize * kf(PFP_S, pf), s)
        sep_x = L.sepX + co
        if 44 <= F < 120:
            to = (kf(TEXT_IN, F) if F < 100 else kf(TEXT_OUT, F)) * L.textShift
            c.save()
            c.clipRect(skia.Rect.MakeXYWH(-2000, -400, sep_x + 2000, 800), skia.ClipOp.kIntersect, True)
            draw_tracked(c, L.label, REF["textLeft"] + to + co, 8.5, REF["usernamePx"], tracking, fill(color(WHITE)))
            c.restore()
        if 39 <= F < 125.5:
            c.drawRRect(rrect(sep_x, -REF["sepH"] / 2, REF["sepW"], REF["sepH"], 1), fill(color(WHITE)))
        draw_button(c, L.btnX + co, 0, L.btnW, F)
        c.restore()

    draw_logo(c, logo_x, 0, logo_s, logo_sx)
    c.restore()


def _surface(w: int, h: int) -> skia.Surface:
    return skia.Surface.MakeRaster(skia.ImageInfo.Make(w, h, skia.ColorType.kRGBA_8888_ColorType,
                                                       skia.AlphaType.kPremul_AlphaType))


def render_frames(s: Settings, pfp: Optional[skia.Image]):
    """Yield (crop, rgb_bytes) for every frame: the pop-up composited on green inside the crop."""
    L = compute_layout(s)
    rx, ry, rw, rh = export_bounds(L, s)
    x0, y0 = max(0, rx - PAD), max(0, ry - PAD)
    x1, y1 = min(CANVAS_W, rx + rw + PAD), min(CANVAS_H, ry + rh + PAD)
    cw, ch = x1 - x0, y1 - y0
    layer, tmp, out = _surface(rw, rh), _surface(rw, rh), _surface(cw, ch)
    shadow = skia.Paint(ImageFilter=skia.ImageFilters.DropShadow(2 * L.scale, 5 * L.scale, 7 * L.scale, 7 * L.scale,
                                                                 skia.Color(0, 0, 0, 153)))
    crop = (x0, y0, cw, ch)
    for i in range(FRAME_COUNT):
        F = i + 1
        lc = layer.getCanvas()
        lc.clear(skia.ColorTRANSPARENT)
        for k in range(SAMPLES):
            sf = F - 0.25 + 0.5 * k / (SAMPLES - 1)
            tc = tmp.getCanvas()
            tc.clear(skia.ColorTRANSPARENT)
            tc.save()
            tc.translate(-rx, -ry)
            draw_sample(tc, sf, s, L, pfp)
            tc.restore()
            p = skia.Paint()
            p.setAlphaf(1 / (k + 1))
            lc.drawImage(tmp.makeImageSnapshot(), 0, 0, skia.SamplingOptions(), p)
        oc = out.getCanvas()
        oc.clear(color(GREEN))
        oc.drawImage(layer.makeImageSnapshot(), rx - x0, ry - y0, skia.SamplingOptions(), shadow)
        arr = out.makeImageSnapshot().toarray(colorType=skia.ColorType.kRGBA_8888_ColorType)
        yield crop, arr[:, :, :3].tobytes()


def load_pfp(data: Optional[bytes]) -> Optional[skia.Image]:
    if not data:
        return None
    return skia.Image.MakeFromEncoded(skia.Data.MakeWithCopy(data))


def encode_mp4(s: Settings, pfp: Optional[skia.Image], out_path: Path, timeout: int = 170) -> None:
    """Render every frame and stream it straight into ffmpeg (no intermediate files)."""
    frames = render_frames(s, pfp)
    (x0, y0, cw, ch), first = next(frames)
    ff = imageio_ffmpeg.get_ffmpeg_exe()
    args = [ff, "-y", "-loglevel", "error",
            "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{cw}x{ch}", "-r", str(FPS), "-i", "-",
            "-f", "lavfi", "-i", "anullsrc=r=48000:cl=stereo",
            "-filter_complex", f"[0:v]pad={CANVAS_W}:{CANVAS_H}:{x0}:{y0}:color=0x00FF00,"
                               "scale=out_color_matrix=bt709:out_range=tv,format=yuv420p[v]",
            "-map", "[v]", "-map", "1:a", "-c:v", "libx264", "-preset", "veryfast", "-crf", "14",
            "-profile:v", "high", "-x264-params", "colorprim=bt709:transfer=bt709:colormatrix=bt709",
            "-c:a", "aac", "-b:a", "128k", "-shortest", "-movflags", "+faststart", str(out_path)]
    proc = subprocess.Popen(args, stdin=subprocess.PIPE, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)
    try:
        proc.stdin.write(first)
        for _, data in frames:
            proc.stdin.write(data)
        proc.stdin.close()
        proc.wait(timeout=timeout)
    except Exception:
        proc.kill()
        raise
    if proc.returncode != 0:
        raise RuntimeError((proc.stderr.read() or b"").decode(errors="ignore")[-1000:])
