import { Injectable, Optional } from '@nestjs/common';
import { LayoutService } from '../site/layout.service';
import { toProjectCard } from '../projects/project-card';
import { ProjectsService } from '../projects/projects.service';
import { MAP_ICONS } from '../shared/map-assets';
import { LinkResolver } from '../site/link-resolver.service';
import { DEFAULT_HOME } from '../site-settings/site-settings-data';
import { SiteSettingsStore } from '../site-settings/site-settings.store';
import { HomeSections } from '../site-settings/site-settings.types';
import { HomeContent, HomePageViewModel, MapViewModel } from './home.types';

/** Contenu de l'accueil ; sections toutes affichées si non précisé. */
type HomeInput = HomeContent & { readonly show?: HomeSections };

const MAP_ASSETS: MapViewModel = {
  locationsUrl: '/public/data/project-locations.json',
  ...MAP_ICONS,
};

@Injectable()
export class HomeService {
  constructor(
    private readonly layout: LayoutService,
    private readonly links: LinkResolver,
    private readonly projects: ProjectsService,
    @Optional() private readonly settings?: SiteSettingsStore,
  ) {}

  /** Accueil, avec les réglages enregistrés (ou `content`, pour l'aperçu). */
  async getPage(content?: HomeInput): Promise<HomePageViewModel> {
    const source: HomeInput =
      content ?? this.settings?.snapshot().home ?? DEFAULT_HOME;
    return this.build(source);
  }

  private async build(content: HomeInput): Promise<HomePageViewModel> {
    const links = this.links;
    const show = content.show ?? DEFAULT_HOME.show;
    const latest = await this.projects.latest(content.projects.latestCount);

    return {
      site: this.layout.forHome(content.title, content.seoHeading),
      slides: content.slides.map((slide) => links.withHref(slide)),
      intro: content.intro,
      news: {
        title: content.news.title,
        paragraphs: content.news.paragraphs,
        pressIntro: content.news.pressIntro,
        press: content.news.press.map((group) => ({
          publication: group.publication,
          articles: group.articles.map((article) => links.withHref(article)),
        })),
        allPressLink: links.withHref(content.news.allPressLink),
      },
      projects: {
        title: content.projects.title,
        searchLink: links.withHref(content.projects.searchLink),
        items: latest.map((project) => toProjectCard(project, links)),
      },
      keywords: content.keywords,
      // Carte : script chargé seulement si la section est affichée.
      map: show.map ? MAP_ASSETS : null,
      show: { ...show, slider: show.slider && content.slides.length > 0 },
    };
  }
}
