"""Yetenek ontolojisi.

Eşleşmenin en sık hatası: 'JS' ile 'JavaScript'i farklı sanmak. Burada
eş anlamlıları tek bir *kanonik* yeteneğe indirgiyoruz. Eşleşme motoru
yalnızca kanonik kümeler üzerinde çalışır; böylece 'Node' yazan ilan ile
'Node.js' yazan adayı aynı kabul eder.

Üretimde bu tabloyu bir skill-taxonomy servisine (ör. ESCO/O*NET tabanlı)
ve embedding tabanlı benzerliğe taşırsın. Burada MVP için açık, denetlenebilir
ve bağımlılıksız bir sürüm var.
"""

from __future__ import annotations

import re

# kanonik isim -> bilinen tüm yazımlar (hepsi küçük harf)
_FAMILIES: dict[str, set[str]] = {
    "javascript": {"js", "javascript", "ecmascript", "es6", "es2015", "vanilla js"},
    "typescript": {"ts", "typescript"},
    "node.js": {"node", "nodejs", "node.js", "node js"},
    "python": {"python", "py"},
    "fastapi": {"fastapi", "fast api"},
    "django": {"django"},
    "flask": {"flask"},
    "react": {"react", "react.js", "reactjs"},
    "react native": {"react native", "rn", "react-native"},
    "next.js": {"next", "nextjs", "next.js"},
    "vue": {"vue", "vue.js", "vuejs"},
    "angular": {"angular", "angularjs"},
    "go": {"go", "golang"},
    "rust": {"rust"},
    "java": {"java"},
    "kotlin": {"kotlin"},
    "spring": {"spring", "spring boot", "springboot"},
    "c#": {"c#", "csharp", "c sharp", ".net", "dotnet", "asp.net"},
    "php": {"php", "laravel"},
    "ruby": {"ruby", "rails", "ruby on rails"},
    "postgresql": {"postgres", "postgresql", "psql", "pgsql"},
    "mysql": {"mysql", "mariadb"},
    "mongodb": {"mongo", "mongodb"},
    "redis": {"redis"},
    "elasticsearch": {"elastic", "elasticsearch", "opensearch"},
    "pgvector": {"pgvector", "vector search", "vektör arama"},
    "kafka": {"kafka", "apache kafka"},
    "rabbitmq": {"rabbitmq", "rabbit mq"},
    "docker": {"docker", "konteyner", "container"},
    "kubernetes": {"k8s", "kubernetes", "kube"},
    "aws": {"aws", "amazon web services"},
    "gcp": {"gcp", "google cloud", "google cloud platform"},
    "azure": {"azure", "microsoft azure"},
    "terraform": {"terraform", "iac"},
    "ci/cd": {"ci/cd", "cicd", "ci cd", "github actions", "gitlab ci", "jenkins"},
    "graphql": {"graphql", "gql"},
    "rest": {"rest", "rest api", "restful"},
    "grpc": {"grpc"},
    "websocket": {"websocket", "ws", "socket.io"},
    "celery": {"celery"},
    "machine learning": {"ml", "machine learning", "makine öğrenmesi"},
    "deep learning": {"dl", "deep learning", "derin öğrenme"},
    "llm": {"llm", "büyük dil modeli", "gpt", "language model"},
    "rag": {"rag", "retrieval augmented generation"},
    "pytorch": {"pytorch", "torch"},
    "tensorflow": {"tensorflow", "tf", "keras"},
    "pandas": {"pandas"},
    "tailwind": {"tailwind", "tailwindcss", "tailwind css"},
    "figma": {"figma"},
    "ui/ux": {"ui", "ux", "ui/ux", "ux/ui", "ürün tasarımı"},
    "sql": {"sql"},
    "linux": {"linux", "unix"},
}

# alias -> kanonik (ters indeks)
_ALIAS_TO_CANON: dict[str, str] = {}
for _canon, _aliases in _FAMILIES.items():
    _ALIAS_TO_CANON[_canon] = _canon
    for _a in _aliases:
        _ALIAS_TO_CANON[_a] = _canon


def normalize(token: str) -> str:
    """Tek bir yetenek dizgesini kanonik isme indirir; bilinmiyorsa
    temizlenmiş hâliyle döner (yine de eşleşmeye katılabilsin diye)."""
    t = (token or "").strip().lower()
    return _ALIAS_TO_CANON.get(t, t)


def normalize_set(items) -> set[str]:
    """list[str] ya da virgülle ayrılmış string -> kanonik yetenek kümesi."""
    if items is None:
        return set()
    if isinstance(items, str):
        items = items.split(",")
    return {normalize(x) for x in items if (x or "").strip()}


# Çıkarım kenarları: bir yetenek başka yetenekleri "ima eder".
# FastAPI bilen biri Python da bilir; bu olmadan "Python eksik" yanlış sonucu çıkar.
_IMPLIES: dict[str, set[str]] = {
    "fastapi": {"python", "rest"},
    "django": {"python"},
    "flask": {"python"},
    "celery": {"python"},
    "pandas": {"python"},
    "pytorch": {"python", "machine learning"},
    "tensorflow": {"python", "machine learning"},
    "rails": {"ruby"},
    "spring": {"java"},
    "next.js": {"react"},
    "react native": {"react"},
    "react": {"javascript"},
    "vue": {"javascript"},
    "angular": {"typescript"},
    "typescript": {"javascript"},
    "node.js": {"javascript"},
    "rag": {"llm"},
    "deep learning": {"machine learning"},
    "kubernetes": {"docker"},
    "pgvector": {"postgresql"},
}


def expand(canon_set: set[str]) -> set[str]:
    """Kanonik yetenek kümesini ima edilen yeteneklerle genişletir (tek seviye + kapanış)."""
    out = set(canon_set)
    frontier = set(canon_set)
    while frontier:
        nxt = set()
        for s in frontier:
            for implied in _IMPLIES.get(s, ()):  # type: ignore[arg-type]
                if implied not in out:
                    out.add(implied)
                    nxt.add(implied)
        frontier = nxt
    return out


def scan_text(text: str) -> set[str]:
    """Serbest metinde (CV gibi) geçen bilinen yetenekleri kanonik küme olarak döner.
    Sezgisel (heuristic) CV ayrıştırma için; kelime sınırına yakın eşleştirir."""
    t = " " + re.sub(r"[^a-z0-9\.\+#/ ]+", " ", (text or "").lower()) + " "
    found = set()
    for alias, canon in _ALIAS_TO_CANON.items():
        if f" {alias} " in t or f" {alias}," in t or f" {alias}." in t:
            found.add(canon)
    return found


def pretty(canon: str) -> str:
    """Kanonik ismi insan-okur etikete çevirir (kart açıklamalarında kullanılır)."""
    overrides = {
        "node.js": "Node.js",
        "next.js": "Next.js",
        "react native": "React Native",
        "c#": "C#",
        "ci/cd": "CI/CD",
        "aws": "AWS",
        "gcp": "GCP",
        "sql": "SQL",
        "rest": "REST",
        "grpc": "gRPC",
        "graphql": "GraphQL",
        "llm": "LLM",
        "rag": "RAG",
        "ui/ux": "UI/UX",
        "fastapi": "FastAPI",
        "postgresql": "PostgreSQL",
        "pgvector": "pgvector",
    }
    if canon in overrides:
        return overrides[canon]
    return canon.title()
