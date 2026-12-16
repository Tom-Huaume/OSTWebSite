import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpStatus,
  NotFoundException,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { LayoutService } from './layout.service';
import { SITE_ROUTES } from './site-routes';

const TITLE = 'Page introuvable';

/**
 * Adresse inconnue ou contenu retiré du site : page aux couleurs du site pour
 * un visiteur, JSON pour les autres appels (images, scripts, API). Un projet
 * masqué n'est pas distingué d'un projet inexistant.
 */
@Catch(NotFoundException)
export class NotFoundFilter implements ExceptionFilter {
  constructor(private readonly layout: LayoutService) {}

  catch(error: NotFoundException, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const response = http.getResponse<Response>();
    response.status(HttpStatus.NOT_FOUND);
    // JSON en premier : seul un navigateur qui ouvre une page demande du HTML.
    if (http.getRequest<Request>().accepts(['json', 'html']) !== 'html') {
      response.json(error.getResponse());
      return;
    }
    response.render('not-found', {
      site: this.layout.forSitePage('', TITLE),
      title: TITLE,
      projectsHref: SITE_ROUTES.projects,
      homeHref: SITE_ROUTES.home,
    });
  }
}
