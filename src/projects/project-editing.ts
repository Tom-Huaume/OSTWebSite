import { Choice, GeoPoint, Project, ProjectCatalog } from './project.types';

/** Modification refusée (message affiché tel quel à l'administrateur). */
export class ProjectDataError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ProjectDataError';
  }
}

export const PROJECT_LIMITS = {
  title: 150,
  slug: 100,
  mission: 100,
  cost: 50,
  description: 5000,
  /** Noms par liste (architectes, maîtres d'ouvrage, entreprises). */
  names: 30,
  name: 120,
  gallery: 150,
  choiceLabel: 80,
  intro: 2000,
  minYear: 1900,
  maxYear: 2100,
} as const;

/** Adresses de l'administration qui ne peuvent pas servir de slug. */
export const RESERVED_SLUGS: ReadonlySet<string> = new Set([
  'nouveau',
  'reglages',
  'ordre',
]);

export type ChoiceKind = 'types' | 'materials';

/**
 * Champs modifiables d'un projet. L'identifiant est attribué à la création ;
 * le lien avec une affaire ne change que par linkAffaire (le formulaire de
 * l'administration ne le connaît pas et ne doit pas l'effacer).
 */
export type ProjectFields = Omit<Project, 'id' | 'affaireCode'>;

/** « Féval RENNES (35) » → « feval-rennes-35 ». */
export function slugify(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/œ/gi, 'oe')
    .replace(/æ/gi, 'ae')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, PROJECT_LIMITS.slug)
    .replace(/-+$/, '');
}

export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function indexOf(catalog: ProjectCatalog, slug: string): number {
  const index = catalog.projects.findIndex((project) => project.slug === slug);
  if (index < 0) throw new ProjectDataError('projet introuvable');
  return index;
}

export function findProject(
  catalog: ProjectCatalog,
  slug: string,
): Project | null {
  return catalog.projects.find((project) => project.slug === slug) ?? null;
}

function checkSlug(
  catalog: ProjectCatalog,
  slug: string,
  ignoreIndex = -1,
): void {
  if (!SLUG_PATTERN.test(slug) || slug.length > PROJECT_LIMITS.slug) {
    throw new ProjectDataError(
      'adresse invalide : lettres minuscules, chiffres et tirets uniquement',
    );
  }
  if (RESERVED_SLUGS.has(slug)) {
    throw new ProjectDataError(`l'adresse « ${slug} » est réservée`);
  }
  const taken = catalog.projects.findIndex((project) => project.slug === slug);
  if (taken >= 0 && taken !== ignoreIndex) {
    throw new ProjectDataError(
      `l'adresse « ${slug} » est déjà utilisée par un autre projet`,
    );
  }
}

function checkChoices(
  values: readonly string[],
  choices: readonly Choice[],
): void {
  const known = new Set(choices.map((choice) => choice.slug));
  if (values.some((value) => !known.has(value))) {
    throw new ProjectDataError('catégorie inconnue (supprimée entre-temps ?)');
  }
}

function checkFields(catalog: ProjectCatalog, fields: ProjectFields): void {
  checkChoices(fields.types, catalog.types);
  checkChoices(fields.materials, catalog.materials);
}

/** Déplace l'élément d'indice `from` à l'indice `to` (borné). */
function moveItem<T>(items: readonly T[], from: number, to: number): T[] {
  const next = [...items];
  const [item] = next.splice(from, 1);
  next.splice(Math.max(0, Math.min(to, next.length)), 0, item);
  return next;
}

/** Nouveau projet, placé à `position` (0 = en tête de liste). */
export function addProject(
  catalog: ProjectCatalog,
  fields: ProjectFields,
  position = 0,
  affaireCode: string | null = null,
): { catalog: ProjectCatalog; project: Project } {
  checkSlug(catalog, fields.slug);
  checkFields(catalog, fields);
  checkAffaireFree(catalog, affaireCode);
  const id = catalog.projects.reduce((max, p) => Math.max(max, p.id), 0) + 1;
  const project: Project = { ...fields, id, affaireCode };
  const projects = [...catalog.projects];
  projects.splice(Math.max(0, Math.min(position, projects.length)), 0, project);
  return { catalog: { ...catalog, projects }, project };
}

/** Remplace les champs d'un projet ; `position` le déplace dans la liste. */
export function updateProject(
  catalog: ProjectCatalog,
  slug: string,
  fields: ProjectFields,
  position?: number,
): ProjectCatalog {
  const index = indexOf(catalog, slug);
  checkSlug(catalog, fields.slug, index);
  checkFields(catalog, fields);
  const projects = [...catalog.projects];
  const { id, affaireCode } = projects[index];
  projects[index] = { ...fields, id, affaireCode };
  return {
    ...catalog,
    projects:
      position === undefined ? projects : moveItem(projects, index, position),
  };
}

/** Refus si l'affaire est déjà reliée à un autre projet. */
function checkAffaireFree(
  catalog: ProjectCatalog,
  affaireCode: string | null,
  ignoreSlug?: string,
): void {
  if (affaireCode === null) return;
  const other = catalog.projects.find(
    (project) =>
      project.affaireCode === affaireCode && project.slug !== ignoreSlug,
  );
  if (other) {
    throw new ProjectDataError(
      `l'affaire ${affaireCode} est déjà reliée au projet « ${other.title} »`,
    );
  }
}

/** Relie un projet à une affaire de la base de gestion (null : délie). */
export function linkAffaire(
  catalog: ProjectCatalog,
  slug: string,
  affaireCode: string | null,
): ProjectCatalog {
  const index = indexOf(catalog, slug);
  checkAffaireFree(catalog, affaireCode, slug);
  const projects = [...catalog.projects];
  projects[index] = { ...projects[index], affaireCode };
  return { ...catalog, projects };
}

export function removeProject(
  catalog: ProjectCatalog,
  slug: string,
): ProjectCatalog {
  const index = indexOf(catalog, slug);
  return {
    ...catalog,
    projects: catalog.projects.filter((_, i) => i !== index),
  };
}

export type MoveTarget = 'up' | 'down' | 'top' | 'bottom';

export function moveProject(
  catalog: ProjectCatalog,
  slug: string,
  target: MoveTarget,
): ProjectCatalog {
  const index = indexOf(catalog, slug);
  const to = {
    up: index - 1,
    down: index + 1,
    top: 0,
    bottom: catalog.projects.length - 1,
  }[target];
  return { ...catalog, projects: moveItem(catalog.projects, index, to) };
}

/**
 * Place un projet juste avant ou juste après un autre (glisser-déposer). Un
 * repère plutôt qu'un numéro : le résultat reste juste si la liste affichée
 * est filtrée ou si un collègue a déplacé d'autres projets entre-temps.
 */
export function moveProjectNextTo(
  catalog: ProjectCatalog,
  slug: string,
  anchorSlug: string,
  side: 'before' | 'after',
): ProjectCatalog {
  const from = indexOf(catalog, slug);
  const anchor = indexOf(catalog, anchorSlug);
  if (from === anchor) return catalog;
  // Position du repère une fois le projet retiré de la liste.
  const anchorAfterRemoval = anchor > from ? anchor - 1 : anchor;
  const to = side === 'before' ? anchorAfterRemoval : anchorAfterRemoval + 1;
  return { ...catalog, projects: moveItem(catalog.projects, from, to) };
}

/**
 * Ordre complet de la page Projets. `slugs` doit contenir chaque projet une
 * seule fois : une liste partielle ferait disparaître des projets.
 */
export function reorderProjects(
  catalog: ProjectCatalog,
  slugs: readonly string[],
): ProjectCatalog {
  const bySlug = new Map(catalog.projects.map((item) => [item.slug, item]));
  const projects = [...new Set(slugs)].flatMap((slug) => {
    const project = bySlug.get(slug);
    return project ? [project] : [];
  });
  if (
    projects.length !== slugs.length ||
    projects.length !== catalog.projects.length
  ) {
    throw new ProjectDataError(
      "l'ordre envoyé ne contient pas exactement les projets du site",
    );
  }
  return { ...catalog, projects };
}

export function setPublished(
  catalog: ProjectCatalog,
  slug: string,
  published: boolean,
): ProjectCatalog {
  const index = indexOf(catalog, slug);
  const projects = [...catalog.projects];
  projects[index] = { ...projects[index], published };
  return { ...catalog, projects };
}

export function setIntro(
  catalog: ProjectCatalog,
  intro: string,
): ProjectCatalog {
  const text = intro.replace(/\r\n/g, '\n').trim();
  if (!text) throw new ProjectDataError("le texte d'introduction est vide");
  if (text.length > PROJECT_LIMITS.intro) {
    throw new ProjectDataError(
      `introduction : ${PROJECT_LIMITS.intro} caractères maximum`,
    );
  }
  return { ...catalog, intro: text };
}

/* ---------- Catégories (types de projet, matériaux et techniques) ---------- */

const collator = new Intl.Collator('fr', { sensitivity: 'base' });
const startsWithLetter = (label: string) => /^[\p{L}\p{N}]/u.test(label);

/** Ordre des filtres : alphabétique, libellés à symbole (★ …) en dernier. */
export function sortChoices(choices: readonly Choice[]): Choice[] {
  return [...choices].sort((a, b) => {
    const letterA = startsWithLetter(a.label);
    if (letterA !== startsWithLetter(b.label)) return letterA ? -1 : 1;
    return collator.compare(a.label, b.label);
  });
}

function choiceLabel(label: string): string {
  const text = label.replace(/\s+/g, ' ').trim();
  if (!text) throw new ProjectDataError('le libellé est obligatoire');
  if (text.length > PROJECT_LIMITS.choiceLabel) {
    throw new ProjectDataError(
      `libellé : ${PROJECT_LIMITS.choiceLabel} caractères maximum`,
    );
  }
  return text;
}

function checkDuplicateLabel(
  choices: readonly Choice[],
  label: string,
  ignoreSlug?: string,
): void {
  const duplicate = choices.some(
    (choice) =>
      choice.slug !== ignoreSlug && collator.compare(choice.label, label) === 0,
  );
  if (duplicate) throw new ProjectDataError(`« ${label} » existe déjà`);
}

export function addChoice(
  catalog: ProjectCatalog,
  kind: ChoiceKind,
  rawLabel: string,
): ProjectCatalog {
  const label = choiceLabel(rawLabel);
  const choices = catalog[kind];
  checkDuplicateLabel(choices, label);
  const base = slugify(label) || 'categorie';
  const slugs = new Set(choices.map((choice) => choice.slug));
  let slug = base;
  for (let n = 2; slugs.has(slug); n += 1) slug = `${base}-${n}`;
  return { ...catalog, [kind]: sortChoices([...choices, { slug, label }]) };
}

/** Le slug reste stable : les liens de recherche existants restent valides. */
export function renameChoice(
  catalog: ProjectCatalog,
  kind: ChoiceKind,
  slug: string,
  rawLabel: string,
): ProjectCatalog {
  const label = choiceLabel(rawLabel);
  const choices = catalog[kind];
  if (!choices.some((choice) => choice.slug === slug)) {
    throw new ProjectDataError('catégorie introuvable');
  }
  checkDuplicateLabel(choices, label, slug);
  return {
    ...catalog,
    [kind]: sortChoices(
      choices.map((choice) =>
        choice.slug === slug ? { slug, label } : choice,
      ),
    ),
  };
}

/** Supprime la catégorie et la retire des projets qui l'utilisaient. */
export function removeChoice(
  catalog: ProjectCatalog,
  kind: ChoiceKind,
  slug: string,
): ProjectCatalog {
  if (!catalog[kind].some((choice) => choice.slug === slug)) {
    throw new ProjectDataError('catégorie introuvable');
  }
  return {
    ...catalog,
    [kind]: catalog[kind].filter((choice) => choice.slug !== slug),
    projects: catalog.projects.map((project) =>
      project[kind].includes(slug)
        ? { ...project, [kind]: project[kind].filter((s) => s !== slug) }
        : project,
    ),
  };
}

/** Nombre de projets par catégorie. */
export function choiceUsage(
  catalog: ProjectCatalog,
  kind: ChoiceKind,
): Map<string, number> {
  const usage = new Map<string, number>();
  for (const project of catalog.projects) {
    for (const slug of project[kind]) {
      usage.set(slug, (usage.get(slug) ?? 0) + 1);
    }
  }
  return usage;
}

export function isValidLocation(point: GeoPoint): boolean {
  return (
    Number.isFinite(point.lat) &&
    Number.isFinite(point.lng) &&
    Math.abs(point.lat) <= 90 &&
    Math.abs(point.lng) <= 180
  );
}
