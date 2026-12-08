import { Inject, Injectable } from '@nestjs/common';
import { APP_CONFIG, AppConfig } from '../config/app.config';
import { ImageFolder } from '../storage/image-folder';

export {
  InvalidPhotoError,
  UPLOADS_URL_PREFIX,
  detectImageType,
} from '../storage/image-folder';

export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

/** Portraits importés depuis l'administration (les portraits d'origine restent). */
@Injectable()
export class TeamPhotos extends ImageFolder {
  constructor(@Inject(APP_CONFIG) config: AppConfig) {
    super(config.storageDir, 'team', MAX_PHOTO_BYTES);
  }
}
