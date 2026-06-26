"use client";

import { motion } from "motion/react";
import { useRouter } from "next/navigation";
import { api, setSession, type Session } from "@/lib/api";
import { Button } from "@/components/ui/button";

const fadeUp = (i: number) => ({
  initial: { opacity: 0, y: 24 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.5, delay: i * 0.1, ease: "easeOut" as const },
});

const FEATURES = [
  { icon: "💞", title: "Çift taraflı eşleşme", desc: "İki taraf da beğenmeden iletişim açılmaz — kimse zamanını boşa harcamaz." },
  { icon: "💸", title: "Maaş şeffaflığı", desc: "Maaş aralığı zorunlu. Belirsiz ilanla uğraşma." },
  { icon: "🧠", title: "Açıklanabilir AI", desc: "“%87 uyum” değil — neden uyumlusun, madde madde gösterilir." },
  { icon: "✓", title: "Doğrulanmış işveren", desc: "Sahte ilan yok; cevap-süresi ve ghosting skoru görünür." },
];

export function Landing() {
  const router = useRouter();
  async function demo() {
    try {
      const res = await api<Session>("/api/auth/login", { method: "POST", body: { email: "emre@demo.com", password: "demo1234" } });
      setSession(res);
      router.replace("/");
    } catch {
      router.push("/login");
    }
  }

  return (
    <div className="relative flex flex-1 flex-col overflow-hidden">
      {/* arka plan parıltıları */}
      <div className="pointer-events-none absolute -top-32 left-1/2 h-96 w-96 -translate-x-1/2 rounded-full bg-brand/30 blur-[120px]" />
      <div className="pointer-events-none absolute bottom-0 right-10 h-80 w-80 rounded-full bg-brand2/20 blur-[120px]" />

      <header className="z-10 flex items-center justify-between px-6 py-5">
        <div className="text-xl font-bold"><span className="drop-shadow-[0_0_8px_var(--brand)]">🔥</span> İK-AI</div>
        <Button variant="outline" onClick={() => router.push("/login")}>Giriş / Kayıt</Button>
      </header>

      <section className="z-10 mx-auto flex max-w-3xl flex-1 flex-col items-center justify-center px-6 py-16 text-center">
        <motion.div {...fadeUp(0)} className="mb-4 rounded-full border border-white/15 bg-white/5 px-4 py-1.5 text-xs text-muted-foreground">
          🔥 Tinder değil — doğrulanmış, açıklanabilir işe alım
        </motion.div>
        <motion.h1 {...fadeUp(1)} className="text-balance text-5xl font-extrabold leading-tight sm:text-6xl">
          CV gönderip bekleme.{" "}
          <span className="bg-gradient-to-r from-brand to-brand2 bg-clip-text text-transparent">Eşleş, görüş, işe başla.</span>
        </motion.h1>
        <motion.p {...fadeUp(2)} className="mt-5 max-w-xl text-lg text-muted-foreground">
          Çift taraflı, maaş-şeffaf ve açıklanabilir AI iş eşleştirme. İki taraf da beğenince eşleşirsin; skorun nedenini madde madde görürsün.
        </motion.p>
        <motion.div {...fadeUp(3)} className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Button size="lg" className="text-base" onClick={demo}>🚀 Demoyu dene</Button>
          <Button size="lg" variant="outline" className="text-base" onClick={() => router.push("/login")}>Hesap oluştur</Button>
        </motion.div>
        <motion.div {...fadeUp(4)} className="mt-4 text-xs text-muted-foreground">Demo girişi tek tıkla · parola gerekmez</motion.div>
      </section>

      <section className="z-10 mx-auto grid w-full max-w-5xl grid-cols-1 gap-4 px-6 pb-20 sm:grid-cols-2 lg:grid-cols-4">
        {FEATURES.map((f, i) => (
          <motion.div key={f.title} initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }} transition={{ duration: 0.5, delay: i * 0.08 }}
            className="rounded-2xl border border-white/10 bg-white/5 p-5 backdrop-blur">
            <div className="text-3xl">{f.icon}</div>
            <h3 className="mt-3 font-semibold">{f.title}</h3>
            <p className="mt-1 text-sm text-muted-foreground">{f.desc}</p>
          </motion.div>
        ))}
      </section>
    </div>
  );
}
