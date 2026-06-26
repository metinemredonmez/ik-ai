"""Demo verisi (teknoloji dikeyi, Türkiye pazarı).

İki taraflı pazaryerinin en zor problemi "cold-start"tır: ilk gün ne yeterli
aday ne yeterli ilan vardır, dolayısıyla hiç eşleşme olmaz ve iki taraf da
terk eder. Bu demo bu sorunu seed ile çözer: bazı işverenlerin demo adayı
ZATEN beğenmiş olduğunu kaydederiz; böylece aday sağa kaydırınca ANINDA
'It's a Match' yaşar. Aynısı işveren tarafı için de geçerli.
"""

COMPANIES = [
    {"id": 1, "name": "Trendyol", "verified": True, "response_rate": 84,
     "avg_response_hours": 18, "logo": "🛒", "about": "E-ticaret / yüksek ölçek"},
    {"id": 2, "name": "Getir", "verified": True, "response_rate": 71,
     "avg_response_hours": 30, "logo": "🛵", "about": "Hızlı teslimat"},
    {"id": 3, "name": "Insider", "verified": True, "response_rate": 90,
     "avg_response_hours": 12, "logo": "📈", "about": "MarTech / SaaS"},
    {"id": 4, "name": "Papara", "verified": True, "response_rate": 78,
     "avg_response_hours": 24, "logo": "💳", "about": "Fintech"},
    {"id": 5, "name": "Vortek Yazılım", "verified": False, "response_rate": 40,
     "avg_response_hours": 96, "logo": "🧩", "about": "Erken aşama startup"},
]

# müsaitlik (status): active | open | passive | not_looking
CANDIDATES = [
    {"id": 1, "name": "Emre Dönmez", "title": "Principal Full-Stack / AI Engineer",
     "seniority": "principal", "years": 12, "city": "İstanbul",
     "work_mode_pref": "hybrid", "employment_type_pref": "full_time",
     "salary_expect_min": 180000, "salary_expect_max": 240000, "currency": "TL",
     "skills": ["React", "Next.js", "FastAPI", "PostgreSQL", "pgvector", "LLM", "Docker", "AWS", "TypeScript"],
     "languages": ["tr", "en"], "status": "open", "avatar": "🧑‍💻",
     "bio": "12 yıl. Full-stack + AI/LLM. Ürün 0→1 ve ölçekleme.", "work_authorization": "TR"},
    {"id": 2, "name": "Zeynep Kaya", "title": "Senior Backend Developer",
     "seniority": "senior", "years": 6, "city": "İstanbul",
     "work_mode_pref": "remote", "employment_type_pref": "full_time",
     "salary_expect_min": 120000, "salary_expect_max": 150000, "currency": "TL",
     "skills": ["Python", "FastAPI", "PostgreSQL", "Redis", "Docker", "Kubernetes"],
     "languages": ["tr", "en"], "status": "active", "avatar": "👩‍💻",
     "bio": "Ödeme sistemlerinde 6 yıl. Yüksek trafik API.", "work_authorization": "TR"},
    {"id": 3, "name": "Mert Aslan", "title": "Frontend Engineer",
     "seniority": "mid", "years": 3, "city": "Ankara",
     "work_mode_pref": "remote", "employment_type_pref": "full_time",
     "salary_expect_min": 75000, "salary_expect_max": 95000, "currency": "TL",
     "skills": ["React", "TypeScript", "Next.js", "Tailwind"],
     "languages": ["tr", "en"], "status": "active", "avatar": "🧑‍🎨",
     "bio": "Modern React/Next.js. Tasarım sistemleri.", "work_authorization": "TR"},
    {"id": 4, "name": "Ayşe Demir", "title": "ML Engineer",
     "seniority": "senior", "years": 5, "city": "İzmir",
     "work_mode_pref": "remote", "employment_type_pref": "full_time",
     "salary_expect_min": 140000, "salary_expect_max": 175000, "currency": "TL",
     "skills": ["Python", "PyTorch", "LLM", "RAG", "pgvector", "Machine Learning"],
     "languages": ["tr", "en"], "status": "open", "avatar": "👩‍🔬",
     "bio": "NLP/LLM. RAG sistemleri ve değerlendirme.", "work_authorization": "TR"},
    {"id": 5, "name": "Can Yıldız", "title": "DevOps Engineer",
     "seniority": "senior", "years": 7, "city": "İstanbul",
     "work_mode_pref": "hybrid", "employment_type_pref": "full_time",
     "salary_expect_min": 130000, "salary_expect_max": 165000, "currency": "TL",
     "skills": ["Kubernetes", "Docker", "Terraform", "AWS", "CI/CD", "Linux"],
     "languages": ["tr", "en"], "status": "passive", "avatar": "🧑‍🔧",
     "bio": "Platform/SRE. Çok bölgeli k8s.", "work_authorization": "TR"},
    {"id": 6, "name": "Selin Acar", "title": "Junior Full-Stack Developer",
     "seniority": "junior", "years": 1, "city": "İstanbul",
     "work_mode_pref": "office", "employment_type_pref": "full_time",
     "salary_expect_min": 45000, "salary_expect_max": 60000, "currency": "TL",
     "skills": ["JavaScript", "React", "Node.js", "PostgreSQL"],
     "languages": ["tr"], "status": "active", "avatar": "🧑‍🎓",
     "bio": "Yeni mezun, bootcamp + 2 staj.", "work_authorization": "TR"},
]

JOBS = [
    {"id": 1, "company_id": 1, "title": "Senior Backend Developer",
     "seniority": "senior", "employment_type": "full_time", "work_mode": "hybrid",
     "city": "İstanbul", "salary_min": 110000, "salary_max": 145000, "currency": "TL",
     "must_skills": ["Python", "FastAPI", "PostgreSQL"], "nice_skills": ["Redis", "Kubernetes", "Kafka"],
     "languages": ["en"], "min_years": 4, "posted_days_ago": 2,
     "description": "Sipariş servislerinde yüksek trafik API. Python/FastAPI."},
    {"id": 2, "company_id": 3, "title": "ML / LLM Engineer",
     "seniority": "senior", "employment_type": "full_time", "work_mode": "remote",
     "city": "İstanbul", "salary_min": 150000, "salary_max": 200000, "currency": "TL",
     "must_skills": ["Python", "LLM", "RAG"], "nice_skills": ["pgvector", "PyTorch"],
     "languages": ["en"], "min_years": 4, "posted_days_ago": 1,
     "description": "Müşteri verisi üzerinde RAG ve öneri. Üretim LLM hattı."},
    {"id": 3, "company_id": 2, "title": "Frontend Engineer (React)",
     "seniority": "mid", "employment_type": "full_time", "work_mode": "remote",
     "city": "İstanbul", "salary_min": 70000, "salary_max": 95000, "currency": "TL",
     "must_skills": ["React", "TypeScript"], "nice_skills": ["Next.js", "Tailwind"],
     "languages": ["en"], "min_years": 2, "posted_days_ago": 5,
     "description": "Kurye & müşteri uygulamaları için React arayüzler."},
    {"id": 4, "company_id": 4, "title": "Staff Full-Stack / AI Engineer",
     "seniority": "lead", "employment_type": "full_time", "work_mode": "hybrid",
     "city": "İstanbul", "salary_min": 190000, "salary_max": 260000, "currency": "TL",
     "must_skills": ["React", "FastAPI", "PostgreSQL", "LLM"], "nice_skills": ["pgvector", "AWS", "Next.js"],
     "languages": ["en"], "min_years": 8, "posted_days_ago": 3,
     "description": "Fintech ürününde AI özellikleri. 0→1 ekip kurulumu."},
    {"id": 5, "company_id": 1, "title": "DevOps / Platform Engineer",
     "seniority": "senior", "employment_type": "full_time", "work_mode": "hybrid",
     "city": "İstanbul", "salary_min": 125000, "salary_max": 160000, "currency": "TL",
     "must_skills": ["Kubernetes", "AWS", "Terraform"], "nice_skills": ["CI/CD", "Docker"],
     "languages": ["en"], "min_years": 5, "posted_days_ago": 7,
     "description": "Çok bölgeli k8s platformu, geliştirici deneyimi."},
    {"id": 6, "company_id": 5, "title": "Full-Stack Developer (Erken Aşama)",
     "seniority": "mid", "employment_type": "full_time", "work_mode": "office",
     "city": "Ankara", "salary_min": 60000, "salary_max": 80000, "currency": "TL",
     "must_skills": ["React", "Node.js", "PostgreSQL"], "nice_skills": ["TypeScript"],
     "languages": ["tr"], "min_years": 2, "posted_days_ago": 12,
     "description": "Küçük ekip, geniş sorumluluk. Hızlı ürün geliştirme."},
]

# (actor_role, actor_id, target_role, target_id, direction)
# Cold-start taklidi: her İKİ tarafta da anlık eşleşme yaşanabilsin diye kurulur.
# Kural: bir tarafın ön-beğenisi, demo aktörünün o kartı HENÜZ kaydırmamış olmasını
# gerektirir; aksi halde kart akıştan düşer ve canlı eşleşme tetiklenemez.
PRESEED_SWIPES = [
    # İşverenler demo adayı Emre'yi (cand=1) zaten beğendi → Emre sağa kaydırınca anlık eşleşme:
    ("employer", 4, "candidate", 1, "right"),   # Papara Staff rolü Emre'yi beğendi
    ("employer", 2, "candidate", 1, "right"),   # Insider LLM rolü Emre'yi beğendi
    # Adaylar şu ilanları zaten beğendi → o ilan adına kaydıran işveren anlık eşleşir:
    ("candidate", 2, "job", 1, "right"),        # Zeynep → Trendyol Backend (job=1)
    ("candidate", 3, "job", 3, "right"),        # Mert   → Getir Frontend  (job=3)
    ("candidate", 4, "job", 2, "right"),        # Ayşe   → Insider LLM     (job=2)
]

# Demo kullanıcıları (hepsinin parolası: demo1234)
# (email, role, candidate_id, company_id, ad)
USERS = [
    ("emre@demo.com", "candidate", 1, None, "Emre Dönmez"),
    ("zeynep@demo.com", "candidate", 2, None, "Zeynep Kaya"),
    ("recruiter@trendyol.com", "employer", None, 1, "Trendyol İK"),
    ("recruiter@insider.com", "employer", None, 3, "Insider İK"),
    ("recruiter@papara.com", "employer", None, 4, "Papara İK"),
    ("admin@ikai.com", "admin", None, None, "İK-AI Admin"),
]
