import { useEffect, useRef, useState } from "react";
import { Download, Film, Loader2, Lock } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ApiError, errorMessage } from "@/lib/api";
import { creditsLabel } from "@/lib/account";
import type { AccountStatus } from "@/lib/types";
import { downloadBlob, exportVideo, type PopupSettings } from "@/lib/popup/settings";

type Stage = "confirm" | "rendering" | "done" | "error";
type RenderPhase = "warming" | "rendering";

interface Props {
  open: boolean;
  account: AccountStatus | undefined;
  settings: PopupSettings;
  pfpUrl: string | null;
  onBusyChange: (busy: boolean) => void;
  onClose: (refreshAccount: boolean) => void;
}

const FILE_NAME = "tiktok-follow-popup.mp4";

/** Confirm → server render → the finished (paid) MP4 plays here and downloads. Nothing is shown before. */
export default function ExportDialog({ open, account: a, settings, pfpUrl, onBusyChange, onClose }: Props) {
  const [stage, setStage] = useState<Stage>("confirm");
  const [progress, setProgress] = useState(0);
  const [renderPhase, setRenderPhase] = useState<RenderPhase>("warming");
  const [video, setVideo] = useState<{ blob: Blob; url: string; remaining: string | null } | null>(null);
  const [error, setError] = useState("");
  const [failure, setFailure] = useState<unknown>(null);
  const timer = useRef<number | null>(null);
  const noCredits = !!a && !a.unlimited && a.credits < 1;

  useEffect(() => () => {
    if (timer.current) window.clearInterval(timer.current);
  }, []);
  useEffect(() => () => {
    if (video) URL.revokeObjectURL(video.url);
  }, [video]);

  const reset = () => {
    setStage("confirm");
    setProgress(0);
    setRenderPhase("warming");
    setVideo(null);
    setError("");
    setFailure(null);
  };

  const run = async () => {
    setStage("rendering");
    onBusyChange(true);
    setProgress(0.04);
    setRenderPhase("warming");
    const started = performance.now();
    // Server renders in ~5-10s; ease towards 95% until it answers.
    timer.current = window.setInterval(() => {
      const t = (performance.now() - started) / 1000;
      setProgress(Math.min(0.95, 1 - Math.exp(-t / 4)));
    }, 120);
    try {
      const { blob, remaining } = await exportVideo(settings, pfpUrl, () => setRenderPhase("rendering"));
      setProgress(1);
      setVideo({ blob, url: URL.createObjectURL(blob), remaining });
      setStage("done");
      downloadBlob(blob, FILE_NAME);
    } catch (err) {
      setFailure(err);
      setError(errorMessage(err, "The connection failed before we could confirm the export. Check your credit balance before trying again."));
      setStage("error");
    } finally {
      if (timer.current) window.clearInterval(timer.current);
      timer.current = null;
      onBusyChange(false);
    }
  };

  const close = () => {
    if (stage === "rendering") return;
    const refreshAccount =
      stage === "done" ||
      (failure instanceof ApiError && [401, 402, 403].includes(failure.status));
    reset();
    onClose(refreshAccount);
  };

  const remainingText = !video
    ? ""
    : video.remaining === "unlimited"
      ? "Unlimited license — no credit used."
      : video.remaining === "0"
        ? "That was your last pop-up. Closing this will take you back to activate a new license key."
        : `${video.remaining} pop-up credit${video.remaining === "1" ? "" : "s"} left.`;

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) close(); }}>
      <DialogContent
        data-testid="export-dialog"
        className="max-w-2xl"
      >
        {stage === "confirm" && (
          <>
            <DialogHeader>
              <DialogTitle>{noCredits ? "No pop-up credits left" : "Download MP4?"}</DialogTitle>
              <DialogDescription data-testid="export-confirm-description">
                {noCredits
                  ? "Activate another license key to download more pop-ups."
                  : a?.unlimited
                    ? "You have an unlimited license, so no credit will be used."
                    : `This uses 1 pop-up credit (you have ${creditsLabel(a)}). The pop-up is only shown once it has been created for you.`}
              </DialogDescription>
            </DialogHeader>
            <p className="text-xs text-zinc-500">1400×1200 · 30fps · H.264 MP4 · green screen, same as the reference.</p>
            <DialogFooter>
              {noCredits ? (
                <Link to="/license" data-testid="export-confirm-add-key-link" className="inline-flex h-9 items-center justify-center rounded-md bg-[#FF004F] px-4 text-sm font-semibold text-white">
                  Add a license key
                </Link>
              ) : (
                <Button data-testid="export-confirm-btn" onClick={run} className="bg-[#FF004F] text-white hover:bg-[#ff1f63]">
                  <Download className="size-4" /> Create & download
                </Button>
              )}
            </DialogFooter>
          </>
        )}

        {stage === "rendering" && (
          <div className="space-y-4 py-4" data-testid="export-progress">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2"><Loader2 className="size-5 animate-spin text-[#00F2EA]" /> Creating your pop-up</DialogTitle>
              <DialogDescription>
                {renderPhase === "warming"
                  ? "Waking the free server. This can take up to a minute; keep this page open."
                  : "Rendering on the server. Keep this page open while the MP4 is prepared."}
              </DialogDescription>
            </DialogHeader>
            <div className="h-2 w-full overflow-hidden rounded-full bg-[#1A1A22]">
              <div className="h-full bg-gradient-to-r from-[#00F2EA] to-[#FF004F] transition-[width] duration-150" style={{ width: `${Math.round(progress * 100)}%` }} />
            </div>
            <p role="status" className="font-mono text-xs text-zinc-400" data-testid="export-progress-label">
              {progress >= 0.95
                ? renderPhase === "warming" ? "Waiting for the server…" : "Finishing MP4 and preparing download…"
                : `${Math.round(progress * 100)}%`}
            </p>
          </div>
        )}

        {stage === "done" && video && (
          <>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2"><Film className="size-5 text-[#00F2EA]" /> Your pop-up is ready</DialogTitle>
              <DialogDescription data-testid="export-result-credits">{remainingText}</DialogDescription>
            </DialogHeader>
            <video
              data-testid="export-result-video"
              src={video.url}
              autoPlay
              loop
              muted
              playsInline
              className="w-full rounded-lg border border-[#272732] bg-[#00FF00]"
            />
            <p className="flex items-center gap-2 text-xs text-zinc-500"><Lock className="size-3.5" /> Name and picture are locked for this video. Close to make another.</p>
            <DialogFooter className="gap-2">
              <Button variant="outline" data-testid="export-download-again-btn" onClick={() => downloadBlob(video.blob, FILE_NAME)}>
                <Download className="size-4" /> Save again
              </Button>
              <Button data-testid="export-done-btn" onClick={close} className="bg-[#FF004F] text-white hover:bg-[#ff1f63]">Done</Button>
            </DialogFooter>
          </>
        )}

        {stage === "error" && (
          <>
            <DialogHeader>
              <DialogTitle>Export failed</DialogTitle>
              <DialogDescription data-testid="export-error-message">{error}</DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button variant="outline" data-testid="export-error-close-btn" onClick={close}>Close</Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
