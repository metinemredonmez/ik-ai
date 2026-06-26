DC      = docker compose
DEV     = $(DC) -f docker-compose.yml -f docker-compose.dev.yml
PROD    = $(DC) -f docker-compose.yml -f docker-compose.prod.yml --profile web

.PHONY: dev web prod build down logs ps sh config smoke

dev:            ## Dev backend+db (Docker, :8137). Web'i ayrıca `make web` ile çalıştır.
	$(DEV) up --build

smoke:          ## İK copilot (copilot-core) çevrimdışı dumanı — sağlayıcı gerekmez
	./.venv/bin/python scripts/smoke_copilot.py

web:            ## Web'i yerelde dev modunda çalıştır (:3000, backend :8137'ye proxy)
	cd web && BACKEND_URL=http://localhost:8137 npm run dev

prod:           ## Prod: api+db+web (Next.js), tek giriş :8137 (IKAI_SECRET gerekli)
	$(PROD) up -d --build

build:          ## Tüm imajları kur (api + web)
	$(PROD) build

down:           ## Tüm servisleri durdur
	$(DC) --profile web down

logs:           ## API loglarını izle
	$(DC) logs -f api

ps:             ## Çalışan servisler
	$(DC) --profile web ps

sh:             ## API container'ında kabuk
	$(DC) exec api sh

config:         ## Prod (api+db+web) yapılandırmasını doğrula
	$(PROD) config
