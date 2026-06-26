"""Embedding sağlayıcı — sabit boyutlu yoğun vektör (hashing trick) + kosinüs.

Neden hashing trick: harici model/anahtar (torch, sentence-transformers, API)
GEREKMEDEN sabit boyutlu (DIM) yoğun vektör üretir → doğrudan pgvector'a yazılır.
Deterministiktir (blake2b; Python'un `hash()`'i süreç-başı rastgele olduğundan
KULLANILMAZ) — böylece bir süreçte yazılan vektör başka süreçte aynı sorguyla eşleşir.

Üretimde `vec()`'i gerçek bir embedding modeline/API'sine çevir (boyutu güncelle);
geri kalan her şey (pgvector şeması, retrieve→rerank) aynı kalır.
"""

from __future__ import annotations

import hashlib
import math
import re

from . import skills

DIM = 256
_TOKEN = re.compile(r"[a-zçğıöşü0-9\.\+#/]+", re.IGNORECASE)


def _tokens(text: str) -> list[str]:
    raw = _TOKEN.findall((text or "").lower())
    return [skills.normalize(t) for t in raw if len(t) > 1 or t in ("c", "r", "go")]


def _h(token: str) -> int:
    return int.from_bytes(hashlib.blake2b(token.encode("utf-8"), digest_size=8).digest(), "big")


def vec(text: str) -> list[float]:
    """Metni L2-normalize edilmiş DIM boyutlu yoğun vektöre kodlar (işaretli hashing)."""
    v = [0.0] * DIM
    for tok in _tokens(text):
        hh = _h(tok)
        sign = 1.0 if (hh >> 8) & 1 else -1.0
        v[hh % DIM] += sign
    norm = math.sqrt(sum(x * x for x in v)) or 1.0
    return [x / norm for x in v]


def cosine(a: list[float], b: list[float]) -> float:
    """İki L2-normalize vektörün kosinüsü = nokta çarpımı."""
    if not a or not b:
        return 0.0
    return sum(x * y for x, y in zip(a, b))


def to_pg(v: list[float]) -> str:
    """pgvector literali: '[0.1,0.2,...]'."""
    return "[" + ",".join(f"{x:.6f}" for x in v) + "]"
