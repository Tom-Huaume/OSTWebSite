import { createPageService } from '../../test/helpers/site-testing';
import { HOME_CONTENT } from './home.content';
import { HomeService } from './home.service';

describe('HomeService', () => {
  it('résout les liens : pages migrées en local, autres vers le site historique', async () => {
    const page = (await createPageService(HomeService)).getPage();

    expect(page.projects.items[0]).toEqual(
      expect.objectContaining({
        title: 'Féval RENNES (35)',
        href: 'https://www.ouest-structures.com/projet/feval-rennes-35/',
        inProgress: true,
      }),
    );
    expect(page.projects.items[0]).not.toHaveProperty('path');
    expect(page.projects.searchLink.href).toBe(
      'https://www.ouest-structures.com/projets/',
    );
  });

  it('suit LEGACY_SITE_URL', async () => {
    const page = (
      await createPageService(HomeService, {
        LEGACY_SITE_URL: 'https://ancien.example.com/',
      })
    ).getPage();

    expect(page.news.allPressLink.href).toBe(
      'https://ancien.example.com/projets/?fwp_projet_type=748b6432189f15c97112f15ceadbd5f2',
    );
  });

  it('reprend tout le contenu éditorial', async () => {
    const page = (await createPageService(HomeService)).getPage();

    expect(page.slides).toHaveLength(HOME_CONTENT.slides.length);
    expect(page.projects.items).toHaveLength(
      HOME_CONTENT.projects.items.length,
    );
    expect(page.news.press.flatMap((group) => group.articles)).toHaveLength(7);
  });

  it("utilise l'habillage de l'accueil (titre propre, bandeau SEO)", async () => {
    const { site } = (await createPageService(HomeService)).getPage();

    expect(site.title).toBe(HOME_CONTENT.title);
    expect(site.seoHeading).toBe(HOME_CONTENT.seoHeading);
    expect(site.breadcrumb).toEqual([]);
  });

  it("n'active pas la carte sans clé Google Maps", async () => {
    expect((await createPageService(HomeService)).getPage().map).toBeNull();
  });

  it('active la carte avec une clé Google Maps', async () => {
    const page = (
      await createPageService(HomeService, { GOOGLE_MAPS_API_KEY: 'test-key' })
    ).getPage();

    expect(page.map).toEqual({
      apiKey: 'test-key',
      locationsUrl: '/public/data/project-locations.json',
      markerIcon: '/public/images/markers/marker-single.png',
      clusterIcon: '/public/images/markers/marker-cluster.png',
    });
  });
});
