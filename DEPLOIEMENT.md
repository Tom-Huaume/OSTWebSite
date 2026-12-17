# Déploiement sur Infomaniak

Chaque push sur `main` lance `.github/workflows/deploy.yml` :

1. `npm ci`, puis **vérifications** : typage, lint, tests unitaires, tests e2e, build.
   Une vérification en échec bloque le déploiement. Les pull requests vers `main` passent les
   mêmes vérifications, sans déployer.
2. Envoi SFTP vers `/srv/customer/sites/poc.ouest-structures.com` de `dist/`, `views/`, `data/`, `public/`,
   `package.json`, `package-lock.json`, `launcher.cjs` et `fetch-project-media.mjs` ;
3. écriture de `.deploy-version` (le SHA du commit) en dernier.

Le code source (`src/`, `test/`, Markdown) n'est pas envoyé : le serveur n'en a pas besoin.
`public/` est envoyé sans suppression : un fichier retiré du dépôt reste sur le serveur.

Les images des fiches projet (≈650 Mo) ne sont ni versionnées ni envoyées : au démarrage, le
lanceur télécharge en arrière-plan celles qui manquent dans `medias/` (lignes `[medias]` de la
console). Tant qu'une image manque, l'application redirige vers le WordPress. Prévoir l'espace
disque correspondant sur l'hébergement. Le lanceur lui-même n'est rechargé qu'au redémarrage
du site : après un déploiement qui modifie `launcher.cjs`, **Redémarrer** une fois depuis le
tableau de bord Infomaniak.

Sur le serveur, la commande d'exécution est `node launcher.cjs`. Le lanceur charge `.env` s'il
existe, voit `.deploy-version` changer, lance `npm ci --omit=dev` si `package-lock.json` a changé,
puis redémarre `dist/main.js`. Il relance aussi l'appli si elle plante. (Infomaniak n'a pas d'API
pour redémarrer un site Node.js.)

Le déploiement peut être relancé à la main : onglet **Actions** → *Vérification et déploiement
Infomaniak* → **Run workflow**.

## Secrets GitHub (Settings → Secrets and variables → Actions)

| Secret | Valeur |
| --- | --- |
| `INFOMANIAK_SSH_HOST` | `57-120842.ssh.hosting-ik.com` |
| `INFOMANIAK_SSH_USER` | utilisateur SSH du site |
| `INFOMANIAK_SSH_PASSWORD` | mot de passe SSH |

Variable facultative : `INFOMANIAK_REMOTE_PATH` (si le dossier du site change).

## Réglages Infomaniak (Gérer les paramètres avancés → Node.js)

- Commande d'exécution : `node launcher.cjs`
  (ne jamais remettre `npm start` : `nest start` recompilerait un `src/` obsolète présent sur le
  serveur et écraserait le `dist/` déployé)
- Port d'écoute : `3000`
- Commande de build : décochée (la compilation est faite par GitHub)

## Données de l'administration (`storage/`)

L'administration (`/admin/`) enregistre l'équipe, les photos importées et l'empreinte du mot
de passe dans `storage/` à la racine du site. Ce dossier n'est ni versionné ni envoyé par le
déploiement : **le sauvegarder** (FileZilla) avant toute opération manuelle sur le serveur.
Le premier accès à `/admin/` propose de définir le mot de passe : un code est envoyé à
`ADMIN_EMAIL`, ce qui suppose `SMTP_USER` / `SMTP_PASSWORD` renseignés.

## Variables de l'application sur le serveur

Déposer (SFTP) un fichier `.env` dans le dossier du site, jamais versionné :

```
SMTP_USER=adresse-de-la-boite@ouest-structures.com
SMTP_PASSWORD=mot-de-passe-de-la-boite
CONTENT_API_TOKEN=jeton-secret-de-64-caracteres
```

`CONTENT_API_TOKEN` ouvre l'API de l'application de bureau OST Website Content Manager ; la même
valeur va dans son `appsettings.Local.json` (`Website:ApiToken`). Plus simple : le super admin
peut générer une clé dans l'administration (Administrateurs › « Clé de l'application de bureau ») et
la coller dans l'application (Réglages › « Clé API du site ») ; elle remplace alors
`CONTENT_API_TOKEN`. Générer la valeur de la variable (Windows PowerShell 5.1 ou PowerShell 7) :

```powershell
$bytes = New-Object byte[] 32
[System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
-join ($bytes | ForEach-Object { $_.ToString('x2') })
```

Sans `SMTP_USER` / `SMTP_PASSWORD`, la page Contact s'affiche mais l'envoi répond qu'il est
indisponible et invite à écrire à contact@ouest-structures.com. Un `SMTP_USER` sans mot de passe
(ou l'inverse) empêche l'application de démarrer : l'erreur est visible dans la console du site.

Puis **Redémarrer** depuis le tableau de bord. Les variables possibles sont décrites dans
`README.md` (section Configuration).

Prérequis externes :

- **Cartes** : aucune clé ni compte (MapLibre + OpenFreeMap, voir `docs/ARCHITECTURE.md`, D6).
  Une ligne `GOOGLE_MAPS_API_KEY` restée dans un ancien `.env` est simplement ignorée.
- **Adobe Fonts** : le kit `rpo1yyp` doit autoriser le domaine `poc.ouest-structures.com`
  (fonts.adobe.com → Mes projets web), sinon la police de repli s'affiche.
