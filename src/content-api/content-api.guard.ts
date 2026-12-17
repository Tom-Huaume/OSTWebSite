import {
  CanActivate,
  ExecutionContext,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request } from 'express';
import { ContentApiKey } from './content-api-key';

const BEARER = /^Bearer (\S+)$/;

/**
 * Accès réservé à l'application de bureau : en-tête
 * « Authorization: Bearer <clé> », la clé générée depuis l'administration ou, à
 * défaut, CONTENT_API_TOKEN. Sans clé, l'API est désactivée (503) plutôt
 * qu'ouverte.
 */
@Injectable()
export class ContentApiGuard implements CanActivate {
  constructor(private readonly key: ContentApiKey) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if ((await this.key.status()).source === 'none') {
      throw new ServiceUnavailableException(
        "API de contenu désactivée : aucune clé générée et CONTENT_API_TOKEN n'est pas configuré.",
      );
    }
    const request = context.switchToHttp().getRequest<Request>();
    const token = BEARER.exec(request.headers.authorization ?? '')?.[1];
    if (!token || !(await this.key.accepts(token))) {
      throw new UnauthorizedException('Jeton d’API invalide.');
    }
    return true;
  }
}
