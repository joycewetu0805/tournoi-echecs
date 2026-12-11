#!/usr/bin/env bash
# Installation / mise a jour du site du tournoi sur un VPS Ubuntu (a lancer en root).
#
#   curl -fsSL https://raw.githubusercontent.com/joycewetu0805/tournoi-echecs/main/deploy/install.sh \
#     | bash -s -- --domain mon-domaine.tech --admin moi@example.com
#
# Le script peut etre relance sans risque : il ne recree pas .env et ne touche pas aux autres sites.
set -euo pipefail

REPO_URL="https://github.com/joycewetu0805/tournoi-echecs.git"
BRANCH="main"
APP_DIR="/opt/tournoi-echecs"
APP_PORT="3010"
DOMAIN=""
ADMIN_EMAIL=""

usage() {
  echo "Usage : install.sh --domain <domaine> --admin <email> [--branch <branche>] [--dir <dossier>]"
  exit 1
}

while [ $# -gt 0 ]; do
  case "$1" in
    --domain) DOMAIN="${2:-}"; shift 2 ;;
    --admin) ADMIN_EMAIL="${2:-}"; shift 2 ;;
    --branch) BRANCH="${2:-}"; shift 2 ;;
    --dir) APP_DIR="${2:-}"; shift 2 ;;
    -h|--help) usage ;;
    *) echo "Option inconnue : $1"; usage ;;
  esac
done

[ -n "$DOMAIN" ] && [ -n "$ADMIN_EMAIL" ] || usage
[ "$(id -u)" -eq 0 ] || { echo "Lance ce script en root (sudo -i)."; exit 1; }
if ! [[ "$DOMAIN" =~ ^[A-Za-z0-9.-]+\.[A-Za-z]{2,}$ ]]; then echo "Domaine invalide : $DOMAIN"; exit 1; fi

log() { printf '\n\033[1;33m==> %s\033[0m\n' "$*"; }

export DEBIAN_FRONTEND=noninteractive

# ---------- 1. Docker ----------
if ! command -v docker >/dev/null 2>&1; then
  log "Installation de Docker"
  curl -fsSL https://get.docker.com | sh
fi
systemctl enable --now docker >/dev/null 2>&1 || true
docker compose version >/dev/null 2>&1 || { apt-get update -q && apt-get install -y -q docker-compose-plugin; }
command -v git >/dev/null 2>&1 || { apt-get update -q && apt-get install -y -q git; }

# ---------- 2. Code ----------
if [ -d "$APP_DIR/.git" ]; then
  log "Mise a jour du code ($BRANCH)"
  git -C "$APP_DIR" fetch --depth 1 origin "$BRANCH"
  git -C "$APP_DIR" checkout -q -B "$BRANCH" FETCH_HEAD
else
  log "Telechargement du code dans $APP_DIR"
  git clone --depth 1 --branch "$BRANCH" "$REPO_URL" "$APP_DIR"
fi
cd "$APP_DIR"

# ---------- 3. Configuration ----------
if [ ! -f .env ]; then
  log "Creation de .env"
  umask 077
  cat > .env <<EOF
DOMAIN=$DOMAIN
ADMIN_EMAILS=$ADMIN_EMAIL
CRON_SECRET=$(openssl rand -hex 32)
DATA_DIR=/data
REGISTRATION_CODE=
LICHESS_TOKEN=
EOF
  umask 022
else
  echo ".env existe deja : conserve tel quel."
fi
mkdir -p data
chown 1000:1000 data   # utilisateur "node" du conteneur

# ---------- 4. Application ----------
log "Construction et demarrage (quelques minutes la premiere fois)"
docker compose up -d --build

for _ in $(seq 1 30); do
  curl -fsS -o /dev/null "http://127.0.0.1:$APP_PORT" && break
  sleep 2
done
curl -fsS -o /dev/null "http://127.0.0.1:$APP_PORT" || { echo "L'application ne repond pas. Voir : docker compose logs app"; exit 1; }
echo "Application OK sur 127.0.0.1:$APP_PORT"

# ---------- 5. Reverse proxy + HTTPS ----------
install_certbot() {
  apt-get update -q
  apt-get install -y -q certbot "$@"
}

port80_owner() {
  ss -ltnpH 'sport = :80' 2>/dev/null | head -n1
}

setup_nginx() {
  log "Configuration nginx pour $DOMAIN"
  local conf=/etc/nginx/sites-available/tournoi-echecs
  if [ ! -f "$conf" ]; then
    cat > "$conf" <<EOF
server {
    listen 80;
    listen [::]:80;
    server_name $DOMAIN www.$DOMAIN;
    client_max_body_size 1m;

    location / {
        proxy_pass http://127.0.0.1:$APP_PORT;
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$remote_addr;
        proxy_set_header X-Forwarded-Proto \$scheme;
    }
}
EOF
  fi
  ln -sf "$conf" /etc/nginx/sites-enabled/tournoi-echecs
  nginx -t
  systemctl reload nginx
  if ! dpkg -s python3-certbot-nginx >/dev/null 2>&1; then install_certbot python3-certbot-nginx; fi
  certbot --nginx -d "$DOMAIN" -d "www.$DOMAIN" --non-interactive --agree-tos -m "$ADMIN_EMAIL" --redirect --keep-until-expiring
}

setup_apache() {
  log "Configuration Apache pour $DOMAIN"
  a2enmod -q proxy proxy_http headers >/dev/null
  local conf=/etc/apache2/sites-available/tournoi-echecs.conf
  if [ ! -f "$conf" ]; then
    cat > "$conf" <<EOF
<VirtualHost *:80>
    ServerName $DOMAIN
    ServerAlias www.$DOMAIN
    ProxyPreserveHost On
    ProxyPass / http://127.0.0.1:$APP_PORT/
    ProxyPassReverse / http://127.0.0.1:$APP_PORT/
    RequestHeader set X-Forwarded-Proto "http"
</VirtualHost>
EOF
  fi
  a2ensite -q tournoi-echecs >/dev/null
  apache2ctl configtest
  systemctl reload apache2
  if ! dpkg -s python3-certbot-apache >/dev/null 2>&1; then install_certbot python3-certbot-apache; fi
  certbot --apache -d "$DOMAIN" -d "www.$DOMAIN" --non-interactive --agree-tos -m "$ADMIN_EMAIL" --redirect --keep-until-expiring
}

setup_caddy() {
  log "Configuration Caddy pour $DOMAIN"
  local file=/etc/caddy/Caddyfile
  if ! grep -q "# tournoi-echecs" "$file"; then
    cp "$file" "$file.bak.$(date +%s)"
    cat >> "$file" <<EOF

# tournoi-echecs
$DOMAIN, www.$DOMAIN {
    encode gzip
    reverse_proxy 127.0.0.1:$APP_PORT {
        header_up X-Forwarded-For {remote_host}
    }
}
EOF
  fi
  caddy validate --config "$file" --adapter caddyfile
  systemctl reload caddy
}

if systemctl is-active --quiet nginx; then
  setup_nginx
elif systemctl is-active --quiet apache2; then
  setup_apache
elif systemctl is-active --quiet caddy; then
  setup_caddy
elif [ -z "$(port80_owner)" ]; then
  log "Aucun serveur web sur le port 80 : installation de nginx"
  apt-get update -q && apt-get install -y -q nginx
  systemctl enable --now nginx
  setup_nginx
else
  echo
  echo "Le port 80 est utilise par un programme que ce script ne sait pas configurer :"
  port80_owner
  echo "Configure-le pour rediriger $DOMAIN vers http://127.0.0.1:$APP_PORT (voir deploy/ dans le depot)."
  exit 2
fi

log "Termine"
echo "Site en ligne : https://$DOMAIN"
echo "Cree ton compte avec $ADMIN_EMAIL : il sera administrateur."
