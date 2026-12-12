#!/usr/bin/env bash
# Crée la base tenant de démonstration (le provisionnement automatique viendra avec le worker).
set -euo pipefail
docker compose up -d
until docker compose exec -T postgres pg_isready -U ecm >/dev/null 2>&1; do sleep 1; done
docker compose exec -T postgres psql -U ecm -d ecm_control -c "CREATE DATABASE ecm_tenant_demo;" || true
for f in database/tenant/migrations/*.sql; do
  docker compose exec -T postgres psql -U ecm -d ecm_tenant_demo -v ON_ERROR_STOP=1 < "$f"
done
for f in default_roles default_permissions; do
  docker compose exec -T postgres psql -U ecm -d ecm_tenant_demo -v ON_ERROR_STOP=1 < "database/tenant/seeds/$f.sql"
done
# Les migrations Control Plane sont appliquées au démarrage de l'API, puis on charge les seeds :
echo "Ensuite : cd backend && cargo run -p ecm-api, puis :"
echo "docker compose exec -T postgres psql -U ecm -d ecm_control < database/control-plane/seeds/initial_data.sql"
