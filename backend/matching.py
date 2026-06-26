"""Açıklanabilir eşleşme motoru (v2: kural tabanlı + semantik).

Tasarım ilkesi: skor TEK bir LLM çağrısından çıkmaz. İki katman:
  1) Sert filtreler + ağırlıklı kural skoru (denetlenebilir, gerekçeli).
  2) Semantik benzerlik (embedding kosinüsü) — küçük ağırlıkla harmanlanır,
     ayrıca iki aşamalı erişimde (retrieve→rerank) ön-sıralama için kullanılır.

Her bileşen 0..1 oran üretir; ağırlıkla çarpılıp toplanır ve "neden eşleştin?"
için artı/eksi gerekçe cümlesi verir.

Skora ASLA girmeyenler: cinsiyet, yaş, foto, etnik köken, din, sağlık, medeni hâl.
Bu alanlar veri modelinde tutulmaz bile (bkz. KVKK / ayrımcılık riski).
"""

from __future__ import annotations

from . import skills

# Ağırlıklar (toplam = 100). Tek yerden ayarlanır; A/B testi buradan döner.
WEIGHTS = {
    "skills": 30,
    "semantic": 10,     # embedding kosinüsü (CV ↔ ilan)
    "experience": 15,
    "salary": 15,
    "location": 12,
    "seniority": 8,
    "language": 5,
    "availability": 5,
}

_SENIORITY_RANK = {"junior": 1, "mid": 2, "senior": 3, "lead": 4, "principal": 5}


def profile_text(candidate: dict) -> str:
    """Embedding için aday serbest metni."""
    sk = ", ".join(skills.pretty(s) for s in skills.normalize_set(candidate.get("skills")))
    return f"{candidate.get('title','')}. {candidate.get('bio','')}. Yetenekler: {sk}"


def job_text(job: dict) -> str:
    """Embedding için ilan serbest metni."""
    sk = ", ".join(skills.pretty(s) for s in (
        skills.normalize_set(job.get("must_skills")) | skills.normalize_set(job.get("nice_skills"))))
    return f"{job.get('title','')}. {job.get('description','')}. Yetenekler: {sk}"


def _skills_part(candidate, job):
    # Adayın yetenekleri ima-kapanışıyla genişletilir (FastAPI ⇒ Python).
    cand = skills.expand(skills.normalize_set(candidate["skills"]))
    must = skills.normalize_set(job["must_skills"])
    nice = skills.normalize_set(job["nice_skills"])

    must_hit = must & cand
    nice_hit = nice & cand
    must_cov = len(must_hit) / len(must) if must else 1.0
    nice_cov = len(nice_hit) / len(nice) if nice else 1.0
    ratio = 0.78 * must_cov + 0.22 * nice_cov

    pros, cons = [], []
    if must_hit:
        names = ", ".join(skills.pretty(s) for s in sorted(must_hit))
        pros.append(f"Zorunlu yeteneklerin {len(must_hit)}/{len(must)} mevcut: {names}")
    missing = must - cand
    if missing:
        names = ", ".join(skills.pretty(s) for s in sorted(missing))
        cons.append(f"Eksik zorunlu yetenek: {names}")
    if nice_hit:
        names = ", ".join(skills.pretty(s) for s in sorted(nice_hit))
        pros.append(f"Tercih edilen yeteneklerden var: {names}")
    return ratio, pros, cons


def _semantic_part(semantic):
    if semantic is None:
        return 0.6, [], []          # embedding yoksa nötr
    ratio = max(0.0, min(1.0, semantic))
    if ratio >= 0.55:
        return ratio, ["CV ile ilan içeriği anlamsal olarak güçlü örtüşüyor"], []
    if ratio <= 0.2:
        return ratio, [], ["CV ile ilan içeriği anlamsal olarak zayıf örtüşüyor"]
    return ratio, [], []


def _experience_part(candidate, job):
    need = job.get("min_years", 0) or 0
    have = candidate.get("years", 0) or 0
    if need <= 0:
        return 1.0, [], []
    if have >= need:
        ratio = 1.0 if have <= need + 6 else 0.92
        return ratio, [f"Deneyim uygun ({have} yıl ≥ {need} yıl)"], []
    ratio = max(0.0, have / need)
    gap = need - have
    return ratio, [], [f"İlan {need}+ yıl istiyor, adayda {have} yıl ({gap} yıl eksik)"]


def _salary_part(candidate, job):
    c_min = candidate.get("salary_expect_min") or 0
    c_max = candidate.get("salary_expect_max") or c_min
    j_min = job.get("salary_min") or 0
    j_max = job.get("salary_max") or j_min
    if not (c_min and j_max):
        return 0.6, [], ["Maaş bilgisi eksik — şeffaflık için aralık girilmeli"]
    if c_min <= j_max and c_max >= j_min:
        return 1.0, ["Maaş beklentisi ilan aralığında"], []
    if c_min > j_max:
        ratio = max(0.0, j_max / c_min)
        fark = c_min - j_max
        return ratio, [], [f"Beklenti ilan üst sınırının ~{fark:,} {job['currency']} üzerinde".replace(",", ".")]
    return 1.0, ["Maaş beklentisi ilan bütçesinin altında"], []


def _location_part(candidate, job):
    mode = job.get("work_mode")
    pref = candidate.get("work_mode_pref", "any")
    same_city = (candidate.get("city", "").strip().lower()
                 == job.get("city", "").strip().lower())
    if mode == "remote":
        return 1.0, ["Uzaktan çalışma — lokasyon engeli yok"], []
    if pref in ("any", mode):
        if mode == "office" and not same_city:
            return 0.45, [], [f"Ofis {job['city']}'da, aday {candidate['city']}'da"]
        if same_city:
            return 1.0, [f"{job['city']} lokasyonu uygun ({mode})"], []
        return 0.7, [], [f"Hibrit ama farklı şehir ({candidate['city']} / {job['city']})"]
    return 0.35, [], [f"Çalışma şekli uyuşmuyor (aday: {pref}, ilan: {mode})"]


def _seniority_part(candidate, job):
    c = _SENIORITY_RANK.get(candidate.get("seniority", "mid"), 2)
    j = _SENIORITY_RANK.get(job.get("seniority", "mid"), 2)
    dist = abs(c - j)
    ratio = {0: 1.0, 1: 0.8, 2: 0.45}.get(dist, 0.2)
    if dist == 0:
        return ratio, ["Kıdem seviyesi birebir uyumlu"], []
    if c < j:
        return ratio, [], ["İlan daha kıdemli bir profil arıyor"]
    return ratio, [], ["Aday ilandan daha kıdemli (fazla-nitelik olabilir)"]


def _language_part(candidate, job):
    need = {x.strip().lower() for x in (job.get("languages") or []) if x.strip()}
    have = {x.strip().lower() for x in (candidate.get("languages") or []) if x.strip()}
    if not need:
        return 1.0, [], []
    missing = need - have
    if not missing:
        return 1.0, ["Dil gereksinimleri karşılanıyor"], []
    ratio = max(0.0, len(need & have) / len(need))
    return ratio, [], [f"Eksik dil: {', '.join(sorted(missing)).upper()}"]


def _availability_part(candidate, job):
    status = candidate.get("status", "open")
    table = {"active": 1.0, "open": 0.85, "passive": 0.5, "not_looking": 0.1}
    ratio = table.get(status, 0.5)
    if status == "active":
        return ratio, ["Aktif olarak iş arıyor"], []
    if status == "not_looking":
        return ratio, [], ["Şu anda iş aramıyor"]
    return ratio, [], []


def score(candidate: dict, job: dict, semantic: float | None = None) -> dict:
    """Aday ↔ ilan için 0..100 skoru ve gerekçe döner.

    semantic: önceden hesaplanmış embedding kosinüsü (0..1) ya da None.
    Dönüş: {score, parts:[{key,label,weight,ratio,points}], pros:[...], cons:[...]}
    """
    components = {
        "skills": ("Yetenek uyumu", _skills_part(candidate, job)),
        "semantic": ("Anlamsal benzerlik", _semantic_part(semantic)),
        "experience": ("Deneyim", _experience_part(candidate, job)),
        "salary": ("Maaş uyumu", _salary_part(candidate, job)),
        "location": ("Lokasyon / çalışma şekli", _location_part(candidate, job)),
        "seniority": ("Kıdem", _seniority_part(candidate, job)),
        "language": ("Dil", _language_part(candidate, job)),
        "availability": ("Müsaitlik", _availability_part(candidate, job)),
    }

    parts, pros, cons, total = [], [], [], 0.0
    for key, (label, (ratio, p, c)) in components.items():
        w = WEIGHTS[key]
        pts = w * ratio
        total += pts
        parts.append({
            "key": key, "label": label, "weight": w,
            "ratio": round(ratio, 3), "points": round(pts, 1),
        })
        pros.extend(p)
        cons.extend(c)

    return {"score": round(total), "parts": parts, "pros": pros, "cons": cons}
