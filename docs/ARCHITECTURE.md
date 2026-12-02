# Architecture

## Vue d'ensemble

```
Navigateur ──HTTP──▶ NestJS (Express)
                      ├─ HomeController     GET /              → home.hbs
                      ├─ TeamController     GET /equipe/       → team.hbs
                      ├─ PagesController    GET /competences/, /recrutement/ → skills.hbs, careers.hbs
                      ├─ ContactController  GET|POST /contact/ → contact.hbs
                      │     └─ ContactService ─ Mailer (SMTP nodemailer) + limite d'envois
                      ├─ SiteModule : LayoutService (habillage commun) + LinkResolver
                      └─ Fichiers statiques /public/* (CSS, JS, images, données JSON)
```

| Couche | Emplacement | Responsabilité |
| --- | --- | --- |
| Configuration | `src/config/` | Lire et valider l'environnement une fois (fail fast), exposer `APP_CONFIG` |
| Habillage | `src/site/` | Navigation (page courante), fil d'Ariane, pied de page, titres ; pages migrées ; résolution des liens |
| Contenu | `src/*/*.content.ts` | Données structurées des pages (chemins relatifs), typées |
| Modèle de vue | `src/*/*.service.ts` | Assembler `site` (habillage) + données de la page |
| Contrôleur | `src/*/*.controller.ts` | Associer la route à la vue, sans logique |
| Rendu | `views/` | `layout.hbs`, une vue par page, un partial par bloc visuel |
| Comportement | `public/scripts/` | JS natif : carrousel, menu mobile, cookies, retour en haut, carte |
| Style | `public/stylesheets/main.css` | Jetons de design (`:root`) puis composants, par page |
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

### D10 — Habillage commun et pages migrées
`LayoutService` fournit à chaque page la même structure `site` (la clé `layout` est réservée par hbs) (titre, navigation avec page
courante, fil d'Ariane, pied de page). `SITE_ROUTES` liste les pages servies ici ; `LinkResolver`
en déduit si un lien reste local ou part vers le site historique. Migrer une page = l'ajouter à
`SITE_ROUTES` ; aucun contenu à modifier.

### D11 — Pages de texte écrites dans leur vue
Compétences et Recrutement ne sont que du texte mis en forme. Un modèle de blocs typés
(paragraphe, liste, gras…) aurait ajouté du code sans bénéfice : le texte est rédigé dans la vue,
toujours échappé, sans HTML injecté.

### D12 — Formulaire de contact : SMTP via nodemailer
Alternatives écartées : lien `mailto:` (perte du formulaire), service d'e-mail HTTP tiers (compte
et données hors Infomaniak). nodemailer (licence MIT-0, sans dépendance, types inclus) envoie via
une boîte Infomaniak authentifiée (`SMTP_USER`). Le `Mailer` est une interface : SMTP en
production, implémentation factice dans les tests, `UnavailableMailer` si SMTP n'est pas
configuré (la page reste utilisable et indique une adresse de repli).

Protection : validation serveur (longueurs, adresse, caractères de contrôle interdits dans les
champs d'une ligne), champ piège invisible (réponse « envoyé » sans envoi), 5 messages par IP et
par 15 minutes (en mémoire : une seule instance Node.js), motif POST → redirection 303 → GET
(pas de double envoi au rafraîchissement), aucune donnée du message dans les journaux. Pas de
jeton CSRF : formulaire public sans session ni action sensible ; la limite d'envois borne l'abus.
`trust proxy` vaut 1 car Infomaniak place un proxy devant l'application (IP réelle du visiteur).

### D13 — Cartes de l'équipe accessibles au clavier
Le parcours s'affiche au survol comme sur l'original, et aussi au focus clavier (`tabindex="0"`) ;
il reste lu par les lecteurs d'écran (masqué par l'opacité seulement). Téléphones et e-mails
individuels, masqués sur l'original, ne sont pas repris.

## Écarts connus avec le site d'origine

- Recrutement : l'adresse e-mail n'est plus masquée par du JavaScript (ROT13) ; les adresses
  restent de toute façon visibles ailleurs. Les titres de la page Compétences passent de h3/h4 à
  h2/h3 (hiérarchie accessible), avec le même rendu.
- Les marqueurs de la carte n'ouvrent pas de fiche projet (les fiches viennent d'une requête
  AJAX WordPress) ; à ajouter lors de la migration de la page Projets.
- Bouton « Ok » du bandeau cookies : texte blanc au lieu de bleu sur bleu nuit, pour respecter
  le contraste WCAG AA.
- Le bandeau SEO (`h1`) est placé en fin de pied de page dans le flux normal, au lieu d'un
  positionnement absolu calculé en JavaScript : rendu identique.
