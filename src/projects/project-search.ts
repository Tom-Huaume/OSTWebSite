import { GeoPoint, Project, ProjectFilters } from './project.types';

const EARTH_RADIUS_KM = 6371;

/** Distance à vol d'oiseau (formule de haversine), en kilomètres. */
export function distanceKm(from: GeoPoint, to: GeoPoint): number {
  const toRadians = (degrees: number) => (degrees * Math.PI) / 180;
  const deltaLat = toRadians(to.lat - from.lat);
  const deltaLng = toRadians(to.lng - from.lng);
  const h =
    Math.sin(deltaLat / 2) ** 2 +
    Math.cos(toRadians(from.lat)) *
      Math.cos(toRadians(to.lat)) *
      Math.sin(deltaLng / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(h));
}

/** Minuscules sans accents, pour une recherche tolérante. */
export function normalizeText(text: string): string {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

/** Les filtres qui portent une facette (comptée en ignorant son propre choix). */
export type FacetName =
  | 'types'
  | 'materials'
  | 'architect'
  | 'owner'
  | 'contractor';

type Predicate = (project: Project) => boolean;

const includesAny = (values: readonly string[], selected: readonly string[]) =>
  selected.some((value) => values.includes(value));

/**
 * Prédicats actifs, un par critère. Comme sur le site d'origine : « ou » entre
 * les cases d'un même filtre, « et » entre filtres.
 */
function predicates(
  filters: ProjectFilters,
): Map<FacetName | 'other', Predicate[]> {
  const result = new Map<FacetName | 'other', Predicate[]>();
  const add = (key: FacetName | 'other', predicate: Predicate) =>
    result.set(key, [...(result.get(key) ?? []), predicate]);

  if (filters.types.length > 0) {
    add('types', (p) => includesAny(p.types, filters.types));
  }
  if (filters.materials.length > 0) {
    add('materials', (p) => includesAny(p.materials, filters.materials));
  }
  const { architect, owner, contractor, proximity, query } = filters;
  if (architect !== null)
    add('architect', (p) => p.architects.includes(architect));
  if (owner !== null) add('owner', (p) => p.owners.includes(owner));
  if (contractor !== null) {
    add('contractor', (p) => p.contractors.includes(contractor));
  }
  if (filters.yearMin !== null) {
    const min = filters.yearMin;
    add('other', (p) => p.year >= min);
  }
  if (filters.yearMax !== null) {
    const max = filters.yearMax;
    add('other', (p) => p.year <= max);
  }
  if (proximity !== null) {
    add(
      'other',
      (p) =>
        p.location !== null &&
        distanceKm(proximity, p.location) <= proximity.radiusKm,
    );
  }
  if (query !== null) {
    const needle = normalizeText(query);
    add('other', (p) =>
      normalizeText(`${p.title} ${p.description}`).includes(needle),
    );
  }
  return result;
}

/**
 * Projets correspondant aux filtres, dans l'ordre du catalogue. Avec `ignore`,
 * le filtre correspondant est ignoré (calcul des choix d'une facette).
 */
export function filterProjects(
  projects: readonly Project[],
  filters: ProjectFilters,
  ignore?: FacetName,
): Project[] {
  const active = [...predicates(filters)]
    .filter(([key]) => key !== ignore)
    .flatMap(([, list]) => list);
  return projects.filter((project) => active.every((test) => test(project)));
}

/** Nombre de projets par valeur (un projet compte une fois par valeur). */
export function countValues(
  projects: readonly Project[],
  values: (project: Project) => readonly string[],
): Map<string, number> {
  const counts = new Map<string, number>();
  for (const project of projects) {
    for (const value of new Set(values(project))) {
      counts.set(value, (counts.get(value) ?? 0) + 1);
    }
  }
  return counts;
}

const collator = new Intl.Collator('fr', {
  sensitivity: 'base',
  numeric: true,
});

/** Tri alphabétique français, insensible à la casse et aux accents. */
export function sortAlphabetically(values: Iterable<string>): string[] {
  return [...values].sort((a, b) => collator.compare(a, b));
}
