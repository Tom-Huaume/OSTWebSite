import { readFileSync } from 'fs';
import { join } from 'path';
import { isImageRef, legacyThumbnail } from './project-images';
import { Choice, GeoPoint, Project, ProjectCatalog } from './project.types';

export const PROJECT_CATALOG = Symbol('PROJECT_CATALOG');

/** Introduction de la page /projets/ sur le site d'origine. */
export const DEFAULT_PROJECTS_INTRO =
  "Découvrez nos principales réalisations à travers les techniques utilisées, les matériaux mis en œuvre et les types d'établissements étudiés. L'essentiel de nos partenaires (maitrise d’œuvre, promoteurs, bailleurs, entreprises, ..) sont présents dans cet aperçu de nos références.";

/**
 * data/projects.json, produit par `npm run projects:import` : contenu de
 * départ du catalogue modifiable (<STORAGE_DIR>/projects.json).
 */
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

function asImageRef(value: unknown, path: string): string {
  const text = asNonEmptyString(value, path);
  if (!isImageRef(text)) {
    throw new InvalidProjectCatalogError(path, `image invalide « ${text} »`);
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

/** « 21-487 » (exécution) ou « P1540 » (conception). */
export const AFFAIRE_CODE_PATTERN = /^(?:\d{2}-\d{3,4}|P\d{3,5})$/;

function asAffaireCode(value: unknown, path: string): string | null {
  if (value === undefined || value === null) return null;
  const code = asString(value, path).trim();
  if (!AFFAIRE_CODE_PATTERN.test(code)) {
    throw new InvalidProjectCatalogError(
      path,
      `numéro d'affaire invalide « ${code} »`,
    );
  }
  return code;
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

function checkUnique(choices: readonly Choice[], path: string): void {
  const seen = new Set<string>();
  for (const choice of choices) {
    if (seen.has(choice.slug)) {
      throw new InvalidProjectCatalogError(
        path,
        `« ${choice.slug} » en double`,
      );
    }
    seen.add(choice.slug);
  }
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
  const slug = asNonEmptyString(item.slug, `${path}.slug`);
  return {
    id: asInteger(item.id, `${path}.id`),
    slug,
    title: asNonEmptyString(item.title, `${path}.title`),
    inProgress: item.inProgress === true,
    // Champs propres à l'administration, absents de l'import d'origine.
    published: item.published !== false,
    thumbnail:
      item.thumbnail === undefined
        ? legacyThumbnail(slug)
        : asImageRef(item.thumbnail, `${path}.thumbnail`),
    year: asInteger(item.year, `${path}.year`),
    mission:
      item.mission === null ? null : asString(item.mission, `${path}.mission`),
    cost:
      item.cost === null ? null : asNonEmptyString(item.cost, `${path}.cost`),
    description: asString(item.description, `${path}.description`),
    heroImage:
      item.heroImage === null
        ? null
        : asImageRef(item.heroImage, `${path}.heroImage`),
    gallery: asArray(item.gallery, `${path}.gallery`).map((media, index) =>
      asImageRef(media, `${path}.gallery[${index}]`),
    ),
    types,
    materials,
    architects: asStrings(item.architects, `${path}.architects`),
    owners: asStrings(item.owners, `${path}.owners`),
    contractors: asStrings(item.contractors, `${path}.contractors`),
    location: asLocation(item.location, `${path}.location`),
    affaireCode: asAffaireCode(item.affaireCode, `${path}.affaireCode`),
  };
}

/** Valide un catalogue (data/projects.json ou catalogue modifié). */
export function parseProjectCatalog(json: unknown): ProjectCatalog {
  const root = asObject(json, 'racine');
  const types = parseChoices(root.types, 'types');
  const materials = parseChoices(root.materials, 'materials');
  const typeSlugs = new Set(types.map((choice) => choice.slug));
  const materialSlugs = new Set(materials.map((choice) => choice.slug));

  const slugs = new Set<string>();
  const ids = new Set<number>();
  const affaireCodes = new Set<string>();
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
    if (ids.has(project.id)) {
      throw new InvalidProjectCatalogError(
        `projects[${index}].id`,
        `${project.id} en double`,
      );
    }
    if (project.affaireCode !== null) {
      if (affaireCodes.has(project.affaireCode)) {
        throw new InvalidProjectCatalogError(
          `projects[${index}].affaireCode`,
          `affaire ${project.affaireCode} reliée à deux projets`,
        );
      }
      affaireCodes.add(project.affaireCode);
    }
    slugs.add(project.slug);
    ids.add(project.id);
    return project;
  });
  checkUnique(types, 'types');
  checkUnique(materials, 'materials');

  const intro =
    root.intro === undefined
      ? DEFAULT_PROJECTS_INTRO
      : asString(root.intro, 'intro');
  return { intro, types, materials, projects };
}

export function loadProjectCatalog(
  file: string = PROJECT_CATALOG_FILE,
): ProjectCatalog {
  return parseProjectCatalog(JSON.parse(readFileSync(file, 'utf8')));
}
