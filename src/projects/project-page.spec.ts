import { createPageService } from '../../test/helpers/site-testing';
import { ProjectsService } from './projects.service';

describe('ProjectsService.getProjectPage', () => {
  async function page(slug: string) {
    return (await createPageService(ProjectsService)).getProjectPage(slug);
  }

  it('renvoie null pour un projet inconnu', async () => {
    expect(await page('inconnu')).toBeNull();
  });

  it('reprend titre, fil d’Ariane, introduction et image d’en-tête', async () => {
    const project = await page('feval-rennes-35');

    expect(project?.title).toBe('Féval RENNES (35)');
    expect(project?.site.title).toBe('Féval RENNES (35) - Ouest structures');
    expect(project?.site.breadcrumb).toEqual([
      { label: 'Accueil', href: '/' },
      { label: 'Projets', href: '/projets/' },
      { label: 'Féval RENNES (35)', href: null },
    ]);
    expect(project?.site.navigation.find((link) => link.isCurrent)?.label).toBe(
      'Projets',
    );
    expect(project?.description).toEqual([
      'Tour de logements.',
      'Etudes par:',
      '‣ Corentin L.',
    ]);
    expect(project?.heroImage).toEqual({
      src: '/medias/2026/04/feval-1183x622.jpg',
      width: 1183,
      height: 622,
    });
  });

  it('range les rubriques comme le site d’origine, avec liens de recherche', async () => {
    const project = await page('feval-rennes-35');
    const titles = project?.infoColumns.map((column) =>
      column.map((info) => info.title),
    );

    expect(titles).toEqual([
      [
        'Mission Ouest Structures',
        'Architectes',
        'Entreprise',
        "Maitres d'ouvrage",
        'Cout de construction',
      ],
      ['Matériaux & Techniques', 'Type de projet', 'Année'],
    ]);
    const [left, right] = project?.infoColumns ?? [];
    expect(left[1].items).toEqual([
      { label: 'TVK', href: '/projets/?architecte=TVK' },
    ]);
    expect(left[3].items[0].href).toBe('/projets/?maitre_ouvrage=BATI+ARMOR');
    expect(left[4].items).toEqual([{ label: '41 000 000€', href: null }]);
    expect(right[0].items).toEqual([
      {
        label: 'Béton coulé en place',
        href: '/projets/?materiau=beton-coule-en-place',
      },
    ]);
    expect(right[2].items).toEqual([{ label: '2026', href: null }]);
  });

  it('omet les rubriques vides', async () => {
    const project = await page('maison-paille-cesson-35');
    const titles = project?.infoColumns.flat().map((info) => info.title);

    expect(titles).toEqual(['Architectes', 'Matériaux & Techniques', 'Année']);
  });

  it('propose carte et galerie seulement quand elles existent', async () => {
    const feval = await page('feval-rennes-35');
    const paille = await page('maison-paille-cesson-35');

    expect(feval?.map).toEqual({
      lat: 48.1173,
      lng: -1.6778,
      markerIcon: '/public/images/markers/marker-single.png',
    });
    expect(feval?.gallery).toEqual([
      {
        src: '/medias/2026/04/feval-1.jpg',
        alt: 'Féval RENNES (35) — photo 1',
      },
      {
        src: '/medias/2026/04/feval-2.jpg',
        alt: 'Féval RENNES (35) — photo 2',
      },
    ]);
    expect(paille?.map).toBeNull();
    expect(paille?.gallery).toEqual([]);
    expect(paille?.heroImage).toBeNull();
  });
});
