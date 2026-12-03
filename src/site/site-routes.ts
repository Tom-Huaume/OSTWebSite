/**
 * Pages servies par cette application. Toute autre page est encore servie par
 * le site historique (LEGACY_SITE_URL) : ajouter ici une page une fois migrée.
 */
export const SITE_ROUTES = {
  home: '/',
  projects: '/projets/',
  team: '/equipe/',
  skills: '/competences/',
  careers: '/recrutement/',
  contact: '/contact/',
} as const;

export type SiteRoute = (typeof SITE_ROUTES)[keyof typeof SITE_ROUTES];

export const MIGRATED_PATHS: ReadonlySet<string> = new Set(
  Object.values(SITE_ROUTES),
);

/** Fiches projet (/projet/<slug>/), toutes servies par cette application. */
export const PROJECT_PAGE_PREFIX = '/projet/';

export function isMigratedPath(pathname: string): boolean {
  return (
    MIGRATED_PATHS.has(pathname) || pathname.startsWith(PROJECT_PAGE_PREFIX)
  );
}
