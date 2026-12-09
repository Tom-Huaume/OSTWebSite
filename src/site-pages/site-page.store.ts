import { Inject, Injectable, OnModuleInit } from '@nestjs/common';
import { join } from 'path';
import { APP_CONFIG, AppConfig } from '../config/app.config';
import { SerialQueue, readJsonFile, writeJsonFile } from '../storage/json-file';
import { withDefaultPages } from './default-pages';
import { parseSitePages } from './site-page-data';
import { SitePage, SitePages } from './site-page.types';

const EMPTY: SitePages = { pages: [], imported: [] };

/**
 * Pages créées dans l'administration, enregistrées dans
 * <STORAGE_DIR>/pages.json. Lues au démarrage : le menu et les liens du site
 * (construits sans attente) en disposent à chaque requête. Une seule instance
 * Node.js : le cache mémoire fait foi.
 */
@Injectable()
export class SitePageStore implements OnModuleInit {
  private readonly file: string;
  private readonly queue = new SerialQueue();
  private cache: SitePages = EMPTY;
  private loaded = false;

  constructor(@Inject(APP_CONFIG) config: AppConfig) {
    this.file = join(config.storageDir, 'pages.json');
  }

  async onModuleInit(): Promise<void> {
    await this.get();
  }

  async get(): Promise<SitePages> {
    if (this.loaded) return this.cache;
    return this.queue.run(async () => {
      if (this.loaded) return this.cache;
      const json = await readJsonFile(this.file);
      const stored = json === null ? EMPTY : parseSitePages(json);
      // Pages du site d'origine (Compétences, Recrutement) reprises une fois.
      const complete = withDefaultPages(stored, new Date().toISOString());
      if (complete !== stored) await writeJsonFile(this.file, complete);
      this.cache = complete;
      this.loaded = true;
      return this.cache;
    });
  }

  /** Dernier état connu, sans attente (menu, résolution des liens). */
  snapshot(): SitePages {
    return this.cache;
  }

  /** Page publiée à cette adresse, ou null. */
  publishedPage(slug: string): SitePage | null {
    return (
      this.cache.pages.find((page) => page.published && page.slug === slug) ??
      null
    );
  }

  /** Applique une modification et l'enregistre (une à la fois). */
  async update(edit: (data: SitePages) => SitePages): Promise<SitePages> {
    await this.get();
    return this.queue.run(async () => {
      const next = parseSitePages(
        JSON.parse(JSON.stringify(edit(this.cache))) as unknown,
      );
      await writeJsonFile(this.file, next);
      this.cache = next;
      return next;
    });
  }
}
