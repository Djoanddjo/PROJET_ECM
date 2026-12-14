# EduCloud CM dans GESCOLA — périmètre de cette livraison
Source : *Document directeur v3.0*. Next.js, Rust et les autres sections (sécurité/RBAC, routage, sauvegardes, infra, tests…) **ne sont pas touchés**.

| # | Périmètre | Où |
|---|---|---|
| 1 | Bases de données (3 niveaux) | `database/control-plane` (001-002 + seeds + tests), `database/establishment` (001 + seeds), `database/building-template` (001 = fichier fourni, inchangé) |
| 2 | Responsabilités F# / Julia | `backend/fsharp`, `backend/julia`, miroir JS `src/edu/engine-mirror.js` (contrats §9.3) |
| 3 | Frontend HTML + Babylon.js | `src/screens/edu/`, `src/edu/scene.js`, `src/vendor/babylon.js` ; entrée : Tableau de bord Admin → cartes EduCloud (`#/edu`) |
| 4 | Provisionnement, migrations, cycle de vie | SQL `002_lifecycle_provisioning.sql` + onglet « Provisionnement & cycle de vie » |
| 5 | Transactions, événements, rapports | `establishment/001` (transfer_*, outbox/inbox, snapshots) + onglet « Transactions & rapports » |

## Vérifié / non vérifié
- Vérifié : migrations des 3 bases appliquées sur PostgreSQL 16 ; 15 tests de comportement (`control-plane/tests/test_lifecycle.sql`) ; parcours navigateur (Chrome headless) des 5 écrans, Saga avec panne/reprise, provisionnement avec reprise, migration en vagues.
- **Non compilé / non exécuté** : le code F# (.NET) et Julia (aucun SDK disponible). Les algorithmes sont reproduits en JS (miroir) et testés en Node.
- Le navigateur n'exécute ni F# ni Julia ni PostgreSQL : la console simule les trois niveaux de bases dans `localStorage`.
- Choix de conception à valider (le document ne les fixe pas) : graphe exact des transitions d'états, schéma de la base établissement, barème de paie/plan de comptes de démonstration (§17.1).
- Textes de la console en français uniquement (les 10 langues de GESCOLA ne sont pas étendues à ces écrans).

## Une base de données par catégorie (primaire · secondaire · supérieur)

Chaque catégorie est un déploiement totalement indépendant : `cp_<cat>` (Control Plane), `est_<cat>_<établissement>` (base établissement) et `bld_<cat>_<établissement>_<bâtiment>` (une base par bâtiment, depuis `building-template`).

- **Isolation appliquée en SQL** : `cp 003` (déploiement à catégorie définitive, refus de toute autre catégorie et de tout nom de base hors `cp_/est_/bld_<cat>`), `est 002` et `bld 002` (catégorie cohérente avec `educloud.category` posée sur la base).
- **Placement des données** : table `est.data_placement_rules` (§4.2 établissement / §4.3 bâtiment) ; rôles du bâtiment dans `building-template/seeds/001_roles.sql`.
- **Provisionnement** : `scripts/provisioning/provision_category.sh <cat> <etab> [bâtiments…]` (§12.1 / §12.2).
- **Interface** : stockage navigateur séparé `educloud_<cat>_est_v1` + `educloud_<cat>_bld_<id>_v1` ; onglet Admin « Bases de données » (références, états, étapes 12.1/12.2 simulées, journal). L'ancien stockage unique est migré automatiquement.
- **Non régénéré** : `src/edu/schema-data.js` (schéma 3D) ne contient pas encore les colonnes/tables ajoutées par ces migrations.
