import { Infinity as InfinityIcon, Ticket } from "lucide-react";
import HeaderNav from "@/components/layout/HeaderNav";
import LicenseKeyForm from "@/components/license/LicenseKeyForm";
import { Badge } from "@/components/ui/badge";
import { useAccount } from "@/lib/account";
import { fmtDate, licenseLabel } from "@/lib/types";

export default function LicensePage() {
  const { data } = useAccount();
  return (
    <div className="min-h-dvh bg-[#09090D] text-white">
      <HeaderNav />
      <main className="mx-auto grid max-w-5xl gap-6 px-4 py-8 sm:px-6 lg:grid-cols-[1fr_1.1fr]">
        <section className="rise-in space-y-6">
          <div className="rounded-2xl border border-[#272732] bg-[#121217] p-6" data-testid="license-status-card">
            <p className="font-sans text-xs font-semibold uppercase tracking-wider text-zinc-400">Available pop-ups</p>
            <div className="mt-2 flex items-center gap-3">
              {data?.unlimited ? <InfinityIcon className="size-9 text-[#00F2EA]" /> : <Ticket className="size-9 text-[#00F2EA]" />}
              <span className="font-heading text-5xl font-bold tracking-tight" data-testid="license-credits-remaining">
                {data?.unlimited ? "Unlimited" : data?.credits ?? 0}
              </span>
            </div>
            <p className="mt-3 text-sm text-zinc-400" data-testid="license-exports-used">
              {data?.exports_used ?? 0} video{data?.exports_used === 1 ? "" : "s"} downloaded on this license
            </p>
          </div>
          <div className="rounded-2xl border border-[#272732] bg-[#121217] p-6">
            <h2 className="font-heading text-xl font-bold tracking-tight">Add another license key</h2>
            <p className="mb-5 mt-1 text-sm text-zinc-400">Credits from every key you redeem are added together.</p>
            <LicenseKeyForm compact />
          </div>
        </section>
        <section className="rise-in rounded-2xl border border-[#272732] bg-[#121217] p-6" style={{ animationDelay: "80ms" }}>
          <h2 className="font-heading text-xl font-bold tracking-tight">Your license keys</h2>
          <ul className="mt-4 divide-y divide-[#272732]" data-testid="license-history-list">
            {(data?.licenses ?? []).map((l) => (
              <li key={l.license_id} className="flex items-center justify-between gap-3 py-3" data-testid="license-history-item">
                <div>
                  <p className="font-mono text-sm text-zinc-200">{l.key_hint}</p>
                  <p className="text-xs text-zinc-500">{licenseLabel(l.license_type)} · redeemed {fmtDate(l.redeemed_at)}</p>
                </div>
                <Badge variant={l.status === "revoked" ? "destructive" : "secondary"}>{l.status === "revoked" ? "Revoked" : "Active"}</Badge>
              </li>
            ))}
            {!data?.licenses.length && <li className="py-3 text-sm text-zinc-500">No keys yet.</li>}
          </ul>
        </section>
      </main>
    </div>
  );
}
