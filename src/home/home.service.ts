import { Injectable } from '@nestjs/common';
import { LayoutService } from '../site/layout.service';
import { toProjectCard } from '../projects/project-card';
import { ProjectsService } from '../projects/projects.service';
import { MAP_ICONS } from '../shared/map-assets';
import { LinkResolver } from '../site/link-resolver.service';
import { HOME_CONTENT } from './home.content';
import { HomeContent, HomePageViewModel, MapViewModel } from './home.types';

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
  ) {}

  getPage(content: HomeContent = HOME_CONTENT): HomePageViewModel {
    const links = this.links;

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
        items: this.projects
          .latest(content.projects.latestCount)
          .map((project) => toProjectCard(project, links)),
      },
      keywords: content.keywords,
      map: MAP_ASSETS,
    };
  }
}
