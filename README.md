# Site web Ouest Structures

Site vitrine d'Ouest Structures, bureau d'études structure (Rennes, Nantes, Paris, Quimper),
en cours de migration depuis le WordPress historique vers **NestJS 11 + Handlebars**.

- Production de test : <https://poc.ouest-structures.com>
- Site historique : <https://www.ouest-structures.com>

Pages migrées : Accueil, Projets, Equipe, Compétences, Recrutement, Contact (liste dans
`src/site/site-routes.ts`). Les autres liens pointent encore vers le site historique.

## Démarrage rapide

Prérequis : Node.js 24 (comme le serveur), npm.

```bash
npm ci
npm run assets:fetch   # une fois : images reprises du site historique
npm run projects:import  # catalogue des projets + vignettes (déjà versionnés)
npm run media:fetch      # facultatif : images des fiches dans medias/ (≈650 Mo, hors Git)
cp .env.example .env   # facultatif : SMTP pour tester l'envoi du formulaire
npm run start:dev      # http://localhost:3000
```

## Commandes

| Commande | Rôle |
| --- | --- |
| `npm run start:dev` | Serveur de développement avec rechargement |
| `npm run build` | Compilation dans `dist/` |
| `npm run typecheck` | Vérification des types |
| `npm run lint` / `lint:check` | ESLint + Prettier (avec / sans correction) |
| `npm test` / `npm run test:e2e` | Tests unitaires / de bout en bout |
| `npm run verify` | Tout ce qui précède, comme la CI |
| `npm run assets:fetch` | Télécharge les images du site historique dans `public/images` |
| `npm run projects:import` | Réimporte les projets du site historique dans `data/projects.json` (+ vignettes) |
| `npm run media:fetch` | Télécharge les images des fiches projet manquantes dans `medias/` (sinon redirigées vers le site historique) |

## Configuration

Toutes les variables sont lues et validées dans `src/config/app.config.ts`.

| Variable | Défaut | Rôle |
| --- | --- | --- |
| `PORT` | `3000` | Port HTTP (fourni par Infomaniak) |
| `LEGACY_SITE_URL` | `https://www.ouest-structures.com/` | Cible des liens vers les pages non migrées |
| `TYPEKIT_KIT_ID` | `rpo1yyp` | Kit Adobe Fonts (police Quasimoda) |
| `SMTP_USER` / `SMTP_PASSWORD` | — | Boîte mail qui envoie les messages du formulaire de contact ; sans elles, l'envoi répond « indisponible » |
| `SMTP_HOST` / `SMTP_PORT` | `mail.infomaniak.com` / `465` | Serveur SMTP (465 = TLS direct, autre port = STARTTLS) |
| `CONTACT_RECIPIENT` | `contact@ouest-structures.com` | Destinataire des messages du formulaire |
| `ADMIN_EMAIL` | `dev@ouest-structures.com` | Reçoit les codes pour définir / changer le mot de passe de `/admin/` |
| `STORAGE_DIR` | `storage` | Données de l'administration (équipe, photos, mot de passe), hors Git |
| `CONTENT_API_TOKEN` | — | Clé de départ de l'API `/api/v1` utilisée par l'application de bureau OST Website Content Manager (32 caractères minimum). Dès que le super admin génère une clé (Administrateurs › « Clé de l'application de bureau »), celle-ci la remplace. Sans clé ni valeur, l'API est désactivée |

En local, `npm run start:dev` ne lit pas `.env` automatiquement : exportez les variables ou
lancez `node --env-file=.env dist/main.js` après un build. Sur le serveur, `launcher.cjs` charge
`.env` s'il est présent.

## Documentation

- [AGENTS.md](AGENTS.md) — règles de développement (humains et agents IA)
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — architecture et décisions techniques
- [DEPLOIEMENT.md](DEPLOIEMENT.md) — déploiement continu sur Infomaniak
