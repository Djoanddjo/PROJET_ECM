# ECM (EduCloud CM)

ERP scolaire SaaS multi-tenant — Rust (Axum, SQLx) + Next.js. Référence : *Document directeur v2.0*.

## Démarrage
```bash
cp .env.example .env
./scripts/setup/dev-init.sh                      # Postgres, Redis, MinIO, Mailpit + base tenant « demo »
cd backend && cargo test && cargo run -p ecm-api # applique les migrations Control Plane
# autre terminal :
docker compose exec -T postgres psql -U ecm -d ecm_control < database/control-plane/seeds/initial_data.sql
docker compose exec -T postgres psql -U ecm -d ecm_control < database/control-plane/seeds/dev_demo_tenant.sql   # optionnel : établissement « demo »
ADMIN_PASSWORD='ChoisirUnMotDePasse2026' cargo run -p ecm-api --bin create_admin -- demo admin@demo.cm Awa Mbarga
curl localhost:8080/health/ready
curl -H 'x-tenant-slug: demo' localhost:8080/api/v1/tenant/ping   # tenant → pool dédié → base ecm_tenant_demo
cd ../frontend && cp .env.example .env.local && pnpm install && pnpm dev   # http://localhost:3000
```

## Provisionner un établissement (console plateforme)
```bash
cd backend
PLATFORM_ADMIN_PASSWORD='ChoisirUnMotDePasse2026' cargo run -p ecm-api --bin create_platform_admin -- root@ecm.cm "Super Admin"
cargo run -p ecm-worker        # variables : voir .env.example (PROVISIONER_DATABASE_URL, SECRETS_DIR…)
# frontend : http://localhost:3000/fr/platform-login  → « Créer un établissement » → le worker crée rôle, base, migrations, admin
```
Chaque établissement reçoit **son rôle PostgreSQL et sa base** (`CONNECT` retiré à `PUBLIC`). Le mot de passe de ce rôle n'existe que dans `SECRETS_DIR` (fichiers 0600, partagés avec l'API) ; le Control Plane ne stocke qu'une référence `file:…`. Le rôle `PROVISIONER_DATABASE_URL` ne doit jamais être donné à l'API.

## Documents PDF
Le worker (`cargo run -p ecm-worker`) génère reçus et bulletins pour tous les établissements actifs. Stockage : `STORAGE_BACKEND=fs` (défaut, `STORAGE_FS_DIR`) ou `s3` (MinIO du `docker-compose.yml` : `S3_ENDPOINT=http://localhost:9000`, `S3_BUCKET`, `S3_ACCESS_KEY`, `S3_SECRET_KEY`). L'API et le worker doivent partager le même stockage.

## Tests
```bash
cd backend
cargo test                                                   # unitaires (sans base)
ECM_TEST_PG_URL=postgres://ecm:ecm_dev@localhost:5432/postgres \
  cargo test -p ecm-api --test integration -- --include-ignored --test-threads=4
```
Les tests d'intégration créent leurs propres bases (`ecm_t_*`) et les suppriment ; le rôle Postgres doit pouvoir créer des bases. La CI GitHub Actions (`.github/workflows/ci.yml`) les exécute avec un service Postgres.

## État d'avancement
| Étape (Partie XIV) | Statut |
|---|---|
| 1 Initialisation (monorepo, Docker, Cargo workspace, Next.js, i18n fr/en) | fait |
| 2 Control Plane (10 migrations + seeds) | fait |
| 4 Isolation multi-tenant (`TenantDatabaseProvider`, pools bornés/évincés, middleware) | fait + 9 tests d'intégration (isolation, tenant suspendu, en-tête dev ignoré en prod, verrouillage, permissions, logout, CSRF, cycle de vie élèves, audit) + CI |
| 5 Module `students` | fait : domaine, use cases, repository SQLx, API `/students` (liste filtrée/paginée, création, fiche, modification, changement de statut) protégée par permissions + audit ; UI liste / création / fiche |
| 6 Socle académique | fait : campus, années scolaires (une seule courante), classes (unicité, capacité), matières (coefficient décimal exact), inscriptions transactionnelles (capacité, une inscription active par année, élève admis → actif, retrait) + API + écrans + 3 tests d'intégration. Départements, emploi du temps, transfert de classe : à venir |
| 7 Enseignants & affectations | fait : fiche enseignant (e-mail unique, activation), matière ↔ classe ↔ enseignant (heures/semaine, doublon refusé, enseignant désactivé non affectable) + API + écrans + test d'intégration. Compte de connexion enseignant (`user_id`) : à venir |
| 8 Évaluations, notes, moyennes | fait : périodes, évaluations (barème, pondération, type), saisie des notes (absences exclues, verrouillage après publication, publication refusée si élève sans note), propriété enseignant (écriture limitée à ses matières), moyennes pondérées arrondies et rangs (domaine pur testé) + API + écrans + test d'intégration. **À faire : bulletins PDF (worker + S3), portail élève/parent, lien enseignant↔compte dans l'UI (API prête : `PATCH /teachers/{id}` `user_id`)** |\n| 9 Finances scolaires | fait : frais par niveau, facture générée depuis l'inscription (numérotation continue sans trou), encaissement transactionnel (verrou facture, jamais de dépassement du solde, rejeu idempotent via `client_request_id`), annulation motivée (paiement/facture) au lieu de suppression, triggers SQL interdisant suppression/modification des montants, reçus numérotés (vue imprimable), impayés/retards, audit + API + écrans + 2 tests d'intégration. **À faire : échéanciers, remboursements, écritures comptables automatiques, reçu PDF (worker + S3), paiement mobile money** |
| 10 Worker & provisionnement | fait : console plateforme (auth séparée, permissions `platform.*`), création d'établissement en 202 + job, worker idempotent et reprenable (rôle dédié → base → migrations → seeds → admin initial → activation), file `SKIP LOCKED` avec reprise des jobs figés et délai croissant (5 essais), secrets en fichiers 0600, suspension/réactivation, relance, audit plateforme + écrans + test de bout en bout. **À faire : e-mail de bienvenue (SMTP), changement de mot de passe obligatoire à la 1re connexion, coffre de secrets (Vault) en production, sauvegardes, PDF (bulletins/reçus) + S3** |\n| 11 Documents PDF | fait : reçus et bulletins générés par le worker (file `documents` par établissement, `SKIP LOCKED`, 3 essais), PDF écrit par un générateur maison testé (xref valide, accents WinAnsi, pagination), stockage objet `ObjectStore` (disque ou S3/MinIO), clés `tenants/<id>/…` imposées serveur, téléchargement proxifié avec contrôle d'accès, reçu invalidé si paiement annulé, bulletins en lot par classe, audit des téléchargements de bulletins + écrans + test d'intégration. **À faire : mise en page enrichie (logo, appréciations, signature), URL présignées, envoi par e-mail/SMS, portail parent/élève, sauvegardes chiffrées** |\n| 12 Sauvegardes | fait : `pg_dump` chiffré en flux AES-256-GCM (aucun clair sur disque, intégrité par bloc, rotation de clés), stockage de sauvegarde distinct imposé, catalogue + alertes, rétention 7 j / 4 sem. / 12 mois, vérification hebdomadaire par restauration jetable, restauration manuelle `ecm-worker restore`, console « Sauvegardes », runbook `docs/deployment/backup-restore.md` + test d'intégration. **À faire : exercice de reprise complet daté, PITR/WAL (RPO < 24 h), réplication des fichiers téléversés, envoi multipart pour grosses bases** |\n| 13 Utilisateurs & rôles | fait : création de comptes avec mot de passe temporaire (affiché une fois, `Cache-Control: no-store`), changement obligatoire à la 1re connexion (imposé par le serveur : 403 `PASSWORD_CHANGE_REQUIRED` hors `/auth/me|logout|change-password`), rôles, suspension/réactivation et réinitialisation (sessions révoquées aussitôt), changement de son mot de passe (autres sessions coupées), **anti-élévation de privilèges** (on n'accorde ni ne touche que des permissions que l'on possède), pas d'auto-modification, liaison compte ↔ fiche enseignant, audit + écrans + test d'intégration. **À faire : e-mail de bienvenue/réinitialisation (SMTP), MFA, limitation de débit Redis, éditeur de rôles personnalisés, portail parent/élève** |\n| 14 Portail parent/élève | fait : fiches des responsables légaux (liens élève ↔ responsable, principal unique), création d'accès parent/élève avec mot de passe temporaire, **périmètre strict côté serveur** (tout passe par `ensure_child` : un élève non lié répond 404, jamais 403), notes **publiées uniquement** (brouillons invisibles) avec moyennes/rang identiques au bulletin, facturation et reçus réservés aux responsables (l'élève ne voit pas la finance), téléchargement des bulletins/reçus de ses enfants seulement (audité), rôles `parent`/`student` = `portal.access` seul, redirection vers l'espace famille à la connexion + écrans + test d'intégration. **À faire : notifications (e-mail/SMS) à la publication, paiement en ligne (mobile money), messagerie école-famille, absences/emploi du temps** |\n| 3 Authentification + RBAC | fait : Argon2id, sessions opaques (hash en base), cookie HttpOnly, verrouillage après 5 échecs, audit, `/auth/login` `/logout` `/me`, permissions serveur, garde frontend |
| — Limitation de débit Redis, MFA, réinitialisation de mot de passe, vérification e-mail | à faire |

> **Vérifié** : `cargo check --workspace --all-targets` passe (Rust 1.97) et les ~48 tests unitaires passent. **Non vérifié** : les 21 tests d'intégration (ils exigent PostgreSQL + `pg_dump`) et le frontend (`pnpm install && pnpm typecheck`). Lancez-les en premier.
# PROJET_ECM
