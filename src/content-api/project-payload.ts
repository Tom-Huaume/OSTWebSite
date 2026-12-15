import { PROJECT_LIMITS, ProjectFields } from '../projects/project-editing';
import { GeoPoint } from '../projects/project.types';

/** Données refusées (message renvoyé tel quel à l'application de bureau). */
export class PayloadError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PayloadError';
  }
}

/** Projet envoyé par l'application ; le slug est facultatif à la création. */
export type ProjectPayload = Omit<ProjectFields, 'slug'> & {
  readonly slug: string | null;
};

type Json = Record<string, unknown>;

function object(value: unknown, name: string): Json {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new PayloadError(`${name} : objet attendu`);
  }
  return value as Json;
}

function text(value: unknown, name: string, max: number): string {
  if (typeof value !== 'string')
    throw new PayloadError(`${name} : texte attendu`);
  const trimmed = value.replace(/\r\n/g, '\n').trim();
  if (trimmed.length > max) {
    throw new PayloadError(`${name} : ${max} caractères maximum`);
  }
  return trimmed;
}

function requiredText(value: unknown, name: string, max: number): string {
  const result = text(value, name, max);
  if (!result) throw new PayloadError(`${name} : obligatoire`);
  return result;
}

function optionalText(
  value: unknown,
  name: string,
  max: number,
): string | null {
  if (value === null || value === undefined) return null;
  return text(value, name, max) || null;
}

function bool(value: unknown, name: string): boolean {
  if (typeof value !== 'boolean')
    throw new PayloadError(`${name} : booléen attendu`);
  return value;
}

function strings(
  value: unknown,
  name: string,
  maxItems: number,
  maxLength: number,
): string[] {
  if (!Array.isArray(value)) throw new PayloadError(`${name} : liste attendue`);
  if (value.length > maxItems) {
    throw new PayloadError(`${name} : ${maxItems} éléments maximum`);
  }
  return value.map((item, index) => text(item, `${name}[${index}]`, maxLength));
}

function names(value: unknown, name: string): string[] {
  const list = strings(value, name, PROJECT_LIMITS.names, PROJECT_LIMITS.name);
  return [...new Set(list.filter((item) => item !== ''))];
}

function year(value: unknown): number {
  if (
    typeof value !== 'number' ||
    !Number.isInteger(value) ||
    value < PROJECT_LIMITS.minYear ||
    value > PROJECT_LIMITS.maxYear
  ) {
    throw new PayloadError(
      `year : année entre ${PROJECT_LIMITS.minYear} et ${PROJECT_LIMITS.maxYear} attendue`,
    );
  }
  return value;
}

function location(value: unknown): GeoPoint | null {
  if (value === null || value === undefined) return null;
  const point = object(value, 'location');
  const { lat, lng } = point;
  if (
    typeof lat !== 'number' ||
    typeof lng !== 'number' ||
    Math.abs(lat) > 90 ||
    Math.abs(lng) > 180
  ) {
    throw new PayloadError('location : coordonnées invalides');
  }
  return { lat, lng };
}

/**
 * Valide la forme d'un projet envoyé en JSON. Les références (images,
 * catégories, slug libre) sont vérifiées ensuite par project-editing et par
 * la relecture du catalogue.
 */
export function parseProjectPayload(value: unknown): ProjectPayload {
  const json = object(value, 'project');
  const gallery = strings(json.gallery, 'gallery', PROJECT_LIMITS.gallery, 300);
  return {
    slug: optionalText(json.slug, 'slug', PROJECT_LIMITS.slug),
    title: requiredText(json.title, 'title', PROJECT_LIMITS.title),
    inProgress: bool(json.inProgress, 'inProgress'),
    published: bool(json.published, 'published'),
    year: year(json.year),
    mission: optionalText(json.mission, 'mission', PROJECT_LIMITS.mission),
    cost: optionalText(json.cost, 'cost', PROJECT_LIMITS.cost),
    description: text(
      json.description ?? '',
      'description',
      PROJECT_LIMITS.description,
    ),
    thumbnail: requiredText(json.thumbnail, 'thumbnail', 300),
    heroImage: optionalText(json.heroImage, 'heroImage', 300),
    gallery: gallery.filter((ref) => ref !== ''),
    types: strings(json.types ?? [], 'types', 50, PROJECT_LIMITS.slug),
    materials: strings(
      json.materials ?? [],
      'materials',
      50,
      PROJECT_LIMITS.slug,
    ),
    architects: names(json.architects ?? [], 'architects'),
    owners: names(json.owners ?? [], 'owners'),
    contractors: names(json.contractors ?? [], 'contractors'),
    location: location(json.location),
  };
}

/** Nouvel ordre de la page Projets, et celui que l'application avait chargé. */
export interface ProjectOrderPayload {
  readonly slugs: readonly string[];
  readonly previousSlugs: readonly string[];
}

/** Garde-fou de taille : très au-dessus du nombre réel de projets. */
const MAX_ORDERED_PROJECTS = 5000;

export function parseProjectOrder(value: unknown): ProjectOrderPayload {
  const json = object(value, 'corps');
  const slugs = (name: 'slugs' | 'previousSlugs') =>
    strings(json[name], name, MAX_ORDERED_PROJECTS, PROJECT_LIMITS.slug);
  return { slugs: slugs('slugs'), previousSlugs: slugs('previousSlugs') };
}

/** Numéro d'affaire envoyé pour relier ou délier un projet. */
export function parseAffaireLink(value: unknown): string | null {
  const json = object(value, 'corps');
  if (json.affaireCode === null) return null;
  return requiredText(json.affaireCode, 'affaireCode', 20);
}
