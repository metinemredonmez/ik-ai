"""SQLite veri katmanı (v2: + kullanıcılar, roller, moderasyon, denetim).

MVP için SQLite: sıfır kurulum. Şema PostgreSQL'e taşınabilir biçimde yazıldı —
üretimde pgvector (embedding) ve FTS eklenir, tablolar aynı kalır.
"""

from __future__ import annotations

import json
import os
import sqlite3
from datetime import datetime, timezone

from . import auth, embeddings, matching, seed_data

DB_PATH = os.environ.get("IKAI_DB", os.path.join(os.path.dirname(__file__), "ikai.db"))

SCHEMA = """
CREATE TABLE IF NOT EXISTS companies (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    verified INTEGER DEFAULT 0,
    response_rate INTEGER DEFAULT 0,      -- işverenin dönüş oranı (anti-ghosting)
    avg_response_hours INTEGER DEFAULT 0,
    logo TEXT, about TEXT
);

CREATE TABLE IF NOT EXISTS candidates (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL, title TEXT, seniority TEXT, years INTEGER,
    city TEXT, work_mode_pref TEXT, employment_type_pref TEXT,
    salary_expect_min INTEGER, salary_expect_max INTEGER, currency TEXT,
    skills TEXT, languages TEXT,          -- JSON dizi
    status TEXT DEFAULT 'open',           -- active|open|passive|not_looking
    avatar TEXT, bio TEXT, work_authorization TEXT
);

CREATE TABLE IF NOT EXISTS jobs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    company_id INTEGER REFERENCES companies(id),
    title TEXT, seniority TEXT, employment_type TEXT, work_mode TEXT,
    city TEXT, salary_min INTEGER, salary_max INTEGER, currency TEXT,
    must_skills TEXT, nice_skills TEXT, languages TEXT,   -- JSON dizi
    min_years INTEGER, description TEXT, posted_days_ago INTEGER
);

CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT UNIQUE NOT NULL, password_hash TEXT NOT NULL,
    role TEXT NOT NULL,                   -- candidate|employer|admin
    candidate_id INTEGER, company_id INTEGER, name TEXT, created_at TEXT
);

CREATE TABLE IF NOT EXISTS swipes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    actor_role TEXT, actor_id INTEGER,    -- 'candidate'/cand_id  veya  'employer'/job_id
    target_role TEXT, target_id INTEGER,
    direction TEXT, reason TEXT, created_at TEXT,
    UNIQUE(actor_role, actor_id, target_role, target_id)
);

CREATE TABLE IF NOT EXISTS matches (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    candidate_id INTEGER, job_id INTEGER, company_id INTEGER,
    score INTEGER, status TEXT DEFAULT 'matched',  -- matched|interview|technical|offer|hired|rejected
    created_at TEXT,
    UNIQUE(candidate_id, job_id)
);

CREATE TABLE IF NOT EXISTS messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    match_id INTEGER REFERENCES matches(id),
    sender_role TEXT, body TEXT, created_at TEXT
);

CREATE TABLE IF NOT EXISTS reports (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    reporter_user_id INTEGER, target_type TEXT, target_id INTEGER,
    reason TEXT, status TEXT DEFAULT 'open', created_at TEXT
);

CREATE TABLE IF NOT EXISTS audit_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    actor TEXT, action TEXT, detail TEXT, created_at TEXT
);
"""

_JSON_FIELDS = {"skills", "languages", "must_skills", "nice_skills"}
_PIPELINE = ["matched", "interview", "technical", "offer", "hired", "rejected"]


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def connect() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


def _row_to_dict(row: sqlite3.Row) -> dict:
    d = dict(row)
    for f in _JSON_FIELDS:
        if f in d and isinstance(d[f], str):
            try:
                d[f] = json.loads(d[f])
            except (json.JSONDecodeError, TypeError):
                d[f] = []
    return d


def init_db(reset: bool = False) -> None:
    if reset and os.path.exists(DB_PATH):
        os.remove(DB_PATH)
    conn = connect()
    conn.executescript(SCHEMA)
    if conn.execute("SELECT COUNT(*) FROM candidates").fetchone()[0] == 0:
        _seed(conn)
    conn.commit()
    conn.close()


def _seed(conn: sqlite3.Connection) -> None:
    for c in seed_data.COMPANIES:
        conn.execute(
            "INSERT INTO companies(id,name,verified,response_rate,avg_response_hours,logo,about)"
            " VALUES(?,?,?,?,?,?,?)",
            (c["id"], c["name"], int(c["verified"]), c["response_rate"],
             c["avg_response_hours"], c["logo"], c["about"]))

    for c in seed_data.CANDIDATES:
        conn.execute(
            "INSERT INTO candidates(id,name,title,seniority,years,city,work_mode_pref,"
            "employment_type_pref,salary_expect_min,salary_expect_max,currency,skills,"
            "languages,status,avatar,bio,work_authorization)"
            " VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
            (c["id"], c["name"], c["title"], c["seniority"], c["years"], c["city"],
             c["work_mode_pref"], c["employment_type_pref"], c["salary_expect_min"],
             c["salary_expect_max"], c["currency"], json.dumps(c["skills"]),
             json.dumps(c["languages"]), c["status"], c["avatar"], c["bio"],
             c["work_authorization"]))

    for j in seed_data.JOBS:
        conn.execute(
            "INSERT INTO jobs(id,company_id,title,seniority,employment_type,work_mode,city,"
            "salary_min,salary_max,currency,must_skills,nice_skills,languages,min_years,"
            "description,posted_days_ago)"
            " VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
            (j["id"], j["company_id"], j["title"], j["seniority"], j["employment_type"],
             j["work_mode"], j["city"], j["salary_min"], j["salary_max"], j["currency"],
             json.dumps(j["must_skills"]), json.dumps(j["nice_skills"]),
             json.dumps(j["languages"]), j["min_years"], j["description"],
             j["posted_days_ago"]))

    for (ar, ai, tr, ti, d) in seed_data.PRESEED_SWIPES:
        conn.execute(
            "INSERT OR IGNORE INTO swipes(actor_role,actor_id,target_role,target_id,"
            "direction,created_at) VALUES(?,?,?,?,?,?)",
            (ar, ai, tr, ti, d, _now()))

    pw = auth.hash_password("demo1234")  # tüm demo hesapları için tek parola
    for (email, role, cid, coid, name) in seed_data.USERS:
        conn.execute(
            "INSERT INTO users(email,password_hash,role,candidate_id,company_id,name,created_at)"
            " VALUES(?,?,?,?,?,?,?)", (email, pw, role, cid, coid, name, _now()))


# ---- okuma yardımcıları ----
def get_candidate(conn, cid):
    r = conn.execute("SELECT * FROM candidates WHERE id=?", (cid,)).fetchone()
    return _row_to_dict(r) if r else None


def get_job(conn, jid):
    r = conn.execute("SELECT * FROM jobs WHERE id=?", (jid,)).fetchone()
    return _row_to_dict(r) if r else None


def get_company(conn, cid):
    r = conn.execute("SELECT * FROM companies WHERE id=?", (cid,)).fetchone()
    return _row_to_dict(r) if r else None


def all_jobs(conn):
    return [_row_to_dict(r) for r in conn.execute("SELECT * FROM jobs").fetchall()]


def all_candidates(conn):
    return [_row_to_dict(r) for r in conn.execute("SELECT * FROM candidates").fetchall()]


def jobs_for_company(conn, company_id):
    return [_row_to_dict(r) for r in conn.execute(
        "SELECT * FROM jobs WHERE company_id=? ORDER BY id DESC", (company_id,)).fetchall()]


def embedding_scores(conn, query_vec, target):
    """{hedef_id: kosinüs} — semantik benzerlik. SQLite yolunda bellek-içi hesaplanır
    (PostgreSQL yolunda pgvector ANN ile, bkz. db_pg.py). Arayüz aynıdır."""
    rows = all_jobs(conn) if target == "job" else all_candidates(conn)
    text_of = matching.job_text if target == "job" else matching.profile_text
    return {r["id"]: embeddings.cosine(query_vec, embeddings.vec(text_of(r))) for r in rows}


# ---- kullanıcılar / auth ----
def get_user_by_email(conn, email):
    r = conn.execute("SELECT * FROM users WHERE email=?", (email.lower().strip(),)).fetchone()
    return dict(r) if r else None


def get_user_by_id(conn, uid):
    r = conn.execute("SELECT * FROM users WHERE id=?", (uid,)).fetchone()
    return dict(r) if r else None


def get_user_by_candidate(conn, candidate_id):
    r = conn.execute("SELECT * FROM users WHERE candidate_id=?", (candidate_id,)).fetchone()
    return dict(r) if r else None


def get_user_by_company(conn, company_id):
    r = conn.execute("SELECT * FROM users WHERE company_id=? LIMIT 1", (company_id,)).fetchone()
    return dict(r) if r else None


def create_user(conn, email, password_hash, role, name, candidate_id=None, company_id=None):
    cur = conn.execute(
        "INSERT INTO users(email,password_hash,role,candidate_id,company_id,name,created_at)"
        " VALUES(?,?,?,?,?,?,?)",
        (email.lower().strip(), password_hash, role, candidate_id, company_id, name, _now()))
    return cur.lastrowid


def create_candidate_profile(conn, name):
    cur = conn.execute(
        "INSERT INTO candidates(name,title,seniority,years,city,work_mode_pref,"
        "employment_type_pref,salary_expect_min,salary_expect_max,currency,skills,"
        "languages,status,avatar,bio,work_authorization) "
        "VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
        (name, "Yeni aday", "mid", 0, "İstanbul", "any", "full_time", 0, 0, "TL",
         "[]", '["tr"]', "open", "🧑", "", "TR"))
    return cur.lastrowid


def create_company(conn, name):
    cur = conn.execute(
        "INSERT INTO companies(name,verified,response_rate,avg_response_hours,logo,about)"
        " VALUES(?,?,?,?,?,?)", (name, 0, 0, 0, "🏢", ""))
    return cur.lastrowid


def update_candidate_profile(conn, cid, fields: dict):
    cols = {"title", "seniority", "years", "city", "salary_expect_min",
            "salary_expect_max", "skills", "languages", "bio", "work_mode_pref", "status"}
    sets, vals = [], []
    for k, v in fields.items():
        if k not in cols:
            continue
        if k in _JSON_FIELDS:
            v = json.dumps(v)
        sets.append(f"{k}=?")
        vals.append(v)
    if not sets:
        return
    vals.append(cid)
    conn.execute(f"UPDATE candidates SET {', '.join(sets)} WHERE id=?", vals)


def update_candidate_status(conn, cid, status):
    if status not in ("active", "open", "passive", "not_looking"):
        raise ValueError("geçersiz durum")
    conn.execute("UPDATE candidates SET status=? WHERE id=?", (status, cid))


# ---- swipe / match ----
def swiped_target_ids(conn, actor_role, actor_id, target_role):
    rows = conn.execute(
        "SELECT target_id FROM swipes WHERE actor_role=? AND actor_id=? AND target_role=?",
        (actor_role, actor_id, target_role)).fetchall()
    return {r["target_id"] for r in rows}


def has_right_swipe(conn, actor_role, actor_id, target_role, target_id) -> bool:
    r = conn.execute(
        "SELECT 1 FROM swipes WHERE actor_role=? AND actor_id=? AND target_role=?"
        " AND target_id=? AND direction IN ('right','super')",
        (actor_role, actor_id, target_role, target_id)).fetchone()
    return r is not None


def record_swipe(conn, actor_role, actor_id, target_role, target_id, direction, reason=None):
    conn.execute(
        "INSERT OR REPLACE INTO swipes(actor_role,actor_id,target_role,target_id,"
        "direction,reason,created_at) VALUES(?,?,?,?,?,?,?)",
        (actor_role, actor_id, target_role, target_id, direction, reason, _now()))


def create_match(conn, candidate_id, job_id, company_id, score):
    cur = conn.execute(
        "INSERT OR IGNORE INTO matches(candidate_id,job_id,company_id,score,created_at)"
        " VALUES(?,?,?,?,?)", (candidate_id, job_id, company_id, score, _now()))
    if cur.lastrowid:
        return cur.lastrowid
    r = conn.execute("SELECT id FROM matches WHERE candidate_id=? AND job_id=?",
                     (candidate_id, job_id)).fetchone()
    return r["id"] if r else None


def matches_for_candidate(conn, cid):
    return [dict(r) for r in conn.execute(
        "SELECT * FROM matches WHERE candidate_id=? ORDER BY created_at DESC", (cid,)).fetchall()]


def matches_for_job(conn, jid):
    return [dict(r) for r in conn.execute(
        "SELECT * FROM matches WHERE job_id=? ORDER BY created_at DESC", (jid,)).fetchall()]


def get_match(conn, mid):
    r = conn.execute("SELECT * FROM matches WHERE id=?", (mid,)).fetchone()
    return dict(r) if r else None


def update_match_status(conn, mid, status):
    if status not in _PIPELINE:
        raise ValueError("geçersiz pipeline durumu")
    conn.execute("UPDATE matches SET status=? WHERE id=?", (status, mid))


def messages_for_match(conn, mid):
    return [dict(r) for r in conn.execute(
        "SELECT * FROM messages WHERE match_id=? ORDER BY created_at", (mid,)).fetchall()]


def add_message(conn, match_id, sender_role, body):
    conn.execute(
        "INSERT INTO messages(match_id,sender_role,body,created_at) VALUES(?,?,?,?)",
        (match_id, sender_role, body, _now()))


def insert_job(conn, company_id, j: dict):
    cur = conn.execute(
        "INSERT INTO jobs(company_id,title,seniority,employment_type,work_mode,city,"
        "salary_min,salary_max,currency,must_skills,nice_skills,languages,min_years,"
        "description,posted_days_ago) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
        (company_id, j["title"], j.get("seniority", "mid"), j.get("employment_type", "full_time"),
         j.get("work_mode", "hybrid"), j.get("city", "İstanbul"), j["salary_min"], j["salary_max"],
         j.get("currency", "TL"), json.dumps(j.get("must_skills", [])),
         json.dumps(j.get("nice_skills", [])), json.dumps(j.get("languages", ["tr"])),
         j.get("min_years", 0), j.get("description", ""), 0))
    return cur.lastrowid


# ---- moderasyon / denetim ----
def set_company_verified(conn, company_id, verified: bool):
    conn.execute("UPDATE companies SET verified=? WHERE id=?", (int(verified), company_id))


def add_report(conn, reporter_user_id, target_type, target_id, reason):
    conn.execute(
        "INSERT INTO reports(reporter_user_id,target_type,target_id,reason,created_at)"
        " VALUES(?,?,?,?,?)", (reporter_user_id, target_type, target_id, reason, _now()))


def list_reports(conn):
    return [dict(r) for r in conn.execute(
        "SELECT * FROM reports ORDER BY created_at DESC").fetchall()]


def resolve_report(conn, report_id):
    conn.execute("UPDATE reports SET status='resolved' WHERE id=?", (report_id,))


def add_audit(conn, actor, action, detail=""):
    conn.execute("INSERT INTO audit_logs(actor,action,detail,created_at) VALUES(?,?,?,?)",
                 (actor, action, detail, _now()))


def list_audit(conn, limit=50):
    return [dict(r) for r in conn.execute(
        "SELECT * FROM audit_logs ORDER BY id DESC LIMIT ?", (limit,)).fetchall()]


def all_companies(conn):
    return [_row_to_dict(r) for r in conn.execute("SELECT * FROM companies ORDER BY id").fetchall()]


def all_users(conn):
    return [{k: v for k, v in dict(r).items() if k != "password_hash"}
            for r in conn.execute("SELECT * FROM users ORDER BY id").fetchall()]


def stats(conn):
    def n(q):
        return conn.execute(q).fetchone()[0]
    return {
        "candidates": n("SELECT COUNT(*) FROM candidates"),
        "companies": n("SELECT COUNT(*) FROM companies"),
        "verified_companies": n("SELECT COUNT(*) FROM companies WHERE verified=1"),
        "jobs": n("SELECT COUNT(*) FROM jobs"),
        "users": n("SELECT COUNT(*) FROM users"),
        "swipes": n("SELECT COUNT(*) FROM swipes"),
        "matches": n("SELECT COUNT(*) FROM matches"),
        "messages": n("SELECT COUNT(*) FROM messages"),
        "open_reports": n("SELECT COUNT(*) FROM reports WHERE status='open'"),
        "hired": n("SELECT COUNT(*) FROM matches WHERE status='hired'"),
    }
