import { createPageService } from '../../test/helpers/site-testing';
import { ProjectsService } from './projects.service';

describe('ProjectsService', () => {
  it('construit la page avec facettes, cartes et titre', async () => {
    const page = (await createPageService(ProjectsService)).getPage({});

    expect(page.site.title).toBe('Projets - Ouest structures');
    expect(page.results.total).toBe(4);
    expect(page.results.summary).toBe('4 projets trouvés.');
    expect(page.results.cards[0]).toEqual({
      title: 'Féval RENNES (35)',
      href: 'https://www.ouest-structures.com/projet/feval-rennes-35/',
      image: {
        src: '/public/images/projects/feval-rennes-35.jpg',
        width: 327,
        height: 271,
      },
      inProgress: true,
    });
    expect(page.filters.years).toEqual({
      min: 2012,
      max: 2026,
      from: 2012,
      to: 2026,
    });
    expect(page.pagination).toBeNull();
    expect(page.filters.hasActive).toBe(false);
  });

  it('masque les choix sans résultat, sauf ceux cochés', async () => {
    const service = await createPageService(ProjectsService);
    const page = service.getPage({ type: 'tertiaire' });

    // Les types restent tous proposés (leur facette ignore son propre choix)…
    expect(page.filters.types.map((t) => t.value)).toContain(
      'salles-multisports',
    );
    expect(
      page.filters.types.find((t) => t.value === 'tertiaire')?.checked,
    ).toBe(true);
    // … mais les matériaux sont restreints aux projets « tertiaire ».
    expect(page.filters.materials.map((m) => m.value)).toEqual([
      'beton-coule-en-place',
    ]);
    // Les listes déroulantes aussi, triées à la française.
    const architects = page.filters.selects.find(
      (s) => s.name === 'architecte',
    );
    expect(architects?.options.map((o) => o.value)).toEqual(['TVK']);
  });

  it('propose la recherche de lieu seulement avec une clé Google Maps', async () => {
    const without = (await createPageService(ProjectsService)).getPage({});
    const withKey = (
      await createPageService(ProjectsService, { GOOGLE_MAPS_API_KEY: 'k' })
    ).getPage({ lat: '48.1', lng: '-1.6', lieu: 'Rennes' });

    expect(without.filters.geography).toBeNull();
    expect(without.map).toBeNull();
    expect(withKey.filters.geography?.place).toBe('Rennes');
    expect(
      withKey.filters.geography?.radiusOptions.find((o) => o.selected)?.value,
    ).toBe(25);
    expect(withKey.map?.markersUrl).toBe('/projets/carte.json');
  });

  it('renvoie les marqueurs des projets filtrés ayant une position', async () => {
    const service = await createPageService(ProjectsService);

    expect(service.getMarkers({})).toHaveLength(3);
    expect(service.getMarkers({ materiau: 'paille' })).toEqual([]);
    expect(service.getMarkers({ type: 'tertiaire' })[0]).toEqual({
      lat: 48.1173,
      lng: -1.6778,
      title: 'Féval RENNES (35)',
      href: 'https://www.ouest-structures.com/projet/feval-rennes-35/',
      thumbnail: '/public/images/projects/feval-rennes-35.jpg',
    });
  });

  it('ramène une page trop grande à la dernière page', async () => {
    const page = (await createPageService(ProjectsService)).getPage({
      page: '99',
    });

    expect(page.results.cards).toHaveLength(4);
  });

  it('annonce l’absence de résultat', async () => {
    const page = (await createPageService(ProjectsService)).getPage({
      q: 'introuvable',
    });

    expect(page.results.cards).toEqual([]);
    expect(page.results.summary).toBe(
      'Aucun projet ne correspond à ces critères.',
    );
    expect(page.filters.hasActive).toBe(true);
  });
});
