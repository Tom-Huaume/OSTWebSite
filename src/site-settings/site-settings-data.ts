import { HOME_CONTENT } from '../home/home.content';
import { HomeContent, PressGroup, Slide } from '../home/home.types';
import { isSafeUrl } from '../site-pages/rich-text';
import { SITE_CONTENT } from '../site/site.content';
import { Link } from '../site/site.types';
import {
  ContactOffice,
  ContactSettings,
  HomeSettings,
  SiteSettings,
} from './site-settings.types';
import { SettingsError } from './settings-error';
import { DEFAULT_THEME, parseTheme, ThemeSettings } from './theme';

export { SettingsError };

export const SETTINGS_LIMITS = {
  short: 200,
  text: 3000,
  slides: 12,
  paragraphs: 10,
  pressGroups: 10,
  articles: 20,
  sections: 6,
  links: 12,
  offices: 8,
  addressLines: 5,
  minProjects: 0,
  maxProjects: 24,
} as const;

/* ---------- Lecture tolérante, validation stricte ---------- */

type Json = Record<string, unknown>;

function object(value: unknown, label: string): Json {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new SettingsError(`${label} : contenu invalide`);
  }
  return value as Json;
}

function list(value: unknown, label: string, max: number): unknown[] {
  const items = Array.isArray(value) ? value : [];
  if (items.length > max) {
    throw new SettingsError(`${label} : ${max} éléments au maximum`);
  }
  return items;
}

function text(
  value: unknown,
  label: string,
  {
    max = SETTINGS_LIMITS.short as number,
    multiline = false,
    required = false,
  }: { max?: number; multiline?: boolean; required?: boolean } = {},
): string {
  if (value !== undefined && value !== null && typeof value !== 'string') {
    throw new SettingsError(`${label} : texte attendu`);
  }
  const raw = typeof value === 'string' ? value : '';
  const clean = multiline
    ? raw.replace(/\r\n?/g, '\n').trim()
    : raw.replace(/\s+/g, ' ').trim();
  if (clean.length > max) {
    throw new SettingsError(`${label} : ${max} caractères maximum`);
  }
  if (required && !clean) {
    throw new SettingsError(`${label} : obligatoire`);
  }
  return clean;
}

function link(value: unknown, label: string, required = true): string {
  const url = text(value, label, { max: 500, required });
  if (url && !isSafeUrl(url)) {
    throw new SettingsError(
      `${label} : adresse invalide (https://…, /page/, mailto: ou tel:)`,
    );
  }
  return url;
}

const EMAIL = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/;

function email(value: unknown, label: string): string {
  const address = text(value, label, { max: 254 });
  if (address && !EMAIL.test(address)) {
    throw new SettingsError(`${label} : adresse e-mail invalide`);
  }
  return address;
}

/** Images de l'accueil : livrées avec le site ou importées. */
const SITE_IMAGE =
  /^\/(?:public\/images\/[\w-]+(?:\/[\w.-]+)*\.(?:jpe?g|png|webp)|uploads\/site\/[a-f0-9-]{36}\.(?:jpg|png|webp))$/i;

export function isSiteImage(src: string): boolean {
  return SITE_IMAGE.test(src) && !src.split('/').includes('..');
}

export function isUploadedSiteImage(src: string): boolean {
  return src.startsWith('/uploads/site/') && isSiteImage(src);
}

function image(value: unknown, label: string): string {
  const src = text(value, label, { max: 300, required: true });
  if (!isSiteImage(src)) throw new SettingsError(`${label} : image invalide`);
  return src;
}

function paragraphs(value: unknown, label: string): string[] {
  return list(value, label, SETTINGS_LIMITS.paragraphs)
    .map((item, i) =>
      text(item, `${label} ${i + 1}`, {
        max: SETTINGS_LIMITS.text,
        multiline: true,
      }),
    )
    .filter(Boolean);
}

function parseLink(value: unknown, label: string): Link {
  const item = object(value, label);
  return {
    label: text(item.label, `${label}, libellé`, { required: true }),
    path: link(item.path, `${label}, lien`),
  };
}

/* ---------- Accueil ---------- */

export function parseHomeSettings(value: unknown): HomeSettings {
  const home = object(value, 'Accueil');
  const show =
    typeof home.show === 'object' && home.show !== null
      ? (home.show as Json)
      : {};
  const visible = (key: string) => show[key] !== false;

  const slides: Slide[] = list(
    home.slides,
    'Diaporama',
    SETTINGS_LIMITS.slides,
  ).map((value, i) => {
    const slide = object(value, `Diapositive ${i + 1}`);
    return {
      title: text(slide.title, `Diapositive ${i + 1}, titre`, {
        required: true,
      }),
      path: link(slide.path, `Diapositive ${i + 1}, lien`),
      imageSrc: image(slide.imageSrc, `Diapositive ${i + 1}, image`),
    };
  });

  const intro = object(home.intro ?? {}, 'Présentation');
  const news = object(home.news ?? {}, 'Actualités');
  const press: PressGroup[] = list(
    news.press,
    'Parutions presse',
    SETTINGS_LIMITS.pressGroups,
  ).map((value, i) => {
    const group = object(value, `Publication ${i + 1}`);
    return {
      publication: text(group.publication, `Publication ${i + 1}, nom`, {
        required: true,
      }),
      articles: list(
        group.articles,
        `Publication ${i + 1}, articles`,
        SETTINGS_LIMITS.articles,
      ).map((article, j) =>
        parseLink(article, `Publication ${i + 1}, article ${j + 1}`),
      ),
    };
  });
  const projects = object(home.projects ?? {}, 'Projets');
  const latestCount = Number(projects.latestCount);
  const keywords = object(home.keywords ?? {}, 'En quelques mots');
  const associations = object(keywords.associations ?? {}, 'Associatif');
  const badge = object(associations.badge ?? {}, 'Badge');
  const fallbackBadge = HOME_CONTENT.keywords.associations.badge;

  const content: HomeContent = {
    title: text(home.title, "Titre de l'onglet", { required: true }),
    seoHeading: text(home.seoHeading, 'Titre de référencement', {
      required: true,
    }),
    slides,
    intro: {
      title: text(intro.title, 'Présentation, titre'),
      text: text(intro.text, 'Présentation, texte', {
        max: SETTINGS_LIMITS.text,
        multiline: true,
      }),
    },
    news: {
      title: text(news.title, 'Actualités, titre'),
      paragraphs: paragraphs(news.paragraphs, 'Actualités, paragraphe'),
      pressIntro: text(news.pressIntro, 'Actualités, introduction presse'),
      press,
      allPressLink: {
        label: text(
          object(news.allPressLink ?? {}, 'Lien presse').label,
          'Lien « tous les projets parus », libellé',
        ),
        path:
          link(
            object(news.allPressLink ?? {}, 'Lien presse').path,
            'Lien « tous les projets parus »',
            false,
          ) || '/projets/',
      },
    },
    projects: {
      title: text(projects.title, 'Projets, titre'),
      searchLink: {
        label:
          text(
            object(projects.searchLink ?? {}, 'Lien').label,
            'Projets, libellé du bouton',
          ) || 'Projets par critère',
        path: '/projets/',
      },
      latestCount: Number.isInteger(latestCount)
        ? Math.min(
            SETTINGS_LIMITS.maxProjects,
            Math.max(SETTINGS_LIMITS.minProjects, latestCount),
          )
        : HOME_CONTENT.projects.latestCount,
    },
    keywords: {
      title: text(keywords.title, 'En quelques mots, titre'),
      text: text(keywords.text, 'En quelques mots, texte', {
        max: SETTINGS_LIMITS.text,
        multiline: true,
      }),
      sections: list(
        keywords.sections,
        'En quelques mots, rubriques',
        SETTINGS_LIMITS.sections,
      ).map((value, i) => {
        const section = object(value, `Rubrique ${i + 1}`);
        return {
          title: text(section.title, `Rubrique ${i + 1}, titre`, {
            required: true,
          }),
          text: text(section.text, `Rubrique ${i + 1}, texte`, {
            max: SETTINGS_LIMITS.text,
            multiline: true,
          }),
        };
      }),
      associations: {
        title: text(associations.title, 'Associatif, titre'),
        intro: text(associations.intro, 'Associatif, introduction'),
        links: list(
          associations.links,
          'Associatif, liens',
          SETTINGS_LIMITS.links,
        ).map((value, i) => {
          const item = object(value, `Association ${i + 1}`);
          return {
            label: text(item.label, `Association ${i + 1}, nom`, {
              required: true,
            }),
            url: link(item.url, `Association ${i + 1}, lien`),
          };
        }),
        badge: {
          label: text(badge.label, 'Badge, libellé'),
          url: link(badge.url, 'Badge, lien', false),
          // Image du badge : celle du site (non modifiable ici).
          image: fallbackBadge.image,
        },
      },
    },
  };

  return {
    ...content,
    show: {
      slider: visible('slider'),
      intro: visible('intro'),
      news: visible('news'),
      projects: visible('projects'),
      map: visible('map'),
      keywords: visible('keywords'),
    },
  };
}

/* ---------- Contact ---------- */

export const DEFAULT_CONFIRMATION =
  'Merci de nous avoir contactés ! Nous vous contacterons très bientôt.';

export function parseContactSettings(value: unknown): ContactSettings {
  const contact = object(value, 'Contact');
  const offices: ContactOffice[] = list(
    contact.offices,
    'Agences',
    SETTINGS_LIMITS.offices,
  ).map((value, i) => {
    const office = object(value, `Agence ${i + 1}`);
    const lines = Array.isArray(office.addressLines)
      ? office.addressLines
      : typeof office.addressLines === 'string'
        ? office.addressLines.split('\n')
        : [];
    return {
      name: text(office.name, `Agence ${i + 1}, nom`, { required: true }),
      addressLines: list(
        lines,
        `Agence ${i + 1}, adresse`,
        SETTINGS_LIMITS.addressLines,
      )
        .map((line, j) => text(line, `Agence ${i + 1}, ligne ${j + 1}`))
        .filter(Boolean),
      phone: text(office.phone, `Agence ${i + 1}, téléphone`, { max: 30 }),
      email: email(office.email, `Agence ${i + 1}, e-mail`),
    };
  });
  return {
    title: text(contact.title, 'Titre de la page', { required: true }),
    intro: text(contact.intro, "Texte d'introduction", {
      max: SETTINGS_LIMITS.text,
      multiline: true,
    }),
    confirmation:
      text(contact.confirmation, 'Message de confirmation', { max: 500 }) ||
      DEFAULT_CONFIRMATION,
    recipient: email(contact.recipient, 'Destinataire des messages'),
    showOffices: contact.showOffices === true,
    offices,
  };
}

/* ---------- Fichier complet ---------- */

export const DEFAULT_HOME: HomeSettings = {
  ...HOME_CONTENT,
  show: {
    slider: true,
    intro: true,
    news: true,
    projects: true,
    map: true,
    keywords: true,
  },
};

export const DEFAULT_CONTACT: ContactSettings = {
  title: 'Contact',
  intro: '',
  confirmation: DEFAULT_CONFIRMATION,
  recipient: '',
  showOffices: false,
  offices: SITE_CONTENT.footer.offices.map((office) => ({
    name: office.name,
    addressLines: office.addressLines,
    phone: '',
    email: '',
  })),
};

export const DEFAULT_SETTINGS: SiteSettings = {
  home: DEFAULT_HOME,
  contact: DEFAULT_CONTACT,
  theme: DEFAULT_THEME,
  versions: { home: '', contact: '', theme: '' },
};

/** Apparence : logo et icône d'onglet livrés avec le site ou importés (PNG/JPEG/WebP). */
export function parseThemeSettings(value: unknown): ThemeSettings {
  return parseTheme(value, isSiteImage);
}

export function parseSiteSettings(value: unknown): SiteSettings {
  const root = object(value, 'site-settings.json');
  const versions =
    typeof root.versions === 'object' && root.versions !== null
      ? (root.versions as Json)
      : {};
  return {
    home: root.home === undefined ? DEFAULT_HOME : parseHomeSettings(root.home),
    contact:
      root.contact === undefined
        ? DEFAULT_CONTACT
        : parseContactSettings(root.contact),
    theme:
      root.theme === undefined ? DEFAULT_THEME : parseThemeSettings(root.theme),
    versions: {
      home: typeof versions.home === 'string' ? versions.home : '',
      contact: typeof versions.contact === 'string' ? versions.contact : '',
      theme: typeof versions.theme === 'string' ? versions.theme : '',
    },
  };
}

/** Images importées utilisées par l'apparence (logo, icône d'onglet). */
export function themeImages(theme: ThemeSettings): string[] {
  return [theme.logo, theme.favicon].filter(
    (src): src is string => src !== null && isUploadedSiteImage(src),
  );
}

/** Images importées utilisées par l'accueil. */
export function homeImages(home: HomeSettings): string[] {
  return home.slides.map((slide) => slide.imageSrc).filter(isUploadedSiteImage);
}
