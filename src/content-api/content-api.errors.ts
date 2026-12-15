import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import type { Response } from 'express';
import { InvalidProjectCatalogError } from '../projects/project-catalog';
import { ProjectDataError } from '../projects/project-editing';
import { SettingsError } from '../site-settings/settings-error';
import { InvalidPhotoError } from '../storage/image-folder';
import { PayloadError } from './project-payload';

/** Erreurs de données : 400 avec un message lisible par l'utilisateur. */
const BAD_REQUEST = [
  PayloadError,
  ProjectDataError,
  InvalidProjectCatalogError,
  InvalidPhotoError,
  SettingsError,
];

/** Réponses d'erreur de l'API : toujours { message } en JSON. */
@Catch()
export class ContentApiErrorFilter implements ExceptionFilter {
  catch(error: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();
    if (error instanceof HttpException) {
      const body = error.getResponse();
      const detail =
        typeof body === 'string'
          ? body
          : (body as { message?: unknown }).message;
      const message = typeof detail === 'string' ? detail : error.message;
      response.status(error.getStatus()).json({ message });
      return;
    }
    if (BAD_REQUEST.some((type) => error instanceof type)) {
      response
        .status(HttpStatus.BAD_REQUEST)
        .json({ message: (error as Error).message });
      return;
    }
    console.error('[api/v1]', error);
    response
      .status(HttpStatus.INTERNAL_SERVER_ERROR)
      .json({ message: 'Erreur interne du serveur.' });
  }
}
