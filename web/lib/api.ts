// API istemcisi + oturum (localStorage). Next rewrite '/api/*'i FastAPI'ye proxy'ler.
export type User = {
  id: number;
  email: string;
  role: "candidate" | "employer" | "admin";
  name: string;
  candidate_id: number | null;
  company_id: number | null;
};
export type Session = { token: string; user: User };

const KEY = "ikai_session";

export function getSession(): Session | null {
  if (typeof window === "undefined") return null;
  try {
    return JSON.parse(localStorage.getItem(KEY) || "null");
  } catch {
    return null;
  }
}
export function setSession(s: Session) {
  localStorage.setItem(KEY, JSON.stringify(s));
}
export function clearSession() {
  localStorage.removeItem(KEY);
}
export function logout() {
  clearSession();
  window.location.href = "/login";
}

type Opts = { method?: string; headers?: Record<string, string>; body?: unknown };

export async function api<T = any>(path: string, opts: Opts = {}): Promise<T> {
  const s = getSession();
  const headers: Record<string, string> = { "Content-Type": "application/json", ...(opts.headers || {}) };
  if (s?.token) headers["Authorization"] = "Bearer " + s.token;
  const body =
    opts.body != null && typeof opts.body !== "string" ? JSON.stringify(opts.body) : (opts.body as string | undefined);
  const r = await fetch(path, { method: opts.method, headers, body });
  const ct = r.headers.get("content-type") || "";
  const data = ct.includes("json") ? await r.json() : await r.text();
  if (!r.ok) throw new Error((data && data.detail) || "HTTP " + r.status);
  return data as T;
}

// Türkçe biçimleyiciler
export const fmt = (n: number) => (n || 0).toLocaleString("tr-TR");
export const modeTr = (m: string) =>
  (({ remote: "Uzaktan", hybrid: "Hibrit", office: "Ofis", any: "Farketmez" } as Record<string, string>)[m] || m);
export const senTr = (s: string) =>
  (({ junior: "Junior", mid: "Mid", senior: "Senior", lead: "Lead", principal: "Principal" } as Record<string, string>)[s] || s);
export const statusTr = (s: string) =>
  (({ active: "Aktif arıyor", open: "Tekliflere açık", passive: "Pasif", not_looking: "Aramıyor" } as Record<string, string>)[s] || s);
export const stageTr = (s: string) =>
  (({ matched: "Eşleşti", interview: "Ön görüşme", technical: "Teknik", offer: "Teklif", hired: "İşe alındı", rejected: "Olumsuz" } as Record<string, string>)[s] || s);
export const scoreColor = (s: number) => (s >= 80 ? "#2ecc71" : s >= 60 ? "#ffd23f" : s >= 40 ? "#ff7a45" : "#ff5470");
