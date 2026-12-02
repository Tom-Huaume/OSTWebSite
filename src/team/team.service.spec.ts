import { publicFileExists } from '../../test/helpers/public-files';
import { createPageService } from '../../test/helpers/site-testing';
import { TEAM_CONTENT } from './team.content';
import { TeamService } from './team.service';

describe('TeamService', () => {
  it('construit la page Equipe', async () => {
    const page = (await createPageService(TeamService)).getPage();

    expect(page.site.title).toBe('Equipe - Ouest structures');
    expect(page.heading.title).toBe('Equipe');
    expect(page.groups[0].members).toHaveLength(6);
    expect(page.groups[0].members[1]).toEqual(
      expect.objectContaining({
        name: 'Hubert Duret',
        roles: ['Président', 'Directeur Technique', 'Ingénieur Structures'],
      }),
    );
  });
});

describe('TEAM_CONTENT', () => {
  const images = [
    TEAM_CONTENT.heroImageSrc,
    ...TEAM_CONTENT.groups.flatMap((group) =>
      group.members.map((member) => member.photo.src),
    ),
  ];

  it.each(images)('%s est présent dans public/', (url) => {
    expect(publicFileExists(url)).toBe(true);
  });
});
