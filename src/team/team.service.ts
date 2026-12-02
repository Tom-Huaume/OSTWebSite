import { Injectable } from '@nestjs/common';
import { LayoutService } from '../site/layout.service';
import { SITE_ROUTES } from '../site/site-routes';
import { TEAM_CONTENT } from './team.content';
import { TeamContent, TeamPageViewModel } from './team.types';

@Injectable()
export class TeamService {
  constructor(private readonly layout: LayoutService) {}

  getPage(content: TeamContent = TEAM_CONTENT): TeamPageViewModel {
    return {
      site: this.layout.forPage(SITE_ROUTES.team, content.title),
      heading: {
        title: content.title,
        intro: content.intro,
        imageSrc: content.heroImageSrc,
      },
      groups: content.groups,
    };
  }
}
