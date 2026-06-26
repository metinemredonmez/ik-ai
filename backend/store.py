"""Veri katmanı facade'i.

DATABASE_URL tanımlıysa PostgreSQL + pgvector (`db_pg`), değilse SQLite (`db`).
İki modül de AYNI fonksiyon yüzeyini sunar; bu modül ilgili olana yönlendirir.
psycopg yalnızca DATABASE_URL set ise import edilir (SQLite kullanıcısı için ek
bağımlılık yok). main.py `from . import store as db` der ve hiçbir şey değişmez.
"""

from __future__ import annotations

import os

from . import db as _sqlite

_pg = None


def _backend():
    global _pg
    if os.environ.get("DATABASE_URL"):
        if _pg is None:
            from . import db_pg
            _pg = db_pg
        return _pg
    return _sqlite


def __getattr__(name):
    # _PIPELINE dahil tüm isimleri aktif backend'e yönlendirir (PEP 562)
    return getattr(_backend(), name)


def backend_name() -> str:
    return "postgresql+pgvector" if os.environ.get("DATABASE_URL") else "sqlite"
