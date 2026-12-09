import { Global, Module } from '@nestjs/common';
import { PageImages } from './page-images';
import { SitePageStore } from './site-page.store';

/**
 * Stockage des pages créées : global, car le menu et les liens du site
 * (SiteModule) en dépendent autant que l'administration.
 */
@Global()
@Module({
  providers: [SitePageStore, PageImages],
  exports: [SitePageStore, PageImages],
})
export class SitePageStoreModule {}
