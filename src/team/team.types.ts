import { Image, LayoutViewModel } from '../site/site.types';

export interface TeamMember {
  readonly name: string;
  readonly photo: Image;
  /** Parcours, affiché au survol de la photo. */
  readonly biography: string;
  /** Fonctions, une par ligne. */
  readonly roles: readonly string[];
}

export interface TeamGroup {
  readonly title: string;
  readonly members: readonly TeamMember[];
}

export interface TeamContent {
  readonly title: string;
  readonly intro: string;
  readonly heroImageSrc: string;
  readonly groups: readonly TeamGroup[];
}

export interface TeamPageViewModel {
  /** Habillage commun (clé « layout » réservée par hbs). */
  readonly site: LayoutViewModel;
  readonly heading: {
    readonly title: string;
    readonly intro: string;
    readonly imageSrc: string;
  };
  readonly groups: readonly TeamGroup[];
}
