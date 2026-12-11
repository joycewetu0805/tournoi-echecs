#!/usr/bin/env bash
# Mise à jour automatique du site depuis GitHub.
#
#   sudo bash deploy/autodeploy.sh --install     # active la vérification toutes les 5 minutes
#   sudo bash deploy/autodeploy.sh               # une vérification tout de suite
#   sudo bash deploy/autodeploy.sh --status      # état du minuteur et dernières lignes du journal
#   sudo bash deploy/autodeploy.sh --uninstall   # désactive la mise à jour automatique
#
# À chaque passage : récupère la branche suivie par /opt/tournoi-echecs. S'il y a un
# nouveau commit, met le code à jour et reconstruit les conteneurs (docker compose
# up -d --build). Sinon, ne fait rien. Le fichier .env et la base SQLite (volume
# Docker) ne sont jamais touchés.
set -euo pipefail

APP_DIR="${APP_DIR:-/opt/tournoi-echecs}"
UNIT="tournoi-autodeploy"
LOG_FILE="/var/log/${UNIT}.log"
LOCK_FILE="${LOCK_FILE:-/run/${UNIT}.lock}"
FAILED_FILE="${FAILED_FILE:-/var/lib/${UNIT}.failed}"  # dernier commit dont la construction a échoué

log() { echo "[$(date '+%Y-%m-%d %H:%M:%S')] $*"; }

install_timer() {
  [ "$(id -u)" -eq 0 ] || { echo "Lance cette commande avec sudo (ou en root)."; exit 1; }
  [ -d "$APP_DIR/.git" ] || { echo "Dépôt introuvable dans $APP_DIR."; exit 1; }
  local script="$APP_DIR/deploy/autodeploy.sh"

  cat > "/etc/systemd/system/${UNIT}.service" <<EOF
[Unit]
Description=Tournoi Chess - mise a jour automatique depuis GitHub
After=network-online.target docker.service
Wants=network-online.target

[Service]
Type=oneshot
Environment=APP_DIR=${APP_DIR}
ExecStart=/usr/bin/env bash ${script}
StandardOutput=append:${LOG_FILE}
StandardError=append:${LOG_FILE}
EOF

  cat > "/etc/systemd/system/${UNIT}.timer" <<EOF
[Unit]
Description=Tournoi Chess - verification des mises a jour toutes les 5 minutes

[Timer]
OnBootSec=2min
OnUnitActiveSec=5min
RandomizedDelaySec=30s
Persistent=true

[Install]
WantedBy=timers.target
EOF

  # Rotation du journal pour qu'il ne grossisse pas indéfiniment.
  cat > "/etc/logrotate.d/${UNIT}" <<EOF
${LOG_FILE} {
  weekly
  rotate 4
  compress
  missingok
  notifempty
}
EOF

  systemctl daemon-reload
  systemctl enable --now "${UNIT}.timer"
  echo "Mise à jour automatique activée : vérification toutes les 5 minutes."
  echo "Journal : ${LOG_FILE}"
  systemctl list-timers "${UNIT}.timer" --no-pager || true
}

uninstall_timer() {
  systemctl disable --now "${UNIT}.timer" 2>/dev/null || true
  rm -f "$FAILED_FILE" "/etc/systemd/system/${UNIT}.service" "/etc/systemd/system/${UNIT}.timer" "/etc/logrotate.d/${UNIT}"
  systemctl daemon-reload
  echo "Mise à jour automatique désactivée."
}

show_status() {
  systemctl list-timers "${UNIT}.timer" --no-pager || true
  echo
  tail -n 20 "$LOG_FILE" 2>/dev/null || echo "Pas encore de journal."
}

run_once() {
  cd "$APP_DIR"
  # Un seul passage à la fois (une reconstruction peut durer plusieurs minutes).
  exec 9>"$LOCK_FILE"
  flock -n 9 || { log "Une mise à jour est déjà en cours, on passe."; exit 0; }

  local branch
  branch="$(git rev-parse --abbrev-ref HEAD)"
  git fetch --quiet --depth 1 origin "$branch"

  local current remote
  current="$(git rev-parse HEAD)"
  remote="$(git rev-parse FETCH_HEAD)"
  [ "$current" = "$remote" ] && exit 0  # rien de nouveau : silencieux
  # Commit déjà tenté et cassé : on attend le suivant au lieu de reconstruire en boucle.
  [ "$(cat "$FAILED_FILE" 2>/dev/null)" = "$remote" ] && exit 0

  log "Nouveau code sur $branch : ${current:0:7} -> ${remote:0:7}"
  git checkout --quiet -B "$branch" FETCH_HEAD

  if docker compose up -d --build --remove-orphans; then
    docker image prune -f >/dev/null 2>&1 || true
    rm -f "$FAILED_FILE"
    log "Site mis à jour (${remote:0:7})."
  else
    log "ERREUR : la reconstruction a échoué, retour à ${current:0:7}. Ce commit ne sera pas retenté."
    echo "$remote" > "$FAILED_FILE"
    git checkout --quiet -B "$branch" "$current"
    docker compose up -d --build --remove-orphans || log "ERREUR : le retour en arrière a aussi échoué."
    exit 1
  fi
}

case "${1:-}" in
  --install) install_timer ;;
  --uninstall) uninstall_timer ;;
  --status) show_status ;;
  "") run_once ;;
  *) echo "Option inconnue : $1"; exit 1 ;;
esac
