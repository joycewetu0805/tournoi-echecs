# Audit du projet tournoi-echecs (11/12/2026)

## Suivi (11/12/2026) : ce qui a été corrigé

Le projet a été refondu pour un tournoi en ligne entre amis, auto-hébergé sur le VPS :

- **Supabase retiré** : base SQLite locale et authentification maison (scrypt + sessions httpOnly). Les points S1 à S4 ne s'appliquent plus au code. **Mais la clé `service_role` publiée reste dans l'historique git** : il faut révoquer les clés ou supprimer le projet Supabase.
- **Dépendances** : Next.js 15.5.29 + React 19, `npm audit` : 0 vulnérabilité (S5).
- **Inscription gratuite** : le module M-Pesa, paiements et finances a été supprimé.
- **chess.com / Lichess** : pseudo vérifié à l'enregistrement ; parties Lichess créées automatiquement ; résultats des deux plateformes récupérés automatiquement (cron toutes les 3 min + bouton joueur) ; correction manuelle possible par l'admin, avec recalcul de l'ELO.
- **Fuseaux horaires** : dates stockées en UTC, affichées dans le fuseau de chaque joueur. Le calendrier hebdomadaire figé a été supprimé.
- **Emails masqués** dans le classement (S6).
- **Rate limit par IP** et par action (S7). **Secret cron** uniquement dans un en-tête, comparé en temps constant (S8).
- **Validation zod** de toutes les entrées, messages d'erreur internes masqués. **CSRF** : JSON obligatoire sur les routes d'écriture + cookies `SameSite=Lax` (S9).
- **Logique** : appariement suisse sans revanche (backtracking) avec un seul bye par joueur, toutes-rondes (méthode Berger), classement calculé depuis les matchs avec départage Buchholz, ELO transactionnel.
- **Déploiement** : Docker + script d'installation pour le VPS (`deploy/install.sh`), voir `DEPLOYMENT.md`.
- **Tests** : `npm test` (appariements, classement, ELO, lecture des parties chess.com/Lichess).

Le rapport d'origine suit, inchangé.

---

Objectif visé : un tournoi d'échecs en ligne entre amis (Canada, États-Unis, Chine), hébergé sur un VPS, où chaque joueur relie son compte d'échecs en ligne et s'inscrit sur le site.

Verdict court : la base (Next.js 14 + Supabase, logique de poules/swiss/ELO) est récupérable, mais le site **n'est pas utilisable en l'état** et **ne doit pas être mis en ligne tel quel** à cause de deux failles de sécurité critiques. Le front est presque entièrement une maquette statique, et le projet a été pensé pour un tournoi universitaire payant en présentiel (M-Pesa, salle, pause déjeuner), pas pour un tournoi en ligne entre amis.

---

## 1. Sécurité (à traiter avant tout déploiement)

| # | Gravité | Problème | Où |
|---|---|---|---|
| S1 | **Critique** | La clé `SUPABASE_SERVICE_ROLE_KEY` réelle est commitée dans `.env.example`, et le dépôt GitHub est **public**. Cette clé contourne toutes les règles RLS : n'importe qui peut lire, modifier ou supprimer toute la base. Elle reste dans l'historique git même si on retire le fichier. | `.env.example:3`, commits `d5d2675` et `2e40986` |
| S2 | **Critique** | La policy `Users update own profile` laisse un utilisateur modifier **toutes** les colonnes de sa ligne, y compris `role`, `elo`, `banned_until`. Un joueur peut se passer admin avec la clé anon publique : `update users set role='admin' where id = auth.uid()`. | `db/policies.sql:19-20` |
| S3 | Haute | Les policies « Admin… » sur `users` font un `select` sur `users` depuis une policy de `users` : Postgres renvoie `infinite recursion detected in policy for relation "users"`. Toutes les requêtes côté client sur `users` (et le middleware) échoueront. Il faut une fonction `security definer` `is_admin()`. | `db/policies.sql:16-17` et toutes les policies admin |
| S4 | Haute | La table `api_rate_limits` n'a pas de RLS : n'importe qui peut la lire ou la vider via l'API REST Supabase. | `db/schema.sql:146`, absente de `policies.sql` |
| S5 | Haute | Next.js 14.2.5 a des vulnérabilités critiques connues (dont le contournement du middleware via l'en-tête `x-middleware-subrequest`). `npm audit` : 6 vulnérabilités (1 critique, 5 hautes : next, zod, nanoid, postcss, source-map-js). | `package.json` |
| S6 | Moyenne | Le classement public affiche l'**email** de tous les joueurs (page et API). | `app/leaderboard/page.tsx`, `app/api/leaderboard/route.ts` |
| S7 | Moyenne | Le rate limit utilise une clé globale (`'registration'`, `'admin-score'`…) au lieu d'une clé par utilisateur/IP : 30 requêtes/minute pour **tout le site**. Un seul visiteur peut bloquer les inscriptions de tout le monde. | `lib/rateLimit.ts`, toutes les routes |
| S8 | Moyenne | Le secret cron est accepté dans l'URL (`?secret=`), donc il finit dans les logs du reverse proxy. | `app/api/admin/tournaments/create/route.ts:12` |
| S9 | Basse | Aucune validation des corps de requête (zod est installé mais jamais utilisé) ; les messages d'erreur internes sont renvoyés tels quels au client. | toutes les routes `app/api` |

**Actions immédiates pour S1 :**
1. Dans Supabase → Project Settings → API : régénérer le JWT secret (cela invalide les clés anon et service_role exposées).
2. Remplacer les valeurs dans `.env.example` par des valeurs vides.
3. Option : passer le dépôt en privé, ou réécrire l'historique. La rotation reste obligatoire dans tous les cas.

---

## 2. Fonctionnel : ce qui marche, ce qui est factice

**Il n'y a aucun moyen de se connecter ou de créer un compte.** Aucune page de login/signup, aucun appel `supabase.auth.signUp/signIn`. Le middleware redirige vers `/register`, qui n'authentifie pas non plus.

| Page | État |
|---|---|
| `/` | Statique, OK |
| `/register` | Formulaire **factice** : pas de `onSubmit`, pas d'appel à `/api/registrations`, les champs n'ont pas de `name` |
| `/dashboard` | Données **codées en dur** (ELO 1284, « Pool C », « Lina K. »…). Seul `StatsPanel` appelle une vraie API |
| `/tournament` | Bracket **codé en dur** (`sampleBracket`), n'appelle pas `/api/bracket` |
| `/leaderboard` | Réel (lit la base) |
| `/admin` | Maquette : boutons sans action, paiements et finances fictifs |
| `/admin/tournaments` | Réel (formulaire relié à l'API) |

Le backend (routes `app/api/*` et `lib/*`) est la partie la plus avancée : tirage, swiss, poules, ELO, avancement des rounds, audit.

**Bugs relevés dans la logique :**
- `lib/time.ts` : tous les horaires (inscriptions lundi → vendredi 22h, tournoi samedi 11h) sont calculés dans le **fuseau du serveur**. Avec des joueurs au Canada, aux États-Unis et en Chine, c'est faux pour tout le monde sauf le serveur. Il faut stocker en UTC et afficher dans le fuseau de chaque joueur.
- `/api/registrations` refuse toute inscription hors de la fenêtre hebdomadaire fixe, même si un tournoi existe à une autre date : les dates du tournoi en base ne sont pas utilisées.
- `/api/admin/score` : un score peut être réécrit tant que le match n'est pas verrouillé, mais l'ELO n'est appliqué qu'une fois (`elo_applied`). Corriger un résultat erroné laisse donc un ELO faux.
- `/api/admin/score` : l'ELO et le compteur de matchs sont mis à jour en plusieurs requêtes séparées, sans transaction (risque d'état incohérent si une requête échoue).
- `/api/admin/advance` : en phase finale, les égalités (`draw`) ne sont pas gérées, `winner_id` est null et le joueur disparaît du tableau.
- `lib/swiss.ts` : appariement glouton. Quand les adversaires restants se sont déjà rencontrés, un joueur reçoit un « bye » alors qu'un autre appariement était possible. Pas de règle « un seul bye par joueur ».
- `/api/bracket` : `tournament_id` n'est pas vérifié (null accepté), et le bracket est figé à 8 joueurs.
- `/api/admin/finance/export` : en décembre, `month + 1` donne `2026-13-01`, date invalide.
- `/api/admin/registrations/validate` recalcule le montant attendu avec une règle (`>= 4 && podium == 0`) qui n'est pas la même que celle de l'inscription (`isCashbackEligible`).
- `lib/notifications.ts` : `sendEmail` ne fait rien, même avec SMTP configuré.

**Qualité :**
- Le build et `tsc` passent.
- Aucun test automatisé (le `TESTING.md` est une checklist manuelle).
- `@types/react` en v19 alors que React est en v18.
- `DEPLOYMENT.md` contient des chemins locaux (`/Users/hello/Downloads/...`) et cible Vercel, pas un VPS.
- Le dossier `PROMPT/` (prompts de génération) est versionné, à retirer ou à ignorer.

---

## 3. Écart avec le nouvel objectif (tournoi en ligne entre amis)

| Existant | Besoin réel |
|---|---|
| Paiement M-Pesa 10 USD + validation admin, finances, prize pool 70/30 | Gratuit entre amis → **supprimer** tout le module paiement/finance |
| Inscription par email universitaire | Inscription + **lien vers le compte chess.com ou Lichess** |
| Scores saisis à la main par un admin | Résultats **récupérés automatiquement** depuis la plateforme d'échecs |
| Horaires fixes, heure locale du serveur | Rondes planifiées en UTC, affichées dans le fuseau de chacun |
| Divisions A/B, trophées mensuels, cashback | Superflu pour un petit groupe, à garder pour plus tard |
| Swiss / poules / ELO interne | **À garder** : c'est le cœur utile |

### chess.com ou Lichess ?

- **chess.com** n'a qu'une API publique **en lecture seule**. On peut vérifier qu'un pseudo existe et récupérer les parties terminées (pour remplir les résultats automatiquement), mais **on ne peut pas créer une partie ou un défi** depuis le site. Les joueurs devraient se défier eux-mêmes sur chess.com, puis le site retrouverait la partie. La connexion OAuth chess.com n'est pas ouverte librement aux développeurs.
- **Lichess** est gratuit, open source, et a une API complète : connexion OAuth (le joueur « relie son compte » en un clic), création de défis entre deux joueurs, création de **tournois Swiss** directement sur Lichess, récupération automatique des résultats. C'est ce qui colle le mieux à « à chaque partie, ça se lance automatiquement ».
- **Point d'attention Chine** : chess.com est bloqué en Chine continentale depuis 2019 (vos amis là-bas auraient besoin d'un VPN). L'accès à Lichess y est aussi incertain. C'est à vérifier avec eux avant de choisir. De même, l'accès à Supabase depuis la Chine n'est pas garanti : un Postgres auto-hébergé sur le VPS serait plus sûr.

**Recommandation :** Lichess comme plateforme principale (création de parties et résultats automatiques), avec chess.com en option « saisie du lien de la partie » si certains y tiennent.

---

## 4. Plan proposé

**Étape 0 — Sécurité (obligatoire, ~1 h)**
Rotation des clés Supabase, nettoyage de `.env.example`, correction des policies (S2, S3, S4), mise à jour de Next.js (14.2.x patchée au minimum).

**Étape 1 — Rendre le site utilisable (MVP)**
1. Auth : connexion via Lichess OAuth (ou email + champ pseudo chess.com).
2. Supprimer paiement/finance/M-Pesa ; l'inscription valide directement.
3. Brancher `/register`, `/dashboard`, `/tournament`, `/admin` sur les vraies API.
4. Horaires en UTC + affichage dans le fuseau local du navigateur.
5. Masquer les emails, afficher les pseudos d'échecs.

**Étape 2 — Automatisation des parties**
- Lichess : à chaque ronde, le site crée les défis entre joueurs appariés, puis un job récupère les résultats et met à jour classement et ELO.
- chess.com : le joueur colle le lien de sa partie, le site vérifie le résultat via l'API publique.

**Étape 3 — Déploiement VPS**
Docker Compose (Next.js en mode `standalone` + Postgres, ou Supabase cloud), reverse proxy Caddy ou Nginx avec HTTPS automatique (Let's Encrypt), nom de domaine, cron pour les rondes.
