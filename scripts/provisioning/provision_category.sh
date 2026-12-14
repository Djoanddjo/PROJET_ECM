#!/usr/bin/env bash
# Provisionne les bases d'UNE catégorie, indépendantes des autres catégories (document §12.1 / §12.2).
#   ./provision_category.sh <primaire|secondaire|superieur> <code_etablissement> [code_batiment ...]
# Crée : cp_<cat> · est_<cat>_<etab> · bld_<cat>_<etab>_<batiment> (une par bâtiment, depuis building-template).
# Exige psql/createdb et PGHOST/PGUSER/PGPASSWORD dans l'environnement (jamais en argument).
set -euo pipefail
cat="$1"; est="$2"; shift 2
case "$cat" in primaire|secondaire|superieur) ;; *) echo "catégorie invalide: $cat" >&2; exit 2;; esac
[[ "$est" =~ ^[a-z0-9_]{2,20}$ ]] || { echo "code établissement invalide (a-z0-9_)" >&2; exit 2; }
here="$(cd "$(dirname "$0")" && pwd)"; apply="$here/apply_migrations.sh"
mk() { createdb "$1" && psql -q -d postgres -c "ALTER DATABASE \"$1\" SET educloud.category = '$cat'"; }
mk "cp_$cat";            "$apply" control-plane "cp_$cat" seeds; psql -q -d "cp_$cat" -c "SELECT cp.init_deployment('$cat')"
mk "est_${cat}_$est";    "$apply" establishment "est_${cat}_$est" seeds
for b in "$@"; do
  [[ "$b" =~ ^[a-z0-9_]{1,20}$ ]] || { echo "code bâtiment invalide: $b" >&2; exit 2; }
  mk "bld_${cat}_${est}_$b"; "$apply" building-template "bld_${cat}_${est}_$b" seeds
done
echo "✔ catégorie $cat : bases indépendantes créées (cp_$cat, est_${cat}_$est, $# bâtiment(s))"
