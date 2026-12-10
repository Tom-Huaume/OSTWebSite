import { SettingsError } from './settings-error';

/**
 * Apparence du site public, réglée dans l'administration (menu Apparence).
 * Chaque réglage redéfinit une variable de public/site/css/tokens.css ; le
 * CSS est généré ici, à partir de valeurs validées uniquement (couleurs
 * #rrggbb, nombres bornés, listes fermées) : rien de saisi n'est recopié tel
 * quel dans la feuille de style.
 */

export const FONTS = {
  quasimoda: {
    label: 'Quasimoda (police d’origine)',
    stack: 'quasimoda, sans-serif',
  },
  system: {
    label: 'Police du système',
    stack: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
  },
  helvetica: {
    label: 'Helvetica / Arial',
    stack: "'Helvetica Neue', Helvetica, Arial, sans-serif",
  },
  verdana: { label: 'Verdana', stack: 'Verdana, Geneva, sans-serif' },
  trebuchet: {
    label: 'Trebuchet',
    stack: "'Trebuchet MS', 'Lucida Grande', sans-serif",
  },
  georgia: {
    label: 'Georgia (serif)',
    stack: "Georgia, 'Times New Roman', serif",
  },
} as const;

const SHADOWS = {
  none: 'none',
  light: '0 2px 8px rgb(0 0 0 / 12%)',
  strong: '0 10px 28px rgb(0 0 0 / 22%)',
} as const;

const MOTION = { none: 0, fast: 0.5, normal: 1, slow: 1.6 } as const;

/** Survol des boutons : fond qui glisse, s'ouvre du centre ou apparaît. */
const BUTTON_HOVER = {
  slide: { scale: 0, opacity: 1, origin: 'left center' },
  center: { scale: 0, opacity: 1, origin: 'center' },
  fade: { scale: 1, opacity: 0, origin: 'center' },
} as const;

export type FontKey = keyof typeof FONTS;
export type ShadowKey = keyof typeof SHADOWS;
export type MotionKey = keyof typeof MOTION;
export type ButtonHoverKey = keyof typeof BUTTON_HOVER;

export interface ThemeColors {
  readonly secondary: string;
  readonly primary: string;
  readonly tertiary: string;
  readonly darkGrey: string;
  readonly mediumGrey: string;
  readonly lightGrey: string;
  readonly teamTitle: string;
  readonly error: string;
  readonly headerBg: string;
  /** Vide : couleur d'accent. */
  readonly footerBg: string;
  readonly footerText: string;
  readonly browserBar: string;
}

export interface ThemeSettings {
  readonly colors: ThemeColors;
  readonly typography: {
    readonly font: FontKey;
    /** Pourcentage de la taille d'origine. */
    readonly scale: number;
    readonly bodyWeight: number;
    readonly headingWeight: number;
    readonly lineHeight: number;
    readonly uppercase: boolean;
    /** Espacement des lettres des boutons et du menu, en centièmes d'em. */
    readonly letterSpacing: number;
  };
  readonly shapes: {
    readonly buttonRadius: number;
    readonly imageRadius: number;
    readonly inputRadius: number;
    readonly buttonBorder: number;
    readonly shadow: ShadowKey;
  };
  readonly effects: {
    readonly motion: MotionKey;
    readonly buttonHover: ButtonHoverKey;
    readonly cardZoom: boolean;
    readonly overlayOpacity: number;
  };
  readonly layout: {
    readonly contentWidth: number;
    readonly contentWideWidth: number;
    /** Marge en haut du contenu, en dixièmes de rem (60 = 6rem). */
    readonly sectionSpace: number;
    /** Hauteur du logo de l'en-tête, en px. */
    readonly logoHeight: number;
  };
  /** Logos et icône d'onglet importés ; null : ceux du site. */
  readonly logo: string | null;
  /** Logo clair du pied de page (posé sur la couleur du pied de page). */
  readonly footerLogo: string | null;
  readonly favicon: string | null;
}

/** Images livrées avec le site, utilisées tant qu'aucune n'est importée. */
export const THEME_DEFAULT_IMAGES = {
  logo: '/public/images/logo.png',
  footerLogo: '/public/images/logo-white.png',
  favicon: '/public/images/favicon/favicon.png',
} as const;

export const DEFAULT_THEME: ThemeSettings = {
  colors: {
    secondary: '#0086cb',
    primary: '#9b9b9b',
    tertiary: '#163d76',
    darkGrey: '#575c63',
    mediumGrey: '#edf0f4',
    lightGrey: '#f5f5f5',
    teamTitle: '#173e5c',
    error: '#f02c2c',
    headerBg: '#ffffff',
    footerBg: '',
    footerText: '#ffffff',
    browserBar: '#163d76',
  },
  typography: {
    font: 'quasimoda',
    scale: 100,
    bodyWeight: 400,
    headingWeight: 300,
    lineHeight: 1.6,
    uppercase: true,
    letterSpacing: 0,
  },
  shapes: {
    buttonRadius: 0,
    imageRadius: 0,
    inputRadius: 0,
    buttonBorder: 1,
    shadow: 'none',
  },
  effects: {
    motion: 'normal',
    buttonHover: 'slide',
    cardZoom: false,
    overlayOpacity: 60,
  },
  layout: {
    contentWidth: 870,
    contentWideWidth: 1090,
    sectionSpace: 60,
    logoHeight: 62,
  },
  logo: null,
  footerLogo: null,
  favicon: null,
};

/** Bornes des réglages numériques (reprises par le formulaire). */
export const THEME_LIMITS = {
  scale: [85, 125],
  bodyWeight: [300, 600],
  headingWeight: [200, 700],
  lineHeight: [1.2, 2.2],
  letterSpacing: [0, 20],
  buttonRadius: [0, 40],
  imageRadius: [0, 32],
  inputRadius: [0, 16],
  buttonBorder: [0, 4],
  overlayOpacity: [0, 95],
  contentWidth: [600, 1200],
  contentWideWidth: [800, 1600],
  sectionSpace: [20, 140],
  logoHeight: [30, 120],
} as const satisfies Record<string, readonly [number, number]>;

type Json = Record<string, unknown>;
const HEX = /^#[0-9a-f]{6}$/i;

function group(value: unknown): Json {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Json)
    : {};
}

function color(
  value: unknown,
  fallback: string,
  label: string,
  optional = false,
): string {
  if (value === undefined || value === null) return fallback;
  if (typeof value !== 'string')
    throw new SettingsError(`${label} : couleur invalide`);
  const hex = value.trim().toLowerCase();
  if (optional && hex === '') return '';
  if (!HEX.test(hex))
    throw new SettingsError(`${label} : couleur invalide (format #rrggbb)`);
  return hex;
}

function number(
  value: unknown,
  key: keyof typeof THEME_LIMITS,
  fallback: number,
  step = 1,
): number {
  const raw = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(raw)) return fallback;
  const [min, max] = THEME_LIMITS[key];
  const rounded = Math.round(raw / step) * step;
  return Math.min(max, Math.max(min, Number(rounded.toFixed(2))));
}

function choice<T extends string>(
  value: unknown,
  allowed: Record<T, unknown>,
  fallback: T,
): T {
  // hasOwn : « constructor », « toString »… ne sont pas des choix.
  return typeof value === 'string' && Object.hasOwn(allowed, value)
    ? (value as T)
    : fallback;
}

function bool(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

/** Valide les réglages d'apparence (champ absent : valeur d'origine). */
export function parseTheme(
  value: unknown,
  isImage: (src: string) => boolean,
): ThemeSettings {
  const root = group(value);
  const c = group(root.colors);
  const t = group(root.typography);
  const s = group(root.shapes);
  const e = group(root.effects);
  const l = group(root.layout);
  const d = DEFAULT_THEME;
  const image = (raw: unknown, label: string): string | null => {
    if (raw === null || raw === undefined || raw === '') return null;
    if (typeof raw !== 'string' || !isImage(raw)) {
      throw new SettingsError(`${label} : image invalide`);
    }
    return raw;
  };
  return {
    colors: {
      secondary: color(c.secondary, d.colors.secondary, "Couleur d'accent"),
      primary: color(c.primary, d.colors.primary, 'Couleur du texte'),
      tertiary: color(c.tertiary, d.colors.tertiary, 'Couleur foncée'),
      darkGrey: color(c.darkGrey, d.colors.darkGrey, 'Couleur des titres'),
      mediumGrey: color(c.mediumGrey, d.colors.mediumGrey, 'Fond clair'),
      lightGrey: color(c.lightGrey, d.colors.lightGrey, 'Séparateurs'),
      teamTitle: color(
        c.teamTitle,
        d.colors.teamTitle,
        'Titres de la page Équipe',
      ),
      error: color(c.error, d.colors.error, 'Couleur des erreurs'),
      headerBg: color(c.headerBg, d.colors.headerBg, "Fond de l'en-tête"),
      footerBg: color(
        c.footerBg,
        d.colors.footerBg,
        'Fond du pied de page',
        true,
      ),
      footerText: color(
        c.footerText,
        d.colors.footerText,
        'Texte du pied de page',
      ),
      browserBar: color(
        c.browserBar,
        d.colors.browserBar,
        'Barre du navigateur mobile',
      ),
    },
    typography: {
      font: choice(t.font, FONTS, d.typography.font),
      scale: number(t.scale, 'scale', d.typography.scale),
      bodyWeight: number(
        t.bodyWeight,
        'bodyWeight',
        d.typography.bodyWeight,
        100,
      ),
      headingWeight: number(
        t.headingWeight,
        'headingWeight',
        d.typography.headingWeight,
        100,
      ),
      lineHeight: number(
        t.lineHeight,
        'lineHeight',
        d.typography.lineHeight,
        0.05,
      ),
      uppercase: bool(t.uppercase, d.typography.uppercase),
      letterSpacing: number(
        t.letterSpacing,
        'letterSpacing',
        d.typography.letterSpacing,
      ),
    },
    shapes: {
      buttonRadius: number(
        s.buttonRadius,
        'buttonRadius',
        d.shapes.buttonRadius,
      ),
      imageRadius: number(s.imageRadius, 'imageRadius', d.shapes.imageRadius),
      inputRadius: number(s.inputRadius, 'inputRadius', d.shapes.inputRadius),
      buttonBorder: number(
        s.buttonBorder,
        'buttonBorder',
        d.shapes.buttonBorder,
      ),
      shadow: choice(s.shadow, SHADOWS, d.shapes.shadow),
    },
    effects: {
      motion: choice(e.motion, MOTION, d.effects.motion),
      buttonHover: choice(e.buttonHover, BUTTON_HOVER, d.effects.buttonHover),
      cardZoom: bool(e.cardZoom, d.effects.cardZoom),
      overlayOpacity: number(
        e.overlayOpacity,
        'overlayOpacity',
        d.effects.overlayOpacity,
      ),
    },
    layout: {
      contentWidth: number(
        l.contentWidth,
        'contentWidth',
        d.layout.contentWidth,
        10,
      ),
      contentWideWidth: number(
        l.contentWideWidth,
        'contentWideWidth',
        d.layout.contentWideWidth,
        10,
      ),
      sectionSpace: number(
        l.sectionSpace,
        'sectionSpace',
        d.layout.sectionSpace,
      ),
      logoHeight: number(l.logoHeight, 'logoHeight', d.layout.logoHeight),
    },
    logo: image(root.logo, 'Logo'),
    footerLogo: image(root.footerLogo, 'Logo du pied de page'),
    favicon: image(root.favicon, "Icône d'onglet"),
  };
}

/**
 * Bloc :root qui redéfinit les variables de tokens.css. Valeurs déjà
 * validées : aucune ne peut fermer la règle ni la balise <style>.
 */
export function themeCss(theme: ThemeSettings): string {
  const { colors: c, typography: t, shapes: s, effects: e, layout: l } = theme;
  const hover = BUTTON_HOVER[e.buttonHover];
  const vars: Record<string, string | number> = {
    '--color-secondary': c.secondary,
    '--color-primary': c.primary,
    '--color-tertiary': c.tertiary,
    '--color-dark-grey': c.darkGrey,
    '--color-medium-grey': c.mediumGrey,
    '--color-light-grey': c.lightGrey,
    '--color-team-title': c.teamTitle,
    '--color-error': c.error,
    '--color-header-bg': c.headerBg,
    '--color-footer-bg': c.footerBg || 'var(--color-secondary)',
    '--color-footer-text': c.footerText,
    '--color-browser-bar': c.browserBar,
    '--font-family': FONTS[t.font].stack,
    '--font-scale': t.scale / 100,
    '--font-weight-body': t.bodyWeight,
    '--font-weight-heading': t.headingWeight,
    '--line-height': t.lineHeight,
    '--text-transform-ui': t.uppercase ? 'uppercase' : 'none',
    '--letter-spacing-ui': `${t.letterSpacing / 100}em`,
    '--radius-button': `${s.buttonRadius}px`,
    '--radius-image': `${s.imageRadius}px`,
    '--radius-input': `${s.inputRadius}px`,
    '--border-width-button': `${s.buttonBorder}px`,
    '--shadow-card': SHADOWS[s.shadow],
    '--motion': MOTION[e.motion],
    '--btn-fx-scale': hover.scale,
    '--btn-fx-opacity': hover.opacity,
    '--btn-fx-origin': hover.origin,
    '--card-hover-zoom': e.cardZoom ? 1.06 : 1,
    '--overlay-opacity': `${e.overlayOpacity}%`,
    '--content-width': `${l.contentWidth}px`,
    '--content-wide-width': `${l.contentWideWidth}px`,
    '--section-space': `${l.sectionSpace / 10}rem`,
    '--logo-height': `${l.logoHeight / 10}rem`,
    // Chemin validé (isSiteImage : /public/images/… ou /uploads/site/<uuid>) :
    // ni guillemet, ni parenthèse, ni espace.
    '--footer-logo': `url('${theme.footerLogo ?? THEME_DEFAULT_IMAGES.footerLogo}')`,
  };
  const body = Object.entries(vars)
    .map(([name, val]) => `${name}:${val}`)
    .join(';');
  return `:root{${body}}`;
}
