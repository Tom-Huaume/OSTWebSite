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

/**
 * Pages servies par du code. Compétences et Recrutement sont des pages de
 * l'éditeur (SitePageStore) : locales tant qu'elles sont publiées.
 */
export const MIGRATED_PATHS: ReadonlySet<string> = new Set([
  SITE_ROUTES.home,
  SITE_ROUTES.projects,
  SITE_ROUTES.team,
  SITE_ROUTES.contact,
]);

/** Fiches projet (/projet/<slug>/), toutes servies par cette application. */
export const PROJECT_PAGE_PREFIX = '/projet/';

export function isMigratedPath(pathname: string): boolean {
  return (
    MIGRATED_PATHS.has(pathname) || pathname.startsWith(PROJECT_PAGE_PREFIX)
  );
}
