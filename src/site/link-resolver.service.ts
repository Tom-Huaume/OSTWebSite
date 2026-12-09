import { Inject, Injectable, Optional } from '@nestjs/common';
import { APP_CONFIG, AppConfig } from '../config/app.config';
import { SitePageStore } from '../site-pages/site-page.store';
import { isMigratedPath } from './site-routes';
import { WithHref } from './site.types';

/** Base factice pour analyser un chemin relatif sans dépendre d'un domaine. */
const PARSE_BASE = 'http://site.local';

/**
 * Résout les chemins de contenu : les pages migrées et les pages créées dans
 * l'administration (publiées) restent locales, les autres pointent vers le
 * site historique.
 */
@Injectable()
export class LinkResolver {
  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    @Optional() private readonly pages?: SitePageStore,
  ) {}

  resolve(path: string): string {
    const { pathname } = new URL(path, PARSE_BASE);
    return isMigratedPath(pathname) || this.isSitePage(pathname)
      ? path
      : new URL(path, this.config.legacySiteUrl).href;
  }

  withHref<T extends { readonly path: string }>(item: T): WithHref<T> {
    const rest = Object.fromEntries(
      Object.entries(item).filter(([key]) => key !== 'path'),
    ) as Omit<T, 'path'>;
    return { ...rest, href: this.resolve(item.path) };
  }

  /** /<slug>/ d'une page créée et publiée. */
  private isSitePage(pathname: string): boolean {
    const slug = /^\/([a-z0-9-]+)\/?$/.exec(pathname)?.[1];
    return slug !== undefined && this.pages?.publishedPage(slug) != null;
  }
}
