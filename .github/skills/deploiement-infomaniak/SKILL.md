---
name: deploiement-infomaniak
description: Déploiement du site sur l'hébergement Node.js Infomaniak via GitHub Actions et launcher.cjs, configuration du serveur (variables, commande d'exécution) et diagnostic d'un déploiement qui échoue ou d'une modification qui n'apparaît pas.
---

# Déploiement Infomaniak

Référence complète : `DEPLOIEMENT.md`.

## Fonctionnement

1. Push sur `main` → workflow `.github/workflows/deploy.yml` : `npm ci`, typage, lint, tests
   unitaires et e2e, build. Une étape en échec bloque le déploiement. Les pull requests
   exécutent les vérifications sans déployer.
2. Envoi SFTP (lftp) de `dist/`, `views/`, `data/`, `public/`, `package*.json`, `launcher.cjs`, puis
   `.deploy-version` en dernier.
3. Sur le serveur, la commande d'exécution `node launcher.cjs` détecte `.deploy-version`, lance
   `npm ci --omit=dev` si `package-lock.json` a changé, charge `.env` s'il existe et redémarre
   `dist/main.js`.

## Points d'attention

- Le code source (`src/`, `test/`, `*.md`) n'est **pas** envoyé : c'est normal.
- `public/` est envoyé sans suppression : un fichier retiré du dépôt reste sur le serveur.
- `medias/` (images des fiches, hors Git) est rempli sur le serveur par `fetch-project-media.mjs`,
  lancé par le lanceur ; un changement de `launcher.cjs` demande un redémarrage manuel du site.
- Les secrets GitHub : `INFOMANIAK_SSH_HOST`, `INFOMANIAK_SSH_USER`, `INFOMANIAK_SSH_PASSWORD`.
- Variables applicatives du serveur (ex. `SMTP_USER`, `SMTP_PASSWORD`) : fichier `.env` déposé à la main
  dans le dossier du site (jamais versionné), ou préfixe de la commande d'exécution.
- Ne jamais remettre `npm start` (`nest start`) comme commande d'exécution : il recompile un
  `src/` obsolète présent sur le serveur et écrase le `dist/` déployé.

## Diagnostic

| Symptôme | Piste |
| --- | --- |
| Job rouge avant l'envoi | Lire l'étape en échec (typage, lint, tests) et corriger en local avec `npm run verify`. |
| Job vert mais site inchangé | Console du site : lignes `[launcher]` ? Commande d'exécution = `node launcher.cjs` ? `.deploy-version` daté du déploiement ? |
| `ECONNABORTED` / coupure SFTP | Relancer le job (`Run workflow`) ; lftp réessaie déjà 5 fois. |
| Carte absente | Console du navigateur : `[carte des projets]` ; jsDelivr (MapLibre) ou `tiles.openfreemap.org` injoignable ? |
| Police de remplacement | Domaine non autorisé dans le kit Adobe Fonts (`TYPEKIT_KIT_ID`). |
