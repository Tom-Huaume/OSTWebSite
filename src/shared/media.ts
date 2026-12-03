import type { NextFunction, Request, Response } from 'express';

/**
 * Médias des fiches projet (images d'en-tête et galeries, ≈650 Mo) : trop
 * lourds pour Git, ils sont téléchargés sur le serveur, dans `medias/`, par
 * deploy/fetch-project-media.mjs (lancé par le launcher). Leurs chemins sont
 * ceux du dossier `uploads` du WordPress (« 2026/04/photo.jpg »).
 */
export const MEDIA_URL_PREFIX = '/medias/';

/** Dossier des médias sur le site historique. */
export const LEGACY_UPLOADS_PATH = 'voy_content/uploads/';

/** Chemin relatif d'image accepté : ni absolu, ni « .. », extension d'image. */
export const MEDIA_PATH = /^[\w-]+(?:\/[\w.-]+)*\.(?:jpe?g|png|gif|webp|bmp)$/i;

export function isMediaPath(path: string): boolean {
  return MEDIA_PATH.test(path) && !path.split('/').includes('..');
}

export function mediaUrl(path: string): string {
  return `${MEDIA_URL_PREFIX}${path}`;
}

/**
 * Média absent du serveur (pas encore téléchargé, ou poste de développement) :
 * redirection temporaire vers le même fichier sur le site historique.
 */
export function legacyMediaFallback(legacySiteUrl: URL) {
  return (request: Request, response: Response, next: NextFunction): void => {
    const path = request.path.replace(/^\//, '');
    if (
      (request.method !== 'GET' && request.method !== 'HEAD') ||
      !isMediaPath(path)
    ) {
      next();
      return;
    }
    response.redirect(
      302,
      new URL(`${LEGACY_UPLOADS_PATH}${path}`, legacySiteUrl).href,
    );
  };
}
