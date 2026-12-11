#!/usr/bin/env bash
# Sauvegarde coherente de la base SQLite (a lancer depuis le dossier du projet).
# Exemple cron quotidien : 0 4 * * * cd /opt/tournoi-echecs && ./deploy/backup.sh
set -euo pipefail
mkdir -p backups
stamp=$(date +%Y%m%d-%H%M%S)
docker compose exec -T app node -e "
const Database = require('better-sqlite3');
const db = new Database('/data/tournoi.db', { readonly: true });
db.backup('/data/backup-tmp.db').then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });
"
mv data/backup-tmp.db "backups/tournoi-$stamp.db"
# garder les 14 dernieres sauvegardes
find backups -name "tournoi-*.db" -printf "%T@ %p\n" | sort -rn | tail -n +15 | cut -d" " -f2- | xargs -r rm --
echo "Sauvegarde : backups/tournoi-$stamp.db"
