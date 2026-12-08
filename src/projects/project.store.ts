import { Inject, Injectable } from '@nestjs/common';
import { join } from 'path';
import { APP_CONFIG, AppConfig } from '../config/app.config';
import { SerialQueue, readJsonFile, writeJsonFile } from '../storage/json-file';
import { PROJECT_CATALOG, parseProjectCatalog } from './project-catalog';
import { ProjectCatalog } from './project.types';

/**
 * Catalogue des projets, enregistré dans <STORAGE_DIR>/projects.json.
 * Au premier lancement, il est créé à partir de data/projects.json (import
 * du site historique, fourni par PROJECT_CATALOG). Une seule instance
 * Node.js : le cache mémoire fait foi après lecture.
 */
@Injectable()
export class ProjectStore {
  private readonly file: string;
  private readonly queue = new SerialQueue();
  private cache: ProjectCatalog | null = null;
  /** Vue publique, recalculée quand le catalogue change. */
  private publicView: { source: ProjectCatalog; view: ProjectCatalog } | null =
    null;

  constructor(
    @Inject(APP_CONFIG) config: AppConfig,
    @Inject(PROJECT_CATALOG) private readonly seed: ProjectCatalog,
  ) {
    this.file = join(config.storageDir, 'projects.json');
  }

  /** Catalogue complet (administration), projets masqués compris. */
  async get(): Promise<ProjectCatalog> {
    if (this.cache) return this.cache;
    return this.queue.run(async () => {
      if (this.cache) return this.cache;
      const json = await readJsonFile(this.file);
      this.cache = json === null ? this.seed : parseProjectCatalog(json);
      return this.cache;
    });
  }

  /** Catalogue du site public : projets publiés seulement. */
  async published(): Promise<ProjectCatalog> {
    const catalog = await this.get();
    if (this.publicView?.source !== catalog) {
      this.publicView = {
        source: catalog,
        view: {
          ...catalog,
          projects: catalog.projects.filter((project) => project.published),
        },
      };
    }
    return this.publicView.view;
  }

  /** Applique une modification, la valide et l'enregistre (une à la fois). */
  async update(
    edit: (catalog: ProjectCatalog) => ProjectCatalog,
  ): Promise<ProjectCatalog> {
    await this.get();
    return this.queue.run(async () => {
      const next = parseProjectCatalog(
        JSON.parse(JSON.stringify(edit(this.cache as ProjectCatalog))),
      );
      await writeJsonFile(this.file, next);
      this.cache = next;
      return next;
    });
  }
}
