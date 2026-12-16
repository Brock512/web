import { useCallback, useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { EyeOff, Film, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import HeaderNav from "@/components/layout/HeaderNav";
import ControlsPanel from "@/components/editor/ControlsPanel";
import ExportDialog from "@/components/editor/ExportDialog";
import { Button } from "@/components/ui/button";
import { ACCOUNT_KEY, creditsLabel, useAccount } from "@/lib/account";
import { DEFAULT_SETTINGS, pickSettings, type PopupSettings } from "@/lib/popup/settings";

const SETTINGS_KEY = "tokpop.settings.v1";
const PFP_KEY = "tokpop.pfp.v1";

function loadSettings(): PopupSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) return pickSettings(JSON.parse(raw) as Record<string, unknown>);
  } catch {
    /* ignore */
  }
  return DEFAULT_SETTINGS;
}

/** Downscale the upload to 512px (aspect preserved) so it stays crisp and fits in local storage. */
function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const max = 512;
      const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement("canvas");
      c.width = Math.round(img.naturalWidth * k);
      c.height = Math.round(img.naturalHeight * k);
      const ctx = c.getContext("2d")!;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL("image/png"));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("bad image"));
    };
    img.src = url;
  });
}

export default function Studio() {
  const [settings, setSettings] = useState<PopupSettings>(loadSettings);
  const [pfpUrl, setPfpUrl] = useState<string | null>(() => localStorage.getItem(PFP_KEY));
  const [exportOpen, setExportOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const account = useAccount();
  const qc = useQueryClient();
  const a = account.data;

  useEffect(() => {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  }, [settings]);

  const update = useCallback((patch: Partial<PopupSettings>) => setSettings((s) => ({ ...s, ...patch })), []);
  const locked = exportOpen;
  const canDownload = settings.username.trim().replace(/^@+/, "").length > 0;

  const onPfpFile = async (file: File) => {
    if (!file.type.startsWith("image/")) {
      toast.error("Please choose an image file.");
      return;
    }
    try {
      const url = await fileToDataUrl(file);
      setPfpUrl(url);
      try {
        localStorage.setItem(PFP_KEY, url);
      } catch {
        /* storage full: keep it for this session only */
      }
      toast.success("Profile picture updated");
    } catch {
      toast.error("That image couldn’t be read.");
    }
  };

  return (
    <div className="min-h-dvh bg-[#09090D] text-white">
      <HeaderNav />
      <main className="mx-auto grid max-w-[1400px] grid-cols-12">
        <section className="col-span-12 border-b border-[#272732] p-4 sm:p-6 lg:col-span-7 lg:border-b-0 lg:p-8 xl:col-span-8">
          <div className="lg:sticky lg:top-20">
            <div data-testid="studio-locked-stage" className="relative overflow-hidden rounded-2xl border border-[#272732] bg-[#0E0E14] p-6 sm:p-10">
              <div className="pointer-events-none absolute -right-24 -top-24 size-80 rounded-full bg-[#00F2EA]/10 blur-[90px]" />
              <div className="pointer-events-none absolute -bottom-28 -left-16 size-80 rounded-full bg-[#FF004F]/10 blur-[90px]" />
              <div className="relative space-y-6">
                <span className="inline-flex items-center gap-2 rounded-full border border-[#272732] bg-[#121217] px-3 py-1 text-xs font-semibold text-zinc-300">
                  <EyeOff className="size-3.5 text-[#00F2EA]" /> No live preview
                </span>
                <h1 className="max-w-lg font-heading text-3xl font-bold leading-tight tracking-tight sm:text-4xl">
                  Set your name and picture, then download your pop-up.
                </h1>
                <p className="max-w-lg text-sm leading-relaxed text-zinc-400">
                  Your pop-up is created on our server and appears only once you download it, on a green screen exactly like the reference.
                </p>

                <div className="flex max-w-md items-center gap-4 rounded-xl border border-[#272732] bg-[#09090D]/80 p-4">
                  <div className="size-14 shrink-0 overflow-hidden rounded-full border border-[#272732] bg-[#1A1A22]">
                    {pfpUrl ? <img src={pfpUrl} alt="Profile" className="size-full object-cover" data-testid="studio-summary-pfp" /> : null}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate font-heading text-lg font-bold" data-testid="studio-summary-username">@{settings.username.replace(/^@+/, "") || "username"}</p>
                    <p className="text-xs text-zinc-500" data-testid="studio-summary-credits">{creditsLabel(a)} left on this license</p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-4">
                  <Button
                    size="lg"
                    data-testid="export-mp4-download-btn"
                    disabled={!canDownload || busy}
                    onClick={() => setExportOpen(true)}
                    className="h-12 bg-[#FF004F] px-6 text-base font-semibold text-white transition-[transform,background-color] duration-150 hover:bg-[#ff1f63] active:scale-[0.98]"
                  >
                    <Film className="size-5" /> Download MP4
                  </Button>
                  <span className="flex items-center gap-1.5 text-xs text-zinc-500">
                    <ShieldCheck className="size-3.5 text-[#00F2EA]" /> {a?.unlimited ? "Unlimited — no credit used" : "Uses 1 pop-up credit"}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>
        <aside className="col-span-12 bg-[#121217] p-4 sm:p-6 lg:col-span-5 lg:min-h-[calc(100dvh-3.5rem)] lg:border-l lg:border-[#272732] xl:col-span-4">
          <h2 className="mb-1 font-heading text-2xl font-bold tracking-tight">Follow pop-up</h2>
          <p className="mb-5 text-sm text-zinc-400">These settings are used when your MP4 is created.</p>
          <fieldset disabled={locked} className="disabled:opacity-60" data-testid="editor-fieldset">
            <ControlsPanel
              settings={settings}
              update={update}
              pfpPreview={pfpUrl}
              onPfpFile={onPfpFile}
              onPfpClear={() => {
                setPfpUrl(null);
                localStorage.removeItem(PFP_KEY);
              }}
              onReset={() => {
                setSettings({ ...DEFAULT_SETTINGS, username: settings.username });
                toast("Reset to the reference settings");
              }}
            />
          </fieldset>
        </aside>
      </main>
      <ExportDialog
        open={exportOpen}
        account={a}
        settings={settings}
        pfpUrl={pfpUrl}
        onBusyChange={setBusy}
        onClose={(refreshAccount) => {
          setExportOpen(false);
          if (refreshAccount) {
            // Re-check only after success or an auth/credit response that changes access.
            void qc.invalidateQueries({ queryKey: ACCOUNT_KEY });
          }
        }}
      />
    </div>
  );
}
