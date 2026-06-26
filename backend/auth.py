"""Kimlik doğrulama — stdlib ile (ek bağımlılık yok).

- Parola: PBKDF2-HMAC-SHA256 (200k tur), rastgele tuz. `salt$hash` olarak saklanır.
- Token: HMAC-SHA256 imzalı, süreli (JWT'nin sadeleştirilmiş HS256 hâli).

ÜRETİM NOTU: Burada amaç sıfır-bağımlılıkla doğru bir MVP. Üretimde vetted bir
kütüphane (PyJWT/passlib[bcrypt]/argon2) ve gizli anahtar yönetimi (rotasyon,
KMS) kullanılmalı. IKAI_SECRET ortam değişkeniyle imza anahtarı verilmeli.
"""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import os
import time

_SECRET = os.environ.get("IKAI_SECRET", "dev-secret-degistir-uretimde").encode()
TOKEN_TTL = 60 * 60 * 24 * 7  # 7 gün
_ITER = 200_000


# ---- parola ----
def hash_password(password: str, salt: str | None = None) -> str:
    salt_b = bytes.fromhex(salt) if salt else os.urandom(16)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode(), salt_b, _ITER)
    return f"{salt_b.hex()}${dk.hex()}"


def verify_password(password: str, stored: str) -> bool:
    try:
        salt_hex, _ = stored.split("$", 1)
    except ValueError:
        return False
    return hmac.compare_digest(hash_password(password, salt_hex), stored)


# ---- token ----
def _b64e(b: bytes) -> str:
    return base64.urlsafe_b64encode(b).decode().rstrip("=")


def _b64d(s: str) -> bytes:
    return base64.urlsafe_b64decode(s + "=" * (-len(s) % 4))


def make_token(uid: int, role: str) -> str:
    payload = {"uid": uid, "role": role, "exp": int(time.time()) + TOKEN_TTL}
    body = _b64e(json.dumps(payload, separators=(",", ":")).encode())
    sig = _b64e(hmac.new(_SECRET, body.encode(), hashlib.sha256).digest())
    return f"{body}.{sig}"


def verify_token(token: str) -> dict | None:
    try:
        body, sig = token.split(".", 1)
        expected = _b64e(hmac.new(_SECRET, body.encode(), hashlib.sha256).digest())
        if not hmac.compare_digest(sig, expected):
            return None
        payload = json.loads(_b64d(body))
        if int(payload.get("exp", 0)) < time.time():
            return None
        return payload
    except Exception:
        return None
