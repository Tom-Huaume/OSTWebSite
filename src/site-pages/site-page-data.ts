import { randomUUID } from 'crypto';
import { isMediaPath } from '../shared/media';
import { SITE_ROUTES } from '../site/site-routes';
import { isSafeUrl } from './rich-text';
import {
  BlockType,
  Column,
  PageBlock,
  PageHeading,
  SitePage,
  SitePages,
} from './site-page.types';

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
} as const;

/**
 * Adresses déjà prises par le site (pages, dossiers de fichiers, administration)
 * : une page créée ne peut pas les masquer.
 */
export const RESERVED_PAGE_SLUGS: ReadonlySet<string> = new Set([
  ...Object.values(SITE_ROUTES)
    .map((path) => path.replace(/\//g, ''))
    .filter(Boolean),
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
  button: 'Bouton',
  projects: 'Projets',
  spacer: 'Espace',
};

export const BLOCK_TYPES = Object.keys(BLOCK_LABELS) as BlockType[];

function parseBlock(value: unknown, index: number): PageBlock {
  const item = object(value, `Bloc ${index + 1}`);
  const type = item.type as BlockType;
  if (!BLOCK_TYPES.includes(type)) {
    throw new PageDataError(`Bloc ${index + 1} : type inconnu`);
  }
  const label = `${BLOCK_LABELS[type]} (bloc ${index + 1})`;
  const id = blockId(item.id);
  const short = (v: unknown, name: string) =>
    text(v, PAGE_LIMITS.shortText, `${label}, ${name}`);
  const long = (v: unknown, name: string) =>
    text(v, PAGE_LIMITS.text, `${label}, ${name}`, { multiline: true });

  switch (type) {
    case 'heading':
      return {
        type,
        id,
        text: short(item.text, 'texte'),
        level: item.level === 3 ? 3 : 2,
        align: choice(item.align, ['left', 'center'], 'left'),
      };
    case 'text':
      return { type, id, text: long(item.text, 'texte') };
    case 'titleText':
      return {
        type,
        id,
        title: short(item.title, 'titre'),
        text: long(item.text, 'texte'),
      };
    case 'image':
      return {
        type,
        id,
        image: image(item.image, label),
        caption: short(item.caption, 'légende'),
        width: choice(item.width, ['content', 'wide'], 'content'),
      };
    case 'imageText':
      return {
        type,
        id,
        image: image(item.image, label),
        title: short(item.title, 'titre'),
        text: long(item.text, 'texte'),
        imageSide: choice(item.imageSide, ['left', 'right'], 'left'),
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
      return { type, id, columns };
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
        label: short(item.label, 'libellé'),
        url: url(item.url, `${label}, lien`),
        align: choice(item.align, ['left', 'center'], 'left'),
      };
    case 'projects': {
      const count = Number(item.count);
      return {
        type,
        id,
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
        size: choice(item.size, ['small', 'medium', 'large'], 'medium'),
        line: item.line === true,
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
  return { pages };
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

/** Contenu de départ d'une nouvelle page. */
export function starterBlocks(): PageBlock[] {
  return [
    {
      type: 'titleText',
      id: newBlockId(),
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
  return { data: { pages }, page };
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
  return { pages };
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
  return { pages };
}

export function movePage(data: SitePages, id: string, step: -1 | 1): SitePages {
  const index = indexOf(data, id);
  const target = index + step;
  if (target < 0 || target >= data.pages.length) return data;
  const pages = [...data.pages];
  [pages[index], pages[target]] = [pages[target], pages[index]];
  return { pages };
}

export function removePage(data: SitePages, id: string): SitePages {
  const index = indexOf(data, id);
  return { pages: data.pages.filter((_, i) => i !== index) };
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
  return { data: { pages }, page: copy };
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
