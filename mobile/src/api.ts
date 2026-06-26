/**
 * Tipli API istemcisi.
 *
 * Sözleşme (görev tanımı) bir auth katmanı tarif eder; gerçek backend ise
 * (backend/main.py) kimlik doğrulaması yapmadan `actor_id` ile çalışır. İstemci
 * iki dünyayı uzlaştırır:
 *   - Mümkünse Authorization: Bearer <token> başlığını ekler.
 *   - feed/swipe/matches çağrılarında backend'in beklediği `actor_id`'yi gönderir.
 *   - login: önce POST /api/auth/login dener; uç yoksa (404) demo bilgilerinden
 *     istemci tarafı oturum üretir.
 */
import { API_BASE_URL } from './config';
import {
  DEMO_ACCOUNTS,
  getSession,
  getToken,
  resolveDemoSession,
  sessionFromServer,
} from './auth';
import type {
  FeedCard,
  FeedResponse,
  MatchDetail,
  MatchesResponse,
  MessagesResponse,
  Role,
  Session,
  SwipeDirection,
  SwipeResponse,
  User,
} from './types';

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
    this.name = 'ApiError';
  }
}

function authHeaders(): Record<string, string> {
  const token = getToken();
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_BASE_URL}${path}`, {
      ...init,
      headers: { ...authHeaders(), ...(init?.headers ?? {}) },
    });
  } catch (e) {
    throw new ApiError(
      0,
      `Sunucuya ulaşılamadı (${API_BASE_URL}). LAN IP ve port doğru mu? ` +
        `Ayrıntı: ${(e as Error).message}`,
    );
  }
  const text = await res.text();
  const data = text ? safeJson(text) : null;
  if (!res.ok) {
    const detail =
      (data && typeof data === 'object' && 'detail' in data
        ? String((data as { detail: unknown }).detail)
        : null) ?? `HTTP ${res.status}`;
    throw new ApiError(res.status, detail);
  }
  return data as T;
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/** Aktif oturumun aktör kimliğini döndürür (yoksa hata). */
function requireActorId(): number {
  const s = getSession();
  if (!s) throw new ApiError(401, 'Oturum yok — önce giriş yapın.');
  return s.actorId;
}

function currentRole(): Role {
  return getSession()?.user.role ?? 'candidate';
}

/* ------------------------------------------------------------------ auth -- */

/**
 * Giriş. Önce gerçek /api/auth/login denenir; uç yoksa demo bilgilerinden
 * istemci tarafı oturum kurulur. Başarısızsa ApiError fırlatır.
 */
export async function login(email: string, password: string): Promise<Session> {
  try {
    const data = await request<{ token: string; user: User }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    if (data?.token && data?.user) {
      return sessionFromServer(data.token, data.user);
    }
  } catch (e) {
    // 404/405 → backend'de auth yok; demo'ya düş. Diğer hatalarda da demo dene.
    if (e instanceof ApiError && e.status === 0) throw e; // ağ hatasını gizleme
  }

  const demo = resolveDemoSession(email, password);
  if (demo) return demo;

  const known = DEMO_ACCOUNTS[email.trim().toLowerCase()];
  if (known) throw new ApiError(401, 'Şifre hatalı.');
  throw new ApiError(401, 'E-posta veya şifre hatalı.');
}

/* ------------------------------------------------------------------ feed -- */

export async function getFeed(): Promise<FeedCard[]> {
  const role = currentRole();
  const actorId = requireActorId();
  const res = await request<FeedResponse>(
    `/api/feed?role=${role}&actor_id=${actorId}`,
  );
  return res.cards;
}

/* ----------------------------------------------------------------- swipe -- */

export async function swipe(
  targetId: number,
  direction: SwipeDirection,
  reason?: string,
): Promise<SwipeResponse> {
  const role = currentRole();
  const actorId = requireActorId();
  return request<SwipeResponse>('/api/swipe', {
    method: 'POST',
    body: JSON.stringify({
      role,
      actor_id: actorId,
      target_id: targetId,
      direction,
      ...(reason ? { reason } : {}),
    }),
  });
}

/* --------------------------------------------------------------- matches -- */

export async function getMatches(): Promise<MatchesResponse> {
  const role = currentRole();
  const actorId = requireActorId();
  return request<MatchesResponse>(
    `/api/matches?role=${role}&actor_id=${actorId}`,
  );
}

export async function getMatch(matchId: number): Promise<MatchDetail> {
  return request<MatchDetail>(`/api/match/${matchId}`);
}

export async function sendMessage(
  matchId: number,
  body: string,
): Promise<MessagesResponse> {
  const role = currentRole();
  return request<MessagesResponse>(`/api/match/${matchId}/message`, {
    method: 'POST',
    body: JSON.stringify({ sender_role: role, body }),
  });
}
