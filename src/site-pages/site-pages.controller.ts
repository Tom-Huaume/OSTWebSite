import {
  Controller,
  Get,
  NotFoundException,
  Param,
  Render,
} from '@nestjs/common';
import { SitePageStore } from './site-page.store';
import { SitePageViewModel, SitePagesService } from './site-pages.service';

/**
 * Pages créées dans l'administration, servies à la racine (/<slug>/).
 * Module importé en dernier : les routes du site restent prioritaires.
 */
@Controller()
export class SitePagesController {
  constructor(
    private readonly store: SitePageStore,
    private readonly pages: SitePagesService,
  ) {}

  @Get(':slug')
  @Render('site-page')
  async show(@Param('slug') slug: string): Promise<SitePageViewModel> {
    const page = this.store.publishedPage(slug);
    if (!page) throw new NotFoundException();
    return this.pages.view(page);
  }
}
