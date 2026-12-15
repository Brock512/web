import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Download, Film, ImageDown, Loader2, Maximize2, Minimize2, Pause, Play, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { errorMessage } from "@/lib/api";
import { ACCOUNT_KEY, creditsLabel, useAccount } from "@/lib/account";
import { downloadBlob, exportVideo, renderPng } from "@/lib/popup/exporter";
import {
  CANVAS_H, CANVAS_W, FPS, FRAME_COUNT, PopupRenderer, exportBounds,
  type Background, type Layout, type PfpSource, type PopupSettings,
} from "@/lib/popup/renderer";

interface Props {
  settings: PopupSettings;
  layout: Layout;
  pfp: PfpSource;
  fontsReady: boolean;
  onBackground: (b: Background) => void;
}

const BG_OPTIONS: Array<[Background, string, string, string]> = [
  ["green", "Green screen", "Green", "editor-bg-greenscreen-toggle"],
  ["black", "Black", "Black", "editor-bg-dark-toggle"],
  ["transparent", "Transparent", "Clear", "editor-bg-transparent-toggle"],
];

export default function PreviewStage({ settings, layout, pfp, fontsReady, onBackground }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const renderer = useRef<PopupRenderer | null>(null);
  const [playing, setPlaying] = useState(true);
  const [frame, setFrame] = useState(0);
  const frameRef = useRef(0);
  const startRef = useRef<number | null>(null);
  const qc = useQueryClient();
  const account = useAccount();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [exporting, setExporting] = useState<{ p: number; stage: string } | null>(null);
  // Phones: zoom the preview onto the pop-up so edits stay visible while the controls scroll.
  const [focus, setFocus] = useState(() => typeof window !== "undefined" && window.matchMedia("(max-width: 1023px)").matches);
  const fb = exportBounds(layout, settings);
  const fw = Math.min(CANVAS_W, fb.w + 80);
  const fh = Math.min(CANVAS_H, Math.max(fb.h + 60, fw / 2.6));
  const fx = Math.max(0, Math.min(CANVAS_W - fw, fb.x + fb.w / 2 - fw / 2));
  const fy = Math.max(0, Math.min(CANVAS_H - fh, fb.y + fb.h / 2 - fh / 2));
  const canvasStyle = focus
    ? { width: `${(CANVAS_W / fw) * 100}%`, height: `${(CANVAS_H / fh) * 100}%`, left: `${(-fx / fw) * 100}%`, top: `${(-fy / fh) * 100}%` }
    : { width: "100%", height: "100%", left: 0, top: 0 };

  // Draw helper that always uses the latest props.
  const latest = useRef({ settings, layout, pfp });
  latest.current = { settings, layout, pfp };
  const draw = (index: number) => {
    const c = canvasRef.current;
    if (!c) return;
    if (!renderer.current) renderer.current = new PopupRenderer(5);
    const { settings: s, layout: L, pfp: p } = latest.current;
    renderer.current.drawFrame(c.getContext("2d")!, index, s, L, p);
  };

  // Playback loop.
  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    startRef.current = null;
    const from = frameRef.current;
    const tick = (now: number) => {
      if (startRef.current === null) startRef.current = now - (from / FPS) * 1000;
      const f = (((now - startRef.current) / 1000) * FPS) % FRAME_COUNT;
      frameRef.current = f;
      draw(f);
      setFrame(Math.floor(f));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing]);

  // Paused: redraw immediately when anything changes.
  useEffect(() => {
    if (!playing) draw(frameRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings, layout, pfp, playing, fontsReady]);

  const seek = (f: number) => {
    setPlaying(false);
    frameRef.current = f;
    setFrame(f);
    draw(f);
  };

  const pngFrame = () => (playing || frameRef.current < 70 || frameRef.current > 107 ? 90 : Math.floor(frameRef.current));

  const downloadPng = async () => {
    try {
      const idx = Math.floor(frameRef.current);
      const target = playing ? pngFrame() : idx;
      const blob = await renderPng(target, settings, layout, pfp);
      downloadBlob(blob, `tiktok-follow-popup-frame${target + 1}.png`);
      toast.success("PNG downloaded", { description: `Frame ${target + 1} at 1400×1200.` });
    } catch {
      toast.error("Could not create the PNG.");
    }
  };

  const runExport = async () => {
    setConfirmOpen(false);
    setExporting({ p: 0, stage: "Rendering frames" });
    try {
      const { blob, remaining, ext } = await exportVideo(settings, layout, pfp, (p, stage) => setExporting({ p, stage }));
      downloadBlob(blob, `tiktok-follow-popup.${ext}`);
      toast.success(`${ext.toUpperCase()} downloaded`, {
        description: remaining === "unlimited"
          ? "Unlimited license — no credit used."
          : remaining === "0"
            ? "That was your last pop-up. Activate a new license key to create more."
            : `${remaining} pop-up credit${remaining === "1" ? "" : "s"} left.`,
      });
    } catch (err) {
      toast.error("Export failed", { description: errorMessage(err, "The video could not be created. No credit was used.") });
    } finally {
      setExporting(null);
      void qc.invalidateQueries({ queryKey: ACCOUNT_KEY });
    }
  };

  const a = account.data;
  const noCredits = !!a && !a.unlimited && a.credits < 1;
  const isMov = settings.background === "transparent";

  return (
    <div className="flex w-full flex-col gap-3" data-testid="preview-stage">
      <div
        className={`relative w-full overflow-hidden rounded-xl border border-[#272732] shadow-2xl ${settings.background === "transparent" ? "checkerboard" : ""}`}
        style={{ aspectRatio: focus ? `${fw} / ${fh}` : `${CANVAS_W} / ${CANVAS_H}` }}
      >
        <canvas ref={canvasRef} width={CANVAS_W} height={CANVAS_H} className="absolute" style={canvasStyle} data-testid="preview-canvas" />
        <span className="absolute left-2 top-2 rounded bg-black/60 px-2 py-0.5 font-mono text-[11px] text-zinc-300" data-testid="preview-frame-label">
          {focus ? "Zoomed" : `${CANVAS_W}×${CANVAS_H}`} · {FPS}fps · frame {frame + 1}/{FRAME_COUNT}
        </span>
      </div>

      <div className="flex items-center gap-2">
        <Button size="icon" variant="secondary" data-testid="preview-play-pause-btn" aria-label={playing ? "Pause" : "Play"} onClick={() => setPlaying((p) => !p)}>
          {playing ? <Pause className="size-4" /> : <Play className="size-4" />}
        </Button>
        <Button size="icon" variant="ghost" data-testid="preview-replay-btn" aria-label="Replay" onClick={() => { frameRef.current = 0; setFrame(0); setPlaying(false); requestAnimationFrame(() => setPlaying(true)); }}>
          <RotateCcw className="size-4" />
        </Button>
        <input
          type="range"
          className="studio-range flex-1"
          min={0}
          max={FRAME_COUNT - 1}
          step={1}
          value={frame}
          data-testid="preview-time-scrubber"
          aria-label="Timeline"
          onChange={(e) => seek(parseInt(e.target.value, 10))}
        />
        <span className="w-12 text-right font-mono text-xs text-zinc-400" data-testid="preview-time-label">{(frame / FPS).toFixed(2)}s</span>
        <Button size="icon" variant="ghost" data-testid="preview-zoom-toggle" aria-label={focus ? "Show full frame" : "Zoom to pop-up"} title={focus ? "Show full 1400×1200 frame" : "Zoom to pop-up"} onClick={() => setFocus((f) => !f)}>
          {focus ? <Maximize2 className="size-4" /> : <Minimize2 className="size-4" />}
        </Button>
      </div>

      <div className="flex items-center justify-between gap-2 sm:gap-3">
        <div className="flex shrink-0 gap-1 rounded-lg border border-[#272732] bg-[#0A0A0F] p-1">
          {BG_OPTIONS.map(([v, label, short, tid]) => (
            <button key={v} type="button" data-testid={tid} aria-pressed={settings.background === v} onClick={() => onBackground(v)}
              className={`rounded-md px-2 py-1.5 text-xs font-semibold sm:px-3 transition-[background-color,color] duration-150 ${
                settings.background === v ? "bg-[#1A1A22] text-[#00F2EA] ring-1 ring-[#00F2EA]/40" : "text-zinc-400 hover:text-white"
              }`}>
              <span className="sm:hidden">{short}</span>
              <span className="hidden sm:inline">{label}</span>
            </button>
          ))}
        </div>
        <div className="flex min-w-0 justify-end gap-2">
          <Button variant="outline" data-testid="export-png-download-btn" onClick={downloadPng} disabled={!fontsReady}>
            <ImageDown className="size-4" /> PNG
          </Button>
          <Button
            data-testid="export-mp4-download-btn"
            disabled={!!exporting || !fontsReady}
            onClick={() => setConfirmOpen(true)}
            className="bg-[#FF004F] font-semibold text-white transition-[transform,background-color] duration-150 hover:bg-[#ff1f63] active:scale-[0.98]"
          >
            {exporting ? <Loader2 className="size-4 animate-spin" /> : <Film className="size-4" />}
            {exporting ? `${Math.round(exporting.p * 100)}%` : <><span className="hidden sm:inline">Download</span> {isMov ? "MOV" : "MP4"}</>}
          </Button>
        </div>
      </div>
      {exporting && (
        <div data-testid="export-progress" className="space-y-1">
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#1A1A22]">
            <div className="h-full bg-gradient-to-r from-[#00F2EA] to-[#FF004F] transition-[width] duration-200" style={{ width: `${Math.round(exporting.p * 100)}%` }} />
          </div>
          <p className="font-mono text-[11px] text-zinc-400" data-testid="export-progress-stage">{exporting.stage}… {Math.round(exporting.p * 100)}%</p>
        </div>
      )}

      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent data-testid="export-confirm-dialog">
          <DialogHeader>
            <DialogTitle>{noCredits ? "No pop-up credits left" : `Download ${isMov ? "transparent MOV" : "MP4"}?`}</DialogTitle>
            <DialogDescription>
              {noCredits
                ? "Activate another license key to download more pop-ups. Editing and previews stay free."
                : a?.unlimited
                  ? "You have an unlimited license, so no credit will be used."
                  : `This uses 1 pop-up credit (you have ${creditsLabel(a)}). Credits are only used once the video is created successfully.`}
            </DialogDescription>
          </DialogHeader>
          <p className="text-xs text-zinc-500">
            {isMov
              ? "1400×1200 · 30fps · ProRes 4444 with alpha (.mov) — MP4 can’t store transparency."
              : `1400×1200 · 30fps · H.264 MP4 · ${settings.background === "green" ? "green screen background, same as the reference" : "black background"}.`}
          </p>
          <DialogFooter>
            {noCredits ? (
              <Link to="/license" data-testid="export-confirm-add-key-link" className="inline-flex h-9 items-center justify-center rounded-md bg-[#FF004F] px-4 text-sm font-semibold text-white">
                Add a license key
              </Link>
            ) : (
              <Button data-testid="export-confirm-btn" onClick={runExport} className="bg-[#FF004F] text-white hover:bg-[#ff1f63]">
                <Download className="size-4" /> Create & download
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
