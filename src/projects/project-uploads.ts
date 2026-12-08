import { Inject, Injectable } from '@nestjs/common';
import { APP_CONFIG, AppConfig } from '../config/app.config';
import { ImageFolder } from '../storage/image-folder';
import { PROJECT_UPLOADS_FOLDER } from './project-images';

/** Photos de galerie : réduites par le navigateur, mais tolérance large. */
export const MAX_PROJECT_IMAGE_BYTES = 8 * 1024 * 1024;

/**
 * Images de projets importées depuis l'administration
 * (<STORAGE_DIR>/uploads/projects/, servies sous /uploads/projects/).
 * Les médias du site historique ne sont jamais supprimés par ce service.
 */
@Injectable()
export class ProjectUploads extends ImageFolder {
  constructor(@Inject(APP_CONFIG) config: AppConfig) {
    super(config.storageDir, PROJECT_UPLOADS_FOLDER, MAX_PROJECT_IMAGE_BYTES);
  }
}
