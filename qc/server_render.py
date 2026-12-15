"""Render the server pop-up frames to PNGs for QC. Usage: python server_render.py <outDir> [username]"""
import sys, time
from pathlib import Path
sys.path.insert(0, "/app/backend")
from PIL import Image
from lib.popup_render import Settings, load_pfp, render_frames, CANVAS_W, CANVAS_H
out = Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
s = Settings(username=sys.argv[2] if len(sys.argv) > 2 else "arreezona")
pfp = load_pfp(Path("/app/qc/ref-pfp.png").read_bytes())
t = time.time()
for i, ((x0, y0, w, h), rgb) in enumerate(render_frames(s, pfp)):
    full = Image.new("RGB", (CANVAS_W, CANVAS_H), (0, 255, 0))
    full.paste(Image.frombytes("RGB", (w, h), rgb), (x0, y0))
    full.save(out / f"f{i+1:03d}.png")
print("rendered in", round(time.time() - t, 1), "s")
