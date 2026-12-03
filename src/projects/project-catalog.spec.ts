import { readFileSync } from 'fs';
import { publicFileExists } from '../../test/helpers/public-files';
import { FIXTURE_CATALOG_FILE } from '../../test/helpers/project-catalog';
import { projectThumbnail } from './project-card';
import {
  InvalidProjectCatalogError,
  PROJECT_CATALOG_FILE,
  loadProjectCatalog,
  parseProjectCatalog,
} from './project-catalog';

interface FixtureJson {
  readonly projects: Record<string, unknown>[];
  readonly [key: string]: unknown;
}

/** Copie modifiable de la fixture, pour fabriquer des cas invalides. */
function fixtureJson(): FixtureJson {
  return JSON.parse(readFileSync(FIXTURE_CATALOG_FILE, 'utf8')) as FixtureJson;
}

describe('parseProjectCatalog', () => {
  it('lit un catalogue valide', () => {
    const catalog = parseProjectCatalog(fixtureJson());

    expect(catalog.projects).toHaveLength(4);
    expect(catalog.projects[3].location).toBeNull();
    expect(catalog.types.map((type) => type.slug)).toContain('tertiaire');
  });

  it('refuse un type inconnu en indiquant le projet', () => {
    const json = fixtureJson();
    json.projects[0].types = ['inconnu'];

    expect(() => parseProjectCatalog(json)).toThrow(
      /projects\[0\]\.types.*inconnu/,
    );
  });

  it('signale un champ absent (catalogue à réimporter)', () => {
    const json = fixtureJson();
    delete json.projects[0].gallery;

    expect(() => parseProjectCatalog(json)).toThrow(
      /projects\[0\]\.gallery.*npm run projects:import/,
    );
  });

  it('refuse un slug en double', () => {
    const json = fixtureJson();
    json.projects[1].slug = json.projects[0].slug;

    expect(() => parseProjectCatalog(json)).toThrow(InvalidProjectCatalogError);
  });

  it.each([
    ['year', '2020'],
    ['title', ''],
    ['location', { lat: 120, lng: 0 }],
    ['architects', 'TVK'],
    ['heroImage', '../../etc/passwd.jpg'],
    ['heroImage', 'https://exemple.com/photo.jpg'],
    ['gallery', ['2026/04/photo.exe']],
    ['gallery', null],
    ['cost', ''],
  ])('refuse un champ %s invalide', (field, value) => {
    const json = fixtureJson();
    json.projects[0][field] = value;

    expect(() => parseProjectCatalog(json)).toThrow(InvalidProjectCatalogError);
  });
});

describe('data/projects.json (npm run projects:import)', () => {
  it('est présent, valide, avec une vignette par projet', () => {
    const catalog = loadProjectCatalog(PROJECT_CATALOG_FILE);

    expect(catalog.projects.length).toBeGreaterThan(300);
    const missing = catalog.projects
      .map((project) => projectThumbnail(project.slug).src)
      .filter((src) => !publicFileExists(src));
    expect(missing).toEqual([]);
  });

  it('référence l’image d’en-tête et la galerie de chaque fiche', () => {
    const { projects } = loadProjectCatalog(PROJECT_CATALOG_FILE);

    expect(projects.filter((project) => !project.heroImage)).toEqual([]);
    const photos = projects.reduce((sum, p) => sum + p.gallery.length, 0);
    expect(photos).toBeGreaterThan(3000);
  });
});
