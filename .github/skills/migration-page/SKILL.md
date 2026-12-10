---
name: migration-page
description: Migrer une page du site WordPress historique www.ouest-structures.com vers l'application NestJS (contenu typé, partials Handlebars, styles, images, tests). À utiliser pour reproduire une page existante (projets, équipe, compétences, recrutement, contact, pages légales).
---

# Migrer une page du site historique

Objectif : un rendu identique à l'original, avec un code propre (pas de copie du HTML WordPress).

## 1. Relever l'original

Dans un navigateur sur la page d'origine :

- Structure : sections, titres, textes, liens (chemins relatifs), images (URL d'origine).
- Styles : règles du thème `voy_content/themes/ouest-structures/dist/voyelle.css` utiles à la page
  et valeurs calculées (`getComputedStyle`) des éléments clés, y compris aux points de rupture
  576 / 768 / 992 / 1200 / 1350 px.
- Comportements JavaScript (carrousel, filtres, carte…) et leurs réglages.

## 2. Modéliser le contenu

- Créer `src/<page>/<page>.content.ts` (constantes typées) et `<page>.types.ts`.
- Réutiliser les types communs (`Link`, `Image`…) au lieu de les redéfinir.
- Les liens vers des pages pas encore migrées restent des chemins relatifs, résolus vers
  `LEGACY_SITE_URL` par le service.

## 3. Service, contrôleur, module

- `<Page>Service.getPage()` construit le modèle de vue (URL absolues, options issues de la
  configuration). `<Page>Controller` se limite à `@Get()` + `@Render()`.
- Enregistrer le module dans `AppModule`.

## 4. Vues et styles

- Une vue `views/<page>.hbs` composée de partials `views/partials/` (réutiliser l'existant :
  `titleText`, `projectCard`, `searchButton`…). Noms de partials en camelCase.
- Styles ajoutés à `public/site/css/main.css` dans une section dédiée, avec les variables de `public/site/css/tokens.css` (aucune couleur ni durée en dur).
- Pictogrammes : ajouter un `<symbol>` à `public/images/icons.svg`.

## 5. Données et images

- Pour des contenus nombreux (comme les projets), écrire un import dans `scripts/` avec des
  fonctions de lecture pures (voir `scripts/legacy-projects/`), les valider sur les vraies pages,
  produire un fichier versionné dans `data/` et le valider au démarrage.

- Ajouter les correspondances « chemin local → URL d'origine » dans
  `scripts/fetch-legacy-assets.mjs`, lancer `npm run assets:fetch`, committer les fichiers.
- Ne jamais lier directement les images du site historique.

## 6. Tests et vérification

- Unitaires : service (liens résolus, contenu complet), présence des images sur disque.
- e2e : la route répond 200 avec les éléments clés.
- `npm run verify`, puis comparaison visuelle côte à côte avec l'original (bureau et mobile).
