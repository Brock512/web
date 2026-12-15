"""QC compare: rendered frames vs reference frames at the same animation stage.
Usage: python compare.py <ref_dir> <gen_dir> [frames] [--sheet out.png]
Reports per-frame image difference inside the pop-up region plus element measurements
(pill, button, separator, username, logo) so geometry drift is visible as numbers."""

import sys
from pathlib import Path

import numpy as np
from PIL import Image

REGION = (250, 900, 1150, 1150)  # x0, y0, x1, y1 around the pop-up


def load(p: Path) -> np.ndarray:
    return np.array(Image.open(p).convert("RGB")).astype(int)


def measure(im: np.ndarray) -> dict:
    R, G, B = im[:, :, 0], im[:, :, 1], im[:, :, 2]
    out = {}

    def bb(mask, x0, x1, y0, y1):
        ys, xs = np.where(mask[y0:y1, x0:x1])
        if not len(xs):
            return None
        return (int(xs.min() + x0), int(xs.max() + x0), int(ys.min() + y0), int(ys.max() + y0))

    non_green = (R + abs(G - 254) + B) > 120
    out["all"] = bb(non_green, 250, 1150, 850, 1200)
    black = (R + G + B) < 60
    out["black"] = bb(black, 250, 1150, 850, 1200)
    white = (R > 200) & (G > 200) & (B > 200)
    out["text"] = bb(white, 530, 745, 995, 1055)
    out["btnRed"] = bb((R > 230) & (G < 70) & (B > 60) & (B < 110), 760, 1000, 985, 1065)
    out["btnAny"] = bb((R + G + B) > 150, 760, 1000, 985, 1065)
    out["cyan"] = bb((R < 90) & (G > 170) & (B > 170), 250, 1150, 850, 1200)
    return out


def main() -> None:
    ref, gen = Path(sys.argv[1]), Path(sys.argv[2])
    frames = [int(x) for x in sys.argv[3].split(",")] if len(sys.argv) > 3 and not sys.argv[3].startswith("--") else range(1, 152)
    sheet_path = sys.argv[sys.argv.index("--sheet") + 1] if "--sheet" in sys.argv else None
    x0, y0, x1, y1 = REGION
    rows, tiles = [], []
    for f in frames:
        rp, gp = ref / f"f{f:03d}.png", gen / f"f{f:03d}.png"
        if not (rp.exists() and gp.exists()):
            continue
        a, b = load(rp), load(gp)
        d = np.abs(a - b).max(axis=2)[y0:y1, x0:x1]
        mad = d.mean()
        bad = (d > 60).mean() * 100
        ma, mb = measure(a), measure(b)
        rows.append((f, mad, bad, ma, mb))
        if sheet_path:
            ra = Image.fromarray(a[y0:y1, x0:x1].astype(np.uint8))
            rb = Image.fromarray(b[y0:y1, x0:x1].astype(np.uint8))
            heat = Image.fromarray(np.clip(d * 3, 0, 255).astype(np.uint8)).convert("RGB")
            tile = Image.new("RGB", (ra.width * 3, ra.height))
            tile.paste(ra, (0, 0)); tile.paste(rb, (ra.width, 0)); tile.paste(heat, (ra.width * 2, 0))
            tiles.append(tile.resize((tile.width // 2, tile.height // 2)))
    for f, mad, bad, ma, mb in rows:
        diffs = []
        for k in ("all", "black", "text", "btnAny", "cyan"):
            if ma[k] != mb[k]:
                diffs.append(f"{k}: ref{ma[k]} gen{mb[k]}")
        print(f"f{f:03d} meanDiff={mad:5.2f} badPx={bad:5.2f}%  " + " | ".join(diffs))
    if rows:
        print(f"AVG meanDiff={np.mean([r[1] for r in rows]):.2f} badPx={np.mean([r[2] for r in rows]):.2f}%")
    if sheet_path and tiles:
        sheet = Image.new("RGB", (tiles[0].width, tiles[0].height * len(tiles)))
        for i, t in enumerate(tiles):
            sheet.paste(t, (0, i * t.height))
        sheet.save(sheet_path)


main()
