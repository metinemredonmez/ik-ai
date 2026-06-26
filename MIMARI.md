# İK-AI — Tam Mimari & Yapılacaklar (baştan)

> Çift taraflı, açıklanabilir AI iş eşleştirme platformu ("Tinder for jobs" arayüzü;
> asıl değer: **karşılıklı beğeni + maaş şeffaflığı + açıklanabilir skor + doğrulanmış işveren**).
> Bu dosya hedef mimarinin tamamını ve durumunu (✅ yapıldı / 🟡 kısmi / ⬜ kaldı) gösterir.

---

## 1. Sistem mimarisi (yüksek seviye)

```
                 ┌──────────────┐   ┌──────────────┐   ┌──────────────┐
   İSTEMCİLER →  │ Web (Next.js)│   │ Mobil (Expo) │   │ Landing/SEO  │
                 │ aday/işv/adm │   │ aday + işv   │   │ (pazarlama)  │
                 └──────┬───────┘   └──────┬───────┘   └──────┬───────┘
                        └──────── /api (HTTPS) ───────────────┘
                                       │
                        ┌──────────────▼───────────────┐
   GİRİŞ/PROXY →        │ nginx / traefik  (TLS, rate)  │  ⬜
                        └──────────────┬───────────────┘
                                       │
                        ┌──────────────▼───────────────┐
   UYGULAMA →           │  FastAPI  (modüler monolit)   │
                        │  REST + WebSocket             │
                        └──┬───────┬───────┬─────────┬──┘
                           │       │       │         │
              ┌────────────▼┐ ┌────▼────┐ ┌▼───────┐ ┌▼──────────┐
   VERİ/AI →  │ PostgreSQL  │ │ Redis   │ │ Object │ │ LLM / AI  │
              │ + pgvector  │ │ cache/  │ │ store  │ │ Claude /  │
              │ (ANN)       │ │ pub-sub │ │ (S3)   │ │ OpenAI /  │
              └─────────────┘ │ /queue  │ │ CV/vid │ │ offline   │
                              └─────────┘ └────────┘ └───────────┘
                                   │
                        ┌──────────▼───────────┐
   ASYNC →              │ İş kuyruğu (Celery/RQ)│  ⬜
                        │ CV parse, embed, mail │
                        └───────────────────────┘
```

**MVP gerçeği:** Tek FastAPI süreci (modüler monolit) + PostgreSQL/pgvector + Redis,
Docker Compose ile. Ölçek geldikçe servisler ayrılır (bkz. §11).

---

## 2. Bileşenler & sorumluluklar

| Katman | Teknoloji | Sorumluluk | Durum |
|---|---|---|---|
| Web istemci | Next.js 16 + Tailwind v4 + shadcn/ui | aday swipe, işveren paneli+pipeline, admin, landing | ✅ |
| Mobil istemci | Expo + RN + NativeWind + RN Reusables | aday + işveren swipe, eşleşme, sohbet, bildirim | ✅ (push hariç) |
| API | FastAPI (REST) | tüm iş mantığı, auth, eşleştirme | ✅ |
| Gerçek-zaman | WebSocket + Redis pub/sub | canlı sohbet, bildirim | ⬜ |
| Veri | PostgreSQL + pgvector | ilişkisel + vektör (semantik) | ✅ |
| Önbellek/kuyruk | Redis | rate-limit, cache, pub/sub, kuyruk | 🟡 (rate-limit+health) |
| Dosya | S3 uyumlu obje deposu | CV (PDF), video profil, logo | ⬜ |
| AI | embedding + LLM (copilot, CV) | semantik, açıklama, asistan | 🟡 |
| Proxy/TLS | nginx/traefik | TLS, gzip, rate, statik | ⬜ |
| CI/CD | GitHub Actions + pytest | test + dağıtım | ⬜ |

---

## 3. Backend modül haritası (`backend/`)

| Modül | Sorumluluk | Durum |
|---|---|---|
| `main.py` | rota kaydı, auth bağımlılıkları, statik servis, health | ✅ |
| `auth.py` | parola (PBKDF2), imzalı token, RBAC | ✅ (→ JWT/argon2 ⬜) |
| `store.py` | veri katmanı facade (`DATABASE_URL` → PG, yoksa SQLite) | ✅ |
| `db.py` / `db_pg.py` | SQLite / PostgreSQL+pgvector backend'leri (aynı yüzey) | ✅ |
| `matching.py` | açıklanabilir ağırlıklı skor + semantik bileşen | ✅ |
| `embeddings.py` | sabit-boyutlu yoğun embedding (hashing → pgvector) | ✅ (→ gerçek model ⬜) |
| `skills.py` | yetenek ontolojisi + çıkarım kenarları (FastAPI⇒Python) | ✅ |
| `cv_parser.py` / `llm.py` | CV → profil (LLM/heuristic) | ✅ (PDF ⬜) |
| `copilot.py` | İK copilot (taşınabilir copilot-core; ask + SSE) | ✅ |
| `cache.py` | Redis sarmalayıcı (rate-limit, status; → cache/pubsub) | 🟡 |
| `seed_data.py` | Türkçe demo verisi + kullanıcılar + ön-beğeniler | ✅ |
| `realtime.py` | WebSocket hub + Redis pub/sub (canlı sohbet + bildirim) | ✅ (backend) |
| `notifications.py` | e-posta + push (Expo) gönderimi | ⬜ |
| `verification.py` | MERSİS/vergi-no + e-posta domaini + telefon | ⬜ |
| `billing.py` | abonelik / ödeme (işveren) | ⬜ |
| `tasks.py` | async işler (embed, mail, CV) | ⬜ |

---

## 4. Veri modeli (PostgreSQL)

**Mevcut (✅):** `companies`, `candidates` (+`embedding vector`), `jobs` (+`embedding vector`),
`users` (RBAC), `swipes` (UNIQUE actor↔target), `matches` (pipeline status), `messages`,
`reports` (moderasyon), `audit_logs`. HNSW indeksleri (`idx_cand_vec`, `idx_job_vec`).

**Eklenecek (⬜):**
- `refresh_tokens` / `sessions` (auth sertleştirme)
- `email_verifications`, `password_resets`
- `notifications` (kullanıcı bildirimi), `push_tokens` (Expo)
- `interviews` (görüşme/takvim), `offers`
- `subscriptions`, `payments`, `plan_limits` (billing)
- `company_verifications` (MERSİS/belge), `verification_events`
- `swipe_feedback` (sola kaydırma sebebi → LTR sinyali)
- `videos` (video profil meta), `files` (CV/obje meta)
- `consents` (KVKK rıza kayıtları), `data_deletion_requests`

**İlke:** korumalı nitelikler (cinsiyet, yaş, foto, etnik köken, din, sağlık) **tutulmaz**.

---

## 5. API yüzeyi (domain bazında)

**Mevcut ✅:**
- Auth: `POST /api/auth/register|login`, `GET /api/auth/me`
- Akış: `GET /api/feed`, `POST /api/swipe`, `GET /api/explain`
- Eşleşme/sohbet: `GET /api/matches`, `GET /api/match/{id}`, `POST /api/match/{id}/message`
- Aday: `POST /api/cv/parse`, `POST /api/candidate/status`
- İşveren: `GET|POST /api/employer/jobs`, `GET /api/employer/pipeline`, `POST /api/employer/pipeline/{id}/status`
- Güven: `POST /api/report`
- Admin: `GET /api/admin/stats|companies|reports|users|audit`, `POST /api/admin/companies/{id}/verify`, `POST /api/admin/reports/{id}/resolve`
- Copilot: `GET /api/copilot/status`, `POST /api/copilot/ask`, `POST /api/copilot/stream` (SSE)
- `GET /api/health`

**Eklenecek ⬜:**
- Gerçek-zaman: `WS /api/ws` (sohbet + bildirim kanalları, Redis pub/sub)
- Auth: `POST /api/auth/refresh|logout`, `POST /api/auth/verify-email`, `POST /api/auth/password-reset`
- Bildirim: `GET /api/notifications`, `POST /api/notifications/read`, `POST /api/push/register`
- Görüşme: `POST /api/interviews`, takvim/Meet entegrasyonu
- Doğrulama: `POST /api/employer/verify` (MERSİS/belge yükleme), telefon OTP
- CV: dosya yükleme (`POST /api/cv/upload`, PDF/DOCX → metin)
- Billing: `GET /api/billing/plans`, `POST /api/billing/subscribe`, webhook
- KVKK: `POST /api/me/export`, `POST /api/me/delete`, `POST /api/decision/appeal` (otomatik karara itiraz)

---

## 6. Eşleştirme & AI hattı

```
Aday/İlan → [1] Sert filtreler (maaş, çalışma izni, lokasyon — KURAL, modele bırakılmaz)
         → [2] Semantik geri çağırma (pgvector ANN, embedding kosinüs)        ✅
         → [3] Ağırlıklı kural skoru (yetenek 30 / semantik 10 / deneyim 15 /
                maaş 15 / lokasyon 12 / kıdem 8 / dil 5 / müsaitlik 5)         ✅
         → [4] Açıklama üretimi (+/− gerekçe cümleleri)                        ✅
         → [5] Kişiselleştirme (swipe geri bildiriminden learning-to-rank)    ⬜
```
- **Yetenek ontolojisi** (`JS=JavaScript=Node`) + **çıkarım** (`FastAPI⇒Python`). ✅
- **CV → profil:** `ANTHROPIC_API_KEY` varsa Claude (structured output), yoksa kurallı. ✅
- **İK copilot:** sağlayıcıdan bağımsız (`copilot-core`); Claude / OpenAI-uyumlu / çevrimdışı. **Açıklar/önerir — karar vermez; korumalı nitelik kullanmaz.** ✅
- **Embedding:** şu an hashing-trick (256-dim, bağımlılıksız) → gerçek model/API'ye geçiş tek katman. ⬜
- **Pozisyon-yanlılığı:** swipe verisi üst kartlara yanlı; LTR'de IPS düzeltmesi gerekir. ⬜

---

## 7. Frontend mimarisi

**Web — `web/` (Next.js 16, App Router):** ✅
- Tema: Tailwind v4 + **shadcn/ui** (base-nova), marka pembesi `--primary`, dark.
- Rotalar: `/` (girişsiz landing / girişli aday swipe), `/login`, `/employer`, `/admin`.
- API: `/api/*` rewrite-proxy ile FastAPI (CORS yok). İstemci `lib/api.ts` (token + fetch).
- Bileşenler: SwipeCard (pointer-drag), CV dropzone, "Neden bu skor?" dialog, pipeline kanban (DnD), admin grafik (Recharts), KVKK rıza bandı.
- Landing animasyon: `motion` (Magic UI/Aceternity estetiği).
- (Legacy: `frontend/` vanilla JS — FastAPI servisinde, sıfır-kurulum fallback.)

**Mobil — `mobile/` (Expo + RN + TS):** ✅ (push ⬜)
- NativeWind v4 + **React Native Reusables** (web shadcn ile **ortak marka paleti**).
- Navigasyon: Login → Tabs(Keşfet/Eşleşmeler) → Chat.
- **Role-aware:** aday → iş kartı, işveren → aday kartı (FeedCardView).
- Bildirim: eşleşmede yerel bildirim (expo-notifications). iOS/web bundle doğrulandı.

**Kalan front ⬜:** bildirim çanı (WS), e-posta-doğrulama/parola-sıfırlama ekranları,
SEO ilan detay sayfaları (`/jobs/[id]`), görüşme/takvim UI, video profil oynatıcı,
erişilebilirlik (a11y) + çoklu dil (i18n).

---

## 8. Güvenlik & KVKK

| Konu | Durum |
|---|---|
| Token auth + RBAC (aday/işveren/admin) | ✅ |
| Login rate-limit (Redis) | ✅ |
| Maaş şeffaflığı zorunluluğu | ✅ |
| Açıklanabilir karar + "neden bu skor?" UI | ✅ |
| KVKK rıza bandı | ✅ |
| Korumalı niteliklerin veri modelinde tutulmaması | ✅ |
| JWT/argon2 + httpOnly cookie + refresh token | ⬜ |
| E-posta doğrulama + parola sıfırlama | ⬜ |
| Gerçek şirket doğrulama (MERSİS/vergi-no/e-posta/telefon) | ⬜ |
| Sahte ilan tespiti + ghosting itiraz akışı | ⬜ |
| Veri silme / dışa aktarma + otomatik karara itiraz uçları | ⬜ |
| Global rate-limit + WAF/secrets yönetimi | ⬜ |

---

## 9. Altyapı & dağıtım

**Mevcut ✅ (`docker-compose*.yml`, `Dockerfile`, `web/Dockerfile`, `Makefile`):**
- Servisler: `web` (Next standalone) · `api` (FastAPI) · `db` (pgvector/pg16) · `redis`.
- `api` `db`+`redis` healthy olana kadar bekler; root-olmayan imajlar; healthcheck'ler.
- DEV: backend+db Docker, web yerelde (`make web`). PROD: `make prod` (`--profile web`), tek giriş `:8137`, `IKAI_SECRET` zorunlu.
- Çift backend: `DATABASE_URL` yoksa SQLite (sıfır kurulum `./run.sh`).

**Kalan ⬜:** nginx/traefik + TLS + domain · volüm yedeği · log/metrik/iz (observability) ·
GitHub Actions (pytest + lint + build) · ortam/secrets yönetimi (Vault/KMS) · S3 entegrasyonu.

---

## 10. Ölçekleme yolu

1. **Şimdi:** modüler monolit + PG + Redis (tek süreç, Docker).
2. **Trafik artınca:** uvicorn/gunicorn çok-işçi + PG read-replica + Redis cache + feed materialize.
3. **AI ayrışması:** embedding + matching ayrı servis; pgvector ANN indeks (HNSW) tuning.
4. **Servis ayrımı:** messaging/realtime, billing, verification bağımsız servisler; iş kuyruğu (Celery/RQ).
5. **Mobil:** push altyapısı (Expo/FCM/APNs), OTA güncelleme (EAS).

---

## 11. TAM YAPILACAKLAR (önceliklendirilmiş)

### 🔴 P0 — gerçek launch'tan önce
- [x] **#2 Gerçek-zaman — backend ✅** (`WS /api/ws`, Redis pub/sub, canlı sohbet + eşleşme bildirimi; uçtan uca test edildi) · web istemci bağlandı (canlı mesaj + match toast). **Kalan:** prod'da WS'i tarayıcıya ulaştırmak için **nginx** (aşağıda) · mobil WS + push · imaj rebuild'inde copilot_core'u vendor'la
- [ ] **#3 Auth sertleştirme:** JWT/argon2 + httpOnly cookie + refresh + e-posta doğrulama + parola sıfırlama
- [ ] **Gerçek doğrulama:** MERSİS/vergi-no + e-posta domaini + telefon OTP + sahte ilan tespiti
- [ ] **KVKK akışları:** veri silme/dışa aktarma + otomatik karara itiraz (UI + uç)
- [ ] **Test + CI:** pytest (backend) + Vitest/Playwright (web) + GitHub Actions
- [ ] **Dağıtım:** nginx/traefik + TLS + domain + volüm yedeği + log/metrik

### 🟡 P1 — ürünü tamamlayan
- [ ] PDF/DOCX CV yükleme + parse · S3 obje deposu
- [ ] Görüşme/takvim (Meet/Calendar) entegrasyonu · `interviews`/`offers`
- [ ] Gerçek embedding modeli/API (hashing-trick yerine) + LTR kişiselleştirme
- [ ] Mobil işveren **pipeline** ekranı · OTA (EAS)
- [ ] SEO ilan detay sayfaları (`/jobs/[id]`) · e-posta doğrulama/parola ekranları
- [ ] Video profil (yükleme + oynatma) · erişilebilirlik + i18n

### 🟢 P2 — büyüme / gelir
- [ ] Billing: işveren aboneliği (ilan limiti, AI sıralama, analitik), ödeme + webhook
- [ ] Analitik dashboard (huni, cevap-süresi, ghosting skoru zaman serisi)
- [ ] Çoklu sektör/şehir genişlemesi · headhunting/CV-koçluğu · beyaz-etiket

---

## 12. Çalıştırma (özet)

```bash
# Tam yığın (web+api+db+redis), Docker:
cp .env.example .env && IKAI_SECRET=$(openssl rand -hex 32) make prod   # → http://localhost:8137
# Dev: make dev (backend+db) + make web (Next dev :3000)
# Yerel (Docker'sız, SQLite): PORT=8137 ./run.sh
# Mobil: cd mobile && npm install && npm run web   (Xcode'suz)  | npx expo start (i/a)
```
Demo (parola `demo1234`): `emre@demo.com` (aday) · `recruiter@trendyol.com` (işveren) · `admin@ikai.com`.
