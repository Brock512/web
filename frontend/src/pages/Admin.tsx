import { useLayoutEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { SignIn, SignUp, useAuth } from "@clerk/react";
import { Film, KeyRound, Loader2, LogOut, ShieldAlert, Ticket, Users } from "lucide-react";
import BrandMark from "@/components/layout/BrandMark";
import ClerkAuthProvider from "@/components/auth/ClerkAuthProvider";
import GeneratePanel from "@/components/admin/GeneratePanel";
import KeysTable from "@/components/admin/KeysTable";
import UsersPanel, { UserDetailSheet } from "@/components/admin/UsersPanel";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ApiError, apiGet, errorMessage } from "@/lib/api";
import { beginSession, configureAuthSession, endSession } from "@/lib/session";
import type { AdminMe, AdminStats } from "@/lib/types";

function AuthBridge({ children }: { children: React.ReactNode }) {
  const { isLoaded, sessionId, getToken, signOut } = useAuth();
  const [readySession, setReadySession] = useState<typeof sessionId>();
  useLayoutEffect(() => {
    if (!isLoaded) return;
    configureAuthSession({ getToken: () => getToken(), signOut: (redirectUrl) => signOut({ redirectUrl }) });
    if (readySession === sessionId) return;
    if (readySession !== undefined) beginSession();
    setReadySession(sessionId);
  }, [isLoaded, sessionId, readySession, getToken, signOut]);
  return isLoaded && sessionId !== undefined && readySession === sessionId ? <>{children}</> : null;
}

function AdminLogin() {
  const [mode, setMode] = useState<"in" | "up">("in");
  return (
    <div className="grid min-h-dvh place-items-center bg-[#09090D] px-4 py-10 text-white" data-testid="admin-login-screen">
      <div className="flex w-full max-w-md flex-col items-center gap-6">
        <BrandMark />
        <div className="text-center">
          <h1 className="font-heading text-3xl font-bold tracking-tight">Admin sign-in</h1>
          <p className="mt-1 text-sm text-zinc-400">Sign in with the approved email and password. Only approved administrator emails can access this dashboard.</p>
        </div>
        {mode === "in" ? <SignIn routing="hash" /> : <SignUp routing="hash" />}
        <button type="button" data-testid="admin-login-mode-toggle" className="text-sm text-[#00F2EA] hover:underline" onClick={() => setMode(mode === "in" ? "up" : "in")}>
          {mode === "in" ? "First time? Create your admin password" : "Already set up? Sign in"}
        </button>
      </div>
    </div>
  );
}

function Stat({ icon, label, value, testid }: { icon: React.ReactNode; label: string; value: number | undefined; testid: string }) {
  return (
    <div className="rounded-xl border border-[#272732] bg-[#121217] p-4">
      <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-400">{icon}{label}</div>
      <p className="mt-1 font-heading text-3xl font-bold" data-testid={testid}>{value ?? "—"}</p>
    </div>
  );
}

function Dashboard() {
  const [openUser, setOpenUser] = useState<string | null>(null);
  const me = useQuery({ queryKey: ["admin", "me"], queryFn: () => apiGet<AdminMe>("/admin/me"), retry: false });
  const stats = useQuery({ queryKey: ["admin", "stats"], queryFn: () => apiGet<AdminStats>("/admin/stats"), enabled: me.isSuccess });

  if (me.isPending) {
    return <div className="grid min-h-dvh place-items-center bg-[#09090D]"><Loader2 className="size-8 animate-spin text-[#00F2EA]" /></div>;
  }
  if (me.isError) {
    const forbidden = me.error instanceof ApiError && me.error.status === 403;
    return (
      <div className="grid min-h-dvh place-items-center bg-[#09090D] px-4 text-white" data-testid="admin-access-denied">
        <div className="max-w-md space-y-4 text-center">
          <ShieldAlert className="mx-auto size-10 text-[#FF445A]" />
          <h1 className="font-heading text-2xl font-bold">{forbidden ? "Not an administrator" : "Couldn’t verify admin access"}</h1>
          <p className="text-sm text-zinc-400">{forbidden ? "This account isn’t on the administrator list. Sign in with an approved admin email." : errorMessage(me.error)}</p>
          <Button variant="outline" data-testid="admin-signout-btn" onClick={() => endSession("/admin")}><LogOut className="size-4" /> Sign out</Button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-[#09090D] text-white" data-testid="admin-dashboard">
      <header className="sticky top-0 z-40 border-b border-[#272732] bg-[#09090D]/85 backdrop-blur-xl">
        <div className="mx-auto flex h-14 max-w-[1500px] items-center justify-between px-4 lg:px-6">
          <div className="flex items-center gap-3">
            <BrandMark />
            <span className="rounded-full bg-[#FF004F]/15 px-2 py-0.5 text-xs font-semibold text-[#FF6B8F]">Admin</span>
          </div>
          <div className="flex items-center gap-3">
            <span className="hidden text-sm text-zinc-400 sm:inline" data-testid="admin-email">{me.data.email}</span>
            <Button size="sm" variant="ghost" data-testid="admin-signout-btn" onClick={() => endSession("/admin")}><LogOut className="size-4" /> Sign out</Button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-[1500px] space-y-6 px-4 py-6 lg:px-6">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
          <Stat icon={<KeyRound className="size-3.5" />} label="Keys" value={stats.data?.total_keys} testid="admin-stat-total" />
          <Stat icon={<Ticket className="size-3.5" />} label="Unused" value={stats.data?.unused_keys} testid="admin-stat-unused" />
          <Stat icon={<Ticket className="size-3.5" />} label="Redeemed" value={stats.data?.redeemed_keys} testid="admin-stat-redeemed" />
          <Stat icon={<Users className="size-3.5" />} label="Users" value={stats.data?.users} testid="admin-stat-users" />
          <Stat icon={<Film className="size-3.5" />} label="Exports" value={stats.data?.exports} testid="admin-stat-exports" />
        </div>
        <Tabs defaultValue="generate">
          <TabsList className="grid w-full grid-cols-3 sm:w-fit">
            <TabsTrigger value="generate" data-testid="admin-tab-generate">Generate keys</TabsTrigger>
            <TabsTrigger value="keys" data-testid="admin-tab-keys">Licenses</TabsTrigger>
            <TabsTrigger value="users" data-testid="admin-tab-users">Users</TabsTrigger>
          </TabsList>
          <TabsContent value="generate" className="pt-4"><GeneratePanel /></TabsContent>
          <TabsContent value="keys" className="pt-4"><KeysTable onOpenUser={setOpenUser} /></TabsContent>
          <TabsContent value="users" className="pt-4"><UsersPanel onOpenUser={setOpenUser} /></TabsContent>
        </Tabs>
      </main>
      <UserDetailSheet userId={openUser} onClose={() => setOpenUser(null)} />
    </div>
  );
}

function AdminGate() {
  const { isSignedIn } = useAuth();
  return isSignedIn ? <Dashboard /> : <AdminLogin />;
}

export default function AdminPage() {
  return (
    <ClerkAuthProvider>
      <AuthBridge>
        <AdminGate />
      </AuthBridge>
    </ClerkAuthProvider>
  );
}
