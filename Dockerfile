# İK-AI — tek imaj (backend API + statik frontend'i servis eder).
FROM python:3.12-slim

ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    PIP_NO_CACHE_DIR=1 \
    IKAI_DB=/data/ikai.db

WORKDIR /app

# Bağımlılıklar (önce requirements -> katman önbelleği)
COPY requirements.txt .
# WITH_LLM=1 ise CV ayrıştırma için Claude SDK'sı da kurulur (varsayılan: kapalı, heuristic'e düşer)
ARG WITH_LLM=0
RUN pip install --no-cache-dir -r requirements.txt \
 && if [ "$WITH_LLM" = "1" ]; then pip install --no-cache-dir "anthropic>=0.40"; fi

# Uygulama kodu
COPY backend ./backend
COPY frontend ./frontend

# Root olmayan kullanıcı + kalıcı veri dizini (named volume bu sahipliği devralır)
RUN useradd -m -u 10001 appuser \
 && mkdir -p /data && chown -R appuser:appuser /data /app
USER appuser

EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD python -c "import urllib.request,sys; sys.exit(0 if urllib.request.urlopen('http://127.0.0.1:8000/api/health').status==200 else 1)"

# Üretim varsayılanı: tek süreç (SQLite tek-yazar). Ölçeklerken Postgres + gunicorn'a geç.
CMD ["uvicorn", "backend.main:app", "--host", "0.0.0.0", "--port", "8000"]
