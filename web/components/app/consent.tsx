"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";

// KVKK aydınlatma + rıza bandı (ilk ziyarette). Tercih localStorage'da tutulur.
export function ConsentBanner() {
  const [show, setShow] = useState(false);
  useEffect(() => setShow(!localStorage.getItem("ikai_kvkk")), []);
  if (!show) return null;
  const choose = (v: string) => { localStorage.setItem("ikai_kvkk", v); setShow(false); };
  return (
    <div className="fixed inset-x-0 bottom-0 z-50 border-t border-white/10 bg-background/95 p-4 backdrop-blur">
      <div className="mx-auto flex max-w-4xl flex-col items-center gap-3 sm:flex-row">
        <p className="flex-1 text-sm text-muted-foreground">
          🔒 <b>KVKK:</b> Profilini ve tercihlerini yalnızca eşleştirme için işleriz. Eşleşme skoru{" "}
          <b className="text-foreground">açıklanabilir</b>; otomatik karara <b className="text-foreground">itiraz</b> ve verini{" "}
          <b className="text-foreground">silme</b> hakkın vardır. Hassas veriler (cinsiyet, yaş, foto…) hiç tutulmaz.
        </p>
        <div className="flex shrink-0 gap-2">
          <Button size="sm" variant="ghost" onClick={() => choose("reject")}>Yalnızca zorunlu</Button>
          <Button size="sm" onClick={() => choose("accept")}>Kabul et</Button>
        </div>
      </div>
    </div>
  );
}
