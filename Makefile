DOCKER_COMPOSE = docker-compose
SERVICE_NAME = discloud-bot

.PHONY: all
all: build up

.PHONY: build
build:
	$(DOCKER_COMPOSE) build

.PHONY: up
up:
	$(DOCKER_COMPOSE) up -d

.PHONY: down
down:
	$(DOCKER_COMPOSE) down

.PHONY: logs
logs:
	$(DOCKER_COMPOSE) logs -f

.PHONY: status
status:
	$(DOCKER_COMPOSE) ps 
	$(DOCKER_COMPOSE) stats

.PHONY: bot-logs
bot-logs:
	$(DOCKER_COMPOSE) logs -f $(SERVICE_NAME)

.PHONY: shell
shell:
	$(DOCKER_COMPOSE) exec $(SERVICE_NAME) bash

.PHONY: init-db
init-db:
	$(DOCKER_COMPOSE) exec $(SERVICE_NAME) node src/db/init.js

.PHONY: rebuild
rebuild:
	# Rebuild images without cache and recreate containers
	$(DOCKER_COMPOSE) build --no-cache
	$(DOCKER_COMPOSE) up -d --force-recreate

.PHONY: purge-postgres
purge-postgres: down
	@echo "Removing postgres container, image and named volume (discloud_pgdata)..."
	-@$(DOCKER_COMPOSE) rm -f postgres || true
	-@docker container rm discloud-postgres -f 2>/dev/null || true
	-@docker image rm postgres:15 -f 2>/dev/null || true
	-@docker volume rm discloud_pgdata 2>/dev/null || true
	@echo "Purge postgres done."

.PHONY: hard-reset
hard-reset:
	# Full teardown: stop, remove images/volumes, remove data files, rebuild and init DB
	@echo "Bringing down compose and removing images/volumes..."
	$(DOCKER_COMPOSE) down --rmi all --volumes --remove-orphans || true
	@echo "Removing backups..."
	-@rm -rf data/backups
	@echo "Pruning dangling images and volumes..."
	-@docker image prune -af 2>/dev/null || true
	-@docker volume prune -f 2>/dev/null || true
	@echo "Rebuilding and starting services..."
	$(MAKE) rebuild
	@sleep 5
	$(MAKE) init-db
	@echo "Hard reset complete."

.PHONY: clean
clean: down
	@echo "Cleaning runtime artifacts..."
	-@rm -rf data/backups
	-@docker-compose rm -f || true
	@echo "Clean complete."

.PHONY: db-backup
db-backup:
	# Dumps Postgres DB to data/backups/pg-YYYYMMDD.sql by running pg_dump inside the postgres container
	@mkdir -p data/backups
	@echo "Creating Postgres dump via postgres container..."
	@$(DOCKER_COMPOSE) exec -T postgres pg_dump -U $${PGUSER:-discloud} -d $${PGDATABASE:-discloud} > data/backups/pg-$$(date +%F).sql || echo "pg_dump failed"

.PHONY: db-restore
db-restore:
	# Restores latest dump found in data/backups by streaming it into psql inside the postgres container
	@echo "Restoring latest dump via postgres container..."
	LATEST=$$(ls -t data/backups/*.sql 2>/dev/null | head -n1) || true; \
	if [ -z "$$LATEST" ]; then echo "No backup found in data/backups"; exit 1; fi; \
	cat "$$LATEST" | $(DOCKER_COMPOSE) exec -T postgres psql -U $${PGUSER:-discloud} -d $${PGDATABASE:-discloud} || echo "psql restore failed"

.PHONY: reset
	reset: down
	@echo "Bringing containers up and initializing database..."
	$(MAKE) all
	@sleep 5 # Give the container a moment to start up fully
	$(MAKE) init-db
	@echo "Reset complete."
