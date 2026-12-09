import { Inject, Injectable } from '@nestjs/common';
import { APP_CONFIG, AppConfig } from '../config/app.config';
import { ImageFolder } from '../storage/image-folder';

/** Réduites par le navigateur avant l'envoi : la limite reste large. */
export const MAX_PAGE_IMAGE_BYTES = 8 * 1024 * 1024;

/** Images des pages créées (<STORAGE_DIR>/uploads/pages/, servies sous /uploads/pages/). */
@Injectable()
export class PageImages extends ImageFolder {
  constructor(@Inject(APP_CONFIG) config: AppConfig) {
    super(config.storageDir, 'pages', MAX_PAGE_IMAGE_BYTES);
  }
}
