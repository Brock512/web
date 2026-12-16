import { apiGet, ApiError, apiUpload } from "@/lib/api";
import type { AccountStatus } from "@/lib/types";

export type Anchor = "left" | "center";

/** Mirrors backend models/license.py ExportSettings. The pop-up itself is rendered on the server only. */
export interface PopupSettings {
  username: string;
  pfpSize: number;
  pfpZoom: number;
  pfpPanX: number;
  pfpPanY: number;
  pfpOffsetX: number;
  pfpOffsetY: number;
  widthAdjust: number;
  height: number;
  scale: number;
  posX: number;
  posY: number;
  anchor: Anchor;
}

export const DEFAULT_SETTINGS: PopupSettings = {
  username: "arreezona",
  pfpSize: 73,
  pfpZoom: 1,
  pfpPanX: 0,
  pfpPanY: 0,
  pfpOffsetX: 0,
  pfpOffsetY: 0,
  widthAdjust: 0,
  height: 118,
  scale: 1,
  posX: 0,
  posY: 0,
  anchor: "left",
};

export function pickSettings(raw: Partial<PopupSettings> & Record<string, unknown>): PopupSettings {
  const out = { ...DEFAULT_SETTINGS };
  for (const k of Object.keys(DEFAULT_SETTINGS) as Array<keyof PopupSettings>) {
    if (raw[k] !== undefined && typeof raw[k] === typeof DEFAULT_SETTINGS[k]) (out as Record<string, unknown>)[k] = raw[k];
  }
  return out;
}

function dataUrlToBlob(url: string): Blob {
  const [head, body] = url.split(",");
  const mime = /data:([^;]+)/.exec(head)?.[1] ?? "image/png";
  const bin = atob(body);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: mime });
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

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

async function wakeExportServer(onReady: () => void): Promise<void> {
  let lastError: unknown;
  for (let attempt = 0; attempt < 9; attempt += 1) {
    try {
      const account = await apiGet<AccountStatus>("/license/me");
      if (!account.active) {
        const message = account.access_revoked
          ? "License access for this device has been revoked."
          : account.exhausted
            ? "No pop-up credits remain. Activate another key before exporting."
            : "Activate a license key before exporting.";
        throw new ApiError(account.access_revoked ? 403 : 402, { detail: message });
      }
      onReady();
      return;
    } catch (err) {
      if (err instanceof ApiError && ![502, 503, 504].includes(err.status)) throw err;
      if (!(err instanceof ApiError) && !(err instanceof TypeError)) throw err;
      lastError = err;
      if (attempt < 8) await wait(Math.min(10_000, 1_000 * 2 ** attempt));
    }
  }
  throw lastError ?? new Error("The video server did not become available.");
}

/** The server checks the license, renders the MP4 and spends one credit once the file exists. */
export async function exportVideo(
  s: PopupSettings,
  pfpUrl: string | null,
  onServerReady: () => void = () => {},
): Promise<{ blob: Blob; remaining: string | null }> {
  await wakeExportServer(onServerReady);
  const form = new FormData();
  form.append("settings", JSON.stringify(s));
  if (pfpUrl) form.append("pfp", dataUrlToBlob(pfpUrl), "pfp.png");
  const res = await apiUpload("/exports", form);
  return { blob: await res.blob(), remaining: res.headers.get("X-Credits-Remaining") };
}
