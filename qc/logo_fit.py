"""Extract the exact TikTok glyph (black layer) from the reference and fit the red/cyan copy offsets
against the steady-state reference frame. Writes the glyph mask sprite used by the renderer."""
import numpy as np
from PIL import Image

im = np.array(Image.open('ref_frames/f140.png').convert('RGB')).astype(float)
x0, y0, x1, y1 = 615, 935, 785, 1115
s = im[y0:y1, x0:x1]
alpha = np.clip((95 - s.max(axis=2)) / 65.0, 0, 1)
alpha[alpha < 0.04] = 0
ys, xs = np.where(alpha > 0.5)
h = ys.max() - ys.min() + 1
cx = (xs.min() + xs.max() + 1) / 2
cy = (ys.min() + ys.max() + 1) / 2
print('glyph h', h, 'center', cx, cy)
# Steady scale: black height 133 (measured at frames 32-118). Build a 1x steady-scale mask and a 3x sprite.
k = 133 / h
m = Image.fromarray((alpha * 255).astype(np.uint8), 'L')
m1 = np.array(m.resize((round(m.width * k), round(m.height * k)), Image.LANCZOS)).astype(float) / 255
ccx, ccy = cx * k, cy * k
K = 3
sprite = m.resize((round(m.width * k * K), round(m.height * k * K)), Image.LANCZOS)
rgba = Image.merge('RGBA', [Image.new('L', sprite.size, 255)] * 3 + [sprite])
rgba.save('/app/frontend/public/popup/tiktok-glyph.png')
print('sprite', sprite.size, 'center', ccx * K, ccy * K, 'blackH', 133 * K)

ref = np.array(Image.open('ref_frames/f051.png').convert('RGB')).astype(float)
R, G, B = ref[..., 0], ref[..., 1], ref[..., 2]
cyan_ref = ((R < 90) & (G > 170) & (B > 170)).astype(float)
red_ref = ((R > 170) & (G < 90) & (B < 140)).astype(float)
blk_ref = (R + G + B < 60).astype(float)
RX0, RX1, RY0, RY1 = 292, 470, 935, 1110
W = np.zeros(ref.shape[:2]); W[RY0:RY1, RX0:396] = 1; W[968:1080, 396:RX1] = 1  # green area + pill interior only


def place(mask, gx, gy):
    out = np.zeros(ref.shape[:2])
    hh, ww = mask.shape
    ox, oy = int(round(gx - ccx)), int(round(gy - ccy))
    out[oy:oy + hh, ox:ox + ww] = mask
    return out


best = None
for gx in np.arange(364, 374, 1.0):
    for gy in (1023.0, 1024.0, 1025.0):
        b = place(m1, gx, gy) > 0.5
        sc = (np.abs(b - blk_ref) * W)[:, :396].sum()
        if best is None or sc < best[0]:
            best = (sc, gx, gy)
print('glyph centre', best)
_, gx, gy = best
blk = place(m1, gx, gy) > 0.5
for name, refm in (('cyan', cyan_ref), ('red', red_ref)):
    bb = None
    for dx in range(-12, 13):
        for dy in range(-14, 15):
            c = (place(m1, gx + dx, gy + dy) > 0.5) & ~blk
            sc = (np.abs(c - refm) * W).sum()
            if bb is None or sc < bb[0]:
                bb = (sc, dx, dy)
    print(name, 'offset', bb)
