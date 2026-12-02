import { fixtureCatalog } from '../../test/helpers/project-catalog';
import { NO_FILTERS } from './project-filters';
import {
  countValues,
  distanceKm,
  filterProjects,
  normalizeText,
  sortAlphabetically,
} from './project-search';
import { ProjectFilters } from './project.types';

const { projects } = fixtureCatalog();
const titles = (filters: Partial<ProjectFilters>) =>
  filterProjects(projects, { ...NO_FILTERS, ...filters }).map((p) => p.slug);

describe('filterProjects', () => {
  it('renvoie tout sans filtre, dans l’ordre du catalogue', () => {
    expect(titles({})).toEqual(projects.map((p) => p.slug));
  });

  it('combine les cases d’un même filtre par « ou »', () => {
    expect(titles({ types: ['tertiaire', 'salles-multisports'] })).toEqual([
      'feval-rennes-35',
      'velodrome-loudeac-35',
    ]);
  });

  it('combine les filtres entre eux par « et »', () => {
    expect(
      titles({
        types: ['equipements-publics'],
        materials: ['beton-coule-en-place'],
      }),
    ).toEqual(['musee-dobree-nantes-44']);
  });

  it('filtre par intervenant', () => {
    expect(titles({ architect: 'PALAST' })).toEqual(['velodrome-loudeac-35']);
    expect(titles({ contractor: 'CHANSON' })).toEqual(['feval-rennes-35']);
  });

  it('filtre par années (bornes incluses)', () => {
    expect(titles({ yearMin: 2020, yearMax: 2022 })).toEqual([
      'velodrome-loudeac-35',
      'musee-dobree-nantes-44',
    ]);
  });

  it('cherche dans le titre et la description, sans accents ni casse', () => {
    expect(titles({ query: 'VELODROME' })).toEqual(['velodrome-loudeac-35']);
    expect(titles({ query: 'corentin' })).toEqual(['feval-rennes-35']);
  });

  it('filtre par distance et écarte les projets sans position', () => {
    expect(
      titles({
        proximity: {
          lat: 48.1173,
          lng: -1.6778,
          radiusKm: 25,
          place: 'Rennes',
        },
      }),
    ).toEqual(['feval-rennes-35']);
  });

  it('ignore le filtre demandé (calcul des facettes)', () => {
    const filters = { ...NO_FILTERS, types: ['tertiaire'] };
    expect(filterProjects(projects, filters, 'types')).toHaveLength(4);
  });
});

describe('outils', () => {
  it('calcule la distance Rennes–Nantes (~100 km)', () => {
    const km = distanceKm(
      { lat: 48.1173, lng: -1.6778 },
      { lat: 47.2184, lng: -1.5536 },
    );
    expect(km).toBeGreaterThan(95);
    expect(km).toBeLessThan(105);
  });

  it('normalise le texte', () => {
    expect(normalizeText('Équipement Sportif')).toBe('equipement sportif');
  });

  it('compte chaque valeur une fois par projet', () => {
    const counts = countValues(projects, (p) => p.materials);
    expect(counts.get('structure-bois')).toBe(2);
  });

  it('trie à la française (casse, accents, nombres)', () => {
    expect(
      sortAlphabetically(['Zéro', 'école', 'Abc', 'lot 10', 'lot 2']),
    ).toEqual(['Abc', 'école', 'lot 2', 'lot 10', 'Zéro']);
  });
});
