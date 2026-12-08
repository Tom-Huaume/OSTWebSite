import {
  PROJECT_LIMITS,
  ProjectFields,
  isValidLocation,
  slugify,
} from '../projects/project-editing';
import { GeoPoint } from '../projects/project.types';

/** Valeurs saisies, réaffichées telles quelles en cas d'erreur. */
export interface ProjectFormValues {
  readonly title: string;
  readonly slug: string;
  readonly year: string;
  readonly mission: string;
  readonly cost: string;
  readonly description: string;
  readonly inProgress: boolean;
  readonly published: boolean;
  readonly position: string;
  readonly types: readonly string[];
  readonly materials: readonly string[];
  readonly architects: string;
  readonly owners: string;
  readonly contractors: string;
  readonly lat: string;
  readonly lng: string;
  /** Photos conservées de la galerie, dans l'ordre choisi. */
  readonly gallery: readonly string[];
  readonly galleryRemove: readonly string[];
  readonly removeHero: boolean;
}

/** Champs texte validés ; les images sont ajoutées par le contrôleur. */
export type ProjectTextFields = Omit<
  ProjectFields,
  'thumbnail' | 'heroImage' | 'gallery'
>;

export type ProjectFormResult =
  | {
      readonly ok: true;
      readonly fields: ProjectTextFields;
      /** Position voulue dans la liste (0 = en tête) ; null : inchangée. */
      readonly position: number | null;
    }
  | { readonly ok: false; readonly errors: readonly string[] };

type Body = Record<string, unknown> | null;

function field(body: Body, name: string): string {
  const value = body?.[name];
  return typeof value === 'string' ? value : '';
}

function list(body: Body, name: string): string[] {
  const value = body?.[name];
  const items = Array.isArray(value) ? value : [value];
  return items.filter((item): item is string => typeof item === 'string');
}

const checked = (body: Body, name: string) => field(body, name) !== '';

export function readProjectForm(body: unknown): ProjectFormValues {
  const data = body as Body;
  return {
    title: field(data, 'title'),
    slug: field(data, 'slug'),
    year: field(data, 'year'),
    mission: field(data, 'mission'),
    cost: field(data, 'cost'),
    description: field(data, 'description'),
    inProgress: checked(data, 'inProgress'),
    published: checked(data, 'published'),
    position: field(data, 'position'),
    types: list(data, 'types'),
    materials: list(data, 'materials'),
    architects: field(data, 'architects'),
    owners: field(data, 'owners'),
    contractors: field(data, 'contractors'),
    lat: field(data, 'lat'),
    lng: field(data, 'lng'),
    gallery: list(data, 'gallery'),
    galleryRemove: list(data, 'galleryRemove'),
    removeHero: checked(data, 'removeHero'),
  };
}

const oneLine = (text: string) => text.replace(/\s+/g, ' ').trim();

/** Une valeur par ligne, sans doublon. */
function names(
  text: string,
  label: string,
  errors: string[],
): readonly string[] {
  const values = [...new Set(text.split(/\r?\n/).map(oneLine).filter(Boolean))];
  if (values.length > PROJECT_LIMITS.names) {
    errors.push(`${label} : ${PROJECT_LIMITS.names} noms au maximum.`);
  }
  if (values.some((value) => value.length > PROJECT_LIMITS.name)) {
    errors.push(
      `${label} : ${PROJECT_LIMITS.name} caractères maximum par nom.`,
    );
  }
  return values;
}

function optional(
  text: string,
  max: number,
  label: string,
  errors: string[],
): string | null {
  const value = oneLine(text);
  if (value.length > max) {
    errors.push(`${label} : ${max} caractères maximum.`);
  }
  return value || null;
}

function location(lat: string, lng: string, errors: string[]): GeoPoint | null {
  const parse = (text: string) => Number(text.trim().replace(',', '.'));
  if (!lat.trim() && !lng.trim()) return null;
  const point = { lat: parse(lat), lng: parse(lng) };
  if (!lat.trim() || !lng.trim() || !isValidLocation(point)) {
    errors.push(
      'Localisation : latitude et longitude invalides (ou laissez les deux vides).',
    );
    return null;
  }
  return point;
}

/** Contrôle et normalise le formulaire d'un projet. */
export function validateProjectForm(
  values: ProjectFormValues,
): ProjectFormResult {
  const errors: string[] = [];
  const title = oneLine(values.title);
  if (!title) errors.push('Le titre est obligatoire.');
  if (title.length > PROJECT_LIMITS.title) {
    errors.push(`Titre : ${PROJECT_LIMITS.title} caractères maximum.`);
  }
  const slug = slugify(values.slug.trim() || title);
  if (title && !slug) {
    errors.push("L'adresse de la page doit contenir des lettres ou chiffres.");
  }

  const year = Number(values.year.trim());
  if (
    !Number.isInteger(year) ||
    year < PROJECT_LIMITS.minYear ||
    year > PROJECT_LIMITS.maxYear
  ) {
    errors.push(
      `Année : nombre entre ${PROJECT_LIMITS.minYear} et ${PROJECT_LIMITS.maxYear}.`,
    );
  }

  const description = values.description.replace(/\r\n/g, '\n').trim();
  if (description.length > PROJECT_LIMITS.description) {
    errors.push(
      `Description : ${PROJECT_LIMITS.description} caractères maximum.`,
    );
  }

  let position: number | null = null;
  if (values.position.trim()) {
    const value = Number(values.position.trim());
    if (!Number.isInteger(value) || value < 1) {
      errors.push('Position : nombre entier à partir de 1.');
    } else {
      position = value - 1;
    }
  }

  const fields: ProjectTextFields = {
    slug,
    title,
    inProgress: values.inProgress,
    published: values.published,
    year,
    mission: optional(
      values.mission,
      PROJECT_LIMITS.mission,
      'Mission',
      errors,
    ),
    cost: optional(values.cost, PROJECT_LIMITS.cost, 'Coût', errors),
    description,
    types: [...new Set(values.types)],
    materials: [...new Set(values.materials)],
    architects: names(values.architects, 'Architectes', errors),
    owners: names(values.owners, "Maîtres d'ouvrage", errors),
    contractors: names(values.contractors, 'Entreprises', errors),
    location: location(values.lat, values.lng, errors),
  };
  return errors.length > 0
    ? { ok: false, errors }
    : { ok: true, fields, position };
}
