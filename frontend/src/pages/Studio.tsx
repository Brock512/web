import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import HeaderNav from "@/components/layout/HeaderNav";
import ControlsPanel from "@/components/editor/ControlsPanel";
import PreviewStage from "@/components/editor/PreviewStage";
import {
  DEFAULT_SETTINGS, computeLayout, loadPopupFonts,
  type PfpSource, type PopupSettings,
} from "@/lib/popup/renderer";

const SETTINGS_KEY = "tokpop.settings.v1";
const PFP_KEY = "tokpop.pfp.v1";

function loadSettings(): PopupSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) return { ...DEFAULT_SETTINGS, ...(JSON.parse(raw) as Partial<PopupSettings>) };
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
  const [pfp, setPfp] = useState<PfpSource>({ img: null, w: 0, h: 0 });
  const [fontsReady, setFontsReady] = useState(false);

  useEffect(() => {
    void loadPopupFonts().then(() => setFontsReady(true));
  }, []);

  useEffect(() => {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  }, [settings]);

  useEffect(() => {
    if (!pfpUrl) {
      setPfp({ img: null, w: 0, h: 0 });
      return;
    }
    const img = new Image();
    img.onload = () => setPfp({ img, w: img.naturalWidth, h: img.naturalHeight });
    img.src = pfpUrl;
  }, [pfpUrl]);

  // Layout depends on measured text, so recompute once the pop-up font has loaded.
  const layout = useMemo(() => computeLayout(settings), [settings, fontsReady]); // eslint-disable-line react-hooks/exhaustive-deps

  const update = useCallback((patch: Partial<PopupSettings>) => setSettings((s) => ({ ...s, ...patch })), []);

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
      <main className="mx-auto grid max-w-[1600px] grid-cols-12">
        <section className="col-span-12 border-b border-[#272732] bg-[#09090D] p-3 max-lg:sticky max-lg:top-14 max-lg:z-30 sm:p-4 lg:col-span-7 lg:border-b-0 lg:p-6 xl:col-span-8">
          <div className="lg:sticky lg:top-20">
            <PreviewStage settings={settings} layout={layout} pfp={pfp} fontsReady={fontsReady} onBackground={(background) => update({ background })} />
          </div>
        </section>
        <aside className="col-span-12 bg-[#121217] p-4 sm:p-6 lg:col-span-5 lg:min-h-[calc(100dvh-3.5rem)] lg:border-l lg:border-[#272732] xl:col-span-4">
          <h1 className="mb-1 font-heading text-2xl font-bold tracking-tight">Follow pop-up</h1>
          <p className="mb-5 text-sm text-zinc-400">Changes show in the preview instantly. Downloads match the preview exactly.</p>
          <ControlsPanel
            settings={settings}
            update={update}
            autoFit={layout.autoFit}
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
        </aside>
      </main>
    </div>
  );
}
