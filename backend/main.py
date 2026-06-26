"""İK-AI — çift taraflı, açıklanabilir AI iş eşleştirme (FastAPI, v2).

Fazlar:
  • Çekirdek: feed → swipe → çift beğeni → match → sohbet
  • AI: CV → profil (LLM/sezgisel) + semantik (embedding) eşleştirme
  • Çok kullanıcılı: kayıt/giriş (token) + RBAC (aday/işveren/admin) + işveren pipeline
  • Güven: şirket doğrulama, ghosting/cevap skoru, maaş şeffaflığı, aktif-aday durumu

Auth: HMAC imzalı token (Authorization: Bearer). feed/swipe geriye dönük
uyumluluk için token YOKSA `actor_id` parametresiyle demo modunda da çalışır.
"""

from __future__ import annotations

import os

from fastapi import Depends, FastAPI, Header, HTTPException, Request, WebSocket, WebSocketDisconnect
from fastapi.responses import RedirectResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from . import auth, cache, copilot, cv_parser, embeddings, matching, realtime
from . import store as db   # DATABASE_URL varsa Postgres+pgvector, yoksa SQLite

app = FastAPI(title="İK-AI", version="0.2.0")


@app.on_event("startup")
def _startup():
    db.init_db()


@app.get("/api/health")
def health():
    """Docker/load-balancer sağlık kontrolü."""
    return {"status": "ok", "version": app.version, "db": db.backend_name(), "redis": cache.status()}


# ---- auth bağımlılıkları --------------------------------------------------

def current_user(authorization: str | None = Header(None)) -> dict | None:
    if not authorization or not authorization.lower().startswith("bearer "):
        return None
    payload = auth.verify_token(authorization.split(" ", 1)[1])
    if not payload:
        return None
    conn = db.connect()
    try:
        return db.get_user_by_id(conn, payload["uid"])
    finally:
        conn.close()


def require_user(user: dict | None = Depends(current_user)) -> dict:
    if not user:
        raise HTTPException(401, "giriş gerekli")
    return user


def require_role(*roles):
    def dep(user: dict = Depends(require_user)) -> dict:
        if user["role"] not in roles:
            raise HTTPException(403, "bu işlem için yetkiniz yok")
        return user
    return dep


def _user_public(u: dict) -> dict:
    return {k: u.get(k) for k in ("id", "email", "role", "name", "candidate_id", "company_id")}


# ---- kart kurucular -------------------------------------------------------

def _job_card(conn, job, candidate, semantic):
    company = db.get_company(conn, job["company_id"])
    result = matching.score(candidate, job, semantic)
    return {
        "type": "job", "id": job["id"], "title": job["title"], "company": company,
        "city": job["city"], "work_mode": job["work_mode"],
        "employment_type": job["employment_type"], "seniority": job["seniority"],
        "salary_min": job["salary_min"], "salary_max": job["salary_max"],
        "currency": job["currency"], "must_skills": job["must_skills"],
        "nice_skills": job["nice_skills"], "min_years": job["min_years"],
        "description": job["description"], "posted_days_ago": job["posted_days_ago"],
        "match": result,
        "liked_you": db.has_right_swipe(conn, "employer", job["id"], "candidate", candidate["id"]),
    }


def _candidate_card(conn, candidate, job, semantic):
    result = matching.score(candidate, job, semantic)
    return {
        "type": "candidate", "id": candidate["id"], "name": candidate["name"],
        "title": candidate["title"], "seniority": candidate["seniority"],
        "years": candidate["years"], "city": candidate["city"],
        "work_mode_pref": candidate["work_mode_pref"],
        "salary_expect_min": candidate["salary_expect_min"],
        "salary_expect_max": candidate["salary_expect_max"], "currency": candidate["currency"],
        "skills": candidate["skills"], "languages": candidate["languages"],
        "status": candidate["status"], "avatar": candidate["avatar"], "bio": candidate["bio"],
        "match": result,
        "liked_you": db.has_right_swipe(conn, "candidate", candidate["id"], "job", job["id"]),
    }


def _resolve_actor(conn, role, actor_id, user):
    """Token varsa aktörü tokendan türetir; yoksa actor_id (demo) kullanır."""
    if role == "candidate":
        if actor_id:
            return actor_id
        if user and user["role"] == "candidate" and user["candidate_id"]:
            return user["candidate_id"]
        raise HTTPException(400, "aday id gerekli (veya aday olarak giriş yapın)")
    if role == "employer":
        if not actor_id:
            raise HTTPException(400, "ilan (job) id gerekli")
        if user and user["role"] == "employer":
            job = db.get_job(conn, actor_id)
            if job and job["company_id"] != user["company_id"]:
                raise HTTPException(403, "bu ilan sizin şirketinize ait değil")
        return actor_id
    raise HTTPException(400, "role 'candidate' veya 'employer' olmalı")


# ---- auth -----------------------------------------------------------------

class RegisterIn(BaseModel):
    email: str
    password: str
    role: str          # candidate | employer
    name: str


@app.post("/api/auth/register")
def register(r: RegisterIn):
    if r.role not in ("candidate", "employer"):
        raise HTTPException(400, "role candidate veya employer olmalı")
    if len(r.password) < 6:
        raise HTTPException(400, "parola en az 6 karakter olmalı")
    conn = db.connect()
    try:
        if db.get_user_by_email(conn, r.email):
            raise HTTPException(409, "bu e-posta zaten kayıtlı")
        cid = coid = None
        if r.role == "candidate":
            cid = db.create_candidate_profile(conn, r.name)
        else:
            coid = db.create_company(conn, r.name)
        uid = db.create_user(conn, r.email, auth.hash_password(r.password), r.role, r.name, cid, coid)
        conn.commit()
        user = db.get_user_by_id(conn, uid)
        return {"token": auth.make_token(uid, r.role), "user": _user_public(user)}
    finally:
        conn.close()


class LoginIn(BaseModel):
    email: str
    password: str


@app.post("/api/auth/login")
def login(l: LoginIn, request: Request):
    ip = request.client.host if request.client else "?"
    if not cache.rate_limit(f"login:{ip}", 20, 60):
        raise HTTPException(429, "çok fazla giriş denemesi — biraz bekleyin")
    conn = db.connect()
    try:
        u = db.get_user_by_email(conn, l.email)
        if not u or not auth.verify_password(l.password, u["password_hash"]):
            raise HTTPException(401, "e-posta veya parola hatalı")
        return {"token": auth.make_token(u["id"], u["role"]), "user": _user_public(u)}
    finally:
        conn.close()


@app.get("/api/auth/me")
def me(user: dict = Depends(require_user)):
    return {"user": _user_public(user)}


# ---- feed -----------------------------------------------------------------

@app.get("/api/feed")
def feed(role: str, actor_id: int | None = None, user: dict | None = Depends(current_user)):
    conn = db.connect()
    try:
        actor_id = _resolve_actor(conn, role, actor_id, user)
        if role == "candidate":
            candidate = db.get_candidate(conn, actor_id)
            if not candidate:
                raise HTTPException(404, "aday bulunamadı")
            # semantik skorlar: SQLite'ta bellek-içi, Postgres'te pgvector ANN
            scores = db.embedding_scores(conn, embeddings.vec(matching.profile_text(candidate)), "job")
            seen = db.swiped_target_ids(conn, "candidate", actor_id, "job")
            cards = [_job_card(conn, j, candidate, scores.get(j["id"], 0.0))
                     for j in db.all_jobs(conn) if j["id"] not in seen]
        else:
            job = db.get_job(conn, actor_id)
            if not job:
                raise HTTPException(404, "ilan bulunamadı")
            scores = db.embedding_scores(conn, embeddings.vec(matching.job_text(job)), "candidate")
            seen = db.swiped_target_ids(conn, "employer", actor_id, "candidate")
            cards = [_candidate_card(conn, c, job, scores.get(c["id"], 0.0))
                     for c in db.all_candidates(conn)
                     if c["id"] not in seen and c["status"] != "not_looking"]
        cards.sort(key=lambda c: (c["liked_you"], c["match"]["score"]), reverse=True)
        return {"role": role, "actor_id": actor_id, "cards": cards}
    finally:
        conn.close()


# ---- swipe ----------------------------------------------------------------

class SwipeIn(BaseModel):
    role: str
    target_id: int
    direction: str
    actor_id: int | None = None
    reason: str | None = None


@app.post("/api/swipe")
def swipe(s: SwipeIn, user: dict | None = Depends(current_user)):
    conn = db.connect()
    try:
        actor_id = _resolve_actor(conn, s.role, s.actor_id, user)
        if s.role == "candidate":
            candidate, job = db.get_candidate(conn, actor_id), db.get_job(conn, s.target_id)
            if not (candidate and job):
                raise HTTPException(404, "aday/ilan bulunamadı")
            db.record_swipe(conn, "candidate", actor_id, "job", s.target_id, s.direction, s.reason)
            other_liked = db.has_right_swipe(conn, "employer", s.target_id, "candidate", actor_id)
        else:
            job, candidate = db.get_job(conn, actor_id), db.get_candidate(conn, s.target_id)
            if not (candidate and job):
                raise HTTPException(404, "ilan/aday bulunamadı")
            db.record_swipe(conn, "employer", actor_id, "candidate", s.target_id, s.direction, s.reason)
            other_liked = db.has_right_swipe(conn, "candidate", s.target_id, "job", actor_id)

        matched, match_id = False, None
        if s.direction in ("right", "super") and other_liked:
            sem = embeddings.cosine(embeddings.vec(matching.profile_text(candidate)),
                                    embeddings.vec(matching.job_text(job)))
            result = matching.score(candidate, job, sem)
            match_id = db.create_match(conn, candidate["id"], job["id"],
                                       job["company_id"], result["score"])
            matched = True
            # canlı eşleşme bildirimi → iki tarafın user kanalına
            comp = db.get_company(conn, job["company_id"])
            cu = db.get_user_by_candidate(conn, candidate["id"])
            eu = db.get_user_by_company(conn, job["company_id"])
            if cu:
                cache.publish_event(f"user:{cu['id']}", {
                    "type": "match", "match_id": match_id, "score": result["score"],
                    "title": f"{job['title']} @ {comp['name']}", "logo": comp["logo"]})
            if eu:
                cache.publish_event(f"user:{eu['id']}", {
                    "type": "match", "match_id": match_id, "score": result["score"],
                    "title": candidate["name"], "logo": candidate["avatar"]})
        conn.commit()

        out = {"matched": matched, "match_id": match_id}
        if matched:
            company = db.get_company(conn, job["company_id"])
            out["match_card"] = {
                "candidate": {"name": candidate["name"], "title": candidate["title"],
                              "avatar": candidate["avatar"]},
                "job": {"title": job["title"], "company": company["name"], "logo": company["logo"]},
                "score": match_id and db.get_match(conn, match_id)["score"],
            }
        return out
    finally:
        conn.close()


@app.get("/api/explain")
def explain(role: str, actor_id: int, target_id: int):
    conn = db.connect()
    try:
        if role == "candidate":
            candidate, job = db.get_candidate(conn, actor_id), db.get_job(conn, target_id)
        else:
            job, candidate = db.get_job(conn, actor_id), db.get_candidate(conn, target_id)
        if not (candidate and job):
            raise HTTPException(404, "bulunamadı")
        sem = embeddings.cosine(embeddings.vec(matching.profile_text(candidate)),
                                embeddings.vec(matching.job_text(job)))
        return matching.score(candidate, job, sem)
    finally:
        conn.close()


# ---- eşleşmeler & sohbet --------------------------------------------------

@app.get("/api/matches")
def matches(role: str, actor_id: int | None = None, user: dict | None = Depends(current_user)):
    conn = db.connect()
    try:
        actor_id = _resolve_actor(conn, role, actor_id, user)
        rows = (db.matches_for_candidate(conn, actor_id) if role == "candidate"
                else db.matches_for_job(conn, actor_id))
        out = []
        for m in rows:
            job = db.get_job(conn, m["job_id"])
            company = db.get_company(conn, m["company_id"])
            candidate = db.get_candidate(conn, m["candidate_id"])
            msgs = db.messages_for_match(conn, m["id"])
            out.append({
                "match_id": m["id"], "score": m["score"], "status": m["status"],
                "job": {"id": job["id"], "title": job["title"]},
                "company": {"name": company["name"], "logo": company["logo"]},
                "candidate": {"id": candidate["id"], "name": candidate["name"],
                              "title": candidate["title"], "avatar": candidate["avatar"]},
                "last_message": msgs[-1]["body"] if msgs else None,
                "message_count": len(msgs),
            })
        return {"matches": out}
    finally:
        conn.close()


@app.get("/api/match/{match_id}")
def match_detail(match_id: int):
    conn = db.connect()
    try:
        m = db.get_match(conn, match_id)
        if not m:
            raise HTTPException(404, "eşleşme yok")
        return {
            "match_id": m["id"], "score": m["score"], "status": m["status"],
            "job": db.get_job(conn, m["job_id"]), "company": db.get_company(conn, m["company_id"]),
            "candidate": db.get_candidate(conn, m["candidate_id"]),
            "messages": db.messages_for_match(conn, m["id"]),
        }
    finally:
        conn.close()


class MessageIn(BaseModel):
    sender_role: str
    body: str


@app.post("/api/match/{match_id}/message")
def post_message(match_id: int, msg: MessageIn):
    conn = db.connect()
    try:
        if not db.get_match(conn, match_id):
            raise HTTPException(404, "eşleşme yok")
        body = msg.body.strip()
        db.add_message(conn, match_id, msg.sender_role, body)
        conn.commit()
        # canlı iletim: o sohbete bakan diğer taraf anında alsın
        cache.publish_event(f"match:{match_id}", {
            "type": "message", "match_id": match_id,
            "message": {"sender_role": msg.sender_role, "body": body},
        })
        return {"messages": db.messages_for_match(conn, match_id)}
    finally:
        conn.close()


@app.websocket("/api/ws")
async def ws_endpoint(websocket: WebSocket):
    """Canlı sohbet + bildirim kanalı. Bağlanırken ?token=<jwt>&match_id=<id?>.
    Mesajlar REST ile yazılır; WebSocket yalnızca canlı iletim/bildirim içindir."""
    payload = auth.verify_token(websocket.query_params.get("token") or "")
    if not payload:
        await websocket.close(code=4401)
        return
    channels = [f"user:{payload['uid']}"]          # bildirimler
    match_id = websocket.query_params.get("match_id")
    if match_id:
        channels.append(f"match:{match_id}")       # o sohbetin canlı mesajları
    await realtime.hub.connect(websocket, channels)
    try:
        while True:
            await websocket.receive_text()         # keepalive (gelen yok sayılır)
    except WebSocketDisconnect:
        pass
    finally:
        await realtime.hub.disconnect(websocket, channels)


# ---- AI: CV → profil ------------------------------------------------------

class CVIn(BaseModel):
    text: str
    apply: bool = False


@app.post("/api/cv/parse")
def cv_parse(c: CVIn, user: dict = Depends(require_role("candidate"))):
    """CV metninden profil çıkarır (LLM varsa, yoksa sezgisel). apply=true ise profile yazar."""
    profile = cv_parser.extract(c.text)
    conn = db.connect()
    try:
        if c.apply and user.get("candidate_id"):
            db.update_candidate_profile(conn, user["candidate_id"], profile)
            conn.commit()
        return {"source": profile.get("_source"), "profile": profile, "applied": bool(c.apply)}
    finally:
        conn.close()


# ---- aday: durum (aktif-aday doğrulaması) ---------------------------------

class StatusIn(BaseModel):
    status: str


@app.post("/api/candidate/status")
def set_status(s: StatusIn, user: dict = Depends(require_role("candidate"))):
    conn = db.connect()
    try:
        db.update_candidate_status(conn, user["candidate_id"], s.status)
        conn.commit()
        return {"ok": True, "status": s.status}
    except ValueError as e:
        raise HTTPException(400, str(e))
    finally:
        conn.close()


# ---- işveren: ilan + pipeline ---------------------------------------------

class JobIn(BaseModel):
    title: str
    seniority: str = "mid"
    employment_type: str = "full_time"
    work_mode: str = "hybrid"
    city: str = "İstanbul"
    salary_min: int
    salary_max: int
    currency: str = "TL"
    must_skills: list[str] = []
    nice_skills: list[str] = []
    languages: list[str] = ["tr"]
    min_years: int = 0
    description: str = ""


@app.post("/api/employer/jobs")
def create_job(j: JobIn, user: dict = Depends(require_role("employer"))):
    # Maaş şeffaflığı zorunlu — aralıksız ilan kabul edilmez.
    if not j.salary_min or not j.salary_max or j.salary_min > j.salary_max:
        raise HTTPException(400, "Maaş aralığı zorunludur (şeffaflık) ve min ≤ max olmalı")
    conn = db.connect()
    try:
        jid = db.insert_job(conn, user["company_id"], j.model_dump())
        db.add_audit(conn, user["email"], "job_create", f"job {jid}: {j.title}")
        conn.commit()
        return {"job_id": jid}
    finally:
        conn.close()


@app.get("/api/employer/jobs")
def my_jobs(user: dict = Depends(require_role("employer"))):
    conn = db.connect()
    try:
        return {"jobs": [{"id": j["id"], "title": j["title"], "city": j["city"],
                          "work_mode": j["work_mode"], "salary_min": j["salary_min"],
                          "salary_max": j["salary_max"], "currency": j["currency"]}
                         for j in db.jobs_for_company(conn, user["company_id"])]}
    finally:
        conn.close()


@app.get("/api/employer/pipeline")
def pipeline(job_id: int, user: dict = Depends(require_role("employer"))):
    conn = db.connect()
    try:
        job = db.get_job(conn, job_id)
        if not job or job["company_id"] != user["company_id"]:
            raise HTTPException(403, "bu ilana erişiminiz yok")
        cols = {s: [] for s in db._PIPELINE}
        for m in db.matches_for_job(conn, job_id):
            cand = db.get_candidate(conn, m["candidate_id"])
            cols.setdefault(m["status"], []).append({
                "match_id": m["id"], "score": m["score"],
                "candidate": {"id": cand["id"], "name": cand["name"],
                              "title": cand["title"], "avatar": cand["avatar"]},
            })
        return {"job": {"id": job["id"], "title": job["title"]},
                "columns": cols, "order": db._PIPELINE}
    finally:
        conn.close()


class StageIn(BaseModel):
    status: str


@app.post("/api/employer/pipeline/{match_id}/status")
def set_stage(match_id: int, s: StageIn, user: dict = Depends(require_role("employer"))):
    conn = db.connect()
    try:
        m = db.get_match(conn, match_id)
        if not m:
            raise HTTPException(404, "eşleşme yok")
        job = db.get_job(conn, m["job_id"])
        if job["company_id"] != user["company_id"]:
            raise HTTPException(403, "yetki yok")
        db.update_match_status(conn, match_id, s.status)
        db.add_audit(conn, user["email"], "pipeline_move", f"match {match_id} -> {s.status}")
        conn.commit()
        return {"ok": True, "status": s.status}
    except ValueError as e:
        raise HTTPException(400, str(e))
    finally:
        conn.close()


# ---- güven: şikâyet -------------------------------------------------------

class ReportIn(BaseModel):
    target_type: str    # job | candidate | company
    target_id: int
    reason: str


@app.post("/api/report")
def report(r: ReportIn, user: dict = Depends(require_user)):
    conn = db.connect()
    try:
        db.add_report(conn, user["id"], r.target_type, r.target_id, r.reason)
        conn.commit()
        return {"ok": True}
    finally:
        conn.close()


# ---- admin ----------------------------------------------------------------

@app.get("/api/admin/stats")
def admin_stats(user: dict = Depends(require_role("admin"))):
    conn = db.connect()
    try:
        return db.stats(conn)
    finally:
        conn.close()


@app.get("/api/admin/companies")
def admin_companies(user: dict = Depends(require_role("admin"))):
    conn = db.connect()
    try:
        return {"companies": db.all_companies(conn)}
    finally:
        conn.close()


class VerifyIn(BaseModel):
    verified: bool


@app.post("/api/admin/companies/{company_id}/verify")
def admin_verify(company_id: int, v: VerifyIn, user: dict = Depends(require_role("admin"))):
    conn = db.connect()
    try:
        if not db.get_company(conn, company_id):
            raise HTTPException(404, "şirket yok")
        db.set_company_verified(conn, company_id, v.verified)
        db.add_audit(conn, user["email"], "verify_company",
                     f"company {company_id} -> {'doğrulandı' if v.verified else 'kaldırıldı'}")
        conn.commit()
        return {"ok": True, "verified": v.verified}
    finally:
        conn.close()


@app.get("/api/admin/reports")
def admin_reports(user: dict = Depends(require_role("admin"))):
    conn = db.connect()
    try:
        return {"reports": db.list_reports(conn)}
    finally:
        conn.close()


@app.post("/api/admin/reports/{report_id}/resolve")
def admin_resolve(report_id: int, user: dict = Depends(require_role("admin"))):
    conn = db.connect()
    try:
        db.resolve_report(conn, report_id)
        db.add_audit(conn, user["email"], "resolve_report", f"report {report_id}")
        conn.commit()
        return {"ok": True}
    finally:
        conn.close()


@app.get("/api/admin/users")
def admin_users(user: dict = Depends(require_role("admin"))):
    conn = db.connect()
    try:
        return {"users": db.all_users(conn)}
    finally:
        conn.close()


@app.get("/api/admin/audit")
def admin_audit(user: dict = Depends(require_role("admin"))):
    conn = db.connect()
    try:
        return {"logs": db.list_audit(conn)}
    finally:
        conn.close()


# ---- demo seçiciler -------------------------------------------------------

@app.get("/api/jobs")
def list_jobs():
    conn = db.connect()
    try:
        out = []
        for j in db.all_jobs(conn):
            company = db.get_company(conn, j["company_id"])
            out.append({"id": j["id"], "title": j["title"],
                        "company": company["name"], "logo": company["logo"]})
        return {"jobs": out}
    finally:
        conn.close()


@app.get("/api/candidates")
def list_candidates():
    conn = db.connect()
    try:
        return {"candidates": [
            {"id": c["id"], "name": c["name"], "title": c["title"], "avatar": c["avatar"]}
            for c in db.all_candidates(conn)]}
    finally:
        conn.close()


# ---- İK copilot (taşınabilir copilot-core; açıklar & önerir, karar vermez) ---

class CopilotIn(BaseModel):
    question: str


@app.get("/api/copilot/status")
def copilot_status(user: dict = Depends(require_user)):
    """Aktif sağlayıcı (Claude / OpenAI-uyumlu / yerel) veya çevrimdışı."""
    return copilot.status()


@app.post("/api/copilot/ask")
def copilot_ask(inp: CopilotIn, user: dict = Depends(require_user)):
    q = (inp.question or "").strip()
    if not q:
        raise HTTPException(400, "soru gerekli")
    conn = db.connect()
    try:
        return copilot.ask(conn, q)
    finally:
        conn.close()


@app.post("/api/copilot/stream")
def copilot_stream(inp: CopilotIn, user: dict = Depends(require_user)):
    q = (inp.question or "").strip()
    if not q:
        raise HTTPException(400, "soru gerekli")
    conn = db.connect()
    try:
        gen = copilot.stream_events(conn, q)   # bağlam burada (conn açıkken) kurulur
    finally:
        conn.close()                            # üretici conn'a dokunmaz
    return StreamingResponse(gen(), media_type="text/event-stream",
                             headers={"Cache-Control": "no-cache",
                                      "X-Accel-Buffering": "no"})


# ---- statik frontend (en sona mount; /api yolları önce eşleşir) -----------

_FRONTEND = os.path.join(os.path.dirname(os.path.dirname(__file__)), "frontend")
if os.path.isdir(_FRONTEND):
    app.mount("/", StaticFiles(directory=_FRONTEND, html=True), name="frontend")
else:  # pragma: no cover
    @app.get("/")
    def root():
        return RedirectResponse("/docs")
