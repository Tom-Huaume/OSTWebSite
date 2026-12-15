import { Inject, Injectable } from '@nestjs/common';
import { createHash } from 'crypto';
import { join } from 'path';
import {
  Observable,
  Subject,
  concatMap,
  distinctUntilChanged,
  map,
  startWith,
} from 'rxjs';
import { APP_CONFIG, AppConfig } from '../config/app.config';
import { SerialQueue, readJsonFile, writeJsonFile } from '../storage/json-file';
import { PROJECT_CATALOG, parseProjectCatalog } from './project-catalog';
import { ProjectCatalog } from './project.types';

/**
 * Empreinte du contenu : identique après un redémarrage du site, différente
 * dès qu'un projet, une catégorie ou l'ordre change.
 */
export function catalogVersion(catalog: ProjectCatalog): string {
  return createHash('sha256')
    .update(JSON.stringify(catalog))
    .digest('hex')
    .slice(0, 16);
}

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
  private readonly updated = new Subject<void>();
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
      this.updated.next();
      return next;
    });
  }

  /**
   * Version du catalogue : celle du moment à l'abonnement, puis une par
   * changement, quelle qu'en soit l'origine (administration ou API).
   */
  versions(): Observable<string> {
    return this.updated.pipe(
      startWith(undefined),
      // Relu à chaque signal : la version émise est toujours la dernière.
      concatMap(() => this.get()),
      map(catalogVersion),
      distinctUntilChanged(),
    );
  }
}
