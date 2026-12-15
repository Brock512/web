import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Ban, CalendarPlus, Loader2, Search, UserRound } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import ConfirmDialog from "@/components/admin/ConfirmDialog";
import { apiGet, apiPatch, apiPost, errorMessage } from "@/lib/api";
import { LICENSE_TYPES, fmtDate, licenseLabel, type AdminLicense } from "@/lib/types";

const input = "h-10 rounded-lg border border-[#2E2E3D] bg-[#0A0A0F] px-3 text-sm text-white outline-none focus:border-[#00F2EA]";

export function StatusBadge({ l }: { l: AdminLicense }) {
  if (l.status === "revoked") return <Badge variant="destructive" data-testid="license-status-badge">Revoked</Badge>;
  if (l.status === "redeemed") return <Badge className="bg-[#10B981]/15 text-[#34D399]" data-testid="license-status-badge">Redeemed</Badge>;
  if (l.expired) return <Badge variant="outline" className="text-zinc-400" data-testid="license-status-badge">Expired</Badge>;
  return <Badge variant="secondary" className="text-[#00F2EA]" data-testid="license-status-badge">Unused</Badge>;
}

function EditLicenseDialog({ lic, onClose }: { lic: AdminLicense | null; onClose: () => void }) {
  const qc = useQueryClient();
  const [date, setDate] = useState("");
  const [days, setDays] = useState(30);
  const [limit, setLimit] = useState(1);
  const [lastId, setLastId] = useState<string | null>(null);
  if (lic && lic.id !== lastId) {
    setLastId(lic.id);
    setDate(lic.expires_at ? lic.expires_at.slice(0, 10) : "");
    setLimit(lic.device_limit);
  }
  const done = (msg: string) => {
    toast.success(msg);
    void qc.invalidateQueries({ queryKey: ["admin"] });
    onClose();
  };
  const fail = (e: unknown) => toast.error("Update failed", { description: errorMessage(e) });
  const save = useMutation({
    mutationFn: () =>
      apiPatch<AdminLicense>(`/admin/licenses/${lic!.id}`, {
        expires_at: date ? new Date(`${date}T23:59:59`).toISOString() : null,
        clear_expiry: !date,
        device_limit: limit,
      }),
    onSuccess: () => done("License updated"),
    onError: fail,
  });
  const extend = useMutation({
    mutationFn: () => apiPost<AdminLicense>(`/admin/licenses/${lic!.id}/extend`, { days }),
    onSuccess: () => done(`Expiry extended by ${days} days`),
    onError: fail,
  });
  return (
    <Dialog open={!!lic} onOpenChange={(o) => !o && onClose()}>
      <DialogContent data-testid="admin-edit-license-dialog">
        <DialogHeader>
          <DialogTitle>Edit {lic?.key_hint}</DialogTitle>
          <DialogDescription>{lic ? licenseLabel(lic.license_type) : ""} · expires {fmtDate(lic?.expires_at)}</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <label className="space-y-1.5 text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Expiration date
              <input type="date" data-testid="admin-edit-expiry-input" value={date} onChange={(e) => setDate(e.target.value)} className={`${input} w-full normal-case`} />
            </label>
            <label className="space-y-1.5 text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Device limit
              <input type="number" min={1} max={10} data-testid="admin-edit-device-limit-input" value={limit}
                onChange={(e) => setLimit(Math.max(1, Math.min(10, parseInt(e.target.value || "1", 10))))} className={`${input} w-full`} />
            </label>
          </div>
          <p className="text-xs text-zinc-500">Leave the date empty for no expiry.</p>
          <div className="flex items-end gap-2 rounded-lg border border-[#272732] p-3">
            <label className="flex-1 space-y-1.5 text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Extend by days
              <input type="number" min={1} max={3650} data-testid="admin-extend-days-input" value={days}
                onChange={(e) => setDays(Math.max(1, Math.min(3650, parseInt(e.target.value || "1", 10))))} className={`${input} w-full`} />
            </label>
            <Button variant="secondary" data-testid="admin-extend-expiry-btn" disabled={extend.isPending} onClick={() => extend.mutate()}>
              <CalendarPlus className="size-4" /> Extend
            </Button>
          </div>
        </div>
        <DialogFooter>
          <Button data-testid="admin-save-license-btn" disabled={save.isPending} onClick={() => save.mutate()}>
            {save.isPending && <Loader2 className="size-4 animate-spin" />} Save changes
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default function KeysTable({ onOpenUser }: { onOpenUser: (id: string) => void }) {
  const qc = useQueryClient();
  const [q, setQ] = useState("");
  const [type, setType] = useState("");
  const [status, setStatus] = useState("");
  const [revoking, setRevoking] = useState<AdminLicense | null>(null);
  const [editing, setEditing] = useState<AdminLicense | null>(null);

  const params = new URLSearchParams({ q, license_type: type, status }).toString();
  const list = useQuery({
    queryKey: ["admin", "licenses", q, type, status],
    queryFn: () => apiGet<AdminLicense[]>(`/admin/licenses?${params}`),
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-500" />
          <input data-testid="admin-keys-search-input" value={q} onChange={(e) => setQ(e.target.value)}
            placeholder="Full key, last 4 characters, license or user ID" className={`${input} w-full pl-9`} />
        </div>
        <select data-testid="admin-keys-type-filter" value={type} onChange={(e) => setType(e.target.value)} className={input}>
          <option value="">All types</option>
          {LICENSE_TYPES.map((t) => <option key={t} value={t}>{licenseLabel(t)}</option>)}
        </select>
        <select data-testid="admin-keys-status-filter" value={status} onChange={(e) => setStatus(e.target.value)} className={input}>
          <option value="">All statuses</option>
          <option value="unused">Unused</option>
          <option value="redeemed">Redeemed</option>
          <option value="revoked">Revoked</option>
          <option value="expired">Expired (unused)</option>
        </select>
      </div>

      <div className="rounded-xl border border-[#272732] bg-[#0E0E14]">
        <Table data-testid="admin-keys-data-table">
          <TableHeader>
            <TableRow>
              <TableHead>Key</TableHead>
              <TableHead>Type</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Created</TableHead>
              <TableHead>Expires</TableHead>
              <TableHead>Redeemed by</TableHead>
              <TableHead>Devices</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {list.isPending && (
              <TableRow><TableCell colSpan={8} className="py-8 text-center text-zinc-500"><Loader2 className="mx-auto size-5 animate-spin" /></TableCell></TableRow>
            )}
            {list.isError && <TableRow><TableCell colSpan={8} className="py-8 text-center text-[#FF8090]">{errorMessage(list.error)}</TableCell></TableRow>}
            {list.data?.length === 0 && <TableRow><TableCell colSpan={8} className="py-8 text-center text-zinc-500">No keys match.</TableCell></TableRow>}
            {list.data?.map((l) => (
              <TableRow key={l.id} data-testid="admin-key-row" className="hover:bg-[#171722]">
                <TableCell className="font-mono text-xs">{l.key_hint}</TableCell>
                <TableCell className="text-xs">{licenseLabel(l.license_type)}</TableCell>
                <TableCell><StatusBadge l={l} /></TableCell>
                <TableCell className="text-xs text-zinc-400">{fmtDate(l.created_at)}</TableCell>
                <TableCell className="text-xs text-zinc-400">{fmtDate(l.expires_at)}</TableCell>
                <TableCell className="text-xs">
                  {l.redeemed_by ? (
                    <button type="button" data-testid="admin-key-view-user-btn" onClick={() => onOpenUser(l.redeemed_by!)} className="text-left text-[#00F2EA] hover:underline">
                      <span className="font-mono">{l.redeemed_by.slice(0, 8)}</span>
                      <span className="block text-zinc-500">{fmtDate(l.redeemed_at)} · {l.user_unlimited ? "Unlimited" : `${l.user_credits ?? 0} credits left`}</span>
                    </button>
                  ) : <span className="text-zinc-600">—</span>}
                </TableCell>
                <TableCell className="font-mono text-xs">{l.activated_devices}/{l.device_limit}</TableCell>
                <TableCell className="text-right">
                  <div className="flex justify-end gap-1">
                    <Button size="sm" variant="ghost" data-testid="admin-edit-key-btn" onClick={() => setEditing(l)}>Edit</Button>
                    <Button size="sm" variant="ghost" className="text-[#FF8090]" data-testid="admin-revoke-key-action-btn" disabled={l.status === "revoked"} onClick={() => setRevoking(l)}>
                      <Ban className="size-3.5" /> Revoke
                    </Button>
                    {l.redeemed_by && (
                      <Button size="icon-sm" variant="ghost" aria-label="View user" data-testid="admin-key-user-icon-btn" onClick={() => onOpenUser(l.redeemed_by!)}>
                        <UserRound className="size-4" />
                      </Button>
                    )}
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <ConfirmDialog
        open={!!revoking}
        onOpenChange={(o) => !o && setRevoking(null)}
        title={`Revoke ${revoking?.key_hint}?`}
        description={
          revoking?.status === "redeemed"
            ? revoking.license_type === "unlimited"
              ? "The user loses unlimited access from this key. This cannot be undone."
              : `Up to ${revoking.credits} unused credits from this key are removed from the user. This cannot be undone.`
            : "Nobody will be able to redeem this key. This cannot be undone."
        }
        confirmLabel="Revoke key"
        onConfirm={async () => {
          try {
            await apiPost(`/admin/licenses/${revoking!.id}/revoke`);
            toast.success("Key revoked");
            void qc.invalidateQueries({ queryKey: ["admin"] });
          } catch (e) {
            toast.error("Revoke failed", { description: errorMessage(e) });
          }
        }}
      />
      <EditLicenseDialog lic={editing} onClose={() => setEditing(null)} />
    </div>
  );
}
