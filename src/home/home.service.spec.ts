import { Test } from '@nestjs/testing';
import { APP_CONFIG, loadAppConfig } from '../config/app.config';
import { HOME_CONTENT } from './home.content';
import { HomeService } from './home.service';

async function createService(
  env: Record<string, string> = {},
): Promise<HomeService> {
  const moduleRef = await Test.createTestingModule({
    providers: [
      HomeService,
      { provide: APP_CONFIG, useValue: loadAppConfig(env) },
    ],
  }).compile();
  return moduleRef.get(HomeService);
}

describe('HomeService', () => {
  it('résout les liens vers le site historique', async () => {
    const page = (await createService()).getPage();

    expect(page.navigation.map((link) => link.href)).toEqual([
      'https://www.ouest-structures.com/projets/',
      'https://www.ouest-structures.com/equipe/',
      'https://www.ouest-structures.com/competences/',
      'https://www.ouest-structures.com/recrutement/',
      'https://www.ouest-structures.com/contact/',
    ]);
    expect(page.projects.items[0]).toEqual(
      expect.objectContaining({
        title: 'Féval RENNES (35)',
        href: 'https://www.ouest-structures.com/projet/feval-rennes-35/',
        inProgress: true,
      }),
    );
    expect(page.projects.items[0]).not.toHaveProperty('path');
  });

  it('suit LEGACY_SITE_URL', async () => {
    const page = (
      await createService({ LEGACY_SITE_URL: 'https://ancien.example.com/' })
    ).getPage();

    expect(page.footer.links[0].href).toBe(
      'https://ancien.example.com/contact/',
    );
    expect(page.news.allPressLink.href).toBe(
      'https://ancien.example.com/projets/?fwp_projet_type=748b6432189f15c97112f15ceadbd5f2',
    );
  });

  it('reprend tout le contenu éditorial', async () => {
    const page = (await createService()).getPage();

    expect(page.slides).toHaveLength(HOME_CONTENT.slides.length);
    expect(page.projects.items).toHaveLength(
      HOME_CONTENT.projects.items.length,
    );
    expect(page.news.press.flatMap((group) => group.articles)).toHaveLength(7);
    expect(page.footer.offices).toHaveLength(4);
    expect(page.page.typekitKitId).toBe('rpo1yyp');
  });

  it("n'active pas la carte sans clé Google Maps", async () => {
    expect((await createService()).getPage().map).toBeNull();
  });

  it('active la carte avec une clé Google Maps', async () => {
    const page = (
      await createService({ GOOGLE_MAPS_API_KEY: 'test-key' })
    ).getPage();

    expect(page.map).toEqual({
      apiKey: 'test-key',
      locationsUrl: '/public/data/project-locations.json',
      markerIcon: '/public/images/markers/marker-single.png',
      clusterIcon: '/public/images/markers/marker-cluster.png',
    });
  });
});
