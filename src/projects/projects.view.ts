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
    readonly geography: {
      readonly place: string;
      readonly lat: string;
      readonly lng: string;
      readonly radiusOptions: readonly {
        readonly value: number;
        readonly selected: boolean;
      }[];
    };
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
    readonly markersUrl: string;
    readonly markerIcon: string;
    readonly clusterIcon: string;
  };
}

/** Marqueur de la carte des projets (réponse de /projets/carte.json). */
export interface ProjectMarker {
  readonly lat: number;
  readonly lng: number;
  readonly title: string;
  readonly href: string;
  readonly thumbnail: string;
}

/** Rubrique de la fiche projet (« Architectes » : TVK…). */
export interface ProjectInfoViewModel {
  readonly title: string;
  readonly items: readonly {
    readonly label: string;
    /** Recherche des projets partageant cette valeur ; absent = texte simple. */
    readonly href: string | null;
  }[];
}

export interface ProjectPageViewModel {
  readonly site: LayoutViewModel;
  /** Aperçu d'un projet masqué ; null sur le site public. */
  readonly preview: { readonly editHref: string } | null;
  readonly title: string;
  /** Lignes du texte d'introduction (« Etudes par: », « ‣ Corentin L. »…). */
  readonly description: readonly string[];
  readonly heroImage: Image | null;
  /** Deux colonnes de rubriques, comme sur le site d'origine. */
  readonly infoColumns: readonly (readonly ProjectInfoViewModel[])[];
  /** Carte satellite centrée sur le projet ; absente sans position. */
  readonly map: {
    readonly lat: number;
    readonly lng: number;
    readonly markerIcon: string;
  } | null;
  readonly gallery: readonly {
    /** Image affichée dans la grille et dans la visionneuse. */
    readonly src: string;
    readonly alt: string;
  }[];
  readonly searchLink: { readonly label: string; readonly href: string };
}
