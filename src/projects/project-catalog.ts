import { readFileSync } from 'fs';
import { join } from 'path';
import { isMediaPath } from '../shared/media';
import { Choice, GeoPoint, Project, ProjectCatalog } from './project.types';

export const PROJECT_CATALOG = Symbol('PROJECT_CATALOG');

/** data/projects.json, produit par `npm run projects:import`. */
export const PROJECT_CATALOG_FILE = join(
  __dirname,
  '..',
  '..',
  'data',
  'projects.json',
);

export class InvalidProjectCatalogError extends Error {
  constructor(path: string, reason: string) {
    super(`data/projects.json invalide (${path}) : ${reason}`);
    this.name = 'InvalidProjectCatalogError';
  }
}

type Json = Record<string, unknown>;

/** Champ absent : en général un catalogue produit par un import plus ancien. */
function checkPresent(value: unknown, path: string): void {
  if (value === undefined) {
    throw new InvalidProjectCatalogError(
      path,
      'champ absent (catalogue plus ancien que le code : relancer npm run projects:import)',
    );
  }
}

function asObject(value: unknown, path: string): Json {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new InvalidProjectCatalogError(path, 'objet attendu');
  }
  return value as Json;
}

function asArray(value: unknown, path: string): unknown[] {
  checkPresent(value, path);
  if (!Array.isArray(value)) {
    throw new InvalidProjectCatalogError(path, 'liste attendue');
  }
  return value;
}

function asString(value: unknown, path: string): string {
  checkPresent(value, path);
  if (typeof value !== 'string') {
    throw new InvalidProjectCatalogError(path, 'texte attendu');
  }
  return value;
}

function asNonEmptyString(value: unknown, path: string): string {
  const text = asString(value, path);
  if (text.trim() === '') {
    throw new InvalidProjectCatalogError(path, 'texte vide');
  }
  return text;
}

function asStrings(value: unknown, path: string): string[] {
  return asArray(value, path).map((item, index) =>
    asNonEmptyString(item, `${path}[${index}]`),
  );
}

function asInteger(value: unknown, path: string): number {
  checkPresent(value, path);
  if (typeof value !== 'number' || !Number.isInteger(value)) {
    throw new InvalidProjectCatalogError(path, 'entier attendu');
  }
  return value;
}

function asMediaPath(value: unknown, path: string): string {
  const text = asNonEmptyString(value, path);
  if (!isMediaPath(text)) {
    throw new InvalidProjectCatalogError(
      path,
      `chemin de média invalide « ${text} »`,
    );
  }
  return text;
}

function asLocation(value: unknown, path: string): GeoPoint | null {
  if (value === null) return null;
  const point = asObject(value, path);
  const { lat, lng } = point;
  if (
    typeof lat !== 'number' ||
    typeof lng !== 'number' ||
    Math.abs(lat) > 90 ||
    Math.abs(lng) > 180
  ) {
    throw new InvalidProjectCatalogError(path, 'coordonnées invalides');
  }
  return { lat, lng };
}

function parseChoices(value: unknown, path: string): Choice[] {
  const choices = asArray(value, path).map((item, index) => {
    const choice = asObject(item, `${path}[${index}]`);
    return {
      slug: asNonEmptyString(choice.slug, `${path}[${index}].slug`),
      label: asNonEmptyString(choice.label, `${path}[${index}].label`),
    };
  });
  return choices;
}

function checkReferences(
  values: readonly string[],
  known: ReadonlySet<string>,
  path: string,
): void {
  const unknown = values.find((value) => !known.has(value));
  if (unknown !== undefined) {
    throw new InvalidProjectCatalogError(
      path,
      `valeur inconnue « ${unknown} »`,
    );
  }
}

function parseProject(
  value: unknown,
  path: string,
  typeSlugs: ReadonlySet<string>,
  materialSlugs: ReadonlySet<string>,
): Project {
  const item = asObject(value, path);
  const types = asStrings(item.types, `${path}.types`);
  const materials = asStrings(item.materials, `${path}.materials`);
  checkReferences(types, typeSlugs, `${path}.types`);
  checkReferences(materials, materialSlugs, `${path}.materials`);
  return {
    id: asInteger(item.id, `${path}.id`),
    slug: asNonEmptyString(item.slug, `${path}.slug`),
    title: asNonEmptyString(item.title, `${path}.title`),
    inProgress: item.inProgress === true,
    year: asInteger(item.year, `${path}.year`),
    mission:
      item.mission === null ? null : asString(item.mission, `${path}.mission`),
    cost:
      item.cost === null ? null : asNonEmptyString(item.cost, `${path}.cost`),
    description: asString(item.description, `${path}.description`),
    heroImage:
      item.heroImage === null
        ? null
        : asMediaPath(item.heroImage, `${path}.heroImage`),
    gallery: asArray(item.gallery, `${path}.gallery`).map((media, index) =>
      asMediaPath(media, `${path}.gallery[${index}]`),
    ),
    types,
    materials,
    architects: asStrings(item.architects, `${path}.architects`),
    owners: asStrings(item.owners, `${path}.owners`),
    contractors: asStrings(item.contractors, `${path}.contractors`),
    location: asLocation(item.location, `${path}.location`),
  };
}

/** Valide le contenu de data/projects.json (fail fast au démarrage). */
export function parseProjectCatalog(json: unknown): ProjectCatalog {
  const root = asObject(json, 'racine');
  const types = parseChoices(root.types, 'types');
  const materials = parseChoices(root.materials, 'materials');
  const typeSlugs = new Set(types.map((choice) => choice.slug));
  const materialSlugs = new Set(materials.map((choice) => choice.slug));

  const slugs = new Set<string>();
  const projects = asArray(root.projects, 'projects').map((item, index) => {
    const project = parseProject(
      item,
      `projects[${index}]`,
      typeSlugs,
      materialSlugs,
    );
    if (slugs.has(project.slug)) {
      throw new InvalidProjectCatalogError(
        `projects[${index}].slug`,
        `« ${project.slug} » en double`,
      );
    }
    slugs.add(project.slug);
    return project;
  });

  return { types, materials, projects };
}

export function loadProjectCatalog(
  file: string = PROJECT_CATALOG_FILE,
): ProjectCatalog {
  return parseProjectCatalog(JSON.parse(readFileSync(file, 'utf8')));
}
