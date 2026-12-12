#!/usr/bin/env bash
# Sauvegarde de la base SQLite du tournoi.
#
#   sudo bash deploy/backup.sh --install     # sauvegarde automatique chaque nuit (vers 3 h 30)
#   sudo bash deploy/backup.sh               # une sauvegarde tout de suite
#   sudo bash deploy/backup.sh --status      # prochaine sauvegarde et liste des fichiers
#   sudo bash deploy/backup.sh --uninstall   # désactive la sauvegarde automatique
#
# La copie est faite par SQLite lui-même (API de sauvegarde) : elle est cohérente même si
# le site écrit dans la base au même moment. Chaque sauvegarde est vérifiée, compressée
# dans backups/tournoi-AAAAMMJJ-HHMMSS.db.gz, et seules les 30 dernières sont gardées.
#
# Restaurer une sauvegarde :
#   cd /opt/tournoi-echecs && docker compose stop app
#   gunzip -c backups/tournoi-XXXX.db.gz > data/tournoi.db && rm -f data/tournoi.db-wal data/tournoi.db-shm
#   docker compose start app
set -euo pipefail

APP_DIR="${APP_DIR:-$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)}"
KEEP="${KEEP:-30}"
UNIT="tournoi-backup"
LOG_FILE="/var/log/${UNIT}.log"

log() { echo "[$(date '+%Y-%m-%d %H:%M:%S')] $*"; }

install_timer() {
  [ "$(id -u)" -eq 0 ] || { echo "Lance cette commande avec sudo (ou en root)."; exit 1; }

  cat > "/etc/systemd/system/${UNIT}.service" <<EOF
[Unit]
Description=Tournoi Chess - sauvegarde de la base SQLite
After=docker.service

[Service]
Type=oneshot
Environment=APP_DIR=${APP_DIR}
ExecStart=/usr/bin/env bash ${APP_DIR}/deploy/backup.sh
StandardOutput=append:${LOG_FILE}
StandardError=append:${LOG_FILE}
EOF

  cat > "/etc/systemd/system/${UNIT}.timer" <<EOF
[Unit]
Description=Tournoi Chess - sauvegarde chaque nuit

[Timer]
OnCalendar=*-*-* 03:30:00
RandomizedDelaySec=15min
# si le serveur était éteint à l'heure prévue, la sauvegarde se fait au redémarrage
Persistent=true

[Install]
WantedBy=timers.target
EOF

  cat > "/etc/logrotate.d/${UNIT}" <<EOF
${LOG_FILE} {
  monthly
  rotate 3
  compress
  missingok
  notifempty
}
EOF

  systemctl daemon-reload
  systemctl enable --now "${UNIT}.timer"
  echo "Sauvegarde automatique activée : chaque nuit vers 3 h 30 (heure du serveur)."
  echo "Fichiers : ${APP_DIR}/backups  ·  Journal : ${LOG_FILE}"
  echo "Première sauvegarde tout de suite pour vérifier :"
  run_backup
}

uninstall_timer() {
  systemctl disable --now "${UNIT}.timer" 2>/dev/null || true
  rm -f "/etc/systemd/system/${UNIT}.service" "/etc/systemd/system/${UNIT}.timer" "/etc/logrotate.d/${UNIT}"
  systemctl daemon-reload
  echo "Sauvegarde automatique désactivée (les fichiers déjà sauvegardés sont conservés)."
}

show_status() {
  systemctl list-timers "${UNIT}.timer" --no-pager || true
  echo
  ls -lh "$APP_DIR/backups"/tournoi-*.db.gz 2>/dev/null | tail -n 10 || echo "Aucune sauvegarde pour l'instant."
  echo
  tail -n 5 "$LOG_FILE" 2>/dev/null || true
}

run_backup() {
  cd "$APP_DIR"
  mkdir -p backups
  chmod 700 backups
  local stamp tmp
  stamp="$(date +%Y%m%d-%H%M%S)"
  tmp="backup-tmp-$stamp.db"

  # Copie faite dans le conteneur (là où se trouve better-sqlite3), puis vérification d'intégrité.
  docker compose exec -T app node -e "
const Database = require('better-sqlite3');
const db = new Database('/data/tournoi.db', { readonly: true });
db.backup('/data/$tmp')
  .then(() => {
    const copy = new Database('/data/$tmp');
    copy.pragma('journal_mode = DELETE'); // fichier autonome, sans -wal ni -shm
    const ok = copy.pragma('integrity_check', { simple: true });
    const users = copy.prepare('select count(*) as n from users').get().n;
    copy.close();
    if (ok !== 'ok') throw new Error('integrity_check: ' + ok);
    console.log(users + ' joueur(s) dans la sauvegarde');
  })
  .catch((e) => { console.error(e.message || e); process.exit(1); });
" || { rm -f "data/$tmp" "data/$tmp-wal" "data/$tmp-shm"; log "ERREUR : la sauvegarde a échoué (le site tourne-t-il ? docker compose ps)"; exit 1; }

  gzip -9 -c "data/$tmp" > "backups/tournoi-$stamp.db.gz"
  rm -f "data/$tmp" "data/$tmp-wal" "data/$tmp-shm"
  chmod 600 "backups/tournoi-$stamp.db.gz"

  # Ne garder que les $KEEP sauvegardes les plus récentes.
  ls -1t backups/tournoi-*.db.gz 2>/dev/null | tail -n +"$((KEEP + 1))" | xargs -r rm --
  log "Sauvegarde OK : backups/tournoi-$stamp.db.gz ($(du -h "backups/tournoi-$stamp.db.gz" | cut -f1))"
}

case "${1:-}" in
  --install) install_timer ;;
  --uninstall) uninstall_timer ;;
  --status) show_status ;;
  "") run_backup ;;
  *) echo "Option inconnue : $1"; exit 1 ;;
esac
