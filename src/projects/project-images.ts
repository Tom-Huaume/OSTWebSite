import { isMediaPath, mediaUrl } from '../shared/media';

/** Images de projets importées depuis l'administration. */
export const PROJECT_UPLOADS_FOLDER = 'projects';
const UPLOADED = /^\/uploads\/projects\/[a-f0-9-]{36}\.(?:jpg|png|webp)$/;
/** Vignettes importées du site historique, livrées avec le site (Git). */
const LEGACY_THUMBNAIL = /^\/public\/images\/projects\/[\w-]+\.jpg$/;

/** Vignette d'origine d'un projet importé (public/images/projects/). */
export function legacyThumbnail(slug: string): string {
  return `/public/images/projects/${slug}.jpg`;
}

/** Référence d'image acceptée dans le catalogue des projets. */
export function isImageRef(ref: string): boolean {
  return isMediaPath(ref) || UPLOADED.test(ref) || LEGACY_THUMBNAIL.test(ref);
}

/** Image importée depuis l'administration (supprimable avec son projet). */
export function isUploadedImage(ref: string): boolean {
  return UPLOADED.test(ref);
}

/** Adresse publique d'une image. */
export function imageUrl(ref: string): string {
  return ref.startsWith('/') ? ref : mediaUrl(ref);
}
