import { Inject, Injectable, OnModuleInit } from '@nestjs/common';
import { join } from 'path';
import { APP_CONFIG, AppConfig } from '../config/app.config';
import { SerialQueue, readJsonFile, writeJsonFile } from '../storage/json-file';
import {
  DEFAULT_SETTINGS,
  SettingsError,
  parseSiteSettings,
} from './site-settings-data';
import { SettingsPage, SiteSettings } from './site-settings.types';

/** Enregistrement refusé : la page a été modifiée par ailleurs depuis son ouverture. */
export class SettingsConflictError extends SettingsError {
  constructor() {
    super(
      'Ces réglages ont été modifiés par ailleurs depuis leur ouverture : rechargez la page avant d’enregistrer',
    );
    this.name = 'SettingsConflictError';
  }
}

/**
 * Réglages de l'accueil et de la page Contact (<STORAGE_DIR>/site-settings.json),
 * avec le contenu d'origine tant que rien n'est enregistré. Lus au démarrage :
 * le pied de page (agences) en dispose sans attente.
 */
@Injectable()
export class SiteSettingsStore implements OnModuleInit {
  private readonly file: string;
  private readonly queue = new SerialQueue();
  private cache: SiteSettings = DEFAULT_SETTINGS;
  private loaded = false;

  constructor(@Inject(APP_CONFIG) config: AppConfig) {
    this.file = join(config.storageDir, 'site-settings.json');
  }

  async onModuleInit(): Promise<void> {
    await this.get();
  }

  async get(): Promise<SiteSettings> {
    if (this.loaded) return this.cache;
    return this.queue.run(async () => {
      if (this.loaded) return this.cache;
      const json = await readJsonFile(this.file);
      this.cache = json === null ? DEFAULT_SETTINGS : parseSiteSettings(json);
      this.loaded = true;
      return this.cache;
    });
  }

  /** Dernier état connu, sans attente. */
  snapshot(): SiteSettings {
    return this.cache;
  }

  /**
   * Remplace les réglages d'une page. `version` : celle affichée dans
   * l'éditeur ; refus si un autre administrateur a enregistré entre-temps.
   */
  async save<P extends SettingsPage>(
    page: P,
    value: SiteSettings[P],
    version: string | null,
  ): Promise<SiteSettings> {
    await this.get();
    return this.queue.run(async () => {
      if (version !== null && version !== this.cache.versions[page]) {
        throw new SettingsConflictError();
      }
      const next = parseSiteSettings(
        JSON.parse(
          JSON.stringify({
            ...this.cache,
            [page]: value,
            versions: {
              ...this.cache.versions,
              [page]: new Date().toISOString(),
            },
          }),
        ) as unknown,
      );
      await writeJsonFile(this.file, next);
      this.cache = next;
      return next;
    });
  }
}
