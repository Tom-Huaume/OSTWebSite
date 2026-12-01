---
name: revue-de-code
description: Grille de relecture du code du site Ouest Structures (qualité, architecture, sécurité OWASP, performance, accessibilité, tests). À utiliser pour relire une modification, une pull request ou son propre travail avant de conclure.
---

# Revue de code

Relis le diff complet, puis chaque fichier modifié dans son contexte. Classe chaque remarque :
**bloquant** (bug, faille, régression, test manquant), **important** (dette, lisibilité),
**suggestion**. Cite le fichier et la ligne.

## Architecture et qualité

- [ ] Contenu, modèle de vue, rendu et comportement restent séparés (aucune logique dans les vues).
- [ ] Pas de duplication évitable, pas de code mort, pas d'abstraction gratuite.
- [ ] Nommage explicite ; fonctions courtes ; pas de `any` ; erreurs gérées explicitement.
- [ ] Configuration lue uniquement via `src/config/app.config.ts`, validée au démarrage.
- [ ] Aucune dépendance ajoutée sans justification documentée.

## Sécurité (OWASP)

- [ ] Aucune sortie non échappée (`{{{ }}}`) hors corps du layout ; pas d'injection HTML/JS.
- [ ] Entrées validées ; erreurs sans fuite d'information.
- [ ] Aucun secret dans le code, les logs, les tests ou l'historique Git.
- [ ] Scripts tiers épinglés en version et protégés par SRI ; liens externes `rel="noopener"`.
- [ ] `npm audit` sans vulnérabilité haute/critique introduite.

## Performance

- [ ] Images dimensionnées, `width`/`height`, `loading="lazy"` hors écran initial.
- [ ] Pas de JS bloquant (`defer`) ; pas de bibliothèque lourde pour un besoin simple.
- [ ] Pas de requête ou de calcul répété inutilement côté serveur.

## Interface et accessibilité (WCAG 2.1 AA)

- [ ] HTML sémantique, un seul `h1`, hiérarchie de titres cohérente.
- [ ] Contrastes suffisants, focus visible, utilisable au clavier, `aria-*` justes.
- [ ] Responsive vérifié (375 px, 768 px, 1280 px, 1440 px) ; `prefers-reduced-motion` respecté.
- [ ] Couleurs et tailles issues des jetons CSS ; pas de styles dupliqués.

## Tests

- [ ] Chaque comportement nouveau ou modifié est couvert (unitaire et/ou e2e).
- [ ] `npm run verify` a été réellement exécuté et passe.
