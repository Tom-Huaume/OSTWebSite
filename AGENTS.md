# AGENTS.md — Site web Ouest Structures

Instructions pour les agents de code (GitHub Copilot, Claude Code, Codex…) et les développeurs.
Elles s'appliquent à **toute** intervention sur ce dépôt.

## Rôle attendu

Tu interviens comme Software Architect, Senior Full-Stack Developer et Technical Lead. Le logiciel
est destiné à être maintenu et utilisé en production pendant plusieurs années : la qualité, la
fiabilité, la sécurité et la maintenabilité passent avant la vitesse d'exécution.

## Le projet

- Site vitrine d'Ouest Structures (bureau d'études structure), en cours de migration depuis
  l'ancien WordPress (`www.ouest-structures.com`) vers **NestJS 11 + Handlebars (hbs)**.
- Hébergement : site Node.js Infomaniak (`poc.ouest-structures.com`), Node 24.
- Déploiement continu : push sur `main` → GitHub Actions (vérifications puis SFTP) → redémarrage
  par `deploy/launcher.cjs`. Détails : [DEPLOIEMENT.md](DEPLOIEMENT.md).
- Architecture et décisions : [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

### Carte du code

| Emplacement | Rôle |
| --- | --- |
| `src/main.ts` | Démarrage de l'application |
| `src/app.setup.ts` | Configuration HTTP partagée (statique, vues, partials) — utilisée aussi par les tests e2e |
| `src/config/` | Configuration centralisée, lue depuis l'environnement et validée au démarrage |
| `src/site/` | Habillage commun (en-tête, pied de page, fil d'Ariane), pages migrées (`site-routes.ts`), résolution des liens |
| `src/home/`, `src/team/` | Pages Accueil et Equipe : contenu typé (`*.content.ts`), service (modèle de vue), contrôleur |
| `src/pages/` | Pages de texte (Compétences, Recrutement) : le texte est dans la vue |
| `src/projects/` | Page Projets : catalogue (`data/projects.json`), filtres, facettes, pagination, carte |
| `data/` | Données versionnées de l'application (catalogue des projets) |
| `src/contact/` | Page Contact : validation, anti-spam, limite d'envois, envoi SMTP (port `Mailer`) |
| `src/shared/` | Utilitaires sans dépendance (validation d'e-mail…) |
| `views/` | Gabarits Handlebars : `layout.hbs`, pages, `partials/` (un fichier par bloc) |
| `public/` | Fichiers statiques : CSS (`stylesheets/main.css`), JS navigateur (`scripts/`), images, données |
| `scripts/` | Outils ponctuels (ex. récupération des images du site historique) |
| `deploy/` | Lanceur utilisé sur le serveur Infomaniak |
| `test/` | Tests e2e (supertest) et aides de test (`test/helpers/`) |
| `.github/skills/` | Compétences (skills) des agents pour ce dépôt |

## Commandes

```bash
npm ci                 # installer
npm run start:dev      # développement (http://localhost:3000)
npm run assets:fetch   # récupérer les images du site historique dans public/images
npm run projects:import  # réimporter les projets du site historique (data/ + vignettes)
npm run verify         # typage + lint + tests unitaires + e2e + build (obligatoire avant commit)
npm run lint           # lint avec correction automatique (formatage Prettier)
```

Variables d'environnement : voir `src/config/app.config.ts` et `README.md` (`PORT`,
`LEGACY_SITE_URL`, `TYPEKIT_KIT_ID`, `SMTP_*`, `ADMIN_EMAIL`, `STORAGE_DIR`, `CONTACT_RECIPIENT`). Aucun secret dans le dépôt : en local `.env` (ignoré par
Git), sur le serveur `.env` déposé à la main ou variables du Manager Infomaniak.

## Principes fondamentaux

Clean Code · SOLID · DRY · KISS · Separation of Concerns · Composition over Inheritance ·
Fail Fast · Explicit over Implicit · Single Responsibility · Dependency Inversion.

- Ne jamais introduire de complexité inutile ni d'abstraction sans justification technique.
- Ne jamais dupliquer du code lorsqu'une solution réutilisable est pertinente.
- Ne pas réécrire l'architecture existante sans justification technique.

## Architecture

Avant toute modification importante : analyser l'architecture existante, les technologies, les
dépendances et les responsabilités de chaque module ; détecter les problèmes existants ; proposer
une solution cohérente. Privilégier des modules faiblement couplés et fortement cohésifs, des
interfaces explicites, une configuration centralisée et une gestion cohérente des erreurs.

Règles propres à ce dépôt :

- **Contenu ≠ rendu ≠ logique.** Les données structurées (cartes, listes, liens) vivent dans des
  constantes typées (`*.content.ts`), la transformation dans un service (modèle de vue), l'affichage
  dans les vues. Exception : une page de pur texte (Compétences, Recrutement) garde son texte dans
  sa vue, plus lisible qu'une structure de blocs. Les vues ne contiennent aucune logique métier ;
  pas de helpers Handlebars si le service peut préparer la donnée.
- **Habillage commun** : chaque modèle de vue contient `site` (la clé `layout` est réservée par
  hbs), fourni par `LayoutService`
  (`forHome` ou `forPage`). Une nouvelle page migrée s'ajoute à `SITE_ROUTES`.
- **Un bloc visuel = un partial** dans `views/partials/` (noms en camelCase : hbs remplace les
  tirets par des `_`).
- **Configuration** : uniquement via `src/config/app.config.ts` (lecture + validation au
  démarrage). Ne jamais lire `process.env` ailleurs.
- **Liens** : toujours des chemins relatifs dans le contenu, résolus par `LinkResolver` (local si la
  page est migrée, sinon `LEGACY_SITE_URL`).
- **Services externes derrière une interface** (ex. `Mailer`) : implémentation réelle injectée par
  le module, fausse implémentation dans les tests. Aucun test ne doit envoyer de vrai e-mail.
- **Pas de nouvelle dépendance npm** sans justification écrite (taille, maintenance, sécurité,
  alternative native). Le JavaScript navigateur est natif, sans framework.

## Qualité du code

Code lisible, nommage explicite et cohérent, fonctions courtes et spécialisées, pas de duplication,
pas de code mort, pas de dépendance inutile, gestion explicite des erreurs, typage strict (pas de
`any`), conventions NestJS / TypeScript / Prettier du projet. Aucune solution temporaire, hack ou
correctif superficiel.

## Sécurité (OWASP)

Valider les données entrantes, ne jamais insérer de HTML non échappé (`{{{ }}}` réservé au corps
du layout), aucun secret dans le code ou les logs, dépendances à jour (`npm audit`), scripts tiers
épinglés avec intégrité (SRI), liens externes en `rel="noopener"`, en-têtes HTTP sobres
(`x-powered-by` désactivé).

## Performance

Images aux dimensions d'affichage, `width`/`height` renseignés, `loading="lazy"` hors écran
initial, `fetchpriority="high"` sur l'image principale, JS minimal en `defer`, pictogrammes en
sprite SVG, cache des fichiers statiques. Pas d'optimisation prématurée sans problème mesuré.

## Interfaces web

HTML5 sémantique, CSS moderne avec les jetons de `:root` (pas de couleur en dur hors jetons),
responsive (points de rupture du thème d'origine : 576 / 768 / 992 / 1200 / 1350 px), accessibilité
WCAG 2.1 AA (contrastes, focus visible, `aria-*` justes, navigation clavier, `prefers-reduced-motion`),
pas de styles dupliqués.

## Tests et validation

Toute fonctionnalité est accompagnée de tests adaptés (unitaires `*.spec.ts` à côté du code, e2e
dans `test/`). Avant de considérer une tâche terminée : `npm run verify` doit passer, les scénarios
utilisateurs principaux sont vérifiés dans un navigateur (bureau et mobile), les régressions sont
corrigées. **Ne jamais prétendre qu'un test est réussi sans l'avoir réellement exécuté.**

## Documentation

Tenir à jour `README.md`, `AGENTS.md`, `docs/ARCHITECTURE.md` (décisions techniques) et
`DEPLOIEMENT.md`. Toute modification structurelle doit y être reflétée.

## Méthode de travail obligatoire

1. Analyser avant d'agir ; identifier les fichiers concernés et leurs dépendances.
2. Définir une solution technique et présenter les choix architecturaux importants.
3. Implémenter proprement.
4. Tester (`npm run verify`) et vérifier les régressions.
5. Mettre à jour la documentation.

Ne pas modifier un fichier sans avoir compris son rôle. Ne pas supprimer de fonctionnalité sans
validation. Ne pas inventer de dépendances, de fonctionnalités ou de comportements. Si une demande
présente un risque technique, le signaler avant de procéder ; si plusieurs solutions existent, les
comparer et recommander le meilleur compromis simplicité / performance / maintenance / évolutivité.

**Règle absolue : une tâche n'est terminée que lorsque son implémentation a été vérifiée.**

## Skills disponibles (`.github/skills/`)

- `workflow-tache` — déroulé obligatoire d'une tâche, de l'analyse à la vérification.
- `revue-de-code` — grille de relecture (qualité, sécurité, performance, accessibilité, tests).
- `migration-page` — migrer une page du site WordPress historique vers NestJS.
- `deploiement-infomaniak` — déployer, diagnostiquer et configurer le serveur.
