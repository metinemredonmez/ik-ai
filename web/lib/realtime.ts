// Gerçek-zaman WebSocket istemcisi (canlı sohbet + eşleşme bildirimi).
// URL: NEXT_PUBLIC_WS_URL varsa onu; yoksa aynı origin (prod'da nginx /api/ws'i proxy'ler).
// DEV (web :3000, backend :8137): NEXT_PUBLIC_WS_URL=ws://localhost:8137 ver.
import { getSession } from "./api";

function wsBase(): string {
  if (process.env.NEXT_PUBLIC_WS_URL) return process.env.NEXT_PUBLIC_WS_URL;
  if (typeof window === "undefined") return "";
  return (location.protocol === "https:" ? "wss://" : "ws://") + location.host;
}

export type RealtimeEvent =
  | { type: "message"; match_id: number; message: { sender_role: string; body: string } }
  | { type: "match"; match_id: number; score: number; title: string; logo: string };

/** WS bağlantısı açar; olayları onEvent'e iletir. Oto-reconnect. Kapatıcı döner. */
export function connectRealtime(opts: { matchId?: number; onEvent: (e: RealtimeEvent) => void }): () => void {
  const s = getSession();
  const base = wsBase();
  if (!s || !base) return () => {};
  const url = `${base}/api/ws?token=${encodeURIComponent(s.token)}${opts.matchId ? `&match_id=${opts.matchId}` : ""}`;
  let ws: WebSocket | null = null;
  let closed = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const open = () => {
    try {
      ws = new WebSocket(url);
    } catch {
      return;
    }
    ws.onmessage = (e) => {
      try {
        opts.onEvent(JSON.parse(e.data) as RealtimeEvent);
      } catch {
        /* yoksay */
      }
    };
    ws.onclose = () => {
      if (!closed) timer = setTimeout(open, 2000);
    };
    ws.onerror = () => ws?.close();
  };
  open();
  return () => {
    closed = true;
    if (timer) clearTimeout(timer);
    ws?.close();
  };
}
