"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { api, fmt, getSession, logout, modeTr, scoreColor, senTr, type Session } from "@/lib/api";
import { Landing } from "@/components/app/landing";
import { connectRealtime } from "@/lib/realtime";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";

/* ---------- kaydırılabilir kart ---------- */
function SwipeCard({ card, onSwipe }: { card: any; onSwipe: (d: string) => void }) {
  const [dx, setDx] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [fly, setFly] = useState(0);
  const start = useRef(0);
  const s = card.match.score;

  const release = useCallback(
    (dir: "left" | "right") => {
      setFly(dir === "right" ? 1 : -1);
      setTimeout(() => onSwipe(dir), 180);
    },
    [onSwipe],
  );

  const transform = fly
    ? `translate(${fly * 620}px, -40px) rotate(${fly * 22}deg)`
    : `translate(${dx}px, ${dx / 12}px) rotate(${dx / 18}deg)`;

  return (
    <div
      onPointerDown={(e) => { setDragging(true); start.current = e.clientX; e.currentTarget.setPointerCapture(e.pointerId); }}
      onPointerMove={(e) => dragging && setDx(e.clientX - start.current)}
      onPointerUp={() => { setDragging(false); if (dx > 110) release("right"); else if (dx < -110) release("left"); else setDx(0); }}
      style={{ transform, transition: dragging ? "none" : "transform .25s ease, opacity .25s ease", opacity: fly ? 0 : 1 }}
      className="absolute inset-0 flex cursor-grab touch-none flex-col overflow-hidden rounded-3xl bg-white text-zinc-900 shadow-2xl active:cursor-grabbing"
    >
      <div className="pointer-events-none absolute left-5 top-6 z-10 rotate-[-12deg] rounded-lg border-4 border-[var(--like)] px-3 py-1 text-2xl font-black text-[var(--like)]"
        style={{ opacity: Math.max(0, dx / 120) }}>BEĞEN</div>
      <div className="pointer-events-none absolute right-5 top-6 z-10 rotate-[12deg] rounded-lg border-4 border-[var(--nope)] px-3 py-1 text-2xl font-black text-[var(--nope)]"
        style={{ opacity: Math.max(0, -dx / 120) }}>GEÇ</div>

      <div className="relative p-5 text-white" style={{ background: "linear-gradient(135deg,#5b2be0,#ff4d67 130%)" }}>
        <div className="absolute right-4 top-4 grid h-16 w-16 place-items-center rounded-full text-lg font-extrabold"
          style={{ background: `conic-gradient(${scoreColor(s)} ${s}%, rgba(255,255,255,.22) 0)` }}>
          <span className="grid h-12 w-12 place-items-center rounded-full bg-black/30">%{s}</span>
        </div>
        <div className="text-3xl">
          {card.company.logo}{" "}
          {card.company.verified && <span className="rounded-full bg-white/20 px-2 py-0.5 align-middle text-xs">✓ Doğrulanmış</span>}
        </div>
        <div className="mt-2 text-xl font-extrabold leading-tight">{card.title}</div>
        <div className="text-sm opacity-90">{card.company.name} · {card.city} · {modeTr(card.work_mode)}</div>
      </div>

      <div className="flex-1 overflow-y-auto p-5">
        <div className="mb-3 flex flex-wrap gap-2">
          <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
            💰 {card.salary_min && card.salary_max ? `${fmt(card.salary_min)}–${fmt(card.salary_max)} ${card.currency}` : "Maaş belirtilmemiş"}
          </span>
          <span className="rounded-full bg-zinc-100 px-3 py-1 text-xs font-semibold text-zinc-600">{senTr(card.seniority)}</span>
          <span className="rounded-full bg-zinc-100 px-3 py-1 text-xs font-semibold text-zinc-600">{card.min_years}+ yıl</span>
        </div>
        <div className="mb-3 flex flex-wrap gap-2">
          {card.must_skills.map((x: string) => (
            <span key={x} className="rounded-full bg-rose-50 px-3 py-1 text-xs font-semibold text-rose-700">{x}</span>
          ))}
          {card.nice_skills.map((x: string) => (
            <span key={x} className="rounded-full bg-zinc-100 px-3 py-1 text-xs font-semibold text-zinc-600">{x}</span>
          ))}
        </div>
        <p className="text-sm leading-relaxed text-zinc-600">{card.description}</p>
        {card.liked_you && (
          <div className="mt-3 inline-block rounded-full bg-gradient-to-r from-amber-300 to-orange-400 px-3 py-1 text-xs font-extrabold text-amber-900">
            ⚡ Bu şirket seni beğendi — sağa kaydır = anında eşleşme
          </div>
        )}
        <div className="mt-4 border-t border-dashed border-zinc-200 pt-3">
          <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-zinc-400">Neden %{s} eşleşme?</h4>
          {card.match.pros.map((p: string, i: number) => (
            <div key={"p" + i} className="my-1 flex gap-2 text-sm text-zinc-700"><span className="font-bold text-[var(--like)]">＋</span>{p}</div>
          ))}
          {card.match.cons.map((c: string, i: number) => (
            <div key={"c" + i} className="my-1 flex gap-2 text-sm text-zinc-700"><span className="font-bold text-[var(--nope)]">－</span>{c}</div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function CandidatePage() {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [session, setSessionState] = useState<Session | null>(null);
  const [tab, setTab] = useState<"discover" | "matches">("discover");
  const [cards, setCards] = useState<any[]>([]);
  const [idx, setIdx] = useState(0);
  const [matches, setMatches] = useState<any[]>([]);
  const [match, setMatch] = useState<any | null>(null);
  const [chat, setChat] = useState<any | null>(null);
  const [chatText, setChatText] = useState("");
  const [cvOpen, setCvOpen] = useState(false);
  const [cvText, setCvText] = useState("");
  const [cvResult, setCvResult] = useState<any | null>(null);
  const [explain, setExplain] = useState<any | null>(null);
  const [feedLoaded, setFeedLoaded] = useState(false);

  const loadFeed = useCallback(async () => {
    try {
      const data = await api<{ cards: any[] }>("/api/feed?role=candidate");
      setCards(data.cards);
      setIdx(0);
    } catch (e) {
      toast.error("Akış yüklenemedi: " + (e as Error).message);
    } finally {
      setFeedLoaded(true);
    }
  }, []);
  const loadMatches = useCallback(async () => {
    const data = await api<{ matches: any[] }>("/api/matches?role=candidate");
    setMatches(data.matches);
  }, []);

  useEffect(() => {
    const s = getSession();
    setSessionState(s);
    setReady(true);
    if (s?.user.role === "candidate") { loadFeed(); loadMatches(); }
  }, [loadFeed, loadMatches]);

  // canlı eşleşme bildirimi (user kanalı) — WebSocket
  useEffect(() => {
    if (!session || session.user.role !== "candidate") return;
    return connectRealtime({
      onEvent: (e) => {
        if (e.type === "match") {
          toast.success(`🎉 Yeni eşleşme: ${e.title} (%${e.score})`);
          loadMatches();
        }
      },
    });
  }, [session, loadMatches]);

  // açık sohbette canlı mesaj (match kanalı) — WebSocket
  useEffect(() => {
    const mid = chat?.match_id;
    if (!mid) return;
    return connectRealtime({
      matchId: mid,
      onEvent: (e) => { if (e.type === "message") openChat(mid); },
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chat?.match_id]);

  async function swipe(direction: string) {
    const card = cards[idx];
    if (!card) return;
    setIdx((i) => i + 1);
    const res = await api<any>("/api/swipe", { method: "POST", body: { role: "candidate", target_id: card.id, direction } });
    loadMatches();
    if (res.matched) setMatch(res.match_card ? { ...res.match_card, match_id: res.match_id } : null);
  }

  async function openChat(mid: number) {
    setChat(await api<any>(`/api/match/${mid}`));
  }
  async function sendMsg(e: React.FormEvent) {
    e.preventDefault();
    if (!chatText.trim() || !chat) return;
    const body = chatText.trim();
    setChatText("");
    const data = await api<{ messages: any[] }>(`/api/match/${chat.match_id}/message`, {
      method: "POST", body: { sender_role: "candidate", body },
    });
    setChat({ ...chat, messages: data.messages });
  }

  async function parseCv() {
    setCvResult({ loading: true });
    try {
      const r = await api<any>("/api/cv/parse", { method: "POST", body: { text: cvText, apply: true } });
      setCvResult(r);
      loadFeed();
    } catch (e) {
      toast.error((e as Error).message);
      setCvResult(null);
    }
  }

  async function openExplain() {
    const card = cards[idx];
    if (!card || !session?.user.candidate_id) return;
    try {
      const r = await api<any>(`/api/explain?role=candidate&actor_id=${session.user.candidate_id}&target_id=${card.id}`);
      setExplain({ ...r, title: card.title });
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  function onCvFile(file?: File | null) {
    if (!file) return;
    if (!/(\.txt|\.md)$/i.test(file.name) && !file.type.startsWith("text/")) {
      toast.error("Şimdilik .txt/.md okunuyor — PDF için metni yapıştır (PDF parse backend TODO).");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setCvText(String(reader.result || ""));
    reader.readAsText(file);
  }

  if (!ready) return null;
  if (!session) return <Landing />;

  if (session.user.role !== "candidate") {
    const panel = session.user.role === "employer" ? "/employer" : "/admin";
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
        <p className="text-muted-foreground">Bu sayfa adaylara özel. Sen <b>{session.user.role}</b> olarak giriş yaptın.</p>
        <Button onClick={() => router.push(panel)}>Paneline git →</Button>
        <Button variant="ghost" onClick={logout}>Çıkış</Button>
      </div>
    );
  }

  const deck = cards.slice(idx, idx + 2).reverse();

  return (
    <div className="flex flex-1 flex-col">
      <header className="sticky top-0 z-20 flex flex-wrap items-center gap-3 border-b border-white/10 bg-background/60 px-5 py-3 backdrop-blur">
        <div className="text-xl font-bold"><span className="drop-shadow-[0_0_8px_var(--brand)]">🔥</span> İK-AI</div>
        <div className="inline-flex rounded-full bg-white/5 p-1">
          {(["discover", "matches"] as const).map((t) => (
            <button key={t} onClick={() => { setTab(t); if (t === "matches") loadMatches(); }}
              className={`rounded-full px-4 py-1.5 text-sm font-semibold ${tab === t ? "bg-white/10 text-foreground" : "text-muted-foreground"}`}>
              {t === "discover" ? "Keşfet" : <>Eşleşmeler {matches.length > 0 && <Badge className="ml-1">{matches.length}</Badge>}</>}
            </button>
          ))}
        </div>
        <div className="ml-auto flex items-center gap-2">
          <Button size="sm" variant="outline" onClick={() => { setCvResult(null); setCvOpen(true); }}>📄 CV&apos;den profil</Button>
          <Select onValueChange={(v) => api("/api/candidate/status", { method: "POST", body: { status: v } }).then(() => toast.success("Durum güncellendi")).catch((e: Error) => toast.error(e.message))}>
            <SelectTrigger className="h-9 w-[150px]"><SelectValue placeholder="Durum" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="active">Aktif arıyor</SelectItem>
              <SelectItem value="open">Tekliflere açık</SelectItem>
              <SelectItem value="passive">Pasif</SelectItem>
              <SelectItem value="not_looking">Aramıyor</SelectItem>
            </SelectContent>
          </Select>
          <span className="text-sm text-muted-foreground">👤 {session.user.name}</span>
          <Button size="sm" variant="ghost" onClick={logout}>Çıkış</Button>
        </div>
      </header>

      <main className="flex justify-center px-4 py-6">
        {tab === "discover" ? (
          <div className="w-full max-w-md">
            <div className="relative h-[560px]">
              {!feedLoaded ? (
                <div className="h-full w-full animate-pulse rounded-3xl bg-white/10" />
              ) : deck.length === 0 ? (
                <div className="grid h-full place-items-center text-center text-muted-foreground">
                  <div><div className="text-5xl">🫠</div><p className="mt-2 font-semibold">Şimdilik bu kadar</p></div>
                </div>
              ) : (
                deck.map((card, i) => {
                  const isTop = i === deck.length - 1;
                  return isTop ? (
                    <SwipeCard key={card.id} card={card} onSwipe={swipe} />
                  ) : (
                    <div key={card.id} className="absolute inset-0 rounded-3xl bg-white opacity-90 shadow-xl" style={{ transform: "scale(.94) translateY(16px)" }} />
                  );
                })
              )}
            </div>
            <div className="mt-6 flex items-center justify-center gap-4">
              <Button size="icon" className="h-14 w-14 rounded-full bg-white text-[var(--nope)] shadow-lg hover:bg-white" onClick={() => swipe("left")}>✕</Button>
              <Button size="icon" variant="outline" className="h-11 w-11 rounded-full" onClick={openExplain} title="Neden bu skor?">ℹ︎</Button>
              <Button size="icon" className="h-14 w-14 rounded-full bg-white text-[var(--like)] shadow-lg hover:bg-white" onClick={() => swipe("right")}>♥</Button>
            </div>
            <p className="mt-4 text-center text-xs text-muted-foreground">Sürükle ya da düğmeleri kullan</p>
          </div>
        ) : (
          <div className="w-full max-w-md space-y-2">
            {matches.length === 0 ? (
              <p className="py-10 text-center text-muted-foreground">Henüz eşleşme yok. Keşfet&apos;te sağa kaydır 👉</p>
            ) : (
              matches.map((m) => (
                <button key={m.match_id} onClick={() => openChat(m.match_id)}
                  className="flex w-full items-center gap-3 rounded-2xl border border-white/10 bg-white/5 p-3 text-left hover:bg-white/10">
                  <div className="text-2xl">{m.company.logo}</div>
                  <div className="flex-1"><b>{m.job.title}</b><div className="text-sm text-muted-foreground">{m.company.name}{m.last_message ? " · " + m.last_message : ""}</div></div>
                  <div className="font-extrabold text-amber-400">%{m.score}</div>
                </button>
              ))
            )}
          </div>
        )}
      </main>

      <Dialog open={!!match} onOpenChange={(o) => !o && setMatch(null)}>
        <DialogContent className="text-center">
          <DialogHeader><DialogTitle className="text-center text-2xl">🎉 Eşleştiniz!</DialogTitle></DialogHeader>
          {match && (
            <>
              <div className="my-2 text-4xl">🧑‍💻 💞 {match.job.logo}</div>
              <p className="text-muted-foreground"><b>{match.job.title}</b> @ {match.job.company} · uyum %{match.score}</p>
              <DialogFooter className="sm:justify-center">
                <Button onClick={() => { const mid = match.match_id; setMatch(null); loadMatches(); if (mid) openChat(mid); }}>Sohbeti başlat</Button>
                <Button variant="ghost" onClick={() => setMatch(null)}>Devam et</Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={!!chat} onOpenChange={(o) => !o && setChat(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{chat?.company?.logo} {chat?.job?.title}</DialogTitle>
            <DialogDescription>{chat?.company?.name} · uyum %{chat?.score}</DialogDescription>
          </DialogHeader>
          <div className="flex max-h-72 min-h-32 flex-col gap-2 overflow-y-auto rounded-xl bg-white/5 p-3">
            <div className="self-center text-xs text-muted-foreground">🎉 Eşleştiniz! Bir merhaba ile başla.</div>
            {chat?.messages?.map((m: any, i: number) => (
              <div key={i} className={`max-w-[78%] rounded-2xl px-3 py-2 text-sm ${m.sender_role === "candidate" ? "self-end bg-gradient-to-r from-brand to-brand2 text-white" : "self-start bg-white/10"}`}>{m.body}</div>
            ))}
          </div>
          <form onSubmit={sendMsg} className="flex gap-2">
            <Input value={chatText} onChange={(e) => setChatText(e.target.value)} placeholder="Mesaj yaz…" />
            <Button type="submit">Gönder</Button>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={cvOpen} onOpenChange={setCvOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>📄 CV&apos;den profil çıkar</DialogTitle>
            <DialogDescription>LLM anahtarı varsa Claude, yoksa kurallı ayrıştırma kullanılır.</DialogDescription>
          </DialogHeader>
          <label
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => { e.preventDefault(); onCvFile(e.dataTransfer.files?.[0]); }}
            className="flex cursor-pointer flex-col items-center gap-1 rounded-xl border border-dashed border-white/20 bg-white/5 p-4 text-center text-sm text-muted-foreground hover:bg-white/10"
          >
            <span className="text-2xl">📎</span>
            CV dosyasını sürükle-bırak ya da seç
            <span className="text-xs">(.txt / .md · PDF için metni aşağıya yapıştır)</span>
            <input type="file" hidden accept=".txt,.md,text/plain,text/markdown" onChange={(e) => onCvFile(e.target.files?.[0])} />
          </label>
          <Textarea value={cvText} onChange={(e) => setCvText(e.target.value)} placeholder="…ya da CV metnini buraya yapıştır" className="h-36" />
          <Button onClick={parseCv} disabled={!cvText.trim() || cvResult?.loading}>Çıkar ve profile uygula</Button>
          {cvResult && !cvResult.loading && cvResult.profile && (
            <div className="rounded-xl bg-white/5 p-3 text-sm">
              <div className="font-semibold text-[var(--like)]">✓ Profil güncellendi (kaynak: {cvResult.source === "llm" ? "Claude LLM" : "kurallı"})</div>
              <div className="mt-1">Unvan: {cvResult.profile.title}</div>
              <div>Kıdem/Deneyim: {cvResult.profile.seniority} · {cvResult.profile.years} yıl</div>
              <div>Yetenekler: {(cvResult.profile.skills || []).join(", ") || "—"}</div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Neden bu skor? — açıklanabilir karar (KVKK) */}
      <Dialog open={!!explain} onOpenChange={(o) => !o && setExplain(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Neden bu skor? — %{explain?.score}</DialogTitle>
            <DialogDescription>{explain?.title}</DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            {explain?.parts?.map((p: any) => (
              <div key={p.key} className="text-sm">
                <div className="flex justify-between"><span>{p.label}</span><span className="text-muted-foreground">{p.points}/{p.weight}</span></div>
                <div className="mt-1 h-1.5 overflow-hidden rounded bg-white/10"><div className="h-full rounded bg-gradient-to-r from-brand to-brand2" style={{ width: `${Math.round((p.ratio || 0) * 100)}%` }} /></div>
              </div>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">Skora cinsiyet, yaş, foto gibi hassas veriler girmez. Bu otomatik karara itiraz edebilir, insan incelemesi isteyebilirsin.</p>
        </DialogContent>
      </Dialog>
    </div>
  );
}
