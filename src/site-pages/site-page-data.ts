import { randomUUID } from 'crypto';
import { isMediaPath } from '../shared/media';
import { SITE_ROUTES } from '../site/site-routes';
import { isSafeUrl } from './rich-text';
import {
  BlockLayout,
  BlockType,
  Column,
  FaqItem,
  PageBlock,
  Stat,
  PageHeading,
  SitePage,
  SitePages,
} from './site-page.types';
import { parseVideoUrl } from './video';

/** Contenu refusé (message affiché tel quel à l'administrateur). */
export class PageDataError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PageDataError';
  }
}

export const PAGE_LIMITS = {
  title: 120,
  slug: 80,
  description: 300,
  menuLabel: 40,
  shortText: 200,
  text: 10000,
  blocks: 60,
  galleryImages: 60,
  minColumns: 2,
  maxColumns: 4,
  minProjects: 3,
  maxProjects: 12,
  intro: 600,
  url: 500,
  minStats: 2,
  maxStats: 4,
  maxFaq: 20,
} as const;

/**
 * Adresses déjà prises par le site (pages, dossiers de fichiers, administration)
 * : une page créée ne peut pas les masquer. Compétences et Recrutement sont
 * elles-mêmes des pages de l'éditeur (voir default-pages.ts).
 */
export const RESERVED_PAGE_SLUGS: ReadonlySet<string> = new Set([
  ...[SITE_ROUTES.projects, SITE_ROUTES.team, SITE_ROUTES.contact].map((path) =>
    path.replace(/\//g, ''),
  ),
  'projet',
  'admin',
  'public',
  'medias',
  'uploads',
  'favicon.ico',
  'robots.txt',
]);

export const PAGE_SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Images acceptées : importées pour les pages, du site ou des médias. */
const UPLOADED_PAGE_IMAGE =
  /^\/uploads\/pages\/[a-f0-9-]{36}\.(?:jpg|png|webp)$/;
const PUBLIC_IMAGE =
  /^\/public\/images\/[\w-]+(?:\/[\w.-]+)*\.(?:jpe?g|png|webp|gif|svg)$/i;

export function isPageImage(src: string): boolean {
  if (src.split('/').includes('..')) return false;
  if (UPLOADED_PAGE_IMAGE.test(src) || PUBLIC_IMAGE.test(src)) return true;
  return (
    src.startsWith('/medias/') && isMediaPath(src.slice('/medias/'.length))
  );
}

export function isUploadedPageImage(src: string): boolean {
  return UPLOADED_PAGE_IMAGE.test(src);
}

/* ---------- Lecture tolérante, validation stricte ---------- */

type Json = Record<string, unknown>;

function object(value: unknown, what: string): Json {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new PageDataError(`${what} : contenu invalide`);
  }
  return value as Json;
}

function text(
  value: unknown,
  max: number,
  label: string,
  { multiline = false } = {},
): string {
  if (value === undefined || value === null) return '';
  if (typeof value !== 'string') {
    throw new PageDataError(`${label} : texte attendu`);
  }
  const clean = multiline
    ? value.replace(/\r\n?/g, '\n').trim()
    : value.replace(/\s+/g, ' ').trim();
  if (clean.length > max) {
    throw new PageDataError(`${label} : ${max} caractères maximum`);
  }
  return clean;
}

function choice<T extends string>(
  value: unknown,
  allowed: readonly T[],
  fallback: T,
): T {
  return allowed.includes(value as T) ? (value as T) : fallback;
}

function image(value: unknown, label: string): string | null {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value !== 'string' || !isPageImage(value)) {
    throw new PageDataError(`${label} : image invalide`);
  }
  return value;
}

function url(value: unknown, label: string): string {
  const link = text(value, PAGE_LIMITS.url, label);
  if (link && !isSafeUrl(link)) {
    throw new PageDataError(
      `${label} : adresse invalide (https://…, /page/, mailto: ou tel:)`,
    );
  }
  return link;
}

const BLOCK_ID = /^[\w-]{1,40}$/;

function blockId(value: unknown): string {
  return typeof value === 'string' && BLOCK_ID.test(value)
    ? value
    : newBlockId();
}

export function newBlockId(): string {
  return randomUUID().slice(0, 8);
}

export const BLOCK_LABELS: Record<BlockType, string> = {
  heading: 'Titre',
  text: 'Texte',
  titleText: 'Titre + texte',
  image: 'Image',
  imageText: 'Image + texte',
  columns: 'Colonnes',
  gallery: 'Galerie',
  video: 'Vidéo',
  quote: 'Citation',
  stats: 'Chiffres clés',
  faq: 'Questions / réponses',
  callout: "Bandeau d'appel",
  button: 'Bouton',
  projects: 'Projets',
  spacer: 'Espace',
};

const WIDTHS = ['auto', 'narrow', 'normal', 'wide', 'full'] as const;
const BACKGROUNDS = ['none', 'light', 'blue', 'dark'] as const;
const SPACINGS = ['none', 'small', 'normal', 'large'] as const;

/**
 * Disposition d'un bloc. Reprend les anciens réglages propres à certains blocs
 * (alignement d'un titre ou d'un bouton, largeur d'une image).
 */
function parseLayout(item: Json): BlockLayout {
  const raw =
    typeof item.layout === 'object' && item.layout !== null
      ? (item.layout as Json)
      : {};
  return {
    width: choice(raw.width, WIDTHS, item.width === 'wide' ? 'wide' : 'auto'),
    align: choice(
      raw.align,
      ['left', 'center'],
      item.align === 'center' ? 'center' : 'left',
    ),
    background: choice(raw.background, BACKGROUNDS, 'none'),
    spacing: choice(raw.spacing, SPACINGS, 'normal'),
  };
}

function list(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

export const BLOCK_TYPES = Object.keys(BLOCK_LABELS) as BlockType[];

function parseBlock(value: unknown, index: number): PageBlock {
  const item = object(value, `Bloc ${index + 1}`);
  const type = item.type as BlockType;
  if (!BLOCK_TYPES.includes(type)) {
    throw new PageDataError(`Bloc ${index + 1} : type inconnu`);
  }
  const label = `${BLOCK_LABELS[type]} (bloc ${index + 1})`;
  const id = blockId(item.id);
  const layout = parseLayout(item);
  const short = (v: unknown, name: string) =>
    text(v, PAGE_LIMITS.shortText, `${label}, ${name}`);
  const long = (v: unknown, name: string) =>
    text(v, PAGE_LIMITS.text, `${label}, ${name}`, { multiline: true });

  switch (type) {
    case 'heading':
      return {
        type,
        id,
        layout,
        text: short(item.text, 'texte'),
        level: item.level === 3 ? 3 : 2,
      };
    case 'text':
      return { type, id, layout, text: long(item.text, 'texte') };
    case 'titleText':
      return {
        type,
        id,
        layout,
        title: short(item.title, 'titre'),
        text: long(item.text, 'texte'),
      };
    case 'image':
      return {
        type,
        id,
        layout,
        image: image(item.image, label),
        caption: short(item.caption, 'légende'),
      };
    case 'imageText':
      return {
        type,
        id,
        layout,
        image: image(item.image, label),
        title: short(item.title, 'titre'),
        text: long(item.text, 'texte'),
        imageSide: choice(item.imageSide, ['left', 'right'], 'left'),
        imageWidth: choice(
          item.imageWidth,
          ['third', 'half', 'twoThirds'],
          'half',
        ),
        verticalAlign: choice(item.verticalAlign, ['top', 'center'], 'center'),
      };
    case 'columns': {
      const raw = Array.isArray(item.columns) ? item.columns : [];
      const columns: Column[] = raw.map((column, i) => {
        const col = object(column, `${label}, colonne ${i + 1}`);
        return {
          title: short(col.title, `colonne ${i + 1}, titre`),
          text: long(col.text, `colonne ${i + 1}, texte`),
        };
      });
      if (
        columns.length < PAGE_LIMITS.minColumns ||
        columns.length > PAGE_LIMITS.maxColumns
      ) {
        throw new PageDataError(
          `${label} : de ${PAGE_LIMITS.minColumns} à ${PAGE_LIMITS.maxColumns} colonnes`,
        );
      }
      return { type, id, layout, columns };
    }
    case 'gallery': {
      const raw = Array.isArray(item.images) ? item.images : [];
      if (raw.length > PAGE_LIMITS.galleryImages) {
        throw new PageDataError(
          `${label} : ${PAGE_LIMITS.galleryImages} photos maximum`,
        );
      }
      return {
        type,
        id,
        layout,
        title: short(item.title, 'titre'),
        images: raw
          .map((src, i) => image(src, `${label}, photo ${i + 1}`) as string)
          .filter(Boolean),
      };
    }
    case 'button':
      return {
        type,
        id,
        layout,
        label: short(item.label, 'libellé'),
        url: url(item.url, `${label}, lien`),
        style: choice(item.style, ['outline', 'filled'], 'outline'),
      };
    case 'projects': {
      const count = Number(item.count);
      return {
        type,
        id,
        layout,
        title: short(item.title, 'titre'),
        count: Number.isInteger(count)
          ? Math.min(
              PAGE_LIMITS.maxProjects,
              Math.max(PAGE_LIMITS.minProjects, count),
            )
          : 6,
        projectType:
          typeof item.projectType === 'string' && item.projectType
            ? item.projectType
            : null,
      };
    }
    case 'spacer':
      return {
        type,
        id,
        layout,
        size: choice(item.size, ['small', 'medium', 'large'], 'medium'),
        line: item.line === true,
      };
    case 'video': {
      const link = text(item.url, PAGE_LIMITS.url, `${label}, lien`);
      if (link && !parseVideoUrl(link)) {
        throw new PageDataError(
          `${label} : lien non reconnu (YouTube ou Vimeo, ex. https://www.youtube.com/watch?v=…)`,
        );
      }
      return {
        type,
        id,
        layout,
        url: link,
        caption: short(item.caption, 'légende'),
      };
    }
    case 'quote':
      return {
        type,
        id,
        layout,
        text: long(item.text, 'citation'),
        author: short(item.author, 'auteur'),
        role: short(item.role, 'fonction'),
      };
    case 'stats': {
      const items: Stat[] = list(item.items).map((value, i) => {
        const stat = object(value, `${label}, chiffre ${i + 1}`);
        return {
          value: text(stat.value, 30, `${label}, chiffre ${i + 1}`),
          label: short(stat.label, `chiffre ${i + 1}, libellé`),
        };
      });
      if (
        items.length < PAGE_LIMITS.minStats ||
        items.length > PAGE_LIMITS.maxStats
      ) {
        throw new PageDataError(
          `${label} : de ${PAGE_LIMITS.minStats} à ${PAGE_LIMITS.maxStats} chiffres`,
        );
      }
      return { type, id, layout, items };
    }
    case 'faq': {
      const items: FaqItem[] = list(item.items).map((value, i) => {
        const entry = object(value, `${label}, question ${i + 1}`);
        return {
          question: short(entry.question, `question ${i + 1}`),
          answer: long(entry.answer, `réponse ${i + 1}`),
        };
      });
      if (items.length === 0 || items.length > PAGE_LIMITS.maxFaq) {
        throw new PageDataError(
          `${label} : de 1 à ${PAGE_LIMITS.maxFaq} questions`,
        );
      }
      return { type, id, layout, title: short(item.title, 'titre'), items };
    }
    case 'callout':
      return {
        type,
        id,
        layout,
        title: short(item.title, 'titre'),
        text: long(item.text, 'texte'),
        buttonLabel: short(item.buttonLabel, 'libellé du bouton'),
        buttonUrl: url(item.buttonUrl, `${label}, lien du bouton`),
      };
  }
}

function parseHeading(value: unknown): PageHeading {
  const heading = value === undefined ? {} : object(value, 'Bandeau');
  return {
    style: choice(heading.style, ['simple', 'image'], 'simple'),
    intro: text(
      heading.intro,
      PAGE_LIMITS.intro,
      "Bandeau, texte d'introduction",
      {
        multiline: true,
      },
    ),
    image: image(heading.image, 'Bandeau'),
  };
}

/** Champs saisis d'une page (l'identifiant et la date viennent du serveur). */
export type PageContent = Omit<SitePage, 'id' | 'updatedAt'>;

/** Valide le contenu envoyé par l'éditeur (ou lu dans le fichier). */
export function parsePageContent(value: unknown): PageContent {
  const page = object(value, 'Page');
  const title = text(page.title, PAGE_LIMITS.title, 'Titre de la page');
  if (!title) throw new PageDataError('Le titre de la page est obligatoire');
  const slug = text(page.slug, PAGE_LIMITS.slug, 'Adresse');
  checkSlugFormat(slug);
  const blocks = Array.isArray(page.blocks) ? page.blocks : [];
  if (blocks.length > PAGE_LIMITS.blocks) {
    throw new PageDataError(`${PAGE_LIMITS.blocks} blocs au maximum par page`);
  }
  const parsed = blocks.map(parseBlock);
  const ids = new Set<string>();
  // Identifiants uniques (un bloc dupliqué à la main en reçoit un nouveau).
  const unique = parsed.map((block) => {
    const id = ids.has(block.id) ? newBlockId() : block.id;
    ids.add(id);
    return { ...block, id };
  });
  return {
    slug,
    title,
    description: text(page.description, PAGE_LIMITS.description, 'Description'),
    published: page.published === true,
    showInMenu: page.showInMenu === true,
    menuLabel: text(page.menuLabel, PAGE_LIMITS.menuLabel, 'Libellé du menu'),
    heading: parseHeading(page.heading),
    blocks: unique,
  };
}

export function checkSlugFormat(slug: string): void {
  if (!PAGE_SLUG.test(slug)) {
    throw new PageDataError(
      'Adresse invalide : lettres minuscules, chiffres et tirets uniquement',
    );
  }
  if (RESERVED_PAGE_SLUGS.has(slug)) {
    throw new PageDataError(`L'adresse « ${slug} » est réservée par le site`);
  }
}

export function parseSitePages(json: unknown): SitePages {
  const root = object(json, 'pages.json');
  const raw = Array.isArray(root.pages) ? root.pages : [];
  const pages = raw.map((value): SitePage => {
    const item = object(value, 'Page');
    const id =
      typeof item.id === 'string' && BLOCK_ID.test(item.id) ? item.id : '';
    if (!id)
      throw new PageDataError('pages.json : identifiant de page invalide');
    return {
      id,
      ...parsePageContent(item),
      updatedAt:
        typeof item.updatedAt === 'string'
          ? item.updatedAt
          : new Date(0).toISOString(),
    };
  });
  checkUniqueSlugs(pages);
  const imported = list(root.imported).filter(
    (key): key is string => typeof key === 'string',
  );
  return { pages, imported };
}

function checkUniqueSlugs(pages: readonly SitePage[]): void {
  const slugs = new Set<string>();
  for (const page of pages) {
    if (slugs.has(page.slug)) {
      throw new PageDataError(
        `L'adresse « ${page.slug} » est déjà utilisée par une autre page`,
      );
    }
    slugs.add(page.slug);
  }
}

/* ---------- Modifications ---------- */

export function findPage(data: SitePages, id: string): SitePage | null {
  return data.pages.find((page) => page.id === id) ?? null;
}

function indexOf(data: SitePages, id: string): number {
  const index = data.pages.findIndex((page) => page.id === id);
  if (index < 0) throw new PageDataError('Page introuvable');
  return index;
}

const now = () => new Date().toISOString();

export const DEFAULT_LAYOUT: BlockLayout = {
  width: 'auto',
  align: 'left',
  background: 'none',
  spacing: 'normal',
};

/** Contenu de départ d'une nouvelle page. */
export function starterBlocks(): PageBlock[] {
  return [
    {
      type: 'titleText',
      id: newBlockId(),
      layout: DEFAULT_LAYOUT,
      title: 'Titre',
      text: 'Présentez ici le sujet de la page.',
    },
  ];
}

export function addPage(
  data: SitePages,
  content: PageContent,
): { data: SitePages; page: SitePage } {
  const page: SitePage = { id: newBlockId(), ...content, updatedAt: now() };
  const pages = [...data.pages, page];
  checkUniqueSlugs(pages);
  return { data: { ...data, pages }, page };
}

/**
 * Remplace le contenu d'une page. `baseVersion` : date de la version modifiée
 * dans l'éditeur ; refus si un autre administrateur a enregistré entre-temps.
 */
export function updatePage(
  data: SitePages,
  id: string,
  content: PageContent,
  baseVersion: string | null,
): SitePages {
  const index = indexOf(data, id);
  const current = data.pages[index];
  if (baseVersion !== null && baseVersion !== current.updatedAt) {
    throw new PageConflictError();
  }
  const pages = [...data.pages];
  pages[index] = { id, ...content, updatedAt: now() };
  checkUniqueSlugs(pages);
  return { ...data, pages };
}

export class PageConflictError extends PageDataError {
  constructor() {
    super(
      'Cette page a été modifiée par ailleurs depuis son ouverture : rechargez-la avant d’enregistrer',
    );
    this.name = 'PageConflictError';
  }
}

export function setPagePublished(
  data: SitePages,
  id: string,
  published: boolean,
): SitePages {
  const index = indexOf(data, id);
  const pages = [...data.pages];
  pages[index] = { ...pages[index], published, updatedAt: now() };
  return { ...data, pages };
}

export function movePage(data: SitePages, id: string, step: -1 | 1): SitePages {
  const index = indexOf(data, id);
  const target = index + step;
  if (target < 0 || target >= data.pages.length) return data;
  const pages = [...data.pages];
  [pages[index], pages[target]] = [pages[target], pages[index]];
  return { ...data, pages };
}

export function removePage(data: SitePages, id: string): SitePages {
  const index = indexOf(data, id);
  return { ...data, pages: data.pages.filter((_, i) => i !== index) };
}

/** Copie non publiée, à l'adresse libre suivante (« …-copie », « …-copie-2 »). */
export function duplicatePage(
  data: SitePages,
  id: string,
): { data: SitePages; page: SitePage } {
  const source = data.pages[indexOf(data, id)];
  const taken = new Set(data.pages.map((page) => page.slug));
  const base = `${source.slug}-copie`.slice(0, PAGE_LIMITS.slug);
  let slug = base;
  for (let n = 2; taken.has(slug); n += 1) slug = `${base}-${n}`;
  const copy: SitePage = {
    ...source,
    id: newBlockId(),
    slug,
    title: `${source.title} (copie)`.slice(0, PAGE_LIMITS.title),
    published: false,
    showInMenu: false,
    blocks: source.blocks.map((block) => ({ ...block, id: newBlockId() })),
    updatedAt: now(),
  };
  const index = data.pages.indexOf(source);
  const pages = [...data.pages];
  pages.splice(index + 1, 0, copy);
  return { data: { ...data, pages }, page: copy };
}

/** Images importées utilisées par une page (bandeau compris). */
export function pageImages(
  page: Pick<SitePage, 'heading' | 'blocks'>,
): string[] {
  const images: (string | null)[] = [page.heading.image];
  for (const block of page.blocks) {
    if (block.type === 'image' || block.type === 'imageText')
      images.push(block.image);
    if (block.type === 'gallery') images.push(...block.images);
  }
  return images.filter(
    (src): src is string => src !== null && isUploadedPageImage(src),
  );
}
