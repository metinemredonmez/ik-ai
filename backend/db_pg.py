"""PostgreSQL + pgvector veri katmanı.

`db.py` (SQLite) ile AYNI fonksiyon yüzeyini sunar; `store.py` facade'i
`DATABASE_URL` tanımlıysa bunu seçer. Embedding'ler `vector(256)` sütununda
saklanır; semantik akış `embedding_scores` ile HNSW + kosinüs ANN'i kullanır
(retrieve→rerank'in "retrieve" katmanı). JSON alanlar SQLite ile birebir aynı
biçimde TEXT tutulur, böylece okuma/ayrıştırma paylaşılabilir.

Bağımlılık: psycopg[binary]. Yalnızca DATABASE_URL set ise import edilir
(SQLite kullanıcısı psycopg kurmak zorunda kalmaz).
"""

from __future__ import annotations

import json
import os
from datetime import datetime, timezone

import psycopg
from psycopg.rows import dict_row

from . import auth, embeddings, matching, seed_data

DATABASE_URL = os.environ.get("DATABASE_URL", "")
_JSON_FIELDS = {"skills", "languages", "must_skills", "nice_skills"}
_PIPELINE = ["matched", "interview", "technical", "offer", "hired", "rejected"]

SCHEMA = """
CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS companies (
    id SERIAL PRIMARY KEY, name TEXT NOT NULL, verified INTEGER DEFAULT 0,
    response_rate INTEGER DEFAULT 0, avg_response_hours INTEGER DEFAULT 0, logo TEXT, about TEXT
);
CREATE TABLE IF NOT EXISTS candidates (
    id SERIAL PRIMARY KEY, name TEXT NOT NULL, title TEXT, seniority TEXT, years INTEGER,
    city TEXT, work_mode_pref TEXT, employment_type_pref TEXT,
    salary_expect_min INTEGER, salary_expect_max INTEGER, currency TEXT,
    skills TEXT, languages TEXT, status TEXT DEFAULT 'open',
    avatar TEXT, bio TEXT, work_authorization TEXT, embedding vector(256)
);
CREATE TABLE IF NOT EXISTS jobs (
    id SERIAL PRIMARY KEY, company_id INTEGER REFERENCES companies(id),
    title TEXT, seniority TEXT, employment_type TEXT, work_mode TEXT, city TEXT,
    salary_min INTEGER, salary_max INTEGER, currency TEXT,
    must_skills TEXT, nice_skills TEXT, languages TEXT,
    min_years INTEGER, description TEXT, posted_days_ago INTEGER, embedding vector(256)
);
CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY, email TEXT UNIQUE NOT NULL, password_hash TEXT NOT NULL,
    role TEXT NOT NULL, candidate_id INTEGER, company_id INTEGER, name TEXT, created_at TEXT
);
CREATE TABLE IF NOT EXISTS swipes (
    id SERIAL PRIMARY KEY, actor_role TEXT, actor_id INTEGER, target_role TEXT, target_id INTEGER,
    direction TEXT, reason TEXT, created_at TEXT,
    UNIQUE(actor_role, actor_id, target_role, target_id)
);
CREATE TABLE IF NOT EXISTS matches (
    id SERIAL PRIMARY KEY, candidate_id INTEGER, job_id INTEGER, company_id INTEGER,
    score INTEGER, status TEXT DEFAULT 'matched', created_at TEXT,
    UNIQUE(candidate_id, job_id)
);
CREATE TABLE IF NOT EXISTS messages (
    id SERIAL PRIMARY KEY, match_id INTEGER REFERENCES matches(id),
    sender_role TEXT, body TEXT, created_at TEXT
);
CREATE TABLE IF NOT EXISTS reports (
    id SERIAL PRIMARY KEY, reporter_user_id INTEGER, target_type TEXT, target_id INTEGER,
    reason TEXT, status TEXT DEFAULT 'open', created_at TEXT
);
CREATE TABLE IF NOT EXISTS audit_logs (
    id SERIAL PRIMARY KEY, actor TEXT, action TEXT, detail TEXT, created_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_cand_vec ON candidates USING hnsw (embedding vector_cosine_ops);
CREATE INDEX IF NOT EXISTS idx_job_vec  ON jobs       USING hnsw (embedding vector_cosine_ops);
"""


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def connect():
    return psycopg.connect(DATABASE_URL, row_factory=dict_row)


def _clean(row) -> dict:
    if row is None:
        return None
    d = dict(row)
    d.pop("embedding", None)
    for f in _JSON_FIELDS:
        if f in d and isinstance(d[f], str):
            try:
                d[f] = json.loads(d[f])
            except (json.JSONDecodeError, TypeError):
                d[f] = []
    return d


def _cand_vec(c) -> str:
    return embeddings.to_pg(embeddings.vec(matching.profile_text(c)))


def _job_vec(j) -> str:
    return embeddings.to_pg(embeddings.vec(matching.job_text(j)))


def init_db(reset: bool = False) -> None:
    conn = connect()
    try:
        if reset:
            conn.execute("DROP TABLE IF EXISTS messages, matches, swipes, reports, audit_logs, "
                         "users, jobs, candidates, companies CASCADE")
        conn.execute(SCHEMA)
        if conn.execute("SELECT COUNT(*) AS n FROM candidates").fetchone()["n"] == 0:
            _seed(conn)
        conn.commit()
    finally:
        conn.close()


def _seed(conn) -> None:
    for c in seed_data.COMPANIES:
        conn.execute("INSERT INTO companies(id,name,verified,response_rate,avg_response_hours,logo,about)"
                     " VALUES(%s,%s,%s,%s,%s,%s,%s)",
                     (c["id"], c["name"], int(c["verified"]), c["response_rate"],
                      c["avg_response_hours"], c["logo"], c["about"]))
    for c in seed_data.CANDIDATES:
        conn.execute("INSERT INTO candidates(id,name,title,seniority,years,city,work_mode_pref,"
                     "employment_type_pref,salary_expect_min,salary_expect_max,currency,skills,"
                     "languages,status,avatar,bio,work_authorization,embedding)"
                     " VALUES(%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s::vector)",
                     (c["id"], c["name"], c["title"], c["seniority"], c["years"], c["city"],
                      c["work_mode_pref"], c["employment_type_pref"], c["salary_expect_min"],
                      c["salary_expect_max"], c["currency"], json.dumps(c["skills"]),
                      json.dumps(c["languages"]), c["status"], c["avatar"], c["bio"],
                      c["work_authorization"], _cand_vec(c)))
    for j in seed_data.JOBS:
        conn.execute("INSERT INTO jobs(id,company_id,title,seniority,employment_type,work_mode,city,"
                     "salary_min,salary_max,currency,must_skills,nice_skills,languages,min_years,"
                     "description,posted_days_ago,embedding)"
                     " VALUES(%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s::vector)",
                     (j["id"], j["company_id"], j["title"], j["seniority"], j["employment_type"],
                      j["work_mode"], j["city"], j["salary_min"], j["salary_max"], j["currency"],
                      json.dumps(j["must_skills"]), json.dumps(j["nice_skills"]),
                      json.dumps(j["languages"]), j["min_years"], j["description"],
                      j["posted_days_ago"], _job_vec(j)))
    # SERIAL dizilerini açıkça eklenen id'lerin ötesine taşı
    for t in ("companies", "candidates", "jobs"):
        conn.execute(f"SELECT setval(pg_get_serial_sequence('{t}','id'), "
                     f"COALESCE((SELECT MAX(id) FROM {t}), 1))")
    for (ar, ai, tr, ti, d) in seed_data.PRESEED_SWIPES:
        conn.execute("INSERT INTO swipes(actor_role,actor_id,target_role,target_id,direction,created_at)"
                     " VALUES(%s,%s,%s,%s,%s,%s) ON CONFLICT DO NOTHING", (ar, ai, tr, ti, d, _now()))
    pw = auth.hash_password("demo1234")
    for (email, role, cid, coid, name) in seed_data.USERS:
        conn.execute("INSERT INTO users(email,password_hash,role,candidate_id,company_id,name,created_at)"
                     " VALUES(%s,%s,%s,%s,%s,%s,%s)", (email, pw, role, cid, coid, name, _now()))


# ---- okuma ----
def get_candidate(conn, cid):
    return _clean(conn.execute("SELECT * FROM candidates WHERE id=%s", (cid,)).fetchone())


def get_job(conn, jid):
    return _clean(conn.execute("SELECT * FROM jobs WHERE id=%s", (jid,)).fetchone())


def get_company(conn, cid):
    return _clean(conn.execute("SELECT * FROM companies WHERE id=%s", (cid,)).fetchone())


def all_jobs(conn):
    return [_clean(r) for r in conn.execute("SELECT * FROM jobs").fetchall()]


def all_candidates(conn):
    return [_clean(r) for r in conn.execute("SELECT * FROM candidates").fetchall()]


def jobs_for_company(conn, company_id):
    return [_clean(r) for r in conn.execute(
        "SELECT * FROM jobs WHERE company_id=%s ORDER BY id DESC", (company_id,)).fetchall()]


def embedding_scores(conn, query_vec, target):
    """pgvector ANN: kosinüs benzerliği (1 - cosine_distance). {id: skor}."""
    table = "jobs" if target == "job" else "candidates"
    qv = embeddings.to_pg(query_vec)
    rows = conn.execute(
        f"SELECT id, 1 - (embedding <=> %s::vector) AS score FROM {table} "
        f"WHERE embedding IS NOT NULL", (qv,)).fetchall()
    return {r["id"]: float(r["score"]) for r in rows}


# ---- kullanıcılar ----
def get_user_by_email(conn, email):
    r = conn.execute("SELECT * FROM users WHERE email=%s", (email.lower().strip(),)).fetchone()
    return dict(r) if r else None


def get_user_by_id(conn, uid):
    r = conn.execute("SELECT * FROM users WHERE id=%s", (uid,)).fetchone()
    return dict(r) if r else None


def get_user_by_candidate(conn, candidate_id):
    r = conn.execute("SELECT * FROM users WHERE candidate_id=%s", (candidate_id,)).fetchone()
    return dict(r) if r else None


def get_user_by_company(conn, company_id):
    r = conn.execute("SELECT * FROM users WHERE company_id=%s LIMIT 1", (company_id,)).fetchone()
    return dict(r) if r else None


def create_user(conn, email, password_hash, role, name, candidate_id=None, company_id=None):
    r = conn.execute("INSERT INTO users(email,password_hash,role,candidate_id,company_id,name,created_at)"
                     " VALUES(%s,%s,%s,%s,%s,%s,%s) RETURNING id",
                     (email.lower().strip(), password_hash, role, candidate_id, company_id, name, _now())).fetchone()
    return r["id"]


def create_candidate_profile(conn, name):
    r = conn.execute(
        "INSERT INTO candidates(name,title,seniority,years,city,work_mode_pref,employment_type_pref,"
        "salary_expect_min,salary_expect_max,currency,skills,languages,status,avatar,bio,work_authorization)"
        " VALUES(%s,'Yeni aday','mid',0,'İstanbul','any','full_time',0,0,'TL','[]','[\"tr\"]','open','🧑','','TR')"
        " RETURNING id", (name,)).fetchone()
    cid = r["id"]
    _refresh_candidate_vec(conn, cid)
    return cid


def create_company(conn, name):
    r = conn.execute("INSERT INTO companies(name,verified,response_rate,avg_response_hours,logo,about)"
                     " VALUES(%s,0,0,0,'🏢','') RETURNING id", (name,)).fetchone()
    return r["id"]


def _refresh_candidate_vec(conn, cid):
    c = get_candidate(conn, cid)
    if c:
        conn.execute("UPDATE candidates SET embedding=%s::vector WHERE id=%s", (_cand_vec(c), cid))


def update_candidate_profile(conn, cid, fields: dict):
    cols = {"title", "seniority", "years", "city", "salary_expect_min", "salary_expect_max",
            "skills", "languages", "bio", "work_mode_pref", "status"}
    sets, vals = [], []
    for k, v in fields.items():
        if k not in cols:
            continue
        if k in _JSON_FIELDS:
            v = json.dumps(v)
        sets.append(f"{k}=%s")
        vals.append(v)
    if sets:
        vals.append(cid)
        conn.execute(f"UPDATE candidates SET {', '.join(sets)} WHERE id=%s", vals)
        _refresh_candidate_vec(conn, cid)   # skills/bio değişmiş olabilir → vektörü tazele


def update_candidate_status(conn, cid, status):
    if status not in ("active", "open", "passive", "not_looking"):
        raise ValueError("geçersiz durum")
    conn.execute("UPDATE candidates SET status=%s WHERE id=%s", (status, cid))


# ---- swipe / match ----
def swiped_target_ids(conn, actor_role, actor_id, target_role):
    rows = conn.execute("SELECT target_id FROM swipes WHERE actor_role=%s AND actor_id=%s AND target_role=%s",
                        (actor_role, actor_id, target_role)).fetchall()
    return {r["target_id"] for r in rows}


def has_right_swipe(conn, actor_role, actor_id, target_role, target_id) -> bool:
    return conn.execute(
        "SELECT 1 FROM swipes WHERE actor_role=%s AND actor_id=%s AND target_role=%s AND target_id=%s"
        " AND direction IN ('right','super')", (actor_role, actor_id, target_role, target_id)).fetchone() is not None


def record_swipe(conn, actor_role, actor_id, target_role, target_id, direction, reason=None):
    conn.execute("INSERT INTO swipes(actor_role,actor_id,target_role,target_id,direction,reason,created_at)"
                 " VALUES(%s,%s,%s,%s,%s,%s,%s)"
                 " ON CONFLICT(actor_role,actor_id,target_role,target_id)"
                 " DO UPDATE SET direction=EXCLUDED.direction, reason=EXCLUDED.reason, created_at=EXCLUDED.created_at",
                 (actor_role, actor_id, target_role, target_id, direction, reason, _now()))


def create_match(conn, candidate_id, job_id, company_id, score):
    r = conn.execute("INSERT INTO matches(candidate_id,job_id,company_id,score,created_at)"
                     " VALUES(%s,%s,%s,%s,%s) ON CONFLICT(candidate_id,job_id) DO NOTHING RETURNING id",
                     (candidate_id, job_id, company_id, score, _now())).fetchone()
    if r:
        return r["id"]
    e = conn.execute("SELECT id FROM matches WHERE candidate_id=%s AND job_id=%s",
                     (candidate_id, job_id)).fetchone()
    return e["id"] if e else None


def matches_for_candidate(conn, cid):
    return [dict(r) for r in conn.execute(
        "SELECT * FROM matches WHERE candidate_id=%s ORDER BY created_at DESC", (cid,)).fetchall()]


def matches_for_job(conn, jid):
    return [dict(r) for r in conn.execute(
        "SELECT * FROM matches WHERE job_id=%s ORDER BY created_at DESC", (jid,)).fetchall()]


def get_match(conn, mid):
    r = conn.execute("SELECT * FROM matches WHERE id=%s", (mid,)).fetchone()
    return dict(r) if r else None


def update_match_status(conn, mid, status):
    if status not in _PIPELINE:
        raise ValueError("geçersiz pipeline durumu")
    conn.execute("UPDATE matches SET status=%s WHERE id=%s", (status, mid))


def messages_for_match(conn, mid):
    return [dict(r) for r in conn.execute(
        "SELECT * FROM messages WHERE match_id=%s ORDER BY created_at", (mid,)).fetchall()]


def add_message(conn, match_id, sender_role, body):
    conn.execute("INSERT INTO messages(match_id,sender_role,body,created_at) VALUES(%s,%s,%s,%s)",
                 (match_id, sender_role, body, _now()))


def insert_job(conn, company_id, j: dict):
    payload = {"company_id": company_id, "must_skills": j.get("must_skills", []),
               "nice_skills": j.get("nice_skills", []), **j}
    r = conn.execute(
        "INSERT INTO jobs(company_id,title,seniority,employment_type,work_mode,city,salary_min,"
        "salary_max,currency,must_skills,nice_skills,languages,min_years,description,posted_days_ago,embedding)"
        " VALUES(%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,0,%s::vector) RETURNING id",
        (company_id, j["title"], j.get("seniority", "mid"), j.get("employment_type", "full_time"),
         j.get("work_mode", "hybrid"), j.get("city", "İstanbul"), j["salary_min"], j["salary_max"],
         j.get("currency", "TL"), json.dumps(j.get("must_skills", [])), json.dumps(j.get("nice_skills", [])),
         json.dumps(j.get("languages", ["tr"])), j.get("min_years", 0), j.get("description", ""),
         embeddings.to_pg(embeddings.vec(matching.job_text(payload))))).fetchone()
    return r["id"]


# ---- moderasyon / denetim ----
def set_company_verified(conn, company_id, verified: bool):
    conn.execute("UPDATE companies SET verified=%s WHERE id=%s", (int(verified), company_id))


def add_report(conn, reporter_user_id, target_type, target_id, reason):
    conn.execute("INSERT INTO reports(reporter_user_id,target_type,target_id,reason,created_at)"
                 " VALUES(%s,%s,%s,%s,%s)", (reporter_user_id, target_type, target_id, reason, _now()))


def list_reports(conn):
    return [dict(r) for r in conn.execute("SELECT * FROM reports ORDER BY created_at DESC").fetchall()]


def resolve_report(conn, report_id):
    conn.execute("UPDATE reports SET status='resolved' WHERE id=%s", (report_id,))


def add_audit(conn, actor, action, detail=""):
    conn.execute("INSERT INTO audit_logs(actor,action,detail,created_at) VALUES(%s,%s,%s,%s)",
                 (actor, action, detail, _now()))


def list_audit(conn, limit=50):
    return [dict(r) for r in conn.execute(
        "SELECT * FROM audit_logs ORDER BY id DESC LIMIT %s", (limit,)).fetchall()]


def all_companies(conn):
    return [_clean(r) for r in conn.execute("SELECT * FROM companies ORDER BY id").fetchall()]


def all_users(conn):
    return [{k: v for k, v in dict(r).items() if k != "password_hash"}
            for r in conn.execute("SELECT * FROM users ORDER BY id").fetchall()]


def stats(conn):
    def n(q):
        return conn.execute(q).fetchone()["n"]
    return {
        "candidates": n("SELECT COUNT(*) AS n FROM candidates"),
        "companies": n("SELECT COUNT(*) AS n FROM companies"),
        "verified_companies": n("SELECT COUNT(*) AS n FROM companies WHERE verified=1"),
        "jobs": n("SELECT COUNT(*) AS n FROM jobs"),
        "users": n("SELECT COUNT(*) AS n FROM users"),
        "swipes": n("SELECT COUNT(*) AS n FROM swipes"),
        "matches": n("SELECT COUNT(*) AS n FROM matches"),
        "messages": n("SELECT COUNT(*) AS n FROM messages"),
        "open_reports": n("SELECT COUNT(*) AS n FROM reports WHERE status='open'"),
        "hired": n("SELECT COUNT(*) AS n FROM matches WHERE status='hired'"),
    }
