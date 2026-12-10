import { Image, LayoutViewModel, Link, WithHref } from '../site/site.types';
import { ProjectCardViewModel } from '../projects/projects.view';

/** Contenu éditorial de la page d'accueil (chemins relatifs au site). */
export interface Slide {
  readonly title: string;
  readonly path: string;
  /** Image de fond, recadrée en CSS (object-fit). */
  readonly imageSrc: string;
}

export interface PressGroup {
  readonly publication: string;
  readonly articles: readonly Link[];
}

export interface HomeContent {
  readonly title: string;
  readonly seoHeading: string;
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
    /** Nombre de projets récents affichés (repris du catalogue). */
    readonly latestCount: number;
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
}

export interface MapViewModel {
  readonly locationsUrl: string;
  readonly markerIcon: string;
  readonly clusterIcon: string;
}

export interface HomePageViewModel {
  /** Habillage commun (clé « layout » réservée par hbs). */
  readonly site: LayoutViewModel;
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
    readonly items: readonly ProjectCardViewModel[];
  };
  readonly keywords: HomeContent['keywords'];
  readonly map: MapViewModel | null;
  /** Sections affichées (réglages de l'accueil). */
  readonly show: {
    readonly slider: boolean;
    readonly intro: boolean;
    readonly news: boolean;
    readonly projects: boolean;
    readonly map: boolean;
    readonly keywords: boolean;
  };
}
