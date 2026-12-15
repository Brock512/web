import { Link, useLocation } from "react-router-dom";
import { Infinity as InfinityIcon, Ticket } from "lucide-react";
import BrandMark from "@/components/layout/BrandMark";
import { creditsLabel, useAccount } from "@/lib/account";

export default function HeaderNav() {
  const { data } = useAccount();
  const { pathname } = useLocation();
  return (
    <header className="sticky top-0 z-40 border-b border-[#272732] bg-[#09090D]/85 backdrop-blur-xl" data-testid="app-header">
      <div className="mx-auto flex h-14 max-w-[1600px] items-center justify-between gap-3 px-4 lg:px-6">
        <BrandMark />
        <div className="flex items-center gap-2">
          <Link
            to="/license"
            data-testid="user-credit-balance-badge"
            className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm font-semibold transition-colors duration-150 ${
              pathname === "/license" ? "border-[#00F2EA]/60 bg-[#00F2EA]/10" : "border-[#272732] bg-[#181822] hover:border-[#00F2EA]/50"
            }`}
          >
            {data?.unlimited ? <InfinityIcon className="size-4 text-[#00F2EA]" /> : <Ticket className="size-4 text-[#00F2EA]" />}
            <span className="text-[#00F2EA]" data-testid="user-credit-balance-value">{creditsLabel(data)}</span>
            <span className="hidden text-zinc-500 sm:inline">left</span>
          </Link>
          {pathname !== "/" && (
            <Link to="/" data-testid="nav-studio-link" className="rounded-full px-3 py-1.5 text-sm text-zinc-300 transition-colors hover:text-white">
              Studio
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
