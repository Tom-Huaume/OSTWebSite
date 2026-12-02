import { Image, LayoutViewModel } from '../site/site.types';

/** Carte projet (même gabarit que sur l'accueil : partial projectCard). */
export interface ProjectCardViewModel {
  readonly title: string;
  readonly href: string;
  readonly image: Image;
  readonly inProgress: boolean;
}

export interface CheckboxOption {
  readonly value: string;
  readonly label: string;
  readonly checked: boolean;
  readonly inputId: string;
}

export interface SelectFilter {
  readonly name: string;
  readonly inputId: string;
  readonly title: string;
  readonly placeholder: string;
  readonly options: readonly {
    readonly value: string;
    readonly label: string;
    readonly selected: boolean;
  }[];
}

export interface PaginationLink {
  readonly number: number;
  readonly href: string;
  readonly current: boolean;
}

export interface ProjectsPageViewModel {
  readonly site: LayoutViewModel;
  readonly title: string;
  readonly intro: string;
  readonly filters: {
    readonly types: readonly CheckboxOption[];
    readonly materials: readonly CheckboxOption[];
    readonly selects: readonly SelectFilter[];
    /** Absent sans clé Google Maps (pas de recherche de lieu possible). */
    readonly geography: {
      readonly place: string;
      readonly lat: string;
      readonly lng: string;
      readonly radiusOptions: readonly {
        readonly value: number;
        readonly selected: boolean;
      }[];
    } | null;
    readonly years: {
      readonly min: number;
      readonly max: number;
      readonly from: number;
      readonly to: number;
    };
    readonly query: string;
    readonly hasActive: boolean;
    readonly resetHref: string;
  };
  readonly results: {
    readonly total: number;
    readonly summary: string;
    readonly cards: readonly ProjectCardViewModel[];
  };
  readonly pagination: {
    readonly items: readonly (PaginationLink | { readonly gap: true })[];
    readonly previousHref: string | null;
    readonly nextHref: string | null;
  } | null;
  readonly map: {
    readonly apiKey: string;
    readonly markersUrl: string;
    readonly markerIcon: string;
    readonly clusterIcon: string;
  } | null;
}

/** Marqueur de la carte des projets (réponse de /projets/carte.json). */
export interface ProjectMarker {
  readonly lat: number;
  readonly lng: number;
  readonly title: string;
  readonly href: string;
  readonly thumbnail: string;
}
