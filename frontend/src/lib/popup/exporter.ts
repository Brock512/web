import { apiUpload } from "@/lib/api";
import {
  CANVAS_H, CANVAS_W, FRAME_COUNT, FPS, PopupRenderer, exportBounds,
  type Layout, type PfpSource, type PopupSettings,
} from "@/lib/popup/renderer";

const PAD = 28; // room for the soft drop shadow around the exported crop

function toPng(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("PNG encoding failed"))), "image/png"),
  );
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/** Full-resolution still (1400x1200) of one frame; transparent background keeps alpha. */
export async function renderPng(index: number, s: PopupSettings, L: Layout, pfp: PfpSource): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = CANVAS_W;
  canvas.height = CANVAS_H;
  const r = new PopupRenderer(8);
  r.drawFrame(canvas.getContext("2d")!, index, s, L, pfp);
  return toPng(canvas);
}

/**
 * Renders every frame with the exact preview renderer, cropped to the pop-up, and lets the
 * server composite + encode it. The server spends one credit only once the video exists.
 */
export async function exportVideo(
  s: PopupSettings, L: Layout, pfp: PfpSource, onProgress: (p: number, stage: string) => void,
): Promise<{ blob: Blob; remaining: string | null; ext: string }> {
  const region = exportBounds(L, s);
  const crop = { x: region.x - PAD, y: region.y - PAD, w: region.w + PAD * 2, h: region.h + PAD * 2 };
  const canvas = document.createElement("canvas");
  canvas.width = crop.w;
  canvas.height = crop.h;
  const ctx = canvas.getContext("2d")!;
  const r = new PopupRenderer(8);
  const form = new FormData();
  for (let i = 0; i < FRAME_COUNT; i++) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, crop.w, crop.h);
    ctx.translate(-crop.x, -crop.y);
    r.drawPopup(ctx, i, s, L, pfp, region);
    form.append("frames", await toPng(canvas), `f${String(i).padStart(4, "0")}.png`);
    if (i % 5 === 0) {
      onProgress((i / FRAME_COUNT) * 0.6, "Rendering frames");
      await new Promise((res) => setTimeout(res, 0));
    }
  }
  form.append("fps", String(FPS));
  form.append("offset_x", String(crop.x));
  form.append("offset_y", String(crop.y));
  form.append("background", s.background);
  onProgress(0.65, "Encoding video");
  const res = await apiUpload("/exports", form);
  onProgress(0.95, "Downloading");
  const blob = await res.blob();
  return {
    blob,
    remaining: res.headers.get("X-Credits-Remaining"),
    ext: s.background === "transparent" ? "mov" : "mp4",
  };
}
