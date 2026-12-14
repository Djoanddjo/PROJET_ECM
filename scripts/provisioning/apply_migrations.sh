#!/usr/bin/env bash
# Applique une chaîne de migrations sur UNE base : ./apply_migrations.sh <control-plane|establishment|building-template> <nom_base> [seeds]
# Chaque base suit sa chaîne indépendante (document §12.3). Exige psql et PGHOST/PGUSER/PGPASSWORD via l'environnement (jamais en argument).
set -euo pipefail
chain="$1"; db="$2"; root="$(cd "$(dirname "$0")/../.." && pwd)"
for f in "$root/database/$chain/migrations/"*.sql; do echo "→ $f"; psql -v ON_ERROR_STOP=1 -q -d "$db" -f "$f"; done
[ "${3:-}" = "seeds" ] && for f in "$root/database/$chain/seeds/"*.sql; do [ -e "$f" ] && psql -v ON_ERROR_STOP=1 -q -d "$db" -f "$f"; done
echo "✔ $chain appliquée sur $db"
