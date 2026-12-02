import { fixtureCatalog } from '../../test/helpers/project-catalog';
import {
  NO_FILTERS,
  buildSearchQuery,
  hasActiveFilters,
  parsePage,
  parseProjectFilters,
} from './project-filters';

const catalog = fixtureCatalog();

describe('parseProjectFilters', () => {
  it('ne filtre rien sans paramètre', () => {
    expect(parseProjectFilters({}, catalog)).toEqual(NO_FILTERS);
    expect(hasActiveFilters(NO_FILTERS)).toBe(false);
  });

  it('lit les paramètres répétés et ignore les valeurs inconnues', () => {
    const filters = parseProjectFilters(
      { type: ['tertiaire', 'inconnu', 'tertiaire'], materiau: 'paille' },
      catalog,
    );
    expect(filters.types).toEqual(['tertiaire']);
    expect(filters.materials).toEqual(['paille']);
  });

  it('accepte les anciens liens FacetWP du site historique', () => {
    const filters = parseProjectFilters(
      {
        fwp_projet_type: '748b6432189f15c97112f15ceadbd5f2,tertiaire',
        fwp_projet_annee: '2020,2022',
        fwp_projet_recherche: 'musée',
      },
      catalog,
    );
    expect(filters.types).toEqual([
      '748b6432189f15c97112f15ceadbd5f2',
      'tertiaire',
    ]);
    expect([filters.yearMin, filters.yearMax]).toEqual([2020, 2022]);
    expect(filters.query).toBe('musée');
  });

  it('garde seulement les intervenants connus', () => {
    expect(parseProjectFilters({ architecte: 'TVK' }, catalog).architect).toBe(
      'TVK',
    );
    expect(
      parseProjectFilters({ architecte: '<script>' }, catalog).architect,
    ).toBeNull();
  });

  it('ignore les années égales aux bornes et inverse un intervalle à l’envers', () => {
    expect(
      parseProjectFilters({ annee_min: '2012', annee_max: '2026' }, catalog),
    ).toMatchObject({ yearMin: null, yearMax: null });
    expect(
      parseProjectFilters({ annee_min: '2022', annee_max: '2020' }, catalog),
    ).toMatchObject({ yearMin: 2020, yearMax: 2022 });
  });

  it('lit une recherche géographique et son rayon', () => {
    expect(
      parseProjectFilters(
        { lat: '48.11', lng: '-1.67', rayon: '50', lieu: 'Rennes' },
        catalog,
      ).proximity,
    ).toEqual({ lat: 48.11, lng: -1.67, radiusKm: 50, place: 'Rennes' });
  });

  it('applique le rayon par défaut et refuse des coordonnées invalides', () => {
    expect(
      parseProjectFilters({ lat: '48', lng: '-1', rayon: '7' }, catalog)
        .proximity?.radiusKm,
    ).toBe(25);
    expect(
      parseProjectFilters({ lat: '480', lng: '-1' }, catalog).proximity,
    ).toBeNull();
  });
});

describe('parsePage', () => {
  it.each([
    [{}, 1],
    [{ page: '3' }, 3],
    [{ page: '0' }, 1],
    [{ page: 'abc' }, 1],
    [{ fwp_paged: '2' }, 2],
  ])('%p → page %i', (query, expected) => {
    expect(parsePage(query)).toBe(expected);
  });
});

describe('buildSearchQuery', () => {
  it('produit une URL canonique, stable et relisible', () => {
    const filters = parseProjectFilters(
      {
        q: 'musée',
        type: ['tertiaire', 'equipements-publics'],
        architecte: 'Bijoy Jain',
      },
      catalog,
    );
    const query = buildSearchQuery(filters, 2);

    expect(query).toBe(
      '?type=tertiaire&type=equipements-publics&architecte=Bijoy+Jain&q=mus%C3%A9e&page=2',
    );
    const reparsed = parseProjectFilters(
      Object.fromEntries(
        [...new URLSearchParams(query).entries()].reduce(
          (acc, [key, value]) => acc.set(key, [...(acc.get(key) ?? []), value]),
          new Map<string, string[]>(),
        ),
      ),
      catalog,
    );
    expect(reparsed).toEqual(filters);
  });

  it('renvoie une chaîne vide sans filtre ni page', () => {
    expect(buildSearchQuery(NO_FILTERS)).toBe('');
  });
});
