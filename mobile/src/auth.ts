/**
 * Oturum yönetimi: token + kullanıcı bilgisini hem bellekte hem de
 * AsyncStorage'da saklar. Backend gerçek bir /api/auth/login sağlamadığı için
 * (bkz. backend/main.py) demo girişlerinde istemci tarafında sentetik bir
 * oturum üretiriz; tüm uçlar yine de `actor_id` ile çalışır.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

import { DEMO_ACTOR_ID } from './config';
import type { Role, Session, User } from './types';

const STORAGE_KEY = '@ikai/session';

/** Bellekteki güncel oturum (senkron erişim için). */
let current: Session | null = null;

/** Demo giriş bilgileri → aktör eşlemesi.
 *  Backend'de "employer" aktörü bir company değil, bir İLAN (job.id) adına
 *  kaydırır. Trendyol (company 1) job 1 ve 5 sahibi; demo işvereni job 1 sürer.
 */
interface DemoAccount {
  password: string;
  user: User;
  actorId: number;
}

export const DEMO_ACCOUNTS: Record<string, DemoAccount> = {
  'emre@demo.com': {
    password: 'demo1234',
    actorId: 1, // candidate.id = 1 (Emre Dönmez)
    user: {
      id: 1,
      email: 'emre@demo.com',
      role: 'candidate',
      name: 'Emre Dönmez',
      candidate_id: 1,
      company_id: null,
    },
  },
  'recruiter@trendyol.com': {
    password: 'demo1234',
    actorId: 1, // job.id = 1 (Trendyol — Senior Backend Developer)
    user: {
      id: 2,
      email: 'recruiter@trendyol.com',
      role: 'employer',
      name: 'Trendyol İK',
      candidate_id: null,
      company_id: 1,
    },
  },
};

function makeToken(seed: string): string {
  // Gerçek JWT değil; demo oturumunu işaretlemek için yeterli.
  return `demo.${seed}.${Date.now().toString(36)}`;
}

/** actor_id, role'e göre kullanıcıdan türetilir. */
export function actorIdForUser(user: User): number {
  if (user.role === 'candidate') return user.candidate_id ?? DEMO_ACTOR_ID;
  // employer: backend job.id bekler; demo eşlemesinden gelmezse 1'e düş.
  return DEMO_ACCOUNTS[user.email]?.actorId ?? 1;
}

/** Verilen demo bilgileriyle eşleşen oturumu üretir (yoksa null). */
export function resolveDemoSession(email: string, password: string): Session | null {
  const acc = DEMO_ACCOUNTS[email.trim().toLowerCase()];
  if (!acc || acc.password !== password) return null;
  return {
    token: makeToken(email),
    user: acc.user,
    actorId: acc.actorId,
    demo: false,
  };
}

/** Girişsiz demo modu: actor_id = DEMO_ACTOR_ID, aday rolü. */
export function guestSession(): Session {
  return {
    token: makeToken('guest'),
    actorId: DEMO_ACTOR_ID,
    demo: true,
    user: {
      id: DEMO_ACTOR_ID,
      email: 'guest@demo',
      role: 'candidate',
      name: 'Demo Aday',
      candidate_id: DEMO_ACTOR_ID,
      company_id: null,
    },
  };
}

/** Sunucudan dönen token+user'dan oturum kurar (gerçek auth devreye girerse). */
export function sessionFromServer(token: string, user: User): Session {
  return { token, user, actorId: actorIdForUser(user), demo: false };
}

export function getSession(): Session | null {
  return current;
}

export function getToken(): string | null {
  return current?.token ?? null;
}

export function getRole(): Role {
  return current?.user.role ?? 'candidate';
}

export async function saveSession(session: Session): Promise<void> {
  current = session;
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(session));
}

export async function loadSession(): Promise<Session | null> {
  if (current) return current;
  const raw = await AsyncStorage.getItem(STORAGE_KEY);
  if (!raw) return null;
  try {
    current = JSON.parse(raw) as Session;
  } catch {
    current = null;
  }
  return current;
}

export async function clearSession(): Promise<void> {
  current = null;
  await AsyncStorage.removeItem(STORAGE_KEY);
}
