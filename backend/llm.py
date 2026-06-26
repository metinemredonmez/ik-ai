"""İsteğe bağlı LLM sağlayıcı (Anthropic Claude).

ANTHROPIC_API_KEY tanımlıysa ve `anthropic` paketi kuruluysa Claude ile CV'den
yapılandırılmış profil çıkarılır; aksi halde None döner ve çağıran taraf
sezgisel (heuristic) ayrıştırmaya düşer. Böylece uygulama anahtar olmadan da çalışır.

Model: IKAI_LLM_MODEL ortam değişkeniyle ayarlanır (varsayılan claude-opus-4-8).
"""

from __future__ import annotations

import os

MODEL = os.environ.get("IKAI_LLM_MODEL", "claude-opus-4-8")

_SYSTEM = (
    "Sen bir işe alım asistanısın. Verilen CV metninden adayın yapılandırılmış "
    "profilini çıkar. Yanıtları Türkçe ver. Yetenekleri kısa kanonik etiketler "
    "olarak listele (ör. 'Python', 'React', 'PostgreSQL'). seniority alanı şu "
    "değerlerden biri olmalı: junior, mid, senior, lead, principal. Maaş "
    "beklentisi metinde yoksa 0 ver. Cinsiyet, yaş, fotoğraf, etnik köken, din "
    "gibi hassas alanları ASLA çıkarma veya tahmin etme."
)


def available() -> bool:
    return bool(os.environ.get("ANTHROPIC_API_KEY"))


def extract_profile(cv_text: str) -> dict | None:
    """CV metninden profil çıkarır. Anahtar/paket yoksa None."""
    if not available():
        return None
    try:
        import anthropic
        from pydantic import BaseModel
    except ImportError:
        return None

    class Profile(BaseModel):
        title: str
        seniority: str
        years: int
        city: str
        skills: list[str]
        languages: list[str]
        salary_expect_min: int
        salary_expect_max: int

    try:
        client = anthropic.Anthropic()
        resp = client.messages.parse(
            model=MODEL,
            max_tokens=1024,
            system=_SYSTEM,
            messages=[{"role": "user", "content": cv_text[:8000]}],
            output_format=Profile,
        )
        data = resp.parsed_output.model_dump()
        data["_source"] = "llm"
        return data
    except Exception:
        # API hatası / kota / ağ — sessizce sezgisele düş
        return None
