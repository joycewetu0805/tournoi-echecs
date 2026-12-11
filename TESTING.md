# Checklist de test manuel

Automatiques : `npm test`.

1. **Compte** : créer un compte, se déconnecter, se reconnecter. Un mauvais mot de passe est refusé. Après 10 essais en 1 minute, le site répond 429.
2. **Admin** : le compte dont l'email est dans `ADMIN_EMAILS` voit le menu Admin. Un autre compte reçoit un 403 sur `/admin` et sur `/api/admin/*`.
3. **Profil** : un pseudo chess.com ou Lichess inexistant est refusé. Un pseudo déjà pris par un autre joueur aussi.
4. **Tournoi** : créer un tournoi (Lichess, suisse, 3 rondes). La date s'affiche dans le fuseau du navigateur.
5. **Inscription** : sans pseudo pour la plateforme, refusée avec un message. Avec pseudo, OK. Désinscription possible avant le début.
6. **Démarrage** : avec 3 joueurs, il y a 1 partie et 1 bye. Sur Lichess, chaque partie a un lien de jeu.
7. **Résultat auto** : jouer la partie, cliquer « Vérifier le résultat » (ou attendre le cron) : le score et l'ELO sont mis à jour.
8. **Résultat manuel** : l'admin saisit 1-0, puis corrige en nulle. L'ELO est recalculé, sans double comptage.
9. **Ronde suivante** : refusée tant qu'un match est sans résultat. À la dernière ronde, le tournoi passe à « terminé ».
10. **Classement** : il affiche les noms, jamais les emails.
11. **Mobile** : les pages restent lisibles en 375 px de large.
