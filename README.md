# İK-AI — Eşleş, görüş, işe başla

Çift taraflı, **açıklanabilir** AI iş eşleştirme platformu. "Tinder for jobs"
arayüzü; ama asıl değer arayüzde değil: **karşılıklı beğeni + maaş şeffaflığı +
skorun gerekçesini gösterme + doğrulanmış işverenler.**

Tam yığın: FastAPI + (SQLite ↔ PostgreSQL/pgvector) + **iki web istemcisi**
(Next.js 16 + Tailwind v4 + shadcn/ui → `web/`, ve sıfır-kurulum vanilla JS → `frontend/`)
+ Expo (React Native + NativeWind + React Native Reusables) mobil.
Tasarım dili: **shadcn/ui (web) + RN Reusables (mobil)** — paylaşılan marka paleti.

## Çalıştır

### Docker (önerilen — dev & prod)

```bash
cp .env.example .env       # IKAI_SECRET + PORT doldur (Docker Desktop 8000'i tutar → 8137 öneririz)

# DEV: backend+db Docker'da; web'i ayrıca yerelde (anında reload)
make dev                   # api + db (PostgreSQL+pgvector) -> http://localhost:8137
make web                   # Next.js dev -> http://localhost:3000 (backend'e proxy)

# PROD: TAM yığın (Next web + api + db), tek dış giriş :8137
IKAI_SECRET=$(openssl rand -hex 32) make prod
make logs   ·   make down
```

- **Üç servis:** `web` (Next.js 16 standalone, **kanonik UI**) + `api` (FastAPI) + `db` (`pgvector/pgvector:pg16`). Prod'da tek dış giriş **`web`**'tir; `/api/*`'i iç ağdan `api`'ye proxy'ler. Veri **`ikai-pg`** volümünde kalıcı; `api` `db` healthy olana kadar bekler; `/api/health` healthcheck'i var.
- **`web` yalnızca `web` profilinde** (prod) çalışır; dev'de web'i `make web` ile yerelde koştur (Next dev reload). PROD kodu imajlara gömer, `IKAI_SECRET` zorunludur.
- Vanilla `frontend/` artık **legacy**: yalnızca venv `./run.sh` yolunda ve iç `api` kökünde kalır; kanonik UI Next.js. (İstersen tamamen kaldırılabilir.)
- Yerel `./run.sh` (Docker'sız) `DATABASE_URL` set etmediği için SQLite kullanır — sıfır kurulum, legacy vanilla UI.

### Veya yerel (venv, Docker'sız)

```bash
PORT=8137 ./run.sh         # 8000 boşsa: ./run.sh
```

Tarayıcı: **http://127.0.0.1:8137** · API dokümanı: **/docs**

### Web (Next.js + shadcn/ui) — `web/`

Modern React istemcisi. FastAPI'yi `/api/*` rewrite-proxy ile çağırır (CORS yok).

```bash
cd web && npm install
BACKEND_URL=http://localhost:8137 npm run dev    # http://localhost:3000 (backend ayrıca çalışmalı)
# üretim derlemesi: npm run build && npm run start
```

Vanilla `frontend/` hâlâ FastAPI tarafından servis edilir (fallback / sıfır-kurulum demo).
Next.js rotaları: `/` (aday), `/login`, `/employer`, `/admin`.

### Mobil (Expo + NativeWind + RN Reusables) — `mobile/`

```bash
cd mobile && npm install && npx expo start
```

Marka token'ları `mobile/tailwind.config.js`'te (web shadcn paletiyle aynı). Detay: `mobile/README.md`.

### Demo hesapları (parola: `demo1234`)

| Rol | E-posta | Açılış |
|---|---|---|
| İş arayan | `emre@demo.com` | `/` (kaydırma) |
| İşveren | `recruiter@trendyol.com` | `/employer.html` |
| Admin | `admin@ikai.com` | `/admin.html` |

`/login.html` üzerinden tek tıkla demo girişi yapılabilir; girişsiz demo da çalışır.

## Fazlar (hepsi bu repoda, çalışır halde)

**1) Çekirdek — açıklanabilir, çift taraflı eşleşme**
Aday iş kartını sağa kaydırır + işveren aday kartını sağa kaydırır → **eşleşme → sohbet**.
Skor 0–100 arası, **tek LLM çağrısından değil**, ağırlıklı bileşenlerden gelir
(`matching.WEIGHTS`: yetenek 30, semantik 10, deneyim 15, maaş 15, lokasyon 12,
kıdem 8, dil 5, müsaitlik 5) ve her bileşen **gerekçe cümlesi** üretir.
Skora **girmeyenler** (tasarımdan, veri modelinde tutulmaz bile): cinsiyet, yaş,
foto, etnik köken, din, sağlık — KVKK/ayrımcılık riski için.

**2) AI çekirdeği**
- **CV → profil:** `/api/cv/parse`. `ANTHROPIC_API_KEY` varsa Claude
  (`claude-opus-4-8`, structured output) ile; yoksa kural tabanlı ayrıştırma.
  Aday sayfasında "📄 CV'den profil" düğmesi.
- **Semantik eşleşme:** CV ↔ ilan embedding kosinüsü (`embeddings.py`, yerel
  TF-IDF). Skora harmanlanır + iki aşamalı erişimi (retrieve→rerank) modeller.
- **Yetenek ontolojisi + çıkarım:** `JS=JavaScript=Node`; ve `FastAPI ⇒ Python`
  gibi ima kenarları (`skills.expand`) — "Python eksik" gibi yanlış sonuçları önler.
- **İK copilot:** `/api/copilot/ask` + `/api/copilot/stream` (SSE). Taşınabilir,
  sağlayıcıdan bağımsız **`copilot-core`** paketi (BotShield ile ortak) ile çalışır:
  Claude / OpenAI-uyumlu / yerel model varsa gerçek yanıt, yoksa **çevrimdışı,
  veriye dayalı Türkçe** yanıt (uygulama kırılmaz). Soru bilinen bir yeteneği
  anarsa o yeteneğe **odaklanır** (grounding). **Açıklar & önerir — işe alım
  kararını vermez; korumalı nitelikleri (cinsiyet/yaş/etnik köken…) kullanmaz.**
  Sağlayıcı seçimi tamamen ortamla (`.env.example`); dumanı: `make smoke`.

**3) Çok kullanıcılı temel**
- **Auth:** kayıt/giriş, HMAC imzalı token (`Authorization: Bearer`), `auth.py`.
- **RBAC:** aday / işveren / admin. Her panel yalnızca kendi rolüne açık.
- **İşveren paneli** (`/employer.html`): aday keşfet (skorlu inceleme), ilan
  oluştur (**maaş aralığı zorunlu**), ve **işe-alım pipeline'ı** (kanban:
  eşleşti → ön görüşme → teknik → teklif → işe alındı / olumsuz).

**4) Güven & büyüme**
- **Şirket doğrulama** (admin onayı → kartta ✓ rozeti), **ghosting/cevap skoru**
  (kartta görünür), **maaş şeffaflığı zorunluluğu**, **aktif-aday durumu**
  (aday "hâlâ arıyor mu?" durumunu günceller, feed'i etkiler).
- **Admin paneli** (`/admin.html`): istatistik, şirket doğrulama, şikâyet
  moderasyonu, kullanıcılar, denetim günlüğü.

**Mobil** (`mobile/`): Expo + React Native + TypeScript iskelet (kaydırma destesi,
giriş, eşleşme, sohbet). Kurulum: `cd mobile && npm install && npx expo start`
(detay: `mobile/README.md`). API tabanı `src/config.ts` (telefon için LAN IP).

## Mimari

```
frontend/  vanilla JS  (index=aday swipe · employer · admin · login)
mobile/    Expo RN/TS  (aday uygulaması)
backend/   FastAPI
  ├── main.py        rotalar + auth bağımlılıkları + statik servis
  ├── auth.py        parola (PBKDF2) + imzalı token + RBAC
  ├── matching.py    açıklanabilir ağırlıklı skor + semantik
  ├── embeddings.py  sabit-boyutlu yoğun embedding (hashing trick → pgvector)
  ├── skills.py      yetenek ontolojisi + çıkarım kenarları
  ├── cv_parser.py   CV → profil (LLM ya da heuristic)
  ├── llm.py         opsiyonel Claude sağlayıcı (CV ayrıştırma)
  ├── copilot.py     İK copilot — taşınabilir copilot-core (ask + SSE stream)
  ├── store.py       veri katmanı facade (DATABASE_URL'e göre backend seçer)
  ├── db.py          SQLite backend + şema (DDL)
  ├── db_pg.py       PostgreSQL + pgvector backend (HNSW indeks, ANN)
  └── seed_data.py   Türkçe demo verisi + ön-beğeniler + kullanıcılar
```

## API (özet)

| Yöntem | Yol | İş |
|---|---|---|
| POST | `/api/auth/register` · `/api/auth/login` | kayıt / giriş → token |
| GET | `/api/feed?role=` | sıralı kart akışı (token'lı veya `actor_id` demo) |
| POST | `/api/swipe` | kaydırma; çift beğeni → match |
| GET | `/api/explain` | skor dökümü |
| GET/POST | `/api/matches` · `/api/match/{id}` · `/api/match/{id}/message` | eşleşme + sohbet |
| POST | `/api/cv/parse` | CV → profil (aday) |
| POST | `/api/candidate/status` | aktif-aday durumu |
| GET/POST | `/api/employer/jobs` | ilanları listele / oluştur (maaş zorunlu) |
| GET/POST | `/api/employer/pipeline` · `/api/employer/pipeline/{id}/status` | kanban + aşama |
| POST | `/api/report` | şikâyet |
| GET/POST | `/api/admin/*` | stats, şirket doğrulama, şikâyet, kullanıcı, audit |

## Üretime giderken

- **DB:** ✅ yapıldı — Docker yolunda **PostgreSQL + pgvector** (HNSW + ANN,
  `store.py` facade ile çift backend). Sıradaki: `embeddings.vec()`'i hashing
  trick'ten **gerçek embedding modeline/API'sine** çevir (boyutu güncelle), gerisi aynı kalır.
- **Auth:** stdlib token/PBKDF2 → vetted kütüphane (PyJWT/argon2) + `IKAI_SECRET`
  rotasyonu + httpOnly cookie.
- **Eşleşme:** kural skoru → + learning-to-rank (swipe geri bildiriminden).
- **Gerçek-zaman:** sohbet REST → WebSocket; bildirim servisi.
- **Güven:** MERSİS/vergi no doğrulaması, sahte ilan tespiti, ghosting itiraz akışı.

## Ortam değişkenleri

| Değişken | Varsayılan | Not |
|---|---|---|
| `PORT` | 8000 | `run.sh` portu |
| `DATABASE_URL` | — | Set ise **PostgreSQL + pgvector**; boşsa SQLite (Docker bunu set eder) |
| `IKAI_DB` | `backend/ikai.db` | SQLite yolu (DATABASE_URL yoksa) |
| `IKAI_SECRET` | dev anahtarı | token imza anahtarı (üretimde zorunlu) |
| `ANTHROPIC_API_KEY` | — | varsa CV ayrıştırma Claude ile |
| `IKAI_LLM_MODEL` | `claude-opus-4-8` | CV ayrıştırma modeli |
