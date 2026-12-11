# Tournoi d'échecs entre amis

Site pour organiser un tournoi d'échecs en ligne entre amis, où qu'ils soient. Chacun crée son compte, relie son pseudo **chess.com** ou **Lichess**, et s'inscrit. Le site fait les appariements (suisse ou toutes-rondes), récupère les résultats automatiquement, et tient le classement et l'ELO interne.

- Next.js 15 (App Router) + SQLite (`better-sqlite3`) : aucun service externe
- Comptes email + mot de passe (scrypt, sessions en cookie httpOnly)
- Lichess : création automatique des parties ; chess.com : récupération automatique des résultats
- Horaires affichés dans le fuseau de chaque joueur

## Développement

```bash
npm install
cp .env.example .env.local     # mets ton email dans ADMIN_EMAILS
npm run dev                    # http://localhost:3000
npm test                       # tests des appariements, classement, ELO, lecture des parties
```

La base est créée automatiquement dans `data/tournoi.db`.

## Mise en ligne

Voir [DEPLOYMENT.md](DEPLOYMENT.md) : une commande sur le VPS (Docker + reverse proxy + HTTPS).

## Structure

- `app/` : pages et routes API
- `lib/` : base de données, auth, appariements (`pairing.ts`), classement, ELO, liaison chess.com / Lichess (`chess.ts`), logique de tournoi (`tournament.ts`)
- `deploy/` : script d'installation, configs nginx/Caddy, sauvegarde
- `tests/` : tests unitaires (`node:test`)
