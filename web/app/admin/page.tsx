"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { api, getSession, logout, type Session } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Bar, BarChart, CartesianGrid, XAxis } from "recharts";
import { type ChartConfig, ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";
import { toast } from "sonner";

const chartConfig = { value: { label: "Adet", color: "var(--brand)" } } satisfies ChartConfig;

const STAT_TR: Record<string, string> = {
  candidates: "Aday", companies: "Şirket", verified_companies: "Doğrulanmış şirket", jobs: "İlan",
  users: "Kullanıcı", swipes: "Kaydırma", matches: "Eşleşme", messages: "Mesaj", open_reports: "Açık şikâyet", hired: "İşe alım",
};

export default function AdminPage() {
  const router = useRouter();
  const [session, setSession] = useState<Session | null>(null);
  const [stats, setStats] = useState<Record<string, number>>({});
  const [companies, setCompanies] = useState<any[]>([]);
  const [reports, setReports] = useState<any[]>([]);
  const [users, setUsers] = useState<any[]>([]);
  const [audit, setAudit] = useState<any[]>([]);

  const loadStats = useCallback(async () => setStats(await api("/api/admin/stats")), []);
  const loadCompanies = useCallback(async () => setCompanies((await api<{ companies: any[] }>("/api/admin/companies")).companies), []);
  const loadReports = useCallback(async () => setReports((await api<{ reports: any[] }>("/api/admin/reports")).reports), []);
  const loadUsers = useCallback(async () => setUsers((await api<{ users: any[] }>("/api/admin/users")).users), []);
  const loadAudit = useCallback(async () => setAudit((await api<{ logs: any[] }>("/api/admin/audit")).logs), []);

  useEffect(() => {
    const s = getSession();
    if (!s) { router.replace("/login?next=/admin"); return; }
    if (s.user.role !== "admin") { router.replace(s.user.role === "employer" ? "/employer" : "/"); return; }
    setSession(s);
    loadStats();
  }, [router, loadStats]);

  async function verify(id: number, value: boolean) {
    await api(`/api/admin/companies/${id}/verify`, { method: "POST", body: { verified: value } });
    toast.success(value ? "Doğrulandı" : "Doğrulama kaldırıldı");
    loadCompanies(); loadStats();
  }
  async function resolve(id: number) {
    await api(`/api/admin/reports/${id}/resolve`, { method: "POST" });
    loadReports(); loadStats();
  }

  if (!session) return null;

  return (
    <div className="flex flex-1 flex-col">
      <header className="sticky top-0 z-20 flex flex-wrap items-center gap-3 border-b border-white/10 bg-background/60 px-5 py-3 backdrop-blur">
        <div className="text-xl font-bold"><span className="drop-shadow-[0_0_8px_var(--brand)]">🔥</span> İK-AI <span className="ml-1 rounded-full bg-orange-500/15 px-2 py-0.5 align-middle text-xs font-semibold text-brand2">Admin</span></div>
        <div className="ml-auto flex items-center gap-2">
          <Link href="/" className="text-sm text-muted-foreground hover:underline">Aday görünümü</Link>
          <span className="text-sm text-muted-foreground">🛡️ {session.user.name}</span>
          <Button size="sm" variant="ghost" onClick={logout}>Çıkış</Button>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl px-5 py-6">
        <Tabs defaultValue="overview" onValueChange={(v) => ({ overview: loadStats, companies: loadCompanies, reports: loadReports, users: loadUsers, audit: loadAudit } as Record<string, () => void>)[v]?.()}>
          <TabsList>
            <TabsTrigger value="overview">Genel</TabsTrigger>
            <TabsTrigger value="companies">Şirketler</TabsTrigger>
            <TabsTrigger value="reports">Şikâyetler</TabsTrigger>
            <TabsTrigger value="users">Kullanıcılar</TabsTrigger>
            <TabsTrigger value="audit">Denetim</TabsTrigger>
          </TabsList>

          <TabsContent value="overview" className="mt-4 space-y-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              {Object.entries(stats).map(([k, v]) => (
                <Card key={k}><CardContent className="pt-5 text-center"><div className="text-3xl font-extrabold">{v}</div><div className="mt-1 text-xs text-muted-foreground">{STAT_TR[k] || k}</div></CardContent></Card>
              ))}
            </div>
            <Card>
              <CardHeader><CardTitle className="text-base">İşe alım hunisi</CardTitle></CardHeader>
              <CardContent>
                <ChartContainer config={chartConfig} className="h-64 w-full">
                  <BarChart accessibilityLayer data={[
                    { label: "Aday", value: stats.candidates || 0 },
                    { label: "İlan", value: stats.jobs || 0 },
                    { label: "Eşleşme", value: stats.matches || 0 },
                    { label: "Mesaj", value: stats.messages || 0 },
                    { label: "İşe alım", value: stats.hired || 0 },
                  ]}>
                    <CartesianGrid vertical={false} />
                    <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} />
                    <ChartTooltip content={<ChartTooltipContent />} />
                    <Bar dataKey="value" fill="var(--color-value)" radius={6} />
                  </BarChart>
                </ChartContainer>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="companies" className="mt-4">
            <div className="overflow-hidden rounded-xl border border-white/10">
              <table className="w-full text-sm">
                <thead className="text-muted-foreground"><tr className="border-b border-white/10 [&>th]:px-4 [&>th]:py-3 [&>th]:text-left [&>th]:font-medium">
                  <th>Şirket</th><th>Cevap oranı</th><th>Ort. yanıt</th><th>Durum</th><th></th></tr></thead>
                <tbody>
                  {companies.map((c) => (
                    <tr key={c.id} className="border-b border-white/5 [&>td]:px-4 [&>td]:py-3">
                      <td>{c.logo} {c.name}</td><td>%{c.response_rate}</td><td>{c.avg_response_hours} sa</td>
                      <td>{c.verified ? <Badge className="bg-emerald-500/20 text-emerald-300">✓ Doğrulanmış</Badge> : <Badge variant="secondary">Doğrulanmamış</Badge>}</td>
                      <td><Button size="sm" variant="outline" onClick={() => verify(c.id, !c.verified)}>{c.verified ? "Kaldır" : "Doğrula"}</Button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </TabsContent>

          <TabsContent value="reports" className="mt-4">
            {reports.length === 0 ? <p className="text-muted-foreground">Şikâyet yok.</p> : (
              <div className="overflow-hidden rounded-xl border border-white/10">
                <table className="w-full text-sm"><thead className="text-muted-foreground"><tr className="border-b border-white/10 [&>th]:px-4 [&>th]:py-3 [&>th]:text-left [&>th]:font-medium"><th>Hedef</th><th>Sebep</th><th>Durum</th><th></th></tr></thead>
                  <tbody>{reports.map((r) => (
                    <tr key={r.id} className="border-b border-white/5 [&>td]:px-4 [&>td]:py-3">
                      <td>{r.target_type} #{r.target_id}</td><td>{r.reason}</td>
                      <td>{r.status === "open" ? <Badge variant="secondary">Açık</Badge> : <Badge className="bg-emerald-500/20 text-emerald-300">Çözüldü</Badge>}</td>
                      <td>{r.status === "open" && <Button size="sm" variant="outline" onClick={() => resolve(r.id)}>Çöz</Button>}</td>
                    </tr>))}</tbody>
                </table>
              </div>
            )}
          </TabsContent>

          <TabsContent value="users" className="mt-4">
            <div className="overflow-hidden rounded-xl border border-white/10">
              <table className="w-full text-sm"><thead className="text-muted-foreground"><tr className="border-b border-white/10 [&>th]:px-4 [&>th]:py-3 [&>th]:text-left [&>th]:font-medium"><th>E-posta</th><th>Ad</th><th>Rol</th></tr></thead>
                <tbody>{users.map((u) => (<tr key={u.id} className="border-b border-white/5 [&>td]:px-4 [&>td]:py-3"><td>{u.email}</td><td>{u.name}</td><td><Badge variant="secondary">{u.role}</Badge></td></tr>))}</tbody>
              </table>
            </div>
          </TabsContent>

          <TabsContent value="audit" className="mt-4">
            {audit.length === 0 ? <p className="text-muted-foreground">Kayıt yok.</p> : (
              <div className="overflow-hidden rounded-xl border border-white/10">
                <table className="w-full text-sm"><thead className="text-muted-foreground"><tr className="border-b border-white/10 [&>th]:px-4 [&>th]:py-3 [&>th]:text-left [&>th]:font-medium"><th>Aktör</th><th>Eylem</th><th>Detay</th></tr></thead>
                  <tbody>{audit.map((l) => (<tr key={l.id} className="border-b border-white/5 [&>td]:px-4 [&>td]:py-3"><td>{l.actor}</td><td><Badge variant="secondary">{l.action}</Badge></td><td>{l.detail}</td></tr>))}</tbody>
                </table>
              </div>
            )}
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
}
