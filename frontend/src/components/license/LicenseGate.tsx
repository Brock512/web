import { Loader2, Lock } from "lucide-react";
import LicenseKeyForm from "@/components/license/LicenseKeyForm";
import BrandMark from "@/components/layout/BrandMark";
import { useAccount } from "@/lib/account";

/** Renders children only for a device with a server-validated, active license. */
export default function LicenseGate({ children }: { children: React.ReactNode }) {
  const account = useAccount();

  if (account.isPending) {
    return (
      <div className="grid min-h-dvh place-items-center bg-[#09090D]" data-testid="license-gate-loading">
        <Loader2 className="size-8 animate-spin text-[#00F2EA]" />
      </div>
    );
  }
  if (account.data?.active && !account.isError) return <>{children}</>;

  const revoked = account.data?.access_revoked;
  const exhausted = account.data?.exhausted && !revoked;
  return (
    <div className="relative min-h-dvh overflow-hidden bg-[#09090D] text-white" data-testid="license-gate">
      <div className="pointer-events-none absolute -left-40 top-10 size-[520px] rounded-full bg-[#00F2EA]/10 blur-[120px]" />
      <div className="pointer-events-none absolute -right-40 bottom-0 size-[520px] rounded-full bg-[#FF004F]/10 blur-[120px]" />
      <div className="relative mx-auto grid min-h-dvh max-w-6xl items-center gap-12 px-5 py-12 lg:grid-cols-[1.1fr_1fr] lg:px-10">
        <div className="rise-in space-y-6">
          <BrandMark />
          <h1 className="font-heading text-4xl font-bold leading-[1.05] tracking-tight sm:text-5xl">
            Your TikTok follow pop&#8209;up,
            <br />
            <span className="glitch-text">frame-perfect.</span>
          </h1>
          <p className="max-w-md text-base leading-relaxed text-zinc-400">
            Enter your license key to unlock the studio. Your key is linked to this device, so you won’t need to enter it again.
          </p>
          <div className="hidden max-w-md items-center gap-3 rounded-xl border border-[#272732] bg-[#121217]/70 p-4 text-sm text-zinc-400 lg:flex">
            <Lock className="size-4 shrink-0 text-[#00F2EA]" />
            Each key works once. Every MP4 download uses one pop-up credit, and your pop-up is shown once it has been created.
          </div>
        </div>
        <div className="rise-in rounded-2xl border border-[#272732] bg-[#121218]/95 p-6 shadow-[0_30px_80px_-20px_rgba(0,0,0,0.8)] backdrop-blur sm:p-8" style={{ animationDelay: "80ms" }}>
          <h2 className="font-heading text-2xl font-bold tracking-tight">Activate your license</h2>
          <p className="mb-6 mt-1 text-sm text-zinc-400">Keys look like XXXX-XXXX-XXXX-XXXX.</p>
          {revoked && (
            <div data-testid="license-access-revoked" className="mb-4 rounded-lg border border-[#FF445A]/40 bg-[#FF445A]/10 px-4 py-3 text-sm text-[#FF8090]">
              License access for this device has been revoked by an administrator.
            </div>
          )}
          {exhausted && (
            <div data-testid="license-credits-exhausted" className="mb-4 rounded-lg border border-[#00F2EA]/40 bg-[#00F2EA]/10 px-4 py-3 text-sm text-[#7FF7F2]">
              You’ve used all the pop-ups on your license. Activate a new license key to keep creating.
            </div>
          )}
          {account.isError && (
            <div data-testid="license-gate-offline" className="mb-4 rounded-lg border border-[#F59E0B]/40 bg-[#F59E0B]/10 px-4 py-3 text-sm text-[#FBBF24]">
              We couldn’t reach the license server. Check your connection and try again.
            </div>
          )}
          <LicenseKeyForm />
        </div>
      </div>
    </div>
  );
}
