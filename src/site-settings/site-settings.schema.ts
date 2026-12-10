import { SETTINGS_LIMITS } from './site-settings-data';
import { FONTS, THEME_DEFAULT_IMAGES, THEME_LIMITS } from './theme';
import { SettingsPage } from './site-settings.types';

/**
 * Description des formulaires de réglages, envoyée à l'éditeur
 * (public/admin/js/site-settings.js) qui construit les champs.
 * `name` : chemin dans l'objet des réglages (« news.title »).
 */
export type FieldType =
  | 'text'
  | 'textarea'
  | 'rich'
  | 'link'
  | 'email'
  | 'number'
  | 'switch'
  | 'image'
  /** Liste de textes, un par ligne. */
  | 'lines'
  /** Liste de paragraphes séparés par une ligne vide. */
  | 'paragraphs'
  | 'list'
  /** Couleur #rrggbb ; `emptyLabel` : peut rester vide (valeur automatique). */
  | 'color'
  /** Choix dans `options` (liste ou boutons). */
  | 'select'
  /** Curseur entre `min` et `max`, par pas de `step`, suivi de `unit`. */
  | 'range';

export interface SettingsField {
  readonly name: string;
  readonly label: string;
  readonly type: FieldType;
  readonly hint?: string;
  readonly placeholder?: string;
  readonly min?: number;
  readonly max?: number;
  readonly step?: number;
  readonly unit?: string;
  readonly options?: readonly {
    readonly value: string;
    readonly label: string;
  }[];
  /** Couleur facultative : libellé de la valeur automatique. */
  readonly emptyLabel?: string;
  /** Image facultative : image d'origine affichée tant qu'aucune n'est importée. */
  readonly defaultSrc?: string;
  /** Image affichée sur fond sombre (logo clair). */
  readonly dark?: boolean;
  /** Image importée sans perte de transparence (PNG). */
  readonly transparent?: boolean;
  /** Listes : libellé d'un élément, champ résumé, élément vide, champs. */
  readonly itemLabel?: string;
  readonly summary?: string;
  readonly create?: Record<string, unknown>;
  readonly fields?: readonly SettingsField[];
}

export interface SettingsSection {
  readonly id: string;
  readonly title: string;
  readonly icon: string;
  readonly description?: string;
  /** Chemin du booléen « section affichée » (case dans l'en-tête). */
  readonly toggle?: string;
  readonly fields: readonly SettingsField[];
}

const LINK_HINT =
  'Page du site (/projets/), adresse complète (https://…), mailto: ou tel:.';

const HOME: readonly SettingsSection[] = [
  {
    id: 'seo',
    title: 'Référencement',
    icon: 'search',
    description:
      "Titre de l'onglet du navigateur et grand titre en bas de page.",
    fields: [
      { name: 'title', label: "Titre de l'onglet", type: 'text' },
      {
        name: 'seoHeading',
        label: 'Titre de référencement (bas de page)',
        type: 'text',
      },
    ],
  },
  {
    id: 'slider',
    title: 'Diaporama',
    icon: 'image',
    toggle: 'show.slider',
    description:
      'Grandes photos en tête de page, avec un lien « En savoir plus ».',
    fields: [
      {
        name: 'slides',
        label: 'Diapositives',
        type: 'list',
        itemLabel: 'Diapositive',
        summary: 'title',
        max: SETTINGS_LIMITS.slides,
        create: { title: 'Nouveau projet', path: '/projets/', imageSrc: '' },
        fields: [
          {
            name: 'imageSrc',
            label: 'Photo',
            type: 'image',
            hint: 'Grand format paysage (1920 px de large conseillé).',
          },
          { name: 'title', label: 'Titre', type: 'text' },
          {
            name: 'path',
            label: 'Lien',
            type: 'link',
            placeholder: '/projet/…/',
            hint: LINK_HINT,
          },
        ],
      },
    ],
  },
  {
    id: 'intro',
    title: 'Présentation',
    icon: 'title-text',
    toggle: 'show.intro',
    fields: [
      { name: 'intro.title', label: 'Titre', type: 'text' },
      { name: 'intro.text', label: 'Texte', type: 'textarea' },
    ],
  },
  {
    id: 'news',
    title: 'Actualités et presse',
    icon: 'paragraph',
    toggle: 'show.news',
    fields: [
      { name: 'news.title', label: 'Titre', type: 'text' },
      {
        name: 'news.paragraphs',
        label: 'Actualités',
        type: 'paragraphs',
        hint: 'Un paragraphe par actualité ; laissez une ligne vide entre deux paragraphes.',
      },
      {
        name: 'news.pressIntro',
        label: 'Introduction des parutions',
        type: 'text',
      },
      {
        name: 'news.press',
        label: 'Parutions presse',
        type: 'list',
        itemLabel: 'Publication',
        summary: 'publication',
        max: SETTINGS_LIMITS.pressGroups,
        create: { publication: 'Dans …', articles: [] },
        fields: [
          {
            name: 'publication',
            label: 'Publication',
            type: 'text',
            placeholder: 'Dans Le Moniteur',
          },
          {
            name: 'articles',
            label: 'Articles',
            type: 'list',
            itemLabel: 'Article',
            summary: 'label',
            max: SETTINGS_LIMITS.articles,
            create: { label: 'Nouvel article', path: '/projet/…/' },
            fields: [
              { name: 'label', label: 'Libellé', type: 'text' },
              { name: 'path', label: 'Lien', type: 'link', hint: LINK_HINT },
            ],
          },
        ],
      },
      {
        name: 'news.allPressLink.label',
        label: 'Lien final, libellé',
        type: 'text',
        hint: 'Vide : pas de lien.',
      },
      {
        name: 'news.allPressLink.path',
        label: 'Lien final, adresse',
        type: 'link',
        hint: LINK_HINT,
      },
    ],
  },
  {
    id: 'projects',
    title: 'Projets récents',
    icon: 'building',
    toggle: 'show.projects',
    description:
      'Les projets en tête de la liste des Projets (ordre réglable dans le menu Projets).',
    fields: [
      { name: 'projects.title', label: 'Titre', type: 'text' },
      {
        name: 'projects.latestCount',
        label: 'Nombre de projets',
        type: 'number',
        min: 3,
        max: SETTINGS_LIMITS.maxProjects,
      },
      {
        name: 'projects.searchLink.label',
        label: 'Libellé du bouton de recherche',
        type: 'text',
      },
    ],
  },
  {
    id: 'map',
    title: 'Carte des projets',
    icon: 'pin',
    toggle: 'show.map',
    description: 'Carte de France des projets réalisés.',
    fields: [],
  },
  {
    id: 'keywords',
    title: 'En quelques mots',
    icon: 'columns',
    toggle: 'show.keywords',
    fields: [
      { name: 'keywords.title', label: 'Titre', type: 'text' },
      { name: 'keywords.text', label: 'Texte', type: 'textarea' },
      {
        name: 'keywords.sections',
        label: 'Rubriques',
        type: 'list',
        itemLabel: 'Rubrique',
        summary: 'title',
        max: SETTINGS_LIMITS.sections,
        create: { title: 'Nouvelle rubrique', text: '' },
        fields: [
          { name: 'title', label: 'Titre', type: 'text' },
          { name: 'text', label: 'Texte', type: 'textarea' },
        ],
      },
      {
        name: 'keywords.associations.title',
        label: 'Associatif, titre',
        type: 'text',
      },
      {
        name: 'keywords.associations.intro',
        label: 'Associatif, introduction',
        type: 'text',
      },
      {
        name: 'keywords.associations.links',
        label: 'Associations',
        type: 'list',
        itemLabel: 'Association',
        summary: 'label',
        max: SETTINGS_LIMITS.links,
        create: { label: 'Nouvelle association', url: 'https://' },
        fields: [
          { name: 'label', label: 'Nom', type: 'text' },
          { name: 'url', label: 'Lien', type: 'link', hint: LINK_HINT },
        ],
      },
      {
        name: 'keywords.associations.badge.label',
        label: 'Badge Pro-Paille, libellé',
        type: 'text',
        hint: 'Vide : badge masqué.',
      },
      {
        name: 'keywords.associations.badge.url',
        label: 'Badge Pro-Paille, lien',
        type: 'link',
      },
    ],
  },
];

const CONTACT = (serverRecipient: string): readonly SettingsSection[] => [
  {
    id: 'page',
    title: 'Page',
    icon: 'page',
    fields: [
      { name: 'title', label: 'Titre', type: 'text' },
      {
        name: 'intro',
        label: "Texte d'introduction",
        type: 'rich',
        hint: 'Au-dessus du formulaire. **gras**, *italique*, [lien](https://…), - liste. Vide : pas de texte.',
      },
      { name: 'confirmation', label: 'Message après envoi', type: 'textarea' },
    ],
  },
  {
    id: 'messages',
    title: 'Réception des messages',
    icon: 'mail',
    fields: [
      {
        name: 'recipient',
        label: 'Adresse qui reçoit les messages',
        type: 'email',
        placeholder: serverRecipient,
        hint: `Vide : ${serverRecipient} (réglage du serveur).`,
      },
    ],
  },
  {
    id: 'offices',
    title: 'Agences',
    icon: 'pin',
    description:
      'Affichées dans le pied de page de tout le site, et au choix sur la page Contact.',
    fields: [
      {
        name: 'showOffices',
        label: 'Afficher les agences sur la page Contact',
        type: 'switch',
      },
      {
        name: 'offices',
        label: 'Agences',
        type: 'list',
        itemLabel: 'Agence',
        summary: 'name',
        max: SETTINGS_LIMITS.offices,
        create: {
          name: 'Nouvelle agence',
          addressLines: [],
          phone: '',
          email: '',
        },
        fields: [
          {
            name: 'name',
            label: 'Nom',
            type: 'text',
            placeholder: 'Agence de Rennes',
          },
          {
            name: 'addressLines',
            label: 'Adresse',
            type: 'lines',
            hint: 'Une ligne par ligne d’adresse.',
          },
          {
            name: 'phone',
            label: 'Téléphone',
            type: 'text',
            placeholder: '02 99 …',
          },
          { name: 'email', label: 'E-mail', type: 'email' },
        ],
      },
    ],
  },
];

const range = (
  name: string,
  label: string,
  key: keyof typeof THEME_LIMITS,
  unit: string,
  step = 1,
  hint?: string,
): SettingsField => ({
  name,
  label,
  type: 'range',
  min: THEME_LIMITS[key][0],
  max: THEME_LIMITS[key][1],
  step,
  unit,
  hint,
});

const color = (name: string, label: string, hint?: string): SettingsField => ({
  name,
  label,
  type: 'color',
  hint,
});

/** Apparence de tout le site : chaque réglage est une variable de tokens.css. */
const THEME: readonly SettingsSection[] = [
  {
    id: 'colors',
    title: 'Couleurs',
    icon: 'palette',
    description:
      'Couleurs de la charte, utilisées sur toutes les pages (boutons, liens, titres, fonds).',
    fields: [
      color(
        'colors.secondary',
        "Couleur d'accent",
        'Liens, titres, boutons pleins, pied de page, voile des photos.',
      ),
      color(
        'colors.primary',
        'Couleur principale (texte)',
        'Texte courant, contours et fond des boutons au survol.',
      ),
      color(
        'colors.tertiary',
        'Couleur foncée',
        'Survols, fonds sombres et éléments mis en avant.',
      ),
      color('colors.darkGrey', 'Titres', 'Titres des pages et des blocs.'),
      color('colors.mediumGrey', 'Fond clair', 'Bandeaux de titre, encadrés.'),
      color('colors.lightGrey', 'Séparateurs', 'Filets et fonds très clairs.'),
      color('colors.teamTitle', 'Titres de la page Équipe'),
      color('colors.error', 'Erreurs', 'Messages des formulaires.'),
      color('colors.headerBg', "Fond de l'en-tête"),
      {
        name: 'colors.footerBg',
        label: 'Fond du pied de page',
        type: 'color',
        emptyLabel: "Couleur d'accent",
      },
      color('colors.footerText', 'Texte du pied de page'),
      color(
        'colors.browserBar',
        'Barre du navigateur mobile',
        'Teinte de la barre d’adresse sur téléphone (Android).',
      ),
    ],
  },
  {
    id: 'typography',
    title: 'Typographie',
    icon: 'typography',
    fields: [
      {
        name: 'typography.font',
        label: 'Police',
        type: 'select',
        options: Object.entries(FONTS).map(([value, font]) => ({
          value,
          label: font.label,
        })),
        hint: 'Quasimoda est chargée depuis Adobe Fonts ; les autres polices sont celles de l’appareil (plus rapides).',
      },
      range(
        'typography.scale',
        'Taille du texte',
        'scale',
        ' %',
        1,
        'Agrandit ou réduit tous les textes et espacements.',
      ),
      range('typography.bodyWeight', 'Graisse du texte', 'bodyWeight', '', 100),
      range(
        'typography.headingWeight',
        'Graisse des titres',
        'headingWeight',
        '',
        100,
      ),
      range(
        'typography.lineHeight',
        'Interligne des textes',
        'lineHeight',
        '',
        0.05,
      ),
      {
        name: 'typography.uppercase',
        label: 'Boutons et menu en capitales',
        type: 'switch',
      },
      range(
        'typography.letterSpacing',
        'Espacement des lettres (boutons, menu)',
        'letterSpacing',
        ' %',
      ),
    ],
  },
  {
    id: 'shapes',
    title: 'Formes',
    icon: 'shapes',
    description: 'Arrondis et contours. 0 : angles droits (style d’origine).',
    fields: [
      range(
        'shapes.buttonRadius',
        'Arrondi des boutons',
        'buttonRadius',
        ' px',
      ),
      range(
        'shapes.imageRadius',
        'Arrondi des images et vignettes',
        'imageRadius',
        ' px',
      ),
      range(
        'shapes.inputRadius',
        'Arrondi des champs de formulaire',
        'inputRadius',
        ' px',
      ),
      range(
        'shapes.buttonBorder',
        'Épaisseur du contour des boutons',
        'buttonBorder',
        ' px',
      ),
      {
        name: 'shapes.shadow',
        label: 'Ombre des vignettes',
        type: 'select',
        options: [
          { value: 'none', label: 'Aucune' },
          { value: 'light', label: 'Légère' },
          { value: 'strong', label: 'Marquée' },
        ],
      },
    ],
  },
  {
    id: 'effects',
    title: 'Effets',
    icon: 'sparkle',
    fields: [
      {
        name: 'effects.motion',
        label: 'Vitesse des animations',
        type: 'select',
        options: [
          { value: 'none', label: 'Aucune' },
          { value: 'fast', label: 'Rapide' },
          { value: 'normal', label: 'Normale' },
          { value: 'slow', label: 'Lente' },
        ],
        hint: 'Survols, diaporama, menus. Les visiteurs qui limitent les animations dans leur système n’en ont aucune.',
      },
      {
        name: 'effects.buttonHover',
        label: 'Survol des boutons',
        type: 'select',
        options: [
          { value: 'slide', label: 'Remplissage de gauche à droite' },
          { value: 'center', label: 'Remplissage depuis le centre' },
          { value: 'fade', label: 'Fondu' },
        ],
      },
      {
        name: 'effects.cardZoom',
        label: 'Zoom des photos au survol des projets',
        type: 'switch',
      },
      range(
        'effects.overlayOpacity',
        'Voile des photos de l’équipe',
        'overlayOpacity',
        ' %',
        5,
        'Opacité du voile coloré (couleur d’accent) au survol.',
      ),
    ],
  },
  {
    id: 'layout',
    title: 'Mise en page',
    icon: 'layout',
    fields: [
      range(
        'layout.contentWidth',
        'Largeur des textes',
        'contentWidth',
        ' px',
        10,
        'Largeur maximale des textes des pages.',
      ),
      range(
        'layout.contentWideWidth',
        'Largeur des contenus larges',
        'contentWideWidth',
        ' px',
        10,
        'Galeries, colonnes, blocs « larges » des pages.',
      ),
      range(
        'layout.sectionSpace',
        'Marge en haut des pages',
        'sectionSpace',
        ' px',
        1,
      ),
      range('layout.logoHeight', 'Hauteur du logo', 'logoHeight', ' px'),
    ],
  },
  {
    id: 'identity',
    title: 'Logos et icône',
    icon: 'badge',
    description:
      'PNG à fond transparent conseillé. « Image d’origine » rétablit celle du site.',
    fields: [
      {
        name: 'logo',
        label: "Logo de l'en-tête",
        type: 'image',
        defaultSrc: THEME_DEFAULT_IMAGES.logo,
        transparent: true,
      },
      {
        name: 'footerLogo',
        label: 'Logo du pied de page (version claire)',
        type: 'image',
        defaultSrc: THEME_DEFAULT_IMAGES.footerLogo,
        dark: true,
        transparent: true,
      },
      {
        name: 'favicon',
        label: "Icône d'onglet (favicon)",
        type: 'image',
        defaultSrc: THEME_DEFAULT_IMAGES.favicon,
        transparent: true,
        hint: 'Image carrée, 144 × 144 px ou plus.',
      },
    ],
  },
];

export function settingsSchema(
  page: SettingsPage,
  serverRecipient: string,
): readonly SettingsSection[] {
  if (page === 'theme') return THEME;
  return page === 'home' ? HOME : CONTACT(serverRecipient);
}
