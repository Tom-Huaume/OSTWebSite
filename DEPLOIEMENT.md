# Déploiement sur Infomaniak

Chaque push sur `main` lance `.github/workflows/deploy.yml` :

1. `npm ci` puis `npm run build` sur GitHub ;
2. envoi en SFTP vers `/srv/customer/sites/poc.ouest-structures.com` de `dist/`, `views/`, `public/`,
   `package.json`, `package-lock.json` et `launcher.cjs` ;
3. écriture de `.deploy-version` (le SHA du commit) en dernier.

Sur le serveur, la commande de démarrage est `node launcher.cjs`. Le lanceur voit `.deploy-version`
changer, lance `npm ci --omit=dev` si `package-lock.json` a changé, puis redémarre `dist/main.js`.
Il relance aussi l'appli si elle plante. (Infomaniak n'a pas d'API pour redémarrer un site Node.js.)

Le déploiement peut aussi être relancé à la main : onglet **Actions** → *Déploiement Infomaniak* → **Run workflow**.

## Secrets GitHub (Settings → Secrets and variables → Actions)

| Secret | Valeur |
| --- | --- |
| `INFOMANIAK_SSH_HOST` | `57-120842.ssh.hosting-ik.com` |
| `INFOMANIAK_SSH_USER` | utilisateur SSH du site |
| `INFOMANIAK_SSH_PASSWORD` | mot de passe SSH |

Variable facultative : `INFOMANIAK_REMOTE_PATH` (si le dossier du site change).

## Réglages Infomaniak (Gérer les paramètres avancés → Node.js)

- Commande de démarrage : `node launcher.cjs`
- Point d'entrée de l'appli : `dist/main.js` (sinon, variable d'environnement `APP_ENTRY`)
- Commande de construction : facultative, la compilation est faite par GitHub
