#!/usr/bin/env bash
# İK-AI MVP — tek komutla çalıştır
set -euo pipefail
cd "$(dirname "$0")"

if [ ! -d .venv ]; then
  python3 -m venv .venv
  ./.venv/bin/pip install -q --upgrade pip
  ./.venv/bin/pip install -q -r requirements.txt
fi

# İK copilot çekirdeği: kardeş repo checkout'luysa kur (yoksa atla — uygulama yine çalışır).
CORE="../botshiled-ai/packages/copilot-core"
if [ -d "$CORE" ] && ! ./.venv/bin/python -c "import copilot_core" 2>/dev/null; then
  echo "→ copilot-core kuruluyor ($CORE)"
  ./.venv/bin/pip install -q -e "$CORE" || echo "  (copilot-core kurulamadı — copilot uçları çevrimdışı kalır)"
fi

PORT="${PORT:-8000}"   # 8000 doluysa: PORT=8137 ./run.sh
echo "→ http://127.0.0.1:${PORT} adresinde açılıyor (Ctrl+C ile durdur)"
exec ./.venv/bin/uvicorn backend.main:app --reload --port "${PORT}"
