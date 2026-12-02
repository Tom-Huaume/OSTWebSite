import { Inject, Injectable } from '@nestjs/common';
import { APP_CONFIG, AppConfig } from '../config/app.config';
import { MIGRATED_PATHS } from './site-routes';
import { WithHref } from './site.types';

/** Base factice pour analyser un chemin relatif sans dépendre d'un domaine. */
const PARSE_BASE = 'http://site.local';

/**
 * Résout les chemins de contenu : les pages migrées restent locales, les
 * autres pointent vers le site historique.
 */
@Injectable()
export class LinkResolver {
  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {}

  resolve(path: string): string {
    const { pathname } = new URL(path, PARSE_BASE);
    return MIGRATED_PATHS.has(pathname)
      ? path
      : new URL(path, this.config.legacySiteUrl).href;
  }

  withHref<T extends { readonly path: string }>(item: T): WithHref<T> {
    const rest = Object.fromEntries(
      Object.entries(item).filter(([key]) => key !== 'path'),
    ) as Omit<T, 'path'>;
    return { ...rest, href: this.resolve(item.path) };
  }
}
