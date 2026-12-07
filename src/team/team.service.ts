import { Injectable } from '@nestjs/common';
import { LayoutService } from '../site/layout.service';
import { SITE_ROUTES } from '../site/site-routes';
import { splitIntoRows } from './team-data';
import { TEAM_CONTENT } from './team.content';
import { TeamStore } from './team.store';
import { TeamPageViewModel } from './team.types';

@Injectable()
export class TeamService {
  constructor(
    private readonly layout: LayoutService,
    private readonly store: TeamStore,
  ) {}

  async getPage(): Promise<TeamPageViewModel> {
    const team = await this.store.get();
    return {
      site: this.layout.forPage(SITE_ROUTES.team, TEAM_CONTENT.title),
      heading: {
        title: TEAM_CONTENT.title,
        intro: TEAM_CONTENT.intro,
        imageSrc: TEAM_CONTENT.heroImageSrc,
      },
      // Une section vide n'est pas affichée sur le site.
      groups: team.groups
        .filter((group) => group.members.length > 0)
        .map((group) => ({
          title: group.title,
          members: splitIntoRows(group.members, group.rows).flatMap((row) =>
            row.items.map((member) => ({
              ...member,
              rowSize: row.size,
              overlay: member.biography.trim() === '',
            })),
          ),
        })),
    };
  }
}
