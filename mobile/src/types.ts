/**
 * Backend (FastAPI) sözleşmesinin TypeScript karşılıkları.
 * Şekiller backend/main.py ve backend/db.py'deki gerçek dönüşlerden türetildi.
 */

export type Role = 'candidate' | 'employer';
export type SwipeDirection = 'right' | 'left' | 'super';

/** POST /api/auth/login dönüşündeki kullanıcı (sözleşme). */
export interface User {
  id: number;
  email: string;
  role: Role;
  name: string;
  candidate_id: number | null;
  company_id: number | null;
}

/** Oturum: token + kullanıcı. Bellekte ve AsyncStorage'da saklanır. */
export interface Session {
  token: string;
  user: User;
  /** feed/swipe/matches çağrılarında kullanılacak aktör kimliği. */
  actorId: number;
  /** Gerçek backend token doğrulamadığı için demo oturumu işaretler. */
  demo: boolean;
}

export interface Company {
  id?: number;
  name: string;
  logo: string;
  verified: boolean;
  about?: string;
  response_rate?: number;
  avg_response_hours?: number;
}

export interface MatchScore {
  score: number;
  pros: string[];
  cons: string[];
  parts?: Array<{
    key: string;
    label: string;
    weight: number;
    ratio: number;
    points: number;
  }>;
}

/** GET /api/feed (role=candidate) -> cards[] içindeki iş kartı. */
export interface JobCard {
  type: 'job';
  id: number;
  title: string;
  company: Company;
  city: string;
  work_mode: string;
  employment_type?: string;
  seniority?: string;
  salary_min: number;
  salary_max: number;
  currency: string;
  must_skills: string[];
  nice_skills: string[];
  min_years: number;
  description: string;
  posted_days_ago?: number;
  match: MatchScore;
  liked_you: boolean;
}

/** GET /api/feed (role=employer) -> cards[] içindeki aday kartı. */
export interface CandidateCard {
  type: 'candidate';
  id: number;
  name: string;
  title: string;
  seniority?: string;
  years: number;
  city: string;
  work_mode_pref?: string;
  salary_expect_min: number;
  salary_expect_max: number;
  currency: string;
  skills: string[];
  languages?: string[];
  status?: string;
  avatar: string;
  bio?: string;
  match: MatchScore;
  liked_you: boolean;
}

/** Feed kartı: aday rolünde iş ilanı, işveren rolünde aday. */
export type FeedCard = JobCard | CandidateCard;

export interface FeedResponse {
  role: Role;
  actor_id: number;
  cards: FeedCard[];
}

/** POST /api/swipe dönüşü. */
export interface SwipeResponse {
  matched: boolean;
  match_id: number | null;
  match_card?: {
    candidate: { name: string; title: string; avatar: string };
    job: { title: string; company: string; logo: string };
    score: number;
  };
}

/** GET /api/matches -> matches[] satırı. */
export interface MatchSummary {
  match_id: number;
  score: number;
  status: string;
  job: { id: number; title: string };
  company: { name: string; logo: string };
  candidate: { id?: number; name: string; title: string; avatar: string };
  last_message: string | null;
  message_count: number;
}

export interface MatchesResponse {
  matches: MatchSummary[];
}

/** Tek bir mesaj (GET /api/match/{id}). */
export interface Message {
  id?: number;
  match_id?: number;
  sender_role: Role;
  body: string;
  created_at: string;
}

/** GET /api/match/{id} detay dönüşü. */
export interface MatchDetail {
  match_id: number;
  score: number;
  status: string;
  job: JobCard | { id: number; title: string };
  company: Company;
  candidate: Record<string, unknown> & { name: string; title: string; avatar: string };
  messages: Message[];
}

export interface MessagesResponse {
  messages: Message[];
}
