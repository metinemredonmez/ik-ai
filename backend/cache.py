"""İsteğe bağlı Redis (REDIS_URL).

Yoksa ya da erişilemezse ZARİFÇE devre dışı kalır: rate_limit "izin ver" der,
status() "disabled"/"down" döner — uygulama Redis olmadan da çalışır.
Üretimde temel: oran sınırı, önbellek, WebSocket pub/sub, oturum/iş kuyruğu.
"""

from __future__ import annotations

import json
import os

_URL = os.environ.get("REDIS_URL", "")
_client = None
_tried = False


def _conn():
    global _client, _tried
    if not _URL:
        return None
    if _client is None and not _tried:
        _tried = True
        try:
            import redis
            c = redis.from_url(_URL, socket_connect_timeout=1, socket_timeout=1, decode_responses=True)
            c.ping()
            _client = c
        except Exception:
            _client = None
    return _client


def status() -> str:
    if not _URL:
        return "disabled"
    c = _conn()
    try:
        return "ok" if c and c.ping() else "down"
    except Exception:
        return "down"


def rate_limit(key: str, limit: int, window: int = 60) -> bool:
    """True = izin ver, False = sınır aşıldı. Redis yoksa daima True (zarif degrade)."""
    c = _conn()
    if not c:
        return True
    try:
        k = f"rl:{key}"
        n = c.incr(k)
        if n == 1:
            c.expire(k, window)
        return n <= limit
    except Exception:
        return True


def incr(key: str) -> None:
    c = _conn()
    if c:
        try:
            c.incr(key)
        except Exception:
            pass


def publish_event(channel: str, payload: dict) -> None:
    """Senkron rotalardan gerçek-zaman olayı yayınlar (Redis pub/sub).
    `realtime.Hub` (async) `rt:*` kanalını dinler ve açık WebSocket'lere iletir.
    Redis yoksa sessizce geçer (canlı iletim olmaz; istemci yenilemeyle çalışır)."""
    c = _conn()
    if not c:
        return
    try:
        c.publish(f"rt:{channel}", json.dumps(payload, default=str))
    except Exception:
        pass
