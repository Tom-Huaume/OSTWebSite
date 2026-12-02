import { ProjectCatalog, ProjectFilters, Proximity } from './project.types';

/** Rayons proposés pour la recherche géographique (km). */
export const RADIUS_OPTIONS_KM = [10, 25, 50, 100, 250] as const;
export const DEFAULT_RADIUS_KM = 25;

/** Noms des paramètres d'URL (lisibles et stables : liens partageables). */
export const FILTER_PARAMS = {
  type: 'type',
  material: 'materiau',
  architect: 'architecte',
  owner: 'maitre_ouvrage',
  contractor: 'entreprise',
  place: 'lieu',
  lat: 'lat',
  lng: 'lng',
  radius: 'rayon',
  yearMin: 'annee_min',
  yearMax: 'annee_max',
  query: 'q',
  page: 'page',
} as const;

/** Paramètres FacetWP du site historique, encore utilisés par d'anciens liens. */
const LEGACY_PARAMS = {
  type: 'fwp_projet_type',
  material: 'fwp_projet_materiaux',
  years: 'fwp_projet_annee',
  query: 'fwp_projet_recherche',
  page: 'fwp_paged',
} as const;

const MAX_TEXT_LENGTH = 200;

export const NO_FILTERS: ProjectFilters = {
  types: [],
  materials: [],
  architect: null,
  owner: null,
  contractor: null,
  proximity: null,
  yearMin: null,
  yearMax: null,
  query: null,
};

export type QueryParams = Readonly<Record<string, unknown>>;

/** Toutes les valeurs texte d'un paramètre (répété ou unique). */
function readAll(query: QueryParams, name: string): string[] {
  const raw = query[name];
  const values = Array.isArray(raw) ? (raw as unknown[]) : [raw];
  return values
    .filter((value): value is string => typeof value === 'string')
    .map((value) => value.trim())
    .filter((value) => value !== '' && value.length <= MAX_TEXT_LENGTH);
}

function readOne(query: QueryParams, name: string): string | null {
  return readAll(query, name)[0] ?? null;
}

/** Valeurs à virgules d'un ancien paramètre FacetWP (« a,b »). */
function readLegacyList(query: QueryParams, name: string): string[] {
  return readAll(query, name).flatMap((value) => value.split(','));
}

function readInteger(value: string | null): number | null {
  return value !== null && /^-?\d+$/.test(value) ? Number(value) : null;
}

function readNumber(value: string | null): number | null {
  if (value === null || !/^-?\d+(\.\d+)?$/.test(value)) return null;
  return Number(value);
}

function knownValues(values: string[], known: ReadonlySet<string>): string[] {
  return [...new Set(values)].filter((value) => known.has(value));
}

function readProximity(query: QueryParams): Proximity | null {
  const lat = readNumber(readOne(query, FILTER_PARAMS.lat));
  const lng = readNumber(readOne(query, FILTER_PARAMS.lng));
  if (
    lat === null ||
    lng === null ||
    Math.abs(lat) > 90 ||
    Math.abs(lng) > 180
  ) {
    return null;
  }
  const radius = readInteger(readOne(query, FILTER_PARAMS.radius));
  const radiusKm = RADIUS_OPTIONS_KM.find((option) => option === radius);
  return {
    lat,
    lng,
    radiusKm: radiusKm ?? DEFAULT_RADIUS_KM,
    place: readOne(query, FILTER_PARAMS.place) ?? '',
  };
}

export interface YearBounds {
  readonly min: number;
  readonly max: number;
}

export function yearBounds(catalog: ProjectCatalog): YearBounds {
  const years = catalog.projects.map((project) => project.year);
  return { min: Math.min(...years), max: Math.max(...years) };
}

/** Borne d'année utile : hors limites ramenée, égale à la limite ignorée. */
function readYear(
  value: number | null,
  bounds: YearBounds,
  limit: number,
): number | null {
  if (value === null) return null;
  const clamped = Math.min(bounds.max, Math.max(bounds.min, value));
  return clamped === limit ? null : clamped;
}

/** Lit les filtres de l'URL (données non fiables) ; ignore les valeurs inconnues. */
export function parseProjectFilters(
  query: QueryParams,
  catalog: ProjectCatalog,
): ProjectFilters {
  const typeSlugs = new Set(catalog.types.map((choice) => choice.slug));
  const materialSlugs = new Set(catalog.materials.map((choice) => choice.slug));
  const names = (
    pick: (p: ProjectCatalog['projects'][number]) => readonly string[],
  ) => new Set(catalog.projects.flatMap(pick));
  const knownOne = (value: string | null, known: ReadonlySet<string>) =>
    value !== null && known.has(value) ? value : null;

  const [legacyYearMin, legacyYearMax] = readLegacyList(
    query,
    LEGACY_PARAMS.years,
  );
  const bounds = yearBounds(catalog);
  let yearMin = readYear(
    readInteger(readOne(query, FILTER_PARAMS.yearMin) ?? legacyYearMin ?? null),
    bounds,
    bounds.min,
  );
  let yearMax = readYear(
    readInteger(readOne(query, FILTER_PARAMS.yearMax) ?? legacyYearMax ?? null),
    bounds,
    bounds.max,
  );
  if (yearMin !== null && yearMax !== null && yearMin > yearMax) {
    [yearMin, yearMax] = [yearMax, yearMin];
  }

  return {
    types: knownValues(
      [
        ...readAll(query, FILTER_PARAMS.type),
        ...readLegacyList(query, LEGACY_PARAMS.type),
      ],
      typeSlugs,
    ),
    materials: knownValues(
      [
        ...readAll(query, FILTER_PARAMS.material),
        ...readLegacyList(query, LEGACY_PARAMS.material),
      ],
      materialSlugs,
    ),
    architect: knownOne(
      readOne(query, FILTER_PARAMS.architect),
      names((p) => p.architects),
    ),
    owner: knownOne(
      readOne(query, FILTER_PARAMS.owner),
      names((p) => p.owners),
    ),
    contractor: knownOne(
      readOne(query, FILTER_PARAMS.contractor),
      names((p) => p.contractors),
    ),
    proximity: readProximity(query),
    yearMin,
    yearMax,
    query:
      readOne(query, FILTER_PARAMS.query) ??
      readOne(query, LEGACY_PARAMS.query),
  };
}

/** Numéro de page demandé (≥ 1), y compris l'ancien paramètre FacetWP. */
export function parsePage(query: QueryParams): number {
  const page = readInteger(
    readOne(query, FILTER_PARAMS.page) ?? readOne(query, LEGACY_PARAMS.page),
  );
  return page !== null && page >= 1 ? page : 1;
}

export function hasActiveFilters(filters: ProjectFilters): boolean {
  return (
    filters.types.length > 0 ||
    filters.materials.length > 0 ||
    [
      filters.architect,
      filters.owner,
      filters.contractor,
      filters.proximity,
      filters.yearMin,
      filters.yearMax,
      filters.query,
    ].some((value) => value !== null)
  );
}

/** URL canonique d'une recherche (paramètres dans un ordre stable). */
export function buildSearchQuery(filters: ProjectFilters, page = 1): string {
  const params = new URLSearchParams();
  filters.types.forEach((type) => params.append(FILTER_PARAMS.type, type));
  filters.materials.forEach((material) =>
    params.append(FILTER_PARAMS.material, material),
  );
  const optional: [string, string | number | null][] = [
    [FILTER_PARAMS.architect, filters.architect],
    [FILTER_PARAMS.owner, filters.owner],
    [FILTER_PARAMS.contractor, filters.contractor],
    [FILTER_PARAMS.place, filters.proximity?.place || null],
    [FILTER_PARAMS.lat, filters.proximity?.lat ?? null],
    [FILTER_PARAMS.lng, filters.proximity?.lng ?? null],
    [FILTER_PARAMS.radius, filters.proximity?.radiusKm ?? null],
    [FILTER_PARAMS.yearMin, filters.yearMin],
    [FILTER_PARAMS.yearMax, filters.yearMax],
    [FILTER_PARAMS.query, filters.query],
    [FILTER_PARAMS.page, page > 1 ? page : null],
  ];
  for (const [name, value] of optional) {
    if (value !== null) params.append(name, String(value));
  }
  const search = params.toString();
  return search === '' ? '' : `?${search}`;
}
