import {
  CanActivate,
  ExecutionContext,
  Inject,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { createHash, timingSafeEqual } from 'crypto';
import type { Request } from 'express';
import { APP_CONFIG, AppConfig } from '../config/app.config';

const BEARER = /^Bearer (\S+)$/;

/** Empreintes de même longueur : comparaison en temps constant. */
function sameSecret(a: string, b: string): boolean {
  const digest = (value: string) => createHash('sha256').update(value).digest();
  return timingSafeEqual(digest(a), digest(b));
}

/**
 * Accès réservé à l'application de bureau : en-tête
 * « Authorization: Bearer <CONTENT_API_TOKEN> ». Sans jeton configuré, l'API
 * est désactivée (503) plutôt qu'ouverte.
 */
@Injectable()
export class ContentApiGuard implements CanActivate {
  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {}

  canActivate(context: ExecutionContext): boolean {
    const expected = this.config.contentApiToken;
    if (expected === null) {
      throw new ServiceUnavailableException(
        "API de contenu désactivée : CONTENT_API_TOKEN n'est pas configuré.",
      );
    }
    const request = context.switchToHttp().getRequest<Request>();
    const token = BEARER.exec(request.headers.authorization ?? '')?.[1];
    if (!token || !sameSecret(token, expected)) {
      throw new UnauthorizedException('Jeton d’API invalide.');
    }
    return true;
  }
}
