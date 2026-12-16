import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Infinity as InfinityIcon, Loader2, Minus, Plus, Search, ShieldOff, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import ConfirmDialog from "@/components/admin/ConfirmDialog";
import { StatusBadge } from "@/components/admin/KeysTable";
import { apiGet, apiPost, errorMessage } from "@/lib/api";
import { fmtDate, licenseLabel, type AdminUser, type AdminUserDetail } from "@/lib/types";

const input = "h-10 rounded-lg border border-[#2E2E3D] bg-[#0A0A0F] px-3 text-sm text-white outline-none focus:border-[#00F2EA]";

type Pending = { title: string; description: string; label: string; destructive: boolean; run: () => Promise<unknown> } | null;

export function UserDetailSheet({ userId, onClose }: { userId: string | null; onClose: () => void }) {
  const qc = useQueryClient();
  const [amount, setAmount] = useState(1);
  const [pending, setPending] = useState<Pending>(null);
  const detail = useQuery({
    queryKey: ["admin", "user", userId],
    queryFn: () => apiGet<AdminUserDetail>(`/admin/users/${userId}`),
    enabled: !!userId,
  });
  const u = detail.data?.user;

  const act = (fn: () => Promise<unknown>, ok: string) => async () => {
    try {
      await fn();
      toast.success(ok);
      void qc.invalidateQueries({ queryKey: ["admin"] });
    } catch (e) {
      toast.error("Action failed", { description: errorMessage(e) });
    }
  };
  const credits = (delta: number) => act(() => apiPost(`/admin/users/${userId}/credits`, { delta }), `${delta > 0 ? "Added" : "Removed"} ${Math.abs(delta)} credit(s)`);

  return (
    <Sheet open={!!userId} onOpenChange={(o) => !o && onClose()}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-xl" data-testid="admin-user-detail-sheet">
        <SheetHeader>
          <SheetTitle className="font-mono text-base">{userId}</SheetTitle>
          <SheetDescription>Device user · created {fmtDate(u?.created_at)} · last seen {fmtDate(u?.last_seen)}</SheetDescription>
        </SheetHeader>
        {detail.isPending ? (
          <Loader2 className="mx-auto mt-10 size-6 animate-spin text-zinc-500" />
        ) : u ? (
          <div className="space-y-6 px-4 pb-8">
            <div className="grid grid-cols-3 gap-3">
              <div className="rounded-lg border border-[#272732] p-3">
                <p className="text-[11px] uppercase tracking-wider text-zinc-500">Balance</p>
                <p className="font-heading text-2xl font-bold text-[#00F2EA]" data-testid="admin-user-balance">{u.unlimited ? "Unlimited" : u.credits}</p>
              </div>
              <div className="rounded-lg border border-[#272732] p-3">
                <p className="text-[11px] uppercase tracking-wider text-zinc-500">Exports</p>
                <p className="font-heading text-2xl font-bold">{u.exports_used}</p>
              </div>
              <div className="rounded-lg border border-[#272732] p-3">
                <p className="text-[11px] uppercase tracking-wider text-zinc-500">Access</p>
                <p className={`font-heading text-lg font-bold ${u.access_revoked ? "text-[#FF8090]" : "text-[#34D399]"}`} data-testid="admin-user-access">{u.access_revoked ? "Revoked" : "Active"}</p>
              </div>
            </div>

            <div className="space-y-3 rounded-lg border border-[#272732] p-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-zinc-400">Adjust pop-up credits</p>
              <div className="flex flex-wrap gap-2">
                <input type="number" min={1} max={100000} value={amount} data-testid="admin-credit-amount-input"
                  onChange={(e) => setAmount(Math.max(1, parseInt(e.target.value || "1", 10)))} className={`${input} min-w-20 flex-1`} />
                <Button className="min-h-10 flex-1" variant="secondary" data-testid="admin-grant-credit-action-btn" onClick={credits(amount)}><Plus className="size-4" /> Add</Button>
                <Button className="min-h-10 flex-1" variant="outline" data-testid="admin-remove-credit-action-btn"
                  onClick={() => setPending({ title: `Remove ${amount} credit(s)?`, description: "Credits can't go below zero.", label: "Remove credits", destructive: true, run: credits(-amount) })}>
                  <Minus className="size-4" /> Remove
                </Button>
              </div>
              <div className="flex flex-wrap gap-2 pt-1">
                {u.admin_unlimited || u.unlimited ? (
                  <Button variant="outline" className="text-[#FF8090]" data-testid="admin-remove-unlimited-btn"
                    onClick={() => setPending({ title: "Remove unlimited access?", description: "This also revokes any unlimited keys this user redeemed.", label: "Remove unlimited", destructive: true, run: act(() => apiPost(`/admin/users/${userId}/unlimited`, { enabled: false }), "Unlimited access removed") })}>
                    <InfinityIcon className="size-4" /> Remove unlimited
                  </Button>
                ) : (
                  <Button variant="secondary" data-testid="admin-grant-unlimited-btn" onClick={act(() => apiPost(`/admin/users/${userId}/unlimited`, { enabled: true }), "Unlimited access granted")}>
                    <InfinityIcon className="size-4" /> Grant unlimited
                  </Button>
                )}
                {u.access_revoked ? (
                  <Button variant="secondary" data-testid="admin-restore-access-btn" onClick={act(() => apiPost(`/admin/users/${userId}/access`, { enabled: true }), "Access restored")}>
                    <ShieldCheck className="size-4" /> Restore access
                  </Button>
                ) : (
                  <Button variant="destructive" data-testid="admin-revoke-access-btn"
                    onClick={() => setPending({ title: "Revoke this user's license access?", description: "Their devices lose access to the editor and downloads until you restore it.", label: "Revoke access", destructive: true, run: act(() => apiPost(`/admin/users/${userId}/access`, { enabled: false }), "Access revoked") })}>
                    <ShieldOff className="size-4" /> Revoke access
                  </Button>
                )}
              </div>
            </div>

            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-zinc-400">Redeemed licenses</p>
              <ul className="divide-y divide-[#272732] rounded-lg border border-[#272732]" data-testid="admin-user-licenses">
                {detail.data!.licenses.map((l) => (
                  <li key={l.id} className="flex items-center justify-between px-3 py-2 text-sm">
                    <span><span className="font-mono">{l.key_hint}</span> <span className="text-zinc-500">· {licenseLabel(l.license_type)}</span></span>
                    <StatusBadge l={l} />
                  </li>
                ))}
                {!detail.data!.licenses.length && <li className="px-3 py-2 text-sm text-zinc-500">None</li>}
              </ul>
            </div>

            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-zinc-400">Devices ({detail.data!.devices.length})</p>
              <ul className="space-y-1 text-xs text-zinc-400">
                {detail.data!.devices.map((d) => <li key={d.id} className="truncate">{fmtDate(d.created_at)} · {d.user_agent || "unknown device"}</li>)}
              </ul>
            </div>

            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-zinc-400">Activation history</p>
              <ul className="space-y-2" data-testid="admin-user-history">
                {detail.data!.history.map((h) => (
                  <li key={h.id} className="rounded-md bg-[#0A0A0F] px-3 py-2 text-xs">
                    <span className="font-semibold text-zinc-200">{h.event.replace(/_/g, " ")}</span>
                    <span className="text-zinc-500"> · {fmtDate(h.created_at)}</span>
                    {h.detail && <p className="text-zinc-400">{h.detail}</p>}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        ) : (
          <p className="p-4 text-sm text-[#FF8090]">{errorMessage(detail.error)}</p>
        )}
        <ConfirmDialog open={!!pending} onOpenChange={(o) => !o && setPending(null)} title={pending?.title ?? ""} description={pending?.description ?? ""}
          confirmLabel={pending?.label ?? "Confirm"} destructive={pending?.destructive} onConfirm={() => pending?.run()} />
      </SheetContent>
    </Sheet>
  );
}

export default function UsersPanel({ onOpenUser }: { onOpenUser: (id: string) => void }) {
  const [q, setQ] = useState("");
  const list = useQuery({ queryKey: ["admin", "users", q], queryFn: () => apiGet<AdminUser[]>(`/admin/users?q=${encodeURIComponent(q)}`) });
  return (
    <div className="space-y-4">
      <div className="relative max-w-md">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-500" />
        <input data-testid="admin-users-search-input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="User ID or a full license key" className={`${input} w-full pl-9`} />
      </div>
      <div className="space-y-3 md:hidden">
        {list.isPending && <div className="rounded-xl border border-[#272732] bg-[#0E0E14] py-8 text-center"><Loader2 className="mx-auto size-5 animate-spin text-zinc-500" /></div>}
        {list.data?.length === 0 && <div className="rounded-xl border border-[#272732] bg-[#0E0E14] p-4 text-center text-sm text-zinc-500">No users yet.</div>}
        {list.data?.map((u) => (
          <button
            type="button"
            key={u.user_id}
            data-testid="admin-user-mobile-card"
            aria-label={`View user ${u.user_id}`}
            onClick={() => onOpenUser(u.user_id)}
            className="w-full space-y-3 rounded-xl border border-[#272732] bg-[#0E0E14] p-4 text-left transition-colors hover:bg-[#171722]"
          >
            <div className="flex items-start justify-between gap-3">
              <span className="min-w-0 break-all font-mono text-xs text-[#00F2EA]">{u.user_id}</span>
              {u.access_revoked ? <Badge variant="destructive">Revoked</Badge> : <Badge className="bg-[#10B981]/15 text-[#34D399]">Active</Badge>}
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div><p className="text-zinc-500">Balance</p><p className="mt-0.5 font-semibold text-zinc-200">{u.unlimited ? "Unlimited" : `${u.credits} credits`}</p></div>
              <div><p className="text-zinc-500">Devices</p><p className="mt-0.5 text-zinc-200">{u.device_count}</p></div>
              <div><p className="text-zinc-500">Keys · exports</p><p className="mt-0.5 text-zinc-200">{u.license_count} · {u.exports_used}</p></div>
              <div><p className="text-zinc-500">Last seen</p><p className="mt-0.5 text-zinc-200">{fmtDate(u.last_seen)}</p></div>
            </div>
          </button>
        ))}
      </div>

      <div className="hidden rounded-xl border border-[#272732] bg-[#0E0E14] md:block">
        <Table data-testid="admin-users-data-table">
          <TableHeader>
            <TableRow>
              <TableHead>User</TableHead>
              <TableHead>Balance</TableHead>
              <TableHead>Keys</TableHead>
              <TableHead>Devices</TableHead>
              <TableHead>Exports</TableHead>
              <TableHead>Last seen</TableHead>
              <TableHead>Access</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {list.isPending && <TableRow><TableCell colSpan={7} className="py-8 text-center"><Loader2 className="mx-auto size-5 animate-spin text-zinc-500" /></TableCell></TableRow>}
            {list.data?.length === 0 && <TableRow><TableCell colSpan={7} className="py-8 text-center text-zinc-500">No users yet.</TableCell></TableRow>}
            {list.data?.map((u) => (
              <TableRow key={u.user_id} className="cursor-pointer hover:bg-[#171722]" data-testid="admin-user-row" onClick={() => onOpenUser(u.user_id)}>
                <TableCell className="font-mono text-xs text-[#00F2EA]">{u.user_id.slice(0, 13)}…</TableCell>
                <TableCell className="font-semibold">{u.unlimited ? "Unlimited" : u.credits}</TableCell>
                <TableCell>{u.license_count}</TableCell>
                <TableCell>{u.device_count}</TableCell>
                <TableCell>{u.exports_used}</TableCell>
                <TableCell className="text-xs text-zinc-400">{fmtDate(u.last_seen)}</TableCell>
                <TableCell>{u.access_revoked ? <Badge variant="destructive">Revoked</Badge> : <Badge className="bg-[#10B981]/15 text-[#34D399]">Active</Badge>}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
