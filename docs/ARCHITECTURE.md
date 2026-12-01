# Architecture

## Vue d'ensemble

```
Navigateur ──HTTP──▶ NestJS (Express)
                      ├─ HomeController  @Get('/') @Render('home')
                      │    └─ HomeService ── HOME_CONTENT (contenu typé) + AppConfig
                      ├─ Fichiers statiques /public/* (CSS, JS, images, données JSON)
                      └─ Vues Handlebars : layout.hbs + home.hbs + partials/
```

| Couche | Emplacement | Responsabilité |
| --- | --- | --- |
| Configuration | `src/config/` | Lire et valider l'environnement une fois (fail fast), exposer `APP_CONFIG` |
| Contenu | `src/home/home.content.ts` | Textes, liens (chemins relatifs) et images de la page, typés |
| Modèle de vue | `src/home/home.service.ts` | Résoudre les liens vers le site historique, activer ou non la carte |
| Contrôleur | `src/home/home.controller.ts` | Associer la route à la vue, sans logique |
| Rendu | `views/` | Gabarits sans logique métier ; un partial par bloc visuel |
| Comportement | `public/scripts/` | JS natif : carrousel, menu mobile, cookies, retour en haut, carte |
| Style | `public/stylesheets/main.css` | Jetons de design (`:root`) puis composants |
| Démarrage | `src/app.setup.ts` | Configuration HTTP partagée par `main.ts` et les tests e2e |

## Décisions techniques

### D1 — Pages servies par le serveur avec Handlebars (pas de SPA)
Le site est éditorial : rendu serveur = SEO, premier affichage rapide, pas de framework front.
`hbs` était déjà installé ; un layout commun et des partials suffisent.

### D2 — Contenu en constantes TypeScript typées
Pas de CMS ni de base de données à ce stade : le contenu est versionné, relu en pull request et
vérifié par le typage. Si un besoin d'édition par des non-développeurs apparaît, le service
pourra lire une autre source sans toucher aux vues.

### D3 — Liens vers le site historique
Les pages pas encore migrées pointent vers `LEGACY_SITE_URL`. Les chemins restent relatifs dans
le contenu : migrer une page revient à changer la résolution, pas le contenu.

### D4 — Images rapatriées dans le dépôt
`scripts/fetch-legacy-assets.mjs` télécharge les images de l'ancien site dans `public/images`
(fichiers committés). Le nouveau site ne dépend pas de la disponibilité de l'ancien.
Un test vérifie que chaque image référencée existe.

### D5 — Police Quasimoda via le kit Adobe Fonts existant
La police est sous licence Adobe Fonts : elle n'est pas auto-hébergée. Le kit est configurable
(`TYPEKIT_KIT_ID`) ; le domaine `poc.ouest-structures.com` doit être autorisé dans le kit, sinon
le navigateur affiche la police de repli (sans-serif).

### D6 — Carte : Google Maps + @googlemaps/markerclusterer (CDN avec SRI)
Reproduit la carte d'origine (style, pictogrammes, regroupement en grille de 60 px). La clé est
une variable d'environnement ; sans clé, la page reste complète avec un message à la place de la
carte. Le regroupement est chargé depuis jsDelivr, version épinglée et empreinte SRI : aucune
dépendance npm ajoutée. Les marqueurs utilisent `google.maps.Marker` car les marqueurs avancés
imposent un Map ID incompatible avec le style personnalisé ; à revoir si Google retire l'API.
Les positions (301 projets) sont un fichier statique `public/data/project-locations.json`.

### D7 — JavaScript natif, sans jQuery ni Slick
Le carrousel (boucle infinie, flèches, clavier, glisser), le menu mobile (`<dialog>`) et le
bandeau cookies tiennent en un fichier de ~200 lignes, contre ~120 Ko de bibliothèques sur le site
d'origine. Accessibilité incluse : diapositives inactives `inert`, `prefers-reduced-motion`.

### D8 — Pictogrammes en sprite SVG
Remplace Font Awesome (CSS + polices) par `public/images/icons.svg` : 7 pictogrammes, une requête.

### D9 — Vérifications avant déploiement
La CI exécute typage, lint, tests unitaires et e2e, puis build ; un échec bloque l'envoi.

## Écarts connus avec le site d'origine

- Les marqueurs de la carte n'ouvrent pas de fiche projet (les fiches viennent d'une requête
  AJAX WordPress) ; à ajouter lors de la migration de la page Projets.
- Bouton « Ok » du bandeau cookies : texte blanc au lieu de bleu sur bleu nuit, pour respecter
  le contraste WCAG AA.
- Le bandeau SEO (`h1`) est placé en fin de pied de page dans le flux normal, au lieu d'un
  positionnement absolu calculé en JavaScript : rendu identique.
