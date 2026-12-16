import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { KeyRound, Loader2, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { apiPost, errorCode, errorMessage, setDeviceSessionToken } from "@/lib/api";
import { ACCOUNT_KEY } from "@/lib/account";
import type { ActivateResponse } from "@/lib/types";

const ALPHABET = /[^A-Za-z0-9]/g;

export function formatKeyInput(raw: string): string {
  const clean = raw.replace(ALPHABET, "").toUpperCase().slice(0, 16);
  return clean.match(/.{1,4}/g)?.join("-") ?? "";
}

const CODE_TITLES: Record<string, string> = {
  invalid: "Invalid key",
  used: "Already redeemed",
  own: "Already active",
  expired: "Key expired",
  revoked: "Key revoked",
  rate: "Too many attempts",
  access_revoked: "Access revoked",
};

/** License key form used by the activation gate and the license page. */
export default function LicenseKeyForm({ compact = false, onActivated }: { compact?: boolean; onActivated?: () => void }) {
  const qc = useQueryClient();
  const [key, setKey] = useState("");
  const [error, setError] = useState<{ title: string; message: string } | null>(null);
  const [shake, setShake] = useState(0);

  const activate = useMutation({
    mutationFn: (k: string) => apiPost<ActivateResponse>("/license/activate", { key: k }),
    onSuccess: (res) => {
      setError(null);
      setKey("");
      if (res.device_token) setDeviceSessionToken(res.device_token);
      qc.setQueryData(ACCOUNT_KEY, res.account);
      void qc.invalidateQueries({ queryKey: ACCOUNT_KEY });
      toast.success("License activated", { description: res.message });
      onActivated?.();
    },
    onError: (err) => {
      const code = errorCode(err) ?? "invalid";
      const message = errorMessage(err, "Could not validate this key. Please try again.");
      setError({ title: CODE_TITLES[code] ?? "Activation failed", message });
      setShake((n) => n + 1);
      toast.error(CODE_TITLES[code] ?? "Activation failed", { description: message });
    },
  });

  const complete = key.replace(/-/g, "").length === 16;

  return (
    <form
      data-testid="license-activation-form"
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (complete && !activate.isPending) activate.mutate(key);
      }}
    >
      <label htmlFor="license-key" className="block font-sans text-xs font-semibold uppercase tracking-wider text-zinc-400">
        License key
      </label>
      <div key={shake} className={`relative ${shake ? "key-shake" : ""}`}>
        <KeyRound className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-zinc-500" />
        <input
          id="license-key"
          data-testid="license-key-input"
          value={key}
          onChange={(e) => {
            setKey(formatKeyInput(e.target.value));
            setError(null);
          }}
          placeholder="XXXX-XXXX-XXXX-XXXX"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          inputMode="text"
          className={`w-full rounded-xl border bg-[#0A0A0F] py-4 pl-12 pr-4 font-mono tracking-[0.18em] text-white placeholder:text-zinc-600 outline-none transition-[border-color,box-shadow] duration-200 ${
            compact ? "text-base" : "text-lg"
          } ${error ? "border-[#FF445A] shadow-[0_0_0_3px_rgba(255,68,90,0.15)]" : "border-[#2E2E3D] focus:border-[#00F2EA] focus:shadow-[0_0_0_3px_rgba(0,242,234,0.15)]"}`}
        />
      </div>
      {error && (
        <div data-testid="license-activation-error" role="alert" className="rise-in rounded-lg border border-[#FF445A]/40 bg-[#FF445A]/10 px-4 py-3 text-sm">
          <p className="font-semibold text-[#FF8090]">{error.title}</p>
          <p className="text-zinc-300">{error.message}</p>
        </div>
      )}
      <Button
        type="submit"
        data-testid="activate-license-submit-btn"
        disabled={!complete || activate.isPending}
        className="h-12 w-full rounded-xl bg-[#FF004F] text-base font-semibold text-white transition-[transform,background-color] duration-150 hover:bg-[#ff1f63] active:scale-[0.98]"
      >
        {activate.isPending ? (
          <>
            <Loader2 className="size-5 animate-spin" /> Validating…
          </>
        ) : (
          <>
            <ShieldCheck className="size-5" /> Activate License
          </>
        )}
      </Button>
    </form>
  );
}
