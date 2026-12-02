import { Controller, Get, Render } from '@nestjs/common';
import { LayoutService } from '../site/layout.service';
import { SITE_ROUTES } from '../site/site-routes';
import { LayoutViewModel } from '../site/site.types';

/** Page de texte : le contenu rédactionnel est dans la vue Handlebars. */
export interface TextPageViewModel {
  /** Habillage commun (clé « layout » réservée par hbs). */
  readonly site: LayoutViewModel;
  readonly title: string;
}

/** Pages de texte simples (Compétences, Recrutement). */
@Controller()
export class PagesController {
  constructor(private readonly layout: LayoutService) {}

  @Get('competences')
  @Render('skills')
  skills(): TextPageViewModel {
    return this.textPage(SITE_ROUTES.skills, 'Compétences');
  }

  @Get('recrutement')
  @Render('careers')
  careers(): TextPageViewModel {
    return this.textPage(SITE_ROUTES.careers, 'Recrutement');
  }

  private textPage(
    path: (typeof SITE_ROUTES)['skills' | 'careers'],
    title: string,
  ): TextPageViewModel {
    return { site: this.layout.forPage(path, title), title };
  }
}
