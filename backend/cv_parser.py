"""CV metni -> yapılandırılmış profil.

Önce LLM (varsa) denenir; yoksa kural tabanlı (heuristic) ayrıştırma kullanılır.
Her iki yol da aynı şekli döner; `source` alanı hangisinin kullanıldığını söyler.
"""

from __future__ import annotations

import re

from . import llm, skills

_SENIORITY_KEYWORDS = [
    ("principal", ["principal", "mimar", "architect", "kurucu", "cto"]),
    ("lead", ["lead", "staff", "müdür", "manager", "takım lideri", "team lead"]),
    ("senior", ["senior", "kıdemli", "sr.", "uzman"]),
    ("junior", ["junior", "jr", "stajyer", "intern", "yeni mezun", "öğrenci"]),
]

_LANG_KEYWORDS = {
    "en": ["ingilizce", "english", "i̇ngilizce"],
    "tr": ["türkçe", "turkish"],
    "de": ["almanca", "german"],
    "fr": ["fransızca", "french"],
}


def _has_kw(text: str, kw: str) -> bool:
    """Kelime sınırına saygılı eşleşme — 'cto'nun 'pgvector' içinde yanlış
    eşleşmesini engeller (alfanümerik komşu yoksa kabul)."""
    return re.search(rf"(?<![a-zçğıöşü0-9]){re.escape(kw)}(?![a-zçğıöşü0-9])", text) is not None


def _heuristic(cv_text: str) -> dict:
    text = (cv_text or "").lower()

    found = sorted({skills.pretty(s) for s in skills.scan_text(cv_text)})

    years = 0
    m = re.search(r"(\d{1,2})\s*\+?\s*(?:yıl|yil|sene|years?|yrs?)", text)
    if m:
        years = int(m.group(1))

    seniority = "mid"
    for name, kws in _SENIORITY_KEYWORDS:
        if any(_has_kw(text, k) for k in kws):
            seniority = name
            break
    else:
        if years >= 10:
            seniority = "principal"
        elif years >= 6:
            seniority = "senior"
        elif years <= 1:
            seniority = "junior"

    langs = [code for code, kws in _LANG_KEYWORDS.items() if any(k in text for k in kws)]
    if not langs:
        langs = ["tr"]

    cities = ["İstanbul", "Ankara", "İzmir", "Bursa", "Antalya", "Remote", "Uzaktan"]
    city = next((c for c in cities if c.lower() in text), "")

    sal_min = sal_max = 0
    ms = re.search(r"(\d{2,3})[\.\s]?000\s*[-–]\s*(\d{2,3})[\.\s]?000", text)
    if ms:
        sal_min, sal_max = int(ms.group(1)) * 1000, int(ms.group(2)) * 1000

    title = ""
    for line in (cv_text or "").splitlines():
        s = line.strip()
        if 3 < len(s) < 60 and any(w in s.lower() for w in
                                   ("developer", "engineer", "mühendis", "geliştirici",
                                    "designer", "tasarım", "manager", "analyst", "scientist")):
            title = s
            break

    return {
        "title": title or "Yazılım Profesyoneli",
        "seniority": seniority,
        "years": years,
        "city": city,
        "skills": found,
        "languages": langs,
        "salary_expect_min": sal_min,
        "salary_expect_max": sal_max,
        "_source": "heuristic",
    }


def extract(cv_text: str) -> dict:
    """CV metninden profil döner. Anahtar varsa LLM, yoksa sezgisel."""
    result = llm.extract_profile(cv_text)
    if result:
        return result
    return _heuristic(cv_text)
