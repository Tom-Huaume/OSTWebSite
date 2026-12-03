import { Inject, Injectable } from '@nestjs/common';
import { APP_CONFIG, AppConfig } from '../config/app.config';
import { LinkResolver } from './link-resolver.service';
import { SITE_CONTENT } from './site.content';
import { SITE_ROUTES, SiteRoute } from './site-routes';
import { BreadcrumbItem, LayoutViewModel, SiteContent } from './site.types';

interface LayoutOptions {
  readonly currentPath: SiteRoute;
  readonly documentTitle: string;
  readonly breadcrumb: readonly BreadcrumbItem[];
  readonly seoHeading: string | null;
}

/** Construit l'habillage commun (en-tête, pied de page…) d'une page. */
@Injectable()
export class LayoutService {
  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly links: LinkResolver,
  ) {}

  private readonly content: SiteContent = SITE_CONTENT;

  /** Page d'accueil : titre propre, pas de fil d'Ariane, bandeau SEO. */
  forHome(documentTitle: string, seoHeading: string): LayoutViewModel {
    return this.build({
      currentPath: SITE_ROUTES.home,
      documentTitle,
      breadcrumb: [],
      seoHeading,
    });
  }

  /** Page intérieure : « <titre> - Ouest structures » et fil d'Ariane. */
  forPage(currentPath: SiteRoute, label: string): LayoutViewModel {
    return this.build({
      currentPath,
      documentTitle: `${label} - ${this.content.name}`,
      breadcrumb: [
        { label: 'Accueil', href: SITE_ROUTES.home },
        { label, href: null },
      ],
      seoHeading: null,
    });
  }

  /** Page rattachée à une rubrique : Accueil > rubrique > page. */
  forSubPage(
    section: SiteRoute,
    sectionLabel: string,
    label: string,
  ): LayoutViewModel {
    return this.build({
      currentPath: section,
      documentTitle: `${label} - ${this.content.name}`,
      breadcrumb: [
        { label: 'Accueil', href: SITE_ROUTES.home },
        { label: sectionLabel, href: section },
        { label, href: null },
      ],
      seoHeading: null,
    });
  }

  private build(options: LayoutOptions): LayoutViewModel {
    const { footer } = this.content;
    return {
      title: options.documentTitle,
      typekitKitId: this.config.typekitKitId,
      homeUrl: SITE_ROUTES.home,
      linkedinUrl: this.content.linkedinUrl,
      navigation: this.content.navigation.map((link) => ({
        label: link.label,
        href: this.links.resolve(link.path),
        isCurrent: link.path === options.currentPath,
      })),
      breadcrumb: options.breadcrumb,
      footer: {
        ...footer,
        links: footer.links.map((link) => this.links.withHref(link)),
      },
      cookieNotice: this.content.cookieNotice,
      seoHeading: options.seoHeading,
    };
  }
}
