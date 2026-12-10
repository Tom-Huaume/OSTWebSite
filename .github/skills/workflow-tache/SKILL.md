---
name: workflow-tache
description: Déroulé obligatoire de toute tâche de développement sur le site Ouest Structures (analyse, solution, implémentation, tests, vérification, documentation). À utiliser au début de chaque fonctionnalité, correction ou refactorisation.
---

# Déroulé d'une tâche

Applique les règles de `AGENTS.md`. Ce déroulé est obligatoire ; ne saute aucune étape.

## 1. Analyser

- Lire les fichiers concernés **et** ceux qui en dépendent (`grep` sur les noms exportés, les
  partials, les classes CSS).
- Situer la tâche dans l'architecture (`docs/ARCHITECTURE.md`) : contenu (`*.content.ts`),
  modèle de vue (service), rendu (`views/`), style (`public/site/css/tokens.css` + `main.css`), comportement
  navigateur (`public/site/js/`, `public/admin/js/`), configuration (`src/config/`).
- Relever les problèmes existants rencontrés (ne pas les corriger en douce : les signaler).

## 2. Définir la solution

- Choisir la solution la plus simple qui respecte la séparation des responsabilités.
- Si plusieurs options sont crédibles, les comparer (simplicité, performance, maintenance,
  évolutivité) et recommander l'une d'elles **avant** d'implémenter.
- Signaler tout risque (rupture d'URL, dépendance nouvelle, impact SEO, sécurité).

## 3. Implémenter

- Typage strict, nommage explicite, fonctions courtes, gestion d'erreur explicite.
- Aucun secret dans le code ; toute nouvelle variable d'environnement passe par
  `src/config/app.config.ts` avec validation et test.
- Pas de nouvelle dépendance npm sans justification écrite dans `docs/ARCHITECTURE.md`.

## 4. Tester

- Ajouter/adapter les tests : unitaires `src/**/*.spec.ts`, e2e `test/*.e2e-spec.ts`.
- Lancer `npm run lint` (corrige le formatage) puis `npm run verify` et lire la sortie.
- Vérifier le rendu dans un navigateur (`npm run start:dev`) en largeur bureau **et** mobile
  (375 px), au clavier, et la console sans erreur.

## 5. Documenter et conclure

- Mettre à jour `README.md`, `AGENTS.md`, `docs/ARCHITECTURE.md`, `DEPLOIEMENT.md` si la
  structure, les commandes, la configuration ou le déploiement changent.
- Résumer : ce qui a changé, ce qui a été vérifié (commandes réellement exécutées), ce qui ne
  l'a pas été et pourquoi. Ne jamais annoncer un test réussi sans l'avoir exécuté.
