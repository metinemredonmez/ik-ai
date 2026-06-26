"""İK-AI copilot — işe alım (İK) asistanı, taşınabilir `copilot-core` paketiyle.

BotShield (güvenlik) ile AYNI paketi farklı bir alanda kullanır: tek arayüz
(`from copilot_core import Copilot`), sağlayıcı seçimi ortam değişkenleriyle
(Claude / OpenAI-uyumlu / yerel), sağlayıcı yoksa **alan-özel çevrimdışı yanıt**.

Tasarım kuralı (BotShield ile aynı felsefe): asistan AÇIKLAR ve ÖNERİR; işe alım
kararını ASLA vermez (adayı işe alma/eleme/çağırma insana aittir). Cinsiyet, yaş,
fotoğraf, etnik köken, din gibi korumalı nitelikleri ASLA çıkarmaz/kullanmaz —
yalnızca mesleki nitelikler (yetenek, kıdem, deneyim yılı, şehir).
"""

from __future__ import annotations

import json
from collections import Counter

from copilot_core import Copilot

from . import store as db   # SQLite ya da Postgres+pgvector (façade)

CO = Copilot()              # sağlayıcıyı ortamdan seçer (yoksa offline)

HR_SYSTEM = (
    "Sen bir işe alım (İK) asistanısın. Yanıtları TÜRKÇE ver. Sana verilen CANLI "
    "VERİyi kullanarak işe alım uzmanına açıklama ve veriye dayalı öneri sun. KARAR "
    "senin değil: adayı işe alma, eleme veya görüşmeye çağırma kararını İNSAN verir; "
    "sen yalnızca içgörü ve sıralama önerisi sunarsın. Cinsiyet, yaş, fotoğraf, etnik "
    "köken, din, medeni durum gibi korumalı/ayrımcı nitelikleri ASLA çıkarma, isteme "
    "veya öneride kullanma. Sadece verideki sayıları ve mesleki nitelikleri kullan; "
    "veri yanıtı içermiyorsa bunu açıkça söyle. Belirli sayıları/etiketleri uydurma."
)


def _list(val) -> list:
    """skills/must_skills alanları JSON metni olarak saklanır — listeye çöz."""
    if isinstance(val, str):
        try:
            return json.loads(val)
        except Exception:
            return []
    return list(val) if val else []


def _focus(cands: list, question: str) -> dict | None:
    """Tool-use-lite: soru bilinen bir yeteneği adıyla anıyorsa o yeteneğe odaklan."""
    ql = question.lower()
    skills = {str(sk).lower(): str(sk) for c in cands for sk in _list(c.get("skills"))}
    hit = next((orig for low, orig in skills.items() if low and low in ql), None)
    if not hit:
        return None
    matching = [c for c in cands
                if any(str(sk).lower() == hit.lower() for sk in _list(c.get("skills")))]
    return {
        "kind": "skill", "skill": hit, "candidates": len(matching),
        "sample_titles": sorted({c.get("title") for c in matching if c.get("title")})[:6],
        "cities": sorted({c.get("city") for c in matching if c.get("city")})[:6],
        "seniority": sorted({c.get("seniority") for c in matching if c.get("seniority")}),
    }


def build_hr_context(conn, question: str | None = None) -> dict:
    """Tek seferde okunan, küçük ve alanla ilgili İK görüntüsü (token-bütçeli)."""
    s = db.stats(conn)
    cands = db.all_candidates(conn)
    jobs = db.all_jobs(conn)

    skill_counter: Counter = Counter()
    for c in cands:
        for sk in _list(c.get("skills")):
            skill_counter[str(sk)] += 1
    seniority = Counter(str(c.get("seniority")) for c in cands if c.get("seniority"))
    cities = Counter(str(c.get("city")) for c in cands if c.get("city"))

    ctx = {
        "overview": {
            "candidates": s["candidates"], "companies": s["companies"],
            "verified_companies": s["verified_companies"], "jobs": s["jobs"],
            "matches": s["matches"], "hired": s["hired"],
            "open_reports": s["open_reports"],
        },
        "top_skills": [{"name": k, "value": v} for k, v in skill_counter.most_common(10)],
        "seniority_mix": [{"name": k, "value": v} for k, v in seniority.most_common()],
        "top_cities": [{"name": k, "value": v} for k, v in cities.most_common(6)],
        "open_jobs": [
            {"title": j.get("title"), "seniority": j.get("seniority"),
             "city": j.get("city"), "must_skills": _list(j.get("must_skills"))[:8]}
            for j in jobs[:8]
        ],
    }
    focus = _focus(cands, question) if question else None
    if focus:
        ctx["focus"] = focus
    return ctx


def hr_offline_answer(question: str, ctx: dict) -> str:
    """Sağlayıcı yokken alan-özel, veriye dayalı Türkçe yanıt (uygulama asla kırılmaz)."""
    ov = ctx.get("overview") or {}
    lines = ["⚠️ Çevrimdışı mod (AI sağlayıcı yok) — canlı veriden yanıtlıyorum:"]
    lines.append(
        f"• {ov.get('candidates', 0)} aday, {ov.get('jobs', 0)} ilan, "
        f"{ov.get('matches', 0)} eşleşme, {ov.get('hired', 0)} işe alım; "
        f"{ov.get('verified_companies', 0)}/{ov.get('companies', 0)} şirket doğrulanmış.")
    sk = ctx.get("top_skills") or []
    if sk:
        lines.append("• En sık yetenekler: "
                     + ", ".join(f"{x['name']} ({x['value']})" for x in sk[:5]) + ".")
    f = ctx.get("focus") or {}
    if f.get("kind") == "skill":
        lines.append(
            f"• '{f['skill']}' yeteneğine sahip {f['candidates']} aday "
            f"(ör. {', '.join(f['sample_titles']) or '—'}; "
            f"{', '.join(f['cities']) or '—'}).")
    jobs = ctx.get("open_jobs") or []
    if jobs:
        j = jobs[0]
        lines.append(
            f"• Açık ilan örneği: {j['title']} ({j['seniority']}, {j['city']}) — "
            f"aranan: {', '.join(j['must_skills']) or '—'}.")
    lines.append("Gerçek doğal-dil yanıtı için bir AI sağlayıcı (Claude veya "
                 "OpenAI-uyumlu/yerel model) tanımlayın.")
    return "\n".join(lines)


# --------------------------------------------------------------------------- #
# Dışa açık yüzey (main.py bunları kullanır)
# --------------------------------------------------------------------------- #
def status() -> dict:
    return CO.status()


def ask(conn, question: str) -> dict:
    ctx = build_hr_context(conn, question)
    return CO.answer(question, ctx, system=HR_SYSTEM, fallback=hr_offline_answer)


def stream_events(conn, question: str):
    """Bağlamı şimdi (conn açıkken) kur; conn'a DOKUNMAYAN bir SSE üreticisi döndür.
    Böylece çağıran route, üreticiyi döndürmeden hemen önce bağlantıyı kapatabilir."""
    ctx = build_hr_context(conn, question)
    st = CO.status()
    meta = {"provider": st["provider"], "model": st["model"],
            "ai": st["enabled"], "focus": ctx.get("focus", {}).get("kind")}

    def gen():
        yield f"data: {json.dumps({'meta': meta})}\n\n"
        for chunk in CO.stream_answer(question, ctx, system=HR_SYSTEM,
                                      fallback=hr_offline_answer):
            yield f"data: {json.dumps({'delta': chunk})}\n\n"
        yield f"data: {json.dumps({'done': True, **meta})}\n\n"

    return gen
