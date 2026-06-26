"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { api, getSession, setSession, type Session } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const dest = (role: string) => (role === "employer" ? "/employer" : role === "admin" ? "/admin" : "/");

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [role, setRole] = useState<"candidate" | "employer">("candidate");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const s = getSession();
    if (s) router.replace(dest(s.user.role));
  }, [router]);

  function afterAuth(res: Session) {
    setSession(res);
    const next = new URLSearchParams(window.location.search).get("next");
    router.replace(next || dest(res.user.role));
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    setBusy(true);
    try {
      const res =
        mode === "register"
          ? await api<Session>("/api/auth/register", { method: "POST", body: { email, password, role, name: name || email } })
          : await api<Session>("/api/auth/login", { method: "POST", body: { email, password } });
      afterAuth(res);
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  }

  async function demo(demoEmail: string) {
    setErr("");
    try {
      afterAuth(await api<Session>("/api/auth/login", { method: "POST", body: { email: demoEmail, password: "demo1234" } }));
    } catch (e) {
      setErr((e as Error).message);
    }
  }

  return (
    <div className="flex flex-1 items-center justify-center p-6">
      <div className="w-full max-w-sm rounded-3xl border border-white/10 bg-card/60 p-7 shadow-2xl backdrop-blur">
        <div className="text-center">
          <div className="text-2xl font-bold">
            <span className="drop-shadow-[0_0_8px_var(--brand)]">🔥</span> İK-AI
          </div>
          <p className="mt-1 text-sm text-muted-foreground">Eşleş, görüş, işe başla.</p>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-1 rounded-full bg-white/5 p-1">
          {(["login", "register"] as const).map((m) => (
            <button
              key={m}
              onClick={() => { setMode(m); setErr(""); }}
              className={`rounded-full py-2 text-sm font-semibold transition ${
                mode === m ? "bg-gradient-to-r from-brand to-brand2 text-white" : "text-muted-foreground"
              }`}
            >
              {m === "login" ? "Giriş" : "Kayıt"}
            </button>
          ))}
        </div>

        <form onSubmit={submit} className="mt-5 space-y-3">
          {mode === "register" && (
            <>
              <div className="space-y-1.5">
                <Label>Ad</Label>
                <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ad Soyad / Şirket" />
              </div>
              <div className="space-y-1.5">
                <Label>Rol</Label>
                <div className="grid grid-cols-2 gap-2">
                  {(["candidate", "employer"] as const).map((r) => (
                    <Button key={r} type="button" variant={role === r ? "default" : "outline"} onClick={() => setRole(r)}>
                      {r === "candidate" ? "İş arayan" : "İşveren"}
                    </Button>
                  ))}
                </div>
              </div>
            </>
          )}
          <div className="space-y-1.5">
            <Label>E-posta</Label>
            <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="ornek@demo.com" />
          </div>
          <div className="space-y-1.5">
            <Label>Parola</Label>
            <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••" />
          </div>
          <Button type="submit" className="w-full" disabled={busy}>
            {mode === "register" ? "Kayıt ol" : "Giriş yap"}
          </Button>
          {err && <p className="text-sm text-[var(--nope)]">{err}</p>}
        </form>

        <div className="mt-5 border-t border-white/10 pt-4">
          <p className="mb-2 text-center text-xs text-muted-foreground">Hızlı demo girişi (parola: demo1234)</p>
          <div className="space-y-2">
            <Button variant="outline" className="w-full" onClick={() => demo("emre@demo.com")}>🧑‍💻 Aday — Emre</Button>
            <Button variant="outline" className="w-full" onClick={() => demo("recruiter@trendyol.com")}>🛒 İşveren — Trendyol</Button>
            <Button variant="outline" className="w-full" onClick={() => demo("admin@ikai.com")}>🛡️ Admin</Button>
          </div>
          <Link href="/" className="mt-3 block text-center text-xs text-muted-foreground hover:underline">
            ana sayfa →
          </Link>
        </div>
      </div>
    </div>
  );
}
