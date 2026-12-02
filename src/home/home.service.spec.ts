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
    expect(page.projects.items[0].image.src).toBe(
      '/public/images/projects/feval-rennes-35.jpg',
    );
    expect(page.projects.searchLink.href).toBe('/projets/');
  });

  it('suit LEGACY_SITE_URL pour les pages non migrées', async () => {
    const page = (
      await createPageService(HomeService, {
        LEGACY_SITE_URL: 'https://ancien.example.com/',
      })
    ).getPage();

    expect(page.news.allPressLink.href).toBe(
      '/projets/?fwp_projet_type=748b6432189f15c97112f15ceadbd5f2',
    );
    expect(page.projects.items[0].href).toBe(
      'https://ancien.example.com/projet/feval-rennes-35/',
    );
  });

  it('reprend tout le contenu éditorial', async () => {
    const page = (await createPageService(HomeService)).getPage();

    expect(page.slides).toHaveLength(HOME_CONTENT.slides.length);
    // Les projets les plus récents du catalogue (4 dans la fixture de test).
    expect(page.projects.items.map((item) => item.title)).toEqual([
      'Féval RENNES (35)',
      'Vélodrome LOUDEAC (35)',
      'Musée Dobrée NANTES (44)',
      'Maison paille CESSON-SEVIGNE (35)',
    ]);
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
