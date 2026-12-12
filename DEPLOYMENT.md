# Mise en ligne sur le VPS Hostinger

Le site tourne dans Docker, à côté du site déjà présent sur le VPS. Il écoute seulement en local (`127.0.0.1:3010`). Le serveur web déjà installé (nginx, Apache ou Caddy) lui envoie le trafic du nouveau domaine, en HTTPS.

Aucun service externe n'est nécessaire : la base est un fichier SQLite dans `data/`.

## 1. Avant de commencer : le DNS

Dans hPanel → **Domaines** → ton domaine `.tech` gratuit → **DNS / Nameservers** :

| Type | Nom | Valeur |
|---|---|---|
| A | `@` | IP du VPS (hPanel → VPS → Aperçu) |
| A | `www` (optionnel) | IP du VPS |

Attends que `ping ton-domaine.tech` réponde avec l'IP du VPS (de quelques minutes à quelques heures). Le certificat HTTPS ne peut pas être créé avant.

## 2. Installation en une commande (recommandé)

Ouvre un terminal sur le VPS, soit avec le **terminal du navigateur** dans hPanel → VPS, soit avec `ssh root@IP_DU_VPS`. Lance ensuite :

```bash
curl -fsSL https://raw.githubusercontent.com/joycewetu0805/tournoi-echecs/main/deploy/install.sh \
  | bash -s -- --domain ton-domaine.tech --admin ton-email@example.com
```

Le script ([deploy/install.sh](deploy/install.sh)) :
1. installe Docker s'il est absent ;
2. télécharge le code dans `/opt/tournoi-echecs` (ou le met à jour) ;
3. crée `.env` avec un `CRON_SECRET` aléatoire. Un `.env` existant n'est jamais écrasé ;
4. construit et démarre l'application et le service de synchronisation des résultats ;
5. détecte le serveur web en place (nginx, Apache ou Caddy) et lui **ajoute** un site pour ton domaine, sans toucher aux autres sites. S'il n'y en a aucun, il installe nginx. Il obtient ensuite le certificat HTTPS avec certbot (Caddy le fait tout seul).

Tu peux le relancer à tout moment : c'est aussi la commande de mise à jour.

> Le code est publié sur la branche `main`. Pour tester une autre branche : `--branch nom-de-branche`.

## 3. Premier lancement

1. Ouvre `https://ton-domaine.tech` et crée ton compte **avec l'email passé à `--admin`** : il devient administrateur. Les emails autorisés sont dans `ADMIN_EMAILS` (fichier `.env`). Ils doivent y être **avant** la création du compte.
2. Dans **Profil**, ajoute ton pseudo chess.com et/ou Lichess. Le site vérifie qu'il existe.
3. Dans **Admin**, crée un tournoi : nom, plateforme, format (suisse ou toutes-rondes), cadence, date de début. La date est saisie dans ton fuseau horaire, et chaque joueur la voit dans le sien.
4. Envoie le lien du site à tes amis. Ils créent un compte, renseignent leur pseudo et s'inscrivent au tournoi.
5. Le jour J : **Démarrer** crée la ronde 1. Une fois tous les résultats arrivés, **Ronde suivante**.

Pour réserver l'inscription à tes amis, mets un code dans `REGISTRATION_CODE` (fichier `.env`) puis lance `docker compose up -d`. Le code sera demandé à l'inscription.

## 4. Installation manuelle (si tu préfères)

```bash
curl -fsSL https://get.docker.com | sh
git clone https://github.com/joycewetu0805/tournoi-echecs.git /opt/tournoi-echecs
cd /opt/tournoi-echecs
cp .env.example .env
nano .env                         # DOMAIN, ADMIN_EMAILS, CRON_SECRET=$(openssl rand -hex 32), DATA_DIR=/data
mkdir -p data && chown 1000:1000 data
docker compose up -d --build
curl -I http://127.0.0.1:3010     # doit repondre 200
```

Ensuite, branche le domaine sur le serveur web existant :
- **nginx** : copie [deploy/nginx-tournoi.conf](deploy/nginx-tournoi.conf) dans `/etc/nginx/sites-available/`, remplace le domaine, active-le avec `ln -s`, puis `nginx -t && systemctl reload nginx` et `certbot --nginx -d ton-domaine.tech`.
- **Caddy** : ajoute le bloc de [deploy/Caddyfile](deploy/Caddyfile) au Caddyfile existant, puis `systemctl reload caddy`.

## 5. Au quotidien

| Action | Commande (dans `/opt/tournoi-echecs`) |
|---|---|
| Mettre à jour | relancer la commande d'installation, ou `git pull && docker compose up -d --build` |
| Voir les logs | `docker compose logs -f app` |
| Logs de synchronisation | `docker compose logs -f cron` |
| Redémarrer | `docker compose restart` |
| Sauvegarder la base | `sudo bash deploy/backup.sh` (copie vérifiée et compressée dans `backups/`, garde les 30 dernières) |

Sauvegarde automatique chaque nuit, vers 3 h 30 (heure du serveur) :

```bash
cd /opt/tournoi-echecs && sudo bash deploy/backup.sh --install
```

- État et liste des sauvegardes : `sudo bash deploy/backup.sh --status`. Désactiver : `--uninstall`.
- Restaurer :
  ```bash
  cd /opt/tournoi-echecs && docker compose stop app
  gunzip -c backups/tournoi-AAAAMMJJ-HHMMSS.db.gz > data/tournoi.db && rm -f data/tournoi.db-wal data/tournoi.db-shm
  docker compose start app
  ```
- Les sauvegardes restent sur le VPS. Pour te protéger aussi d'une perte du serveur, récupère-en une copie de temps en temps (`scp root@IP:/opt/tournoi-echecs/backups/*.gz .`).

## 5 bis. Emails de notification (optionnel)

Le site peut envoyer des emails aux joueurs :
- bienvenue à l'inscription ;
- à chaque nouvelle ronde, le nom de l'adversaire, son pseudo chess.com et son Elo ;
- le résultat de chaque partie dès qu'il est enregistré ;
- le classement final.

Ils sont désactivés tant que `SMTP_HOST` est vide. Pour les activer :

1. Crée un compte gratuit chez un fournisseur d'envoi, par exemple **Brevo** (300 emails par jour). Hostinger Mail ou Resend conviennent aussi.
2. Chez ce fournisseur, ajoute ton domaine (ex. `exemple.tech`). Il te donne des enregistrements DNS (SPF, DKIM, parfois DMARC) : ajoute-les dans hPanel → Domaines → DNS. Sans eux, les emails finissent en spam.
3. Sur le VPS, complète `/opt/tournoi-echecs/.env` :
   ```
   SMTP_HOST=smtp-relay.brevo.com
   SMTP_PORT=587
   SMTP_USER=<identifiant SMTP fourni>
   SMTP_PASS=<clé SMTP fournie>
   MAIL_FROM=Tournoi Chess <tournoi@exemple.tech>
   ```
4. Relance : `cd /opt/tournoi-echecs && docker compose up -d`.

## 6. Dépannage

- **certbot échoue** : le DNS ne pointe pas encore vers le VPS (`dig +short ton-domaine.tech`), ou le port 80 est fermé dans le pare-feu hPanel ou `ufw`.
- **502 Bad Gateway** : l'application ne tourne pas. Vérifie avec `docker compose ps` et `docker compose logs app`.
- **`SQLITE_CANTOPEN` / permission denied** : `chown 1000:1000 data`.
- **Les résultats n'arrivent pas** : `docker compose logs cron` doit afficher `{"ok":true,...}` toutes les 3 minutes. Sinon, vérifie `CRON_SECRET` dans `.env`. Le bouton « Vérifier le résultat » force la vérification d'un match.

## 7. Limites à connaître

- **chess.com** : son API publique est **en lecture seule**. Le site ne peut pas créer la partie : les deux joueurs se défient eux-mêmes sur chess.com (le lien vers le profil de l'adversaire est donné). Le résultat est récupéré automatiquement quelques minutes après la fin, à partir des archives publiques. Seules les parties d'échecs standard jouées entre les deux pseudos après le début de la ronde comptent.
- **Lichess** : le site **crée la partie automatiquement** (un défi réservé aux deux joueurs). Chacun n'a plus qu'à cliquer sur le lien, et le résultat remonte tout seul. Si le défi a expiré, l'admin peut en recréer un.
- **Chine** : chess.com y est bloqué. L'accès à Lichess y est incertain. Les joueurs en Chine auront probablement besoin d'un VPN, à tester avec eux avant le tournoi. Le site lui-même n'utilise aucun service tiers, il est donc joignable tant que le VPS l'est.
- En cas de souci (partie jouée ailleurs, déconnexion…), l'admin peut toujours saisir ou corriger un résultat à la main. L'ELO est recalculé.

## Mise à jour automatique (optionnel)

Une fois le site installé, une seule commande suffit pour que le serveur se mette à jour tout seul
dès qu'un nouveau commit arrive sur la branche suivie :

```bash
cd /opt/tournoi-echecs && git pull && sudo bash deploy/autodeploy.sh --install
```

- Toutes les 5 minutes, un minuteur systemd (`tournoi-autodeploy.timer`) compare le code local à GitHub.
  S'il y a du nouveau, il fait `docker compose up -d --build`. Sinon, il ne fait rien.
- Si la reconstruction échoue, il revient à la version précédente et ne retente pas ce commit.
- `.env` et la base SQLite ne sont jamais touchés.
- Journal : `sudo bash deploy/autodeploy.sh --status` (ou `/var/log/tournoi-autodeploy.log`).
- Désactiver : `sudo bash deploy/autodeploy.sh --uninstall`.

Attention : tout ce qui est poussé sur la branche part en ligne sans validation manuelle.
