/**
 * Contenu éditorial de la page d'accueil. Les liens `path` sont relatifs au
 * site historique (LEGACY_SITE_URL) tant que les pages ne sont pas migrées.
 */
export interface Link {
  readonly label: string;
  readonly path: string;
}

export interface Image {
  /** Chemin public, ex. /public/images/projects/climax-angers.jpg */
  readonly src: string;
  readonly width: number;
  readonly height: number;
}

export interface Slide {
  readonly title: string;
  readonly path: string;
  /** Image de fond, recadrée en CSS (object-fit). */
  readonly imageSrc: string;
}

export interface ProjectCard {
  readonly title: string;
  readonly path: string;
  readonly image: Image;
  readonly inProgress: boolean;
}

export interface PressGroup {
  readonly publication: string;
  readonly articles: readonly Link[];
}

export interface Office {
  readonly name: string;
  readonly addressLines: readonly string[];
}

export interface HomeContent {
  readonly title: string;
  readonly seoHeading: string;
  readonly navigation: readonly Link[];
  readonly linkedinUrl: string;
  readonly slides: readonly Slide[];
  readonly intro: { readonly title: string; readonly text: string };
  readonly news: {
    readonly title: string;
    readonly paragraphs: readonly string[];
    readonly pressIntro: string;
    readonly press: readonly PressGroup[];
    readonly allPressLink: Link;
  };
  readonly projects: {
    readonly title: string;
    readonly searchLink: Link;
    readonly items: readonly ProjectCard[];
  };
  readonly keywords: {
    readonly title: string;
    readonly text: string;
    readonly sections: readonly {
      readonly title: string;
      readonly text: string;
    }[];
    readonly associations: {
      readonly title: string;
      readonly intro: string;
      readonly links: readonly {
        readonly label: string;
        readonly url: string;
      }[];
      readonly badge: {
        readonly label: string;
        readonly url: string;
        readonly image: Image;
      };
    };
  };
  readonly footer: {
    readonly companyName: string;
    readonly offices: readonly Office[];
    readonly links: readonly Link[];
    readonly credit: { readonly label: string; readonly url: string };
  };
  readonly cookieNotice: string;
}

/** Élément dont le chemin relatif est résolu en URL absolue pour la vue. */
export type WithHref<T extends { readonly path: string }> = Omit<T, 'path'> & {
  readonly href: string;
};

export interface MapViewModel {
  readonly apiKey: string;
  readonly locationsUrl: string;
  readonly markerIcon: string;
  readonly clusterIcon: string;
}

export interface HomePageViewModel {
  readonly page: {
    readonly title: string;
    readonly typekitKitId: string;
    readonly homeUrl: string;
  };
  readonly seoHeading: string;
  readonly linkedinUrl: string;
  readonly navigation: readonly WithHref<Link>[];
  readonly slides: readonly WithHref<Slide>[];
  readonly intro: HomeContent['intro'];
  readonly news: {
    readonly title: string;
    readonly paragraphs: readonly string[];
    readonly pressIntro: string;
    readonly press: readonly {
      readonly publication: string;
      readonly articles: readonly WithHref<Link>[];
    }[];
    readonly allPressLink: WithHref<Link>;
  };
  readonly projects: {
    readonly title: string;
    readonly searchLink: WithHref<Link>;
    readonly items: readonly WithHref<ProjectCard>[];
  };
  readonly keywords: HomeContent['keywords'];
  readonly footer: Omit<HomeContent['footer'], 'links'> & {
    readonly links: readonly WithHref<Link>[];
  };
  readonly cookieNotice: string;
  /** Absent quand aucune clé Google Maps n'est configurée. */
  readonly map: MapViewModel | null;
}
