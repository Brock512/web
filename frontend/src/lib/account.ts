import { useQuery } from "@tanstack/react-query";
import { apiGet } from "@/lib/api";
import type { AccountStatus } from "@/lib/types";

export const ACCOUNT_KEY = ["license", "me"] as const;

export function useAccount() {
  return useQuery({
    queryKey: ACCOUNT_KEY,
    queryFn: () => apiGet<AccountStatus>("/license/me"),
    staleTime: 15_000,
    // Re-checked after each export instead; a focus refetch must not close a just-paid result dialog.
    refetchOnWindowFocus: false,
    retry: 1,
  });
}

export function creditsLabel(a: AccountStatus | undefined): string {
  if (!a) return "—";
  if (a.unlimited) return "Unlimited";
  return `${a.credits} pop-up${a.credits === 1 ? "" : "s"}`;
}
