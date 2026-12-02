import { join } from 'path';
import { loadProjectCatalog } from '../../src/projects/project-catalog';
import { ProjectCatalog } from '../../src/projects/project.types';

/** Petit catalogue stable pour les tests (indépendant de data/projects.json). */
export const FIXTURE_CATALOG_FILE = join(
  __dirname,
  '..',
  'fixtures',
  'projects.json',
);

export function fixtureCatalog(): ProjectCatalog {
  return loadProjectCatalog(FIXTURE_CATALOG_FILE);
}
