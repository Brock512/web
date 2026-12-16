import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check, Copy, KeyRound, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { apiPost, errorMessage } from "@/lib/api";
import { LICENSE_TYPES, licenseLabel, type GenerateResponse, type GeneratedKey, type LicenseType } from "@/lib/types";

const input = "h-10 w-full rounded-lg border border-[#2E2E3D] bg-[#0A0A0F] px-3 text-sm text-white outline-none focus:border-[#00F2EA]";

export default function GeneratePanel() {
  const qc = useQueryClient();
  const [type, setType] = useState<LicenseType>("1");
  const [count, setCount] = useState(1);
  const [expires, setExpires] = useState("");
  const [deviceLimit, setDeviceLimit] = useState(1);
  const [keys, setKeys] = useState<GeneratedKey[]>([]);
  const [copied, setCopied] = useState<string | null>(null);

  const gen = useMutation({
    mutationFn: () =>
      apiPost<GenerateResponse>("/admin/licenses/generate", {
        license_type: type,
        count,
        device_limit: deviceLimit,
        expires_at: expires ? new Date(`${expires}T23:59:59`).toISOString() : null,
      }),
    onSuccess: (r) => {
      setKeys(r.keys);
      toast.success(`${r.keys.length} key${r.keys.length === 1 ? "" : "s"} generated`, { description: "Copy them now — full keys are only shown once." });
      void qc.invalidateQueries({ queryKey: ["admin"] });
    },
    onError: (e) => toast.error("Generation failed", { description: errorMessage(e) }),
  });

  const copy = async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(id);
      setTimeout(() => setCopied(null), 1500);
    } catch {
      toast.error("Clipboard unavailable — select and copy the key manually.");
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[360px_1fr]">
      <form
        className="space-y-4 rounded-xl border border-[#272732] bg-[#121217] p-5"
        onSubmit={(e) => {
          e.preventDefault();
          gen.mutate();
        }}
      >
        <div className="space-y-2">
          <label className="text-xs font-semibold uppercase tracking-wider text-zinc-400" htmlFor="gen-type">License type</label>
          <select id="gen-type" data-testid="admin-key-type-select" value={type} onChange={(e) => setType(e.target.value as LicenseType)} className={input}>
            {LICENSE_TYPES.map((t) => (
              <option key={t} value={t}>{licenseLabel(t)}{t === "unlimited" ? "" : ` (${t} credit${t === "1" ? "" : "s"})`}</option>
            ))}
          </select>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-2">
            <label className="text-xs font-semibold uppercase tracking-wider text-zinc-400" htmlFor="gen-count">How many keys</label>
            <input id="gen-count" data-testid="admin-bulk-count-input" type="number" min={1} max={100} value={count}
              onChange={(e) => setCount(Math.max(1, Math.min(100, parseInt(e.target.value || "1", 10))))} className={input} />
          </div>
          <div className="space-y-2">
            <label className="text-xs font-semibold uppercase tracking-wider text-zinc-400" htmlFor="gen-devices">Device limit</label>
            <input id="gen-devices" data-testid="admin-device-limit-input" type="number" min={1} max={10} value={deviceLimit}
              onChange={(e) => setDeviceLimit(Math.max(1, Math.min(10, parseInt(e.target.value || "1", 10))))} className={input} />
          </div>
        </div>
        <p className="text-xs leading-relaxed text-zinc-500">Choose how many phones or computers can activate each new key (1–10). You can change the limit for existing keys under Licenses.</p>
        <div className="space-y-2">
          <label className="text-xs font-semibold uppercase tracking-wider text-zinc-400" htmlFor="gen-expires">Expires (optional)</label>
          <input id="gen-expires" data-testid="admin-expiry-input" type="date" value={expires} onChange={(e) => setExpires(e.target.value)} className={input} />
        </div>
        <Button type="submit" data-testid="admin-generate-key-btn" disabled={gen.isPending} className="h-11 w-full bg-[#FF004F] font-semibold text-white hover:bg-[#ff1f63]">
          {gen.isPending ? <Loader2 className="size-4 animate-spin" /> : <KeyRound className="size-4" />}
          Generate {count > 1 ? `${count} keys` : "key"}
        </Button>
      </form>

      <div className="rounded-xl border border-[#272732] bg-[#121217] p-5" data-testid="admin-generated-keys">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h3 className="font-heading text-lg font-bold">Generated keys</h3>
          {keys.length > 1 && (
            <Button size="sm" variant="secondary" data-testid="admin-copy-all-keys-btn" onClick={() => copy(keys.map((k) => `${k.key}  ${licenseLabel(k.license_type)}`).join("\n"), "all")}>
              {copied === "all" ? <Check className="size-4" /> : <Copy className="size-4" />} Copy all
            </Button>
          )}
        </div>
        {keys.length === 0 ? (
          <p className="text-sm text-zinc-500">New keys appear here. For security, the full key is only shown once — the database stores a hash.</p>
        ) : (
          <ul className="max-h-[420px] space-y-2 overflow-y-auto pr-1">
            {keys.map((k) => (
              <li key={k.id} className="flex items-center justify-between gap-3 rounded-lg border border-[#272732] bg-[#0A0A0F] px-3 py-2" data-testid="admin-generated-key-row">
                <div className="min-w-0">
                  <p className="select-all font-mono text-sm tracking-wider text-[#00F2EA]" data-testid="admin-generated-key-value">{k.key}</p>
                  <p className="text-xs text-zinc-500">{licenseLabel(k.license_type)}</p>
                </div>
                <Button size="icon-sm" variant="ghost" aria-label="Copy key" data-testid="admin-copy-key-btn" onClick={() => copy(k.key, k.id)}>
                  {copied === k.id ? <Check className="size-4 text-[#10B981]" /> : <Copy className="size-4" />}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
