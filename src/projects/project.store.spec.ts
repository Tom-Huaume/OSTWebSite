import { existsSync, readFileSync } from 'fs';
import { join } from 'path';
import { fixtureCatalog } from '../../test/helpers/project-catalog';
import { temporaryStorageDir } from '../../test/helpers/storage';
import { loadAppConfig } from '../config/app.config';
import { setPublished } from './project-editing';
import { ProjectStore } from './project.store';

describe('ProjectStore', () => {
  it('part de l’import, enregistre les modifications et filtre le site public', async () => {
    const storageDir = temporaryStorageDir();
    const seed = fixtureCatalog();
    const store = new ProjectStore(
      loadAppConfig({ STORAGE_DIR: storageDir }),
      seed,
    );
    const file = join(storageDir, 'projects.json');

    expect(await store.get()).toBe(seed);
    expect(existsSync(file)).toBe(false);

    const hidden = seed.projects[0].slug;
    await store.update((catalog) => setPublished(catalog, hidden, false));

    const saved = JSON.parse(readFileSync(file, 'utf8')) as {
      projects: { slug: string; published: boolean }[];
    };
    expect(saved.projects[0]).toEqual(
      expect.objectContaining({ slug: hidden, published: false }),
    );
    expect((await store.get()).projects).toHaveLength(seed.projects.length);
    const published = await store.published();
    expect(published.projects.map((p) => p.slug)).not.toContain(hidden);

    // Relecture du fichier par une nouvelle instance (redémarrage).
    const reloaded = new ProjectStore(
      loadAppConfig({ STORAGE_DIR: storageDir }),
      seed,
    );
    expect((await reloaded.get()).projects[0].published).toBe(false);
  });

  it('refuse une modification qui rendrait le catalogue invalide', async () => {
    const store = new ProjectStore(
      loadAppConfig({ STORAGE_DIR: temporaryStorageDir() }),
      fixtureCatalog(),
    );
    await expect(
      store.update((catalog) => ({
        ...catalog,
        projects: [...catalog.projects, catalog.projects[0]],
      })),
    ).rejects.toThrow(/en double/);
    expect((await store.get()).projects).toHaveLength(4);
  });
});
