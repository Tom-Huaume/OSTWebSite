import { Injectable } from '@nestjs/common';
import { MAP_ICONS } from '../shared/map-assets';
import { LayoutService } from '../site/layout.service';
import { LinkResolver } from '../site/link-resolver.service';
import { SITE_ROUTES } from '../site/site-routes';
import { paginationItems } from './pagination';
import { buildProjectPage } from './project-page';
import { projectPath, toProjectCard } from './project-card';
import { imageUrl } from './project-images';
import { ProjectStore } from './project.store';
import {
  DEFAULT_RADIUS_KM,
  FILTER_PARAMS,
  QueryParams,
  RADIUS_OPTIONS_KM,
  buildSearchQuery,
  hasActiveFilters,
  parsePage,
  parseProjectFilters,
  yearBounds,
} from './project-filters';
import {
  countValues,
  filterProjects,
  sortAlphabetically,
} from './project-search';
import {
  Choice,
  Project,
  ProjectCatalog,
  ProjectFilters,
} from './project.types';
import {
  CheckboxOption,
  ProjectMarker,
  ProjectPageViewModel,
  ProjectsPageViewModel,
  SelectFilter,
} from './projects.view';

export const PROJECTS_PER_PAGE = 18;

const PAGE_TITLE = 'Projets';
interface SelectFacet {
  readonly facet: 'architect' | 'owner' | 'contractor';
  readonly param: string;
  readonly title: string;
  readonly placeholder: string;
  readonly values: (project: Project) => readonly string[];
}

const SELECT_FACETS: readonly SelectFacet[] = [
  {
    facet: 'architect',
    param: FILTER_PARAMS.architect,
    title: 'Architectes',
    placeholder: 'Architectes',
    values: (p) => p.architects,
  },
  {
    facet: 'owner',
    param: FILTER_PARAMS.owner,
    title: "Maitres d'ouvrages",
    placeholder: "Maitres d'ouvrage",
    values: (p) => p.owners,
  },
  {
    facet: 'contractor',
    param: FILTER_PARAMS.contractor,
    title: 'Entreprises',
    placeholder: 'Entreprises',
    values: (p) => p.contractors,
  },
];

@Injectable()
export class ProjectsService {
  constructor(
    private readonly store: ProjectStore,
    private readonly layout: LayoutService,
    private readonly links: LinkResolver,
  ) {}

  /** Fiche d'un projet ; null si le slug est inconnu. */
  async getProjectPage(slug: string): Promise<ProjectPageViewModel | null> {
    const catalog = await this.store.published();
    const project = catalog.projects.find((item) => item.slug === slug);
    return project ? this.projectPage(project, catalog, null) : null;
  }

  /** Fiche d'un projet masqué, telle qu'elle sera une fois publiée. */
  previewPage(
    project: Project,
    catalog: ProjectCatalog,
    editHref: string,
  ): ProjectPageViewModel {
    return this.projectPage(project, catalog, { editHref });
  }

  /** Projets les plus récents (ordre du catalogue). */
  async latest(count: number): Promise<Project[]> {
    return (await this.store.published()).projects.slice(0, count);
  }

  async getPage(query: QueryParams): Promise<ProjectsPageViewModel> {
    const catalog = await this.store.published();
    const filters = parseProjectFilters(query, catalog);
    const matches = filterProjects(catalog.projects, filters);
    const totalPages = Math.max(
      1,
      Math.ceil(matches.length / PROJECTS_PER_PAGE),
    );
    const page = Math.min(parsePage(query), totalPages);
    const start = (page - 1) * PROJECTS_PER_PAGE;

    return {
      site: this.layout.forPage(SITE_ROUTES.projects, PAGE_TITLE),
      title: PAGE_TITLE,
      intro: catalog.intro,
      filters: this.buildFilters(catalog, filters),
      results: {
        total: matches.length,
        summary: summarize(matches.length),
        cards: matches
          .slice(start, start + PROJECTS_PER_PAGE)
          .map((project) => toProjectCard(project, this.links)),
      },
      pagination: this.buildPagination(filters, page, totalPages),
      map: {
        markersUrl: `${SITE_ROUTES.projects}carte.json`,
        ...MAP_ICONS,
      },
    };
  }

  /** Marqueurs des projets correspondant aux filtres (toutes pages). */
  async getMarkers(query: QueryParams): Promise<ProjectMarker[]> {
    const catalog = await this.store.published();
    const filters = parseProjectFilters(query, catalog);
    return filterProjects(catalog.projects, filters).flatMap((project) =>
      project.location === null
        ? []
        : [
            {
              ...project.location,
              title: project.title,
              href: this.links.resolve(projectPath(project.slug)),
              thumbnail: imageUrl(project.thumbnail),
            },
          ],
    );
  }

  private projectPage(
    project: Project,
    catalog: ProjectCatalog,
    preview: ProjectPageViewModel['preview'],
  ): ProjectPageViewModel {
    return buildProjectPage(
      project,
      catalog,
      this.layout.forSubPage(SITE_ROUTES.projects, PAGE_TITLE, project.title),
      preview,
    );
  }

  private buildFilters(
    catalog: ProjectCatalog,
    filters: ProjectFilters,
  ): ProjectsPageViewModel['filters'] {
    const bounds = yearBounds(catalog);
    const proximity = filters.proximity;
    return {
      types: this.checkboxes(
        catalog,
        'types',
        catalog.types,
        filters,
        (p) => p.types,
      ),
      materials: this.checkboxes(
        catalog,
        'materials',
        catalog.materials,
        filters,
        (p) => p.materials,
      ),
      selects: SELECT_FACETS.map((select) =>
        this.select(catalog, select, filters),
      ),
      geography: {
        place: proximity?.place ?? '',
        lat: proximity ? String(proximity.lat) : '',
        lng: proximity ? String(proximity.lng) : '',
        radiusOptions: RADIUS_OPTIONS_KM.map((value) => ({
          value,
          selected: value === (proximity?.radiusKm ?? DEFAULT_RADIUS_KM),
        })),
      },
      years: {
        ...bounds,
        from: filters.yearMin ?? bounds.min,
        to: filters.yearMax ?? bounds.max,
      },
      query: filters.query ?? '',
      hasActive: hasActiveFilters(filters),
      resetHref: SITE_ROUTES.projects,
    };
  }

  /** Cases d'une facette : choix sans résultat masqués, sauf s'ils sont cochés. */
  private checkboxes(
    catalog: ProjectCatalog,
    facet: 'types' | 'materials',
    choices: readonly Choice[],
    filters: ProjectFilters,
    values: (project: Project) => readonly string[],
  ): CheckboxOption[] {
    const selected = filters[facet];
    const counts = countValues(
      filterProjects(catalog.projects, filters, facet),
      values,
    );
    return choices
      .filter(
        (choice) =>
          (counts.get(choice.slug) ?? 0) > 0 || selected.includes(choice.slug),
      )
      .map((choice) => ({
        value: choice.slug,
        label: choice.label,
        checked: selected.includes(choice.slug),
        inputId: `filtre-${facet}-${choice.slug}`,
      }));
  }

  private select(
    catalog: ProjectCatalog,
    select: SelectFacet,
    filters: ProjectFilters,
  ): SelectFilter {
    const selected = filters[select.facet];
    const available = new Set(
      filterProjects(catalog.projects, filters, select.facet).flatMap(
        select.values,
      ),
    );
    if (selected !== null) available.add(selected);
    return {
      name: select.param,
      inputId: `filtre-${select.param}`,
      title: select.title,
      placeholder: select.placeholder,
      options: sortAlphabetically(available).map((value) => ({
        value,
        label: value,
        selected: value === selected,
      })),
    };
  }

  private buildPagination(
    filters: ProjectFilters,
    page: number,
    totalPages: number,
  ): ProjectsPageViewModel['pagination'] {
    const items = paginationItems(page, totalPages);
    if (items.length === 0) return null;
    const href = (number: number) =>
      `${SITE_ROUTES.projects}${buildSearchQuery(filters, number)}`;
    return {
      items: items.map((item) =>
        item.kind === 'gap'
          ? { gap: true as const }
          : {
              number: item.number,
              href: href(item.number),
              current: item.current,
            },
      ),
      previousHref: page > 1 ? href(page - 1) : null,
      nextHref: page < totalPages ? href(page + 1) : null,
    };
  }
}

function summarize(total: number): string {
  if (total === 0) return 'Aucun projet ne correspond à ces critères.';
  return total === 1 ? '1 projet trouvé.' : `${total} projets trouvés.`;
}
