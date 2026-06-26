"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { api, fmt, getSession, logout, scoreColor, stageTr, type Session } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { toast } from "sonner";

const PIPELINE = ["matched", "interview", "technical", "offer", "hired", "rejected"];

export default function EmployerPage() {
  const router = useRouter();
  const [session, setSession] = useState<Session | null>(null);
  const [jobs, setJobs] = useState<any[]>([]);
  const [jobId, setJobId] = useState<string>("");
  const [cands, setCands] = useState<any[]>([]);
  const [board, setBoard] = useState<any | null>(null);
  const [match, setMatch] = useState<any | null>(null);
  const [form, setForm] = useState({ title: "", salary_min: "", salary_max: "", seniority: "mid", work_mode: "hybrid", city: "İstanbul", min_years: "3", must: "", nice: "", description: "" });

  const loadJobs = useCallback(async () => {
    const data = await api<{ jobs: any[] }>("/api/employer/jobs");
    setJobs(data.jobs);
    setJobId((cur) => cur || (data.jobs[0] ? String(data.jobs[0].id) : ""));
  }, []);

  useEffect(() => {
    const s = getSession();
    if (!s) { router.replace("/login?next=/employer"); return; }
    if (s.user.role !== "employer") { router.replace(s.user.role === "admin" ? "/admin" : "/"); return; }
    setSession(s);
    loadJobs();
  }, [router, loadJobs]);

  const loadDiscover = useCallback(async (jid: string) => {
    if (!jid) { setCands([]); return; }
    const data = await api<{ cards: any[] }>(`/api/feed?role=employer&actor_id=${jid}`);
    setCands(data.cards);
  }, []);
  const loadBoard = useCallback(async (jid: string) => {
    if (!jid) { setBoard(null); return; }
    setBoard(await api<any>(`/api/employer/pipeline?job_id=${jid}`));
  }, []);

  useEffect(() => { if (jobId) loadDiscover(jobId); }, [jobId, loadDiscover]);

  async function decide(c: any, direction: string) {
    setCands((arr) => arr.filter((x) => x.id !== c.id));
    const res = await api<any>("/api/swipe", { method: "POST", body: { role: "employer", actor_id: Number(jobId), target_id: c.id, direction } });
    if (res.matched) setMatch(res.match_card);
  }

  async function createJob(e: React.FormEvent) {
    e.preventDefault();
    try {
      await api("/api/employer/jobs", {
        method: "POST",
        body: {
          title: form.title, salary_min: Number(form.salary_min), salary_max: Number(form.salary_max),
          seniority: form.seniority, work_mode: form.work_mode, city: form.city, min_years: Number(form.min_years) || 0,
          must_skills: form.must.split(",").map((s) => s.trim()).filter(Boolean),
          nice_skills: form.nice.split(",").map((s) => s.trim()).filter(Boolean),
          description: form.description,
        },
      });
      toast.success("İlan yayınlandı ✓");
      setForm({ ...form, title: "", salary_min: "", salary_max: "", must: "", nice: "", description: "" });
      loadJobs();
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  async function move(mid: number, status: string) {
    await api(`/api/employer/pipeline/${mid}/status`, { method: "POST", body: { status } });
    loadBoard(jobId);
  }

  if (!session) return null;

  return (
    <div className="flex flex-1 flex-col">
      <header className="sticky top-0 z-20 flex flex-wrap items-center gap-3 border-b border-white/10 bg-background/60 px-5 py-3 backdrop-blur">
        <div className="text-xl font-bold"><span className="drop-shadow-[0_0_8px_var(--brand)]">🔥</span> İK-AI <span className="ml-1 rounded-full bg-orange-500/15 px-2 py-0.5 align-middle text-xs font-semibold text-brand2">İşveren</span></div>
        <Select value={jobId} onValueChange={(v) => setJobId(v ?? "")}>
          <SelectTrigger className="h-9 w-[260px]"><SelectValue placeholder="İlan seç" /></SelectTrigger>
          <SelectContent>{jobs.map((j) => <SelectItem key={j.id} value={String(j.id)}>{j.title}</SelectItem>)}</SelectContent>
        </Select>
        <div className="ml-auto flex items-center gap-2">
          <Link href="/" className="text-sm text-muted-foreground hover:underline">Aday görünümü</Link>
          <span className="text-sm text-muted-foreground">🏢 {session.user.name}</span>
          <Button size="sm" variant="ghost" onClick={logout}>Çıkış</Button>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl px-5 py-6">
        <Tabs defaultValue="discover" onValueChange={(v) => { if (v === "pipeline") loadBoard(jobId); }}>
          <TabsList>
            <TabsTrigger value="discover">Aday Keşfet</TabsTrigger>
            <TabsTrigger value="jobs">İlanlar</TabsTrigger>
            <TabsTrigger value="pipeline">Pipeline</TabsTrigger>
          </TabsList>

          {/* Aday keşfet */}
          <TabsContent value="discover" className="mt-4">
            {cands.length === 0 ? (
              <p className="text-muted-foreground">Bu ilan için değerlendirilecek aday kalmadı (veya ilan seçilmedi).</p>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {cands.map((c) => (
                  <Card key={c.id}>
                    <CardContent className="pt-5">
                      <div className="flex items-center gap-3">
                        <div className="text-3xl">{c.avatar}</div>
                        <div className="flex-1"><b>{c.name}</b><div className="text-xs text-muted-foreground">{c.title} · {c.years} yıl · {c.city}</div></div>
                        <div className="grid h-12 w-12 place-items-center rounded-full text-sm font-extrabold text-white"
                          style={{ background: `conic-gradient(${scoreColor(c.match.score)} ${c.match.score}%, rgba(255,255,255,.15) 0)` }}>
                          <span className="grid h-9 w-9 place-items-center rounded-full bg-black/40">%{c.match.score}</span>
                        </div>
                      </div>
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {c.skills.slice(0, 8).map((x: string) => <span key={x} className="rounded-full bg-white/10 px-2 py-0.5 text-xs">{x}</span>)}
                      </div>
                      {c.liked_you && <div className="mt-2 inline-block rounded-full bg-amber-400/20 px-2 py-0.5 text-xs font-semibold text-amber-300">⚡ İlanını beğendi — &quot;Görüş&quot; anında eşleşir</div>}
                      <div className="mt-3 border-t border-white/10 pt-2 text-sm">
                        {c.match.pros.slice(0, 2).map((p: string, i: number) => <div key={i} className="text-[var(--like)]">＋ <span className="text-foreground/80">{p}</span></div>)}
                        {c.match.cons.slice(0, 1).map((p: string, i: number) => <div key={i} className="text-[var(--nope)]">－ <span className="text-foreground/80">{p}</span></div>)}
                      </div>
                      <div className="mt-3 flex gap-2">
                        <Button variant="outline" className="flex-1" onClick={() => decide(c, "left")}>Geç</Button>
                        <Button className="flex-[2]" onClick={() => decide(c, "right")}>Görüş 💬</Button>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </TabsContent>

          {/* İlanlar */}
          <TabsContent value="jobs" className="mt-4 grid gap-6 md:grid-cols-2">
            <div>
              <h3 className="mb-3 font-semibold">İlanlarım</h3>
              <div className="space-y-2">
                {jobs.length === 0 && <p className="text-sm text-muted-foreground">Henüz ilan yok.</p>}
                {jobs.map((j) => (
                  <div key={j.id} className="rounded-xl border border-white/10 bg-white/5 p-3">
                    <b>{j.title}</b>
                    <div className="text-sm text-muted-foreground">{j.city} · {j.work_mode} · 💰 {fmt(j.salary_min)}–{fmt(j.salary_max)} {j.currency}</div>
                  </div>
                ))}
              </div>
            </div>
            <div>
              <h3 className="mb-3 font-semibold">Yeni ilan</h3>
              <form onSubmit={createJob} className="space-y-3 rounded-xl border border-white/10 bg-white/5 p-4">
                <div className="space-y-1.5"><Label>Pozisyon</Label><Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Senior Backend Developer" /></div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5"><Label>Maaş min (zorunlu)</Label><Input type="number" value={form.salary_min} onChange={(e) => setForm({ ...form, salary_min: e.target.value })} placeholder="110000" /></div>
                  <div className="space-y-1.5"><Label>Maaş max (zorunlu)</Label><Input type="number" value={form.salary_max} onChange={(e) => setForm({ ...form, salary_max: e.target.value })} placeholder="145000" /></div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5"><Label>Kıdem</Label>
                    <Select value={form.seniority} onValueChange={(v) => setForm({ ...form, seniority: v ?? "" })}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>{["junior", "mid", "senior", "lead", "principal"].map((x) => <SelectItem key={x} value={x}>{x}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5"><Label>Çalışma</Label>
                    <Select value={form.work_mode} onValueChange={(v) => setForm({ ...form, work_mode: v ?? "" })}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent><SelectItem value="hybrid">hibrit</SelectItem><SelectItem value="remote">uzaktan</SelectItem><SelectItem value="office">ofis</SelectItem></SelectContent>
                    </Select>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5"><Label>Şehir</Label><Input value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} /></div>
                  <div className="space-y-1.5"><Label>Min. yıl</Label><Input type="number" value={form.min_years} onChange={(e) => setForm({ ...form, min_years: e.target.value })} /></div>
                </div>
                <div className="space-y-1.5"><Label>Zorunlu yetenekler (virgülle)</Label><Input value={form.must} onChange={(e) => setForm({ ...form, must: e.target.value })} placeholder="Python, FastAPI, PostgreSQL" /></div>
                <div className="space-y-1.5"><Label>Tercih edilen yetenekler</Label><Input value={form.nice} onChange={(e) => setForm({ ...form, nice: e.target.value })} placeholder="Redis, Kubernetes" /></div>
                <div className="space-y-1.5"><Label>Açıklama</Label><Input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
                <Button type="submit" className="w-full">İlanı yayınla</Button>
              </form>
            </div>
          </TabsContent>

          {/* Pipeline */}
          <TabsContent value="pipeline" className="mt-4">
            {!board ? (
              <p className="text-muted-foreground">Önce bir ilan seç (yukarıdan), sonra bu sekmeyi aç.</p>
            ) : (
              <div className="grid grid-flow-col auto-cols-[minmax(180px,1fr)] gap-3 overflow-x-auto">
                {PIPELINE.map((st) => {
                  const items = board.columns[st] || [];
                  const i = PIPELINE.indexOf(st);
                  const next = PIPELINE[i + 1];
                  return (
                    <div key={st} onDragOver={(e) => e.preventDefault()}
                      onDrop={(e) => { const mid = Number(e.dataTransfer.getData("mid")); if (mid) move(mid, st); }}
                      className="rounded-2xl border border-white/10 bg-white/5 p-2.5">
                      <h3 className="mb-2 flex justify-between px-1 text-sm text-muted-foreground">{stageTr(st)} <span className="rounded-full bg-white/10 px-2 text-xs">{items.length}</span></h3>
                      {items.map((m: any) => (
                        <div key={m.match_id} draggable
                          onDragStart={(e) => e.dataTransfer.setData("mid", String(m.match_id))}
                          className="mb-2 cursor-grab rounded-lg bg-white p-2.5 text-zinc-900 active:cursor-grabbing">
                          <div className="flex items-center justify-between text-sm"><span>{m.candidate.avatar} <b>{m.candidate.name}</b></span><span className="font-extrabold text-amber-600">%{m.score}</span></div>
                          <div className="text-xs text-zinc-500">{m.candidate.title}</div>
                          <div className="mt-2 flex gap-1.5">
                            {next && next !== "rejected" && <button onClick={() => move(m.match_id, next)} className="rounded bg-zinc-100 px-2 py-1 text-xs font-semibold">→ {stageTr(next)}</button>}
                            {st !== "rejected" && st !== "hired" && <button onClick={() => move(m.match_id, "rejected")} className="rounded bg-rose-100 px-2 py-1 text-xs font-semibold text-rose-600">✕</button>}
                          </div>
                        </div>
                      ))}
                    </div>
                  );
                })}
              </div>
            )}
          </TabsContent>
        </Tabs>
      </main>

      <Dialog open={!!match} onOpenChange={(o) => !o && setMatch(null)}>
        <DialogContent className="text-center">
          <DialogHeader><DialogTitle className="text-center text-2xl">🎉 Eşleştiniz!</DialogTitle></DialogHeader>
          {match && <p className="text-muted-foreground"><b>{match.candidate.name}</b> ile eşleştiniz · uyum %{match.score}</p>}
          <DialogFooter className="sm:justify-center"><Button onClick={() => setMatch(null)}>Devam</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
