import { Global, Inject, Injectable, Module } from '@nestjs/common';
import { APP_CONFIG, AppConfig } from '../config/app.config';
import { ImageFolder } from '../storage/image-folder';
import { SiteSettingsStore } from './site-settings.store';

export const MAX_SITE_IMAGE_BYTES = 8 * 1024 * 1024;

/** Images de l'accueil (<STORAGE_DIR>/uploads/site/, servies sous /uploads/site/). */
@Injectable()
export class SiteImages extends ImageFolder {
  constructor(@Inject(APP_CONFIG) config: AppConfig) {
    super(config.storageDir, 'site', MAX_SITE_IMAGE_BYTES);
  }

  /** Supprime les images importées qui servaient `before` et plus `after`. */
  async removeUnused(
    before: readonly string[],
    after: readonly string[],
  ): Promise<void> {
    const used = new Set(after);
    await Promise.all(
      before.filter((src) => !used.has(src)).map((src) => this.remove(src)),
    );
  }
}

/** Global : le pied de page (SiteModule) dépend des agences. */
@Global()
@Module({
  providers: [SiteSettingsStore, SiteImages],
  exports: [SiteSettingsStore, SiteImages],
})
export class SiteSettingsModule {}
