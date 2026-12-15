import numpy as np
from PIL import Image
g = np.array(Image.open('glyph_si.png'))[..., 3].astype(float) / 255
ys, xs = np.where(g > 0.5); g = g[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
print('si glyph aspect w/h', g.shape[1] / g.shape[0])
ref = np.array(Image.open('ref_frames/f051.png').convert('RGB')).astype(float)
blk = ref.sum(2) < 60
W = np.zeros(blk.shape, bool); W[935:1110, 292:394] = True
gi = Image.fromarray((g * 255).astype(np.uint8))
best = None
for h in (131, 133, 135):
    for asp in np.arange(0.80, 1.01, 0.02):
        w = round(h * g.shape[1] / g.shape[0] * asp)
        m = np.array(gi.resize((w, h), Image.LANCZOS)) > 127
        for cx in range(362, 376):
            for cy in (1023, 1024, 1025, 1026):
                out = np.zeros(blk.shape, bool)
                x0, y0 = cx - w // 2, cy - h // 2
                out[y0:y0 + h, x0:x0 + w] = m
                sc = (out ^ blk)[W].sum()
                if best is None or sc < best[0]: best = (sc, h, round(asp, 2), cx, cy, w)
print('best', best, 'ref black px', blk[W].sum())
