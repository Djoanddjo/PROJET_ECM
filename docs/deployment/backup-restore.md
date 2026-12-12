# Sauvegardes et reprise — runbook

## Ce qui est sauvegardé
| Périmètre | Contenu | Fréquence | Catalogue |
|---|---|---|---|
| `control` | Control Plane (établissements, abonnements, comptes plateforme, journaux) | toutes les 24 h | table `backups` |
| `tenant` | **une sauvegarde par établissement** (sa base PostgreSQL dédiée) | toutes les 24 h | table `backups` |
| Documents PDF | reçus et bulletins sont **dérivés** des bases : ils se régénèrent (voir « Après une restauration ») | — | — |

Quand le module de téléversement existera (photos, contrats scannés), les fichiers téléversés devront être répliqués vers le stockage de sauvegarde : ils ne sont pas régénérables.

## Garanties
- **Chiffrement** AES-256-GCM par blocs de 1 Mio, en flux : `pg_dump` est chiffré à la volée, **aucun octet en clair n'est écrit sur disque**. Toute modification, troncature, réordonnancement ou mauvaise clé fait échouer le déchiffrement.
- **Isolation** : le stockage des sauvegardes (`BACKUP_STORAGE_*`) doit être distinct de celui de la production (autre bucket, autre compte, idéalement autre région). Le worker **refuse de démarrer** les sauvegardes s'ils sont identiques ou si `BACKUP_STORAGE_BACKEND` n'est pas défini.
- **Rétention** grand-père/père/fils : on garde la plus récente sauvegarde de chacun des 7 derniers jours, 4 dernières semaines, 12 derniers mois (`BACKUP_KEEP_DAILY/WEEKLY/MONTHLY`), et toujours la toute dernière.
- **Vérification automatique** : chaque semaine (`BACKUP_VERIFY_DAYS`), la dernière sauvegarde de chaque périmètre est restaurée dans une base jetable, sa structure est contrôlée (tables clés, migrations), puis la base est supprimée. Résultat dans le catalogue (`verify_status`) et dans la console plateforme (« Sauvegardes »). Un échec de sauvegarde ou de vérification écrit une ligne d'alerte dans `platform_audit_logs` et un log `ERROR` : **branchez-y votre supervision**.

## Configuration du worker
```
BACKUP_ENCRYPTION_KEY=<openssl rand -hex 32>   # sans cette variable, les sauvegardes sont désactivées (avertissement au démarrage)
BACKUP_KEY_ID=1                                  # identifiant de la clé active (écrit dans l'en-tête de chaque fichier)
BACKUP_OLD_KEYS=0:<hex>                          # anciennes clés, pour relire les anciennes sauvegardes
BACKUP_STORAGE_BACKEND=s3  BACKUP_S3_ENDPOINT=…  BACKUP_S3_BUCKET=…  BACKUP_S3_ACCESS_KEY=…  BACKUP_S3_SECRET_KEY=…
BACKUP_INTERVAL_HOURS=24   BACKUP_VERIFY_DAYS=7
PROVISIONER_DATABASE_URL=…                       # rôle capable de créer des bases (restauration, vérification)
```
Le conteneur du worker doit embarquer `postgresql-client` (version ≥ celle du serveur).

### Gestion de la clé
- **Conservez la clé hors du stockage des sauvegardes et hors de la base** (gestionnaire de secrets + copie papier/coffre pour la reprise). **Sans clé, les sauvegardes sont irrécupérables.**
- Rotation : générez une nouvelle clé, passez `BACKUP_KEY_ID` à l'identifiant suivant, déplacez l'ancienne dans `BACKUP_OLD_KEYS`. Les nouvelles sauvegardes utilisent la nouvelle clé, les anciennes restent lisibles.

## Commandes d'exploitation
```bash
ecm-worker backup-now                         # sauvegarde immédiate de tous les périmètres
ecm-worker verify-now                         # vérifie la dernière sauvegarde de chaque périmètre
ecm-worker restore <backup_id> <nouvelle_base> # restaure dans une NOUVELLE base (refuse une base existante)
```
`backup_id` : colonne `id` de la table `backups` (ou console plateforme → Sauvegardes).

## Reprise après sinistre
1. **Provisionner l'infrastructure** (PostgreSQL, stockage, API, worker) et retrouver la clé de chiffrement.
2. **Control Plane** : `ecm-worker restore <id_control> ecm_control_restauree`, vérifier, puis pointer `CONTROL_DATABASE_URL` dessus.
3. **Chaque établissement** : choisir sa dernière sauvegarde `succeeded`, `ecm-worker restore <id> <base>`. Créer (ou réutiliser) un rôle propriétaire, puis mettre à jour `tenant_databases` (`db_name`, `host`, `secret_ref`) et le fichier de secret `file:…` correspondant.
4. **Contrôler** : connexion d'un administrateur de l'établissement, comptage des élèves/paiements.
5. **Après une restauration** : replanifier les documents PDF — `UPDATE documents SET status = 'pending', attempts = 0, run_after = now() WHERE kind IN ('receipt','report_card');` dans chaque base restaurée ; le worker les régénère.
6. **Suspendre** les établissements concernés pendant l'opération (console plateforme → Suspendre) pour éviter des écritures concurrentes.

## Objectifs et limites
- **RPO** : jusqu'à 24 h de données (fréquence des sauvegardes). Pour réduire : `BACKUP_INTERVAL_HOURS`, puis archivage WAL / PITR au niveau PostgreSQL.
- **RTO** : dépend de la taille des bases ; mesurez-le avec `ecm-worker restore` lors de chaque exercice.
- **Taille** : la sauvegarde chiffrée transite en mémoire avant envoi : adapté jusqu'à quelques centaines de Mio par base. Au-delà, passer à un envoi multipart en flux.
- Un exercice de reprise complet (étapes 1 à 4) doit être **réalisé et daté** au moins une fois par trimestre ; la vérification automatique ne remplace pas cet exercice.
