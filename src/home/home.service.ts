import { Inject, Injectable } from '@nestjs/common';
import { APP_CONFIG, AppConfig } from '../config/app.config';
import { HOME_CONTENT } from './home.content';
import {
  HomeContent,
  HomePageViewModel,
  MapViewModel,
  WithHref,
} from './home.types';

const MAP_ASSETS = {
  locationsUrl: '/public/data/project-locations.json',
  markerIcon: '/public/images/markers/marker-single.png',
  clusterIcon: '/public/images/markers/marker-cluster.png',
} as const;

@Injectable()
export class HomeService {
  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {}

  getPage(content: HomeContent = HOME_CONTENT): HomePageViewModel {
    const withHref = <T extends { readonly path: string }>(
      item: T,
    ): WithHref<T> => this.resolveLink(item);

    return {
      page: {
        title: content.title,
        typekitKitId: this.config.typekitKitId,
        homeUrl: '/',
      },
      seoHeading: content.seoHeading,
      linkedinUrl: content.linkedinUrl,
      navigation: content.navigation.map(withHref),
      slides: content.slides.map(withHref),
      intro: content.intro,
      news: {
        title: content.news.title,
        paragraphs: content.news.paragraphs,
        pressIntro: content.news.pressIntro,
        press: content.news.press.map((group) => ({
          publication: group.publication,
          articles: group.articles.map(withHref),
        })),
        allPressLink: withHref(content.news.allPressLink),
      },
      projects: {
        title: content.projects.title,
        searchLink: withHref(content.projects.searchLink),
        items: content.projects.items.map(withHref),
      },
      keywords: content.keywords,
      footer: { ...content.footer, links: content.footer.links.map(withHref) },
      cookieNotice: content.cookieNotice,
      map: this.buildMap(),
    };
  }

  /** Les pages non migrées restent servies par le site historique. */
  private resolveLink<T extends { readonly path: string }>(
    item: T,
  ): WithHref<T> {
    const href = new URL(item.path, this.config.legacySiteUrl).href;
    const rest = Object.fromEntries(
      Object.entries(item).filter(([key]) => key !== 'path'),
    ) as Omit<T, 'path'>;
    return { ...rest, href };
  }

  private buildMap(): MapViewModel | null {
    const apiKey = this.config.googleMapsApiKey;
    return apiKey === null ? null : { apiKey, ...MAP_ASSETS };
  }
}
