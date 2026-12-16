import { MAP_ICONS } from '../shared/map-assets';
import { LayoutViewModel } from '../site/site.types';
import { SITE_ROUTES } from '../site/site-routes';
import { NO_FILTERS, buildSearchQuery } from './project-filters';
import { imageUrl } from './project-images';
import {
  Choice,
  Project,
  ProjectCatalog,
  ProjectFilters,
} from './project.types';
import { ProjectInfoViewModel, ProjectPageViewModel } from './projects.view';

/** Image d'en-tête recadrée par le WordPress d'origine. */
const HERO_SIZE = { width: 1183, height: 622 } as const;

const SEARCH_LABEL = 'Projets par critère';

function searchHref(filters: Partial<ProjectFilters>): string {
  return `${SITE_ROUTES.projects}${buildSearchQuery({ ...NO_FILTERS, ...filters })}`;
}

/** Rubrique de liens vers la recherche ; null si la liste est vide. */
function linkedInfo(
  title: string,
  values: readonly string[],
  toFilters: (value: string) => Partial<ProjectFilters>,
  label: (value: string) => string = (value) => value,
): ProjectInfoViewModel | null {
  if (values.length === 0) return null;
  return {
    title,
    items: values.map((value) => ({
      label: label(value),
      href: searchHref(toFilters(value)),
    })),
  };
}

function textInfo(
  title: string,
  value: string | number | null,
): ProjectInfoViewModel | null {
  return value === null || value === ''
    ? null
    : { title, items: [{ label: String(value), href: null }] };
}

function choiceLabel(choices: readonly Choice[]): (slug: string) => string {
  const labels = new Map(choices.map((choice) => [choice.slug, choice.label]));
  return (slug) => labels.get(slug) ?? slug;
}

const present = (
  items: readonly (ProjectInfoViewModel | null)[],
): ProjectInfoViewModel[] =>
  items.filter((item): item is ProjectInfoViewModel => item !== null);

/** Fiche projet : mêmes rubriques et même ordre que sur le site d'origine. */
export function buildProjectPage(
  project: Project,
  catalog: ProjectCatalog,
  site: LayoutViewModel,
  preview: ProjectPageViewModel['preview'] = null,
): ProjectPageViewModel {
  const left = present([
    textInfo('Mission Ouest Structures', project.mission),
    linkedInfo('Architectes', project.architects, (architect) => ({
      architect,
    })),
    linkedInfo('Entreprise', project.contractors, (contractor) => ({
      contractor,
    })),
    linkedInfo("Maitres d'ouvrage", project.owners, (owner) => ({ owner })),
    textInfo('Cout de construction', project.cost),
  ]);
  const right = present([
    linkedInfo(
      'Matériaux & Techniques',
      project.materials,
      (material) => ({ materials: [material] }),
      choiceLabel(catalog.materials),
    ),
    linkedInfo(
      'Type de projet',
      project.types,
      (type) => ({ types: [type] }),
      choiceLabel(catalog.types),
    ),
    textInfo('Année', project.year),
  ]);

  return {
    site,
    preview,
    title: project.title,
    description: project.description
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean),
    heroImage: project.heroImage
      ? { src: imageUrl(project.heroImage), ...HERO_SIZE }
      : null,
    infoColumns: [left, right].filter((column) => column.length > 0),
    map: project.location
      ? { ...project.location, markerIcon: MAP_ICONS.markerIcon }
      : null,
    gallery: project.gallery.map((path, index) => ({
      src: imageUrl(path),
      alt: `${project.title} — photo ${index + 1}`,
    })),
    searchLink: { label: SEARCH_LABEL, href: SITE_ROUTES.projects },
  };
}
