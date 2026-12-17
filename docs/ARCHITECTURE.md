# Architecture

## Vue d'ensemble

```
Navigateur ──HTTP──▶ NestJS (Express)
                      ├─ HomeController     GET /              → home.hbs
                      ├─ ProjectsController GET /projets/      → projects.hbs
                      │                     GET /projets/carte.json (marqueurs filtrés)
                      │     └─ ProjectsService ─ PROJECT_CATALOG (data/projects.json)
                      ├─ TeamController     GET /equipe/       → team.hbs
                      ├─ ContactController  GET|POST /contact/ → contact.hbs
                      │     └─ ContactService ─ Mailer (SMTP nodemailer) + limite d'envois
                      ├─ Admin* controllers  /admin/… (équipe, projets, pages, comptes)
                      ├─ SiteModule : LayoutService (habillage commun) + LinkResolver
                      ├─ SitePagesController GET /<slug>/ → site-page.hbs (pages de l'éditeur,
                      │                     dont /competences/ et /recrutement/ ; déclaré en dernier)
                      └─ Fichiers statiques /public/* : site/ (front public), admin/ (front de
                         l'administration), images/, data/
```

| Couche | Emplacement | Responsabilité |
| --- | --- | --- |
| Configuration | `src/config/` | Lire et valider l'environnement une fois (fail fast), exposer `APP_CONFIG` |
| Habillage | `src/site/` | Navigation (page courante), fil d'Ariane, pied de page, titres ; pages migrées ; résolution des liens |
| Contenu | `src/*/*.content.ts` | Données structurées des pages (chemins relatifs), typées |
| Modèle de vue | `src/*/*.service.ts` | Assembler `site` (habillage) + données de la page |
| Contrôleur | `src/*/*.controller.ts` | Associer la route à la vue, sans logique |
| Rendu | `views/` | `layout.hbs`, une vue par page, un partial par bloc visuel |
| Front du site | `public/site/` | `css/tokens.css` (toutes les variables globales), `css/main.css` (composants, par page), `js/` (JS natif : carrousel, menu mobile, cookies, cartes) |
| Front de l'administration | `public/admin/` | `css/admin.css`, `js/` (listes, éditeur de pages, réglages) |
| Images et données | `public/images/`, `public/data/` | Fichiers communs (adresses enregistrées dans les données : non déplacés) |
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

### D6 — Carte : MapLibre GL + fonds OpenFreeMap (sans clé)
Remplace Google Maps, qui impose un compte Google Cloud avec facturation (la clé du WordPress
appartient au compte de l'agence Voyelle). OpenFreeMap sert gratuitement des tuiles vectorielles
OpenStreetMap, sans clé, sans limite de vues et sans cookie (pas de consentement RGPD pour la
carte). MapLibre GL 5 est chargé depuis jsDelivr, version épinglée et empreinte SRI, uniquement
sur les pages qui ont une carte : aucune dépendance npm ajoutée.

Reproduction de la carte d'origine (`public/site/js/project-maps.js`) :
- style Positron adapté à la palette « Blue water » de l'original (terre #f2f2f2, eau #46bcec,
  libellés #444, points d'intérêt, transports en commun et relief masqués) ;
- mêmes pictogrammes (marqueur 24 px, pastille de groupe 32 px sans compteur), regroupement
  jusqu'au zoom Google 17, rayon de 60 px (14 pictogrammes sur l'original, 15 ici) ;
- zoom de la molette avec Ctrl, comme le mode « cooperative » de Google ; boutons zoom et
  plein écran ; pas de vue satellite ni de Street View.
- MapLibre compte un niveau de zoom de moins que Google pour la même échelle (tuiles 512 px) :
  Google 7 = MapLibre 6.

Les positions (301 projets) sont un fichier statique `public/data/project-locations.json`,
relevé sur la carte d'origine : dans le WordPress (`templates/parts/gutenberg/carte.php`), cette
carte ne montre que les projets des N dernières années et marqués `projet_afficher`, deux
champs internes absents des pages publiques ; aucune règle déduite du catalogue ne redonne
exactement ces 301 positions. Cadrage fixe repris de l'original (centre 48,3291 / 0,4757,
zoom Google 7) ; la carte de la page Projets, elle, s'ajuste aux marqueurs filtrés.

Risque : OpenFreeMap est un service public financé par des dons, sans engagement de
disponibilité. Si la carte ne s'affiche pas, la page reste complète (message de repli). Repli
possible sans toucher au reste : changer `STYLE_URL` (autre fournisseur ou serveur de tuiles
auto-hébergé).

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

### D11 — Pages de texte (remplacée par D22)
Compétences et Recrutement étaient rédigées dans leur vue. Depuis l'éditeur de pages (D22),
ce sont des pages de l'éditeur, créées une fois au démarrage avec le même contenu
(`default-pages.ts`, clé dans `imported` : jamais recréées si on les supprime).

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

### D14 — Catalogue des projets importé (data/projects.json)
L'ancien site n'expose pas d'API (REST WordPress désactivée). `npm run projects:import` lit le
listing (ordre, vignettes, « En cours »), chaque fiche (année, types, matériaux, intervenants,
mission, description) et la carte FacetWP (coordonnées), puis écrit `data/projects.json` et les
vignettes `public/images/projects/<slug>.jpg`. Les fonctions de lecture sont pures
(`scripts/legacy-projects/`) : elles ont été validées sur les 349 projets réels, et les nombres
de résultats obtenus pour des filtres témoins sont identiques à ceux du site d'origine.
Le fichier est versionné, chargé et validé au démarrage (`PROJECT_CATALOG`, fail fast) et
déployé avec l'application. Les tests utilisent une petite fixture stable
(`test/fixtures/projects.json`) ; un test vérifie à part que le vrai fichier est valide et complet.

### D15 — Recherche de projets côté serveur, enrichie en JavaScript
Les filtres sont des paramètres d'URL lisibles (`?type=…&materiau=…&architecte=…&page=2`) :
la page fonctionne sans JavaScript, chaque recherche est partageable et indexable. Mêmes règles
que FacetWP : « ou » entre les cases d'un filtre, « et » entre filtres, choix sans résultat
masqués (chaque facette est comptée en ignorant son propre choix). Les anciens paramètres
`fwp_projet_type`, `fwp_projet_materiaux`, `fwp_projet_annee`, `fwp_projet_recherche` et
`fwp_paged` restent acceptés. `public/site/js/projects.js` remplace seulement le formulaire et les
résultats après chaque changement (fetch de la même URL), gère l'historique et garde le focus.
La carte charge `/projets/carte.json` (mêmes paramètres) à la demande.

### D16 — Module de carte partagé et recherche de lieu
`public/site/js/project-maps.js` télécharge et adapte le style une seule fois, puis crée les
cartes de l'accueil et de la page Projets (`window.OstMaps`). La recherche de lieu du filtre
« Géographie » interroge la Géoplateforme de l'IGN (`data.geopf.fr/geocodage`, service public
gratuit et sans clé) : communes et voies françaises, liste de suggestions accessible au clavier
(motif ARIA « combobox »). Contrairement à Google Places, les régions et lieux étrangers ne sont
pas proposés.

### D17 — Accueil branché sur le catalogue
Les 12 projets de l'accueil sont les 12 plus récents du catalogue, comme sur le site d'origine :
plus de liste recopiée à la main.

### D18 — Fiches projet (/projet/<slug>/)
Mêmes adresses, rubriques et ordre que le WordPress : en-tête (fil d'Ariane, titre, texte,
image 1183×622), « Mission / Architectes / Entreprise / Maitres d'ouvrage / Cout » à gauche et
« Matériaux & Techniques / Type de projet / Année » à droite, une rubrique vide est omise, valeurs
séparées par « / ». Chaque intervenant, type ou matériau mène à la recherche correspondante de
la page Projets. Carte satellite centrée sur le projet (zoom
Google 17, sans zoom avant, sélecteur Plan / Satellite) : photographies aériennes de l'IGN
(Géoplateforme, licence ouverte, sans clé), fond Plan OpenFreeMap. Galerie en grille WordPress
« 3 colonnes recadrée » et visionneuse native (`<dialog>`, flèches, glisser, Échap) à la place
de fancybox ; sans JavaScript, chaque vignette ouvre la photo. Slug inconnu ou projet masqué : 404, avec la
page « Page introuvable » du site (`NotFoundFilter`, commune à toutes les adresses ; JSON pour les
appels qui ne demandent pas de HTML). Toutes les
adresses `/projet/…` sont considérées comme migrées par `LinkResolver`.

### D19 — Médias des fiches hors Git, synchronisés sur le serveur
≈3 175 images (≈650 Mo, jusqu'à 111 photos pour un projet) : trop lourdes pour le dépôt et le
déploiement. `data/projects.json` ne garde que leurs chemins (relatifs au dossier `uploads` du
WordPress, validés au démarrage : ni absolus ni « .. »). Sur le serveur, `launcher.cjs` lance
à chaque démarrage `fetch-project-media.mjs`, qui télécharge en arrière-plan les seules images
manquantes dans `medias/` (dossier hors Git, jamais touché par le déploiement). L'application sert
`/medias/…` depuis ce dossier et redirige (302) un fichier absent vers le WordPress : les pages
s'affichent avant la fin de la synchronisation et en développement. Avant d'arrêter le
WordPress, vérifier dans les journaux que la synchronisation se termine sans échec.

### D20 — Administration de l'équipe (/admin/)
Back office minimal, dans la même application (pas de CMS ni de base de données) :
- **Données** : `<STORAGE_DIR>/team.json` (sections, disposition, vignettes) et
  `<STORAGE_DIR>/uploads/team/` (photos importées, servies sous `/uploads/`). `STORAGE_DIR`
  vaut `storage/` à la racine du site : hors Git et jamais touché par le déploiement. Au premier
  lancement, l'équipe d'origine (`team.content.ts`) sert de contenu initial. Écritures atomiques
  et sérialisées ; fichier validé à chaque lecture et écriture (`team-data.ts`).
- **Comptes** : un compte par adresse e-mail dans `<STORAGE_DIR>/admin.json`. `ADMIN_EMAIL`
  (dev@ouest-structures.com) est le seul **super admin** : il gère aussi les comptes
  (`/admin/administrateurs`). Les **administrateurs** gèrent les contenus, pas les comptes. Un
  compte ajouté reçoit une invitation et définit son mot de passe par code, ou démarre avec un
  mot de passe provisoire (voir ci-dessous). Mots de passe en empreinte scrypt, définis ou
  changés avec un code à 8 chiffres envoyé à l'adresse du compte (15 min, 5 essais, usage
  unique, stocké en HMAC). Adresse inconnue : même réponse, aucun
  e-mail (pas d'énumération des comptes). Un changement de mot de passe ou la suppression du
  compte ferme ses sessions. L'ancien format (mot de passe unique) est repris pour le super admin.
- **Mot de passe provisoire** : le super admin peut créer un compte en choisissant son premier
  mot de passe, sans aucun e-mail (il le transmet lui-même). Le compte porte alors
  `provisionalPassword` dans `admin.json` : `AdminSessionGuard` renvoie toutes les pages vers
  `/admin/mot-de-passe/provisoire` tant que la personne n'a pas choisi le sien (différent du
  provisoire). Le super admin ne connaît donc jamais le mot de passe définitif.
- **Nom et portrait d'un compte** : le super admin peut associer un compte à une personne de la
  page Équipe (`memberId` dans `admin.json`) ; `AccountProfiles` en tire le nom et la photo du
  menu. Sans personne (adresse partagée, vignette supprimée) : début de l'adresse et emblème du
  logo. Aucune incidence sur les droits.
- **Retour après connexion** : la page demandée sans session est transmise à la connexion (`suite`),
  limitée aux pages `/admin/…` (pas de redirection vers un autre site).
- **Limites** : 5 connexions par IP et 20 échecs toutes IP par 15 min ; 3 codes par IP par
  15 min et 10 par heure au total.
- **Session** : cookie signé HMAC (échéance, version du mot de passe, compte), `HttpOnly`, `SameSite=Strict`, `Secure` en HTTPS, limité à
  `/admin`, 8 h. **CSRF** : toute requête qui modifie doit porter l'origine du site (`Origin`
  ou `Referer`).
- **Photos** : 5 Mo max, format vérifié sur le contenu (JPEG, PNG, WebP), nom aléatoire ;
  l'ancienne photo importée est supprimée quand elle est remplacée.
- **Interface** : gabarit dédié (`views/admin/layout.hbs`, `noindex`), tout fonctionne sans
  JavaScript (boutons ↑ ↓, « Enregistrer ») ; avec JavaScript : glisser-déposer, réglage
  enregistré immédiatement, aperçu de la photo, confirmation avant suppression.
- **Disposition par section, ligne par ligne** : `rows: [1, 2, 3]` = 1 vignette sur la
  première ligne, 2 sur la deuxième, 3 sur toutes les suivantes (la dernière valeur se répète ;
  1 à 6 vignettes, 12 lignes paramétrées au plus). Le serveur répartit les vignettes et pose
  `--row-size` sur chacune ; une ligne incomplète est centrée. 2 au plus sur tablette, 1 sur
  téléphone, 3 au plus entre 992 et 1199 px. L'ancien réglage global (`columns`) est repris
  automatiquement à la lecture.

### D21 — Administration des projets (/admin/projets)

- **Catalogue modifiable** : `<STORAGE_DIR>/projects.json`, créé au premier lancement à partir
  de `data/projects.json` (import du site historique, qui ne sert plus que de point de départ).
  Champs propres à l'administration : `published` (projet masqué du site), `thumbnail`,
  `intro` (texte de la page Projets). Écritures atomiques et sérialisées, comme l'équipe.
- **Images** : référence de média historique (« 2026/04/photo.jpg », servie sous `/medias/`) ou
  image importée (`/uploads/projects/<uuid>.jpg`, dans `<STORAGE_DIR>/uploads/projects/`). Seules
  les images importées sont supprimées avec leur projet ; les médias historiques ne le sont jamais.
- **Liste** : recherche, filtres et pagination dans le navigateur sur la liste complète ;
  déplacer / masquer sans rechargement (requête JSON → 204), formulaire classique sans JavaScript.
  Le glisser-déposer envoie un repère (`avant` ou `apres` : slug voisin) et non un numéro : juste
  même si la liste est filtrée ou modifiée entre-temps ; s'arrêter sur la pagination change de page.
- **Aperçu** : `GET /admin/projets/:slug/apercu` montre la fiche d'un projet masqué, avec un bandeau ;
  projet en ligne : redirection vers sa page publique.
- **Catégories** : renommer garde le slug (liens de recherche stables) ; supprimer retire la
  catégorie des projets.

### D22 — Pages créées avec un éditeur par blocs (/admin/pages)

- **Choix** : éditeur par **blocs du site** (titre, texte, titre + texte, citation, questions /
  réponses, image, image + texte, galerie, vidéo YouTube/Vimeo, colonnes, chiffres clés,
  bandeau d'appel, bouton, sélection de projets, espace) plutôt qu'un canvas libre
  (GrapesJS) ou un placement au pixel : la charte et l'affichage mobile sont garantis, et aucun
  HTML libre n'est stocké.
- **Disposition** commune à tous les blocs : largeur (auto, étroite, texte, large, pleine),
  alignement, fond pleine largeur (aucun, gris, bleu, bleu nuit) et espace au-dessus ; image +
  texte : proportion (1/3, 1/2, 2/3) et alignement vertical. Classes `site-block--…`.
- **Vidéo** : seuls les liens YouTube et Vimeo sont acceptés ; lecteur `youtube-nocookie.com`
  (pas de cookie avant lecture) ou Vimeo avec `dnt=1`. Pas d'import de fichier vidéo (poids).
- **Coller une image** (Ctrl+V, dans l'éditeur ou le canvas) : dans le bloc sélectionné qui en
  accepte une (image, image + texte, galerie, bandeau avec photo), sinon nouveau bloc Image.
- **Compétences et Recrutement** sont des pages de l'éditeur (voir D11).
- **Stockage** : `<STORAGE_DIR>/pages.json` (pages, bandeau, blocs), lu au démarrage
  (`SitePageStore`, module global) : le menu et la résolution des liens en disposent sans attente.
- **Adresses** : `/<slug>/`, contrôleur déclaré en dernier (`SitePagesModule` à la fin des
  imports) ; les adresses du site (`projets`, `contact`, `admin`, `public`, `medias`…) sont
  réservées. Une page publiée devient locale pour `LinkResolver` (elle peut remplacer une page
  du site historique, ex. `/mentions-legales/`).
- **Menu** : pages publiées avec « Afficher dans le menu », avant « Contact », dans l'ordre de
  la liste.
- **Texte** : syntaxe réduite (`**gras**`, `*italique*`, `[lien](url)`, listes, `## sous-titre`),
  rendue par `rich-text.ts` après échappement complet ; liens limités à `https://`, `/…`,
  `mailto:`, `tel:`, `#`.
- **Canvas** : l'éditeur affiche dans une iframe (même origine) la page rendue par le serveur
  avec le vrai gabarit ; chaque modification est re-rendue (`POST …/rendu`), donc l'aperçu est
  exactement le site publié. Rendu à la largeur réelle (1280 px en « Ordinateur ») puis mis à
  l'échelle. Rien n'est enregistré avant « Enregistrer » ; enregistrement refusé (409) si la page
  a été modifiée par ailleurs depuis son ouverture.
- **Images** : `<STORAGE_DIR>/uploads/pages/`, réduites à 2400 px par le navigateur ; une image
  importée qui ne sert plus à aucune page est supprimée à l'enregistrement ou à la suppression.
  Une image importée puis abandonnée sans enregistrer reste sur le disque.

### D23 — Réglages des pages Accueil et Contact (/admin/site/…)

- **Pourquoi pas l'éditeur par blocs** : ces deux pages ont des composants propres (diaporama,
  carte, liste des derniers projets, formulaire). Elles se règlent par **sections** (formulaire
  décrit par `site-settings.schema.ts`, construit par `public/admin/js/site-settings.js`) avec un
  **aperçu en direct** rendu par le serveur avec le vrai gabarit (`POST …/apercu`).
- **Stockage** : `<STORAGE_DIR>/site-settings.json` (`home`, `contact`, `versions`), lu au
  démarrage (`SiteSettingsStore`, module global) ; sans fichier, contenu d'origine
  (`HOME_CONTENT`, agences de `SITE_CONTENT`). Enregistrement refusé (409) si la page a été
  modifiée par ailleurs depuis son ouverture.
- **Accueil** : référencement, diaporama (photos importées dans `uploads/site/`, supprimées quand
  elles ne servent plus), présentation, actualités et presse, projets récents, carte, « En
  quelques mots » ; chaque section peut être masquée (`show.*`). Carte masquée : ni MapLibre ni
  `home-map.js` ne sont chargés.
- **Contact** : titre, texte d'introduction (syntaxe de `rich-text.ts`), message après envoi,
  destinataire des messages (vide : `CONTACT_RECIPIENT`), agences. Les agences alimentent aussi le
  **pied de page de tout le site** ; elles s'affichent au choix sous le formulaire.

### D24 — Apparence du site (/admin/site/apparence) et variables CSS globales

- **Front / back** : le serveur (`src/`) ne contient que du TypeScript ; tout le front est dans
  `public/`, séparé en `public/site/` (site public) et `public/admin/` (administration), chacun
  avec `css/` et `js/`. Les vues Handlebars (`views/`, `views/admin/`) restent le seul point de
  contact entre les deux.
- **Un seul endroit pour les variables** : `public/site/css/tokens.css` déclare toutes les
  variables globales (couleurs, typographie, formes, animations, mise en page, logo du pied de
  page) avec les valeurs d'origine. `main.css` n'a plus de valeur de charte en dur : il n'utilise
  que ces variables (durées : `calc(… * var(--motion))`, voiles : `color-mix()` sur la couleur
  d'accent, taille du texte : `--font-scale`).
- **Réglages** : menu **Site › Apparence** (tous les administrateurs) ; `theme` dans
  `site-settings.json` (même stockage, même contrôle de version que D23). `theme.ts` valide
  (couleurs `#rrggbb`, nombres bornés, listes fermées, images `/public/images/…` ou
  `/uploads/site/<uuid>`) puis génère un bloc `:root{…}` inséré après `tokens.css`
  (`<style id="theme">`, triple accolade possible car aucune valeur saisie n'est recopiée telle
  quelle). Sans réglage, le bloc est vide.
- **Ce qui se règle** : 12 couleurs, police (Quasimoda via Adobe Fonts, chargée seulement si
  choisie, ou polices de l'appareil), taille, graisses, interligne, capitales et espacement des
  lettres, arrondis (boutons, images, champs), contour des boutons, ombres, vitesse des
  animations, effet de survol des boutons, zoom des vignettes, voile de l'équipe, largeurs,
  marge haute, hauteur du logo, logos (en-tête, pied de page) et icône d'onglet.
- **Aperçu** : une vraie page du site (choix dans la barre) chargée dans l'éditeur ; à chaque
  modification le serveur renvoie le CSS généré, injecté dans la page avec le logo, sans
  rechargement.
- **Ajouter un réglage** : variable dans `tokens.css` et son usage dans `main.css`, champ dans
  `ThemeSettings`/`parseTheme`/`themeCss` (`theme.ts`) et dans le schéma `THEME`
  (`site-settings.schema.ts`).

### D25 — API de contenu pour l'application de bureau (/api/v1)

- **Pourquoi** : les projets sont gérés depuis les affaires de la base de gestion par
  l'application de bureau OST Website Content Manager (dépôt OST-WebsiteContentManager). La
  base reste en lecture seule ; le contenu publié vit dans `projects.json`, comme pour
  l'administration.
- **Accès** : en-tête `Authorization: Bearer <clé>` (comparaison en temps constant des
  empreintes SHA-256). La clé est celle générée par le super admin (page Administrateurs) ou, à
  défaut, `CONTENT_API_TOKEN` ; sans l'une ni l'autre, l'API répond 503. Pas de cookie : pas de
  risque CSRF.
- **Clé générée** (`content-api-key.ts`) : 32 octets aléatoires, montrés une seule fois (réponse
  `no-store`, jamais dans une adresse ni dans les journaux). Seule l'empreinte est gardée
  (`<STORAGE_DIR>/content-api-key.json`). Elle remplace aussitôt la précédente et
  `CONTENT_API_TOKEN` : régénérer sert à révoquer une clé divulguée sans accès au serveur. Un
  fichier illisible bloque l'API au lieu de réactiver la variable, peut-être révoquée.
- **Routes** (`src/content-api/`) : `GET /api/v1/projets` (catalogue complet, adresses des
  images, de la fiche et de son aperçu), `POST /api/v1/projets` (création, `affaireCode`, `position`), `PUT
  /api/v1/projets/:slug` (contenu), `PUT /api/v1/projets/:slug/affaire` (relier / délier),
  `PUT /api/v1/projets/ordre` (ordre de la page Projets : `{ slugs, previousSlugs }`, listes
  complètes ; 409 si l'ordre du site n'est plus `previousSlugs`, pour ne pas écraser celui d'un
  collègue), `POST /api/v1/images` (envoi), `DELETE /api/v1/images?ref=…` (image inutilisée).
- **Diaporama de l'accueil** (`home-slider-api.controller.ts`) : `GET` et `PUT
  /api/v1/accueil/diaporama` (`{ visible, slides, previousVersion }` ; 409 si le diaporama a changé
  depuis son chargement), `POST` et `DELETE /api/v1/accueil/images`. Seul le diaporama est exposé :
  le reste de l'accueil se règle dans l'administration. Ses photos sont des copies
  (`uploads/site/`), indépendantes de celles des fiches : modifier une fiche ne casse pas l'accueil.
- **Synchronisation** : `GET /api/v1/evenements` est un flux SSE (Server-Sent Events) : événement
  `catalogue` `{ version }` à la connexion puis à chaque changement, `ping` toutes les 20 s. La
  version est l'empreinte du catalogue (aussi dans `GET /api/v1/projets`) : l'application ne
  relit les projets que si elle diffère. De même, `diaporama` `{ version }` pour l'accueil. Le
  signal part de `ProjectStore` et de `SiteSettingsStore`, donc aussi pour l'administration. SSE plutôt que WebSocket : un seul sens, HTTP ordinaire, aucune dépendance.
  Suppose une seule instance Node.js, comme le cache de `ProjectStore`.
- **Mêmes règles que l'administration** : `project-editing.ts`, relecture du catalogue ;
  erreurs en JSON `{ message }`.
- **Lien affaire** : `affaireCode` (« 21-487 », « P1540 ») sur chaque projet, unique ; le
  formulaire de l'administration ne le connaît pas et le conserve (`ProjectFields` l'exclut).

## Écarts connus avec le site d'origine

- Recrutement : l'adresse e-mail n'est plus masquée par du JavaScript (ROT13) ; les adresses
  restent de toute façon visibles ailleurs. Les titres de la page Compétences passent de h3/h4 à
  h2/h3 (hiérarchie accessible), avec le même rendu.
- Les marqueurs de la carte de l'accueil n'ouvrent pas de fiche (positions seules) ; ceux de la
  page Projets ouvrent une bulle avec vignette et lien vers la fiche.
- Page Projets : le rayon de recherche propose 10/25/50/100/250 km dans l'ordre croissant.
- Fiches projet : pas de Street View ; la vue satellite (IGN) ne couvre que la France ; la
  rubrique « Plus de projets », vide sur le site d'origine, ne garde que le bouton de recherche.
- Bouton « Ok » du bandeau cookies : texte blanc au lieu de bleu sur bleu nuit, pour respecter
  le contraste WCAG AA.
- Le bandeau SEO (`h1`) est placé en fin de pied de page dans le flux normal, au lieu d'un
  positionnement absolu calculé en JavaScript : rendu identique.
